/**
 * Arix Klyq — Cloud PSTN Two-Way AI Voice Call Engine (.nexus/api/pstn-call.js)
 *
 * Solves Android's hardware Acoustic Echo Cancellation (AEC) & VOICE_UPLINK block:
 * Instead of playing TTS out of a phone speaker into its own echo-canceled mic,
 * this endpoint places a real cellular/PSTN call via Twilio (with Indian +91
 * normalization, carrier pickup detection, Google Neural2 EN/HI/GU voices,
 * real-time <Gather input="speech"> two-way listening, and Gemini Flash replies).
 *
 * Required Vercel Environment Variables to activate Cloud PSTN:
 *   - TWILIO_ACCOUNT_SID
 *   - TWILIO_AUTH_TOKEN
 *   - TWILIO_PHONE_NUMBER  (E.164 format, e.g. +1XXXXXXXXXX or verified India number)
 *   - GEMINI_API_KEY       (already configured for ArixAI)
 */

const LIVE_TRANSCRIPTS = new Map();

function xmlEscape(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function normalizePhoneNumber(raw) {
  const digits = String(raw || '').replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('+')) return digits;
  if (digits.length === 10 && /^[6-9]/.test(digits)) return '+91' + digits;
  if (digits.length === 11 && digits.startsWith('0')) return '+91' + digits.slice(1);
  if (digits.length === 12 && digits.startsWith('91')) return '+' + digits;
  return '+' + digits;
}

function encodeState(obj) {
  try {
    return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
  } catch {
    return '';
  }
}

function decodeState(str) {
  try {
    if (!str) return {};
    return JSON.parse(Buffer.from(String(str), 'base64url').toString('utf8')) || {};
  } catch {
    return {};
  }
}

function pickTwilioVoice(lang) {
  const l = String(lang || 'en').toLowerCase();
  if (l.startsWith('hi')) return { voice: 'Google.hi-IN-Neural2-A', lang: 'hi-IN' };
  if (l.startsWith('gu')) return { voice: 'Google.gu-IN-Standard-A', lang: 'gu-IN' };
  return { voice: 'Google.en-IN-Neural2-A', lang: 'en-IN' };
}

async function generateGeminiReply({ contact, exactUserPrompt, ownerName, history, stage }) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
  const ownerRef = ownerName || 'my user';
  const fallback = stage === 'opening'
    ? `Hello ${contact || ''}, I am Arix, an AI assistant calling on behalf of ${ownerRef}. ${exactUserPrompt || ''}`.trim()
    : `Got it, thank you for letting me know. Is there anything else I should pass on to ${ownerRef}?`;

  if (!apiKey) return fallback;

  const sys = `You are Arix, a warm, natural, human-sounding AI assistant on a live phone call on behalf of ${ownerRef}.
Recipient: ${contact || 'the person on the line'}.
STRICT USER REQUEST (follow ONLY this, never invent unrelated names or topics):
"${exactUserPrompt}"

Rules:
- Keep every spoken turn natural, polite, and concise (1-3 spoken sentences, no markdown or emojis).
- Match the language the other person speaks (English, Hindi, Gujarati, Hinglish).
- Answer counter-questions clearly and ask brief clarifying questions if needed.
- Append [END_CALL] ONLY after the goal is complete AND the other person clearly says goodbye.`;

  const histText = (history || [])
    .slice(-16)
    .map((h) => `${h.role === 'assistant' ? 'Arix' : (contact || 'Recipient')}: ${h.content}`)
    .join('\n');

  const prompt = stage === 'opening'
    ? `The recipient just picked up the phone. Greet them warmly, introduce yourself briefly as Arix calling for ${ownerRef}, and naturally state/ask the user's exact request.`
    : `Transcript so far:\n${histText}\n\nRespond naturally to the recipient's exact last statement. Append [END_CALL] ONLY on a genuine mutual goodbye.`;

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sys }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.45, maxOutputTokens: 180 }
      })
    });
    if (resp.ok) {
      const data = await resp.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (text.trim()) return text.trim();
    }
  } catch (_) {}
  return fallback;
}

function getBaseUrl(req) {
  const proto = (req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  return `${proto}://${host}`;
}

export default async function handler(req, res) {
  const sid = process.env.TWILIO_ACCOUNT_SID || '';
  const token = process.env.TWILIO_AUTH_TOKEN || '';
  const fromNum = process.env.TWILIO_PHONE_NUMBER || '';
  const isTwilioConfigured = Boolean(sid && token && fromNum);

  const urlObj = new URL(req.url || '/', 'https://localhost');
  const mode = urlObj.searchParams.get('mode') || '';

  // 1. Twilio Webhook: Start of answered call (exact carrier pickup!)
  if (mode === 'twiml_start' || mode === 'twiml_turn') {
    const state = decodeState(urlObj.searchParams.get('state') || '');
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const callSid = String(body.CallSid || urlObj.searchParams.get('callSid') || 'call_' + Date.now());
    const speechResult = String(body.SpeechResult || '').trim();
    const { voice, lang } = pickTwilioVoice(state.language);

    const history = Array.isArray(state.history) ? state.history.slice(-12) : [];
    if (mode === 'twiml_turn' && speechResult) {
      history.push({ role: 'user', content: speechResult });
    }

    const aiRaw = await generateGeminiReply({
      contact: state.contact,
      exactUserPrompt: state.exactUserPrompt || state.brief,
      ownerName: state.ownerName,
      history,
      stage: mode === 'twiml_start' ? 'opening' : 'reply'
    });

    const shouldEnd = aiRaw.includes('[END_CALL]') || history.length >= 24;
    const spoken = aiRaw.replace(/\[END_CALL\]/g, '').replace(/\s+/g, ' ').trim();
    history.push({ role: 'assistant', content: spoken });

    LIVE_TRANSCRIPTS.set(callSid, {
      contact: state.contact,
      lines: history.map((h) => `${h.role === 'assistant' ? 'Arix' : (state.contact || 'Recipient')}: ${h.content}`),
      updatedAt: Date.now()
    });

    const nextState = encodeState({
      contact: state.contact,
      exactUserPrompt: state.exactUserPrompt || state.brief,
      ownerName: state.ownerName,
      language: state.language,
      history: history.slice(-10)
    });
    const turnUrl = `${getBaseUrl(req)}/api/pstn-call?mode=twiml_turn&state=${encodeURIComponent(nextState)}`;

    const twiml = shouldEnd
      ? `<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="${voice}" language="${lang}">${xmlEscape(spoken)}</Say><Pause length="1"/><Hangup/></Response>`
      : `<?xml version="1.0" encoding="UTF-8"?><Response><Gather input="speech" language="${lang}" speechTimeout="auto" timeout="10" action="${xmlEscape(turnUrl)}" method="POST"><Say voice="${voice}" language="${lang}">${xmlEscape(spoken)}</Say></Gather><Say voice="${voice}" language="${lang}">Hello, are you still there?</Say><Redirect method="POST">${xmlEscape(turnUrl)}</Redirect></Response>`;

    res.setHeader('Content-Type', 'text/xml; charset=utf-8');
    return res.status(200).send(twiml);
  }

  // 2. JSON API actions: status, dial, transcript
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const action = String(body.action || urlObj.searchParams.get('action') || 'status').toLowerCase();

  if (action === 'status') {
    return res.status(200).json({
      ok: true,
      configured: isTwilioConfigured,
      provider: isTwilioConfigured ? 'twilio' : 'none'
    });
  }

  if (action === 'transcript') {
    const callSid = String(body.callSid || urlObj.searchParams.get('callSid') || '');
    const rec = LIVE_TRANSCRIPTS.get(callSid) || null;
    return res.status(200).json({ ok: Boolean(rec), transcript: rec });
  }

  if (action === 'dial') {
    if (!isTwilioConfigured) {
      return res.status(200).json({
        ok: false,
        configured: false,
        reason: 'cloud_pstn_not_configured'
      });
    }
    const toNumber = normalizePhoneNumber(body.phoneNumber || body.to || '');
    if (!toNumber || toNumber.length < 10) {
      return res.status(400).json({ ok: false, error: 'Valid phone number required for Cloud PSTN call.' });
    }

    const initState = encodeState({
      contact: String(body.contact || 'Recipient').slice(0, 60),
      exactUserPrompt: String(body.exactUserPrompt || body.brief || '').slice(0, 420),
      ownerName: String(body.ownerName || '').slice(0, 50),
      language: String(body.language || 'en'),
      history: []
    });
    const webhookUrl = `${getBaseUrl(req)}/api/pstn-call?mode=twiml_start&state=${encodeURIComponent(initState)}`;

    const form = new URLSearchParams();
    form.set('To', toNumber);
    form.set('From', fromNum);
    form.set('Url', webhookUrl);
    form.set('Method', 'POST');

    const authHeader = 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64');
    const twResp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Calls.json`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: form.toString()
    });
    const twData = await twResp.json().catch(() => ({}));
    if (!twResp.ok) {
      return res.status(502).json({
        ok: false,
        configured: true,
        error: twData?.message || `Twilio call failed (${twResp.status})`
      });
    }

    return res.status(200).json({
      ok: true,
      configured: true,
      provider: 'twilio',
      callSid: twData.sid,
      to: toNumber,
      status: twData.status || 'queued'
    });
  }

  return res.status(400).json({ ok: false, error: 'Unsupported action' });
}
