/**
 * Arix JARVIS V46.2 — Persistent Upstash Redis State Store (Vercel Free Tier + 24/7 Worker Compatible)
 *
 * Uses ordered Upstash Redis REST failover candidates (env -> upstash-primary -> sealed-vault),
 * with a 60s healthy-candidate cache so steady-state requests make only 1 fetch,
 * a fast in-memory read-through L1 cache, strict durable read/write honesty,
 * strict production durability checks (`isProductionRuntime()`),
 * opt-in offline test-only in-memory store double (`NODE_ENV=test` + `ARIX_TEST_IN_MEMORY_STORE=1`),
 * atomic SET NX support for single-use nonces & job leases, atomic INCR, and Lua EVAL.
 */
import { resolveUpstashRedisConfig, resolveUpstashRedisCandidates } from './vault.js';

const LOCAL_KV = new Map();
const LOCAL_COUNTERS = new Map();
const TEST_MEMORY_KV = new Map();
const TEST_MEMORY_COUNTERS = new Map();
const MAX_LOCAL_KEYS = 2000;
const HEALTHY_CANDIDATE_TTL_MS = 60_000;

let _lastHealthyCandidate = null;

export function resetRedisHealthyCache() {
  _lastHealthyCandidate = null;
}

export function isProductionRuntime() {
  const env = globalThis.process?.env || {};
  return env.VERCEL === '1' || env.NODE_ENV === 'production';
}

export function isTestInMemoryStoreEnabled() {
  const env = globalThis.process?.env || {};
  return (
    env.NODE_ENV === 'test' &&
    env.ARIX_TEST_IN_MEMORY_STORE === '1' &&
    env.VERCEL !== '1' &&
    env.NODE_ENV !== 'production'
  );
}

export function resetTestInMemoryStore() {
  TEST_MEMORY_KV.clear();
  TEST_MEMORY_COUNTERS.clear();
  LOCAL_KV.clear();
  LOCAL_COUNTERS.clear();
  _lastHealthyCandidate = null;
}

function getTestEntry(fullKey) {
  const hit = TEST_MEMORY_KV.get(fullKey);
  if (!hit) return null;
  if (hit.exp && hit.exp <= Date.now()) {
    TEST_MEMORY_KV.delete(fullKey);
    return null;
  }
  return hit;
}

function getRedisConfig() {
  const cfg = resolveUpstashRedisConfig();
  return cfg && cfg.url && cfg.token ? cfg : null;
}

function getOrderedRedisCandidates() {
  const candidates = resolveUpstashRedisCandidates();
  if (!candidates.length) return [];
  if (_lastHealthyCandidate && _lastHealthyCandidate.expiresAt > Date.now()) {
    const idx = candidates.findIndex(
      (c) => c.url === _lastHealthyCandidate.url && c.token === _lastHealthyCandidate.token
    );
    if (idx > 0) {
      return [candidates[idx], ...candidates.slice(0, idx), ...candidates.slice(idx + 1)];
    }
  } else if (_lastHealthyCandidate) {
    _lastHealthyCandidate = null;
  }
  return candidates;
}

const REDIS_UNREACHABLE = Symbol('REDIS_UNREACHABLE');

async function redisFetchRaw(commandArr) {
  const candidates = getOrderedRedisCandidates();
  if (!candidates.length) return REDIS_UNREACHABLE;

  for (const cfg of candidates) {
    try {
      const resp = await fetch(cfg.url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(commandArr),
        signal: AbortSignal.timeout(4500)
      });
      if (!resp.ok) {
        if (_lastHealthyCandidate && _lastHealthyCandidate.url === cfg.url) {
          _lastHealthyCandidate = null;
        }
        continue;
      }
      const data = await resp.json();
      if (data && data.error) {
        if (_lastHealthyCandidate && _lastHealthyCandidate.url === cfg.url) {
          _lastHealthyCandidate = null;
        }
        continue;
      }
      _lastHealthyCandidate = {
        url: cfg.url,
        token: cfg.token,
        source: cfg.source,
        expiresAt: Date.now() + HEALTHY_CANDIDATE_TTL_MS
      };
      return data?.result ?? null;
    } catch {
      if (_lastHealthyCandidate && _lastHealthyCandidate.url === cfg.url) {
        _lastHealthyCandidate = null;
      }
      continue;
    }
  }

  return REDIS_UNREACHABLE;
}

async function redisFetch(commandArr) {
  const res = await redisFetchRaw(commandArr);
  return res === REDIS_UNREACHABLE ? null : res;
}

function pruneLocalIfNeeded() {
  if (LOCAL_KV.size <= MAX_LOCAL_KEYS) return;
  const firstKey = LOCAL_KV.keys().next().value;
  if (firstKey !== undefined) LOCAL_KV.delete(firstKey);
}

export async function kvGetJsonStrict(key, defaultValue = null) {
  const fullKey = `arix:jarvis:${key}`;
  if (isTestInMemoryStoreEnabled()) {
    const hit = getTestEntry(fullKey);
    if (hit) {
      try {
        return { ok: true, reachable: true, found: true, value: JSON.parse(hit.raw), backend: 'test-memory' };
      } catch {
        return { ok: true, reachable: true, found: false, value: defaultValue, backend: 'test-memory' };
      }
    }
    return { ok: true, reachable: true, found: false, value: defaultValue, backend: 'test-memory' };
  }

  const cfg = getRedisConfig();
  if (cfg !== null) {
    const remote = await redisFetchRaw(['GET', fullKey]);
    if (remote === REDIS_UNREACHABLE) {
      return { ok: false, reachable: false, found: false, value: defaultValue };
    }
    if (typeof remote === 'string' && remote.length > 0) {
      try {
        const parsed = JSON.parse(remote);
        pruneLocalIfNeeded();
        LOCAL_KV.set(fullKey, { value: parsed, exp: Date.now() + 60_000 });
        return { ok: true, reachable: true, found: true, value: parsed };
      } catch {
        return { ok: true, reachable: true, found: false, value: defaultValue };
      }
    }
    LOCAL_KV.delete(fullKey);
    return { ok: true, reachable: true, found: false, value: defaultValue };
  }

  if (isProductionRuntime()) {
    return { ok: false, reachable: false, found: false, value: defaultValue, error: 'DURABLE_STORE_UNAVAILABLE' };
  }

  const hit = LOCAL_KV.get(fullKey);
  if (hit && (!hit.exp || hit.exp > Date.now())) {
    return { ok: true, reachable: true, found: true, value: hit.value };
  }
  return { ok: true, reachable: true, found: false, value: defaultValue };
}

export async function kvGetJson(key, defaultValue = null) {
  const fullKey = `arix:jarvis:${key}`;
  if (isTestInMemoryStoreEnabled()) {
    const hit = getTestEntry(fullKey);
    if (!hit) return defaultValue;
    try {
      return JSON.parse(hit.raw);
    } catch {
      return defaultValue;
    }
  }

  const remote = await redisFetchRaw(['GET', fullKey]);
  if (remote !== REDIS_UNREACHABLE) {
    if (typeof remote === 'string' && remote.length > 0) {
      try {
        const parsed = JSON.parse(remote);
        pruneLocalIfNeeded();
        LOCAL_KV.set(fullKey, { value: parsed, exp: Date.now() + 60_000 });
        return parsed;
      } catch {
        return defaultValue;
      }
    }
    // Authoritative Redis miss/deletion: evict stale local cache instead of resurrecting deleted keys
    LOCAL_KV.delete(fullKey);
    return defaultValue;
  }
  const hit = LOCAL_KV.get(fullKey);
  if (hit && (!hit.exp || hit.exp > Date.now())) {
    return hit.value;
  }
  return defaultValue;
}

export async function kvSetJsonDurable(key, value, ttlSeconds = 86400 * 30) {
  const fullKey = `arix:jarvis:${key}`;
  const serialized = JSON.stringify(value);
  if (isTestInMemoryStoreEnabled()) {
    TEST_MEMORY_KV.set(fullKey, {
      raw: serialized,
      exp: ttlSeconds > 0 ? Date.now() + Math.floor(ttlSeconds) * 1000 : 0
    });
    return { ok: true, durable: true, backend: 'test-memory' };
  }

  const cfg = getRedisConfig();
  if (cfg !== null) {
    const cmd = ttlSeconds > 0
      ? ['SET', fullKey, serialized, 'EX', String(Math.floor(ttlSeconds))]
      : ['SET', fullKey, serialized];
    const res = await redisFetchRaw(cmd);
    if (res === 'OK') {
      pruneLocalIfNeeded();
      LOCAL_KV.set(fullKey, {
        value,
        exp: ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : 0
      });
      return { ok: true, durable: true, backend: 'upstash-redis' };
    }
    return { ok: false, durable: false, error: 'DURABLE_STORE_UNAVAILABLE' };
  }

  if (isProductionRuntime()) {
    return { ok: false, durable: false, error: 'DURABLE_STORE_UNAVAILABLE' };
  }

  pruneLocalIfNeeded();
  LOCAL_KV.set(fullKey, {
    value,
    exp: ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : 0
  });
  return { ok: true, durable: false, backend: 'local-memory' };
}

export async function kvSetJson(key, value, ttlSeconds = 86400 * 30, { requireDurable = false } = {}) {
  if (isTestInMemoryStoreEnabled()) {
    const fullKey = `arix:jarvis:${key}`;
    TEST_MEMORY_KV.set(fullKey, {
      raw: JSON.stringify(value),
      exp: ttlSeconds > 0 ? Date.now() + Math.floor(ttlSeconds) * 1000 : 0
    });
    return true;
  }
  if (requireDurable) {
    const res = await kvSetJsonDurable(key, value, ttlSeconds);
    return Boolean(res.ok && res.durable);
  }
  const fullKey = `arix:jarvis:${key}`;
  const serialized = JSON.stringify(value);
  pruneLocalIfNeeded();
  LOCAL_KV.set(fullKey, {
    value,
    exp: ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : 0
  });
  const cfg = getRedisConfig();
  if (cfg) {
    if (ttlSeconds > 0) {
      await redisFetch(['SET', fullKey, serialized, 'EX', String(Math.floor(ttlSeconds))]);
    } else {
      await redisFetch(['SET', fullKey, serialized]);
    }
  }
  return true;
}

/**
 * Atomic monotonic counter (`INCR`) backed by Redis with in-process monotonic fallback.
 */
export async function kvIncr(key) {
  const fullKey = `arix:jarvis:${key}`;
  if (isTestInMemoryStoreEnabled()) {
    const next = (TEST_MEMORY_COUNTERS.get(fullKey) || 0) + 1;
    TEST_MEMORY_COUNTERS.set(fullKey, next);
    return next;
  }
  const cfg = getRedisConfig();
  if (cfg !== null) {
    const res = await redisFetchRaw(['INCR', fullKey]);
    if (res !== REDIS_UNREACHABLE && Number.isFinite(Number(res))) {
      const val = Number(res);
      const prev = LOCAL_COUNTERS.get(fullKey) || 0;
      LOCAL_COUNTERS.set(fullKey, Math.max(prev, val));
      return val;
    }
  }
  const next = (LOCAL_COUNTERS.get(fullKey) || 0) + 1;
  LOCAL_COUNTERS.set(fullKey, next);
  return next;
}

/**
 * Execute an atomic Lua script on Redis (`EVAL script numkeys key... arg...`).
 * Returns `null` if Redis is not configured or unreachable.
 */
export async function kvEval(script, keys = [], args = []) {
  if (isTestInMemoryStoreEnabled()) {
    return null;
  }
  const keyArr = (Array.isArray(keys) ? keys : []).map((k) => {
    const s = String(k || '');
    return s.startsWith('arix:jarvis:') ? s : `arix:jarvis:${s}`;
  });
  const argArr = (Array.isArray(args) ? args : []).map((a) => String(a ?? ''));
  const res = await redisFetchRaw(['EVAL', String(script || ''), String(keyArr.length), ...keyArr, ...argArr]);
  return res === REDIS_UNREACHABLE ? null : res;
}

/**
 * Atomic single-use lock / nonce reservation (`SET key value EX ttl NX`).
 * Returns `true` only if this caller won the atomic reservation; `false` if already claimed.
 */
export async function kvSetIfNotExists(key, value = '1', ttlSeconds = 180) {
  const fullKey = `arix:jarvis:${key}`;
  const now = Date.now();
  const ttl = Math.max(5, Math.floor(Number(ttlSeconds || 180)));

  if (isTestInMemoryStoreEnabled()) {
    const existing = getTestEntry(fullKey);
    if (existing) return false;
    TEST_MEMORY_KV.set(fullKey, {
      raw: JSON.stringify(String(value)),
      exp: now + ttl * 1000
    });
    return true;
  }

  const existingLocal = LOCAL_KV.get(fullKey);
  if (existingLocal && (!existingLocal.exp || existingLocal.exp > now)) {
    return false;
  }

  const cfg = getRedisConfig();
  if (cfg) {
    const res = await redisFetch(['SET', fullKey, String(value), 'EX', String(ttl), 'NX']);
    // Upstash returns 'OK' when key was newly set, null when key already existed (or network error)
    if (res === 'OK') {
      pruneLocalIfNeeded();
      LOCAL_KV.set(fullKey, { value, exp: now + ttl * 1000 });
      return true;
    }
    if (res === null) {
      // Key already exists OR Redis unreachable: fail-closed when Redis is configured
      const check = await redisFetch(['GET', fullKey]);
      if (check !== null) {
        pruneLocalIfNeeded();
        LOCAL_KV.set(fullKey, { value: check, exp: now + ttl * 1000 });
      }
      return false;
    }
  }

  // Fallback to local process atomic claim when Redis is unreachable
  pruneLocalIfNeeded();
  LOCAL_KV.set(fullKey, { value, exp: now + ttl * 1000 });
  return true;
}

export async function kvDelete(key) {
  const fullKey = `arix:jarvis:${key}`;
  if (isTestInMemoryStoreEnabled()) {
    TEST_MEMORY_KV.delete(fullKey);
    return true;
  }
  LOCAL_KV.delete(fullKey);
  await redisFetch(['DEL', fullKey]);
  return true;
}

export async function kvPing() {
  if (isTestInMemoryStoreEnabled()) return true;
  const res = await redisFetch(['PING']);
  return res === 'PONG';
}

export function getPersistenceMode() {
  if (isTestInMemoryStoreEnabled()) return 'test-memory';
  return getRedisConfig() ? 'upstash_redis_sealed' : 'warm_memory';
}

/**
 * V46.2 structured durability-aware API aliases (`getJson`, `setJson`, `deleteKey`, `atomicSetIfAbsent`).
 */
export async function getJson(key, defaultValue = null) {
  return await kvGetJson(key, defaultValue);
}

export async function setJson(key, value, ttlSeconds = 86400 * 30, { requireDurable = false } = {}) {
  const res = await kvSetJsonDurable(key, value, ttlSeconds);
  if (!res.ok || ((requireDurable || isProductionRuntime()) && !res.durable)) {
    return { ok: false, durable: false, error: res.error || 'DURABLE_STORE_UNAVAILABLE' };
  }
  return res;
}

export async function deleteKey(key) {
  if (isTestInMemoryStoreEnabled()) {
    TEST_MEMORY_KV.delete(`arix:jarvis:${key}`);
    return { ok: true, durable: true, backend: 'test-memory' };
  }
  await kvDelete(key);
  return {
    ok: true,
    durable: Boolean(getRedisConfig()),
    backend: getRedisConfig() ? 'upstash-redis' : 'local-memory'
  };
}

export async function atomicSetIfAbsent(key, value = '1', ttlSeconds = 180) {
  if (isTestInMemoryStoreEnabled()) {
    const acquired = await kvSetIfNotExists(key, value, ttlSeconds);
    return { ok: acquired, acquired, durable: true, backend: 'test-memory' };
  }
  const acquired = await kvSetIfNotExists(key, value, ttlSeconds);
  return {
    ok: acquired,
    acquired,
    durable: Boolean(getRedisConfig()),
    backend: getRedisConfig() ? 'upstash-redis' : 'local-memory'
  };
}
