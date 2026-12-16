/**
 * Arix JARVIS V45.9 — Pillar 5: Living 4-Layer Memory & Personal World Model
 *
 * V45.8 Upgrades:
 *  - Provenance metadata on episodic & semantic records: `source`, `confidence` (0..1),
 *    `verified`, `eventSeq` (monotonic per-user counter), `contradicts`, `retentionDays`, `taskId`.
 *  - Atomic per-user Redis `SET NX PX` lock (`acquireUserMemoryLock` / `releaseUserMemoryLock`)
 *    with retry, TTL, and in-process mutex fallback so concurrent turns cannot overwrite each other.
 *  - Reviewable `consolidationReport` from sleep consolidation detailing merged facts,
 *    detected contradictions, and pruned items.
 */
import crypto from 'node:crypto';
import { kvGetJson, kvSetJson, kvSetJsonDurable, kvIncr, getPersistenceMode, isTestInMemoryStoreEnabled } from './state-store.js';
import { resolveUpstashRedisConfig, resolveUpstashRedisCandidates } from './vault.js';

const LOCAL_MEMORY_LOCKS = new Map();

function safeUserId(userId = 'default') {
  return String(userId || 'default').replace(/[^a-zA-Z0-9._:@-]/g, '_').slice(0, 64) || 'default';
}

export function clampConfidence(val, fallback = 0.85) {
  if (val === null || val === undefined || val === '') return fallback;
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Number(Math.max(0, Math.min(1, n)).toFixed(3));
}

function clampRetentionDays(val, fallback = 90) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(3650, Math.max(1, Math.floor(n)));
}

async function redisLockCommand(commandArr) {
  if (isTestInMemoryStoreEnabled()) return { unreachable: true, result: null };
  const candidates = resolveUpstashRedisCandidates();
  if (!candidates.length) return { unreachable: true, result: null };
  for (const cfg of candidates) {
    try {
      const resp = await fetch(cfg.url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(commandArr),
        signal: AbortSignal.timeout(3000)
      });
      if (!resp.ok) continue;
      const data = await resp.json();
      if (data && data.error) continue;
      return { unreachable: false, result: data?.result ?? null };
    } catch {
      continue;
    }
  }
  return { unreachable: true, result: null };
}

/**
 * Acquires a per-user atomic Redis `SET NX PX` lock with retry and TTL,
 * falling back to an in-process mutex when Redis is local/unreachable.
 */
export async function acquireUserMemoryLock(userId = 'default', { ttlMs = 5000, maxWaitMs = 3000, retryMs = 60 } = {}) {
  const uid = safeUserId(userId);
  const fullKey = `arix:jarvis:memlock:${uid}`;
  const token = `lk_${crypto.randomBytes(8).toString('hex')}`;
  const ttl = Math.max(1000, Math.min(30_000, Math.floor(Number(ttlMs || 5000))));
  const deadline = Date.now() + Math.max(200, Math.min(10_000, Number(maxWaitMs || 3000)));
  const stepMs = Math.max(20, Math.min(250, Number(retryMs || 60)));

  while (true) {
    const now = Date.now();
    const localExisting = LOCAL_MEMORY_LOCKS.get(fullKey);
    const localBusy = Boolean(localExisting && localExisting.exp > now);

    if (!localBusy) {
      const remote = await redisLockCommand(['SET', fullKey, token, 'PX', String(ttl), 'NX']);
      if (!remote.unreachable) {
        if (remote.result === 'OK') {
          LOCAL_MEMORY_LOCKS.set(fullKey, { token, exp: Date.now() + ttl, mode: 'redis' });
          const fencingToken = await kvIncr(`mem_fence:${uid}`);
          return { acquired: true, token, fencingToken, key: fullKey, mode: 'redis' };
        }
      } else {
        // In-process mutex fallback when Redis is local/unreachable
        LOCAL_MEMORY_LOCKS.set(fullKey, { token, exp: Date.now() + ttl, mode: 'local' });
        const fencingToken = await kvIncr(`mem_fence:${uid}`);
        return { acquired: true, token, fencingToken, key: fullKey, mode: 'local' };
      }
    }

    if (Date.now() >= deadline) {
      return { acquired: false, token: null, key: fullKey, mode: 'timeout' };
    }
    await new Promise((r) => setTimeout(r, stepMs));
  }
}

/**
 * Releases a per-user memory lock only if the caller owns the lock token.
 */
export async function releaseUserMemoryLock(userId = 'default', lockToken = '') {
  if (!lockToken) return false;
  const uid = safeUserId(userId);
  const fullKey = `arix:jarvis:memlock:${uid}`;
  const localExisting = LOCAL_MEMORY_LOCKS.get(fullKey);
  if (localExisting && localExisting.token === lockToken) {
    LOCAL_MEMORY_LOCKS.delete(fullKey);
  }
  const luaRelease = 'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end';
  await redisLockCommand(['EVAL', luaRelease, '1', fullKey, lockToken]);
  return true;
}

async function withUserMemoryLock(userId, fn) {
  const lock = await acquireUserMemoryLock(userId);
  if (!lock.acquired) {
    throw new Error('MEMORY_LOCK_TIMEOUT');
  }
  try {
    return await fn(lock);
  } finally {
    if (lock.token) {
      await releaseUserMemoryLock(userId, lock.token).catch(() => {});
    }
  }
}

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f\u0a80-\u0aff\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function denseCosine(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length !== vecB.length || !vecA.length) return 0;
  let dot = 0, ma = 0, mb = 0;
  for (let i = 0; i < vecA.length; i++) {
    const a = vecA[i], b = vecB[i];
    dot += a * b;
    ma += a * a;
    mb += b * b;
  }
  const denom = Math.sqrt(ma) * Math.sqrt(mb);
  return denom > 0 ? dot / denom : 0;
}

function getUpstashVectorConfig() {
  const env = globalThis.process?.env || {};
  const url = String(env.UPSTASH_VECTOR_REST_URL || '').trim().replace(/\/+$/, '');
  const token = String(env.UPSTASH_VECTOR_REST_TOKEN || '').trim();
  return url && token ? { url, token } : null;
}

export async function computeSemanticEmbedding(text) {
  const clean = String(text || '').trim().slice(0, 2000);
  if (!clean) return null;
  const env = globalThis.process?.env || {};
  const geminiKey = String(env.GEMINI_API_KEY || env.GOOGLE_API_KEY || env.GEMINI_API_KEY_1 || '').trim();
  if (geminiKey) {
    for (const model of ['text-embedding-004', 'gemini-embedding-001']) {
      try {
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content: { parts: [{ text: clean }] }, outputDimensionality: 256 }),
            signal: AbortSignal.timeout(4500)
          }
        );
        if (resp.ok) {
          const data = await resp.json();
          const vals = data?.embedding?.values;
          if (Array.isArray(vals) && vals.length) return vals.map((v) => Number(v.toFixed(4)));
        }
      } catch {
        // try next embedding model or fall back to BM25
      }
    }
  }
  return null;
}

async function deleteVectorRecords(userId, itemIds = []) {
  const ids = (Array.isArray(itemIds) ? itemIds : [itemIds]).filter(Boolean);
  if (!ids.length) return;
  const safeId = safeUserId(userId);
  const uv = getUpstashVectorConfig();
  if (uv) {
    try {
      await fetch(`${uv.url}/delete`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${uv.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(ids.map((itemId) => `${safeId}:${itemId}`)),
        signal: AbortSignal.timeout(3500)
      });
    } catch {}
  }
}

async function upsertVectorRecord(userId, itemId, vector, metadata = {}) {
  if (!Array.isArray(vector) || !vector.length) return;
  const safeId = safeUserId(userId);
  const uv = getUpstashVectorConfig();
  if (uv) {
    try {
      await fetch(`${uv.url}/upsert`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${uv.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: `${safeId}:${itemId}`, vector, metadata: { userId: safeId, itemId, ...metadata } }),
        signal: AbortSignal.timeout(3500)
      });
      return;
    } catch { /* fall back to dedicated Redis vector store */ }
  }
  const vecStore = (await kvGetJson(`memvec:${safeId}`, {})) || {};
  vecStore[itemId] = vector;
  const keys = Object.keys(vecStore);
  if (keys.length > 350) {
    for (const k of keys.slice(0, keys.length - 350)) delete vecStore[k];
  }
  await kvSetJson(`memvec:${safeId}`, vecStore);
}

async function queryVectorIndex(userId, queryVec, topK = 12) {
  if (!Array.isArray(queryVec) || !queryVec.length) return new Map();
  const safeId = safeUserId(userId);
  const scores = new Map();
  const uv = getUpstashVectorConfig();
  if (uv) {
    try {
      const resp = await fetch(`${uv.url}/query`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${uv.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ vector: queryVec, topK, includeMetadata: true, filter: `userId = '${safeId}'` }),
        signal: AbortSignal.timeout(3500)
      });
      if (resp.ok) {
        const data = await resp.json();
        for (const hit of (data?.result || [])) {
          const id = hit?.metadata?.itemId || String(hit?.id || '').split(':').pop();
          if (id) scores.set(id, Number(hit.score || 0));
        }
        return scores;
      }
    } catch { /* fall back to dedicated Redis vector store */ }
  }
  const vecStore = (await kvGetJson(`memvec:${safeId}`, {})) || {};
  for (const [id, vec] of Object.entries(vecStore)) {
    const s = denseCosine(queryVec, vec);
    if (s > 0.15) scores.set(id, s);
  }
  return scores;
}

function bm25Score(queryTokens, docTokens, idfMap, avgDocLen) {
  if (!queryTokens.length || !docTokens.length) return 0;
  const k1 = 1.5, b = 0.75;
  const tf = new Map();
  for (const t of docTokens) tf.set(t, (tf.get(t) || 0) + 1);
  let score = 0;
  const dl = docTokens.length;
  for (const q of new Set(queryTokens)) {
    const f = tf.get(q) || 0;
    if (!f) continue;
    const idf = idfMap.get(q) || 1.0;
    score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + b * (dl / Math.max(1, avgDocLen)))));
  }
  return score / Math.max(1, Math.sqrt(queryTokens.length) * 3.0);
}

function emptyBrain(userId) {
  return {
    userId,
    eventSeq: 0,
    updatedAt: new Date().toISOString(),
    working: {
      activeGoal: '',
      screenSummary: '',
      activeApp: '',
      recentTurnIds: [],
      contextVector: {}
    },
    episodic: [],
    graph: {
      entities: {},
      relations: []
    },
    procedural: [],
    morningBrief: null,
    lastConsolidationReport: null
  };
}

export async function loadUserMemory(userId = 'default') {
  const safeId = safeUserId(userId);
  const existing = await kvGetJson(`mem:${safeId}`, null);
  if (existing && typeof existing === 'object') {
    if (!Number.isFinite(Number(existing.eventSeq))) existing.eventSeq = 0;
    if (!existing.graph || typeof existing.graph !== 'object') existing.graph = { entities: {}, relations: [] };
    if (!existing.graph.entities) existing.graph.entities = {};
    if (!Array.isArray(existing.graph.relations)) existing.graph.relations = [];
    if (!Array.isArray(existing.episodic)) existing.episodic = [];
    if (!Array.isArray(existing.procedural)) existing.procedural = [];
    return existing;
  }
  return emptyBrain(safeId);
}

export async function listActiveMemoryUsers() {
  const raw = await kvGetJson('active_users_index', []);
  if (!Array.isArray(raw)) return [];
  return Array.from(new Set(raw.map((u) => safeUserId(u)).filter(Boolean)));
}

async function registerActiveMemoryUser(safeId) {
  if (!safeId) return;
  try {
    const existing = await listActiveMemoryUsers();
    if (!existing.includes(safeId)) {
      const next = [...existing, safeId].slice(-500);
      await kvSetJson('active_users_index', next, 86400 * 90);
    }
  } catch { /* non-fatal index update */ }
}

export async function saveUserMemory(userId, brain, { fencingToken = null, requireDurable = false } = {}) {
  const safeId = safeUserId(userId);
  const current = await kvGetJson(`mem:${safeId}`, null);
  const currentFence = Number(current?.lastFencingToken || 0);

  if (fencingToken !== null && fencingToken !== undefined) {
    const explicitFence = Number(fencingToken);
    if (!Number.isFinite(explicitFence) || explicitFence < currentFence) {
      const err = new Error(`STALE_FENCING_TOKEN: received ${explicitFence} < current ${currentFence} for user ${safeId}`);
      err.code = 'STALE_FENCING_TOKEN';
      throw err;
    }
    brain.lastFencingToken = Math.max(currentFence, explicitFence);
    brain.fencingToken = brain.lastFencingToken;
  } else {
    if (brain?.fencingToken != null && Number(brain.fencingToken) < currentFence) {
      const err = new Error(`STALE_FENCING_TOKEN: brain fencingToken ${Number(brain.fencingToken)} < current ${currentFence} for user ${safeId}`);
      err.code = 'STALE_FENCING_TOKEN';
      throw err;
    }
    const nextFence = await kvIncr(`mem_fence:${safeId}`);
    brain.lastFencingToken = Math.max(currentFence + 1, nextFence);
    brain.fencingToken = brain.lastFencingToken;
  }

  brain.updatedAt = new Date().toISOString();
  if (Array.isArray(brain.episodic) && brain.episodic.length > 300) {
    brain.episodic = brain.episodic.slice(-300);
  }
  if (Array.isArray(brain.graph?.relations) && brain.graph.relations.length > 500) {
    brain.graph.relations = brain.graph.relations.slice(-500);
  }

  const persisted = await kvSetJsonDurable(`mem:${safeId}`, brain, 86400 * 60);
  if (!persisted.ok || (requireDurable && !persisted.durable)) {
    const err = new Error(persisted.error || 'DURABLE_STORE_UNAVAILABLE');
    err.code = 'DURABLE_STORE_UNAVAILABLE';
    throw err;
  }
  brain.durable = Boolean(persisted.durable);
  await registerActiveMemoryUser(safeId);
  return brain;
}

/**
 * V46.0 Modular Per-Category Persistent Record Helpers
 * Stored under separate keys (`mem_facts:<uid>`, `mem_commitments:<uid>`, `mem_visual:<uid>`)
 * via `kvSetJsonDurable` with monotonic fencing tokens so incremental updates do not rewrite
 * the entire monolithic brain blob.
 */
async function updateCategoryStore(userId, keyPrefix, ttlSeconds, mutator, { fencingToken = null, requireDurable = false } = {}) {
  const safeId = safeUserId(userId);
  const storeKey = `${keyPrefix}:${safeId}`;
  return await withUserMemoryLock(safeId, async (lock) => {
    const existing = (await kvGetJson(storeKey, null)) || {
      userId: safeId,
      lastFencingToken: 0,
      fencingToken: 0,
      items: [],
      contradictions: [],
      updatedAt: new Date().toISOString()
    };
    const currentFence = Number(existing.lastFencingToken || 0);
    let nextFence;
    if (fencingToken !== null && fencingToken !== undefined) {
      const explicitFence = Number(fencingToken);
      if (!Number.isFinite(explicitFence) || explicitFence < currentFence) {
        const err = new Error(`STALE_FENCING_TOKEN: received ${explicitFence} < current ${currentFence} for ${storeKey}`);
        err.code = 'STALE_FENCING_TOKEN';
        throw err;
      }
      nextFence = Math.max(currentFence, explicitFence);
    } else {
      nextFence = Math.max(currentFence + 1, Number(lock.fencingToken || 0));
    }

    if (!Array.isArray(existing.items)) existing.items = [];
    if (!Array.isArray(existing.contradictions)) existing.contradictions = [];
    const now = new Date().toISOString();
    const record = mutator(existing, { now, fencingToken: nextFence });
    existing.lastFencingToken = nextFence;
    existing.fencingToken = nextFence;
    existing.updatedAt = now;

    const persisted = await kvSetJsonDurable(storeKey, existing, ttlSeconds);
    if (!persisted.ok || (requireDurable && !persisted.durable)) {
      const err = new Error(persisted.error || 'DURABLE_STORE_UNAVAILABLE');
      err.code = 'DURABLE_STORE_UNAVAILABLE';
      throw err;
    }
    await registerActiveMemoryUser(safeId);
    return {
      ok: true,
      durable: Boolean(persisted.durable),
      fencingToken: nextFence,
      key: storeKey,
      record,
      count: existing.items.length
    };
  });
}

export async function upsertFactRecord(userId, fact = {}, opts = {}) {
  const raw = (fact && typeof fact === 'object') ? fact : { value: String(fact || '') };
  return await updateCategoryStore(userId, 'mem_facts', 86400 * 90, (store, { now, fencingToken }) => {
    const subject = String(raw.subject || raw.name || raw.key || '').trim().slice(0, 140);
    const normKey = String(raw.key || subject || raw.id || '').trim().toLowerCase().slice(0, 140) || `fact_${crypto.randomBytes(4).toString('hex')}`;
    const idx = store.items.findIndex((it) => (raw.id && it.id === raw.id) || (it.key && it.key === normKey));
    const prev = idx >= 0 ? store.items[idx] : null;
    const rec = {
      id: prev?.id || String(raw.id || `fact_${crypto.randomBytes(6).toString('hex')}`),
      key: normKey,
      subject: subject || prev?.subject || normKey,
      value: raw.value !== undefined ? raw.value : (raw.content !== undefined ? raw.content : (raw.text ?? prev?.value ?? '')),
      category: String(raw.category || raw.type || prev?.category || 'fact').slice(0, 64),
      source: String(raw.source || prev?.source || 'conversation').slice(0, 64),
      confidence: clampConfidence(raw.confidence, prev?.confidence ?? 0.85),
      verified: Boolean(raw.verified !== undefined ? raw.verified : prev?.verified),
      retentionDays: clampRetentionDays(raw.retentionDays, prev?.retentionDays ?? 180),
      fencingToken,
      createdAt: prev?.createdAt || now,
      updatedAt: now
    };
    if (idx >= 0) store.items[idx] = rec;
    else store.items.push(rec);
    if (store.items.length > 300) store.items = store.items.slice(-300);
    return rec;
  }, opts);
}

export async function upsertCommitmentRecord(userId, commitment = {}, opts = {}) {
  const raw = (commitment && typeof commitment === 'object') ? commitment : { title: String(commitment || '') };
  return await updateCategoryStore(userId, 'mem_commitments', 86400 * 90, (store, { now, fencingToken }) => {
    const title = String(raw.title || raw.name || raw.text || '').trim().slice(0, 200);
    const normKey = String(raw.key || title || raw.id || '').trim().toLowerCase().slice(0, 160) || `commit_${crypto.randomBytes(4).toString('hex')}`;
    const idx = store.items.findIndex((it) => (raw.id && it.id === raw.id) || (it.key && it.key === normKey));
    const prev = idx >= 0 ? store.items[idx] : null;
    const rec = {
      id: prev?.id || String(raw.id || `commit_${crypto.randomBytes(6).toString('hex')}`),
      key: normKey,
      title: title || prev?.title || 'Untitled Commitment',
      status: String(raw.status || prev?.status || 'open').toLowerCase().slice(0, 32),
      dueAt: raw.dueAt !== undefined ? raw.dueAt : (raw.due !== undefined ? raw.due : (prev?.dueAt || null)),
      withPerson: raw.withPerson ? String(raw.withPerson).slice(0, 120) : (prev?.withPerson || null),
      source: String(raw.source || prev?.source || 'conversation').slice(0, 64),
      confidence: clampConfidence(raw.confidence, prev?.confidence ?? 0.85),
      verified: Boolean(raw.verified !== undefined ? raw.verified : prev?.verified),
      fencingToken,
      createdAt: prev?.createdAt || now,
      updatedAt: now
    };
    if (idx >= 0) store.items[idx] = rec;
    else store.items.push(rec);
    if (store.items.length > 200) store.items = store.items.slice(-200);
    return rec;
  }, opts);
}

export async function appendVisualObservation(userId, obs = {}, opts = {}) {
  const raw = (obs && typeof obs === 'object') ? obs : { summary: String(obs || '') };
  return await updateCategoryStore(userId, 'mem_visual', 86400 * 60, (store, { now, fencingToken }) => {
    const rec = {
      id: String(raw.id || `vis_${crypto.randomBytes(6).toString('hex')}`),
      summary: String(raw.summary || raw.caption || '').trim().slice(0, 600),
      objects: Array.isArray(raw.objects) ? raw.objects.slice(0, 12).map(String) : [],
      textFound: String(raw.textFound || raw.ocrText || '').slice(0, 1000),
      locationHint: String(raw.locationHint || '').slice(0, 200),
      source: String(raw.source || 'visual_sensor').slice(0, 64),
      confidence: clampConfidence(raw.confidence, 0.8),
      verified: Boolean(raw.verified),
      fencingToken,
      ts: raw.ts || now
    };
    store.items.push(rec);
    if (store.items.length > 250) store.items = store.items.slice(-250);
    return rec;
  }, opts);
}

export async function recordMemoryContradiction(userId, contradiction = {}, opts = {}) {
  const raw = (contradiction && typeof contradiction === 'object') ? contradiction : { detail: String(contradiction || '') };
  return await updateCategoryStore(userId, 'mem_facts', 86400 * 90, (store, { now, fencingToken }) => {
    const rec = {
      id: String(raw.id || `contra_${crypto.randomBytes(6).toString('hex')}`),
      key: String(raw.key || raw.entityKey || raw.subject || '').trim().slice(0, 140),
      previousValue: raw.previousValue !== undefined ? raw.previousValue : (raw.oldValue ?? null),
      newValue: raw.newValue !== undefined ? raw.newValue : (raw.incomingValue ?? null),
      detail: String(raw.detail || raw.reason || '').slice(0, 400),
      status: String(raw.status || 'unresolved').toLowerCase().slice(0, 32),
      source: String(raw.source || 'reconciler').slice(0, 64),
      fencingToken,
      recordedAt: now
    };
    store.contradictions.push(rec);
    if (store.contradictions.length > 100) store.contradictions = store.contradictions.slice(-100);
    return rec;
  }, opts);
}

export const saveUserBrain = saveUserMemory;

/** Layer 1: Update Working Memory (atomic per-user lock) */
export async function updateWorkingMemory(userId, patch = {}) {
  return await withUserMemoryLock(userId, async (lock) => {
    const brain = await loadUserMemory(userId);
    brain.working = {
      ...(brain.working || {}),
      ...(patch || {}),
      updatedAt: new Date().toISOString()
    };
    await saveUserMemory(userId, brain, { fencingToken: lock.fencingToken });
    return brain.working;
  });
}

/** Layer 2: Append Episodic Event with V45.8 Provenance (atomic per-user lock) */
export async function addEpisodicEvent(
  userId,
  {
    kind = 'conversation',
    title = '',
    content = '',
    tags = [],
    entities = [],
    source = 'conversation',
    confidence = 0.85,
    verified = false,
    contradicts = [],
    retentionDays = 90,
    taskId = null
  } = {}
) {
  const combined = `${title} ${content} ${(tags || []).join(' ')} ${(entities || []).join(' ')}`.trim();
  const entry = await withUserMemoryLock(userId, async (lock) => {
    const brain = await loadUserMemory(userId);
    brain.eventSeq = Number(brain.eventSeq || 0) + 1;
    const rec = {
      id: `ep_${crypto.randomBytes(6).toString('hex')}`,
      ts: new Date().toISOString(),
      kind: String(kind || 'conversation'),
      title: String(title || '').slice(0, 160),
      content: String(content || '').slice(0, 2000),
      tags: Array.isArray(tags) ? tags.slice(0, 12).map(String) : [],
      entities: Array.isArray(entities) ? entities.slice(0, 12).map(String) : [],
      source: String(source || 'conversation').slice(0, 64),
      confidence: clampConfidence(confidence, 0.85),
      verified: Boolean(verified),
      eventSeq: brain.eventSeq,
      contradicts: Array.isArray(contradicts) ? contradicts.slice(0, 10).map(String) : [],
      retentionDays: clampRetentionDays(retentionDays, 90),
      taskId: taskId ? String(taskId).slice(0, 80) : null
    };
    brain.episodic.push(rec);
    await saveUserMemory(userId, brain, { fencingToken: lock.fencingToken });
    return rec;
  });

  const embedding = await computeSemanticEmbedding(combined);
  if (embedding) {
    await upsertVectorRecord(userId, entry.id, embedding, { kind: entry.kind, title: entry.title, source: entry.source });
  }
  return entry;
}

/** Layer 2: Real Hybrid Vector Index + BM25 + Recency Search */
export async function searchEpisodicMemory(userId, query, limit = 6) {
  const brain = await loadUserMemory(userId);
  const qTokens = tokenize(query);
  const items = brain.episodic || [];
  if (!items.length) return [];

  const docs = items.map((item) => ({
    item,
    tokens: tokenize(`${item.title} ${item.content} ${(item.tags || []).join(' ')} ${(item.entities || []).join(' ')}`)
  }));
  const N = Math.max(1, docs.length);
  const df = new Map();
  let totalLen = 0;
  for (const d of docs) {
    totalLen += d.tokens.length;
    for (const t of new Set(d.tokens)) df.set(t, (df.get(t) || 0) + 1);
  }
  const idfMap = new Map();
  for (const [t, c] of df) idfMap.set(t, Math.log(1 + (N - c + 0.5) / (c + 0.5)));
  const avgDocLen = totalLen / N;

  const qEmb = await computeSemanticEmbedding(query);
  const vecScores = qEmb ? await queryVectorIndex(userId, qEmb, Math.max(limit * 3, 15)) : new Map();
  const now = Date.now();

  const scored = docs.map(({ item, tokens }) => {
    const lexSim = Math.min(1, bm25Score(qTokens, tokens, idfMap, avgDocLen));
    const vecSim = vecScores.get(item.id) || (qEmb && Array.isArray(item.emb) ? Math.max(0, denseCosine(qEmb, item.emb)) : 0);
    const semanticSim = vecSim > 0 ? Math.max(vecSim, lexSim * 0.25 + vecSim * 0.75) : lexSim;
    const ageHours = Math.max(0, (now - Date.parse(item.ts || now)) / 3_600_000);
    const recencyBoost = 1 / (1 + ageHours / 72);
    return { item, score: semanticSim * 0.84 + recencyBoost * 0.16 };
  });
  return scored
    .filter((s) => s.score > 0.14)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => {
      const { emb, ...clean } = s.item;
      return { ...clean, relevance: Number(s.score.toFixed(3)) };
    });
}

/** Photographic Real-World Visual Memory Index (Visor Mode recall) */
export async function indexVisualMemory(userId, { summary = '', objects = [], textFound = '', locationHint = '' }) {
  const cleanSummary = String(summary || '').trim().slice(0, 600);
  if (!cleanSummary && !textFound) return null;
  const tags = ['visual_memory', ...(Array.isArray(objects) ? objects.slice(0, 8) : [])];
  const content = [cleanSummary, textFound ? `Text seen: ${textFound}` : '', locationHint ? `Location: ${locationHint}` : '']
    .filter(Boolean).join(' | ');
  return await addEpisodicEvent(userId, {
    kind: 'visual_memory',
    title: cleanSummary.slice(0, 100) || 'Visual Snapshot',
    content,
    tags,
    entities: Array.isArray(objects) ? objects.slice(0, 8) : [],
    source: 'visual_sensor',
    confidence: 0.8,
    verified: false,
    retentionDays: 60
  });
}

export async function searchVisualMemory(userId, query, limit = 5) {
  const hits = await searchEpisodicMemory(userId, query, limit * 3);
  return hits.filter((h) => h.kind === 'visual_memory' || (h.tags || []).includes('visual_memory')).slice(0, limit);
}

/** V45.8: Explicit Forget / Delete Memory (atomic per-user lock) */
export async function deleteMemoryItem(userId, { id = '', query = '', entityKey = '' } = {}) {
  const safeId = safeUserId(userId);
  return await withUserMemoryLock(safeId, async (lock) => {
    const brain = await loadUserMemory(safeId);
    let removedEpisodic = 0;
    let removedEntities = 0;

    if (id) {
      const before = (brain.episodic || []).length;
      brain.episodic = (brain.episodic || []).filter((e) => e.id !== id);
      removedEpisodic += before - brain.episodic.length;
      await deleteVectorRecords(safeId, [id]);
      const vecStore = (await kvGetJson(`memvec:${safeId}`, {})) || {};
      if (vecStore[id]) {
        delete vecStore[id];
        await kvSetJson(`memvec:${safeId}`, vecStore);
      }
    }

    if (entityKey && brain.graph?.entities?.[entityKey]) {
      delete brain.graph.entities[entityKey];
      removedEntities++;
    }

    const q = String(query || '').trim().toLowerCase();
    if (q && q.length >= 2) {
      const beforeEp = (brain.episodic || []).length;
      const removedIds = [];
      brain.episodic = (brain.episodic || []).filter((e) => {
        const hit = `${e.title || ''} ${e.content || ''}`.toLowerCase().includes(q);
        if (hit) removedIds.push(e.id);
        return !hit;
      });
      removedEpisodic += beforeEp - brain.episodic.length;
      if (removedIds.length) {
        const vecStore = (await kvGetJson(`memvec:${safeId}`, {})) || {};
        for (const rid of removedIds) delete vecStore[rid];
        await deleteVectorRecords(safeId, removedIds);
        await kvSetJson(`memvec:${safeId}`, vecStore);
      }
      for (const [k, ent] of Object.entries(brain.graph?.entities || {})) {
        if (k.toLowerCase().includes(q) || String(ent?.name || '').toLowerCase().includes(q)) {
          delete brain.graph.entities[k];
          removedEntities++;
        }
      }
    }

    await saveUserMemory(safeId, brain, { fencingToken: lock.fencingToken });
    return { ok: true, removedEpisodic, removedEntities, persistence: getPersistenceMode() };
  });
}

/** Layer 3: Upsert Entity & Relations in Semantic Knowledge Graph with Provenance (atomic lock) */
export async function upsertGraphEntity(
  userId,
  {
    name,
    type = 'person',
    attributes = {},
    relations = [],
    source = 'conversation',
    confidence = 0.85,
    verified = false,
    contradicts = [],
    retentionDays = 180,
    taskId = null
  } = {}
) {
  return await withUserMemoryLock(userId, async (lock) => {
    const brain = await loadUserMemory(userId);
    brain.eventSeq = Number(brain.eventSeq || 0) + 1;

    const cleanType = String(type || 'person').toLowerCase();
    const cleanName = String(name || '').trim();
    const key = `${cleanType}:${cleanName.toLowerCase()}`;
    const prev = brain.graph.entities[key] || { id: key, type: cleanType, name: cleanName, attributes: {}, contradicts: [] };

    const detectedContradictions = new Set([
      ...(Array.isArray(prev.contradicts) ? prev.contradicts : []),
      ...(Array.isArray(contradicts) ? contradicts.map(String) : [])
    ]);

    const prevAttrs = prev.attributes || {};
    const nextAttrs = attributes || {};
    for (const [k, newVal] of Object.entries(nextAttrs)) {
      if (k === 'capturedAt' || k === 'updatedAt' || k === 'lastMeeting' || k === 'lastMeetingStart') continue;
      if (prevAttrs[k] !== undefined && prevAttrs[k] !== null && prevAttrs[k] !== '' && newVal !== undefined && newVal !== null && String(prevAttrs[k]) !== String(newVal)) {
        detectedContradictions.add(`${k}: "${prevAttrs[k]}" -> "${newVal}"`);
      }
    }

    brain.graph.entities[key] = {
      ...prev,
      name: cleanName || prev.name,
      type: cleanType,
      attributes: { ...prevAttrs, ...nextAttrs },
      source: String(source || prev.source || 'conversation').slice(0, 64),
      confidence: clampConfidence(confidence, prev.confidence ?? 0.85),
      verified: Boolean(verified || prev.verified),
      eventSeq: brain.eventSeq,
      contradicts: Array.from(detectedContradictions).slice(-10),
      retentionDays: clampRetentionDays(retentionDays, prev.retentionDays ?? 180),
      taskId: taskId ? String(taskId).slice(0, 80) : (prev.taskId || null),
      updatedAt: new Date().toISOString()
    };

    for (const r of relations || []) {
      if (!r?.rel || !r?.to) continue;
      const exists = brain.graph.relations.some(
        (ex) => ex.from === key && ex.rel === r.rel && ex.to === String(r.to).toLowerCase()
      );
      if (!exists) {
        brain.graph.relations.push({
          from: key,
          rel: String(r.rel),
          to: String(r.to).toLowerCase(),
          note: String(r.note || '').slice(0, 200),
          source: String(source || 'conversation').slice(0, 64),
          eventSeq: brain.eventSeq,
          ts: new Date().toISOString()
        });
      }
    }
    await saveUserMemory(userId, brain, { fencingToken: lock.fencingToken });
    return brain.graph.entities[key];
  });
}

/** V46.2: Multi-fact heuristic extraction of personal identity, location, work, preferences, facts & commitments */
export async function autoExtractAndStoreFacts(userId, utterance = '') {
  const text = String(utterance || '').trim();
  if (text.length < 8) return null;

  const cleanClause = (raw, maxLen = 110) => {
    let val = String(raw || '').trim();
    // Stop before chained independent clauses like ", and I ..." or " and my ..."
    val = val.split(/(?:,\s*(?:and\s+)?(?:i(?:'m| am| live| work| study| prefer| like| love| hate| dislike| need| promised)\b|my\b|remind\b|remember\b|don'?t\b)|\s+and\s+(?:i(?:'m| am| live| work| study| prefer| like| love| hate| dislike| need| promised)\b|my\b|remind\b|remember\b|don'?t\b))/i)[0] || '';
    val = val.replace(/^[\s:,-]+|[\s.,;!?-]+$/g, '').replace(/\s+/g, ' ').trim();
    if (val.length > maxLen) val = val.slice(0, maxLen).trim();
    return val;
  };

  const candidates = [];
  const seenKeys = new Set();
  const addCandidate = (type, name, label, confidence, extraAttrs = {}) => {
    const cleanName = cleanClause(name, 120);
    if (!cleanName || cleanName.length < 2) return;
    const dedup = `${type}:${cleanName.toLowerCase()}`;
    if (seenKeys.has(dedup)) return;
    seenKeys.add(dedup);
    candidates.push({ type, name: cleanName, label, confidence, extraAttrs });
  };

  // 1. Name / identity
  for (const m of text.matchAll(/\b(?:my name is|i(?:'m| am) called|always call me|call me)\s+([^.?!;\n]{2,60})/gi)) {
    const nm = cleanClause(m[1], 50).split(',')[0].trim();
    if (nm && nm.length >= 2 && !/^(a|an|the|later|back|tomorrow|today|when|if)\b/i.test(nm)) {
      addCandidate('identity', nm, 'User Name', 0.9, { relation: 'user_name', value: nm });
    }
  }

  // 2. Location
  for (const m of text.matchAll(/\b(?:i live in|i(?:'m| am) from|i(?:'m| am) based in|i stay in)\s+([^.?!;\n]{2,80})/gi)) {
    const loc = cleanClause(m[1], 70);
    if (loc && loc.length >= 2) {
      addCandidate('location', loc, 'Location', 0.88, { relation: 'user_location', value: loc });
    }
  }

  // 3. Work / study / role
  for (const m of text.matchAll(/\b(?:i work (?:at|for|as)|i study (?:at|in)|i(?:'m| am) studying (?:at|in)?|i(?:'m| am) an?)\s+([^.?!;\n]{2,90})/gi)) {
    const role = cleanClause(m[1], 80);
    if (role && role.length >= 2 && !/^(bit|little|lot|few|tiny|huge|big|small|good|bad|happy|sad|tired|busy|free)\b/i.test(role)) {
      addCandidate('work', role, 'Work / Role', 0.85, { relation: 'user_work_or_role', value: role });
    }
  }

  // 4. Preferences & tools
  for (const m of text.matchAll(/\b(?:i prefer|my favorite|i (?:really )?(?:like|love|hate|dislike))\s+([^.?!;\n]{3,95})/gi)) {
    const pref = cleanClause(m[1], 90);
    if (pref && pref.length >= 3) {
      addCandidate('preference', pref, 'Preference', 0.82, { value: pref });
    }
  }

  // 5. Explicit memory instructions & "my <attribute> is <value>"
  for (const m of text.matchAll(/\b(?:remember that|remember my|save this:?|note that|keep in mind(?: that)?)\s+([^.?!;\n]{4,140})/gi)) {
    const fact = cleanClause(m[1], 130);
    if (fact && fact.length >= 4) {
      addCandidate('fact', fact, 'Saved Fact', 0.9, { value: fact });
    }
  }
  for (const m of text.matchAll(/\bmy\s+([a-zA-Z][a-zA-Z0-9\s-]{1,32}?)\s+is\s+([^.?!;\n]{2,90})/gi)) {
    const attr = String(m[1] || '').trim().toLowerCase();
    const val = cleanClause(m[2], 80);
    if (
      attr &&
      val &&
      !['name', 'favorite', 'exam', 'meeting', 'interview', 'deadline', 'appointment', 'flight', 'presentation'].includes(attr) &&
      !attr.startsWith('favorite ')
    ) {
      addCandidate('fact', `${attr}: ${val}`, `Fact (${attr})`, 0.84, { attribute: attr, value: val });
    }
  }

  // 6. Commitments & deadlines
  for (const m of text.matchAll(/\b(?:i promised(?: to)?|remind me to|i need to|don'?t let me forget(?: to)?|deadline for)\s+([^.?!;\n]{4,110})/gi)) {
    const item = cleanClause(m[1], 100);
    if (item && item.length >= 4) {
      addCandidate('commitment', item, 'Commitment', 0.8, { status: 'open' });
    }
  }
  for (const m of text.matchAll(/\bmy\s+(exam|meeting|interview|deadline|appointment|flight|presentation)\s+(?:is|on|at)\s+([^.?!;\n]{2,90})/gi)) {
    const kindWord = String(m[1] || '').trim().toLowerCase();
    const when = cleanClause(m[2], 80);
    if (kindWord && when) {
      addCandidate('commitment', `${kindWord} is ${when}`, 'Schedule / Deadline', 0.84, { status: 'open', eventType: kindWord, when });
    }
  }

  if (!candidates.length) return null;

  const capturedAt = new Date().toISOString();
  const storedEntities = [];
  for (const item of candidates.slice(0, 6)) {
    const ent = await upsertGraphEntity(userId, {
      name: item.name,
      type: item.type,
      attributes: {
        ...item.extraAttrs,
        source: 'chat_auto_extract',
        capturedAt
      },
      source: 'chat_auto_extract',
      confidence: item.confidence,
      verified: false
    });
    storedEntities.push(ent);
    await addEpisodicEvent(userId, {
      kind: 'fact_captured',
      title: `${item.label}: ${item.name}`.slice(0, 140),
      content: text.slice(0, 400),
      tags: ['auto_extract', item.type],
      entities: [item.name],
      source: 'chat_auto_extract',
      confidence: item.confidence,
      verified: false
    });
  }

  const primary = storedEntities[0];
  return {
    ...primary,
    extracted: storedEntities.length,
    entities: storedEntities
  };
}

/** Layer 3: Query Knowledge Graph for People, Projects, Commitments, Preferences */
export async function queryKnowledgeGraph(userId, query = '') {
  const brain = await loadUserMemory(userId);
  const q = String(query || '').trim().toLowerCase();
  const entities = Object.values(brain.graph?.entities || {});
  const matched = q
    ? entities.filter((e) => JSON.stringify(e).toLowerCase().includes(q))
    : entities.slice(0, 25);
  const matchedIds = new Set(matched.map((e) => e.id));
  const relations = (brain.graph?.relations || []).filter(
    (r) => !q || matchedIds.has(r.from) || r.to.includes(q) || r.rel.toLowerCase().includes(q)
  );
  return { entities: matched, relations };
}

/** Layer 4: Save Procedural Skill ("Show Once, Automate Forever") — atomic lock */
export async function saveProceduralSkill(userId, { name, triggerPhrases = [], description = '', parameters = [], steps = [] }) {
  return await withUserMemoryLock(userId, async (lock) => {
    const brain = await loadUserMemory(userId);
    const cleanName = String(name || 'Custom Routine').trim();
    const existingIdx = (brain.procedural || []).findIndex(
      (s) => s.name.toLowerCase() === cleanName.toLowerCase()
    );
    const skill = {
      id: existingIdx >= 0 ? brain.procedural[existingIdx].id : `skill_${crypto.randomBytes(5).toString('hex')}`,
      name: cleanName,
      triggerPhrases: (Array.isArray(triggerPhrases) ? triggerPhrases : [cleanName]).map((t) => String(t).toLowerCase().trim()).filter(Boolean),
      description: String(description || '').slice(0, 300),
      parameters: Array.isArray(parameters) ? parameters.slice(0, 10) : [],
      steps: Array.isArray(steps) ? steps.slice(0, 40) : [],
      createdAt: existingIdx >= 0 ? brain.procedural[existingIdx].createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      runCount: existingIdx >= 0 ? (brain.procedural[existingIdx].runCount || 0) : 0
    };
    if (existingIdx >= 0) brain.procedural[existingIdx] = skill;
    else brain.procedural.push(skill);
    await saveUserMemory(userId, brain, { fencingToken: lock.fencingToken });
    return skill;
  });
}

/** Layer 4: Match a spoken utterance to a learned procedural skill */
export async function matchProceduralSkill(userId, utterance) {
  const brain = await loadUserMemory(userId);
  const text = String(utterance || '').toLowerCase().trim();
  if (!text) return null;
  for (const skill of brain.procedural || []) {
    if (skill.name.toLowerCase() === text) return skill;
    for (const phrase of skill.triggerPhrases || []) {
      if (phrase && text.includes(phrase)) return skill;
    }
  }
  return null;
}

/** Nightly Sleep-Time Consolidation, Morning Brief & Reviewable Consolidation Report (atomic lock) */
export async function runSleepConsolidation(userId) {
  return await withUserMemoryLock(userId, async (lock) => {
    const brain = await loadUserMemory(userId);
    const nowMs = Date.now();
    const mergedFacts = [];
    const detectedContradictions = [];
    const prunedItems = [];

    // 1. Prune expired episodic items (past retentionDays) & deduplicate within the same hour
    const seen = new Set();
    const keptEpisodic = [];
    for (const e of brain.episodic || []) {
      const retDays = Number(e.retentionDays || 90);
      const itemMs = Date.parse(e.ts || 0);
      if (retDays > 0 && Number.isFinite(itemMs) && (nowMs - itemMs) > retDays * 86_400_000) {
        prunedItems.push({ id: e.id, title: e.title || e.kind, reason: 'retention_expired' });
        continue;
      }
      const dedupKey = `${e.kind}:${e.title}:${String(e.ts || '').slice(0, 13)}`;
      if (seen.has(dedupKey)) {
        prunedItems.push({ id: e.id, title: e.title || e.kind, reason: 'duplicate_within_hour' });
        continue;
      }
      seen.add(dedupKey);
      keptEpisodic.push(e);
    }
    brain.episodic = keptEpisodic;

    // 2. Merge whitespace/case-variant entities in Semantic Knowledge Graph & collect contradictions
    const normalizedEntities = {};
    for (const [origKey, ent] of Object.entries(brain.graph?.entities || {})) {
      if (!ent || typeof ent !== 'object') continue;
      const canonType = String(ent.type || 'entity').toLowerCase().trim();
      const canonName = String(ent.name || '').trim().replace(/\s+/g, ' ');
      const canonKey = `${canonType}:${canonName.toLowerCase()}`;

      if (normalizedEntities[canonKey]) {
        const target = normalizedEntities[canonKey];
        const prevAttrs = target.attributes || {};
        const incAttrs = ent.attributes || {};
        for (const [k, v] of Object.entries(incAttrs)) {
          if (prevAttrs[k] !== undefined && prevAttrs[k] !== null && prevAttrs[k] !== '' && v !== undefined && v !== null && String(prevAttrs[k]) !== String(v)) {
            detectedContradictions.push({
              entityKey: canonKey,
              attribute: k,
              detail: `Conflicting values for ${canonName}.${k}: "${prevAttrs[k]}" vs "${v}"`
            });
          }
        }
        target.attributes = { ...prevAttrs, ...incAttrs };
        target.confidence = Math.max(Number(target.confidence || 0.8), Number(ent.confidence || 0.8));
        target.verified = Boolean(target.verified || ent.verified);
        target.contradicts = Array.from(new Set([...(target.contradicts || []), ...(ent.contradicts || [])])).slice(-10);
        mergedFacts.push({ key: canonKey, mergedFrom: origKey, name: canonName });
      } else {
        normalizedEntities[canonKey] = {
          ...ent,
          id: canonKey,
          type: canonType,
          name: canonName || ent.name
        };
      }
    }
    brain.graph.entities = normalizedEntities;

    // 3. Scan entities with recorded contradictions
    for (const ent of Object.values(brain.graph.entities || {})) {
      if (Array.isArray(ent.contradicts) && ent.contradicts.length > 0) {
        detectedContradictions.push({
          entityKey: ent.id,
          name: ent.name,
          detail: ent.contradicts.join('; ')
        });
      }
    }

    const entities = Object.values(brain.graph?.entities || {});
    const openCommitments = entities.filter(
      (e) => e.type === 'commitment' && e.attributes?.status !== 'done'
    );
    const recent24h = (brain.episodic || []).filter(
      (e) => nowMs - Date.parse(e.ts || 0) <= 86_400_000
    );

    const consolidationReport = {
      generatedAt: new Date().toISOString(),
      userId: brain.userId,
      eventSeq: Number(brain.eventSeq || 0),
      mergedFacts,
      detectedContradictions,
      prunedItems,
      counts: {
        mergedFacts: mergedFacts.length,
        detectedContradictions: detectedContradictions.length,
        prunedItems: prunedItems.length,
        remainingEpisodic: brain.episodic.length,
        remainingEntities: entities.length
      }
    };

    brain.lastConsolidationReport = consolidationReport;
    brain.morningBrief = {
      generatedAt: consolidationReport.generatedAt,
      headline: openCommitments.length
        ? `${openCommitments.length} open commitment(s), starting with ${openCommitments[0].name}.`
        : 'All clear on open commitments today.',
      eventsLast24h: recent24h.length,
      openCommitments: openCommitments.map((c) => ({
        name: c.name,
        due: c.attributes?.due || null,
        withPerson: c.attributes?.withPerson || null
      })),
      learnedSkillsCount: (brain.procedural || []).length,
      summary: openCommitments.length
        ? `You have ${openCommitments.length} open commitment(s), including ${openCommitments[0].name}, and ${recent24h.length} logged events from yesterday.`
        : `All clear on open commitments. ${recent24h.length} events logged in the last 24 hours.`,
      consolidationReport
    };

    await saveUserMemory(userId, brain, { fencingToken: lock.fencingToken });
    return brain.morningBrief;
  });
}

/** Builds a compact text snapshot of all 4 layers for LLM system prompt injection */
export async function buildMemoryPromptSnapshot(userId, currentUtterance = '') {
  const brain = await loadUserMemory(userId);
  const lines = [];
  if (brain.working?.activeGoal) lines.push(`Active Goal: ${brain.working.activeGoal}`);
  if (brain.working?.activeApp) lines.push(`Foreground App: ${brain.working.activeApp}`);

  const topEntities = Object.values(brain.graph?.entities || {}).slice(0, 12);
  if (topEntities.length) {
    lines.push('Known Entities: ' + topEntities.map((e) => `${e.name} (${e.type})`).join(', '));
  }

  if (currentUtterance) {
    const hits = await searchEpisodicMemory(userId, currentUtterance, 3);
    if (hits.length) {
      lines.push('Relevant Past Memories: ' + hits.map((h) => `[${h.kind}] ${h.title || h.content.slice(0, 90)}`).join(' | '));
    }
  }

  if (brain.procedural?.length) {
    lines.push('Learned Routines: ' + brain.procedural.map((s) => s.name).join(', '));
  }
  return lines.join('\n');
}

/**
 * V46.1: Canonical Personal World Model
 * Aggregates verified facts (`mem_facts:<uid>`), active commitments (`mem_commitments:<uid>`),
 * recent visual observations (`mem_visual:<uid>`), open contradictions, and working memory
 * into a single structured snapshot with per-item provenance & timestamps.
 */
export async function buildPersonalWorldModel(userId = 'default', { maxSummaryChars = 900 } = {}) {
  const safeId = safeUserId(userId);
  const generatedAt = new Date().toISOString();

  const [brain, factsStore, commitmentsStore, visualStore] = await Promise.all([
    loadUserMemory(safeId),
    kvGetJson(`mem_facts:${safeId}`, null),
    kvGetJson(`mem_commitments:${safeId}`, null),
    kvGetJson(`mem_visual:${safeId}`, null)
  ]);

  const seenFactKeys = new Set();
  const facts = [];
  const rawFactItems = Array.isArray(factsStore?.items) ? factsStore.items : [];
  for (const item of rawFactItems) {
    if (!item || typeof item !== 'object') continue;
    const key = String(item.key || item.subject || item.id || '').trim().toLowerCase();
    if (key) seenFactKeys.add(key);
    facts.push({
      id: item.id || null,
      key: item.key || key,
      subject: String(item.subject || item.key || '').trim(),
      value: item.value ?? '',
      category: item.category || 'fact',
      source: item.source || 'mem_facts',
      confidence: clampConfidence(item.confidence, 0.85),
      verified: Boolean(item.verified),
      createdAt: item.createdAt || item.updatedAt || null,
      updatedAt: item.updatedAt || item.createdAt || null
    });
  }
  for (const ent of Object.values(brain.graph?.entities || {})) {
    if (!ent || typeof ent !== 'object') continue;
    if (ent.type === 'commitment') continue;
    const key = String(ent.id || `${ent.type || 'entity'}:${ent.name || ''}`).toLowerCase();
    const nameKey = String(ent.name || '').trim().toLowerCase();
    if (seenFactKeys.has(key) || (nameKey && seenFactKeys.has(nameKey))) continue;
    if (ent.verified || ent.type === 'preference' || ent.type === 'person' || ent.type === 'project' || ent.type === 'identity' || ent.type === 'location' || ent.type === 'work' || ent.type === 'fact') {
      seenFactKeys.add(key);
      facts.push({
        id: ent.id || key,
        key,
        subject: String(ent.name || key).trim(),
        value: ent.attributes && Object.keys(ent.attributes).length ? ent.attributes : ent.type,
        category: ent.type || 'entity',
        source: ent.source || 'knowledge_graph',
        confidence: clampConfidence(ent.confidence, 0.8),
        verified: Boolean(ent.verified),
        createdAt: ent.createdAt || ent.updatedAt || null,
        updatedAt: ent.updatedAt || null
      });
    }
  }
  facts.sort((a, b) => {
    if (a.verified !== b.verified) return a.verified ? -1 : 1;
    return Date.parse(b.updatedAt || 0) - Date.parse(a.updatedAt || 0);
  });

  const seenCommitKeys = new Set();
  const commitments = [];
  const rawCommitItems = Array.isArray(commitmentsStore?.items) ? commitmentsStore.items : [];
  for (const item of rawCommitItems) {
    if (!item || typeof item !== 'object') continue;
    const status = String(item.status || 'open').toLowerCase();
    if (status === 'done' || status === 'completed' || status === 'cancelled' || status === 'closed') continue;
    const key = String(item.key || item.title || item.id || '').trim().toLowerCase();
    if (key) seenCommitKeys.add(key);
    commitments.push({
      id: item.id || null,
      key: item.key || key,
      title: String(item.title || 'Untitled Commitment').trim(),
      status,
      dueAt: item.dueAt || null,
      withPerson: item.withPerson || null,
      source: item.source || 'mem_commitments',
      confidence: clampConfidence(item.confidence, 0.85),
      verified: Boolean(item.verified),
      createdAt: item.createdAt || item.updatedAt || null,
      updatedAt: item.updatedAt || item.createdAt || null
    });
  }
  for (const ent of Object.values(brain.graph?.entities || {})) {
    if (!ent || ent.type !== 'commitment') continue;
    const status = String(ent.attributes?.status || 'open').toLowerCase();
    if (status === 'done' || status === 'completed' || status === 'cancelled' || status === 'closed') continue;
    const key = String(ent.name || ent.id || '').trim().toLowerCase();
    if (key && seenCommitKeys.has(key)) continue;
    seenCommitKeys.add(key);
    commitments.push({
      id: ent.id || null,
      key,
      title: String(ent.name || 'Untitled Commitment').trim(),
      status,
      dueAt: ent.attributes?.dueAt || ent.attributes?.due || null,
      withPerson: ent.attributes?.withPerson || null,
      source: ent.source || 'knowledge_graph',
      confidence: clampConfidence(ent.confidence, 0.8),
      verified: Boolean(ent.verified),
      createdAt: ent.attributes?.capturedAt || ent.updatedAt || null,
      updatedAt: ent.updatedAt || null
    });
  }
  commitments.sort((a, b) => Date.parse(b.updatedAt || 0) - Date.parse(a.updatedAt || 0));

  const seenVisIds = new Set();
  const visualObservations = [];
  const rawVisItems = Array.isArray(visualStore?.items) ? visualStore.items : [];
  for (const item of rawVisItems.slice(-12).reverse()) {
    if (!item || typeof item !== 'object') continue;
    if (item.id) seenVisIds.add(item.id);
    visualObservations.push({
      id: item.id || null,
      summary: String(item.summary || '').trim(),
      objects: Array.isArray(item.objects) ? item.objects : [],
      textFound: String(item.textFound || ''),
      locationHint: String(item.locationHint || ''),
      source: item.source || 'mem_visual',
      confidence: clampConfidence(item.confidence, 0.8),
      verified: Boolean(item.verified),
      ts: item.ts || null
    });
  }
  for (const ep of (brain.episodic || []).slice(-40).reverse()) {
    if (!ep || (ep.kind !== 'visual_memory' && !(ep.tags || []).includes('visual_memory'))) continue;
    if (ep.id && seenVisIds.has(ep.id)) continue;
    seenVisIds.add(ep.id);
    visualObservations.push({
      id: ep.id || null,
      summary: String(ep.title || ep.content || '').trim().slice(0, 240),
      objects: Array.isArray(ep.entities) ? ep.entities : [],
      textFound: '',
      locationHint: '',
      source: ep.source || 'visual_sensor',
      confidence: clampConfidence(ep.confidence, 0.8),
      verified: Boolean(ep.verified),
      ts: ep.ts || null
    });
    if (visualObservations.length >= 12) break;
  }

  const contradictions = [];
  const rawContras = Array.isArray(factsStore?.contradictions) ? factsStore.contradictions : [];
  for (const c of rawContras) {
    if (!c || typeof c !== 'object') continue;
    const status = String(c.status || 'unresolved').toLowerCase();
    if (status === 'resolved' || status === 'dismissed') continue;
    contradictions.push({
      id: c.id || null,
      key: String(c.key || ''),
      previousValue: c.previousValue ?? null,
      newValue: c.newValue ?? null,
      detail: String(c.detail || ''),
      status,
      source: c.source || 'reconciler',
      confidence: clampConfidence(c.confidence, 0.7),
      verified: Boolean(c.verified),
      recordedAt: c.recordedAt || null
    });
  }
  for (const ent of Object.values(brain.graph?.entities || {})) {
    if (!ent || !Array.isArray(ent.contradicts) || !ent.contradicts.length) continue;
    for (const detail of ent.contradicts) {
      contradictions.push({
        id: `${ent.id}:contra`,
        key: String(ent.id || ent.name || ''),
        previousValue: null,
        newValue: null,
        detail: String(detail || ''),
        status: 'unresolved',
        source: ent.source || 'knowledge_graph',
        confidence: clampConfidence(ent.confidence, 0.7),
        verified: Boolean(ent.verified),
        recordedAt: ent.updatedAt || null
      });
    }
  }

  const workingTopic = String(
    brain.working?.activeGoal ||
    brain.working?.screenSummary ||
    brain.working?.activeApp ||
    ''
  ).trim().slice(0, 180);

  const formatTruthLabel = (item, defaultSource = 'inferred', defaultConf = 0.8) => {
    const truth = item?.verified === true ? 'verified' : 'unverified';
    const srcLabel = String(item?.source || defaultSource).trim() || defaultSource;
    const confLabel = clampConfidence(item?.confidence, defaultConf).toFixed(2);
    return `[${truth} | source=${srcLabel} | conf=${confLabel}]`;
  };

  const summaryParts = [];
  if (workingTopic) summaryParts.push(`Topic: ${workingTopic}`);
  if (facts.length) {
    const topFacts = facts.slice(0, 6).map((f) => {
      const valStr = typeof f.value === 'object' ? JSON.stringify(f.value).slice(0, 60) : String(f.value).slice(0, 60);
      return `${f.subject}=${valStr} ${formatTruthLabel(f, 'conversation', 0.85)}`;
    }).join('; ');
    summaryParts.push(`Facts: ${topFacts}`);
  }
  if (commitments.length) {
    const topCommits = commitments.slice(0, 5).map((c) => (
      `${c.title}${c.dueAt ? ` (due ${c.dueAt})` : ''} ${formatTruthLabel(c, 'conversation', 0.85)}`
    )).join('; ');
    summaryParts.push(`Commitments: ${topCommits}`);
  }
  if (contradictions.length) {
    const topContras = contradictions.slice(0, 3).map((c) => {
      const text = c.detail || `${c.key}: ${c.previousValue} vs ${c.newValue}`;
      return `${text} ${formatTruthLabel(c, 'reconciler', 0.7)}`;
    }).join('; ');
    summaryParts.push(`Open Contradictions: ${topContras}`);
  }
  if (visualObservations.length) {
    const topVis = visualObservations
      .slice(0, 3)
      .filter((v) => Boolean(v.summary))
      .map((v) => `${v.summary.slice(0, 80)} ${formatTruthLabel(v, 'vision', 0.8)}`)
      .join('; ');
    if (topVis) summaryParts.push(`Visual: ${topVis}`);
  }

  const budget = Math.max(120, Math.min(2000, Number(maxSummaryChars || 900)));
  const rawSummary = summaryParts.join(' | ');
  const summaryText = rawSummary.length > budget ? `${rawSummary.slice(0, budget - 3)}...` : rawSummary;

  return {
    userId: safeId,
    generatedAt,
    facts,
    commitments,
    contradictions,
    visualObservations,
    workingTopic,
    summaryText
  };
}
