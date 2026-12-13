/**
 * Arix JARVIS V44.2 — Real Gmail & Google Calendar OAuth Connector API
 * Route: /api/google-connect
 */
import {
  buildGoogleAuthUrl,
  exchangeGoogleCode,
  getGoogleConnectionStatus,
  disconnectGoogleAccount,
  fetchUpcomingCalendarEvents,
  fetchRecentGmailMessages,
  syncGoogleContextToMemory
} from '../../lib/jarvis/google-connectors.js';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function htmlPage(title, bodyHtml, status = 200) {
  const safeTitle = escapeHtml(title);
  return new Response(
    `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle}</title><style>body{background:#070b14;color:#e6f4ff;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px}.card{max-width:460px;background:#0e172a;border:1px solid #22d3ee55;border-radius:16px;padding:28px;box-shadow:0 0 36px #06b6d422}h1{margin:0 0 12px;font-size:20px;color:#38bdf8}p{margin:0 0 12px;line-height:1.5;color:#cbd5e1}</style></head><body><div class="card"><h1>${safeTitle}</h1>${bodyHtml}</div></body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
  );
}

export default async function handler(request) {
  const url = new URL(request.url);
  const origin = url.origin;
  const qAction = (url.searchParams.get('action') || '').toLowerCase();
  const qUser = url.searchParams.get('userId') || 'owner';

  if (request.method === 'GET') {
    if (qAction === 'callback' || url.searchParams.has('code')) {
      const code = url.searchParams.get('code') || '';
      const state = url.searchParams.get('state') || '';
      const err = url.searchParams.get('error') || '';
      if (err) {
        return htmlPage('Google Connection Cancelled', `<p>OAuth error: ${escapeHtml(err)}</p>`, 400);
      }
      const ex = await exchangeGoogleCode({ code, state, origin });
      if (!ex.ok) {
        return htmlPage('Google Connection Failed', `<p>${escapeHtml(ex.error || 'Could not complete OAuth handshake.')}</p>`, 400);
      }
      const sync = await syncGoogleContextToMemory(ex.userId);
      return htmlPage(
        'Arix JARVIS Connected',
        `<p>Connected <strong>${escapeHtml(ex.email || 'Google Account')}</strong> to Gmail &amp; Calendar.</p><p>Synced ${sync.syncedEvents || 0} upcoming calendar events and ${sync.syncedEmails || 0} recent emails into your vector memory.</p><p>You can close this window and return to Arix Klyq.</p>`
      );
    }

    if (qAction === 'auth_url' || qAction === 'connect') {
      const res = buildGoogleAuthUrl({ userId: qUser, origin });
      if (res.ok && url.searchParams.get('redirect') === '1') {
        return Response.redirect(res.authUrl, 302);
      }
      return json(res, res.ok ? 200 : 400);
    }

    const status = await getGoogleConnectionStatus(qUser, origin);
    return json({ ok: true, ...status });
  }

  if (request.method !== 'POST') return json({ ok: false, error: 'Method not allowed.' }, 405);

  let body = {};
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'Invalid JSON body.' }, 400);
  }

  const action = String(body.action || qAction || 'status').toLowerCase();
  const userId = String(body.userId || qUser || 'owner');

  if (action === 'status') {
    const status = await getGoogleConnectionStatus(userId, origin);
    return json({ ok: true, ...status });
  }
  if (action === 'auth_url' || action === 'connect') {
    const res = buildGoogleAuthUrl({ userId, origin });
    return json(res, res.ok ? 200 : 400);
  }
  if (action === 'sync') {
    const sync = await syncGoogleContextToMemory(userId);
    return json(sync, sync.ok ? 200 : 400);
  }
  if (action === 'calendar') {
    const cal = await fetchUpcomingCalendarEvents(userId, {
      hoursAhead: Number(body.hoursAhead || 48),
      maxResults: Number(body.maxResults || 12)
    });
    return json({ ok: true, ...cal });
  }
  if (action === 'gmail') {
    const mail = await fetchRecentGmailMessages(userId, {
      query: String(body.query || 'newer_than:7d'),
      maxResults: Number(body.maxResults || 12)
    });
    return json({ ok: true, ...mail });
  }
  if (action === 'disconnect') {
    const res = await disconnectGoogleAccount(userId);
    return json(res);
  }

  return json({ ok: false, error: `Unknown google-connect action: ${action}` }, 400);
}
