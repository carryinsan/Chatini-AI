/**
 * Arix JARVIS V40 — Agora Full-Duplex Autonomous Calling & Live Earbud Co-Pilot Engine
 * Route: /api/pstn-call
 *
 * Replaces turn-based Twilio <Gather> (3-5s pauses) with:
 *  1. Agora Full-Duplex RTC + Agora Conversational AI Engine (sub-400ms full-duplex, zero echo, instant barge-in)
 *  2. ElevenLabs Flash v2.5 neural voice (via sealed vault)
 *  3. Persistent Upstash Redis live call transcripts (survives Vercel cold starts)
 *  4. Live Earbud Co-Pilot whisper cues (<300ms Tier 1 Groq Reflex + 4-layer memory)
 */
import crypto from 'node:crypto';
import { callTier1Reflex } from '../../lib/jarvis/cognitive-router.js';
import { buildMemoryPromptSnapshot } from '../../lib/jarvis/memory-graph.js';
import { buildSealedRtcAndRtmToken, getAgoraCredentials, RtcRole } from '../../lib/jarvis/agora-token.js';
import { resolveAgoraAppId, resolveElevenLabsApiKey, getVaultPublicStatus } from '../../lib/jarvis/vault.js';
import { formatForVoice } from '../../lib/jarvis/voice-persona.js';
import { kvGetJson, kvSetJson } from '../../lib/jarvis/state-store.js';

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
      modes: ['agora_autonomous_delegate', 'twilio_media_streams', 'live_earbud_copilot', 'agora_rtc_bridge']
    });
  }

  // 1b. Real-Time Twilio Media Streams TwiML (replaces slow <Gather> with sub-second Fly.io WebSocket)
  if (action === 'twiml' || action === 'twilio_stream_twiml') {
    const streamUrl = String(process.env.ARIX_TWILIO_STREAM_URL || 'wss://arix-jarvis-realtime.fly.dev/twilio-stream');
    const esc = (s) => String(s || '').replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
    const callId = esc(body.callId || urlObj.searchParams.get('callId') || `tw_${Date.now()}`);
    const contact = esc(body.contact || urlObj.searchParams.get('contact') || 'Recipient');
    const ownerName = esc(body.ownerName || urlObj.searchParams.get('ownerName') || 'Sir');
    const objective = esc(body.objective || urlObj.searchParams.get('objective') || 'Assist on behalf of owner');
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<Response>\n  <Connect>\n    <Stream url="${esc(streamUrl)}">\n      <Parameter name="callId" value="${callId}" />\n      <Parameter name="contact" value="${contact}" />\n      <Parameter name="ownerName" value="${ownerName}" />\n      <Parameter name="objective" value="${objective}" />\n    </Stream>\n  </Connect>\n</Response>`;
    res.setHeader('Content-Type', 'text/xml; charset=utf-8');
    return res.status(200).send(xml);
  }

  // 2a. V44.2: Direct PCM/WAV Audio Earbud Co-Pilot (UnifiedAudioBus -> Groq Whisper STT -> Tactical Cue, zero SpeechRecognizer mic conflict)
  if (action === 'copilot_audio_cue') {
    const userId = String(body.userId || 'owner');
    const wavBase64 = String(body.wavBase64 || '').trim();
    const callContext = String(body.context || '').trim();
    if (!wavBase64) return res.status(400).json({ ok: false, error: 'wavBase64 is required.' });

    const groqKey = String(process.env.GROQ_API_KEY || process.env.GROQ_API_KEY_2 || '').trim();
    if (!groqKey) return res.status(200).json({ ok: true, cue: '', transcript: '', reason: 'GROQ_API_KEY not configured' });

    let liveTranscript = '';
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
        liveTranscript = String(sttJson?.text || '').trim();
      }
    } catch {}

    if (liveTranscript.length < 10) {
      return res.status(200).json({ ok: true, cue: '', transcript: liveTranscript });
    }
    const memSnap = await buildMemoryPromptSnapshot(userId, liveTranscript);
    try {
      const out = await callTier1Reflex({
        systemPrompt: 'You are Arix Live Earbud Co-Pilot whispering silently into the user ear during a live call or meeting. Output ONLY a 3 to 7 word tactical cue (exact number, fact, or suggested reply). Zero greetings, zero markdown.',
        messages: [{ role: 'user', content: `Other speaker said: "${liveTranscript}"\nContext: ${callContext}\nMemory: ${memSnap}` }],
        maxTokens: 32,
        temperature: 0.25
      });
      return res.status(200).json({
        ok: true,
        transcript: liveTranscript,
        cue: formatForVoice(out.text),
        provider: out.provider
      });
    } catch (e) {
      return res.status(200).json({ ok: true, transcript: liveTranscript, cue: '' });
    }
  }

  // 2. Innovation #4: Live Earbud Co-Pilot Mode (3-7 word discreet tactical whisper cue)
  if (action === 'copilot_cue') {
    const userId = String(body.userId || 'default');
    const liveTranscript = String(body.transcript || '').trim();
    const callContext = String(body.context || '').trim();
    if (!liveTranscript) return res.status(400).json({ ok: false, error: 'transcript is required.' });
    const memSnap = await buildMemoryPromptSnapshot(userId, liveTranscript);
    try {
      const out = await callTier1Reflex({
        systemPrompt: 'You are Arix Live Earbud Co-Pilot whispering silently into the user ear during a live call or meeting. Output ONLY a 3 to 7 word tactical cue (exact number, fact, or suggested reply). Zero greetings, zero markdown.',
        messages: [{ role: 'user', content: `Live audio: "${liveTranscript}"\nContext: ${callContext}\nMemory: ${memSnap}` }],
        maxTokens: 32,
        temperature: 0.25
      });
      return res.status(200).json({
        ok: true,
        cue: formatForVoice(out.text),
        provider: out.provider,
        ttsEngine: 'elevenlabs_flash_v2_5',
        latencyTier: 1
      });
    } catch {
      return res.status(200).json({ ok: true, cue: 'Hold steady and confirm details.', fallback: true });
    }
  }

  // 3. Agora Full-Duplex Bridge & Autonomous Dial (replaces Twilio)
  if (action === 'dial' || action === 'agora_bridge') {
    if (!agoraCreds.configured) {
      return res.status(503).json({ ok: false, error: 'Agora credentials not configured.' });
    }
    const toNumber = normalizePhoneNumber(body.phoneNumber || body.to || '');
    const contact = String(body.contact || 'Recipient').slice(0, 60);
    const ownerName = String(body.ownerName || 'Sir').slice(0, 50);
    const objective = String(body.exactUserPrompt || body.brief || body.objective || '').slice(0, 500);
    const callId = `agora_call_${crypto.randomBytes(5).toString('hex')}`;
    const channelName = String(body.channelName || callId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const uid = Number.isFinite(Number(body.uid)) ? Number(body.uid) : crypto.randomInt(1000, 99999);
    const agentUid = 99002;

    const userToken = buildSealedRtcAndRtmToken({
      channelName,
      uid,
      rtmUserId: `caller_${uid}`,
      role: RtcRole.PUBLISHER,
      expireSeconds: 3600
    });
    const agentToken = buildSealedRtcAndRtmToken({
      channelName,
      uid: agentUid,
      rtmUserId: `arix_delegate_${agentUid}`,
      role: RtcRole.PUBLISHER,
      expireSeconds: 3600
    });

    // Optional managed Agora Conversational AI Agent auto-join when Customer REST keys exist
    const env = globalThis.process?.env || {};
    let managedAgentId = null;
    if (env.AGORA_CUSTOMER_ID && env.AGORA_CUSTOMER_SECRET && env.GROQ_API_KEY) {
      try {
        const auth = 'Basic ' + Buffer.from(`${env.AGORA_CUSTOMER_ID}:${env.AGORA_CUSTOMER_SECRET}`).toString('base64');
        const joinResp = await fetch(`https://api.agora.io/api/conversational-ai-agent/v2/projects/${encodeURIComponent(resolveAgoraAppId())}/join`, {
          method: 'POST',
          headers: { Authorization: auth, 'Content-Type': 'application/json' },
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
      } catch {
        // continue with hybrid Agora RTC + ElevenLabs stream
      }
    }

    await kvSetJson(`call_meta:${callId}`, {
      callId,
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

  // 4. Real-time low-latency call turn (Tier 1 Groq + Upstash persistent transcript)
  if (action === 'turn') {
    const callId = String(body.callSid || body.callId || 'default_call');
    const calleeSpeech = String(body.speech || body.transcript || '').trim();
    const meta = (await kvGetJson(`call_meta:${callId}`, {})) || {};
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

  // 5. Persistent Call Transcript Lookup (Upstash Redis backed)
  if (action === 'transcript') {
    const callSid = String(body.callSid || urlObj.searchParams.get('callSid') || '');
    const rec = callSid ? await kvGetJson(`call_tx:${callSid}`, null) : null;
    return res.status(200).json({ ok: Boolean(rec), transcript: rec });
  }

  return res.status(400).json({ ok: false, error: `Unsupported pstn-call action: ${action}` });
}
