/**
 * Arix JARVIS V45.2 — Persistent Upstash Redis State Store (Vercel Free Tier + 24/7 Worker Compatible)
 *
 * Uses the sealed Upstash Redis REST vault automatically (zero env setup required),
 * with a fast in-memory read-through L1 cache and atomic SET NX support for single-use nonces & job leases.
 */
import { resolveUpstashRedisConfig } from './vault.js';

const LOCAL_KV = new Map();
const MAX_LOCAL_KEYS = 2000;

function getRedisConfig() {
  const cfg = resolveUpstashRedisConfig();
  return cfg && cfg.url && cfg.token ? cfg : null;
}

const REDIS_UNREACHABLE = Symbol('REDIS_UNREACHABLE');

async function redisFetchRaw(commandArr) {
  const cfg = getRedisConfig();
  if (!cfg) return REDIS_UNREACHABLE;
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
    if (!resp.ok) return REDIS_UNREACHABLE;
    const data = await resp.json();
    return data?.result ?? null;
  } catch {
    return REDIS_UNREACHABLE;
  }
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

export async function kvGetJson(key, defaultValue = null) {
  const fullKey = `arix:jarvis:${key}`;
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

export async function kvSetJson(key, value, ttlSeconds = 86400 * 30) {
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
 * Atomic single-use lock / nonce reservation (`SET key value EX ttl NX`).
 * Returns `true` only if this caller won the atomic reservation; `false` if already claimed.
 */
export async function kvSetIfNotExists(key, value = '1', ttlSeconds = 180) {
  const fullKey = `arix:jarvis:${key}`;
  const now = Date.now();
  const ttl = Math.max(5, Math.floor(Number(ttlSeconds || 180)));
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
  LOCAL_KV.delete(fullKey);
  await redisFetch(['DEL', fullKey]);
  return true;
}

export async function kvPing() {
  const res = await redisFetch(['PING']);
  return res === 'PONG';
}

export function getPersistenceMode() {
  return getRedisConfig() ? 'upstash_redis_sealed' : 'warm_memory';
}
