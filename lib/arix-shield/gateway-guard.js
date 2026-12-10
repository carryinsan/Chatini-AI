/**
 * Arix Shield — Central Gateway Guard & Anti-Abuse Engine
 * Protects all /api/* routes with zero external dependencies and fail-safe execution:
 *  - Host & protocol validation (blocks Host Header Injection)
 *  - Path traversal, null-byte, and automated scanner blocking
 *  - Strict HTTP method allowlist
 *  - Safe CORS origin verification (never reflects arbitrary untrusted origins with credentials)
 *  - Tiered per-route request body size caps (anti-DoS / memory exhaustion)
 *  - Bounded-memory per-IP sliding-window + burst rate limiting + brute-force auth lockout
 *  - Prototype pollution deep-stripping (__proto__, constructor, prototype)
 *  - Context-aware WAF inspection (local waf-engine.js; protects control routes strictly without breaking AI code/SQL prompts)
 *  - Universal security response headers & secret-redacted error handling
 */
import crypto from 'node:crypto';
import { inspectRequest, redactSensitiveText } from './waf-engine.js';

const ALLOWED_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD']);

// Routes with strict payload size caps (256 KB)
const COMPACT_ROUTES = new Set([
  'admin', 'subscription', 'otp', 'keys', 'scrape', 'track',
  'share', 'permissions', 'events', 'analytics', 'usertracker', 'public-config'
]);

// Routes that legitimately receive large media/uploads/codebases (45 MB)
const LARGE_UPLOAD_ROUTES = new Set([
  'storage', 'drive', 'image', 'multiplayer', 'workspace',
  'accessibility', 'app-builder', '3d-assets'
]);

// Routes where users legitimately send code/SQL/HTML inside AI prompt bodies
const LLM_PROMPT_ROUTES = new Set([
  'chat', 'chat1', 'app-builder', 'study', 'study-deck', 'research',
  'maths', 'lab', 'twin', 'brain-map', 'presentation', 'podcast',
  'business', 'businesspro', 'workspace', 'accessibility', 'task',
  'taskplanner', 'memory', 'project', 'nexus', 'agent', 'chatshare',
  'multiplayer', 'storage', 'image', 'paid', 'updates', '3d-assets'
]);

// High-sensitivity routes with strict per-IP rate limits & brute-force lockout
const ROUTE_RATE_LIMITS = Object.freeze({
  admin:        { perMin: 10, burst10s: 4 },
  subscription: { perMin: 12, burst10s: 5 },
  usertracker:  { perMin: 20, burst10s: 8 },
  otp:          { perMin: 12, burst10s: 5 },
  keys:         { perMin: 20, burst10s: 8 },
  scrape:       { perMin: 15, burst10s: 5 },
  image:        { perMin: 25, burst10s: 8 },
  'app-builder':{ perMin: 25, burst10s: 8 },
  research:     { perMin: 25, burst10s: 8 },
  presentation: { perMin: 25, burst10s: 8 },
  default:      { perMin: 100, burst10s: 30 }
});

const AUTH_LOCKOUT_ROUTES = new Set(['admin', 'subscription', 'usertracker', 'otp']);

const SCANNER_PATH_RE = /(?:\.\.(?:\/|\\)|%2e%2e|%00|\x00|\/\.env|\/\.git|\/wp-(?:admin|login|content)|\/phpinfo|\/etc\/passwd|\/proc\/self|\/xmlrpc\.php)/i;
const VALID_HOST_RE = /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/;
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

// Bounded in-memory stores (capped to prevent memory-exhaustion attacks)
const MAX_TRACKED_KEYS = 8000;
const rateBuckets = new Map();
const authFailures = new Map();

function pruneMapIfNeeded(map, maxAgeMs) {
  if (map.size < MAX_TRACKED_KEYS) return;
  const now = Date.now();
  for (const [k, v] of map.entries()) {
    const ts = v.updatedAt || v.until || 0;
    if (now - ts > maxAgeMs) map.delete(k);
  }
  // Hard cap fallback: evict oldest 25%
  if (map.size >= MAX_TRACKED_KEYS) {
    let toDelete = Math.floor(MAX_TRACKED_KEYS * 0.25);
    for (const k of map.keys()) {
      map.delete(k);
      if (--toDelete <= 0) break;
    }
  }
}

export function getClientIp(req) {
  const xff = req.headers?.['x-forwarded-for'] || req.headers?.get?.('x-forwarded-for');
  if (xff) {
    const first = String(xff).split(',')[0].trim();
    if (first && first.length <= 64) return first;
  }
  const realIp = req.headers?.['x-real-ip'] || req.headers?.get?.('x-real-ip');
  if (realIp) return String(realIp).trim().slice(0, 64);
  return String(req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

export function getSafeUrl(req) {
  const rawProto = String(req.headers?.['x-forwarded-proto'] || 'https').split(',')[0].trim().toLowerCase();
  const proto = (rawProto === 'http' || rawProto === 'https') ? rawProto : 'https';
  const rawHost = String(req.headers?.['x-forwarded-host'] || req.headers?.host || 'localhost').split(',')[0].trim();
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
    // Compare against dummy buffer of equal length to keep timing flat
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

export function isTrustedOrigin(origin, reqUrl) {
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    if (parsed.origin === reqUrl.origin) return true;
    if (parsed.protocol === 'chrome-extension:' || parsed.protocol === 'moz-extension:') return true;
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return true;
    if (host === 'arix-ai.vercel.app' || host.endsWith('.arix.ai') || host === 'arix.ai') return true;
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

export function checkRateLimit(ip, route) {
  const now = Date.now();
  pruneMapIfNeeded(rateBuckets, 120_000);
  pruneMapIfNeeded(authFailures, 900_000);

  // Check active brute-force lockout first
  if (AUTH_LOCKOUT_ROUTES.has(route)) {
    const lockKey = `${ip}:${route}`;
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
  const key = `${ip}:${route || 'root'}`;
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

export function recordAuthOutcome(ip, route, statusCode) {
  if (!AUTH_LOCKOUT_ROUTES.has(route)) return;
  const lockKey = `${ip}:${route}`;
  const now = Date.now();
  if (statusCode === 401 || statusCode === 403) {
    const entry = authFailures.get(lockKey) || { count: 0, updatedAt: now, lockedUntil: 0 };
    if (now - entry.updatedAt > 900_000) entry.count = 0;
    entry.count += 1;
    entry.updatedAt = now;
    if (entry.count >= 6) {
      // Progressive lockout: 5 minutes, up to 15 minutes
      const penaltyMs = Math.min(15 * 60_000, 5 * 60_000 * Math.pow(2, Math.max(0, entry.count - 6)));
      entry.lockedUntil = now + penaltyMs;
    }
    authFailures.set(lockKey, entry);
  } else if (statusCode >= 200 && statusCode < 300) {
    authFailures.delete(lockKey);
  }
}

export function inspectGatewayRequest({ method, url, headers, route, rawBodyText }) {
  // 1. Method validation
  if (!ALLOWED_METHODS.has(method)) {
    return { blocked: true, status: 405, reason: 'HTTP method not allowed.' };
  }

  // 2. Path traversal, null bytes, and vulnerability scanner probes
  const rawTarget = `${url.pathname}${url.search}`;
  if (SCANNER_PATH_RE.test(rawTarget)) {
    return { blocked: true, status: 403, reason: 'Request blocked by Arix Shield.' };
  }

  // 3. Header sanity & size check
  let totalHeaderBytes = 0;
  for (const [k, v] of Object.entries(headers || {})) {
    const str = Array.isArray(v) ? v.join(', ') : String(v ?? '');
    totalHeaderBytes += k.length + str.length;
    if (str.includes('\0')) {
      return { blocked: true, status: 400, reason: 'Malformed request header.' };
    }
  }
  if (totalHeaderBytes > 32768) {
    return { blocked: true, status: 431, reason: 'Request header fields too large.' };
  }

  // 4. Local WAF inspection (fail-safe wrapped)
  try {
    const inspectBody = rawBodyText && !LLM_PROMPT_ROUTES.has(route)
      ? rawBodyText.slice(0, 32768)
      : undefined;
    const waf = inspectRequest({
      method,
      path: url.pathname,
      query: Object.fromEntries(url.searchParams.entries()),
      headers: {
        'user-agent': String(headers?.['user-agent'] || ''),
        referer: String(headers?.referer || '')
      },
      body: inspectBody
    });
    if (waf && waf.blocked) {
      // On LLM routes, only block critical SSRF metadata or path traversal in URL/query
      if (LLM_PROMPT_ROUTES.has(route)) {
        const criticalFindings = (waf.findings || []).filter(
          f => f.category === 'SSRF' || f.category === 'PATH_TRAVERSAL'
        );
        if (criticalFindings.length > 0) {
          return { blocked: true, status: 403, reason: 'Request blocked by Arix Shield WAF.' };
        }
      } else {
        return { blocked: true, status: 403, reason: 'Request blocked by Arix Shield WAF.' };
      }
    }
  } catch {
    // Fail-safe: never crash the gateway on unexpected WAF regex edge cases
  }

  return { blocked: false };
}

export function applySecurityHeaders(res, { rateInfo, origin, reqUrl, isPublicCacheable } = {}) {
  if (res.headersSent) return;
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  res.setHeader('X-Arix-Shield', 'active');
  if (!isPublicCacheable && !res.getHeader('Cache-Control')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  }
  if (rateInfo && typeof rateInfo.limit === 'number' && rateInfo.limit > 0) {
    res.setHeader('X-RateLimit-Limit', String(rateInfo.limit));
    res.setHeader('X-RateLimit-Remaining', String(rateInfo.remaining));
    res.setHeader('X-RateLimit-Reset', String(rateInfo.reset));
  }
  if (origin && reqUrl && isTrustedOrigin(origin, reqUrl)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }
}

export function sanitizeErrorMessage(error, status = 500) {
  if (status >= 500) {
    return 'Internal server error. Please try again shortly.';
  }
  const raw = String(error?.message || 'API request failed.').slice(0, 240);
  try {
    return redactSensitiveText(raw);
  } catch {
    return 'API request failed.';
  }
}
