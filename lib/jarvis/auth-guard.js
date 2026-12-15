/**
 * Arix JARVIS V45.2 — Unified Identity, Cryptographic Device Session & Worker Bridge Auth Guard
 *
 * Security Hardening (V45.2):
 *  - Eliminates unverified JWT payload trust (never decodes unsigned/unverified JWTs as authenticated).
 *  - Verifies HMAC-SHA256 signed Arix device tokens (`X-Arix-Device-Token` or `Authorization: Bearer arix1.<payload>.<sig>`).
 *  - Clearly distinguishes cryptographically verified callers (`authenticated: true`) from
 *    backward-compatible unverified device hints (`authenticated: false`, `source: 'device_hint_compat'`).
 *  - Signs & verifies Vercel <-> Fly.io Realtime Worker internal bridge requests (`X-Arix-Worker-Secret`)
 *    using a deterministic HMAC key derived from the shared sealed vault (zero extra env vars required).
 */
import crypto from 'node:crypto';
import { deriveVaultHmacKey } from './agora-token.js';

export function sanitizeUserId(raw, fallback = 'owner') {
  const s = String(raw || '').trim();
  if (!s) return fallback;
  return s.replace(/[^a-zA-Z0-9._:@-]/g, '_').slice(0, 64) || fallback;
}

export function getWorkerBridgeSecret() {
  return deriveVaultHmacKey('jarvis_worker_bridge_v45');
}

function getDeviceSessionSecret() {
  return deriveVaultHmacKey('jarvis_device_session_v45');
}

/**
 * Issues a cryptographically signed HMAC-SHA256 device session token bound to (userId, deviceId, exp).
 */
export function issueSignedDeviceToken(userId, deviceId = 'device', ttlSeconds = 86400 * 30) {
  const uid = sanitizeUserId(userId, 'owner');
  const did = String(deviceId || 'device').replace(/[^a-zA-Z0-9._:-]/g, '_').slice(0, 64);
  const exp = Math.floor(Date.now() / 1000) + Math.max(300, Math.min(86400 * 90, Number(ttlSeconds || 86400 * 30)));
  const payload = Buffer.from(JSON.stringify({ sub: uid, did, exp }), 'utf8').toString('base64url');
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
      deviceId: String(parsed.did || '').slice(0, 64)
    };
  } catch {
    return { valid: false };
  }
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
 * Resolves caller identity:
 *  1. Internal Fly.io Realtime Worker (HMAC verified via sealed vault) -> authenticated: true
 *  2. Signed Arix Device Token (`X-Arix-Device-Token` or `Authorization: Bearer arix1...`) -> authenticated: true
 *  3. Compat fallback (unverified header/cookie/body hint) -> authenticated: false (rejected when ARIX_REQUIRE_STRICT_AUTH=1)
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
        source: 'signed_device_token',
        deviceId: verified.deviceId || deviceId,
        userId: verified.userId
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
