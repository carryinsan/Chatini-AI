/**
 * Arix JARVIS V45 — Pillar 5: Living 4-Layer Memory & Personal World Model
 *
 * Layer 1 — Working Memory: active conversation, screen/camera state, running tasks.
 * Layer 2 — Episodic Memory: timestamped searchable timeline with dense vector + BM25 hybrid search.
 * Layer 3 — Semantic Knowledge Graph: entities (people, projects, commitments, preferences) + relations.
 * Layer 4 — Procedural Memory ("Show Once, Automate Forever"): learned reusable voice & GUI routines.
 * Nightly Sleep-Time Consolidation + Auto Fact/Commitment Extraction + Explicit Forget/Delete API.
 */
import crypto from 'node:crypto';
import { kvGetJson, kvSetJson, getPersistenceMode } from './state-store.js';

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
  const safeId = String(userId || 'default').replace(/[^a-zA-Z0-9._:@-]/g, '_').slice(0, 64);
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
  const safeId = String(userId || 'default').replace(/[^a-zA-Z0-9._:@-]/g, '_').slice(0, 64);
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
  const safeId = String(userId || 'default').replace(/[^a-zA-Z0-9._:@-]/g, '_').slice(0, 64);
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
    morningBrief: null
  };
}

export async function loadUserMemory(userId = 'default') {
  const safeId = String(userId || 'default').replace(/[^a-zA-Z0-9._:@-]/g, '_').slice(0, 64);
  const existing = await kvGetJson(`mem:${safeId}`, null);
  return existing && typeof existing === 'object' ? existing : emptyBrain(safeId);
}

export async function saveUserMemory(userId, brain) {
  const safeId = String(userId || 'default').replace(/[^a-zA-Z0-9._:@-]/g, '_').slice(0, 64);
  brain.updatedAt = new Date().toISOString();
  if (Array.isArray(brain.episodic) && brain.episodic.length > 300) {
    brain.episodic = brain.episodic.slice(-300);
  }
  if (Array.isArray(brain.graph?.relations) && brain.graph.relations.length > 500) {
    brain.graph.relations = brain.graph.relations.slice(-500);
  }
  await kvSetJson(`mem:${safeId}`, brain, 86400 * 60);
  return brain;
}

/** Layer 1: Update Working Memory */
export async function updateWorkingMemory(userId, patch = {}) {
  const brain = await loadUserMemory(userId);
  brain.working = {
    ...(brain.working || {}),
    ...(patch || {}),
    updatedAt: new Date().toISOString()
  };
  await saveUserMemory(userId, brain);
  return brain.working;
}

/** Layer 2: Append Episodic Event */
export async function addEpisodicEvent(userId, { kind = 'conversation', title = '', content = '', tags = [], entities = [] }) {
  const brain = await loadUserMemory(userId);
  const combined = `${title} ${content} ${(tags || []).join(' ')} ${(entities || []).join(' ')}`.trim();
  const entry = {
    id: `ep_${crypto.randomBytes(6).toString('hex')}`,
    ts: new Date().toISOString(),
    kind: String(kind || 'conversation'),
    title: String(title || '').slice(0, 160),
    content: String(content || '').slice(0, 2000),
    tags: Array.isArray(tags) ? tags.slice(0, 12).map(String) : [],
    entities: Array.isArray(entities) ? entities.slice(0, 12).map(String) : []
  };
  brain.episodic.push(entry);
  await saveUserMemory(userId, brain);
  const embedding = await computeSemanticEmbedding(combined);
  if (embedding) {
    await upsertVectorRecord(userId, entry.id, embedding, { kind: entry.kind, title: entry.title });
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
    entities: Array.isArray(objects) ? objects.slice(0, 8) : []
  });
}

export async function searchVisualMemory(userId, query, limit = 5) {
  const hits = await searchEpisodicMemory(userId, query, limit * 3);
  return hits.filter((h) => h.kind === 'visual_memory' || (h.tags || []).includes('visual_memory')).slice(0, limit);
}

/** V45: Explicit Forget / Delete Memory (episodic event by ID or matching query, and/or graph entity) */
export async function deleteMemoryItem(userId, { id = '', query = '', entityKey = '' } = {}) {
  const safeId = String(userId || 'default').replace(/[^a-zA-Z0-9._:@-]/g, '_').slice(0, 64);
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
      await deleteVectorRecords(userId, removedIds);
      await kvSetJson(`memvec:${safeId}`, vecStore);
    }
    for (const [k, ent] of Object.entries(brain.graph?.entities || {})) {
      if (k.toLowerCase().includes(q) || String(ent?.name || '').toLowerCase().includes(q)) {
        delete brain.graph.entities[k];
        removedEntities++;
      }
    }
  }

  await saveUserMemory(safeId, brain);
  return { ok: true, removedEpisodic, removedEntities, persistence: getPersistenceMode() };
}

/** Layer 3: Upsert Entity & Relations in Semantic Knowledge Graph */
export async function upsertGraphEntity(userId, { name, type = 'person', attributes = {}, relations = [] }) {
  const brain = await loadUserMemory(userId);
  const key = `${String(type).toLowerCase()}:${String(name || '').trim().toLowerCase()}`;
  const prev = brain.graph.entities[key] || { id: key, type, name: String(name || '').trim(), attributes: {} };
  brain.graph.entities[key] = {
    ...prev,
    name: String(name || prev.name).trim(),
    type: String(type || prev.type).toLowerCase(),
    attributes: { ...(prev.attributes || {}), ...(attributes || {}) },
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
        ts: new Date().toISOString()
      });
    }
  }
  await saveUserMemory(userId, brain);
  return brain.graph.entities[key];
}

/** V45: Zero-latency heuristic extraction of commitments & preferences from natural turns */
export async function autoExtractAndStoreFacts(userId, utterance = '') {
  const text = String(utterance || '').trim();
  if (text.length < 12) return null;
  const commitMatch = text.match(/\b(?:i promised|remind me to|i need to|don'?t let me forget to|deadline for)\s+([^.?!]{4,90})/i);
  if (commitMatch) {
    const item = commitMatch[1].trim();
    return await upsertGraphEntity(userId, {
      name: item,
      type: 'commitment',
      attributes: { status: 'open', source: 'auto_extract', capturedAt: new Date().toISOString() }
    });
  }
  const prefMatch = text.match(/\b(?:i prefer|my favorite|always call me|remember that i)\s+([^.?!]{4,90})/i);
  if (prefMatch) {
    const pref = prefMatch[1].trim();
    return await upsertGraphEntity(userId, {
      name: pref,
      type: 'preference',
      attributes: { source: 'auto_extract', capturedAt: new Date().toISOString() }
    });
  }
  return null;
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

/** Layer 4: Save Procedural Skill ("Show Once, Automate Forever") */
export async function saveProceduralSkill(userId, { name, triggerPhrases = [], description = '', parameters = [], steps = [] }) {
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
  await saveUserMemory(userId, brain);
  return skill;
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

/** Nightly Sleep-Time Consolidation & Morning Brief Generator */
export async function runSleepConsolidation(userId) {
  const brain = await loadUserMemory(userId);
  const entities = Object.values(brain.graph?.entities || {});
  const openCommitments = entities.filter(
    (e) => e.type === 'commitment' && e.attributes?.status !== 'done'
  );
  const recent24h = (brain.episodic || []).filter(
    (e) => Date.now() - Date.parse(e.ts || 0) <= 86_400_000
  );

  // Deduplicate exact episodic titles within the same hour
  const seen = new Set();
  brain.episodic = (brain.episodic || []).filter((e) => {
    const key = `${e.kind}:${e.title}:${String(e.ts || '').slice(0, 13)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  brain.morningBrief = {
    generatedAt: new Date().toISOString(),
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
      : `All clear on open commitments. ${recent24h.length} events logged in the last 24 hours.`
  };

  await saveUserMemory(userId, brain);
  return brain.morningBrief;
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
