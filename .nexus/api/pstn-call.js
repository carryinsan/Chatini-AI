/**
 * Arix JARVIS V45 — Agora Full-Duplex Autonomous Calling & Live Earbud Co-Pilot Engine
 * Route: /api/pstn-call
 *
 * V45 Upgrades:
 *  - 6-turn rolling Redis context buffer (`copilot_buf:<userId>`) for coherent Earbud Co-Pilot cues
 *  - Gemini 2.5 Flash audio transcription fallback when Groq Whisper is unavailable
 *  - `shouldWhisper` smart noise suppression so Klyq stays silent on filler phrases ("okay", "hmm", "yeah")
 *  - `action: "end_call"` summarizes the call transcript into episodic memory & extracts follow-up commitments
 */
import crypto from 'node:crypto';
import { callTier1Reflex, callTier2Core } from '../../lib/jarvis/cognitive-router.js';
import { buildMemoryPromptSnapshot, addEpisodicEvent, autoExtractAndStoreFacts } from '../../lib/jarvis/memory-graph.js';
import { buildSealedRtcAndRtmToken, getAgoraCredentials, RtcRole } from '../../lib/jarvis/agora-token.js';
import { resolveAgoraAppId, resolveElevenLabsApiKey, getVaultPublicStatus } from '../../lib/jarvis/vault.js';
import { formatForVoice } from '../../lib/jarvis/voice-persona.js';
import { kvGetJson, kvSetJson } from '../../lib/jarvis/state-store.js';
import { resolveAuthenticatedUserId, sanitizeUserId, getWorkerBridgeSecret, verifyAuthNotRevoked } from '../../lib/jarvis/auth-guard.js';
import { authenticateArixSession } from './otp.js';

function toAuthReq(req) {
  if (req?.headers && typeof req.headers.get === 'function') return req;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req?.headers || {})) {
    if (v === undefined || v === null) continue;
    if (Array.isArray(v)) {
      for (const item of v) headers.append(k, String(item));
    } else {
      headers.set(k, String(v));
    }
  }
  const proto = String(headers.get('x-forwarded-proto') || 'https').split(',')[0].trim() || 'https';
  const host = String(headers.get('x-forwarded-host') || headers.get('host') || 'localhost').split(',')[0].trim() || 'localhost';
  const rawUrl = String(req?.url || '/');
  const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : `${proto}://${host}${rawUrl.startsWith('/') ? rawUrl : '/' + rawUrl}`;
  return { method: req?.method || 'GET', url, headers };
}

function getTwilioSigningSecrets() {
  return [
    String(process.env.TWILIO_AUTH_TOKEN || '').trim(),
    String(process.env.ARIX_WORKER_SECRET || '').trim(),
    String(getWorkerBridgeSecret() || '').trim()
  ].filter(Boolean);
}

function getStreamSigningSecret() {
  return (
    String(process.env.ARIX_WORKER_SECRET || '').trim() ||
    String(getWorkerBridgeSecret() || '').trim() ||
    String(process.env.TWILIO_AUTH_TOKEN || '').trim()
  );
}

function timingSafeEqualStr(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  if (!sa || !sb || sa.length !== sb.length) return false;
  return crypto.timingSafeEqual(Buffer.from(sa, 'utf8'), Buffer.from(sb, 'utf8'));
}

export function buildSignedTwimlUrl(baseUrl, params = {}) {
  const u = new URL(baseUrl);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v));
  }
  const callId = String(u.searchParams.get('callId') || 'twiml').trim();
  const ts = String(u.searchParams.get('ts') || Math.floor(Date.now() / 1000));
  u.searchParams.set('ts', ts);
  const secret = getTwilioSigningSecrets()[0] || '';
  if (secret) {
    const sig = crypto.createHmac('sha256', secret).update(`${callId}:${ts}`).digest('hex');
    u.searchParams.set('sig', sig);
  }
  return u.toString();
}

function verifyTwimlQuerySig(req) {
  const urlObj = new URL(req.url || '/', 'https://localhost');
  const sig = String(urlObj.searchParams.get('sig') || '').trim();
  if (!sig) return false;
  const secrets = getTwilioSigningSecrets();
  if (!secrets.length) return false;
  const callId = String(urlObj.searchParams.get('callId') || '').trim();
  const ts = String(urlObj.searchParams.get('ts') || '').trim();
  const candidates = [
    callId && ts ? `${callId}:${ts}` : '',
    callId,
    ts ? `twiml:${ts}` : '',
    'twiml'
  ].filter(Boolean);
  for (const sec of secrets) {
    for (const msg of candidates) {
      const hex = crypto.createHmac('sha256', sec).update(msg).digest('hex');
      const b64u = crypto.createHmac('sha256', sec).update(msg).digest('base64url');
      if (timingSafeEqualStr(sig, hex) || timingSafeEqualStr(sig, b64u)) return true;
    }
  }
  return false;
}

function verifyTwilioSignature(req, body) {
  const authToken = String(process.env.TWILIO_AUTH_TOKEN || '').trim();
  if (!authToken) {
    return { verified: verifyTwimlQuerySig(req), configured: false };
  }
  const sig = String(req.headers?.['x-twilio-signature'] || req.headers?.get?.('x-twilio-signature') || '').trim();
  if (!sig) return { verified: false, configured: true };
  const proto = String(req.headers?.['x-forwarded-proto'] || 'https').split(',')[0].trim().toLowerCase();
  const host = String(req.headers?.host || 'localhost').split(',')[0].trim();
  const fullUrl = `${proto === 'http' ? 'http' : 'https'}://${host}${req.url || '/'}`;
  let dataToSign = fullUrl;
  const method = String(req.method || 'GET').toUpperCase();
  if (method === 'POST') {
    let params = null;
    const ct = String(req.headers?.['content-type'] || '').toLowerCase();
    if (Buffer.isBuffer(body) && ct.includes('application/x-www-form-urlencoded')) {
      params = Object.fromEntries(new URLSearchParams(body.toString('utf8')).entries());
    } else if (typeof body === 'string' && ct.includes('application/x-www-form-urlencoded')) {
      params = Object.fromEntries(new URLSearchParams(body).entries());
    } else if (body && typeof body === 'object' && !Buffer.isBuffer(body) && !Array.isArray(body) && !ct.includes('application/json')) {
      params = body;
    }
    if (params) {
      for (const k of Object.keys(params).sort()) {
        dataToSign += k + String(params[k] ?? '');
      }
    }
  }
  const expected = crypto.createHmac('sha1', authToken).update(dataToSign, 'utf8').digest('base64');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return { verified: false, configured: true };
  return { verified: crypto.timingSafeEqual(a, b), configured: true };
}
import { issueConfirmationToken, verifyAndConsumeConfirmationToken } from '../../lib/jarvis/security-guardrails.js';

function normalizePhoneNumber(raw) {
  const digits = String(raw || '').replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('+')) return digits;
  if (digits.length === 10 && /^[6-9]/.test(digits)) return '+91' + digits;
  if (digits.length === 11 && digits.startsWith('0')) return '+91' + digits.slice(1);
  if (digits.length === 12 && digits.startsWith('91')) return '+' + digits;
  return '+' + digits;
}

async function appendCallTranscript(callId, entry) {
  const key = `call_tx:${callId}`;
  const rec = (await kvGetJson(key, { callId, lines: [], updatedAt: Date.now() })) || { callId, lines: [], updatedAt: Date.now() };
  rec.lines.push(entry);
  if (rec.lines.length > 80) rec.lines = rec.lines.slice(-80);
  rec.updatedAt = Date.now();
  await kvSetJson(key, rec, 86400 * 7);
  return rec;
}

async function appendCopilotBuffer(userId, line) {
  const safeId = String(userId || 'owner').replace(/[^a-zA-Z0-9._:@-]/g, '_').slice(0, 64);
  const key = `copilot_buf:${safeId}`;
  const buf = (await kvGetJson(key, [])) || [];
  buf.push(String(line || '').slice(0, 300));
  const trimmed = buf.slice(-6);
  await kvSetJson(key, trimmed, 3600);
  return trimmed;
}

function isFillerSpeech(text) {
  const clean = String(text || '').toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  if (clean.length < 10) return true;
  return /^(okay|ok|yeah|yes|no|hmm|uh|um|right|sure|got it|hello|hi|bye|thank you|thanks|haan|accha|theek hai)$/.test(clean);
}

async function transcribeWavWithFallback(wavBase64) {
  const groqKey = String(process.env.GROQ_API_KEY || process.env.GROQ_API_KEY_2 || '').trim();
  if (groqKey) {
    try {
      const wavBuf = Buffer.from(wavBase64, 'base64');
      const form = new FormData();
      form.append('file', new Blob([wavBuf], { type: 'audio/wav' }), 'utterance.wav');
      form.append('model', 'whisper-large-v3-turbo');
      form.append('response_format', 'json');
      const sttResp = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${groqKey}` },
        body: form,
        signal: AbortSignal.timeout(8000)
      });
      if (sttResp.ok) {
        const sttJson = await sttResp.json();
        const text = String(sttJson?.text || '').trim();
        if (text) return text;
      }
    } catch { /* fall through to Gemini audio fallback */ }
  }

  // Fallback: Gemini 2.5 Flash native audio transcription
  const geminiKey = String(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY_1 || '').trim();
  if (geminiKey) {
    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              role: 'user',
              parts: [
                { text: 'Transcribe this audio verbatim. Output ONLY the transcript text with no commentary.' },
                { inlineData: { mimeType: 'audio/wav', data: wavBase64 } }
              ]
            }],
            generationConfig: { temperature: 0.0, maxOutputTokens: 120 }
          }),
          signal: AbortSignal.timeout(9000)
        }
      );
      if (resp.ok) {
        const data = await resp.json();
        return (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
      }
    } catch {}
  }
  return '';
}

export default async function handler(req, res) {
  const urlObj = new URL(req.url || '/', 'https://localhost');
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const action = String(body.action || urlObj.searchParams.get('action') || 'status').toLowerCase();
  const agoraCreds = getAgoraCredentials();
  const vaultStatus = getVaultPublicStatus();

  // 1. Status — Agora Full-Duplex + ElevenLabs Flash v2.5 primary
  if (action === 'status') {
    return res.status(200).json({
      ok: true,
      configured: agoraCreds.configured,
      provider: 'agora_convo_rtc',
      agoraConfigured: agoraCreds.configured,
      elevenLabsConfigured: vaultStatus.elevenLabsConfigured,
      upstashPersistentTranscripts: vaultStatus.upstashConfigured,
      twilioStreamUrl: String(process.env.ARIX_TWILIO_STREAM_URL || 'wss://arix-jarvis-realtime.fly.dev/twilio-stream'),
      modes: ['agora_autonomous_delegate', 'twilio_media_streams', 'live_earbud_copilot', 'agora_rtc_bridge', 'end_call_summary']
    });
  }

  // 1b. Real-Time Twilio Media Streams TwiML
  if (action === 'twiml' || action === 'twilio_stream_twiml') {
    const twilioSig = verifyTwilioSignature(req, req.body);
    if (!twilioSig.verified) {
      return res.status(403).json({ ok: false, error: 'Invalid or missing X-Twilio-Signature.' });
    }
    const baseStreamUrl = String(process.env.ARIX_TWILIO_STREAM_URL || 'wss://arix-jarvis-realtime.fly.dev/twilio-stream');
    const esc = (s) => String(s || '').replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
    const rawCallId = String(body.callId || urlObj.searchParams.get('callId') || `tw_${Date.now()}`).trim();
    const streamTs = String(Math.floor(Date.now() / 1000));
    let signedStreamUrl = baseStreamUrl;
    try {
      const sUrl = new URL(baseStreamUrl);
      sUrl.searchParams.set('callId', rawCallId);
      sUrl.searchParams.set('ts', streamTs);
      const streamSecret = getStreamSigningSecret();
      if (streamSecret) {
        const streamSig = crypto.createHmac('sha256', streamSecret).update(`${rawCallId}:${streamTs}`).digest('hex');
        sUrl.searchParams.set('sig', streamSig);
      }
      signedStreamUrl = sUrl.toString();
    } catch { /* fallback to baseStreamUrl */ }
    const callId = esc(rawCallId);
    const contact = esc(body.contact || urlObj.searchParams.get('contact') || 'Recipient');
    const ownerName = esc(body.ownerName || urlObj.searchParams.get('ownerName') || 'Sir');
    const objective = esc(body.objective || urlObj.searchParams.get('objective') || 'Assist on behalf of owner');
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<Response>\n  <Connect>\n    <Stream url="${esc(signedStreamUrl)}">\n      <Parameter name="callId" value="${callId}" />\n      <Parameter name="contact" value="${contact}" />\n      <Parameter name="ownerName" value="${ownerName}" />\n      <Parameter name="objective" value="${objective}" />\n    </Stream>\n  </Connect>\n</Response>`;
    res.setHeader('Content-Type', 'text/xml; charset=utf-8');
    return res.status(200).send(xml);
  }

  // Enforce session/device auth on all stateful or privileged call/copilot actions
  let auth = resolveAuthenticatedUserId(req, body.userId || urlObj.searchParams.get('userId') || 'owner', 'owner');
  if (!auth.ok && auth.source !== 'invalid_bearer' && auth.source !== 'invalid_admin') {
    try {
      const sess = await authenticateArixSession(toAuthReq(req));
      if (sess?.authenticated && (sess.user?.id || sess.user?.uid)) {
        auth = { ok: true, authenticated: true, source: 'arix_session', deviceId: auth.deviceId || '', userId: sanitizeUserId(sess.user.id || sess.user.uid, 'owner') };
      }
    } catch { /* ignore */ }
  }
  if (!auth.ok) {
    return res.status(401).json({ ok: false, error: auth.error });
  }
  if (auth.authenticated) {
    const rev = await verifyAuthNotRevoked(auth);
    if (!rev.ok) {
      return res.status(401).json({ ok: false, error: rev.error || 'Device or session token has been revoked.' });
    }
  }
  const authedUserId = auth.userId;

  // 2a. V45: Direct PCM/WAV Audio Earbud Co-Pilot (Groq Whisper + Gemini Flash Fallback + 6-Turn Rolling Buffer + shouldWhisper)
  if (action === 'copilot_audio_cue') {
    const userId = authedUserId;
    const wavBase64 = String(body.wavBase64 || '').trim();
    const callContext = String(body.context || '').trim();
    if (!wavBase64) return res.status(400).json({ ok: false, error: 'wavBase64 is required.' });

    const liveTranscript = await transcribeWavWithFallback(wavBase64);
    if (!liveTranscript || isFillerSpeech(liveTranscript)) {
      return res.status(200).json({ ok: true, cue: '', transcript: liveTranscript, shouldWhisper: false });
    }

    const rollingTurns = await appendCopilotBuffer(userId, liveTranscript);
    const memSnap = await buildMemoryPromptSnapshot(userId, liveTranscript);
    try {
      const out = await callTier1Reflex({
        systemPrompt: 'You are Arix Live Earbud Co-Pilot whispering silently into the user ear during a live call or meeting. Output ONLY a 3 to 7 word tactical cue (exact number, fact, or suggested reply), OR output "SILENT" if no intervention is needed. Zero greetings, zero markdown.',
        messages: [{ role: 'user', content: `Recent conversation turns:\n${rollingTurns.join('\n')}\nContext: ${callContext}\nMemory: ${memSnap}` }],
        maxTokens: 32,
        temperature: 0.2
      });
      const rawCue = String(out.text || '').trim();
      const shouldWhisper = Boolean(rawCue && !/^silent$/i.test(rawCue));
      return res.status(200).json({
        ok: true,
        transcript: liveTranscript,
        cue: shouldWhisper ? formatForVoice(rawCue) : '',
        shouldWhisper,
        rollingTurns: rollingTurns.length,
        provider: out.provider
      });
    } catch {
      return res.status(200).json({ ok: true, transcript: liveTranscript, cue: '', shouldWhisper: false });
    }
  }

  // 2. Innovation #4: Live Earbud Co-Pilot Mode (Text transcript + 6-Turn Rolling Buffer)
  if (action === 'copilot_cue') {
    const userId = authedUserId;
    const liveTranscript = String(body.transcript || '').trim();
    const callContext = String(body.context || '').trim();
    if (!liveTranscript) return res.status(400).json({ ok: false, error: 'transcript is required.' });
    if (isFillerSpeech(liveTranscript)) {
      return res.status(200).json({ ok: true, cue: '', shouldWhisper: false });
    }
    const rollingTurns = await appendCopilotBuffer(userId, liveTranscript);
    const memSnap = await buildMemoryPromptSnapshot(userId, liveTranscript);
    try {
      const out = await callTier1Reflex({
        systemPrompt: 'You are Arix Live Earbud Co-Pilot whispering silently into the user ear during a live call or meeting. Output ONLY a 3 to 7 word tactical cue (exact number, fact, or suggested reply), OR output "SILENT" if no cue is needed. Zero greetings, zero markdown.',
        messages: [{ role: 'user', content: `Recent turns:\n${rollingTurns.join('\n')}\nContext: ${callContext}\nMemory: ${memSnap}` }],
        maxTokens: 32,
        temperature: 0.2
      });
      const rawCue = String(out.text || '').trim();
      const shouldWhisper = Boolean(rawCue && !/^silent$/i.test(rawCue));
      return res.status(200).json({
        ok: true,
        cue: shouldWhisper ? formatForVoice(rawCue) : '',
        shouldWhisper,
        provider: out.provider,
        ttsEngine: 'elevenlabs_flash_v2_5',
        latencyTier: 1
      });
    } catch {
      return res.status(200).json({ ok: true, cue: 'Hold steady and confirm details.', shouldWhisper: true, fallback: true });
    }
  }

  // 3. Agora Full-Duplex Bridge & Autonomous Dial
  if (action === 'dial' || action === 'agora_bridge') {
    if (!agoraCreds.configured) {
      return res.status(503).json({ ok: false, error: 'Agora credentials not configured.' });
    }
    const toNumber = normalizePhoneNumber(body.phoneNumber || body.to || '');
    const contact = String(body.contact || 'Recipient').slice(0, 60);
    const ownerName = String(body.ownerName || 'Sir').slice(0, 50);
    const objective = String(body.exactUserPrompt || body.brief || body.objective || '').slice(0, 500);
    const requestedChannel = body.channelName ? String(body.channelName).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) : '';
    if (requestedChannel) {
      const chOwnerRec = await kvGetJson(`agora_ch_owner:${requestedChannel}`, null);
      if (chOwnerRec && chOwnerRec.userId && chOwnerRec.userId !== authedUserId) {
        return res.status(403).json({ ok: false, error: 'Forbidden: channel belongs to another user.' });
      }
    }
    const callConfirmPayload = { to: toNumber, contact, ownerName, objective, channelName: requestedChannel };
    const confirmCheck = await verifyAndConsumeConfirmationToken(
      body.confirmationToken,
      'pstn_call',
      callConfirmPayload,
      { userId: authedUserId }
    );
    if (!confirmCheck.valid) {
      return res.status(403).json({
        ok: false,
        requiresConfirmation: true,
        confirmationToken: issueConfirmationToken('pstn_call', callConfirmPayload, 180, { userId: authedUserId }),
        error: 'Tier 2 biometric/user confirmation required before placing an autonomous call.'
      });
    }
    const callId = `agora_call_${crypto.randomBytes(5).toString('hex')}`;
    const channelName = requestedChannel || callId;
    await kvSetJson(`agora_ch_owner:${channelName}`, { userId: authedUserId, createdAt: Date.now() }, 86400);
    const uid = Number.isFinite(Number(body.uid)) ? Number(body.uid) : crypto.randomInt(1000, 99999);
    const agentUid = 99002;

    const userToken = buildSealedRtcAndRtmToken({ channelName, uid, rtmUserId: `caller_${uid}`, role: RtcRole.PUBLISHER, expireSeconds: 3600 });
    const agentToken = buildSealedRtcAndRtmToken({ channelName, uid: agentUid, rtmUserId: `arix_delegate_${agentUid}`, role: RtcRole.PUBLISHER, expireSeconds: 3600 });

    const env = globalThis.process?.env || {};
    let managedAgentId = null;
    if (env.AGORA_CUSTOMER_ID && env.AGORA_CUSTOMER_SECRET && env.GROQ_API_KEY) {
      try {
        const authHdr = 'Basic ' + Buffer.from(`${env.AGORA_CUSTOMER_ID}:${env.AGORA_CUSTOMER_SECRET}`).toString('base64');
        const joinResp = await fetch(`https://api.agora.io/api/conversational-ai-agent/v2/projects/${encodeURIComponent(resolveAgoraAppId())}/join`, {
          method: 'POST',
          headers: { Authorization: authHdr, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: callId,
            properties: {
              channel: channelName,
              token: agentToken,
              agent_rtc_uid: String(agentUid),
              remote_rtc_uids: ['*'],
              llm: {
                url: 'https://api.groq.com/openai/v1/chat/completions',
                api_key: env.GROQ_API_KEY,
                system_messages: [{
                  role: 'system',
                  content: `You are Arix, a warm human-sounding AI assistant on a live voice call for ${ownerName} speaking with ${contact}. Objective: "${objective}". Keep turns 1-2 crisp sentences.`
                }],
                greeting_message: `Hello ${contact}, I am Arix calling on behalf of ${ownerName}.`,
                params: { model: 'llama-3.1-8b-instant', temperature: 0.4 }
              },
              tts: {
                vendor: 'elevenlabs',
                params: {
                  key: resolveElevenLabsApiKey(),
                  model_id: 'eleven_flash_v2_5',
                  voice_id: String(env.ELEVENLABS_VOICE_ID || 'nPczCjzI2devNBz1zQrb')
                }
              },
              asr: { language: 'en-US' }
            }
          }),
          signal: AbortSignal.timeout(12_000)
        });
        const jData = await joinResp.json().catch(() => ({}));
        if (joinResp.ok && jData.agent_id) managedAgentId = jData.agent_id;
      } catch {}
    }

    await kvSetJson(`call_meta:${callId}`, {
      callId,
      userId: authedUserId,
      channelName,
      contact,
      to: toNumber,
      ownerName,
      objective,
      managedAgentId,
      createdAt: new Date().toISOString()
    }, 86400 * 7);

    await appendCallTranscript(callId, `System: Agora Full-Duplex call opened for ${contact}${toNumber ? ` (${toNumber})` : ''}.`);

    return res.status(200).json({
      ok: true,
      configured: true,
      provider: 'agora_convo_rtc',
      callSid: callId,
      appId: agoraCreds.appId,
      channelName,
      uid,
      token: userToken,
      agentUid,
      managedAgentId,
      to: toNumber,
      ttsEndpoint: '/api/agora-rtc?action=tts',
      status: 'connected_full_duplex'
    });
  }

  // 4. Real-time low-latency call turn
  if (action === 'turn') {
    const callId = String(body.callSid || body.callId || 'default_call');
    const calleeSpeech = String(body.speech || body.transcript || '').trim();
    const meta = (await kvGetJson(`call_meta:${callId}`, {})) || {};
    if (!meta || !meta.userId || meta.userId !== authedUserId) {
      return res.status(403).json({ ok: false, error: 'Forbidden: call belongs to another user.' });
    }
    const contact = String(body.contact || meta.contact || 'Recipient');
    const ownerName = String(body.ownerName || meta.ownerName || 'Sir');
    const objective = String(body.objective || meta.objective || '');

    if (calleeSpeech) {
      await appendCallTranscript(callId, `${contact}: ${calleeSpeech}`);
    }
    const tx = (await kvGetJson(`call_tx:${callId}`, { lines: [] })) || { lines: [] };

    const out = await callTier1Reflex({
      systemPrompt: `You are Arix, a calm human-sounding AI assistant on a live voice call for ${ownerName} with ${contact}. Objective: "${objective}". Reply in 1-2 crisp natural spoken sentences (no markdown). Append [END_CALL] only on mutual goodbye.`,
      messages: [{ role: 'user', content: `Call transcript:\n${tx.lines.slice(-14).join('\n')}\n\nRespond naturally now.` }],
      maxTokens: 120,
      temperature: 0.4
    });

    const shouldEnd = out.text.includes('[END_CALL]');
    const spoken = formatForVoice(out.text.replace(/\[END_CALL\]/g, '').trim());
    await appendCallTranscript(callId, `Arix: ${spoken}`);

    return res.status(200).json({
      ok: true,
      callSid: callId,
      spokenText: spoken,
      shouldEnd,
      provider: out.provider,
      ttsEngine: 'elevenlabs_flash_v2_5'
    });
  }

  // 4b. V45: End Call -> Summarize Call Transcript into Episodic Memory + Commitments
  if (action === 'end_call') {
    const callId = String(body.callSid || body.callId || '');
    const meta = callId ? ((await kvGetJson(`call_meta:${callId}`, {})) || {}) : {};
    if (!meta || !meta.userId || meta.userId !== authedUserId) {
      return res.status(403).json({ ok: false, error: 'Forbidden: call belongs to another user.' });
    }
    const userId = authedUserId;
    const tx = callId ? ((await kvGetJson(`call_tx:${callId}`, { lines: [] })) || { lines: [] }) : { lines: [] };
    const fullText = (tx.lines || []).join('\n').slice(0, 4000);
    let summary = `Call with ${meta.contact || 'contact'} completed.`;
    if (fullText.length > 25) {
      try {
        const out = await callTier2Core({
          systemPrompt: 'Summarize this phone call in 2 crisp sentences covering outcome, agreements, and any follow-up action items. No markdown.',
          messages: [{ role: 'user', content: fullText }],
          maxTokens: 160,
          temperature: 0.2
        });
        summary = formatForVoice(out.text);
      } catch {}
    }
    await addEpisodicEvent(userId, {
      kind: 'phone_call',
      title: `Call with ${meta.contact || 'Contact'}`,
      content: summary,
      tags: ['call', 'summary'],
      entities: [meta.contact].filter(Boolean)
    });
    await autoExtractAndStoreFacts(userId, summary).catch(() => {});
    return res.status(200).json({ ok: true, callSid: callId, summary, savedToMemory: true });
  }

  // 5. Persistent Call Transcript Lookup
  if (action === 'transcript') {
    const callSid = String(body.callSid || urlObj.searchParams.get('callSid') || '');
    if (callSid) {
      const meta = (await kvGetJson(`call_meta:${callSid}`, null)) || null;
      if (!meta || !meta.userId || meta.userId !== authedUserId) {
        return res.status(403).json({ ok: false, error: 'Forbidden: transcript belongs to another user.' });
      }
    }
    const rec = callSid ? await kvGetJson(`call_tx:${callSid}`, null) : null;
    return res.status(200).json({ ok: Boolean(rec), transcript: rec });
  }

  return res.status(400).json({ ok: false, error: `Unsupported pstn-call action: ${action}` });
}
