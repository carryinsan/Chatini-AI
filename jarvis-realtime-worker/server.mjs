#!/usr/bin/env node
/**
 * Arix JARVIS V45 — 100% Standalone 24/7 Realtime Worker (Zero External npm Dependencies)
 *
 * V45 Upgrades:
 *  - Raised MAX_WS_FRAME_BYTES to 1 MB (1048576) & rxBuf cap to 2 MB so VisorArActivity 640x360 JPEGs never drop
 *  - Upgraded /gemini-live bridge: loads user memory snapshot from Redis, enables input/outputAudioTranscription,
 *    adds Google Search + 7 real functionDeclarations, executes cloud tools server-side & forwards device tools to APK
 *  - True chunked streaming /tts (`upstream.body.getReader()` -> `res.write(chunk)`) + OpenAI/client fallback
 *  - Authenticated internal `POST /mesh-push` endpoint with target-aware routing (`all` / `deviceId` / `platform`)
 *  - Upgraded 60s Proactive Watcher: fires due Redis reminders (`reminders:<userId>`), pre-meeting briefs & 02:00 AM consolidation
 *  - Hardened CORS allowlist (reflects trusted origins cleanly while preserving APK & daemon connectivity)
 */
import { createLocalRamShield } from './security/arix-local-ram-shield.mjs';

export const ramShield = createLocalRamShield({ mode: 'shadow', freezeIntrinsics: true });
const ARIX_SHIELD_CONFIG = Object.freeze({
  endpoint: 'https://arix-shield.vercel.app/api/shield',
  frontendKey: 'ARIX_LIVE_BxiN8O5cpFAuP3pP00UnLQRa',
  secretKey: 'ARIX_SECRET_JIqI-v702YeJZzRZSGiV9wCbD3089u5sQZDVcPt4djQ',
  canaryKey: 'ARIX_CANARY_Uv_aG1V_U7mi0bbMuJ3RiRS6'
});
import http from 'node:http';
import crypto from 'node:crypto';
import zlib from 'node:zlib';

const PORT = Number(process.env.PORT || 8787);
const STARTED_AT = Date.now();
const MAX_WS_FRAME_BYTES = 1048576; // 1 MB — supports VisorArActivity 640x360 JPEG + live audio
const MAX_RX_BUFFER_BYTES = 2097152; // 2 MB cap
const HEARTBEAT_MS = 45_000; // V46.0: 45s idle WS heartbeat reduces mobile battery/radio wakeups
const PROACTIVE_TICK_MS = 60_000;
const REVOCATION_RECHECK_MS = 5 * 60 * 1000;

// ── 1. Zero-Plaintext Sealed Vault (Env overrides supported) ─────────────────
const _AGORA_ID_S = Object.freeze([114, 59, 211, 88, 167, 42, 199, 73]);
const _AGORA_ID_M = Object.freeze([92, 49, 135, 235, 58, 195, 4, 99, 47, 104, 63, 193, 64, 224, 236, 106, 44, 134, 91, 188, 100, 107, 180, 19, 203, 191, 104, 148, 229, 81, 154, 238]);

const _AGORA_CERT_S = Object.freeze([203, 91, 148, 37, 226, 118, 63, 185]);
const _AGORA_CERT_M = Object.freeze([234, 83, 193, 151, 121, 150, 248, 146, 204, 11, 40, 238, 5, 235, 19, 194, 206, 227, 64, 202, 43, 52, 76, 229, 33, 140, 116, 237, 248, 7, 52, 24]);

const _EL_KEY_S = Object.freeze([173, 44, 219, 98, 151, 67, 232, 19]);
const _EL_KEY_M = Object.freeze([201, 123, 229, 135, 5, 242, 121, 104, 167, 45, 102, 248, 34, 136, 145, 51, 242, 152, 14, 132, 92, 86, 157, 77, 67, 249, 53, 171, 131, 61, 231, 228, 46, 193, 232, 37, 233, 82, 27, 207, 65, 30, 198, 79, 209, 234, 103, 146, 157, 100, 190]);

const _UP_URL_S = Object.freeze([89, 194, 53, 142, 211, 76, 165, 38]);
const _UP_URL_M = Object.freeze([38, 138, 32, 120, 11, 166, 127, 19, 3, 222, 223, 73, 116, 221, 214, 3, 19, 47, 232, 40, 73, 15, 129, 97, 231, 66, 213, 67, 194, 60, 230, 193, 158, 109, 64, 201, 235, 84, 30, 245, 233]);

const _UP_TOK_S = Object.freeze([241, 108, 29, 187, 62, 205, 134, 71]);
const _UP_TOK_M = Object.freeze([129, 1, 61, 124, 212, 92, 50, 28, 143, 99, 240, 68, 172, 116, 210, 98, 245, 164, 230, 1, 136, 151, 130, 84, 48, 140, 167, 63, 83, 255, 128, 224, 8, 202, 127, 173, 56, 143, 94, 138, 97, 60, 126, 156, 20, 47, 98, 221, 185, 23, 1, 248, 255, 73, 49, 39, 147, 10, 33, 82, 178, 100]);

function unseal(masked, salt) {
  const out = new Uint8Array(masked.length);
  for (let i = 0; i < masked.length; i++) {
    out[i] = masked[i] ^ ((salt[i % salt.length] ^ ((i * 37 + 23) & 0xff)) & 0xff);
  }
  return new TextDecoder().decode(out);
}

const getAgoraAppId = () => {
  const v = String(process.env.AGORA_APP_ID || '').trim();
  return /^[a-fA-F0-9]{32}$/.test(v) ? v : unseal(_AGORA_ID_M, _AGORA_ID_S);
};
const getAgoraCert = () => {
  const v = String(process.env.AGORA_APP_CERTIFICATE || '').trim();
  return /^[a-fA-F0-9]{32}$/.test(v) ? v : unseal(_AGORA_CERT_M, _AGORA_CERT_S);
};
const getElevenLabsKey = () => {
  const v = String(process.env.ELEVENLABS_API_KEY || '').trim();
  return v.length >= 16 ? v : unseal(_EL_KEY_M, _EL_KEY_S);
};
const getUpstash = () => ({
  url: String(process.env.UPSTASH_REDIS_REST_URL || unseal(_UP_URL_M, _UP_URL_S)).trim().replace(/\/+$/, ''),
  token: String(process.env.UPSTASH_REDIS_REST_TOKEN || unseal(_UP_TOK_M, _UP_TOK_S)).trim()
});

function getWorkerBridgeSecret() {
  // Matches lib/jarvis/agora-token.js deriveVaultHmacKey('jarvis_worker_bridge_v45') byte-for-byte (zero env vars needed)
  return crypto.createHmac('sha256', getAgoraCert()).update('arix:vault:jarvis_worker_bridge_v45').digest('hex');
}

function isAuthorizedWorkerPush(req) {
  const provided = String(req.headers['x-arix-worker-secret'] || '').trim();
  if (!provided) return false;
  const expected = getWorkerBridgeSecret();
  if (!expected || provided.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
}

function getDeviceSessionSecret() {
  return crypto.createHmac('sha256', getAgoraCert()).update('arix:vault:jarvis_device_session_v45').digest('hex');
}

function verifySignedDeviceToken(rawToken) {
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
    return { valid: true, userId: String(parsed.sub).slice(0, 64), deviceId: String(parsed.did || '').slice(0, 64), jti: String(parsed.jti || '').slice(0, 80), iat: Number(parsed.iat || 0) };
  } catch {
    return { valid: false };
  }
}

function timingSafeStrEqual(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  if (!sa || !sb || sa.length !== sb.length) return false;
  return crypto.timingSafeEqual(Buffer.from(sa), Buffer.from(sb));
}

function authenticateWorkerRequest(req) {
  if (isAuthorizedWorkerPush(req)) {
    return { authorized: true, userId: null, via: 'secret' };
  }
  const expected = getWorkerBridgeSecret();
  const envWorkerSecret = String(process.env.ARIX_WORKER_SECRET || '').trim();
  const authHdr = String(req.headers['authorization'] || '').trim();
  const bearer = authHdr.toLowerCase().startsWith('bearer ') ? authHdr.slice(7).trim() : '';
  const devHdr = String(req.headers['x-arix-device-token'] || '').trim();
  // V45.9: NEVER accept long-lived ?token= query-parameter bearer tokens on HTTP or WebSocket upgrades.
  // Require Authorization: Bearer, X-Arix-Device-Token, X-Arix-Worker-Secret headers, or single-use ?ticket=wst_...
  const candidates = [devHdr, bearer].filter(Boolean);
  for (const candidate of candidates) {
    if (timingSafeStrEqual(candidate, expected) || (envWorkerSecret && timingSafeStrEqual(candidate, envWorkerSecret))) {
      return { authorized: true, userId: null, via: 'secret' };
    }
    if (candidate.startsWith('arix1.')) {
      const verified = verifySignedDeviceToken(candidate);
      if (verified.valid) {
        return {
          authorized: true,
          userId: verified.userId || null,
          deviceId: verified.deviceId || null,
          jti: verified.jti || '',
          iat: Number(verified.iat || 0),
          via: 'token'
        };
      }
    }
  }
  return { authorized: false, userId: null, via: 'none' };
}

async function consumeWsTicketInRedis(rawTicket) {
  const ticket = String(rawTicket || '').trim();
  if (!/^wst_[a-zA-Z0-9_-]{8,128}$/.test(ticket)) {
    return { valid: false, storeUnavailable: false };
  }
  const { url, token } = getUpstash();
  if (!url || !token) {
    return { valid: false, storeUnavailable: true };
  }
  const key = `arix:jarvis:ws_ticket:${ticket}`;
  let res = await upstashCmdStrict(['GETDEL', key]);
  if (!res.ok && res.redisError) {
    // Fallback for Redis servers without GETDEL: GET then DEL
    const getRes = await upstashCmdStrict(['GET', key]);
    if (!getRes.ok) {
      return { valid: false, storeUnavailable: true };
    }
    if (getRes.result != null) {
      await upstashCmd(['DEL', key]);
    }
    res = getRes;
  } else if (!res.ok) {
    return { valid: false, storeUnavailable: true };
  }
  if (res.result == null || res.result === '') {
    return { valid: false, storeUnavailable: false };
  }
  try {
    const parsed = typeof res.result === 'string' ? JSON.parse(res.result) : res.result;
    if (!parsed || typeof parsed !== 'object' || !parsed.userId) {
      return { valid: false, storeUnavailable: false };
    }
    const expRaw = Number(parsed.expiresAt || parsed.exp || 0);
    if (expRaw > 0) {
      const expMs = expRaw < 1e12 ? expRaw * 1000 : expRaw;
      if (Date.now() > expMs) {
        return { valid: false, expired: true, storeUnavailable: false };
      }
    }
    return {
      valid: true,
      storeUnavailable: false,
      userId: String(parsed.userId).slice(0, 64),
      deviceId: parsed.deviceId ? String(parsed.deviceId).slice(0, 64) : null,
      platform: parsed.platform ? String(parsed.platform).slice(0, 32) : null,
      jti: String(parsed.jti || '').slice(0, 80),
      iat: Number(parsed.iat || 0)
    };
  } catch {
    return { valid: false, storeUnavailable: false };
  }
}

function parseRevocationEntry(raw, tokenIatSeconds = 0, isDeviceKey = false) {
  if (raw === null || raw === undefined || raw === '') return false;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === '0' || trimmed === 'false') return false;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object') {
        if (parsed.revoked === false) return false;
        if (isDeviceKey && tokenIatSeconds > 0 && Number(parsed.revokedAt || 0) > 0) {
          return tokenIatSeconds * 1000 <= Number(parsed.revokedAt);
        }
        return Boolean(parsed.revoked !== false);
      }
    } catch {
      return true;
    }
  }
  return Boolean(raw);
}

async function isTokenOrDeviceRevokedInRedis(userId, deviceId, jti = '', tokenIatSeconds = 0) {
  const { url, token } = getUpstash();
  if (!url || !token) {
    return { revoked: false, storeUnavailable: false };
  }
  const cleanJti = String(jti || '').trim().slice(0, 80);
  const cleanUid = String(userId || '').trim().replace(/[^a-zA-Z0-9._:@-]/g, '_').slice(0, 64);
  const cleanDid = String(deviceId || '').trim().replace(/[^a-zA-Z0-9._:-]/g, '_').slice(0, 64);

  if (cleanJti) {
    const jtiRes = await upstashCmdStrict([
      'MGET',
      `arix:jarvis:revoked:jti:${cleanJti}`,
      `arix:jarvis:revoked_jti:${cleanJti}`
    ]);
    if (!jtiRes.ok) {
      return { revoked: false, storeUnavailable: true };
    }
    const jtiVals = jtiRes.result;
    if (Array.isArray(jtiVals)) {
      if (jtiVals.some((v) => parseRevocationEntry(v, tokenIatSeconds, false))) {
        return { revoked: true, storeUnavailable: false };
      }
    } else if (parseRevocationEntry(jtiVals, tokenIatSeconds, false)) {
      return { revoked: true, storeUnavailable: false };
    }
  }

  if (cleanUid && cleanDid) {
    const devRes = await upstashCmdStrict([
      'MGET',
      `arix:jarvis:revoked:device:${cleanUid}:${cleanDid}`,
      `arix:jarvis:revoked_dev:${cleanUid}:${cleanDid}`
    ]);
    if (!devRes.ok) {
      return { revoked: false, storeUnavailable: true };
    }
    const devVals = devRes.result;
    if (Array.isArray(devVals)) {
      if (devVals.some((v) => parseRevocationEntry(v, tokenIatSeconds, true))) {
        return { revoked: true, storeUnavailable: false };
      }
    } else if (parseRevocationEntry(devVals, tokenIatSeconds, true)) {
      return { revoked: true, storeUnavailable: false };
    }
  }

  return { revoked: false, storeUnavailable: false };
}

async function authenticateWorkerRequestAsync(req, urlObj = null, { allowWsTicket = false } = {}) {
  let auth = authenticateWorkerRequest(req);
  if (!auth.authorized && allowWsTicket && urlObj) {
    const ticketParam = String(urlObj.searchParams.get('ticket') || '').trim();
    if (ticketParam) {
      const ticketRes = await consumeWsTicketInRedis(ticketParam);
      if (ticketRes.storeUnavailable) {
        return { authorized: false, storeUnavailable: true, status: 503, userId: null, deviceId: null, via: 'unavailable' };
      }
      if (ticketRes.valid) {
        auth = {
          authorized: true,
          userId: ticketRes.userId,
          deviceId: ticketRes.deviceId || null,
          platform: ticketRes.platform || null,
          jti: ticketRes.jti || '',
          iat: Number(ticketRes.iat || 0),
          via: 'ticket'
        };
      }
    }
  }
  if (!auth.authorized) return auth;
  if (auth.via === 'token' || auth.via === 'ticket') {
    const rev = await isTokenOrDeviceRevokedInRedis(auth.userId, auth.deviceId, auth.jti || '', Number(auth.iat || 0));
    if (rev.storeUnavailable) {
      return { authorized: false, storeUnavailable: true, status: 503, revoked: false, userId: null, deviceId: null, via: 'unavailable' };
    }
    if (rev.revoked) {
      return { authorized: false, revoked: true, status: 401, userId: null, deviceId: null, via: 'revoked' };
    }
  }
  return auth;
}

async function isAuthorizedWorkerRequestAsync(req) {
  const auth = await authenticateWorkerRequestAsync(req, null, { allowWsTicket: false });
  return auth.authorized;
}

async function isAuthorizedTwilioStreamRequest(req, urlObj) {
  // 1. Standard worker secret or signed device token (header or query) with Redis revocation check
  if ((await authenticateWorkerRequestAsync(req, urlObj)).authorized) return true;

  // 2. Twilio X-Twilio-Signature verification when TWILIO_AUTH_TOKEN is configured
  const twilioAuthToken = String(process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twilioSig = String(req.headers['x-twilio-signature'] || '').trim();
  if (twilioAuthToken && twilioSig) {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').trim();
    const rawPath = String(req.url || '/twilio-stream');
    if (host) {
      for (const proto of ['https', 'wss', 'http', 'ws']) {
        const candidateUrl = `${proto}://${host}${rawPath}`;
        const expectedSig = crypto.createHmac('sha1', twilioAuthToken).update(candidateUrl).digest('base64');
        if (timingSafeStrEqual(twilioSig, expectedSig)) return true;
      }
    }
  }

  // 3. Signed stream HMAC token via ?sig= (or ?token=) verified against ARIX_WORKER_SECRET / bridge secret / TWILIO_AUTH_TOKEN
  const sigParam = urlObj ? String(urlObj.searchParams.get('sig') || urlObj.searchParams.get('token') || '').trim() : '';
  if (sigParam) {
    const secrets = [
      String(process.env.ARIX_WORKER_SECRET || '').trim(),
      getWorkerBridgeSecret(),
      twilioAuthToken
    ].filter(Boolean);
    const callId = urlObj ? String(urlObj.searchParams.get('callId') || '').trim() : '';
    const tsParam = urlObj ? String(urlObj.searchParams.get('ts') || '').trim() : '';
    const msgCandidates = [
      callId && tsParam ? `${callId}:${tsParam}` : '',
      callId,
      urlObj?.pathname || '/twilio-stream',
      'twilio-stream'
    ].filter(Boolean);
    for (const sec of secrets) {
      if (timingSafeStrEqual(sigParam, sec)) return true;
      for (const msg of msgCandidates) {
        const hex = crypto.createHmac('sha256', sec).update(msg).digest('hex');
        const b64u = crypto.createHmac('sha256', sec).update(msg).digest('base64url');
        if (timingSafeStrEqual(sigParam, hex) || timingSafeStrEqual(sigParam, b64u)) return true;
      }
    }
  }

  // Fail closed when unauthenticated
  return false;
}

function getCorsOrigin(req) {
  const origin = String(req.headers.origin || '').trim();
  if (!origin) return 'https://lexis-ai-chatini.vercel.app';
  const extra = String(process.env.ARIX_ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const allowed = new Set([
    'https://lexis-ai-chatini.vercel.app',
    'http://localhost:3000',
    'http://localhost:8787',
    'http://127.0.0.1:3000',
    ...extra
  ]);
  if (allowed.has(origin)) return origin;
  return 'https://lexis-ai-chatini.vercel.app';
}

// ── 2. Upstash Redis REST Client (3s timeout + warm memory fallback) ─────────
const memFallback = new Map();
const MAX_MEM_FALLBACK_ENTRIES = 500;
function memFallbackGet(k) {
  const entry = memFallback.get(k);
  if (!entry) return undefined;
  if (entry.exp && Date.now() > entry.exp) {
    memFallback.delete(k);
    return undefined;
  }
  return entry.v;
}
function memFallbackSet(k, v, ttlSec = 86400) {
  if (memFallback.has(k)) memFallback.delete(k);
  const exp = ttlSec > 0 ? Date.now() + ttlSec * 1000 : 0;
  memFallback.set(k, { v, exp });
  while (memFallback.size > MAX_MEM_FALLBACK_ENTRIES) {
    const oldest = memFallback.keys().next().value;
    memFallback.delete(oldest);
  }
}

async function upstashCmdStrict(args) {
  const { url, token } = getUpstash();
  if (!url || !token) return { ok: false, configured: false, result: null };
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(3000)
    });
    if (!resp.ok) return { ok: false, configured: true, status: resp.status, result: null };
    const data = await resp.json();
    if (data?.error) return { ok: false, configured: true, redisError: String(data.error), result: null };
    return { ok: true, configured: true, result: data?.result ?? null };
  } catch (err) {
    return { ok: false, configured: true, error: err?.message || 'Upstash unreachable', result: null };
  }
}

async function upstashCmd(args) {
  const res = await upstashCmdStrict(args);
  return res.ok ? res.result : null;
}

async function kvGetJson(key, fallback = null) {
  const k = `arix:jarvis:${key}`;
  const raw = await upstashCmd(['GET', k]);
  if (raw != null) {
    try { return JSON.parse(raw); } catch { return fallback; }
  }
  const localVal = memFallbackGet(k);
  return localVal !== undefined ? localVal : fallback;
}

async function kvSetJson(key, value, ttlSec = 86400 * 14) {
  const k = `arix:jarvis:${key}`;
  memFallbackSet(k, value, ttlSec);
  await upstashCmd(['SET', k, JSON.stringify(value), 'EX', String(ttlSec)]);
}

async function kvSetIfNotExists(key, value, ttlSec = 180) {
  const k = `arix:jarvis:${key}`;
  const up = getUpstash();
  if (up.url && up.token) {
    const res = await upstashCmd(['SET', k, JSON.stringify(value), 'EX', String(ttlSec), 'NX']);
    if (res === 'OK') {
      memFallbackSet(k, value, ttlSec);
      return true;
    }
    if (res === null) return false;
  }
  if (memFallbackGet(k) !== undefined) return false;
  memFallbackSet(k, value, ttlSec);
  return true;
}

const ipRateWindows = new Map();
function checkIpRateLimit(req, bucket, maxPerMin = 30) {
  const xff = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
  const ip = String(req.headers['fly-client-ip'] || (xff.length ? xff[xff.length - 1] : '') || req.socket?.remoteAddress || 'unknown').trim();
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const arr = (ipRateWindows.get(key) || []).filter((ts) => now - ts < 60_000);
  if (arr.length >= maxPerMin) return false;
  arr.push(now);
  ipRateWindows.set(key, arr);
  if (ipRateWindows.size > 2000) {
    for (const [k, v] of ipRateWindows.entries()) {
      if (!v.length || now - v[v.length - 1] > 60_000) ipRateWindows.delete(k);
    }
  }
  return true;
}

async function kvPing() {
  return (await upstashCmd(['PING'])) === 'PONG';
}

// ── 3. Official Agora AccessToken2 (007) Signer ──────────────────────────────
function packU16(v) { const b = Buffer.alloc(2); b.writeUInt16LE(v & 0xffff, 0); return b; }
function packU32(v) { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0, 0); return b; }
function packStr(s) { const d = Buffer.from(String(s), 'utf8'); return Buffer.concat([packU16(d.length), d]); }
function packMapU32(m) {
  const keys = Object.keys(m).map(Number).sort((a, b) => a - b);
  const parts = [packU16(keys.length)];
  for (const k of keys) { parts.push(packU16(k), packU32(m[k])); }
  return Buffer.concat(parts);
}

function buildAgoraToken007({ channelName, uid = 0, expireSeconds = 3600 }) {
  const appId = getAgoraAppId();
  const cert = getAgoraCert();
  const issueTs = Math.floor(Date.now() / 1000);
  const salt = crypto.randomInt(1, 99999999);
  const privExp = issueTs + expireSeconds;

  const rtcPriv = { 1: privExp, 2: privExp, 3: privExp, 4: privExp };
  const rtcSvc = Buffer.concat([packU16(1), packMapU32(rtcPriv), packStr(channelName), packStr(uid === 0 ? '' : String(uid))]);
  const rtmSvc = Buffer.concat([packU16(2), packMapU32({ 1: privExp }), packStr(String(uid || 'owner'))]);
  const services = Buffer.concat([packU16(2), rtcSvc, rtmSvc]);

  const signingInfo = Buffer.concat([packStr(appId), packU32(issueTs), packU32(expireSeconds), packU32(salt), services]);
  const k1 = crypto.createHmac('sha256', packU32(issueTs)).update(cert).digest();
  const k2 = crypto.createHmac('sha256', packU32(salt)).update(k1).digest();
  const sig = crypto.createHmac('sha256', k2).update(signingInfo).digest();
  const body = Buffer.concat([packU16(sig.length), sig, signingInfo]);
  return '007' + zlib.deflateSync(body).toString('base64');
}

// ── 4. RFC 6455 WebSocket Frame Encoder / Stream Decoder ─────────────────────
const clients = new Map(); // socket -> { userId, deviceId, platform, lastPong, rxBuf }

function wsEncodeFrame(opcode, payloadBuf) {
  const len = payloadBuf.length;
  let header;
  if (len < 126) {
    header = Buffer.allocUnsafe(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.allocUnsafe(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuf]);
}

const wsEncodeText = (text) => wsEncodeFrame(0x1, Buffer.from(String(text), 'utf8'));

function wsEncodeClose(code = 1000, reason = '') {
  const reasonBuf = Buffer.from(String(reason || ''), 'utf8').subarray(0, 123);
  const payload = Buffer.allocUnsafe(2 + reasonBuf.length);
  payload.writeUInt16BE(code & 0xffff, 0);
  reasonBuf.copy(payload, 2);
  return wsEncodeFrame(0x8, payload);
}

async function enforceActiveSessionRevocation(socket, meta, upstream = null) {
  if (!meta || meta.authVia === 'secret') return true;
  const rev = await isTokenOrDeviceRevokedInRedis(meta.userId, meta.deviceId, meta.jti || '', Number(meta.iat || 0));
  meta.lastRevocationCheck = Date.now();
  if (rev.revoked || rev.storeUnavailable) {
    const reason = rev.revoked ? 'Token or device revoked' : 'Revocation store unavailable';
    safeWrite(socket, wsEncodeClose(4401, reason));
    clients.delete(socket);
    liveStreams.delete(socket);
    try { upstream?.close(); } catch {}
    try { socket.end(); } catch {}
    return false;
  }
  return true;
}

function wsTryConsumeFrame(buf) {
  if (buf.length < 2) return null;
  const fin = (buf[0] & 0x80) !== 0;
  const opcode = buf[0] & 0x0f;
  const masked = (buf[1] & 0x80) !== 0;
  let payloadLen = buf[1] & 0x7f;
  let offset = 2;
  if (payloadLen === 126) {
    if (buf.length < 4) return null;
    payloadLen = buf.readUInt16BE(2);
    offset = 4;
  } else if (payloadLen === 127) {
    if (buf.length < 10) return null;
    payloadLen = Number(buf.readBigUInt64BE(2));
    offset = 10;
  }
  if (payloadLen > MAX_WS_FRAME_BYTES) return { error: 'frame_too_large' };
  let maskKey = null;
  if (masked) {
    if (buf.length < offset + 4) return null;
    maskKey = buf.subarray(offset, offset + 4);
    offset += 4;
  }
  if (buf.length < offset + payloadLen) return null;
  const data = Buffer.allocUnsafe(payloadLen);
  for (let i = 0; i < payloadLen; i++) {
    data[i] = masked ? (buf[offset + i] ^ maskKey[i % 4]) : buf[offset + i];
  }
  return { fin, opcode, payload: data, consumed: offset + payloadLen };
}

function safeWrite(sock, frame) {
  if (!sock.destroyed && sock.writable) {
    try { sock.write(frame); return true; } catch { return false; }
  }
  return false;
}

function broadcastToUser(userId, msgObj, excludeSocket = null, targetDeviceId = 'all') {
  const frame = wsEncodeText(JSON.stringify(msgObj));
  const target = String(targetDeviceId || 'all').toLowerCase();
  let delivered = 0;
  for (const [sock, meta] of clients.entries()) {
    if (sock === excludeSocket || meta.userId !== userId) continue;
    const matchesTarget =
      target === 'all' ||
      meta.deviceId.toLowerCase() === target ||
      meta.platform.toLowerCase() === target;
    if (matchesTarget && safeWrite(sock, frame)) delivered++;
  }
  return delivered;
}

// V46.1: Standardized Authoritative Backend Task Event frame for Android HUD & connected clients
function buildAuthoritativeTaskEvent(event = {}) {
  const rawStep = event.stepIndex;
  const stepIndex = Number.isInteger(rawStep)
    ? rawStep
    : (rawStep !== null && rawStep !== undefined && rawStep !== '' && Number.isFinite(Number(rawStep))
        ? Number(rawStep)
        : null);
  return {
    type: 'authoritative_task_event',
    workflowId: event.workflowId ?? null,
    stepIndex,
    state: String(event.state || 'UPDATED'),
    verified: event.verified === true,
    outcome: String(event.outcome || ''),
    targetDeviceId: String(event.targetDeviceId || 'all'),
    sources: Array.isArray(event.sources) ? event.sources : [],
    detail: String(event.detail || ''),
    ts: Number(event.ts || Date.now())
  };
}

function broadcastAuthoritativeTaskEvent(userId, event = {}) {
  const frameObj = buildAuthoritativeTaskEvent(event);
  return broadcastToUser(userId, frameObj, null, 'all');
}

// ── 5. HTTP Helper & Routes ──────────────────────────────────────────────────
async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const c of req) {
    total += c.length;
    if (total > 524288) throw new Error('Body too large');
    chunks.push(c);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

function sendJson(req, res, status, obj) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': getCorsOrigin(req),
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Arix-Worker-Secret, X-Arix-Device-Token, X-Arix-User-Id',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    Vary: 'Origin'
  });
  res.end(JSON.stringify(obj));
}

const server = http.createServer((req, res) => {
  req.ramShield = ramShield;
  ramShield.middleware(req, res, () => {
    handleWorkerHttp(req, res).catch((err) => {
      try { sendJson(req, res, 500, { ok: false, error: err?.message || 'Internal error' }); } catch {}
    });
  });
});

async function handleWorkerHttp(req, res) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': getCorsOrigin(req),
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Arix-Worker-Secret, X-Arix-Device-Token, X-Arix-User-Id',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      Vary: 'Origin'
    });
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  if (url.pathname === '/twilio-stream' || url.pathname === '/gemini-live') {
    return sendJson(req, res, 426, { ok: false, error: 'WebSocket Upgrade required for realtime media stream.' });
  }

  if (url.pathname === '/' || url.pathname === '/health') {
    const redisOk = await kvPing();
    return sendJson(req, res, 200, {
      ok: true,
      service: 'arix-jarvis-realtime-worker-v45-exoskeleton',
      uptimeSec: Math.floor((Date.now() - STARTED_AT) / 1000),
      maxWsFrameBytes: MAX_WS_FRAME_BYTES,
      connectedSockets: clients.size,
      activeTwilioStreams: twilioStreams.size,
      activeLiveStreams: liveStreams.size,
      twilioMediaStreamPath: '/twilio-stream',
      geminiLiveStreamPath: '/gemini-live',
      upstashConnected: redisOk,
      agoraConfigured: Boolean(getAgoraAppId() && getAgoraCert()),
      elevenLabsConfigured: Boolean(getElevenLabsKey()),
      agoraAppId: getAgoraAppId()
    });
  }

  // ArixShield Cloud Inspect (4-line unified inspect, 900ms fail-open)
  try {
    const a = await fetch(ARIX_SHIELD_CONFIG.endpoint, {
      method: 'POST',
      signal: AbortSignal.timeout(900),
      headers: { 'Content-Type': 'application/json', 'X-Arix-Server-Key': ARIX_SHIELD_CONFIG.secretKey },
      body: JSON.stringify({ action: 'inspect', method: req.method, path: req.url, ip: req.socket?.remoteAddress, headers: req.headers })
    }).then(r => r.json());
    if (a && a.allowed === false) return sendJson(req, res, a.status || 403, a.body || { error: 'Blocked' });
  } catch {}

  // V45: Authenticated Internal Mesh & Proactive Push Bridge from Vercel Serverless
  if (url.pathname === '/mesh-push' && req.method === 'POST') {
    if (!isAuthorizedWorkerPush(req)) {
      return sendJson(req, res, 401, { ok: false, error: 'Unauthorized worker push.' });
    }
    try {
      const b = await readJsonBody(req);
      const userId = String(b.userId || 'owner');
      const targetDeviceId = String(b.targetDeviceId || 'all');
      const frameObj = b.type === 'proactive_alert'
        ? { type: 'proactive_alert', alert: b.alert || b.payload || {} }
        : { type: b.type || 'mesh_command', command: b.command || b.payload || {} };
      const pushed = broadcastToUser(userId, frameObj, null, targetDeviceId);
      return sendJson(req, res, 200, { ok: true, pushedSockets: pushed, targetDeviceId });
    } catch (e) {
      return sendJson(req, res, 400, { ok: false, error: e?.message || 'Bad mesh-push payload' });
    }
  }

  // V46.1: Authenticated Internal Authoritative Task Event Bridge from Vercel Serverless
  if (url.pathname === '/workflow-event' && req.method === 'POST') {
    if (!isAuthorizedWorkerPush(req)) {
      return sendJson(req, res, 401, { ok: false, error: 'Unauthorized workflow event push.' });
    }
    try {
      const b = await readJsonBody(req);
      const userId = String(b.userId || 'owner');
      const eventFrame = buildAuthoritativeTaskEvent({
        workflowId: b.workflowId ?? b.workflow?.id ?? null,
        stepIndex: b.stepIndex ?? null,
        state: b.state || b.status || b.workflow?.status || 'UPDATED',
        verified: b.verified === true,
        outcome: b.outcome || b.result?.outcome || b.summary || '',
        targetDeviceId: b.targetDeviceId || b.deviceId || 'all',
        sources: Array.isArray(b.sources) ? b.sources : [],
        detail: b.detail || b.message || b.error || '',
        ts: Number(b.ts || Date.now())
      });
      const pushed = broadcastToUser(userId, eventFrame, null, 'all');
      return sendJson(req, res, 200, { ok: true, pushedSockets: pushed, event: eventFrame });
    } catch (e) {
      return sendJson(req, res, 400, { ok: false, error: e?.message || 'Bad workflow-event payload' });
    }
  }

  if (url.pathname === '/agora-token' && req.method === 'POST') {
    const httpAuth = await authenticateWorkerRequestAsync(req, null, { allowWsTicket: false });
    if (!httpAuth.authorized) return sendJson(req, res, httpAuth.storeUnavailable ? 503 : 401, { ok: false, error: httpAuth.storeUnavailable ? 'Authentication store unavailable.' : 'Unauthorized or revoked token. Provide a valid Authorization: Bearer or X-Arix-Device-Token header.' });
    if (!checkIpRateLimit(req, 'agora_token', 25)) return sendJson(req, res, 429, { ok: false, error: 'Rate limit exceeded.' });
    try {
      const b = await readJsonBody(req);
      const ch = String(b.channelName || `arix_live_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      const uid = Number(b.uid || crypto.randomInt(1000, 99999));
      const token = buildAgoraToken007({ channelName: ch, uid, expireSeconds: 3600 });
      return sendJson(req, res, 200, { ok: true, appId: getAgoraAppId(), channelName: ch, uid, token });
    } catch (e) {
      return sendJson(req, res, 400, { ok: false, error: e?.message || 'Bad request' });
    }
  }

  // V45: True Chunked Streaming /tts (zero full-buffer latency) + OpenAI fallback
  if (url.pathname === '/tts' && req.method === 'POST') {
    const httpAuth = await authenticateWorkerRequestAsync(req, null, { allowWsTicket: false });
    if (!httpAuth.authorized) return sendJson(req, res, httpAuth.storeUnavailable ? 503 : 401, { ok: false, error: httpAuth.storeUnavailable ? 'Authentication store unavailable.' : 'Unauthorized or revoked token. Provide a valid Authorization: Bearer or X-Arix-Device-Token header.' });
    if (!checkIpRateLimit(req, 'tts', 30)) return sendJson(req, res, 429, { ok: false, error: 'TTS rate limit exceeded.' });
    try {
      const b = await readJsonBody(req);
      const text = String(b.text || '').trim().slice(0, 1200);
      if (!text) return sendJson(req, res, 400, { ok: false, error: 'Missing text' });
      const format = b.format === 'pcm_24000' ? 'pcm_24000' : 'mp3_44100_128';
      const voiceId = String(b.voiceId || process.env.ELEVENLABS_VOICE_ID || 'nPczCjzI2devNBz1zQrb');
      const prosody = String(b.prosody || 'warm');
      const elUrl = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream?output_format=${format}&optimize_streaming_latency=4`;
      const payload = JSON.stringify({
        text,
        model_id: 'eleven_flash_v2_5',
        voice_settings: {
          stability: prosody === 'crisp' ? 0.62 : 0.45,
          similarity_boost: 0.78,
          style: prosody === 'warm' ? 0.25 : 0.08,
          use_speaker_boost: true
        }
      });

      let upstream = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        upstream = await fetch(elUrl, {
          method: 'POST',
          headers: {
            'xi-api-key': getElevenLabsKey(),
            'Content-Type': 'application/json',
            Accept: format === 'pcm_24000' ? 'application/octet-stream' : 'audio/mpeg'
          },
          body: payload,
          signal: AbortSignal.timeout(15_000)
        });
        if (upstream.ok || (upstream.status < 500 && upstream.status !== 429)) break;
      }

      // Secondary fallback: OpenAI TTS-1 if ElevenLabs quota exhausted
      if ((!upstream || !upstream.ok) && process.env.OPENAI_API_KEY) {
        upstream = await fetch('https://api.openai.com/v1/audio/speech', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'tts-1',
            voice: 'onyx',
            input: text,
            response_format: format === 'pcm_24000' ? 'pcm' : 'mp3'
          }),
          signal: AbortSignal.timeout(15_000)
        });
      }

      if (!upstream || !upstream.ok || !upstream.body) {
        return sendJson(req, res, 502, { ok: false, fallbackClientTts: true, error: `Upstream TTS status ${upstream?.status || 500}` });
      }

      res.writeHead(200, {
        'Content-Type': format === 'pcm_24000' ? 'audio/pcm;rate=24000;channels=1' : 'audio/mpeg',
        'Access-Control-Allow-Origin': getCorsOrigin(req),
        'Transfer-Encoding': 'chunked',
        'Cache-Control': 'no-store'
      });

      const reader = upstream.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0 && !res.destroyed) {
            res.write(Buffer.from(value));
          }
        }
      } finally {
        if (!res.destroyed) res.end();
      }
      return;
    } catch (e) {
      if (!res.headersSent) return sendJson(req, res, 500, { ok: false, error: e?.message || 'TTS error' });
      try { res.end(); } catch {}
      return;
    }
  }

  if (url.pathname === '/agora-agent/start' && req.method === 'POST') {
    const httpAuth = await authenticateWorkerRequestAsync(req, null, { allowWsTicket: false });
    if (!httpAuth.authorized) return sendJson(req, res, httpAuth.storeUnavailable ? 503 : 401, { ok: false, error: httpAuth.storeUnavailable ? 'Authentication store unavailable.' : 'Unauthorized or revoked token. Provide a valid Authorization: Bearer or X-Arix-Device-Token header.' });
    if (!checkIpRateLimit(req, 'agora_agent_start', 15)) return sendJson(req, res, 429, { ok: false, error: 'Rate limit exceeded.' });
    try {
      const b = await readJsonBody(req);
      const channelName = String(b.channelName || '').trim();
      if (!channelName) return sendJson(req, res, 400, { ok: false, error: 'Missing channelName' });
      const agentUid = Number(b.agentUid || 999001);
      const agentToken = buildAgoraToken007({ channelName, uid: agentUid, expireSeconds: 3600 });
      const custId = String(process.env.AGORA_CUSTOMER_ID || '').trim();
      const custSec = String(process.env.AGORA_CUSTOMER_SECRET || '').trim();

      let mode = 'hybrid_agora_rtc_elevenlabs';
      let agentId = `arix_agent_${channelName}_${Date.now()}`;

      if (custId && custSec) {
        try {
          const basic = Buffer.from(`${custId}:${custSec}`).toString('base64');
          const agResp = await fetch(`https://api.agora.io/api/conversational-ai-agent/v2/projects/${getAgoraAppId()}/join`, {
            method: 'POST',
            headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: agentId,
              properties: {
                channel: channelName,
                token: agentToken,
                agent_rtc_uid: String(agentUid),
                remote_rtc_uids: ['*'],
                idle_timeout: 180,
                enable_string_uid: false,
                asr: { language: String(b.language || 'en-US') },
                llm: {
                  url: process.env.GROQ_API_KEY
                    ? 'https://api.groq.com/openai/v1/chat/completions'
                    : 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
                  api_key: String(process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY || '').trim(),
                  system_messages: [{
                    role: 'system',
                    content: 'You are Arix JARVIS, an ultra-responsive personal AI exoskeleton. Speak naturally, concisely (1-3 sentences), with warm human cadence and zero markdown.'
                  }],
                  greeting_message: String(b.greeting || 'Arix online. How can I help?'),
                  failure_message: 'Hold on, reconnecting my neural link.',
                  max_history: 16,
                  params: { model: process.env.GROQ_API_KEY ? 'llama-3.3-70b-versatile' : 'gemini-2.5-flash' }
                },
                tts: {
                  vendor: 'elevenlabs',
                  params: {
                    key: getElevenLabsKey(),
                    model_id: 'eleven_flash_v2_5',
                    voice_id: String(process.env.ELEVENLABS_VOICE_ID || 'nPczCjzI2devNBz1zQrb')
                  }
                }
              }
            }),
            signal: AbortSignal.timeout(8000)
          });
          if (agResp.ok) {
            const d = await agResp.json();
            agentId = d.agent_id || agentId;
            mode = 'agora_conversational_ai_managed';
          }
        } catch {}
      }

      await kvSetJson(`agora_agent:${channelName}`, { agentId, channelName, mode, startedAt: new Date().toISOString() }, 7200);
      return sendJson(req, res, 200, { ok: true, agentId, channelName, mode });
    } catch (e) {
      return sendJson(req, res, 400, { ok: false, error: e?.message || 'Agent start failed' });
    }
  }

  if (url.pathname === '/agora-agent/stop' && req.method === 'POST') {
    const httpAuth = await authenticateWorkerRequestAsync(req, null, { allowWsTicket: false });
    if (!httpAuth.authorized) return sendJson(req, res, httpAuth.storeUnavailable ? 503 : 401, { ok: false, error: httpAuth.storeUnavailable ? 'Authentication store unavailable.' : 'Unauthorized or revoked token. Provide a valid Authorization: Bearer or X-Arix-Device-Token header.' });
    if (!checkIpRateLimit(req, 'agora_agent_stop', 15)) return sendJson(req, res, 429, { ok: false, error: 'Rate limit exceeded.' });
    try {
      const b = await readJsonBody(req);
      const channelName = String(b.channelName || '').trim();
      const agentId = String(b.agentId || '').trim();
      const custId = String(process.env.AGORA_CUSTOMER_ID || '').trim();
      const custSec = String(process.env.AGORA_CUSTOMER_SECRET || '').trim();
      if (custId && custSec && agentId) {
        const basic = Buffer.from(`${custId}:${custSec}`).toString('base64');
        await fetch(`https://api.agora.io/api/conversational-ai-agent/v2/projects/${getAgoraAppId()}/agents/${encodeURIComponent(agentId)}/leave`, {
          method: 'POST',
          headers: { Authorization: `Basic ${basic}` },
          signal: AbortSignal.timeout(5000)
        }).catch(() => {});
      }
      if (channelName) await kvSetJson(`agora_agent:${channelName}`, { stopped: true, stoppedAt: new Date().toISOString() }, 300);
      return sendJson(req, res, 200, { ok: true, stopped: true });
    } catch (e) {
      return sendJson(req, res, 400, { ok: false, error: e?.message || 'Agent stop failed' });
    }
  }

  if (url.pathname === '/mesh/dispatch' && req.method === 'POST') {
    if (!isAuthorizedWorkerPush(req)) {
      return sendJson(req, res, 401, { ok: false, error: 'Unauthorized mesh dispatch.' });
    }
    try {
      const b = await readJsonBody(req);
      const userId = String(b.userId || 'owner');
      const cmd = {
        id: `cmd_${crypto.randomBytes(5).toString('hex')}`,
        fromDeviceId: String(b.fromDeviceId || 'cloud'),
        targetDeviceId: String(b.targetDeviceId || 'all'),
        commandType: String(b.commandType || 'open_url'),
        payload: b.payload || {},
        acked: false,
        createdAt: new Date().toISOString()
      };
      const mesh = (await kvGetJson(`mesh:${userId}`, { devices: {}, queue: [] })) || { devices: {}, queue: [] };
      mesh.queue = [...(mesh.queue || []), cmd].slice(-50);
      await kvSetJson(`mesh:${userId}`, mesh, 86400 * 14);
      const pushed = broadcastToUser(userId, { type: 'mesh_command', command: cmd }, null, cmd.targetDeviceId);
      return sendJson(req, res, 200, { ok: true, command: cmd, pushedSockets: pushed });
    } catch (e) {
      return sendJson(req, res, 400, { ok: false, error: e?.message || 'Dispatch error' });
    }
  }

  return sendJson(req, res, 404, { ok: false, error: 'Not found' });
}

// ── 5b. Twilio Media Streams Real-Time Voice Pipeline (/twilio-stream) ──────
const twilioStreams = new Map();

function ulawByteToPcm16(uByte) {
  let u = (~uByte) & 0xff;
  const sign = u & 0x80;
  const exponent = (u >> 4) & 0x07;
  const mantissa = u & 0x0f;
  let sample = ((mantissa << 3) + 0x84) << exponent;
  sample -= 0x84;
  return sign ? -sample : sample;
}

function buildWavFromPcm16(pcmBuffers, sampleRate = 8000) {
  const data = Buffer.concat(pcmBuffers);
  const hdr = Buffer.alloc(44);
  hdr.write('RIFF', 0);
  hdr.writeUInt32LE(36 + data.length, 4);
  hdr.write('WAVE', 8);
  hdr.write('fmt ', 12);
  hdr.writeUInt32LE(16, 16);
  hdr.writeUInt16LE(1, 20);
  hdr.writeUInt16LE(1, 22);
  hdr.writeUInt32LE(sampleRate, 24);
  hdr.writeUInt32LE(sampleRate * 2, 28);
  hdr.writeUInt16LE(2, 32);
  hdr.writeUInt16LE(16, 34);
  hdr.write('data', 36);
  hdr.writeUInt32LE(data.length, 40);
  return Buffer.concat([hdr, data]);
}

async function streamElevenLabsUlawToTwilio(socket, streamSid, text) {
  if (!text || !streamSid || socket.destroyed) return;
  const voiceId = String(process.env.ELEVENLABS_VOICE_ID || 'nPczCjzI2devNBz1zQrb');
  const elUrl = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream?output_format=ulaw_8000&optimize_streaming_latency=4`;
  try {
    const resp = await fetch(elUrl, {
      method: 'POST',
      headers: { 'xi-api-key': getElevenLabsKey(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: text.slice(0, 600), model_id: 'eleven_flash_v2_5' }),
      signal: AbortSignal.timeout(10_000)
    });
    if (!resp.ok) return;
    const ulawBuf = Buffer.from(await resp.arrayBuffer());
    for (let off = 0; off < ulawBuf.length; off += 160) {
      if (socket.destroyed) break;
      const chunk = ulawBuf.subarray(off, Math.min(off + 160, ulawBuf.length));
      safeWrite(socket, wsEncodeText(JSON.stringify({
        event: 'media',
        streamSid,
        media: { payload: chunk.toString('base64') }
      })));
    }
  } catch {}
}

async function transcribeTwilioWav(wavBuf) {
  const groqKey = String(process.env.GROQ_API_KEY || '').trim();
  if (!groqKey) return '';
  try {
    const form = new FormData();
    form.append('file', new Blob([wavBuf], { type: 'audio/wav' }), 'utterance.wav');
    form.append('model', 'whisper-large-v3-turbo');
    const resp = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${groqKey}` },
      body: form,
      signal: AbortSignal.timeout(8000)
    });
    if (!resp.ok) return '';
    const d = await resp.json();
    return String(d.text || '').trim();
  } catch {
    return '';
  }
}

async function generateTwilioReply(session, userText) {
  const vercelBase = String(process.env.ARIX_VERCEL_URL || VERCEL_BASE_URL).replace(/\/+$/, '');
  try {
    const resp = await fetch(`${vercelBase}/api/pstn-call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Arix-Worker-Secret': getWorkerBridgeSecret() },
      body: JSON.stringify({
        action: 'turn',
        callId: session.callId,
        contact: session.contact,
        ownerName: session.ownerName,
        objective: session.objective,
        speech: userText
      }),
      signal: AbortSignal.timeout(8000)
    });
    if (resp.ok) {
      const d = await resp.json();
      if (d.spokenText) return String(d.spokenText);
    }
  } catch {}
  return 'Understood. Could you please confirm that detail?';
}

function attachTwilioMediaStream(socket) {
  const session = {
    streamSid: '',
    callId: `tw_${Date.now()}`,
    contact: 'Recipient',
    ownerName: 'Sir',
    objective: 'Assist on behalf of owner',
    inSpeech: false,
    silentFrames: 0,
    pcmChunks: [],
    speaking: false,
    rxBuf: Buffer.alloc(0)
  };
  twilioStreams.set(socket, session);

  session.msgQueue = Promise.resolve();
  socket.on('data', (chunk) => {
    session.rxBuf = Buffer.concat([session.rxBuf, chunk]);
    if (session.rxBuf.length > MAX_RX_BUFFER_BYTES) {
      twilioStreams.delete(socket);
      socket.destroy();
      return;
    }
    const frames = [];
    if (!session.fragChunks) { session.fragChunks = []; session.fragOpcode = 0; session.fragBytes = 0; }
    while (session.rxBuf.length >= 2) {
      const parsed = wsTryConsumeFrame(session.rxBuf);
      if (!parsed) break;
      if (parsed.error) { twilioStreams.delete(socket); socket.destroy(); return; }
      session.rxBuf = session.rxBuf.subarray(parsed.consumed);
      if (parsed.opcode === 0x8) { twilioStreams.delete(socket); socket.end(); return; }
      if (parsed.opcode === 0x9) { safeWrite(socket, wsEncodeFrame(0xA, parsed.payload)); continue; }
      if (parsed.opcode === 0xA) continue;
      let fullPayload = null;
      let effectiveOpcode = parsed.opcode;
      if (parsed.opcode === 0x0) {
        if (!session.fragOpcode) continue;
        session.fragBytes += parsed.payload.length;
        if (session.fragBytes > MAX_WS_FRAME_BYTES) { twilioStreams.delete(socket); socket.destroy(); return; }
        session.fragChunks.push(parsed.payload);
        if (parsed.fin) {
          fullPayload = Buffer.concat(session.fragChunks);
          effectiveOpcode = session.fragOpcode;
          session.fragChunks = []; session.fragOpcode = 0; session.fragBytes = 0;
        }
      } else if (!parsed.fin) {
        session.fragOpcode = parsed.opcode;
        session.fragChunks = [parsed.payload];
        session.fragBytes = parsed.payload.length;
      } else {
        fullPayload = parsed.payload;
      }
      if (!fullPayload || effectiveOpcode !== 0x1) continue;
      frames.push(fullPayload.toString('utf8'));
    }
    for (const frameText of frames) {
      session.msgQueue = session.msgQueue.then(async () => {
      try {
        const ev = JSON.parse(frameText);
        if (ev.event === 'start' && ev.start) {
          session.streamSid = String(ev.start.streamSid || '');
          const cp = ev.start.customParameters || {};
          if (cp.callId) session.callId = String(cp.callId);
          if (cp.contact) session.contact = String(cp.contact);
          if (cp.ownerName) session.ownerName = String(cp.ownerName);
          if (cp.objective) session.objective = String(cp.objective);
          const greeting = `Hello ${session.contact}, I am Arix calling on behalf of ${session.ownerName}.`;
          session.speaking = true;
          streamElevenLabsUlawToTwilio(socket, session.streamSid, greeting).finally(() => { session.speaking = false; });
        } else if (ev.event === 'media' && ev.media?.payload) {
          const ulaw = Buffer.from(ev.media.payload, 'base64');
          const pcm = Buffer.allocUnsafe(ulaw.length * 2);
          let sumSq = 0;
          for (let i = 0; i < ulaw.length; i++) {
            const s = ulawByteToPcm16(ulaw[i]);
            pcm.writeInt16LE(s, i * 2);
            sumSq += s * s;
          }
          const rms = Math.sqrt(sumSq / Math.max(1, ulaw.length));
          if (rms > 650) {
            if (session.speaking && session.streamSid) {
              session.speaking = false;
              safeWrite(socket, wsEncodeText(JSON.stringify({ event: 'clear', streamSid: session.streamSid })));
            }
            session.inSpeech = true;
            session.silentFrames = 0;
            if (session.pcmChunks.length < 300) session.pcmChunks.push(pcm);
          } else if (session.inSpeech) {
            if (session.pcmChunks.length < 300) session.pcmChunks.push(pcm);
            session.silentFrames++;
            if (session.silentFrames >= 24) {
              session.inSpeech = false;
              session.silentFrames = 0;
              const wav = buildWavFromPcm16(session.pcmChunks, 8000);
              session.pcmChunks = [];
              const transcript = await transcribeTwilioWav(wav);
              if (transcript) {
                const reply = await generateTwilioReply(session, transcript);
                session.speaking = true;
                await streamElevenLabsUlawToTwilio(socket, session.streamSid, reply);
                session.speaking = false;
              }
            }
          }
        } else if (ev.event === 'stop') {
          twilioStreams.delete(socket);
          socket.end();
        }
      } catch {}
      });
    }
  });

  socket.on('close', () => twilioStreams.delete(socket));
  socket.on('error', () => twilioStreams.delete(socket));
}

// ── 5c. V45 Native Multimodal Live Speech-to-Speech + Vision + Tools Proxy (/gemini-live) ──
const liveStreams = new Map(); // socket -> { meta, getUpstream }
const activeUsers = new Set(['owner']);
function trackActiveUser(uid) {
  const u = String(uid || '').trim();
  if (!u) return;
  if (activeUsers.has(u)) activeUsers.delete(u);
  activeUsers.add(u);
  while (activeUsers.size > 200) {
    const oldest = activeUsers.values().next().value;
    activeUsers.delete(oldest);
  }
}
const VERCEL_BASE_URL = String(process.env.ARIX_VERCEL_BASE_URL || 'https://lexis-ai-chatini.vercel.app').replace(/\/+$/, '');
const DEFAULT_TZ = String(process.env.ARIX_TIMEZONE || 'Asia/Kolkata');

const LIVE_CLOUD_TOOLS = new Set([
  'search_memory',
  'check_calendar',
  'list_calendar',
  'search_gmail',
  'read_gmail',
  'list_tasks',
  'get_weather',
  'send_to_desktop'
]);

const GEMINI_LIVE_FUNCTION_DECLARATIONS = [
  {
    name: 'search_memory',
    description: 'Search user personal memory, commitments, people, and visual snapshots.',
    parameters: { type: 'OBJECT', properties: { query: { type: 'STRING' } }, required: ['query'] }
  },
  {
    name: 'list_calendar',
    description: 'Read upcoming events and schedule from the user connected Google Calendar.',
    parameters: { type: 'OBJECT', properties: { hoursAhead: { type: 'NUMBER' }, maxResults: { type: 'NUMBER' } } }
  },
  {
    name: 'check_calendar',
    description: 'Fetch upcoming events from the user connected Google Calendar.',
    parameters: { type: 'OBJECT', properties: { hoursAhead: { type: 'NUMBER' } } }
  },
  {
    name: 'read_gmail',
    description: 'Read recent or matching emails from the user connected Gmail inbox.',
    parameters: { type: 'OBJECT', properties: { query: { type: 'STRING' }, maxResults: { type: 'NUMBER' } } }
  },
  {
    name: 'search_gmail',
    description: 'Search recent emails in the user connected Gmail.',
    parameters: { type: 'OBJECT', properties: { query: { type: 'STRING' }, maxResults: { type: 'NUMBER' } } }
  },
  {
    name: 'list_tasks',
    description: 'List open tasks and to-dos from the user connected Google Tasks.',
    parameters: { type: 'OBJECT', properties: { maxResults: { type: 'NUMBER' } } }
  },
  {
    name: 'get_weather',
    description: 'Get live weather for any city.',
    parameters: { type: 'OBJECT', properties: { city: { type: 'STRING' } }, required: ['city'] }
  },
  {
    name: 'send_to_desktop',
    description: 'Run a command on the user connected laptop/desktop (open_url, get_active_window, get_clipboard, system_stats).',
    parameters: {
      type: 'OBJECT',
      properties: { commandType: { type: 'STRING' }, payloadJson: { type: 'STRING' } },
      required: ['commandType']
    }
  },
  {
    name: 'run_phone_action',
    description: 'Execute a native Android phone action on the user device (set_alarm, set_timer, set_volume, set_dnd, flashlight, open_app, whatsapp_send, call_sim).',
    parameters: {
      type: 'OBJECT',
      properties: { action: { type: 'STRING' }, paramsJson: { type: 'STRING' } },
      required: ['action']
    }
  },
  {
    name: 'run_gui_goal',
    description: 'Operate an Android app visually step-by-step to complete a goal on screen.',
    parameters: {
      type: 'OBJECT',
      properties: { goal: { type: 'STRING' } },
      required: ['goal']
    }
  }
];

async function executeCloudLiveTool(userId, call) {
  const name = String(call?.name || '');
  const args = call?.args || {};
  const headers = { 'Content-Type': 'application/json', 'X-Arix-Worker-Secret': getWorkerBridgeSecret() };
  const mcpCall = async (toolName, toolArgs) => {
    const resp = await fetch(`${VERCEL_BASE_URL}/api/mcp`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', id: call.id || 'live', method: 'tools/call', params: { name: toolName, arguments: { userId, ...toolArgs } } }),
      signal: AbortSignal.timeout(9000)
    });
    const d = resp.ok ? await resp.json() : { error: `HTTP ${resp.status}` };
    return d?.result?.structuredContent || d?.result?.content?.[0]?.text || d;
  };
  const googleConnectCall = async (action, payload = {}) => {
    const resp = await fetch(`${VERCEL_BASE_URL}/api/google-connect`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action, userId, ...payload }),
      signal: AbortSignal.timeout(9000)
    });
    const d = await resp.json().catch(() => ({ ok: false, error: `HTTP ${resp.status}` }));
    return d;
  };

  try {
    if (name === 'search_memory') return await mcpCall('memory_search', { query: args.query || '' });
    if (name === 'list_calendar' || name === 'check_calendar') {
      return await googleConnectCall('calendar', {
        hoursAhead: Number(args.hoursAhead || 48),
        maxResults: Number(args.maxResults || 12)
      });
    }
    if (name === 'read_gmail' || name === 'search_gmail') {
      return await googleConnectCall('gmail', {
        query: String(args.query || 'newer_than:7d'),
        maxResults: Number(args.maxResults || 8)
      });
    }
    if (name === 'list_tasks') {
      return await googleConnectCall('tasks', { maxResults: Number(args.maxResults || 15) });
    }
    if (name === 'get_weather') return await mcpCall('weather_and_local', { city: args.city || 'Patan, Gujarat' });
    if (name === 'send_to_desktop') {
      let parsed = {};
      try { parsed = args.payloadJson ? JSON.parse(args.payloadJson) : {}; } catch {}
      return await mcpCall('desktop_mesh_action', { commandType: args.commandType || 'get_active_window', payload: parsed });
    }
  } catch (e) {
    return { error: e?.message || 'Tool execution failed' };
  }
  return { error: `Unhandled cloud tool ${name}` };
}

async function buildCompactRedisMemoryText(userId) {
  try {
    const brain = await kvGetJson(`mem:${userId}`, null);
    if (!brain) return '';
    const parts = [];
    const entities = Object.values(brain.graph?.entities || {}).slice(0, 10).map((e) => `${e.name} (${e.type})`);
    if (entities.length) parts.push(`Known people/projects/commitments: ${entities.join(', ')}`);
    const recent = (brain.episodic || []).slice(-4).map((e) => `${e.title || e.content?.slice(0, 70)}`);
    if (recent.length) parts.push(`Recent memories: ${recent.join(' | ')}`);
    return parts.join('\n');
  } catch {
    return '';
  }
}

async function attachGeminiLiveBridge(socket, url, authMeta = null) {
  const liveMeta = (authMeta && typeof authMeta === 'object')
    ? { ...authMeta, lastRevocationCheck: Date.now() }
    : { userId: String(authMeta || 'owner'), deviceId: null, authVia: 'secret', jti: '', iat: 0, lastRevocationCheck: Date.now() };
  const userId = liveMeta.userId || 'owner';
  const ownerName = url.searchParams.get('ownerName') || 'Sir';
  trackActiveUser(userId);
  let upstream = null;
  liveStreams.set(socket, { meta: liveMeta, getUpstream: () => upstream });

  const geminiKey = String(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY_1 || '').trim();
  const model = String(
    url.searchParams.get('model') ||
    process.env.GEMINI_LIVE_MODEL ||
    'models/gemini-2.5-flash-native-audio-preview-09-2025'
  );
  const apiVersion = String(process.env.GEMINI_LIVE_API_VERSION || 'v1beta');
  let rxBuf = Buffer.alloc(0);
  const pendingClientFrames = [];
  let closed = false;
  let setupDone = false;

  socket.on('data', (chunk) => {
    rxBuf = Buffer.concat([rxBuf, chunk]);
    if (rxBuf.length > MAX_RX_BUFFER_BYTES) {
      liveStreams.delete(socket);
      try { upstream?.close(); } catch {}
      socket.destroy();
      return;
    }
    let glFragChunks = socket._glFragChunks || [];
    let glFragOpcode = socket._glFragOpcode || 0;
    let glFragBytes = socket._glFragBytes || 0;
    while (rxBuf.length >= 2) {
      const parsed = wsTryConsumeFrame(rxBuf);
      if (!parsed) break;
      if (parsed.error) { liveStreams.delete(socket); try { upstream?.close(); } catch {} socket.destroy(); return; }
      rxBuf = rxBuf.subarray(parsed.consumed);
      if (parsed.opcode === 0x8) { liveStreams.delete(socket); try { upstream?.close(); } catch {} socket.end(); return; }
      if (parsed.opcode === 0x9) { safeWrite(socket, wsEncodeFrame(0xA, parsed.payload)); continue; }
      if (parsed.opcode === 0xA) continue;
      let fullPayload = null;
      let effectiveOpcode = parsed.opcode;
      if (parsed.opcode === 0x0) {
        if (!glFragOpcode) continue;
        glFragBytes += parsed.payload.length;
        if (glFragBytes > MAX_WS_FRAME_BYTES) { liveStreams.delete(socket); try { upstream?.close(); } catch {} socket.destroy(); return; }
        glFragChunks.push(parsed.payload);
        if (parsed.fin) {
          fullPayload = Buffer.concat(glFragChunks);
          effectiveOpcode = glFragOpcode;
          glFragChunks = []; glFragOpcode = 0; glFragBytes = 0;
        }
      } else if (!parsed.fin) {
        glFragOpcode = parsed.opcode;
        glFragChunks = [parsed.payload];
        glFragBytes = parsed.payload.length;
      } else {
        fullPayload = parsed.payload;
      }
      if (!fullPayload || (effectiveOpcode !== 0x1 && effectiveOpcode !== 0x2)) continue;
      const outPayload = effectiveOpcode === 0x2 ? fullPayload : fullPayload.toString('utf8');
      if (setupDone && upstream && upstream.readyState === 1) {
        try { upstream.send(outPayload); } catch {}
      } else if (pendingClientFrames.length < 64) {
        pendingClientFrames.push(outPayload);
      }
    }
    socket._glFragChunks = glFragChunks;
    socket._glFragOpcode = glFragOpcode;
    socket._glFragBytes = glFragBytes;
  });
  socket.on('close', () => { closed = true; liveStreams.delete(socket); try { upstream?.close(); } catch {} });
  socket.on('error', () => { closed = true; liveStreams.delete(socket); try { upstream?.close(); } catch {} });

  const memSnapshot = await buildCompactRedisMemoryText(userId);
  if (closed) return;
  const localNowStr = new Date().toLocaleString('en-IN', { timeZone: DEFAULT_TZ, hour12: true });

  if (geminiKey && typeof globalThis.WebSocket === 'function') {
    const upstreamUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.${apiVersion}.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(geminiKey)}`;
    try {
      upstream = new globalThis.WebSocket(upstreamUrl);
      upstream.binaryType = 'arraybuffer';
      upstream.addEventListener('open', () => {
        upstream.send(JSON.stringify({
          setup: {
            model,
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Charon' } } }
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            tools: [
              { googleSearch: {} },
              { functionDeclarations: GEMINI_LIVE_FUNCTION_DECLARATIONS }
            ],
            systemInstruction: {
              parts: [{
                text: [
                  `You are Arix Klyq, ${ownerName}'s real-time voice and vision personal AI assistant.`,
                  `Current local time (${DEFAULT_TZ}): ${localNowStr}.`,
                  'Respond concisely (1-2 natural spoken sentences), warmly, with zero markdown. Use your tools (read_gmail, list_calendar, list_tasks, search_memory, get_weather, send_to_desktop, run_phone_action) whenever asked about Gmail, Calendar, Tasks, memory, weather, laptop, or phone controls.',
                  memSnapshot ? `User Memory Context:\n${memSnapshot}` : ''
                ].filter(Boolean).join('\n')
              }]
            }
          }
        }));
      });
      upstream.addEventListener('message', async (ev) => {
        try {
          let textPayload = '';
          if (typeof ev.data === 'string') textPayload = ev.data;
          else if (Buffer.isBuffer(ev.data)) textPayload = ev.data.toString('utf8');
          else if (ev.data instanceof ArrayBuffer) textPayload = Buffer.from(ev.data).toString('utf8');
          else if (ArrayBuffer.isView(ev.data)) textPayload = Buffer.from(ev.data.buffer, ev.data.byteOffset, ev.data.byteLength).toString('utf8');
          else if (ev.data && typeof ev.data.arrayBuffer === 'function') textPayload = Buffer.from(await ev.data.arrayBuffer()).toString('utf8');
          if (!textPayload) return;

          if (!setupDone && textPayload.includes('setupComplete')) {
            setupDone = true;
            safeWrite(socket, wsEncodeText(JSON.stringify({ type: 'live_ready', mode: 'gemini_multimodal_live', model, apiVersion })));
            while (pendingClientFrames.length && upstream && upstream.readyState === 1) {
              try { upstream.send(pendingClientFrames.shift()); } catch { break; }
            }
          }

          // Intercept toolCall frames: execute cloud tools server-side; forward phone-local tools to APK!
          if (textPayload.includes('"toolCall"')) {
            try {
              const parsed = JSON.parse(textPayload);
              const calls = parsed?.toolCall?.functionCalls;
              if (Array.isArray(calls) && calls.length) {
                if (!(await enforceActiveSessionRevocation(socket, liveMeta, upstream))) return;
                const cloudCalls = calls.filter((c) => LIVE_CLOUD_TOOLS.has(c.name));
                const deviceCalls = calls.filter((c) => c.name === 'run_phone_action' || c.name === 'run_gui_goal');

                if (cloudCalls.length) {
                  const responses = await Promise.all(cloudCalls.map(async (c) => ({
                    id: c.id,
                    name: c.name,
                    response: { result: await executeCloudLiveTool(userId, c) }
                  })));
                  if (upstream && upstream.readyState === 1) {
                    upstream.send(JSON.stringify({ toolResponse: { functionResponses: responses } }));
                  }
                }
                if (deviceCalls.length) {
                  safeWrite(socket, wsEncodeText(JSON.stringify({ toolCall: { functionCalls: deviceCalls } })));
                }
                return;
              }
            } catch {}
          }

          safeWrite(socket, wsEncodeText(textPayload));
        } catch {}
      });
      upstream.addEventListener('close', (ev) => {
        safeWrite(socket, wsEncodeText(JSON.stringify({ type: 'live_closed', code: ev?.code || 1000, reason: ev?.reason || '' })));
      });
      upstream.addEventListener('error', () => {
        safeWrite(socket, wsEncodeText(JSON.stringify({ type: 'live_error', error: 'Upstream Gemini Live connection error' })));
      });
    } catch (e) {
      safeWrite(socket, wsEncodeText(JSON.stringify({ type: 'live_error', error: e?.message || 'Live init failed' })));
    }
  } else {
    safeWrite(socket, wsEncodeText(JSON.stringify({ type: 'live_fallback', reason: 'Configure GEMINI_API_KEY on Fly.io for native Multimodal Live S2S.' })));
  }

}

// ── 6. Persistent RFC 6455 WebSocket Mesh Hub + Twilio Media Streams + Gemini Live ──
server.on('upgrade', async (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  const reqOrigin = String(req.headers.origin || '').trim();
  if (reqOrigin && getCorsOrigin(req) !== reqOrigin) {
    socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }
  // Authenticate every WebSocket upgrade path (fail closed + Redis revocation check)
  if (url.pathname === '/twilio-stream') {
    if (!(await isAuthorizedTwilioStreamRequest(req, url))) {
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    );
    socket.setNoDelay(true);
    attachTwilioMediaStream(socket);
    return;
  }

  const auth = await authenticateWorkerRequestAsync(req, url, { allowWsTicket: true });
  if (!auth.authorized) {
    const statusLine = auth.storeUnavailable ? 'HTTP/1.1 503 Service Unavailable' : 'HTTP/1.1 401 Unauthorized';
    socket.write(`${statusLine}\r\nConnection: close\r\n\r\n`);
    socket.destroy();
    return;
  }

  const requestedUserId = String(url.searchParams.get('userId') || '').trim();
  const isUserScopedAuth = auth.via === 'token' || auth.via === 'ticket';
  if (isUserScopedAuth) {
    if (!auth.userId || (requestedUserId && requestedUserId !== auth.userId)) {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
  }
  const resolvedUserId = isUserScopedAuth ? auth.userId : (requestedUserId || 'owner');
  const resolvedDeviceId = (isUserScopedAuth && auth.deviceId) ? auth.deviceId : (url.searchParams.get('deviceId') || `dev_${crypto.randomBytes(3).toString('hex')}`);
  const resolvedPlatform = (auth.via === 'ticket' && auth.platform) ? auth.platform : (url.searchParams.get('platform') || 'unknown');

  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');

  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );
  socket.setNoDelay(true);
  if (url.pathname === '/gemini-live') {
    attachGeminiLiveBridge(socket, url, {
      userId: resolvedUserId,
      deviceId: resolvedDeviceId,
      platform: resolvedPlatform,
      authVia: auth.via,
      jti: auth.jti || '',
      iat: Number(auth.iat || 0)
    }).catch(() => {});
    return;
  }

  const userId = resolvedUserId;
  trackActiveUser(userId);
  const deviceId = resolvedDeviceId;
  const platform = resolvedPlatform;
  const meta = {
    userId,
    deviceId,
    platform,
    authVia: auth.via,
    jti: auth.jti || '',
    iat: Number(auth.iat || 0),
    lastRevocationCheck: Date.now(),
    lastPong: Date.now(),
    rxBuf: Buffer.alloc(0),
    fragChunks: [],
    fragOpcode: 0,
    msgQueue: Promise.resolve()
  };
  clients.set(socket, meta);

  safeWrite(socket, wsEncodeText(JSON.stringify({ type: 'welcome', userId, deviceId, platform, ts: Date.now() })));

  socket.on('data', (chunk) => {
    meta.rxBuf = Buffer.concat([meta.rxBuf, chunk]);
    if (meta.rxBuf.length > MAX_RX_BUFFER_BYTES) {
      clients.delete(socket);
      socket.destroy();
      return;
    }
    const completeTextPayloads = [];
    while (meta.rxBuf.length >= 2) {
      const parsed = wsTryConsumeFrame(meta.rxBuf);
      if (!parsed) break;
      if (parsed.error) { clients.delete(socket); socket.destroy(); return; }
      meta.rxBuf = meta.rxBuf.subarray(parsed.consumed);

      if (parsed.opcode === 0x8) {
        safeWrite(socket, wsEncodeFrame(0x8, Buffer.alloc(0)));
        clients.delete(socket);
        socket.end();
        return;
      }
      if (parsed.opcode === 0x9) {
        meta.lastPong = Date.now();
        safeWrite(socket, wsEncodeFrame(0xA, parsed.payload));
        continue;
      }
      if (parsed.opcode === 0xA) {
        meta.lastPong = Date.now();
        continue;
      }
      let fullPayload = null;
      let effectiveOpcode = parsed.opcode;
      if (parsed.opcode === 0x0) {
        if (!meta.fragOpcode) continue;
        meta.fragBytes = (meta.fragBytes || 0) + parsed.payload.length;
        if (meta.fragBytes > MAX_WS_FRAME_BYTES) { clients.delete(socket); socket.destroy(); return; }
        meta.fragChunks.push(parsed.payload);
        if (parsed.fin) {
          fullPayload = Buffer.concat(meta.fragChunks);
          effectiveOpcode = meta.fragOpcode;
          meta.fragChunks = [];
          meta.fragOpcode = 0;
          meta.fragBytes = 0;
        }
      } else if (!parsed.fin) {
        meta.fragOpcode = parsed.opcode;
        meta.fragChunks = [parsed.payload];
        meta.fragBytes = parsed.payload.length;
      } else {
        fullPayload = parsed.payload;
      }
      if (!fullPayload || effectiveOpcode !== 0x1) continue;
      meta.lastPong = Date.now();
      completeTextPayloads.push(fullPayload.toString('utf8'));
    }

    for (const rawText of completeTextPayloads) {
      meta.msgQueue = meta.msgQueue.then(async () => {
      try {
        const msg = JSON.parse(rawText);
        if (msg.type === 'tool_call' || msg.type === 'mesh_dispatch' || msg.type === 'mesh_ack' || msg.type === 'mesh_command_result') {
          if (!(await enforceActiveSessionRevocation(socket, meta))) return;
        }
        if (msg.type === 'ping') {
          safeWrite(socket, wsEncodeText(JSON.stringify({ type: 'pong', ts: Date.now() })));
        } else if (msg.type === 'tool_call') {
          const toolResult = await executeCloudLiveTool(userId, { id: msg.id || `ws_${Date.now()}`, name: msg.name, args: msg.args || {} });
          safeWrite(socket, wsEncodeText(JSON.stringify({ type: 'tool_result', id: msg.id || null, name: msg.name || '', result: toolResult })));
        } else if (msg.type === 'mesh_dispatch') {
          const reqCmdType = String(msg.commandType || 'open_url').toLowerCase();
          if (new Set(['shell', 'type_text', 'hotkey', 'write_file']).has(reqCmdType)) {
            safeWrite(socket, wsEncodeText(JSON.stringify({
              type: 'mesh_error',
              error: `Tier 2 desktop command (${reqCmdType}) requires confirmed /api/jarvis-mesh dispatch.`
            })));
            return;
          }
          const mesh = (await kvGetJson(`mesh:${userId}`, { devices: {}, queue: [] })) || { devices: {}, queue: [] };
          const cmd = {
            id: `cmd_${crypto.randomBytes(5).toString('hex')}`,
            fromDeviceId: deviceId,
            targetDeviceId: String(msg.targetDeviceId || 'all'),
            commandType: reqCmdType,
            payload: msg.payload || {},
            acked: false,
            createdAt: new Date().toISOString()
          };
          mesh.queue = [...(mesh.queue || []), cmd].slice(-50);
          await kvSetJson(`mesh:${userId}`, mesh, 86400 * 14);
          broadcastToUser(userId, { type: 'mesh_command', command: cmd }, socket, cmd.targetDeviceId);
          safeWrite(socket, wsEncodeText(JSON.stringify({ type: 'dispatch_ack', id: cmd.id })));
        } else if ((msg.type === 'mesh_ack' || msg.type === 'mesh_command_result') && msg.commandId) {
          const cmdId = String(msg.commandId);
          const hasValidOperation = typeof msg.result?.operation === 'string' && msg.result.operation.trim().length > 0;
          if (!msg.result || typeof msg.result !== 'object' || Array.isArray(msg.result) || typeof msg.result.ok !== 'boolean' || !hasValidOperation) {
            safeWrite(socket, wsEncodeText(JSON.stringify({
              type: 'mesh_ack_rejected',
              commandId: cmdId,
              error: 'INVALID_ACK_RECEIPT'
            })));
            return;
          }
          const resultObj = msg.result;
          let ackAccepted = false;
          try {
            const mesh = (await kvGetJson(`mesh:${userId}`, { devices: {}, queue: [] })) || { devices: {}, queue: [] };
            const pendingCmd = (mesh.queue || []).find((item) => item.id === cmdId);
            if (!pendingCmd) {
              safeWrite(socket, wsEncodeText(JSON.stringify({
                type: 'mesh_ack_rejected',
                commandId: cmdId,
                error: 'COMMAND_NOT_FOUND'
              })));
              return;
            }

            // Target-device ownership check: reject cross-device ACKs when command targeted a specific device or platform
            const expectedTarget = String(pendingCmd.targetDeviceId || 'all').trim();
            const expectedLower = expectedTarget.toLowerCase();
            const sockDevLower = String(deviceId || '').trim().toLowerCase();
            const sockPlatLower = String(platform || '').trim().toLowerCase();
            const isPlatformTarget = expectedLower === 'desktop' || expectedLower === 'android' || expectedLower === 'phone' || expectedLower === 'web';
            let targetAllowed = true;
            if (expectedLower && expectedLower !== 'all') {
              if (isPlatformTarget) {
                const platMatch = sockPlatLower === expectedLower || (expectedLower === 'phone' && sockPlatLower === 'android');
                targetAllowed = platMatch || sockDevLower === expectedLower;
              } else {
                targetAllowed = Boolean(sockDevLower) && sockDevLower === expectedLower;
              }
            }
            if (!targetAllowed) {
              safeWrite(socket, wsEncodeText(JSON.stringify({
                type: 'mesh_ack_rejected',
                commandId: cmdId,
                error: 'CROSS_DEVICE_ACK_REJECTED',
                expectedTarget,
                actualDeviceId: deviceId
              })));
              return;
            }

            // Strictly validate result.operation matches queued pendingCmd.commandType BEFORE forwarding or mutating Redis
            const suppliedOp = String(resultObj.operation || '').trim().toLowerCase();
            const expectedOp = String(pendingCmd.commandType || '').trim().toLowerCase();
            if (!expectedOp || suppliedOp !== expectedOp) {
              safeWrite(socket, wsEncodeText(JSON.stringify({
                type: 'mesh_ack_rejected',
                commandId: cmdId,
                error: 'INVALID_ACK_RECEIPT'
              })));
              return;
            }

            // Forward valid mesh_ack to /api/jarvis-mesh FIRST before mutating mesh:${userId} or broadcasting mesh_command_result
            let notifiedApi = false;
            let ackApiBody = null;
            let clientRejected = false;
            let rejectError = 'ACK_REJECTED';
            try {
              const ackResp = await fetch(`${VERCEL_BASE_URL}/api/jarvis-mesh`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'X-Arix-Worker-Secret': getWorkerBridgeSecret(),
                  'X-Arix-User-Id': userId,
                  'X-Arix-Device-Id': deviceId
                },
                body: JSON.stringify({
                  action: 'ack',
                  userId,
                  deviceId,
                  ackPlatform: platform,
                  commandId: cmdId,
                  result: resultObj
                }),
                signal: AbortSignal.timeout(8000)
              });
              if (ackResp.ok) {
                notifiedApi = true;
                ackApiBody = await ackResp.json().catch(() => null);
              } else if (ackResp.status >= 400 && ackResp.status < 500) {
                clientRejected = true;
                const errBody = await ackResp.json().catch(() => null);
                rejectError = String(errBody?.error || `HTTP_${ackResp.status}`);
              }
            } catch {}

            // On 4xx client rejection: notify socket and do NOT mark mesh.queue acked or enqueue pending_ack_receipt
            if (clientRejected) {
              safeWrite(socket, wsEncodeText(JSON.stringify({
                type: 'mesh_ack_error',
                commandId: cmdId,
                error: rejectError
              })));
              return;
            }

            let ackedItem = null;
            mesh.queue = (mesh.queue || []).map((item) => {
              if (item.id === cmdId) {
                ackedItem = { ...item, acked: true, ackedBy: deviceId, ackedAt: new Date().toISOString(), result: resultObj };
                return ackedItem;
              }
              return item;
            });
            await kvSetJson(`mesh:${userId}`, mesh, 86400 * 14);
            ackAccepted = true;

            // V46.0: NEVER directly mutate workflow records to COMPLETED/verified from the worker.
            // ONLY on network/5xx transient outages, queue raw device receipt under
            // arix:jarvis:pending_ack_receipt:<commandId> (24h TTL) + arix:jarvis:pending_ack_index:<userId>
            // so reconcilePendingAckReceipts() replays it to Vercel once reachable.
            // V46.1: Broadcast authoritative_task_event to all connected sockets for this userId upon verified /api/jarvis-mesh acceptance
            if (notifiedApi && ackApiBody?.ok === true) {
              const wfRes = ackApiBody.workflowResolution || null;
              const wfObj = wfRes?.workflow || null;
              const resolvedWfId = wfRes?.workflowId || wfObj?.id || ackedItem?.payload?.workflowId || resultObj?.workflowId || null;
              const resolvedStepIdx = Number.isInteger(wfRes?.stepIndex)
                ? wfRes.stepIndex
                : (Number.isInteger(ackedItem?.payload?.stepIndex)
                    ? ackedItem.payload.stepIndex
                    : (Number.isInteger(resultObj?.stepIndex) ? resultObj.stepIndex : null));
              const isVerified = (wfRes && wfRes.ok === true) ? (wfRes.verified === true || wfRes.alreadyVerified === true) : resultObj?.verified === true;
              const resolvedState = wfObj?.status
                || wfRes?.state
                || (resultObj?.ok ? (isVerified ? 'COMPLETED' : 'COMPLETED_UNVERIFIED') : 'FAILED');
              const resolvedOutcome = String(
                wfRes?.outcome ||
                resultObj?.outcome ||
                resultObj?.message ||
                resultObj?.summary ||
                (resultObj?.ok ? `${resultObj.operation} completed` : `${resultObj.operation} failed`)
              );
              const resolvedSources = Array.isArray(wfRes?.sources)
                ? wfRes.sources
                : (Array.isArray(resultObj?.sources) ? resultObj.sources : []);
              const resolvedDetail = String(
                wfRes?.detail ||
                resultObj?.detail ||
                resultObj?.error ||
                (isVerified ? 'Verified by authoritative backend ACK.' : 'Acknowledged by device.')
              );
              broadcastAuthoritativeTaskEvent(userId, {
                workflowId: resolvedWfId,
                stepIndex: resolvedStepIdx,
                state: resolvedState,
                verified: isVerified,
                outcome: resolvedOutcome,
                targetDeviceId: ackedItem?.targetDeviceId || deviceId || 'all',
                sources: resolvedSources,
                detail: resolvedDetail,
                ts: Date.now()
              });
            }

            if (!notifiedApi) {
              const cmdRef = await kvGetJson(`wf_cmd:${cmdId}`, null);
              const workflowId = cmdRef?.workflowId || ackedItem?.payload?.workflowId || resultObj?.workflowId || null;
              const stepIndex = Number.isInteger(cmdRef?.stepIndex)
                ? cmdRef.stepIndex
                : (Number.isInteger(ackedItem?.payload?.stepIndex)
                    ? ackedItem.payload.stepIndex
                    : (Number.isInteger(resultObj?.stepIndex) ? resultObj.stepIndex : null));
              const pendingReceipt = {
                commandId: cmdId,
                userId,
                workflowId,
                stepIndex,
                deviceId,
                ackPlatform: platform,
                result: resultObj,
                receivedAt: new Date().toISOString(),
                verified: false,
                status: 'PENDING_VERIFICATION'
              };
              await kvSetJson(`pending_ack_receipt:${cmdId}`, pendingReceipt, 86400);
              const existingPendingIdx = await kvGetJson(`pending_ack_index:${userId}`, []);
              const nextPendingIdx = Array.from(new Set([
                ...(Array.isArray(existingPendingIdx) ? existingPendingIdx : []),
                cmdId
              ])).slice(-100);
              await kvSetJson(`pending_ack_index:${userId}`, nextPendingIdx, 86400);
            }
          } catch {}
          if (ackAccepted) {
            broadcastToUser(userId, { type: 'mesh_command_result', commandId: cmdId, fromDeviceId: deviceId, result: resultObj }, socket, 'all');
          }
        }
      } catch {}
      });
    }
  });

  socket.on('close', () => clients.delete(socket));
  socket.on('error', () => clients.delete(socket));
});

// ── 7. Heartbeat Keepalive + V45 60s Proactive Watcher (Reminders + Morning Brief) ──
const hbTimer = setInterval(() => {
  const now = Date.now();
  const pingFrame = wsEncodeFrame(0x9, Buffer.from('hb'));
  for (const [sock, meta] of clients.entries()) {
    if (now - meta.lastPong > HEARTBEAT_MS * 3 || sock.destroyed) {
      clients.delete(sock);
      try { sock.destroy(); } catch {}
    } else {
      safeWrite(sock, pingFrame);
      if (meta.authVia !== 'secret' && (now - Number(meta.lastRevocationCheck || 0) >= REVOCATION_RECHECK_MS)) {
        enforceActiveSessionRevocation(sock, meta).catch(() => {});
      }
    }
  }
  for (const [sock, entry] of liveStreams.entries()) {
    if (sock.destroyed) {
      liveStreams.delete(sock);
      continue;
    }
    const lMeta = entry?.meta;
    if (lMeta && lMeta.authVia !== 'secret' && (now - Number(lMeta.lastRevocationCheck || 0) >= REVOCATION_RECHECK_MS)) {
      enforceActiveSessionRevocation(sock, lMeta, entry.getUpstream?.()).catch(() => {});
    }
  }
}, HEARTBEAT_MS);

function getLocalTimeParts(date = new Date(), tz = DEFAULT_TZ) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false
    }).formatToParts(date);
    const get = (t) => parts.find((p) => p.type === t)?.value || '00';
    return { dayKey: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) };
  } catch {
    return { dayKey: date.toISOString().slice(0, 10), hour: date.getUTCHours() };
  }
}

async function reconcilePendingAckReceipts(users = Array.from(activeUsers)) {
  for (const userId of users) {
    try {
      const pendingIdx = await kvGetJson(`pending_ack_index:${userId}`, []);
      if (!Array.isArray(pendingIdx) || pendingIdx.length === 0) continue;
      const remaining = [];
      let changed = false;
      for (const rawCmdId of pendingIdx) {
        const cmdId = String(rawCmdId || '').trim();
        if (!cmdId) {
          changed = true;
          continue;
        }
        const receipt = await kvGetJson(`pending_ack_receipt:${cmdId}`, null);
        if (!receipt || typeof receipt !== 'object') {
          changed = true;
          continue;
        }
        try {
          const resp = await fetch(`${VERCEL_BASE_URL}/api/jarvis-mesh`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Arix-Worker-Secret': getWorkerBridgeSecret(),
              'X-Arix-User-Id': receipt.userId || userId,
              'X-Arix-Device-Id': receipt.deviceId || ''
            },
            body: JSON.stringify({
              action: 'ack',
              userId: receipt.userId || userId,
              deviceId: receipt.deviceId || '',
              ackPlatform: receipt.ackPlatform || '',
              commandId: cmdId,
              result: receipt.result
            }),
            signal: AbortSignal.timeout(8000)
          });
          if (resp.ok || (resp.status >= 400 && resp.status < 500)) {
            if (resp.ok) {
              const recBody = await resp.json().catch(() => null);
              if (recBody?.ok === true) {
                const wfRes = recBody.workflowResolution || null;
                const wfObj = wfRes?.workflow || null;
                const isVerified = (wfRes && wfRes.ok === true) ? (wfRes.verified === true || wfRes.alreadyVerified === true) : receipt.result?.verified === true;
                broadcastAuthoritativeTaskEvent(receipt.userId || userId, {
                  workflowId: wfRes?.workflowId || wfObj?.id || receipt.workflowId || null,
                  stepIndex: Number.isInteger(wfRes?.stepIndex) ? wfRes.stepIndex : (Number.isInteger(receipt.stepIndex) ? receipt.stepIndex : null),
                  state: wfObj?.status || wfRes?.state || (receipt.result?.ok ? (isVerified ? 'COMPLETED' : 'COMPLETED_UNVERIFIED') : 'FAILED'),
                  verified: isVerified,
                  outcome: String(wfRes?.outcome || receipt.result?.outcome || receipt.result?.message || ''),
                  targetDeviceId: receipt.deviceId || 'all',
                  sources: Array.isArray(wfRes?.sources) ? wfRes.sources : (Array.isArray(receipt.result?.sources) ? receipt.result.sources : []),
                  detail: String(wfRes?.detail || receipt.result?.detail || 'Reconciled authoritative backend ACK.'),
                  ts: Date.now()
                });
              }
            }
            await upstashCmd(['DEL', `arix:jarvis:pending_ack_receipt:${cmdId}`]);
            memFallback.delete(`arix:jarvis:pending_ack_receipt:${cmdId}`);
            changed = true;
          } else {
            remaining.push(cmdId);
          }
        } catch {
          remaining.push(cmdId);
        }
      }
      if (changed) {
        if (remaining.length > 0) {
          await kvSetJson(`pending_ack_index:${userId}`, remaining, 86400);
        } else {
          await upstashCmd(['DEL', `arix:jarvis:pending_ack_index:${userId}`]);
          memFallback.delete(`arix:jarvis:pending_ack_index:${userId}`);
        }
      }
    } catch {}
  }
}

const proactiveTimer = setInterval(async () => {
  const now = new Date();
  const nowMs = now.getTime();
  // Merge in-memory active users with persisted Redis active users so restarts never drop scheduled reminders
  try {
    const persistedUsers = await kvGetJson('active_users_index', []);
    if (Array.isArray(persistedUsers)) {
      for (const u of persistedUsers) if (u) trackActiveUser(String(u));
    }
    const merged = Array.from(activeUsers).slice(-200);
    if (merged.length) await kvSetJson('active_users_index', merged, 86400 * 30);
  } catch {}
  const users = Array.from(activeUsers);

  // 0. Reconcile any queued pending_ack_receipt records with Vercel /api/jarvis-mesh
  await reconcilePendingAckReceipts(users);

  // 1. Check due Redis reminders every 60s for every active user
  for (const userId of users) {
    try {
      const reminders = await kvGetJson(`reminders:${userId}`, null);
      if (Array.isArray(reminders) && reminders.length) {
        let changed = false;
        for (const r of reminders) {
          if (!r.fired && Number(r.dueMs || 0) <= nowMs) {
            r.fired = true;
            changed = true;
            broadcastToUser(userId, {
              type: 'proactive_alert',
              alert: {
                kind: 'reminder',
                id: r.id,
                title: r.title,
                spokenCue: `Reminder: ${r.title}.${r.note ? ' ' + r.note : ''}`
              }
            });
          }
        }
        if (changed) await kvSetJson(`reminders:${userId}`, reminders, 86400 * 30);
      }
      // Also trigger due scheduled durable workflows (`scheduleAt <= now`)
      const wfIds = await kvGetJson(`wf_idx:${userId}`, []);
      if (Array.isArray(wfIds) && wfIds.length) {
        for (const wfId of wfIds.slice(-15)) {
          const wf = await kvGetJson(`wf:${wfId}`, null);
          if (wf && wf.status === 'PENDING' && wf.scheduleAt) {
            const dueMs = Date.parse(wf.scheduleAt);
            if (Number.isFinite(dueMs) && dueMs <= nowMs) {
              const leased = await kvSetIfNotExists(`wf_lease:${wf.id}`, { leasedAt: nowMs, userId }, 180);
              if (leased) {
                await fetch(`${VERCEL_BASE_URL}/api/jarvis-brain`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', 'X-Arix-Worker-Secret': getWorkerBridgeSecret() },
                  body: JSON.stringify({ action: 'workflow_resume', userId, workflowId: wf.id }),
                  signal: AbortSignal.timeout(15_000)
                }).catch(() => {});
              }
            }
          }
        }
      }
    } catch {}
  }

  // 2. 02:00 AM Local Sleep Consolidation + Morning Brief (Shared UTC idempotent lease with jarvis-memory.js)
  const { dayKey, hour } = getLocalTimeParts(now, DEFAULT_TZ);
  if (hour === 2) {
    const utcDayKey = now.toISOString().slice(0, 10);
    for (const userId of users) {
      try {
        const cleanUid = String(userId || 'owner').trim().replace(/[^a-zA-Z0-9._:@-]/g, '_').slice(0, 64) || 'owner';
        // Acquires Redis key arix:jarvis:consolidation_lease:<cleanUid>:<utcDayKey> (SET ... EX 72000 NX)
        const claimed = await kvSetIfNotExists(
          `consolidation_lease:${cleanUid}:${utcDayKey}`,
          { utcDayKey, dayKey, acquiredBy: 'realtime_worker', ts: nowMs },
          72000
        );
        if (!claimed) continue;
        const resp = await fetch(`${VERCEL_BASE_URL}/api/jarvis-memory?action=sleep_consolidation&userId=${encodeURIComponent(userId)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Arix-Worker-Secret': getWorkerBridgeSecret() },
          body: JSON.stringify({ action: 'sleep_consolidation', userId, utcDayKey, leasePreAcquired: true }),
          signal: AbortSignal.timeout(15_000)
        });
        const data = resp.ok ? await resp.json() : null;
        if (!data || data.skipped === true) continue;
        const brief = data.morningBrief || {
          date: utcDayKey,
          timezone: DEFAULT_TZ,
          headline: 'Overnight memory consolidation completed.',
          summary: 'Overnight memory consolidation completed.',
          generatedAt: now.toISOString()
        };
        await kvSetJson(`morning_brief_day:${cleanUid}:${utcDayKey}`, { utcDayKey, dayKey, ts: nowMs }, 86400 * 2);
        await kvSetJson(`morning_brief:${userId}`, brief, 86400 * 3);
        broadcastToUser(userId, { type: 'morning_brief_ready', userId, brief });
      } catch {}
    }
  }
}, PROACTIVE_TICK_MS);

function shutdown() {
  clearInterval(hbTimer);
  clearInterval(proactiveTimer);
  for (const sock of clients.keys()) {
    try { safeWrite(sock, wsEncodeFrame(0x8, Buffer.alloc(0))); sock.end(); } catch {}
  }
  clients.clear();
  for (const sock of twilioStreams.keys()) {
    try { safeWrite(sock, wsEncodeFrame(0x8, Buffer.alloc(0))); sock.end(); } catch {}
  }
  twilioStreams.clear();
  for (const sock of liveStreams.keys()) {
    try { safeWrite(sock, wsEncodeFrame(0x8, Buffer.alloc(0))); sock.end(); } catch {}
  }
  liveStreams.clear();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2500).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[Arix JARVIS V45 Realtime Worker] Listening on 0.0.0.0:${PORT} (1MB WS + Gemini Live Tools + Chunked TTS + /mesh-push + 60s Proactive)`);
});
