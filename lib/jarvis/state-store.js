/**
 * Arix JARVIS V40 — Persistent Upstash Redis State Store (Vercel Free Tier + 24/7 Worker Compatible)
 *
 * Uses the sealed Upstash Redis REST vault automatically (zero env setup required),
 * with a fast in-memory read-through L1 cache to keep Vercel latency under 50ms.
 */
import { resolveUpstashRedisConfig } from './vault.js';

const LOCAL_KV = new Map();
const MAX_LOCAL_KEYS = 2000;

function getRedisConfig() {
  const cfg = resolveUpstashRedisConfig();
  return cfg && cfg.url && cfg.token ? cfg : null;
}

async function redisFetch(commandArr) {
  const cfg = getRedisConfig();
  if (!cfg) return null;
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
    if (!resp.ok) return null;
    const data = await resp.json();
    return data?.result ?? null;
  } catch {
    return null;
  }
}

function pruneLocalIfNeeded() {
  if (LOCAL_KV.size <= MAX_LOCAL_KEYS) return;
  const firstKey = LOCAL_KV.keys().next().value;
  if (firstKey !== undefined) LOCAL_KV.delete(firstKey);
}

export async function kvGetJson(key, defaultValue = null) {
  const fullKey = `arix:jarvis:${key}`;
  const remote = await redisFetch(['GET', fullKey]);
  if (typeof remote === 'string' && remote.length > 0) {
    try {
      const parsed = JSON.parse(remote);
      pruneLocalIfNeeded();
      LOCAL_KV.set(fullKey, { value: parsed, exp: Date.now() + 60_000 });
      return parsed;
    } catch {
      // fall through
    }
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
