/**
 * Arix JARVIS V44.2 — Real Gmail + Google Calendar OAuth 2.0 Connectors
 *
 * Connects user's real Gmail and Google Calendar via Google OAuth 2.0 (offline refresh tokens),
 * stores tokens in Upstash Redis (gauth:<userId>), syncs real emails & upcoming events into
 * the 4-layer Vector Memory + Knowledge Graph, and feeds real-life context into Zero-Ask Briefs.
 */
import crypto from 'node:crypto';
import { kvGetJson, kvSetJson } from './state-store.js';
import { addEpisodicEvent, upsertGraphEntity } from './memory-graph.js';

const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/userinfo.email'
].join(' ');

function safeUserId(userId = 'owner') {
  return String(userId || 'owner').replace(/[^a-zA-Z0-9._:-]/g, '_').slice(0, 64);
}

export function getGoogleOAuthConfig(origin = '') {
  const env = globalThis.process?.env || {};
  const clientId = String(env.GOOGLE_OAUTH_CLIENT_ID || env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = String(env.GOOGLE_OAUTH_CLIENT_SECRET || env.GOOGLE_CLIENT_SECRET || '').trim();
  const baseOrigin = String(origin || env.ARIX_VERCEL_BASE_URL || 'https://lexis-ai-chatini.vercel.app').replace(/\/+$/, '');
  const redirectUri = String(env.GOOGLE_OAUTH_REDIRECT_URI || `${baseOrigin}/api/google-connect?action=callback`).trim();
  const stateSecret = String(env.ARIX_OAUTH_STATE_SECRET || clientSecret || env.SESSION_SECRET || 'arix-oauth-state-fallback').trim();
  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
    redirectUri,
    stateSecret
  };
}

function signState(payloadObj, secret) {
  const raw = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(raw).digest('base64url');
  return `${raw}.${sig}`;
}

function verifyState(stateStr, secret) {
  const parts = String(stateStr || '').split('.');
  if (parts.length !== 2) return null;
  const [raw, sig] = parts;
  const expected = crypto.createHmac('sha256', secret).update(raw).digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed !== 'object') return null;
    if (Date.now() > Number(parsed.exp || 0)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function buildGoogleAuthUrl({ userId = 'owner', origin = '' } = {}) {
  const cfg = getGoogleOAuthConfig(origin);
  if (!cfg.configured) {
    return {
      ok: false,
      configured: false,
      error: 'Set GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET in Vercel Environment Variables to connect Gmail & Calendar.'
    };
  }
  const state = signState({ userId: safeUserId(userId), exp: Date.now() + 15 * 60_000 }, cfg.stateSecret);
  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: 'code',
    scope: GOOGLE_SCOPES,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state
  });
  return {
    ok: true,
    configured: true,
    authUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    redirectUri: cfg.redirectUri
  };
}

export async function exchangeGoogleCode({ code, state, origin = '' } = {}) {
  const cfg = getGoogleOAuthConfig(origin);
  if (!cfg.configured) return { ok: false, error: 'Google OAuth not configured on server.' };
  const verified = verifyState(state, cfg.stateSecret);
  if (!verified || !verified.userId) return { ok: false, error: 'Invalid or expired OAuth state.' };
  if (!code) return { ok: false, error: 'Missing authorization code.' };

  const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: String(code),
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      redirect_uri: cfg.redirectUri,
      grant_type: 'authorization_code'
    }).toString(),
    signal: AbortSignal.timeout(12_000)
  });

  const tokenData = await tokenResp.json().catch(() => ({}));
  if (!tokenResp.ok || !tokenData.access_token) {
    return { ok: false, error: tokenData.error_description || tokenData.error || 'Token exchange failed.' };
  }

  let email = '';
  try {
    const uResp = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
      signal: AbortSignal.timeout(6000)
    });
    if (uResp.ok) {
      const uData = await uResp.json();
      email = String(uData.email || '');
    }
  } catch {}

  const uid = safeUserId(verified.userId);
  const existing = (await kvGetJson(`gauth:${uid}`, null)) || {};
  const record = {
    userId: uid,
    email: email || existing.email || '',
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token || existing.refreshToken || '',
    scope: tokenData.scope || GOOGLE_SCOPES,
    expiresAt: Date.now() + Math.max(60, Number(tokenData.expires_in || 3500) - 90) * 1000,
    connectedAt: new Date().toISOString(),
    lastSyncAt: existing.lastSyncAt || null
  };
  await kvSetJson(`gauth:${uid}`, record, 86400 * 90);
  return { ok: true, userId: uid, email: record.email };
}

export async function getGoogleConnectionStatus(userId = 'owner', origin = '') {
  const cfg = getGoogleOAuthConfig(origin);
  const uid = safeUserId(userId);
  const rec = await kvGetJson(`gauth:${uid}`, null);
  return {
    configured: cfg.configured,
    connected: Boolean(rec && (rec.accessToken || rec.refreshToken)),
    email: rec?.email || '',
    connectedAt: rec?.connectedAt || null,
    lastSyncAt: rec?.lastSyncAt || null,
    redirectUri: cfg.redirectUri
  };
}

export async function disconnectGoogleAccount(userId = 'owner') {
  const uid = safeUserId(userId);
  const rec = await kvGetJson(`gauth:${uid}`, null);
  if (rec?.accessToken) {
    try {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(rec.accessToken)}`, {
        method: 'POST',
        signal: AbortSignal.timeout(5000)
      });
    } catch {}
  }
  await kvSetJson(`gauth:${uid}`, null, 60);
  return { ok: true, disconnected: true };
}

export async function getValidGoogleAccessToken(userId = 'owner') {
  const uid = safeUserId(userId);
  const rec = await kvGetJson(`gauth:${uid}`, null);
  if (!rec || (!rec.accessToken && !rec.refreshToken)) return null;
  if (rec.accessToken && Date.now() < Number(rec.expiresAt || 0)) {
    return rec.accessToken;
  }
  if (!rec.refreshToken) return null;
  const cfg = getGoogleOAuthConfig();
  if (!cfg.configured) return null;
  try {
    const resp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        refresh_token: rec.refreshToken,
        grant_type: 'refresh_token'
      }).toString(),
      signal: AbortSignal.timeout(10_000)
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.access_token) return null;
    rec.accessToken = data.access_token;
    rec.expiresAt = Date.now() + Math.max(60, Number(data.expires_in || 3500) - 90) * 1000;
    await kvSetJson(`gauth:${uid}`, rec, 86400 * 90);
    return rec.accessToken;
  } catch {
    return null;
  }
}

export async function fetchUpcomingCalendarEvents(userId = 'owner', { hoursAhead = 48, maxResults = 12 } = {}) {
  const token = await getValidGoogleAccessToken(userId);
  if (!token) return { connected: false, events: [] };
  const now = new Date();
  const timeMin = now.toISOString();
  const timeMax = new Date(now.getTime() + hoursAhead * 3_600_000).toISOString();
  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    timeMin,
    timeMax,
    maxResults: String(Math.min(25, Math.max(1, maxResults)))
  });
  try {
    const resp = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000)
    });
    if (!resp.ok) return { connected: true, events: [], error: `Calendar API HTTP ${resp.status}` };
    const data = await resp.json();
    const events = (data.items || []).map((ev) => ({
      id: ev.id || '',
      title: String(ev.summary || 'Untitled Event'),
      start: ev.start?.dateTime || ev.start?.date || '',
      end: ev.end?.dateTime || ev.end?.date || '',
      location: String(ev.location || ''),
      description: String(ev.description || '').slice(0, 400),
      attendees: (ev.attendees || []).map((a) => a.displayName || a.email).filter(Boolean).slice(0, 10),
      meetingLink: ev.hangoutLink || ''
    }));
    return { connected: true, events };
  } catch (e) {
    return { connected: true, events: [], error: e?.message || 'Calendar fetch failed' };
  }
}

export async function fetchRecentGmailMessages(userId = 'owner', { query = 'newer_than:7d', maxResults = 12 } = {}) {
  const token = await getValidGoogleAccessToken(userId);
  if (!token) return { connected: false, messages: [] };
  const params = new URLSearchParams({
    q: String(query || 'newer_than:7d'),
    maxResults: String(Math.min(20, Math.max(1, maxResults)))
  });
  try {
    const listResp = await fetch(`https://www.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000)
    });
    if (!listResp.ok) return { connected: true, messages: [], error: `Gmail API HTTP ${listResp.status}` };
    const listData = await listResp.json();
    const ids = (listData.messages || []).map((m) => m.id).filter(Boolean).slice(0, maxResults);

    const details = await Promise.all(ids.map(async (id) => {
      try {
        const mResp = await fetch(
          `https://www.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`,
          { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) }
        );
        if (!mResp.ok) return null;
        const m = await mResp.json();
        const hdrs = Object.fromEntries((m.payload?.headers || []).map((h) => [String(h.name || '').toLowerCase(), String(h.value || '')]));
        return {
          id: m.id,
          threadId: m.threadId || '',
          from: hdrs.from || '',
          subject: hdrs.subject || '(No Subject)',
          date: hdrs.date || '',
          snippet: String(m.snippet || '').slice(0, 320)
        };
      } catch {
        return null;
      }
    }));

    return { connected: true, messages: details.filter(Boolean) };
  } catch (e) {
    return { connected: true, messages: [], error: e?.message || 'Gmail fetch failed' };
  }
}

export async function syncGoogleContextToMemory(userId = 'owner') {
  const uid = safeUserId(userId);
  const [calRes, mailRes] = await Promise.all([
    fetchUpcomingCalendarEvents(uid, { hoursAhead: 72, maxResults: 12 }),
    fetchRecentGmailMessages(uid, { query: 'newer_than:7d', maxResults: 12 })
  ]);

  if (!calRes.connected && !mailRes.connected) {
    return { ok: false, connected: false, syncedEvents: 0, syncedEmails: 0 };
  }

  const seenKey = `gsync_seen:${uid}`;
  const seen = new Set((await kvGetJson(seenKey, [])) || []);
  let syncedEvents = 0;
  let syncedEmails = 0;

  for (const ev of calRes.events || []) {
    const extId = `gcal:${ev.id}`;
    if (seen.has(extId)) continue;
    seen.add(extId);
    await addEpisodicEvent(uid, {
      kind: 'calendar_event',
      title: ev.title,
      content: `Scheduled ${ev.start}${ev.location ? ` at ${ev.location}` : ''}. Attendees: ${ev.attendees.join(', ') || 'none'}. ${ev.description}`.trim(),
      tags: ['calendar', 'upcoming'],
      entities: ev.attendees.slice(0, 6)
    });
    for (const person of ev.attendees.slice(0, 4)) {
      await upsertGraphEntity(uid, { name: person, type: 'person', attributes: { lastMeeting: ev.title, lastMeetingStart: ev.start } });
    }
    syncedEvents++;
  }

  for (const msg of mailRes.messages || []) {
    const extId = `gmail:${msg.id}`;
    if (seen.has(extId)) continue;
    seen.add(extId);
    await addEpisodicEvent(uid, {
      kind: 'email',
      title: msg.subject,
      content: `From ${msg.from} (${msg.date}): ${msg.snippet}`.trim(),
      tags: ['gmail', 'email'],
      entities: [msg.from].filter(Boolean)
    });
    syncedEmails++;
  }

  const seenArr = Array.from(seen).slice(-400);
  await kvSetJson(seenKey, seenArr, 86400 * 30);

  const authRec = await kvGetJson(`gauth:${uid}`, null);
  if (authRec) {
    authRec.lastSyncAt = new Date().toISOString();
    await kvSetJson(`gauth:${uid}`, authRec, 86400 * 90);
  }

  return {
    ok: true,
    connected: true,
    syncedEvents,
    syncedEmails,
    nextEvent: (calRes.events || [])[0] || null,
    recentEmails: (mailRes.messages || []).slice(0, 5)
  };
}
