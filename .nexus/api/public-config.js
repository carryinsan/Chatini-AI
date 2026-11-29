/** Public browser configuration. Only an explicitly supplied Supabase anon key is exposed. */
function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=300, stale-while-revalidate=60',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Vary': 'Origin'
    }
  });
}

export default async function handler(request) {
  if (request.method !== 'GET') return json({ ok: false, error: 'Method not allowed.' }, 405);
  const origin = request.headers.get('origin');
  if (origin) {
    try {
      if (new URL(origin).origin !== new URL(request.url).origin) {
        return json({ ok: false, error: 'Origin not allowed.' }, 403);
      }
    } catch {
      return json({ ok: false, error: 'Origin not allowed.' }, 403);
    }
  }
  const env = globalThis.process?.env || {};
  const url = String(env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const anonKey = String(env.SUPABASE_ANON_KEY || env.ARIX_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  const serviceRole = String(env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_KEY || '').trim();
  if (anonKey && serviceRole && anonKey === serviceRole) {
    return json({ ok: false, configured: false, error: 'A service-role key cannot be used as a public anon key.' }, 503);
  }
  return json({ ok: true, configured: Boolean(url && anonKey), supabase: { url: url || null, anonKey: anonKey || null } });
}
