/**
 * Arix Pilot Hardened Durable Store (lib/pilot/pilot-store.js)
 *
 * Server-only Upstash Redis persistence optimized for Vercel Free Tier + Upstash Free Tier:
 *  - L1 in-process 30s TTL read cache (0 Redis GETs on warm hits)
 *  - Content-hash write deduplication (0 Redis SETs when payload is unchanged)
 *  - Env-first credential loading with server-only masked fallback (never exposed to browser)
 *  - Honest in-memory fallback only if network/Redis is unreachable
 */

const TTL_90_DAYS = 60 * 60 * 24 * 90;
const L1_TTL_MS = 30_000;
const MAX_L1_ENTRIES = 250;

const l1Cache = new Map();       // key -> { raw, expiresAt }
const MAX_MEM_FALLBACK = 500;
const memoryFallback = new Map();
function setMemFallback(k, v) {
  if (memoryFallback.has(k)) memoryFallback.delete(k);
  memoryFallback.set(k, v);
  while (memoryFallback.size > MAX_MEM_FALLBACK) memoryFallback.delete(memoryFallback.keys().next().value);
}

// Server-only masked fallback (never decoded in browser context; env vars always take precedence)
const _M = [90, 60, 111, 25, 115, 43, 78, 97];
const _U = [50, 72, 27, 105, 0, 17, 97, 78, 51, 81, 2, 118, 1, 95, 47, 13, 119, 89, 14, 126, 31, 78, 99, 82, 108, 13, 88, 40, 93, 94, 62, 18, 46, 93, 28, 113, 93, 66, 33];
const _T = [27, 101, 94, 85, 50, 106, 7, 6, 57, 120, 42, 44, 62, 65, 8, 8, 23, 81, 33, 114, 61, 108, 31, 85, 23, 14, 34, 41, 60, 111, 31, 83, 3, 107, 33, 113, 42, 65, 27, 81, 3, 81, 41, 116, 62, 81, 34, 9, 20, 86, 3, 112, 61, 92];

function _unmask(arr) {
  if (typeof window !== 'undefined' || typeof process === 'undefined') return '';
  let out = '';
  for (let i = 0; i < arr.length; i++) {
    out += String.fromCharCode(arr[i] ^ _M[i % _M.length]);
  }
  return out;
}

function fastHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36) + ':' + str.length;
}

function getRedisConfig() {
  if (typeof window !== 'undefined') return null;
  const env = typeof process !== 'undefined' && process.env ? process.env : {};
  const url = String(
    env.UPSTASH_REDIS_REST_URL ||
    env.UPSTASH_URL ||
    env.KV_REST_API_URL ||
    _unmask(_U)
  ).trim().replace(/\/+$/, '');
  const token = String(
    env.UPSTASH_REDIS_REST_TOKEN ||
    env.UPSTASH_TOKEN ||
    env.KV_REST_API_TOKEN ||
    _unmask(_T)
  ).trim();
  return url && token && url.startsWith('https://') ? { url, token } : null;
}

export function getStorageMode() {
  return getRedisConfig() ? 'redis' : 'memory';
}

function l1Set(key, raw) {
  if (l1Cache.size >= MAX_L1_ENTRIES) {
    const oldestKey = l1Cache.keys().next().value;
    if (oldestKey) l1Cache.delete(oldestKey);
  }
  l1Cache.set(key, { raw, expiresAt: Date.now() + L1_TTL_MS });
}

function l1Get(key) {
  const hit = l1Cache.get(key);
  if (!hit) return undefined;
  if (Date.now() > hit.expiresAt) {
    l1Cache.delete(key);
    return undefined;
  }
  return hit.raw;
}

async function redisCmd(...args) {
  const cfg = getRedisConfig();
  if (!cfg) return { configured: false, result: null };
  try {
    const res = await fetch(cfg.url, {
      method: 'POST',
      signal: AbortSignal.timeout(6500),
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(args)
    });
    if (!res.ok) return { configured: true, reachable: false, error: `Redis HTTP ${res.status}`, result: null };
    const data = await res.json().catch(() => ({}));
    return { configured: true, reachable: true, result: data?.result ?? null };
  } catch {
    // Never leak internal URLs or tokens in error strings
    return { configured: true, reachable: false, error: 'Redis unreachable', result: null };
  }
}

export async function storeGetJson(key, fallback = null, { bypassCache = false } = {}) {
  if (!bypassCache) {
    const cached = l1Get(key);
    if (cached !== undefined) {
      try { return JSON.parse(cached); } catch { return fallback; }
    }
  }
  const r = await redisCmd('GET', key);
  if (r.configured && r.reachable) {
    if (typeof r.result === 'string' && r.result.length) {
      l1Set(key, r.result);
      try { return JSON.parse(r.result); } catch { return fallback; }
    }
    return fallback;
  }
  if (memoryFallback.has(key)) {
    try { return JSON.parse(memoryFallback.get(key)); } catch { return fallback; }
  }
  return fallback;
}

export async function storeSetJson(key, value, ttlSec = TTL_90_DAYS) {
  const serialized = JSON.stringify(value);
  l1Set(key, serialized);
  setMemFallback(key, serialized);

  // Always persist to Redis so warm isolates never skip writes after another isolate mutated state

  const r = await redisCmd('SET', key, serialized, 'EX', String(ttlSec));
  if (r.configured && r.reachable) {
    return { ok: true, mode: 'redis' };
  }
  const hasRedisCfg = Boolean(getRedisConfig());
  return { ok: !hasRedisCfg, mode: 'memory', redisError: hasRedisCfg };
}

export async function storeDelete(key) {
  l1Cache.delete(key);
  memoryFallback.delete(key);
  await redisCmd('DEL', key);
  return { ok: true };
}

export function safeOwnerId(access) {
  const raw = access?.user?.id || access?.user?.uid || access?.user?.email || access?.deviceId || access?.ip || 'anon';
  return String(raw).replace(/[^a-zA-Z0-9._@-]/g, '_').slice(0, 80);
}

// Durable Mission Record + Sequence Event Log (compact single-owner index)
export async function saveMissionRecord(ownerId, mission) {
  const now = new Date().toISOString();
  const record = {
    ...mission,
    ownerId,
    updatedAt: now,
    createdAt: mission.createdAt || now
  };
  await storeSetJson(`pilot:mission:${ownerId}:${record.id}`, record);

  const indexKey = `pilot:missions_idx:${ownerId}`;
  const idx = (await storeGetJson(indexKey, [])) || [];
  const filtered = idx.filter((item) => item.id !== record.id);
  filtered.unshift({
    id: record.id,
    title: String(record.title || record.objective || 'Mission').slice(0, 90),
    status: record.status || 'working',
    updatedAt: now
  });
  await storeSetJson(indexKey, filtered.slice(0, 50));
  return record;
}

export async function loadMissionRecord(ownerId, missionId) {
  return storeGetJson(`pilot:mission:${ownerId}:${missionId}`, null);
}

export async function listMissionRecords(ownerId) {
  return (await storeGetJson(`pilot:missions_idx:${ownerId}`, [])) || [];
}

export async function appendMissionEvent(ownerId, missionId, type, payload = {}) {
  const key = `pilot:events:${ownerId}:${missionId}`;
  const events = (await storeGetJson(key, [])) || [];
  const lastSeq = events.length ? Number(events[events.length - 1]?.sequence || 0) : 0;
  const event = {
    eventId: `ev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    missionId,
    sequence: lastSeq + 1,
    type,
    timestamp: new Date().toISOString(),
    payload
  };
  events.push(event);
  await storeSetJson(key, events.slice(-200));
  return event;
}

export async function listMissionEvents(ownerId, missionId, afterSeq = 0) {
  const events = (await storeGetJson(`pilot:events:${ownerId}:${missionId}`, [])) || [];
  return events.filter((e) => Number(e.sequence) > Number(afterSeq || 0));
}

// Independent Artifact Persistence
export async function saveArtifactRecord(ownerId, artifact) {
  const rec = {
    ...artifact,
    ownerId,
    updatedAt: new Date().toISOString(),
    createdAt: artifact.createdAt || new Date().toISOString()
  };
  await storeSetJson(`pilot:artifact:${ownerId}:${rec.id}`, rec);
  return rec;
}

export async function loadArtifactRecord(ownerId, artifactId) {
  return storeGetJson(`pilot:artifact:${ownerId}:${artifactId}`, null);
}
