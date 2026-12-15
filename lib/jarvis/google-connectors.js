/**
 * Arix JARVIS V45.1 — Real Gmail, Google Calendar & Google Tasks OAuth 2.0 Connectors
 *
 * Security:
 *  - Client credentials are read strictly from Vercel Environment Variables
 *    (`GOOGLE_CLIENT_ID` / `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` / `GOOGLE_OAUTH_CLIENT_SECRET`).
 *  - One-time OAuth `state` nonces + PKCE (S256) `code_verifier` are stored in Upstash Redis (`oauth_state:<nonce>`)
 *    and consumed once on callback.
 *  - OAuth `accessToken` and `refreshToken` are encrypted at rest in Upstash Redis using AES-256-GCM
 *    with a server-only key derived from the sealed vault (zero plaintext tokens in source code or Redis)
 *    and registered into Arix Shield's runtime output scrubber.
 *  - Supports full read + Tier-1/Tier-2 write actions: Calendar read/create, Gmail search/draft/send, Google Tasks.
 */
import crypto from 'node:crypto';
import { kvGetJson, kvSetJson, kvDelete } from './state-store.js';
import { addEpisodicEvent, upsertGraphEntity } from './memory-graph.js';
import { deriveVaultHmacKey } from './agora-token.js';
import { registerSecret } from '../arix-shield/secret-vault.js';
import { inspectAndIsolateUntrustedText } from './security-guardrails.js';

export const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/tasks',
  'https://www.googleapis.com/auth/userinfo.email'
].join(' ');

function safeUserId(userId = 'owner') {
  return String(userId || 'owner').replace(/[^a-zA-Z0-9._:@-]/g, '_').slice(0, 64);
}

// ── AES-256-GCM Authenticated Encryption for OAuth Tokens at Rest in Redis ───
function getOAuthTokenEncryptionKey() {
  const hex = deriveVaultHmacKey('google_oauth_token_vault_v45');
  return crypto.createHash('sha256').update(hex).digest(); // 32 bytes for AES-256
}

export function encryptOAuthToken(plaintext) {
  const raw = String(plaintext || '').trim();
  if (!raw) return '';
  try { registerSecret(raw); } catch {}
  const key = getOAuthTokenEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(raw, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64url')}.${tag.toString('base64url')}.${enc.toString('base64url')}`;
}

export function decryptOAuthToken(stored) {
  const s = String(stored || '').trim();
  if (!s) return '';
  if (!s.startsWith('v1:')) {
    // Legacy plaintext record compatibility (auto-encrypted on next save/refresh)
    try { registerSecret(s); } catch {}
    return s;
  }
  try {
    const body = s.slice(3);
    const [ivB64, tagB64, encB64] = body.split('.');
    if (!ivB64 || !tagB64 || !encB64) return '';
    const key = getOAuthTokenEncryptionKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
    const dec = Buffer.concat([
      decipher.update(Buffer.from(encB64, 'base64url')),
      decipher.final()
    ]).toString('utf8');
    try { registerSecret(dec); } catch {}
    return dec;
  } catch {
    return '';
  }
}

async function saveEncryptedAuthRecord(uid, record) {
  const stored = {
    ...record,
    encrypted: true,
    accessToken: encryptOAuthToken(record.accessToken),
    refreshToken: encryptOAuthToken(record.refreshToken)
  };
  await kvSetJson(`gauth:${uid}`, stored, 86400 * 90);
}

async function loadDecryptedAuthRecord(uid) {
  const rec = await kvGetJson(`gauth:${uid}`, null);
  if (!rec || typeof rec !== 'object') return null;
  const accessToken = decryptOAuthToken(rec.accessToken);
  const refreshToken = decryptOAuthToken(rec.refreshToken);
  const out = { ...rec, accessToken, refreshToken };
  // Transparently migrate legacy unencrypted Redis records to AES-256-GCM
  if (!rec.encrypted && (accessToken || refreshToken)) {
    saveEncryptedAuthRecord(uid, out).catch(() => {});
  }
  return out;
}

export function getGoogleOAuthConfig(origin = '') {
  const env = globalThis.process?.env || {};
  const clientId = String(env.GOOGLE_OAUTH_CLIENT_ID || env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = String(env.GOOGLE_OAUTH_CLIENT_SECRET || env.GOOGLE_CLIENT_SECRET || '').trim();
  const fallbackOrigin = String(env.ARIX_VERCEL_BASE_URL || 'https://lexis-ai-chatini.vercel.app').replace(/\/+$/, '');
  let baseOrigin = fallbackOrigin;
  if (origin) {
    try {
      const parsedOrigin = new URL(String(origin));
      const host = parsedOrigin.hostname.toLowerCase();
      const trustedHost =
        host === 'lexis-ai-chatini.vercel.app' ||
        (!process.env.VERCEL && process.env.NODE_ENV !== 'production' && (host === 'localhost' || host === '127.0.0.1')) ||
        host === new URL(fallbackOrigin).hostname.toLowerCase();
      if ((parsedOrigin.protocol === 'https:' || (!process.env.VERCEL && process.env.NODE_ENV !== 'production' && (host === 'localhost' || host === '127.0.0.1'))) && trustedHost) {
        baseOrigin = parsedOrigin.origin;
      }
    } catch {}
  }
  const redirectUri = String(
    env.GOOGLE_OAUTH_REDIRECT_URI ||
    env.GOOGLE_REDIRECT_URI ||
    `${baseOrigin}/api/google-connect?action=callback`
  ).trim();
  const stateSecret = String(env.ARIX_OAUTH_STATE_SECRET || clientSecret || deriveVaultHmacKey('google_oauth_state_v45')).trim();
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

function verifyStateSignature(stateStr, secret) {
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

export async function buildGoogleAuthUrl({ userId = 'owner', origin = '' } = {}) {
  const cfg = getGoogleOAuthConfig(origin);
  if (!cfg.configured) {
    return {
      ok: false,
      configured: false,
      error: 'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Vercel Environment Variables to connect Gmail, Calendar & Tasks.'
    };
  }
  const nonce = crypto.randomBytes(12).toString('hex');
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  const uid = safeUserId(userId);
  await kvSetJson(`oauth_state:${nonce}`, { userId: uid, codeVerifier, createdAt: Date.now() }, 900);
  const state = signState({ userId: uid, nonce, exp: Date.now() + 15 * 60_000 }, cfg.stateSecret);
  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: 'code',
    scope: GOOGLE_SCOPES,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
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
  const verified = verifyStateSignature(state, cfg.stateSecret);
  if (!verified || !verified.userId || !verified.nonce) {
    return { ok: false, error: 'Invalid or expired OAuth state.' };
  }

  // Always enforce one-time OAuth state + PKCE nonce consumption
  const stored = await kvGetJson(`oauth_state:${verified.nonce}`, null);
  if (!stored || stored.userId !== safeUserId(verified.userId)) {
    return { ok: false, error: 'OAuth state already consumed or expired. Please try connecting again.' };
  }
  const codeVerifier = String(stored.codeVerifier || '');
  await kvDelete(`oauth_state:${verified.nonce}`);
  if (!code) return { ok: false, error: 'Missing authorization code.' };

  const tokenParams = new URLSearchParams({
    code: String(code),
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    redirect_uri: cfg.redirectUri,
    grant_type: 'authorization_code'
  });
  if (codeVerifier) tokenParams.set('code_verifier', codeVerifier);

  const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: tokenParams.toString(),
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
  const existing = (await loadDecryptedAuthRecord(uid)) || {};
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
  await saveEncryptedAuthRecord(uid, record);
  return { ok: true, userId: uid, email: record.email };
}

export async function getGoogleConnectionStatus(userId = 'owner', origin = '') {
  const cfg = getGoogleOAuthConfig(origin);
  const uid = safeUserId(userId);
  const rec = await loadDecryptedAuthRecord(uid);
  return {
    configured: cfg.configured,
    connected: Boolean(rec && (rec.accessToken || rec.refreshToken)),
    encryptedAtRest: Boolean(rec?.encrypted),
    email: rec?.email || '',
    scopes: rec?.scope || GOOGLE_SCOPES,
    connectedAt: rec?.connectedAt || null,
    lastSyncAt: rec?.lastSyncAt || null,
    redirectUri: cfg.redirectUri
  };
}

export async function disconnectGoogleAccount(userId = 'owner') {
  const uid = safeUserId(userId);
  const rec = await loadDecryptedAuthRecord(uid);
  for (const tok of [rec?.refreshToken, rec?.accessToken].filter(Boolean)) {
    try {
      await fetch('https://oauth2.googleapis.com/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: tok }).toString(),
        signal: AbortSignal.timeout(5000)
      });
    } catch {}
  }
  await kvDelete(`gauth:${uid}`);
  return { ok: true, disconnected: true };
}

export async function getValidGoogleAccessToken(userId = 'owner') {
  const uid = safeUserId(userId);
  const rec = await loadDecryptedAuthRecord(uid);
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
    await saveEncryptedAuthRecord(uid, rec);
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

export async function createCalendarEvent(userId = 'owner', { title, startIso, endIso = '', description = '', location = '', attendees = [] } = {}) {
  const token = await getValidGoogleAccessToken(userId);
  if (!token) return { ok: false, connected: false, error: 'Google Calendar is not connected.' };
  const startMs = Date.parse(startIso || '');
  if (!title || !Number.isFinite(startMs)) {
    return { ok: false, connected: true, error: 'title and valid startIso are required.' };
  }
  const endMs = Number.isFinite(Date.parse(endIso || '')) ? Date.parse(endIso) : (startMs + 3_600_000);
  const payload = {
    summary: String(title).slice(0, 200),
    description: String(description || '').slice(0, 2000),
    location: String(location || '').slice(0, 200),
    start: { dateTime: new Date(startMs).toISOString() },
    end: { dateTime: new Date(endMs).toISOString() },
    attendees: (Array.isArray(attendees) ? attendees : []).filter(Boolean).map((email) => ({ email: String(email).trim() }))
  };
  try {
    const resp = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000)
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) return { ok: false, connected: true, error: data?.error?.message || `Calendar API HTTP ${resp.status}` };
    return { ok: true, connected: true, eventId: data.id, htmlLink: data.htmlLink, summary: data.summary, start: data.start?.dateTime };
  } catch (e) {
    return { ok: false, connected: true, error: e?.message || 'Calendar create failed' };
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

function encodeRfc2822Email({ to, subject, body }) {
  const cleanTo = String(to || '').replace(/[\r\n]/g, '').trim();
  const cleanSubj = String(subject || '(No Subject)').replace(/[\r\n]/g, ' ').trim();
  const cleanBody = String(body || '');
  const raw = [
    `To: ${cleanTo}`,
    `Subject: ${cleanSubj}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    cleanBody
  ].join('\r\n');
  return Buffer.from(raw, 'utf8').toString('base64url');
}

export async function createGmailDraft(userId = 'owner', { to, subject = '', body = '' } = {}) {
  const token = await getValidGoogleAccessToken(userId);
  if (!token) return { ok: false, connected: false, error: 'Gmail is not connected.' };
  if (!to) return { ok: false, connected: true, error: 'Recipient "to" is required.' };
  try {
    const raw = encodeRfc2822Email({ to, subject, body });
    const resp = await fetch('https://www.googleapis.com/gmail/v1/users/me/drafts', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: { raw } }),
      signal: AbortSignal.timeout(10_000)
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) return { ok: false, connected: true, error: data?.error?.message || `Gmail Draft HTTP ${resp.status}` };
    return { ok: true, connected: true, draftId: data.id, to, subject };
  } catch (e) {
    return { ok: false, connected: true, error: e?.message || 'Gmail draft failed' };
  }
}

export async function sendGmailMessage(userId = 'owner', { to, subject = '', body = '' } = {}) {
  const token = await getValidGoogleAccessToken(userId);
  if (!token) return { ok: false, connected: false, error: 'Gmail is not connected.' };
  if (!to) return { ok: false, connected: true, error: 'Recipient "to" is required.' };
  try {
    const raw = encodeRfc2822Email({ to, subject, body });
    const resp = await fetch('https://www.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw }),
      signal: AbortSignal.timeout(10_000)
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) return { ok: false, connected: true, error: data?.error?.message || `Gmail Send HTTP ${resp.status}` };
    return { ok: true, connected: true, messageId: data.id, threadId: data.threadId, to, subject };
  } catch (e) {
    return { ok: false, connected: true, error: e?.message || 'Gmail send failed' };
  }
}

export async function listGoogleTasks(userId = 'owner', { maxResults = 15 } = {}) {
  const token = await getValidGoogleAccessToken(userId);
  if (!token) return { connected: false, tasks: [] };
  try {
    const resp = await fetch(
      `https://tasks.googleapis.com/tasks/v1/lists/@default/tasks?showCompleted=false&maxResults=${Math.min(30, Math.max(1, maxResults))}`,
      { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) }
    );
    if (!resp.ok) return { connected: true, tasks: [], error: `Tasks API HTTP ${resp.status}` };
    const data = await resp.json();
    const tasks = (data.items || []).map((t) => ({
      id: t.id,
      title: String(t.title || ''),
      notes: String(t.notes || '').slice(0, 300),
      due: t.due || '',
      status: t.status || 'needsAction'
    }));
    return { connected: true, tasks };
  } catch (e) {
    return { connected: true, tasks: [], error: e?.message || 'Tasks fetch failed' };
  }
}

export async function createGoogleTask(userId = 'owner', { title, notes = '', dueIso = '' } = {}) {
  const token = await getValidGoogleAccessToken(userId);
  if (!token) return { ok: false, connected: false, error: 'Google Tasks is not connected.' };
  if (!title) return { ok: false, connected: true, error: 'title is required.' };
  try {
    const payload = { title: String(title).slice(0, 200), notes: String(notes || '').slice(0, 1000) };
    if (dueIso && Number.isFinite(Date.parse(dueIso))) payload.due = new Date(dueIso).toISOString();
    const resp = await fetch('https://tasks.googleapis.com/tasks/v1/lists/@default/tasks', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000)
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) return { ok: false, connected: true, error: data?.error?.message || `Tasks API HTTP ${resp.status}` };
    return { ok: true, connected: true, taskId: data.id, title: data.title, due: data.due || '' };
  } catch (e) {
    return { ok: false, connected: true, error: e?.message || 'Task create failed' };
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
    const safeSubject = inspectAndIsolateUntrustedText(String(msg.subject || '').slice(0, 180), 'gmail_subject');
    const safeSnippet = inspectAndIsolateUntrustedText(String(msg.snippet || '').slice(0, 500), 'gmail_snippet');
    await addEpisodicEvent(uid, {
      kind: 'email',
      title: String(msg.subject || 'Email').slice(0, 140),
      content: `From ${msg.from} (${msg.date}): ${safeSubject.tainted || safeSnippet.tainted ? safeSnippet.isolated : String(msg.snippet || '').slice(0, 500)}`.trim(),
      tags: safeSubject.tainted || safeSnippet.tainted ? ['gmail', 'email', 'tainted_untrusted'] : ['gmail', 'email'],
      entities: [msg.from].filter(Boolean)
    });
    syncedEmails++;
  }

  const seenArr = Array.from(seen).slice(-400);
  await kvSetJson(seenKey, seenArr, 86400 * 30);

  const authRec = await loadDecryptedAuthRecord(uid);
  if (authRec) {
    authRec.lastSyncAt = new Date().toISOString();
    await saveEncryptedAuthRecord(uid, authRec);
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
