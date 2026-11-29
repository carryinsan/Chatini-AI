/** Public read-only update feed. Upstash credentials remain server-side. */
export const config = { runtime: 'edge' };

const MAX_UPDATE_BYTES = 120_000;

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store, max-age=0',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'vary': 'Origin'
    }
  });
}

export default async function handler(req) {
  if (req.method === 'OPTIONS') return json({ ok: true });
  if (req.method !== 'GET') return json({ ok: false, error: 'Method not allowed.' }, 405);

  const origin = String(req.headers.get('origin') || '').trim();
  if (origin) {
    try {
      if (new URL(origin).origin !== new URL(req.url).origin) return json({ ok: false, error: 'Origin not allowed.' }, 403);
    } catch {
      return json({ ok: false, error: 'Origin not allowed.' }, 403);
    }
  }

  const env = typeof process !== 'undefined' && process.env ? process.env : {};
  const redisUrl = String(env.UPSTASH_REDIS_REST_URL || env.UPSTASH_URL || '').trim().replace(/\/+$/, '');
  const redisToken = String(env.UPSTASH_REDIS_REST_TOKEN || env.UPSTASH_TOKEN || '').trim();
  if (!redisUrl || !redisToken) return json({ ok: false, update: null, error: 'Update service is not configured.' }, 503);

  try {
    const response = await fetch(redisUrl, {
      method: 'POST',
      headers: { authorization: `Bearer ${redisToken}`, 'content-type': 'application/json' },
      body: JSON.stringify(['GET', 'app:system_update']),
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) return json({ ok: false, update: null, error: 'Update service request failed.' }, 503);

    const payload = await response.json();
    if (payload?.error) return json({ ok: false, update: null, error: 'Update service request failed.' }, 503);
    let update = payload?.result ?? null;
    if (typeof update === 'string') {
      if (update.length > MAX_UPDATE_BYTES) return json({ ok: false, update: null, error: 'Update payload exceeds the allowed size.' }, 413);
      try { update = JSON.parse(update); }
      catch { update = { id: `legacy-${Date.now()}`, title: 'System Notice', tag: 'Update', html: update, timestamp: Date.now() }; }
    }
    if (update && (typeof update !== 'object' || Array.isArray(update))) update = null;
    if (update && JSON.stringify(update).length > MAX_UPDATE_BYTES) return json({ ok: false, update: null, error: 'Update payload exceeds the allowed size.' }, 413);
    return json({ ok: true, update });
  } catch {
    return json({ ok: false, update: null, error: 'Update service is temporarily unavailable.' }, 503);
  }
}
