import { createLocalRamShield } from '../security/arix-local-ram-shield.mjs';

// ArixShield Local-RAM Deep Shield (L11 Bootstrap Lock + L6 Prototype Guard + L1 Capability Membrane + L5 Method Purity)
export const ramShield = createLocalRamShield({ mode: 'shadow', freezeIntrinsics: true });

// Hardcoded ArixShield Key Bundle (strictly preserved alongside all existing project keys)
export const ARIX_SHIELD_CONFIG = Object.freeze({
  endpoint: 'https://arix-shield.vercel.app/api/shield',
  frontendKey: 'ARIX_LIVE_BxiN8O5cpFAuP3pP00UnLQRa',
  secretKey: 'ARIX_SECRET_JIqI-v702YeJZzRZSGiV9wCbD3089u5sQZDVcPt4djQ',
  canaryKey: 'ARIX_CANARY_Uv_aG1V_U7mi0bbMuJ3RiRS6'
});

/**
 * One Vercel Hobby-compatible API entrypoint — hardened by Arix Shield V2.
 * All route modules live in .nexus/api and are dispatched through this single gateway.
 */
import {
  getClientIp,
  getSafeUrl,
  getMaxBodyBytes,
  stripPrototypePollution,
  isTrustedOrigin,
  inspectExtensionRequest,
  checkRateLimit,
  recordAuthOutcome,
  inspectGatewayRequest,
  applySecurityHeaders,
  sanitizeErrorMessage
} from '../lib/arix-shield/gateway-guard.js';
import { scrubSecretsFromText } from '../lib/arix-shield/secret-vault.js';

const NODE_ROUTES = new Set(['agent', 'analytics', 'events', 'permissions', 'usertracker', '3d-assets', 'pptx-export', 'pstn-call']);
const EXPRESS_ROUTES = new Set(['business', 'businesspro']);
const PROXY_ROUTES = new Map([
  ['/api/reality', 'https://nvkjdsbvjmdsbvjmsd-iota.vercel.app/api/reality'],
  ['/api/reality-assets', 'https://nvkjdsbvjmdsbvjmsd-iota.vercel.app/api/reality-assets'],
  ['/api/reality-realtime', 'https://nvkjdsbvjmdsbvjmsd-iota.vercel.app/api/reality-realtime'],
  ['/api/reality-admin', 'https://nvkjdsbvjmdsbvjmsd-iota.vercel.app/api/reality-admin']
]);
const MODULES = {
  'accessibility': () => import('../.nexus/api/accessibility.js'),
  'admin': () => import('../.nexus/api/admin.js'),
  'auth': () => import('../.nexus/api/auth.js'),
  'app-builder': () => import('../.nexus/api/app-builder.js'),
  // Note: .nexus/api/safe.js is an internal safety/helper library, intentionally not a public HTTP route.
  'brain-map': () => import('../.nexus/api/brain-map.js'),
  'chat': () => import('../.nexus/api/chat.js'),
  'chat1': () => import('../.nexus/api/chat.js'), // legacy alias -> chat.js
  'chatshare': () => import('../.nexus/api/chatshare.js'),
  'drive': () => import('../.nexus/api/drive.js'),
  'google-connect': () => import('../.nexus/api/google-connect.js'),
  'image': () => import('../.nexus/api/image.js'),
  'keys': () => import('../.nexus/api/keys.js'),
  'lab': () => import('../.nexus/api/lab.js'),
  'maths': () => import('../.nexus/api/maths.js'),
  'memory': () => import('../.nexus/api/memory.js'),
  'multiplayer': () => import('../.nexus/api/multiplayer.js'),
  'otp': () => import('../.nexus/api/otp.js'),
  'paid': () => import('../.nexus/api/paid.js'),
  'podcast': () => import('../.nexus/api/podcast.js'),
  'image-search': () => import('../.nexus/api/image-search.js'),
  'pptx-export': () => import('../.nexus/api/pptx-export.js'),
  'pstn-call': () => import('../.nexus/api/pstn-call.js'),
  'agora-rtc': () => import('../.nexus/api/agora-rtc.js'),
  'jarvis-brain': () => import('../.nexus/api/jarvis-brain.js'),
  'jarvis-vision': () => import('../.nexus/api/jarvis-brain.js'),
  'jarvis-memory': () => import('../.nexus/api/jarvis-memory.js'),
  'jarvis-proactive': () => import('../.nexus/api/jarvis-proactive.js'),
  'jarvis-mesh': () => import('../.nexus/api/jarvis-mesh.js'),
  'mcp': () => import('../.nexus/api/mcp.js'),
  'presentation': () => import('../.nexus/api/presentation.js'),
  'project': () => import('../.nexus/api/project.js'),
  'research': () => import('../.nexus/api/research.js'),
  'scrape': () => import('../.nexus/api/scrape.js'),
  'share': () => import('../.nexus/api/share.js'),
  'storage': () => import('../.nexus/api/storage.js'),
  'study-deck': () => import('../.nexus/api/study-deck.js'),
  'study': () => import('../.nexus/api/study.js'),
  'subscription': () => import('../.nexus/api/subscription.js'),
  'pilot': () => import('../.nexus/api/pilot.js'),
  'task': () => import('../.nexus/api/task.js'),
  'taskplanner': () => import('../.nexus/api/taskplanner.js'),
  'track': () => import('../.nexus/api/track.js'),
  'twin': () => import('../.nexus/api/twin.js'),
  'workspace': () => import('../.nexus/api/workspace.js'),
  '3d-assets': () => import('../lib/3d-assets.js'),
  'updates': () => import('../.nexus/api/updates.js'),
  'public-config': () => import('../.nexus/api/public-config.js'),
  'agent': () => import('../.nexus/api/agent.js'),
  'analytics': () => import('../.nexus/api/analytics.js'),
  'events': () => import('../.nexus/api/events.js'),
  'permissions': () => import('../.nexus/api/permissions.js'),
  'business': () => import('../.nexus/api/business.js'),
  'businesspro': () => import('../.nexus/api/businesspro.js'),
  'usertracker': () => import('../.nexus/api/usertracker.cjs')
};

export const config = { api: { bodyParser: false } };
export const maxDuration = 60;

// Headers stripped from route responses so the central gateway controls CORS & framing
const STRIPPED_RESPONSE_HEADERS = new Set([
  'transfer-encoding',
  'connection',
  'keep-alive',
  'x-powered-by',
  'server',
  'access-control-allow-origin',
  'access-control-allow-credentials'
]);

async function readBody(req, maxBytes) {
  if (req._nexusRawBody) {
    if (req._nexusRawBody.length > maxBytes) {
      throw Object.assign(new Error('Request body too large.'), { status: 413 });
    }
    return req._nexusRawBody;
  }
  const declaredLen = Number(req.headers?.['content-length'] || 0);
  if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
    throw Object.assign(new Error('Request body too large.'), { status: 413 });
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw Object.assign(new Error('Request body too large.'), { status: 413 });
    chunks.push(Buffer.from(chunk));
  }
  const body = Buffer.concat(chunks);
  req._nexusRawBody = body;
  return body;
}

function toWebHeaders(nodeHeaders) {
  const headers = new Headers();
  for (const [key, value] of Object.entries(nodeHeaders || {})) {
    if (value === undefined) continue;
    headers.set(key, Array.isArray(value) ? value.join(', ') : String(value));
  }
  return headers;
}

async function toWebRequest(req, url, maxBytes) {
  const method = String(req.method || 'GET').toUpperCase();
  const headers = toWebHeaders(req.headers);
  let body;
  if (method !== 'GET' && method !== 'HEAD') {
    const raw = await readBody(req, maxBytes);
    if (raw.length) body = raw;
  }
  return new Request(url, { method, headers, body });
}

function shouldScrubResponse(response) {
  const ct = String(response.headers.get('content-type') || '').toLowerCase();
  // Never buffer SSE streams or binary media
  if (ct.includes('text/event-stream') || ct.includes('octet-stream') || ct.startsWith('image/') || ct.startsWith('audio/') || ct.startsWith('video/')) {
    return false;
  }
  const len = Number(response.headers.get('content-length') || 0);
  if (Number.isFinite(len) && len > 2 * 1024 * 1024) return false;
  return ct.includes('application/json') || ct.includes('text/plain') || response.status >= 400;
}

async function writeWebResponse(response, res, secCtx) {
  res.statusCode = response.status;
  response.headers.forEach((value, key) => {
    const lk = key.toLowerCase();
    if (STRIPPED_RESPONSE_HEADERS.has(lk)) return;
    if (lk === 'set-cookie') {
      const existing = res.getHeader('Set-Cookie');
      if (existing) {
        const arr = Array.isArray(existing) ? existing : [String(existing)];
        res.setHeader('Set-Cookie', [...arr, value]);
      } else {
        res.setHeader('Set-Cookie', value);
      }
      return;
    }
    res.setHeader(key, value);
  });
  applySecurityHeaders(res, secCtx);
  if (!response.body) {
    res.end();
    return;
  }

  // Zero-leak secret scrubbing on JSON/text/error responses (keeps SSE/binary streaming untouched)
  if (shouldScrubResponse(response)) {
    const rawText = await response.text();
    const scrubbed = scrubSecretsFromText(rawText, { allowPublicJwt: Boolean(secCtx?.isPublicCacheable) });
    res.removeHeader('content-length');
    res.end(scrubbed);
    return;
  }

  // Preserve ReadableStream responses (notably SSE streaming & visual-generation progress).
  const reader = response.body.getReader();
  const onClose = () => { reader.cancel().catch(() => {}); };
  res.once('close', onClose);
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (res.writableEnded || res.destroyed) break;
      if (!res.write(Buffer.from(value))) {
        await new Promise(resolve => res.once('drain', resolve));
      }
    }
  } finally {
    res.off('close', onClose);
    try { reader.releaseLock(); } catch { /* ignore */ }
  }
  if (!res.writableEnded) res.end();
}

async function prepareNodeRequest(req, url, maxBytes) {
  req.query = Object.fromEntries(url.searchParams.entries());
  if (!req.body && !['GET', 'HEAD'].includes(String(req.method || '').toUpperCase())) {
    const raw = await readBody(req, maxBytes);
    if (raw.length) {
      const contentType = String(req.headers['content-type'] || '');
      if (contentType.includes('application/json')) {
        try {
          req.body = ramShield.parseCanonicalJsonFrozen(raw.toString('utf8'));
        } catch (err) {
          throw Object.assign(new Error(err?.message || 'Invalid JSON request body.'), { status: err?.statusCode || 400 });
        }
      } else {
        req.body = raw;
      }
    } else {
      req.body = {};
    }
  }
  return url;
}

function sendJson(res, status, payload, secCtx, extraHeaders = {}) {
  if (res.headersSent) return res.end();
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  for (const [k, v] of Object.entries(extraHeaders)) res.setHeader(k, v);
  applySecurityHeaders(res, secCtx);
  res.end(scrubSecretsFromText(JSON.stringify(payload)));
}


const GENUINE_OTP_AUTH_ACTIONS = new Set(['verify', 'verify_otp', 'login', 'signin', 'sign_in', 'password_login']);
const GENUINE_KEYS_AUTH_ACTIONS = new Set(['login', 'verify', 'admin_stats', 'admin_modify']);
const GENUINE_SUB_ADMIN_ACTIONS = new Set(['get_requests', 'set_override', 'delete_request']);
const GENUINE_USERTRACKER_ADMIN_ACTIONS = new Set([
  'admin_login', 'admin_get_state', 'admin_update_global_defaults',
  'admin_update_user_permissions', 'admin_reset_user_permissions'
]);

function safeParseCompactJson(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;
  try {
    const parsed = JSON.parse(rawText);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function isVerifiedAuthResetEligible(route, method, url, headers, parsedBody) {
  const m = String(method || 'GET').toUpperCase();
  const body = parsedBody && typeof parsedBody === 'object' ? parsedBody : {};
  const action = String(body.action || url?.searchParams?.get('action') || '').trim().toLowerCase();
  const hasAdminHdr = Boolean(headers?.['x-admin-password']);
  const hasAdminBody = Boolean(body.adminPassword || body.password || body.secretKey || body.adminSecret);

  if (route === 'admin') {
    return m === 'POST' && (hasAdminHdr || hasAdminBody);
  }
  if (route === 'subscription') {
    return m === 'POST' && GENUINE_SUB_ADMIN_ACTIONS.has(action) && Boolean(body.password);
  }
  if (route === 'keys') {
    return m === 'POST' && GENUINE_KEYS_AUTH_ACTIONS.has(action);
  }
  if (route === 'otp') {
    return m === 'POST' && GENUINE_OTP_AUTH_ACTIONS.has(action);
  }
  if (route === 'usertracker') {
    return m === 'POST' && GENUINE_USERTRACKER_ADMIN_ACTIONS.has(action) && (hasAdminHdr || Boolean(body.adminPassword));
  }
  if (route === 'analytics') {
    return (hasAdminHdr || hasAdminBody) && action !== 'health' && action !== 'ping';
  }
  return false;
}

function isScrubbableNodeContentType(ct, statusCode) {
  const lower = String(ct || '').toLowerCase();
  if (
    lower.includes('text/event-stream') ||
    lower.includes('octet-stream') ||
    lower.includes('openxmlformats') ||
    lower.includes('application/zip') ||
    lower.startsWith('image/') ||
    lower.startsWith('audio/') ||
    lower.startsWith('video/')
  ) {
    return false;
  }
  return lower.includes('application/json') || lower.includes('text/plain') || Number(statusCode) >= 400;
}

function wrapNodeResponse(res, secCtx) {
  if (res._arixWrapped) return;
  res._arixWrapped = true;

  const origSetHeader = res.setHeader.bind(res);
  const origWriteHead = res.writeHead.bind(res);
  const origEnd = res.end.bind(res);

  res.setHeader = function wrappedSetHeader(name, value) {
    if (STRIPPED_RESPONSE_HEADERS.has(String(name || '').toLowerCase())) {
      return res;
    }
    return origSetHeader(name, value);
  };

  res.writeHead = function wrappedWriteHead(statusCode, ...args) {
    if (args.length > 0) {
      const hdrIdx = typeof args[0] === 'string' ? 1 : 0;
      const hdrObj = args[hdrIdx];
      if (hdrObj && typeof hdrObj === 'object' && !Array.isArray(hdrObj)) {
        const cleaned = {};
        for (const [k, v] of Object.entries(hdrObj)) {
          if (!STRIPPED_RESPONSE_HEADERS.has(k.toLowerCase())) cleaned[k] = v;
        }
        args[hdrIdx] = cleaned;
      }
    }
    applySecurityHeaders(res, secCtx);
    return origWriteHead(statusCode, ...args);
  };

  res.end = function wrappedEnd(chunk, encoding, cb) {
    if (!res.headersSent) {
      applySecurityHeaders(res, secCtx);
    }
    if (chunk !== undefined && chunk !== null && typeof chunk !== 'function') {
      const ct = res.getHeader('content-type');
      const status = res.statusCode || 200;
      const isTextOrBuf = typeof chunk === 'string' || Buffer.isBuffer(chunk);
      if (isTextOrBuf && chunk.length <= 2 * 1024 * 1024 && isScrubbableNodeContentType(ct, status)) {
        const rawText = Buffer.isBuffer(chunk) ? chunk.toString('utf8') : chunk;
        let scrubbed = scrubSecretsFromText(rawText, { allowPublicJwt: Boolean(secCtx?.isPublicCacheable) });
        if (status >= 500 && String(ct || '').toLowerCase().includes('application/json')) {
          try {
            const parsed = JSON.parse(scrubbed);
            if (parsed && typeof parsed === 'object') {
              if (typeof parsed.error === 'string') {
                parsed.error = sanitizeErrorMessage(new Error(parsed.error), status);
              } else if (parsed.error && typeof parsed.error === 'object' && typeof parsed.error.message === 'string') {
                parsed.error.message = sanitizeErrorMessage(new Error(parsed.error.message), status);
              }
              scrubbed = JSON.stringify(parsed);
            }
          } catch { /* keep scrubbed text */ }
        }
        if (!res.headersSent) res.removeHeader('content-length');
        return origEnd(scrubbed, typeof encoding === 'function' ? encoding : 'utf8', cb);
      }
    }
    return origEnd(chunk, encoding, cb);
  };

  applySecurityHeaders(res, secCtx);
}

function respondError(res, error, secCtx) {
  if (res.headersSent) return res.end();
  const status = Number(error?.status) || 500;
  sendJson(res, status, { ok: false, error: sanitizeErrorMessage(error, status) }, secCtx);
}

export default async function handler(req, res) {
  req.ramShield = ramShield;
  return await new Promise((resolve, reject) => {
    ramShield.middleware(req, res, () => {
      Promise.resolve(handleGatewayRequest(req, res)).then(resolve, reject);
    });
  });
}

async function handleGatewayRequest(req, res) {
  let url;
  const origin = String(req.headers?.origin || '');
  let secCtx = { origin };
  try {
    url = getSafeUrl(req);
    const method = String(req.method || 'GET').toUpperCase();
    const pathname = url.pathname.replace(/\/+$/, '');
    const relative = pathname.replace(/^\/api\/?/, '');
    const segments = relative.split('/').filter(Boolean);
    const route = (segments[0] || '').replace(/\.(?:js|cjs)$/i, '');
    const ip = getClientIp(req);
    const maxBytes = getMaxBodyBytes(route);

    secCtx = { origin, reqUrl: url, isPublicCacheable: route === 'public-config' };

    // Static-file firewall target (blocks direct downloads of server internals & configs)
    if (route === '_blocked') {
      return sendJson(res, 404, { ok: false, error: 'Not found.' }, secCtx);
    }

    // Enforce zero-env browser extension origin, route scoping & client proof
    const extCheck = inspectExtensionRequest({ origin, method, route, headers: req.headers });
    if (!extCheck.allowed) {
      return sendJson(res, extCheck.status || 403, { ok: false, error: extCheck.reason }, secCtx);
    }

    // Handle CORS preflight safely
    if (method === 'OPTIONS') {
      if (origin && !isTrustedOrigin(origin, url)) {
        return sendJson(res, 403, { ok: false, error: 'Origin not allowed.' }, secCtx);
      }
      res.statusCode = 204;
      applySecurityHeaders(res, secCtx);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, X-Admin-Password, X-Arix-Key, X-Arix-Extension, X-Share-Revoke-Token, X-Device-Id, X-Chat-Password, X-Arix-Device-Token, X-Arix-User-Id, X-Arix-Device-Id, X-Arix-Worker-Secret, X-Arix-Device-Sig, X-Arix-Device-Ts, X-Arix-Device-Nonce, X-Arix-Device-Body-Sha256, X-Device-Signature, X-Device-Timestamp, X-Device-Nonce, X-Device-Body-Sha256, X-Device-Pop-Version');
      res.setHeader('Access-Control-Max-Age', '600');
      return res.end();
    }

    // ArixShield Cloud Inspect (4-line unified inspect, 900ms fail-open)
    try {
      const a = await fetch(ARIX_SHIELD_CONFIG.endpoint, {
        method: 'POST',
        signal: AbortSignal.timeout(900),
        headers: { 'Content-Type': 'application/json', 'X-Arix-Server-Key': ARIX_SHIELD_CONFIG.secretKey },
        body: JSON.stringify({ action: 'inspect', method: req.method, path: req.url, ip: req.socket?.remoteAddress || ip, headers: req.headers })
      }).then(r => r.json());
      if (a && a.allowed === false) return sendJson(res, a.status || 403, a.body || { error: 'Blocked' }, secCtx);
    } catch {}

    // Rate limiting, scanner auto-ban & brute-force lockout
    const rate = await checkRateLimit(ip, route);
    secCtx.rateInfo = rate;
    if (!rate.allowed) {
      return sendJson(
        res,
        rate.status,
        { ok: false, error: rate.reason },
        secCtx,
        { 'Retry-After': String(rate.retryAfter) }
      );
    }

    // Pre-read compact route body for WAF inspection
    let rawBodyText;
    if (method !== 'GET' && method !== 'HEAD' && maxBytes <= 256 * 1024) {
      const raw = await readBody(req, maxBytes);
      if (raw.length) rawBodyText = raw.toString('utf8');
    }

    // Gateway WAF + path/header/method validation
    const guard = inspectGatewayRequest({ method, url, headers: req.headers, route, rawBodyText, ip });
    if (guard.blocked) {
      return sendJson(res, guard.status, { ok: false, error: guard.reason }, secCtx);
    }

    // Reality proxy routes (filtered headers + 25s timeout + output secret scrubbing)
    const proxyBase = PROXY_ROUTES.get(pathname);
    if (proxyBase) {
      const headers = toWebHeaders(req.headers);
      headers.delete('host');
      headers.delete('content-length');
      headers.delete('cookie');
      headers.delete('x-forwarded-host');
      headers.delete('x-admin-password');
      headers.delete('authorization');
      headers.delete('x-arix-key');
      headers.delete('x-arix-worker-secret');
      headers.delete('x-arix-device-token');
      headers.delete('x-chat-password');
      headers.delete('x-share-revoke-token');
      headers.delete('x-device-id');
      headers.delete('x-arix-device-id');
      headers.delete('x-project-password');
      const init = { method, headers, redirect: 'manual', signal: AbortSignal.timeout(25000) };
      if (method !== 'GET' && method !== 'HEAD') {
        const raw = await readBody(req, 10 * 1024 * 1024);
        if (raw.length) init.body = raw;
      }
      const upstream = await fetch(`${proxyBase}${url.search}`, init);
      return await writeWebResponse(upstream, res, secCtx);
    }

    if (route === 'v1') {
      return sendJson(
        res,
        410,
        { ok: false, error: 'This legacy /api/v1 demo gateway was retired. Use the production ArixAI capability APIs instead.' },
        secCtx
      );
    }

    const loadModule = MODULES[route];
    if (!loadModule) {
      return sendJson(res, 404, { ok: false, error: 'API route not found.' }, secCtx);
    }

    const mod = await loadModule();

    if (EXPRESS_ROUTES.has(route)) {
      wrapNodeResponse(res, secCtx);
      res.once('finish', () => {
        const verifiedReset = isVerifiedAuthResetEligible(route, method, url, req.headers, req.body);
        Promise.resolve(recordAuthOutcome(ip, route, res.statusCode || 200, verifiedReset)).catch(() => {});
      });
      return mod.default(req, res);
    }

    if (route === 'usertracker' || NODE_ROUTES.has(route)) {
      await prepareNodeRequest(req, url, maxBytes);
      wrapNodeResponse(res, secCtx);
      const out = await mod.default(req, res);
      const verifiedResetNode = isVerifiedAuthResetEligible(route, method, url, req.headers, req.body);
      await recordAuthOutcome(ip, route, res.statusCode || 200, verifiedResetNode);
      return out;
    }

    const webRequest = await toWebRequest(req, url, maxBytes);
    let result;
    if (route === 'image' || route === 'workspace') {
      const methodHandler = mod[webRequest.method];
      if (typeof methodHandler === 'function') result = await methodHandler(webRequest);
      else if (typeof mod.default === 'function') result = await mod.default(webRequest);
      else result = new Response(JSON.stringify({ ok: false, error: 'Method not allowed.' }), { status: 405, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
    } else {
      result = await mod.default(webRequest);
    }

    if (!(result instanceof Response)) {
      return sendJson(res, 500, { ok: false, error: 'API handler returned an invalid response.' }, secCtx);
    }

    const parsedAuthBody = safeParseCompactJson(rawBodyText);
    const verifiedResetWeb = isVerifiedAuthResetEligible(route, method, url, req.headers, parsedAuthBody);
    await recordAuthOutcome(ip, route, result.status, verifiedResetWeb);
    return await writeWebResponse(result, res, secCtx);
  } catch (error) {
    return respondError(res, error, secCtx);
  }
}
