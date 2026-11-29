/**
 * One Vercel Hobby-compatible API entrypoint.
 * Legacy route modules live in the hidden .nexus/api directory and are dispatched here.
 * The original public URL remains /api/<route>; this consolidates deployment functions
 * rather than attempting to evade Vercel's function limits.
 */
const NODE_ROUTES = new Set(['agent', 'analytics', 'events', 'permissions', 'usertracker', '3d-assets']);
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
  'app-builder': () => import('../.nexus/api/app-builder.js'),
  'brain-map': () => import('../.nexus/api/brain-map.js'),
  'chat': () => import('../.nexus/api/chat.js'),
  'chat1': () => import('../.nexus/api/chat1.js'),
  'chatshare': () => import('../.nexus/api/chatshare.js'),
  'drive': () => import('../.nexus/api/drive.js'),
  'image': () => import('../.nexus/api/image.js'),
  'keys': () => import('../.nexus/api/keys.js'),
  'lab': () => import('../.nexus/api/lab.js'),
  'maths': () => import('../.nexus/api/maths.js'),
  'memory': () => import('../.nexus/api/memory.js'),
  'multiplayer': () => import('../.nexus/api/multiplayer.js'),
  'otp': () => import('../.nexus/api/otp.js'),
  'paid': () => import('../.nexus/api/paid.js'),
  'podcast': () => import('../.nexus/api/podcast.js'),
  'presentation': () => import('../.nexus/api/presentation.js'),
  'project': () => import('../.nexus/api/project.js'),
  'research': () => import('../.nexus/api/research.js'),
  'scrape': () => import('../.nexus/api/scrape.js'),
  'share': () => import('../.nexus/api/share.js'),
  'storage': () => import('../.nexus/api/storage.js'),
  'study-deck': () => import('../.nexus/api/study-deck.js'),
  'study': () => import('../.nexus/api/study.js'),
  'subscription': () => import('../.nexus/api/subscription.js'),
  'task': () => import('../.nexus/api/task.js'),
  'taskplanner': () => import('../.nexus/api/taskplanner.js'),
  'track': () => import('../.nexus/api/track.js'),
  'twin': () => import('../.nexus/api/twin.js'),
  'workspace': () => import('../.nexus/api/workspace.js'),
  '3d-assets': () => import('../lib/3d-assets.js'),
  'nexus': () => import('../.nexus/api/nexus.js'),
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

function getUrl(req) {
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost';
  return new URL(req.url || '/', `${proto}://${host}`);
}

async function readBody(req) {
  if (req._nexusRawBody) return req._nexusRawBody;
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 45 * 1024 * 1024) throw Object.assign(new Error('Request body too large.'), { status: 413 });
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

async function toWebRequest(req) {
  const url = getUrl(req);
  const method = String(req.method || 'GET').toUpperCase();
  const headers = toWebHeaders(req.headers);
  let body;
  if (method !== 'GET' && method !== 'HEAD') {
    const raw = await readBody(req);
    if (raw.length) body = raw;
  }
  return new Request(url, { method, headers, body });
}

async function writeWebResponse(response, res) {
  res.statusCode = response.status;
  response.headers.forEach((value, key) => res.setHeader(key, value));
  if (!response.body) {
    res.end();
    return;
  }

  // Preserve ReadableStream responses (notably visual-generation SSE progress).
  const reader = response.body.getReader();
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!res.write(Buffer.from(value))) {
        await new Promise(resolve => res.once('drain', resolve));
      }
    }
  } finally {
    reader.releaseLock();
  }
  res.end();
}

async function prepareNodeRequest(req) {
  const url = getUrl(req);
  req.query = Object.fromEntries(url.searchParams.entries());
  if (!req.body && !['GET', 'HEAD'].includes(String(req.method || '').toUpperCase())) {
    const raw = await readBody(req);
    if (raw.length) {
      const contentType = String(req.headers['content-type'] || '');
      if (contentType.includes('application/json')) {
        try { req.body = JSON.parse(raw.toString('utf8')); }
        catch { throw Object.assign(new Error('Invalid JSON request body.'), { status: 400 }); }
      } else {
        req.body = raw;
      }
    } else req.body = {};
  }
  return url;
}

function respondError(res, error) {
  if (res.headersSent) return res.end();
  const status = Number(error?.status) || 500;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({ ok: false, error: error?.message || 'API request failed.' }));
}

export default async function handler(req, res) {
  try {
    const url = getUrl(req);
    const pathname = url.pathname.replace(/\/+$/, '');
    const relative = pathname.replace(/^\/api\/?/, '');
    const segments = relative.split('/').filter(Boolean);
    const route = (segments[0] || '').replace(/\.(?:js|cjs)$/i, '');

    const proxyBase = PROXY_ROUTES.get(pathname);
    if (proxyBase) {
      const headers = toWebHeaders(req.headers);
      headers.delete('host');
      headers.delete('content-length');
      const method = String(req.method || 'GET').toUpperCase();
      const init = { method, headers, redirect: 'manual' };
      if (method !== 'GET' && method !== 'HEAD') {
        const raw = await readBody(req);
        if (raw.length) init.body = raw;
      }
      const upstream = await fetch(`${proxyBase}${url.search}`, init);
      return await writeWebResponse(upstream, res);
    }

    if (route === 'v1') {
      res.statusCode = 410;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ ok: false, error: 'This legacy /api/v1 demo gateway was retired because it returned placeholder data. Use the production ArixAI capability APIs instead.' }));
    }

    const loadModule = MODULES[route];
    if (!loadModule) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ ok: false, error: 'API route not found.' }));
    }

    const mod = await loadModule();

    if (EXPRESS_ROUTES.has(route)) {
      return mod.default(req, res);
    }

    if (route === 'usertracker' || NODE_ROUTES.has(route)) {
      await prepareNodeRequest(req);
      return mod.default(req, res);
    }

    const webRequest = await toWebRequest(req);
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
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ ok: false, error: 'API handler returned an invalid response.' }));
    }
    return await writeWebResponse(result, res);
  } catch (error) {
    return respondError(res, error);
  }
}
