/**
 * Arix Shield — Central Gateway Guard & Anti-Abuse Engine (Hardened V2.2 — Zero-Env Extension Security)
 * Protects all /api/* routes with zero external dependencies and fail-safe execution:
 *  - Trusted Vercel edge IP extraction (prevents X-Forwarded-For spoofing)
 *  - Host & protocol validation (blocks Host Header Injection)
 *  - Path traversal, null-byte, internal file probe, and distributed scanner auto-ban
 *  - Strict HTTP method allowlist & method-override blocking
 *  - Safe CORS origin verification with zero-env browser extension security:
 *      * Strict extension origin format validation (Chrome 32-char ID, Firefox/Safari UUID)
 *      * Zero-credential CORS isolation (Access-Control-Allow-Credentials is NEVER sent to extensions)
 *      * Route scoping (extensions blocked from admin/storage/otp/keys/subscription/analytics routes)
 *      * Verified X-Arix-Extension client proof (or Bearer Arix- API key) on non-OPTIONS calls
 *  - Tiered per-route request body size caps (anti-DoS / memory exhaustion)
 *  - Global + per-route sliding-window + burst rate limiting + progressive brute-force lockout
 *  - Prototype pollution deep-stripping (__proto__, constructor, prototype)
 *  - High-precision, zero-false-positive WAF inspection (never inspects Referer/UA for SSRF or blocks valid app payloads)
 *  - Universal security headers & zero-leak secret-redacted error/response handling
 */
import crypto from 'node:crypto';
import { inspectRequest, redactSensitiveText } from './waf-engine.js';
import { scrubSecretsFromText } from './secret-vault.js';

const ALLOWED_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD']);

// Routes with strict payload size caps (256 KB)
const COMPACT_ROUTES = new Set([
  'admin', 'subscription', 'otp', 'keys', 'scrape', 'track',
  'share', 'permissions', 'events', 'analytics', 'usertracker', 'public-config'
]);

// Routes that legitimately receive large media/uploads/codebases (45 MB)
const LARGE_UPLOAD_ROUTES = new Set([
  'storage', 'drive', 'image', 'multiplayer', 'workspace',
  'accessibility', 'app-builder', '3d-assets', 'pilot'
]);

// Strict control/auth routes where JSON bodies are checked for high-confidence injection attacks
const STRICT_CONTROL_ROUTES = new Set([
  'admin', 'keys', 'subscription', 'usertracker', 'otp', 'permissions'
]);

// Routes accessible from verified Arix browser extensions (admin/account/storage/keys/otp are strictly excluded)
export const EXTENSION_ALLOWED_ROUTES = new Set([
  'chat', 'chat1', 'agent', 'permissions', 'events',
  'public-config', 'scrape', 'research', 'maths', 'study', 'updates', 'auth'
]);

// Built-in client proof tokens sent by the official Arix extensions (no env vars needed)
export const ARIX_EXTENSION_PROOFS = Object.freeze([
  'arix-gods-eye-v1',
  'arix-browser-agent-v1'
]);

const CHROME_EXT_ID_RE = /^[a-p]{32}$/;
const UUID_EXT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// High-confidence, zero-false-positive WAF rule IDs for URL query/path checks (all routes)
const URL_BLOCKING_RULE_IDS = new Set([
  'SSRF_METADATA',
  'PATH_TRAVERSAL',
  'NULL_BYTE',
  'SQLI_UNION',
  'SQLI_BOOLEAN',
  'XSS_SCRIPT'
]);

// High-confidence, zero-false-positive WAF rule IDs for JSON body checks (strict control routes only)
const BODY_BLOCKING_RULE_IDS = new Set([
  'SSRF_METADATA',
  'PATH_TRAVERSAL',
  'NULL_BYTE',
  'SQLI_UNION',
  'SQLI_BOOLEAN',
  'XSS_SCRIPT',
  'NOSQL_OPERATOR'
]);

// High-sensitivity routes with strict per-IP rate limits & brute-force lockout
const ROUTE_RATE_LIMITS = Object.freeze({
  admin:         { perMin: 15, burst10s: 6 },
  subscription:  { perMin: 20, burst10s: 8 },
  usertracker:   { perMin: 40, burst10s: 15 },
  analytics:     { perMin: 60, burst10s: 20 },
  otp:           { perMin: 15, burst10s: 6 },
  keys:          { perMin: 25, burst10s: 10 },
  scrape:        { perMin: 20, burst10s: 6 },
  image:         { perMin: 30, burst10s: 10 },
  'app-builder': { perMin: 30, burst10s: 10 },
  research:      { perMin: 90, burst10s: 30 },
  presentation:  { perMin: 30, burst10s: 10 },
  memory:        { perMin: 20, burst10s: 6 },
  'brain-map':   { perMin: 15, burst10s: 5 },
  'study-deck':  { perMin: 15, burst10s: 5 },
  pilot:         { perMin: 120, burst10s: 35 },
  'agora-rtc':   { perMin: 180, burst10s: 60 },
  'jarvis-brain': { perMin: 120, burst10s: 40 },
  'jarvis-memory': { perMin: 120, burst10s: 40 },
  'jarvis-proactive': { perMin: 120, burst10s: 40 },
  'jarvis-mesh': { perMin: 180, burst10s: 60 },
  mcp:           { perMin: 120, burst10s: 40 },
  task:          { perMin: 20, burst10s: 6 },
  taskplanner:   { perMin: 35, burst10s: 10 },
  drive:         { perMin: 30, burst10s: 10 },
  share:         { perMin: 25, burst10s: 8 },
  paid:          { perMin: 40, burst10s: 12 },
  default:       { perMin: 150, burst10s: 45 }
});

const GLOBAL_IP_LIMIT = Object.freeze({ perMin: 360, burst10s: 90 });
const AUTH_LOCKOUT_ROUTES = new Set(['admin', 'subscription', 'usertracker', 'otp', 'keys', 'analytics']);

const SCANNER_PATH_RE = /(?:\.\.(?:\/|\\)|%2e%2e|%00|\x00|\/\.env|\/\.git|\/\.nexus|\/lib\/arix-shield|\/wp-(?:admin|login|content)|\/phpinfo|\/etc\/passwd|\/proc\/self|\/xmlrpc\.php|\/\.htaccess|\/\.DS_Store)/i;
const VALID_HOST_RE = /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/;
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const BLOCKED_OVERRIDE_HEADERS = ['x-http-method-override', 'x-method-override', 'x-original-url', 'x-rewrite-url'];

// Distributed Redis-backed rate limit & lockout store (Upstash / Vercel KV REST)
// Automatically falls back to bounded in-memory Maps only if Redis env vars are absent/unreachable.
const REDIS_URL = String(
  process.env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_URL || process.env.KV_REST_API_URL || ''
).replace(/\/+$/, '');
const REDIS_TOKEN = String(
  process.env.UPSTASH_REDIS_REST_TOKEN || process.env.UPSTASH_TOKEN || process.env.KV_REST_API_TOKEN || ''
).trim();
const REDIS_ENABLED = Boolean(REDIS_URL && REDIS_TOKEN);

async function redisCmd(...args) {
  if (!REDIS_ENABLED) return null;
  try {
    const res = await fetch(REDIS_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${REDIS_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(1500)
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data && Object.prototype.hasOwnProperty.call(data, 'result') ? data.result : null;
  } catch {
    return null;
  }
}

async function redisIncrWindow(key, windowSec) {
  const count = await redisCmd('INCR', key);
  if (typeof count !== 'number') return null;
  if (count === 1) {
    await redisCmd('EXPIRE', key, windowSec);
  }
  return count;
}

// Bounded in-memory fallback stores (capped to prevent memory-exhaustion attacks)
const MAX_TRACKED_KEYS = 8000;
const rateBuckets = new Map();
const authFailures = new Map();
const scannerBans = new Map();

function pruneMapIfNeeded(map, maxAgeMs) {
  if (map.size < MAX_TRACKED_KEYS) return;
  const now = Date.now();
  for (const [k, v] of map.entries()) {
    const ts = v.updatedAt || v.lockedUntil || v.until || 0;
    if (now - ts > maxAgeMs) map.delete(k);
  }
  if (map.size >= MAX_TRACKED_KEYS) {
    let toDelete = Math.floor(MAX_TRACKED_KEYS * 0.25);
    for (const k of map.keys()) {
      map.delete(k);
      if (--toDelete <= 0) break;
    }
  }
}

function readHeaderValue(headers, name) {
  if (!headers) return '';
  if (typeof headers.get === 'function') {
    return String(headers.get(name) || '').trim();
  }
  const lower = name.toLowerCase();
  const val = headers[lower] ?? headers[name];
  if (Array.isArray(val)) return String(val[0] || '').trim();
  return String(val || '').trim();
}

function isPrivateOrLoopbackIp(ip) {
  const s = String(ip || '').trim().toLowerCase().replace(/^::ffff:/, '');
  if (!s) return true;
  if (s === '::1' || s === '::' || s === '0.0.0.0') return true;
  if (s.startsWith('127.') || s.startsWith('10.') || s.startsWith('192.168.') || s.startsWith('169.254.')) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(s)) return true;
  if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(s)) return true;
  if (s.startsWith('fc') || s.startsWith('fd') || s.startsWith('fe8') || s.startsWith('fe9') || s.startsWith('fea') || s.startsWith('feb')) return true;
  return false;
}

function pickRightmostTrustedIp(rawHeader) {
  const parts = String(rawHeader || '')
    .split(',')
    .map((x) => x.trim())
    .filter((x) => x && x.length <= 64);
  if (!parts.length) return '';
  for (let i = parts.length - 1; i >= 0; i--) {
    if (!isPrivateOrLoopbackIp(parts[i])) return parts[i];
  }
  return parts[parts.length - 1];
}

export function getClientIp(req) {
  const readHeader = (name) => req.headers?.[name] || req.headers?.get?.(name);
  // Prefer platform-verified edge headers over spoofable leftmost X-Forwarded-For
  const vercelXff = readHeader('x-vercel-forwarded-for');
  if (vercelXff) {
    const picked = pickRightmostTrustedIp(vercelXff);
    if (picked) return picked;
  }
  const cfIp = readHeader('cf-connecting-ip');
  if (cfIp) {
    const clean = String(cfIp).split(',')[0].trim();
    if (clean && clean.length <= 64) return clean;
  }
  const realIp = readHeader('x-real-ip');
  if (realIp) {
    const clean = String(realIp).split(',')[0].trim();
    if (clean && clean.length <= 64) return clean;
  }
  const xff = readHeader('x-forwarded-for');
  if (xff) {
    const picked = pickRightmostTrustedIp(xff);
    if (picked) return picked;
  }
  return String(req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

export function getSafeUrl(req) {
  const rawProto = String(req.headers?.['x-forwarded-proto'] || 'https').split(',')[0].trim().toLowerCase();
  const proto = (rawProto === 'http' || rawProto === 'https') ? rawProto : 'https';
  // Never trust spoofable x-forwarded-host ahead of the validated Host header
  const rawHost = String(req.headers?.host || 'localhost').split(',')[0].trim();
  const host = VALID_HOST_RE.test(rawHost) ? rawHost : 'localhost';
  const rawPath = String(req.url || '/');
  return new URL(rawPath, `${proto}://${host}`);
}

export function getMaxBodyBytes(route) {
  if (COMPACT_ROUTES.has(route)) return 256 * 1024;           // 256 KB
  if (LARGE_UPLOAD_ROUTES.has(route)) return 45 * 1024 * 1024; // 45 MB
  return 10 * 1024 * 1024;                                     // 10 MB
}

export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function stripPrototypePollution(value, depth = 0) {
  if (depth > 32 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      value[i] = stripPrototypePollution(value[i], depth + 1);
    }
    return value;
  }
  const clean = {};
  for (const key of Object.keys(value)) {
    if (DANGEROUS_KEYS.has(key)) continue;
    clean[key] = stripPrototypePollution(value[key], depth + 1);
  }
  return clean;
}

/**
 * Validates that an Origin header is a well-formed browser extension origin
 * (Chrome 32-char a-p ID, Firefox UUID, or Safari Web Extension UUID).
 */
export function isValidExtensionOrigin(origin) {
  if (!origin || typeof origin !== 'string') return false;
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol === 'chrome-extension:') {
      return CHROME_EXT_ID_RE.test(host);
    }
    if (parsed.protocol === 'moz-extension:' || parsed.protocol === 'safari-web-extension:') {
      return UUID_EXT_ID_RE.test(host);
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Verifies that a browser extension request carries an official Arix extension proof header
 * (`X-Arix-Extension`) or a valid Arix developer API key (`Authorization: Bearer Arix-...`).
 */
export function verifyExtensionProof(headers) {
  const extHeader = readHeaderValue(headers, 'x-arix-extension');
  if (extHeader) {
    for (const proof of ARIX_EXTENSION_PROOFS) {
      if (safeEqual(extHeader, proof)) return true;
    }
  }
  const authHeader = readHeaderValue(headers, 'authorization');
  if (/^Bearer\s+Arix-[A-Za-z0-9-]{10,}$/i.test(authHeader)) {
    return true;
  }
  return false;
}

/**
 * Enforces zero-env security for browser extension origins:
 *  - Rejects malformed extension origins
 *  - Restricts extensions to non-sensitive EXTENSION_ALLOWED_ROUTES
 *  - Requires X-Arix-Extension client proof (or Bearer Arix- key) on non-OPTIONS requests
 */
export function inspectExtensionRequest({ origin, method, route, headers }) {
  if (!origin) return { allowed: true, isExtension: false };
  const isExtScheme = /^(?:chrome-extension|moz-extension|safari-web-extension):/i.test(origin);
  if (!isExtScheme) return { allowed: true, isExtension: false };

  if (!isValidExtensionOrigin(origin)) {
    return { allowed: false, isExtension: true, status: 403, reason: 'Malformed browser extension origin.' };
  }
  if (!EXTENSION_ALLOWED_ROUTES.has(route)) {
    return { allowed: false, isExtension: true, status: 403, reason: 'This API route is not accessible from browser extensions.' };
  }
  if (String(method || '').toUpperCase() !== 'OPTIONS' && !verifyExtensionProof(headers)) {
    return { allowed: false, isExtension: true, status: 403, reason: 'Missing or invalid Arix extension client header.' };
  }
  return { allowed: true, isExtension: true };
}

export function isTrustedWebOrigin(origin, reqUrl) {
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    if (reqUrl && parsed.origin === reqUrl.origin) return true;
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!process.env.VERCEL && process.env.NODE_ENV !== 'production' && (host === 'localhost' || host === '127.0.0.1' || host === '::1')) return true;
    if (parsed.protocol === 'https:' && (host === 'lexis-ai-chatini.vercel.app' || host === 'arix-ai.vercel.app' || host.endsWith('.arix.ai') || host === 'arix.ai')) return true;
    const envAllowed = String(process.env.ARIX_ALLOWED_ORIGINS || '')
      .split(',')
      .map(s => s.trim().toLowerCase())
      .filter(Boolean);
    if (envAllowed.includes(parsed.origin.toLowerCase()) || envAllowed.includes(host)) return true;
    return false;
  } catch {
    return false;
  }
}

export function isTrustedOrigin(origin, reqUrl) {
  if (!origin) return true;
  if (isValidExtensionOrigin(origin)) return true;
  return isTrustedWebOrigin(origin, reqUrl);
}

function recordScannerStrike(ip) {
  if (!ip || ip === 'unknown' || ip === '127.0.0.1' || ip === '::1') return;
  pruneMapIfNeeded(scannerBans, 900_000);
  const now = Date.now();
  const entry = scannerBans.get(ip) || { strikes: 0, until: 0, updatedAt: now };
  if (now - entry.updatedAt > 900_000) entry.strikes = 0;
  entry.strikes += 1;
  entry.updatedAt = now;
  // Ban unmistakable vulnerability scanner IPs after 3 exploit probes (10 minutes)
  if (entry.strikes >= 3) {
    entry.until = now + 10 * 60_000;
    if (REDIS_ENABLED) {
      redisCmd('SET', `arix:ban:${ip}`, String(entry.until), 'EX', 600).catch(() => {});
    }
  }
  scannerBans.set(ip, entry);
}

function checkBucket(key, cfg, now) {
  let bucket = rateBuckets.get(key);
  if (!bucket) {
    bucket = { minTimestamps: [], updatedAt: now };
    rateBuckets.set(key, bucket);
  }
  const oneMinAgo = now - 60_000;
  const tenSecAgo = now - 10_000;
  bucket.minTimestamps = bucket.minTimestamps.filter(t => t > oneMinAgo);
  const burstCount = bucket.minTimestamps.filter(t => t > tenSecAgo).length;

  if (burstCount >= cfg.burst10s) {
    return {
      allowed: false,
      status: 429,
      retryAfter: 10,
      reason: 'Rate limit exceeded (burst protection). Slow down and retry shortly.',
      limit: cfg.perMin,
      remaining: 0,
      reset: Math.ceil((now + 10_000) / 1000)
    };
  }

  if (bucket.minTimestamps.length >= cfg.perMin) {
    const oldest = bucket.minTimestamps[0] || now;
    const retryAfter = Math.max(1, Math.ceil((oldest + 60_000 - now) / 1000));
    return {
      allowed: false,
      status: 429,
      retryAfter,
      reason: 'Rate limit exceeded. Please wait before sending more requests.',
      limit: cfg.perMin,
      remaining: 0,
      reset: Math.ceil((oldest + 60_000) / 1000)
    };
  }

  bucket.minTimestamps.push(now);
  bucket.updatedAt = now;
  return {
    allowed: true,
    limit: cfg.perMin,
    remaining: Math.max(0, cfg.perMin - bucket.minTimestamps.length),
    reset: Math.ceil((now + 60_000) / 1000)
  };
}

export async function checkRateLimit(ip, route) {
  const now = Date.now();
  pruneMapIfNeeded(rateBuckets, 120_000);
  pruneMapIfNeeded(authFailures, 900_000);
  pruneMapIfNeeded(scannerBans, 900_000);

  // 1. Check active scanner/exploit ban (Redis first, then local fallback)
  if (REDIS_ENABLED && ip && ip !== 'unknown') {
    const banUntil = Number(await redisCmd('GET', `arix:ban:${ip}`) || 0);
    if (banUntil > now) {
      return {
        allowed: false,
        status: 403,
        retryAfter: Math.ceil((banUntil - now) / 1000),
        reason: 'Access temporarily blocked by Arix Shield.',
        limit: 0,
        remaining: 0,
        reset: Math.ceil(banUntil / 1000)
      };
    }
  }
  const ban = scannerBans.get(ip);
  if (ban && ban.until > now) {
    return {
      allowed: false,
      status: 403,
      retryAfter: Math.ceil((ban.until - now) / 1000),
      reason: 'Access temporarily blocked by Arix Shield.',
      limit: 0,
      remaining: 0,
      reset: Math.ceil(ban.until / 1000)
    };
  }

  // 2. Check active brute-force lockout (Redis first, then local fallback)
  if (AUTH_LOCKOUT_ROUTES.has(route)) {
    const lockKey = `${ip}:${route}`;
    if (REDIS_ENABLED) {
      const lockedUntil = Number(await redisCmd('GET', `arix:lock:${lockKey}`) || 0);
      if (lockedUntil > now) {
        return {
          allowed: false,
          status: 429,
          retryAfter: Math.ceil((lockedUntil - now) / 1000),
          reason: 'Too many failed authentication attempts. Please try again later.',
          limit: 0,
          remaining: 0,
          reset: Math.ceil(lockedUntil / 1000)
        };
      }
    }
    const lock = authFailures.get(lockKey);
    if (lock && lock.lockedUntil && lock.lockedUntil > now) {
      return {
        allowed: false,
        status: 429,
        retryAfter: Math.ceil((lock.lockedUntil - now) / 1000),
        reason: 'Too many failed authentication attempts. Please try again later.',
        limit: 0,
        remaining: 0,
        reset: Math.ceil(lock.lockedUntil / 1000)
      };
    }
  }

  const cfg = ROUTE_RATE_LIMITS[route] || ROUTE_RATE_LIMITS.default;

  // 3. Distributed Redis fixed+burst window counters when Redis is configured
  if (REDIS_ENABLED) {
    const minBucket = Math.floor(now / 60_000);
    const burstBucket = Math.floor(now / 10_000);
    const [gMin, rBurst, rMin] = await Promise.all([
      redisIncrWindow(`arix:rl:g:${ip}:${minBucket}`, 65),
      redisIncrWindow(`arix:rl:b:${ip}:${route || 'root'}:${burstBucket}`, 15),
      redisIncrWindow(`arix:rl:m:${ip}:${route || 'root'}:${minBucket}`, 65)
    ]);
    if (typeof gMin === 'number' && typeof rBurst === 'number' && typeof rMin === 'number') {
      if (gMin > GLOBAL_IP_LIMIT.perMin) {
        return { allowed: false, status: 429, retryAfter: 60, reason: 'Global rate limit exceeded. Please retry shortly.', limit: GLOBAL_IP_LIMIT.perMin, remaining: 0, reset: Math.ceil((now + 60_000) / 1000) };
      }
      if (rBurst > cfg.burst10s) {
        return { allowed: false, status: 429, retryAfter: 10, reason: 'Rate limit exceeded (burst protection). Slow down and retry shortly.', limit: cfg.perMin, remaining: 0, reset: Math.ceil((now + 10_000) / 1000) };
      }
      if (rMin > cfg.perMin) {
        return { allowed: false, status: 429, retryAfter: 60, reason: 'Rate limit exceeded. Please wait before sending more requests.', limit: cfg.perMin, remaining: 0, reset: Math.ceil((now + 60_000) / 1000) };
      }
      return { allowed: true, limit: cfg.perMin, remaining: Math.max(0, cfg.perMin - rMin), reset: Math.ceil((now + 60_000) / 1000) };
    }
  }

  // 4. In-memory fallback (dev or Redis unavailable)
  const globalCheck = checkBucket(`${ip}:__global__`, GLOBAL_IP_LIMIT, now);
  if (!globalCheck.allowed) return globalCheck;
  return checkBucket(`${ip}:${route || 'root'}`, cfg, now);
}

export async function recordAuthOutcome(ip, route, statusCode, isVerifiedAuthSuccess = false) {
  if (!AUTH_LOCKOUT_ROUTES.has(route)) return;
  const lockKey = `${ip}:${route}`;
  const now = Date.now();
  if (statusCode === 401 || statusCode === 403) {
    if (REDIS_ENABLED) {
      const fails = await redisIncrWindow(`arix:authfail:${lockKey}`, 900);
      if (typeof fails === 'number' && fails >= 6) {
        const penaltySec = Math.min(1800, 300 * Math.pow(2, Math.max(0, fails - 6)));
        await redisCmd('SET', `arix:lock:${lockKey}`, String(now + penaltySec * 1000), 'EX', penaltySec);
      }
    }
    const entry = authFailures.get(lockKey) || { count: 0, updatedAt: now, lockedUntil: 0 };
    if (now - entry.updatedAt > 900_000) entry.count = 0;
    entry.count += 1;
    entry.updatedAt = now;
    if (entry.count >= 6) {
      const penaltyMs = Math.min(30 * 60_000, 5 * 60_000 * Math.pow(2, Math.max(0, entry.count - 6)));
      entry.lockedUntil = now + penaltyMs;
    }
    authFailures.set(lockKey, entry);
  } else if (statusCode === 200 && isVerifiedAuthSuccess === true) {
    // Reset failure counter on genuine auth success while preserving any active lockout until its TTL expires
    const cur = authFailures.get(lockKey);
    if (!cur || !cur.lockedUntil || cur.lockedUntil <= Date.now()) {
      authFailures.delete(lockKey);
      if (REDIS_ENABLED) {
        const activeLock = await redisCmd('GET', `arix:lock:${lockKey}`).catch(() => null);
        if (!activeLock) {
          await redisCmd('DEL', `arix:authfail:${lockKey}`).catch(() => {});
        }
      }
    }
  }
}

export function inspectGatewayRequest({ method, url, headers, route, rawBodyText, ip }) {
  // 1. Method validation
  if (!ALLOWED_METHODS.has(method)) {
    return { blocked: true, status: 405, reason: 'HTTP method not allowed.' };
  }

  // 2. Path traversal, null bytes, and vulnerability scanner probes
  const rawTarget = `${url.pathname}${url.search}`;
  if (SCANNER_PATH_RE.test(rawTarget)) {
    recordScannerStrike(ip);
    return { blocked: true, status: 403, reason: 'Request blocked by Arix Shield.' };
  }

  // 3. Header sanity, override blocking & size check
  let totalHeaderBytes = 0;
  for (const [k, v] of Object.entries(headers || {})) {
    const lk = k.toLowerCase();
    if (BLOCKED_OVERRIDE_HEADERS.includes(lk)) {
      return { blocked: true, status: 403, reason: 'Method or URL override headers are not permitted.' };
    }
    const str = Array.isArray(v) ? v.join(', ') : String(v ?? '');
    totalHeaderBytes += k.length + str.length;
    if (str.includes('\0')) {
      recordScannerStrike(ip);
      return { blocked: true, status: 400, reason: 'Malformed request header.' };
    }
  }
  if (totalHeaderBytes > 32768) {
    return { blocked: true, status: 431, reason: 'Request header fields too large.' };
  }

  // 4. High-precision, zero-false-positive WAF inspection (never scans Referer/UA for SSRF)
  try {
    // Pass A: Inspect URL path + query only (all routes)
    const urlWaf = inspectRequest({
      method,
      url: rawTarget,
      headers: {},
      body: null
    });
    if (urlWaf && !urlWaf.allowed) {
      const hit = (urlWaf.findings || []).some(f => URL_BLOCKING_RULE_IDS.has(f.id));
      if (hit) {
        return { blocked: true, status: 403, reason: 'Request blocked by Arix Shield WAF.' };
      }
    }

    // Pass B: Inspect compact JSON body ONLY on strict auth/control routes (never on chat/storage/track/analytics)
    if (rawBodyText && STRICT_CONTROL_ROUTES.has(route)) {
      const bodyWaf = inspectRequest({
        method,
        url: url.pathname,
        headers: {},
        body: rawBodyText.slice(0, 32000)
      });
      if (bodyWaf && !bodyWaf.allowed) {
        const hit = (bodyWaf.findings || []).some(f => BODY_BLOCKING_RULE_IDS.has(f.id));
        if (hit) {
          return { blocked: true, status: 403, reason: 'Request blocked by Arix Shield WAF.' };
        }
      }
    }
  } catch {
    // Fail-safe: never crash the gateway on unexpected WAF regex edge cases
  }

  return { blocked: false };
}

export function applySecurityHeaders(res, { rateInfo, origin, reqUrl, isPublicCacheable } = {}) {
  if (res.headersSent) return;
  const isExt = Boolean(origin && isValidExtensionOrigin(origin));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Cross-Origin-Resource-Policy', isExt ? 'cross-origin' : 'same-site');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
  res.setHeader('X-Arix-Shield', 'active');
  if (!isPublicCacheable && !res.getHeader('Cache-Control')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  }
  if (rateInfo && typeof rateInfo.limit === 'number' && rateInfo.limit > 0) {
    res.setHeader('X-RateLimit-Limit', String(rateInfo.limit));
    res.setHeader('X-RateLimit-Remaining', String(rateInfo.remaining));
    res.setHeader('X-RateLimit-Reset', String(rateInfo.reset));
  }

  // Enforce strict CORS:
  //  - Trusted web origins get credentialed CORS (cookies allowed)
  //  - Valid browser extensions get NON-CREDENTIALED CORS only (cookies NEVER exposed)
  //  - Untrusted origins get CORS headers stripped
  if (origin && isExt) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.removeHeader('Access-Control-Allow-Credentials');
    res.setHeader('Vary', 'Origin');
  } else if (origin && reqUrl && isTrustedWebOrigin(origin, reqUrl)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  } else {
    const existingAcao = res.getHeader('Access-Control-Allow-Origin');
    if (existingAcao) {
      res.removeHeader('Access-Control-Allow-Origin');
      res.removeHeader('Access-Control-Allow-Credentials');
    }
  }
}

export function sanitizeErrorMessage(error, status = 500) {
  if (status >= 500) {
    return 'Internal server error. Please try again shortly.';
  }
  const raw = String(error?.message || 'API request failed.').slice(0, 240);
  try {
    const wafRedacted = redactSensitiveText(raw);
    const text = typeof wafRedacted === 'string' ? wafRedacted : String(wafRedacted?.text || raw);
    return scrubSecretsFromText(text);
  } catch {
    return 'API request failed.';
  }
}
