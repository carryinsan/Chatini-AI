/**
 * Arix JARVIS V46.2 — Unified Identity, Cryptographic Device Session, PoP v2 (Sorted Query + Canonical Body Hash),
 * Fail-Closed Revocation, WS Tickets & Worker Bridge Auth Guard
 *
 * Security Hardening (V46.2):
 *  - Eliminates unverified JWT payload trust (never decodes unsigned/unverified JWTs as authenticated).
 *  - Verifies HMAC-SHA256 signed Arix device tokens (`X-Arix-Device-Token` or `Authorization: Bearer arix1.<payload>.<sig>`).
 *  - Includes a unique `jti` (`crypto.randomUUID()`) and `iat` in every `arix1.` device token payload.
 *  - Durable Redis-backed server-side revocation (`revokeDeviceToken`, `revokeDevice`, `isTokenOrDeviceRevoked`, `verifyAuthNotRevoked`)
 *    failing closed with HTTP 503 (`storeUnavailable: true`) when the configured Redis revocation store is unreachable.
 *  - Enforces `durable === true` on critical writes when `isProductionRuntime()` is true.
 *  - PoP v2 (`buildPopCanonicalPayload`, `verifyDeviceProofOfPossession`) binds ECDSA P-256 signatures to:
 *    `METHOD|canonicalPathAndSortedQuery|timestamp|nonce|deviceId|canonicalBodySha256`
 *    plus optional `X-Device-Body-Sha256` header verification and one-time nonce replay prevention.
 *  - Single-use 60-second WebSocket authentication tickets (`issueWsTicket`, `consumeWsTicket`) stored at `ws_ticket:<ticket>`.
 *  - Signs & verifies Vercel <-> Fly.io Realtime Worker internal bridge requests (`X-Arix-Worker-Secret`)
 *    using a deterministic HMAC key derived from the shared sealed vault (zero extra env vars required).
 */
import crypto from 'node:crypto';
import { deriveVaultHmacKey } from './agora-token.js';
import {
  kvGetJsonStrict,
  kvSetJson,
  kvSetJsonDurable,
  kvSetIfNotExists,
  kvDelete,
  isProductionRuntime
} from './state-store.js';

const LOCAL_REVOKED_TOKENS = new Map();
const LOCAL_REVOKED_DEVICES = new Map();
const MAX_LOCAL_REVOCATIONS = 2000;
const EMPTY_SHA256_HEX = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

function pruneMapIfNeeded(map) {
  if (map.size <= MAX_LOCAL_REVOCATIONS) return;
  const firstKey = map.keys().next().value;
  if (firstKey !== undefined) map.delete(firstKey);
}

export function sanitizeUserId(raw, fallback = 'owner') {
  const s = String(raw || '').trim();
  if (!s) return fallback;
  return s.replace(/[^a-zA-Z0-9._:@-]/g, '_').slice(0, 64) || fallback;
}

export function sanitizeDeviceId(raw, fallback = 'device') {
  const s = String(raw || '').trim();
  if (!s) return fallback;
  return s.replace(/[^a-zA-Z0-9._:-]/g, '_').slice(0, 64) || fallback;
}

export function getWorkerBridgeSecret() {
  return deriveVaultHmacKey('jarvis_worker_bridge_v45');
}

function getDeviceSessionSecret() {
  return deriveVaultHmacKey('jarvis_device_session_v45');
}

function generateJti() {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return crypto.randomBytes(16).toString('hex');
}

/**
 * Issues a cryptographically signed HMAC-SHA256 device session token bound to (userId, deviceId, jti, iat, exp).
 */
export function issueSignedDeviceToken(userId, deviceId = 'device', ttlSeconds = 86400 * 30) {
  const uid = sanitizeUserId(userId, 'owner');
  const did = sanitizeDeviceId(deviceId, 'device');
  const iat = Math.floor(Date.now() / 1000);
  const ttl = Math.max(300, Math.min(86400 * 90, Number(ttlSeconds || 86400 * 30)));
  const exp = iat + ttl;
  const jti = generateJti();
  const payload = Buffer.from(JSON.stringify({ sub: uid, did, jti, iat, exp }), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getDeviceSessionSecret()).update(payload).digest('base64url');
  return `arix1.${payload}.${sig}`;
}

/**
 * Verifies an HMAC-SHA256 signed `arix1.<payload>.<sig>` device session token.
 */
export function verifySignedDeviceToken(rawToken) {
  try {
    const tok = String(rawToken || '').trim();
    if (!tok.startsWith('arix1.')) return { valid: false };
    const parts = tok.split('.');
    if (parts.length !== 3) return { valid: false };
    const [, payloadB64, sig] = parts;
    if (!payloadB64 || !sig) return { valid: false };
    const expected = crypto.createHmac('sha256', getDeviceSessionSecret()).update(payloadB64).digest('base64url');
    if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      return { valid: false };
    }
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || !parsed.sub) return { valid: false };
    if (Math.floor(Date.now() / 1000) > Number(parsed.exp || 0)) return { valid: false, expired: true };
    return {
      valid: true,
      userId: sanitizeUserId(parsed.sub, 'owner'),
      deviceId: String(parsed.did || '').slice(0, 64),
      jti: String(parsed.jti || '').slice(0, 80),
      iat: Number(parsed.iat || 0),
      exp: Number(parsed.exp || 0)
    };
  } catch {
    return { valid: false };
  }
}

/**
 * Server-side token revocation by `jti` backed by durable Redis write.
 * Fails honestly with `DURABLE_STORE_UNAVAILABLE` if Redis is configured and unreachable or non-durable in production.
 */
export async function revokeDeviceToken(jti, ttlSeconds = 86400 * 90) {
  const cleanJti = String(jti || '').trim().slice(0, 80);
  if (!cleanJti) return { ok: false, error: 'jti is required.' };
  const ttl = Math.max(60, Math.min(86400 * 180, Math.floor(Number(ttlSeconds || 86400 * 90))));
  const rec = { revoked: true, jti: cleanJti, revokedAt: Date.now() };
  const persisted = await kvSetJsonDurable(`revoked_jti:${cleanJti}`, rec, ttl);
  if (!persisted.ok || (isProductionRuntime() && !persisted.durable)) {
    return { ok: false, durable: false, error: persisted.error || 'DURABLE_STORE_UNAVAILABLE' };
  }
  pruneMapIfNeeded(LOCAL_REVOKED_TOKENS);
  LOCAL_REVOKED_TOKENS.set(cleanJti, { ...rec, exp: Date.now() + ttl * 1000 });
  return { ok: true, durable: Boolean(persisted.durable), jti: cleanJti, revokedAt: rec.revokedAt };
}

/**
 * Server-side device revocation by `(userId, deviceId)` backed by durable Redis write.
 * Fails honestly with `DURABLE_STORE_UNAVAILABLE` if Redis is configured and unreachable or non-durable in production.
 */
export async function revokeDevice(userId, deviceId, ttlSeconds = 86400 * 90) {
  const uid = sanitizeUserId(userId, 'owner');
  const did = sanitizeDeviceId(deviceId, '');
  if (!did) return { ok: false, error: 'deviceId is required.' };
  const ttl = Math.max(60, Math.min(86400 * 180, Math.floor(Number(ttlSeconds || 86400 * 90))));
  const key = `${uid}:${did}`;
  const rec = { revoked: true, userId: uid, deviceId: did, revokedAt: Date.now() };
  const persisted = await kvSetJsonDurable(`revoked_dev:${key}`, rec, ttl);
  if (!persisted.ok || (isProductionRuntime() && !persisted.durable)) {
    return { ok: false, durable: false, error: persisted.error || 'DURABLE_STORE_UNAVAILABLE' };
  }
  pruneMapIfNeeded(LOCAL_REVOKED_DEVICES);
  LOCAL_REVOKED_DEVICES.set(key, { ...rec, exp: Date.now() + ttl * 1000 });
  return { ok: true, durable: Boolean(persisted.durable), userId: uid, deviceId: did, revokedAt: rec.revokedAt };
}

/**
 * Checks whether a specific token `jti` or `(userId, deviceId)` has been revoked.
 * Fails closed: throws `REVOCATION_STORE_UNAVAILABLE` when Redis is configured and unreachable.
 * If `tokenIatSeconds` is supplied, tokens issued strictly after a device revocation remain valid if re-paired.
 */
export async function isTokenOrDeviceRevoked(userId, deviceId, jti = '', tokenIatSeconds = 0) {
  if (userId && typeof userId === 'object') {
    const opts = userId;
    userId = opts.userId || opts.sub || '';
    deviceId = opts.deviceId || opts.did || '';
    jti = opts.jti || '';
    tokenIatSeconds = Number(opts.tokenIatSeconds || opts.iat || 0);
  }
  const now = Date.now();
  const cleanJti = String(jti || '').trim().slice(0, 80);
  if (cleanJti) {
    const localTok = LOCAL_REVOKED_TOKENS.get(cleanJti);
    if (localTok && (!localTok.exp || localTok.exp > now)) {
      return true;
    }
    const remoteTokRes = await kvGetJsonStrict(`revoked_jti:${cleanJti}`, null);
    if (remoteTokRes.reachable === false) {
      const err = new Error('REVOCATION_STORE_UNAVAILABLE');
      err.code = 'REVOCATION_STORE_UNAVAILABLE';
      throw err;
    }
    if (remoteTokRes.found && remoteTokRes.value && remoteTokRes.value.revoked) {
      pruneMapIfNeeded(LOCAL_REVOKED_TOKENS);
      LOCAL_REVOKED_TOKENS.set(cleanJti, { ...remoteTokRes.value, exp: now + 60_000 });
      return true;
    }
  }

  const uid = userId ? sanitizeUserId(userId, '') : '';
  const did = deviceId ? sanitizeDeviceId(deviceId, '') : '';
  if (uid && did) {
    const key = `${uid}:${did}`;
    const checkRec = (rec) => {
      if (!rec || !rec.revoked) return false;
      if (tokenIatSeconds > 0 && Number(rec.revokedAt || 0) > 0) {
        return tokenIatSeconds * 1000 <= Number(rec.revokedAt);
      }
      return true;
    };
    const localDev = LOCAL_REVOKED_DEVICES.get(key);
    if (localDev && (!localDev.exp || localDev.exp > now) && checkRec(localDev)) {
      return true;
    }
    const remoteDevRes = await kvGetJsonStrict(`revoked_dev:${key}`, null);
    if (remoteDevRes.reachable === false) {
      const err = new Error('REVOCATION_STORE_UNAVAILABLE');
      err.code = 'REVOCATION_STORE_UNAVAILABLE';
      throw err;
    }
    if (remoteDevRes.found && remoteDevRes.value && checkRec(remoteDevRes.value)) {
      pruneMapIfNeeded(LOCAL_REVOKED_DEVICES);
      LOCAL_REVOKED_DEVICES.set(key, { ...remoteDevRes.value, exp: now + 60_000 });
      return true;
    }
  }

  return false;
}

/**
 * Async guard for privileged routes: rejects revoked device tokens or revoked devices with 401,
 * and fails closed with 503 (`storeUnavailable: true`) if the revocation store is unavailable.
 */
export async function verifyAuthNotRevoked(authOrReq, maybeAuth) {
  const auth = maybeAuth && typeof maybeAuth === 'object' ? maybeAuth : authOrReq;
  if (!auth || !auth.ok) {
    return { ok: false, status: 401, error: auth?.error || 'Authentication required.' };
  }
  const isDeviceAuth = auth.source === 'device_token' || auth.source === 'signed_device_token';
  if (!isDeviceAuth && !auth.jti) {
    return { ok: true };
  }
  try {
    const revoked = await isTokenOrDeviceRevoked(auth.userId, auth.deviceId, auth.jti || '', Number(auth.iat || 0));
    if (revoked) {
      return {
        ok: false,
        revoked: true,
        status: 401,
        error: 'Device or session token has been revoked. Please re-pair this device.'
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      status: 503,
      storeUnavailable: true,
      error: 'Authentication revocation store unavailable.'
    };
  }
}

/**
 * Mints a short-lived, single-use WebSocket authentication ticket (`wst_...`, 60s default TTL)
 * stored at `ws_ticket:<ticket>` (full Redis key `arix:jarvis:ws_ticket:<ticket>`).
 */
export async function issueWsTicket({ userId = 'owner', deviceId = '', jti = '', iat = 0, ttlSeconds = 60 } = {}) {
  const uid = sanitizeUserId(userId, 'owner');
  const did = sanitizeDeviceId(deviceId, '');
  const cleanJti = String(jti || '').trim().slice(0, 80);
  const safeIat = Number(iat || Math.floor(Date.now() / 1000));
  const ttl = Math.max(10, Math.min(300, Math.floor(Number(ttlSeconds || 60))));
  const ticket = `wst_${crypto.randomBytes(24).toString('base64url')}`;
  const now = Date.now();
  const expiresAt = now + ttl * 1000;
  const record = {
    ticket,
    userId: uid,
    deviceId: did,
    jti: cleanJti,
    iat: safeIat,
    createdAt: new Date(now).toISOString(),
    expiresAt
  };
  const persisted = await kvSetJsonDurable(`ws_ticket:${ticket}`, record, ttl);
  if (!persisted.ok || (isProductionRuntime() && !persisted.durable)) {
    return { ok: false, durable: false, error: persisted.error || 'DURABLE_STORE_UNAVAILABLE' };
  }
  return {
    ok: true,
    durable: Boolean(persisted.durable),
    ticket,
    userId: uid,
    deviceId: did,
    jti: cleanJti,
    iat: safeIat,
    ttlSeconds: ttl,
    expiresAt: new Date(expiresAt).toISOString()
  };
}

/**
 * Atomically consumes a single-use WebSocket ticket (`wst_...`) from `ws_ticket:<ticket>`.
 */
export async function consumeWsTicket(ticket) {
  const cleanTicket = String(ticket || '').trim();
  if (!cleanTicket || !cleanTicket.startsWith('wst_')) {
    return { ok: false, valid: false, error: 'Invalid WebSocket ticket.' };
  }
  const res = await kvGetJsonStrict(`ws_ticket:${cleanTicket}`, null);
  if (res.reachable === false) {
    return {
      ok: false,
      valid: false,
      status: 503,
      storeUnavailable: true,
      error: 'WebSocket ticket store unavailable.'
    };
  }
  if (!res.found || !res.value || typeof res.value !== 'object') {
    return { ok: false, valid: false, error: 'WebSocket ticket is invalid, expired, or already used.' };
  }
  const claimed = await kvSetIfNotExists(`ws_ticket_used:${cleanTicket}`, '1', 120);
  await kvDelete(`ws_ticket:${cleanTicket}`).catch(() => {});
  if (!claimed) {
    return { ok: false, valid: false, error: 'WebSocket ticket has already been used.' };
  }
  if (res.value.expiresAt && Date.now() > Number(res.value.expiresAt)) {
    return { ok: false, valid: false, error: 'WebSocket ticket has expired.' };
  }
  return {
    ok: true,
    valid: true,
    userId: sanitizeUserId(res.value.userId, 'owner'),
    deviceId: sanitizeDeviceId(res.value.deviceId || '', ''),
    jti: String(res.value.jti || '').slice(0, 80),
    iat: Number(res.value.iat || 0)
  };
}

export function isInternalWorkerRequest(request) {
  try {
    const provided = String(
      request?.headers?.get?.('x-arix-worker-secret') ||
      request?.headers?.['x-arix-worker-secret'] ||
      ''
    ).trim();
    if (!provided) return false;
    const expected = getWorkerBridgeSecret();
    if (provided.length !== expected.length) return false;
    return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
  } catch {
    return false;
  }
}

export function getWorkerPushHeaders() {
  return {
    'Content-Type': 'application/json',
    'X-Arix-Worker-Secret': getWorkerBridgeSecret()
  };
}

function readHeader(request, name) {
  if (!request?.headers) return '';
  if (typeof request.headers.get === 'function') return String(request.headers.get(name) || '');
  return String(request.headers[name.toLowerCase()] || request.headers[name] || '');
}

/**
 * V46.2: Canonical JSON, Canonical Body SHA-256, and Sorted Path+Query Helpers for PoP v2
 */
function isJsonOmittedValue(v) {
  const t = typeof v;
  return t === 'undefined' || t === 'function' || t === 'symbol';
}

export function canonicalizeJson(value) {
  if (value === null || isJsonOmittedValue(value)) return 'null';
  if (Array.isArray(value)) {
    return `[${value.map((item) => (isJsonOmittedValue(item) ? 'null' : canonicalizeJson(item))).join(',')}]`;
  }
  if (typeof value === 'object') {
    if (typeof value.toJSON === 'function') {
      return canonicalizeJson(value.toJSON());
    }
    const keys = Object.keys(value).sort();
    const parts = [];
    for (const k of keys) {
      let v = value[k];
      if (v && typeof v === 'object' && typeof v.toJSON === 'function') {
        v = v.toJSON();
      }
      if (isJsonOmittedValue(v)) continue;
      parts.push(`${JSON.stringify(k)}:${canonicalizeJson(v)}`);
    }
    return `{${parts.join(',')}}`;
  }
  return JSON.stringify(value);
}

export function computeCanonicalBodySha256(body, method = '') {
  const upperMethod = String(method || '').toUpperCase();
  if (body === null || body === undefined || body === '') {
    return EMPTY_SHA256_HEX;
  }
  if (typeof body === 'object' && typeof body.getReader === 'function') {
    return EMPTY_SHA256_HEX;
  }
  if (
    (upperMethod === 'GET' || upperMethod === 'HEAD') &&
    typeof body === 'object' &&
    !Buffer.isBuffer(body) &&
    !(body instanceof Uint8Array) &&
    !Array.isArray(body) &&
    Object.keys(body).length === 0
  ) {
    return EMPTY_SHA256_HEX;
  }
  if (typeof body === 'string') {
    if (body.length === 0) return EMPTY_SHA256_HEX;
    try {
      const parsed = JSON.parse(body);
      if (parsed !== null && typeof parsed === 'object') {
        return crypto.createHash('sha256').update(canonicalizeJson(parsed), 'utf8').digest('hex');
      }
    } catch { /* hash raw string */ }
    return crypto.createHash('sha256').update(body, 'utf8').digest('hex');
  }
  if (Buffer.isBuffer(body) || body instanceof Uint8Array) {
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(body);
    if (buf.length === 0) return EMPTY_SHA256_HEX;
    try {
      const parsed = JSON.parse(buf.toString('utf8'));
      if (parsed !== null && typeof parsed === 'object') {
        return crypto.createHash('sha256').update(canonicalizeJson(parsed), 'utf8').digest('hex');
      }
    } catch { /* hash raw buffer */ }
    return crypto.createHash('sha256').update(buf).digest('hex');
  }
  if (typeof body === 'object') {
    return crypto.createHash('sha256').update(canonicalizeJson(body), 'utf8').digest('hex');
  }
  return crypto.createHash('sha256').update(String(body), 'utf8').digest('hex');
}

export function canonicalizePathAndQuery(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '/'), 'https://arix.local');
    const entries = [...u.searchParams.entries()];
    entries.sort((a, b) => (
      a[0] === b[0]
        ? (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0)
        : (a[0] < b[0] ? -1 : 1)
    ));
    const query = entries.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
    return query ? `${u.pathname}?${query}` : u.pathname;
  } catch {
    return String(rawUrl || '/');
  }
}

export function buildPopCanonicalPayload({ method = 'GET', url = '/', timestamp = '', nonce = '', deviceId = '', body = null } = {}) {
  const upperMethod = String(method || 'GET').toUpperCase();
  const pathAndQuery = canonicalizePathAndQuery(url);
  const bodySha256 = computeCanonicalBodySha256(body, upperMethod);
  return `${upperMethod}|${pathAndQuery}|${timestamp}|${nonce}|${deviceId}|${bodySha256}`;
}

/**
 * V46.2: Device-Bound Hardware Proof-of-Possession (ECDSA P-256 / SHA-256)
 * Persists device SPKI public keys durably at `dev_pubkey:<userId>:<deviceId>`.
 */
function normalizeSpkiB64(raw) {
  return String(raw || '')
    .replace(/-----BEGIN PUBLIC KEY-----/g, '')
    .replace(/-----END PUBLIC KEY-----/g, '')
    .replace(/\s+/g, '')
    .trim();
}

function decodeBase64Flexible(raw) {
  const clean = String(raw || '').trim().replace(/-/g, '+').replace(/_/g, '/');
  if (!clean) return Buffer.alloc(0);
  const padLen = (4 - (clean.length % 4)) % 4;
  return Buffer.from(clean + '='.repeat(padLen), 'base64');
}

export function validateDevicePublicKeySpki(publicKeySpkiB64) {
  const cleanB64 = normalizeSpkiB64(publicKeySpkiB64);
  if (!cleanB64) {
    return { ok: false, error: 'INVALID_PUBLIC_KEY_SPKI' };
  }
  try {
    const derKey = decodeBase64Flexible(cleanB64);
    const keyObj = crypto.createPublicKey({ key: derKey, format: 'der', type: 'spki' });
    if (keyObj.asymmetricKeyType !== 'ec') {
      return { ok: false, error: 'INVALID_PUBLIC_KEY_SPKI' };
    }
    const curve = keyObj.asymmetricKeyDetails?.namedCurve;
    if (curve && curve !== 'prime256v1' && curve !== 'P-256') {
      return { ok: false, error: 'UNSUPPORTED_PUBLIC_KEY_CURVE' };
    }
    return { ok: true, derKey, publicKeySpkiB64: derKey.toString('base64') };
  } catch {
    return { ok: false, error: 'INVALID_PUBLIC_KEY_SPKI' };
  }
}

export async function registerDevicePublicKey(userId, deviceId, publicKeySpkiB64) {
  const uid = sanitizeUserId(userId, '');
  const did = sanitizeDeviceId(deviceId, '');
  if (!uid || !did) {
    return { ok: false, error: 'userId and deviceId are required.' };
  }
  const keyCheck = validateDevicePublicKeySpki(publicKeySpkiB64);
  if (!keyCheck.ok) {
    return { ok: false, error: keyCheck.error };
  }
  const record = {
    publicKeySpkiB64: keyCheck.publicKeySpkiB64,
    algorithm: 'ECDSA-P256-SHA256',
    registeredAt: new Date().toISOString()
  };
  const persisted = await kvSetJsonDurable(`dev_pubkey:${uid}:${did}`, record, 86400 * 365);
  if (!persisted.ok || (isProductionRuntime() && !persisted.durable)) {
    return { ok: false, durable: false, error: persisted.error || 'DURABLE_STORE_UNAVAILABLE' };
  }
  return {
    ok: true,
    durable: Boolean(persisted.durable),
    userId: uid,
    deviceId: did,
    ...record
  };
}

export async function getDevicePublicKey(userId, deviceId) {
  const uid = sanitizeUserId(userId, '');
  const did = sanitizeDeviceId(deviceId, '');
  if (!uid || !did) return null;
  const res = await kvGetJsonStrict(`dev_pubkey:${uid}:${did}`, null);
  if (!res.ok || res.reachable === false) {
    const err = new Error('POP_KEY_STORE_UNAVAILABLE');
    err.code = 'POP_KEY_STORE_UNAVAILABLE';
    throw err;
  }
  if (!res.found || !res.value || typeof res.value !== 'object' || !res.value.publicKeySpkiB64) {
    return null;
  }
  return res.value;
}

export async function rollbackDevicePublicKey(userId, deviceId, priorRecord = null) {
  const uid = sanitizeUserId(userId, '');
  const did = sanitizeDeviceId(deviceId, '');
  if (!uid || !did) return { ok: false, error: 'userId and deviceId are required.' };
  const key = `dev_pubkey:${uid}:${did}`;
  if (priorRecord && typeof priorRecord === 'object' && priorRecord.publicKeySpkiB64) {
    await kvSetJson(key, priorRecord, 86400 * 365);
    return { ok: true, restored: true };
  }
  await kvDelete(key);
  return { ok: true, deleted: true };
}

async function resolvePopRequestBody(request, bodyOverride) {
  if (bodyOverride !== undefined) return bodyOverride;
  if (request?.rawBody !== undefined) return request.rawBody;
  if (request?.body === undefined || request?.body === null) return '';
  if (typeof request.body === 'object' && typeof request.body.getReader === 'function') {
    if (typeof request.clone === 'function' && !request.bodyUsed) {
      try {
        return await request.clone().text();
      } catch {
        return '';
      }
    }
    return '';
  }
  return request.body;
}

export async function verifyDeviceProofOfPossession(request, auth, bodyOverride = undefined) {
  const uid = sanitizeUserId(auth?.userId || '', '');
  const did = sanitizeDeviceId(auth?.deviceId || '', '');
  const inlinePubKey = auth?.publicKeyPem || auth?.publicKeySpkiB64 || '';

  if ((!uid || !did) && !inlinePubKey) {
    return { ok: true, popBound: false };
  }

  let pubRec = null;
  if (inlinePubKey) {
    const cleanB64 = normalizeSpkiB64(inlinePubKey);
    if (!cleanB64) {
      return { ok: false, status: 401, popBound: true, error: 'INVALID_PUBLIC_KEY_SPKI' };
    }
    pubRec = { publicKeySpkiB64: decodeBase64Flexible(cleanB64).toString('base64') };
  } else {
    try {
      pubRec = await getDevicePublicKey(uid, did);
    } catch {
      return {
        ok: false,
        status: 503,
        storeUnavailable: true,
        error: 'POP_KEY_STORE_UNAVAILABLE'
      };
    }
  }

  if (!pubRec || !pubRec.publicKeySpkiB64) {
    return { ok: true, popBound: false };
  }

  const sigB64 = (
    readHeader(request, 'x-arix-device-sig').trim() ||
    readHeader(request, 'x-device-signature').trim() ||
    readHeader(request, 'x-device-sig').trim()
  );
  const tsRaw = (
    readHeader(request, 'x-arix-device-ts').trim() ||
    readHeader(request, 'x-device-timestamp').trim() ||
    readHeader(request, 'x-device-ts').trim()
  );
  const nonce = (
    readHeader(request, 'x-arix-device-nonce').trim() ||
    readHeader(request, 'x-device-nonce').trim()
  );
  if (!sigB64 || !tsRaw || !nonce) {
    return { ok: false, status: 401, popBound: true, error: 'MISSING_DEVICE_POP_HEADERS' };
  }

  const ts = Number(tsRaw);
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > 300_000) {
    return { ok: false, status: 401, popBound: true, error: 'EXPIRED_POP_TIMESTAMP' };
  }

  const method = String(request?.method || 'GET').toUpperCase();
  const rawUrl = String(request?.url || request?.pathname || '/');
  const effectiveBody = await resolvePopRequestBody(request, bodyOverride);
  const computedBodyHash = computeCanonicalBodySha256(effectiveBody, method);

  const declaredBodyHash = (
    readHeader(request, 'x-device-body-sha256').trim() ||
    readHeader(request, 'x-arix-device-body-sha256').trim()
  ).toLowerCase();
  if (declaredBodyHash && declaredBodyHash !== computedBodyHash) {
    return { ok: false, status: 401, popBound: true, error: 'POP_BODY_HASH_MISMATCH' };
  }

  const canonical = buildPopCanonicalPayload({
    method,
    url: rawUrl,
    timestamp: tsRaw,
    nonce,
    deviceId: did,
    body: effectiveBody
  });
  const dataBuf = Buffer.from(canonical, 'utf8');

  let sigValid = false;
  try {
    const derKey = Buffer.from(pubRec.publicKeySpkiB64, 'base64');
    const sigBuf = decodeBase64Flexible(sigB64);
    if (sigBuf.length > 0) {
      sigValid = crypto.verify(
        'sha256',
        dataBuf,
        { key: derKey, format: 'der', type: 'spki' },
        sigBuf
      );
      if (!sigValid && sigBuf.length === 64) {
        sigValid = crypto.verify(
          'sha256',
          dataBuf,
          { key: derKey, format: 'der', type: 'spki', dsaEncoding: 'ieee-p1363' },
          sigBuf
        );
      }
    }
  } catch {
    sigValid = false;
  }

  if (!sigValid) {
    return { ok: false, status: 401, popBound: true, error: 'INVALID_DEVICE_POP_SIGNATURE' };
  }

  const safeNonce = nonce.slice(0, 128);
  const nonceClaimed = await kvSetIfNotExists(`pop_nonce:${did}:${safeNonce}`, '1', 660);
  if (!nonceClaimed) {
    return { ok: false, status: 401, popBound: true, error: 'REPLAYED_POP_NONCE' };
  }

  return { ok: true, popBound: true, bodySha256: computedBodyHash };
}


/**
 * Resolves caller identity:
 *  1. Internal Fly.io Realtime Worker (HMAC verified via sealed vault) -> authenticated: true
 *  2. Signed Arix Device Token (`X-Arix-Device-Token` or `Authorization: Bearer arix1...`) -> authenticated: true
 *  3. Verified Admin Master Password (if configured) -> authenticated: true
 *  4. Compat fallback (unverified header/cookie/body hint) -> authenticated: false (rejected unless ARIX_ALLOW_UNVERIFIED_COMPAT=1)
 *
 * NEVER trusts unverified JWT payloads.
 */
export function resolveAuthenticatedUserId(request, requestedUserId = 'owner', fallback = 'owner') {
  const env = globalThis.process?.env || {};
  const allowCompat = env.ARIX_ALLOW_UNVERIFIED_COMPAT === '1' && env.ARIX_REQUIRE_STRICT_AUTH !== '1';
  const deviceId = readHeader(request, 'x-arix-device-id').trim().slice(0, 64);

  // 1. Internal Fly.io Realtime Worker is cryptographically verified via sealed vault HMAC
  if (isInternalWorkerRequest(request)) {
    return {
      ok: true,
      authenticated: true,
      source: 'internal_worker',
      deviceId: deviceId || 'realtime_worker',
      userId: sanitizeUserId(requestedUserId, fallback)
    };
  }

  // 2. Cryptographically verified Arix signed device token (`X-Arix-Device-Token` or `Authorization: Bearer arix1...`)
  const authHdr = readHeader(request, 'authorization').trim();
  const bearerTok = authHdr.toLowerCase().startsWith('bearer ') ? authHdr.slice(7).trim() : '';
  const deviceTok = readHeader(request, 'x-arix-device-token').trim() || bearerTok;
  if (deviceTok) {
    const verified = verifySignedDeviceToken(deviceTok);
    if (verified.valid) {
      return {
        ok: true,
        authenticated: true,
        source: 'device_token',
        deviceId: verified.deviceId || deviceId,
        userId: verified.userId,
        jti: verified.jti || '',
        iat: verified.iat || 0,
        exp: verified.exp || 0
      };
    }
    // Reject forged/invalid Bearer or X-Arix-Device-Token explicitly instead of falling back silently
    return {
      ok: false,
      authenticated: false,
      source: 'invalid_bearer',
      deviceId,
      userId: fallback,
      error: 'Invalid or expired Arix bearer token.'
    };
  }

  // 3. Verified Admin Master Password (if configured)
  const adminSecret = String(env.ARIX_ADMIN_PASSWORD || '').trim();
  const providedAdmin = readHeader(request, 'x-admin-password').trim();
  if (adminSecret && providedAdmin) {
    const a = Buffer.from(providedAdmin, 'utf8');
    const b = Buffer.from(adminSecret, 'utf8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return {
        ok: true,
        authenticated: true,
        source: 'admin_secret',
        deviceId,
        userId: sanitizeUserId(requestedUserId, fallback)
      };
    }
    return {
      ok: false,
      authenticated: false,
      source: 'invalid_admin',
      deviceId,
      userId: fallback,
      error: 'Invalid admin credentials.'
    };
  }

  // 4. Fail closed by default so unauthenticated callers cannot impersonate arbitrary userId values.
  //    Compat mode is ONLY active when explicitly opted in via ARIX_ALLOW_UNVERIFIED_COMPAT=1.
  if (!allowCompat) {
    return {
      ok: false,
      authenticated: false,
      source: 'rejected',
      deviceId,
      userId: fallback,
      error: 'Authentication required. Provide a valid Arix device token, session, or worker secret.'
    };
  }

  // 5. Explicit opt-in compat mode (marked authenticated: false; never trusted for token minting or privileged ops)
  const headerUid = readHeader(request, 'x-arix-user-id').trim();
  const cookieHdr = readHeader(request, 'cookie');
  let cookieUid = '';
  if (cookieHdr) {
    const m = cookieHdr.match(/(?:^|;\s*)arix_uid=([^;]+)/);
    if (m) {
      try { cookieUid = decodeURIComponent(m[1]).trim(); } catch { cookieUid = m[1].trim(); }
    }
  }
  const hintUid = cookieUid || headerUid || requestedUserId;
  return {
    ok: true,
    authenticated: false,
    source: cookieUid ? 'cookie_hint_compat' : (headerUid ? 'header_hint_compat' : 'default_compat'),
    deviceId,
    userId: sanitizeUserId(hintUid, fallback)
  };
}
