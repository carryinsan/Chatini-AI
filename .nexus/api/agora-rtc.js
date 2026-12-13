/**
 * Arix JARVIS V40 — Pillar 1 & 7: Agora Full-Duplex RTC + Conversational AI Agent + ElevenLabs Flash v2.5
 * Route: /api/agora-rtc
 *
 * Actions:
 *  - GET  ?action=status        -> Verifies Agora, ElevenLabs Flash v2.5 & Upstash Redis readiness
 *  - POST { action: "token" }   -> Mints signed Agora AccessToken2 (007) RTC+RTM token
 *  - POST { action: "session" } -> Opens full-duplex JARVIS RTC channel + audio/neural TTS config
 *  - POST { action: "start_agent" } -> Joins an Agora Conversational AI Cloud Agent (or full-duplex RTC+ElevenLabs bridge) into the channel
 *  - POST { action: "stop_agent" }  -> Stops active Agora Conversational AI Cloud Agent
 *  - POST { action: "eot" }     -> Semantic End-of-Turn check (thinking pause vs done)
 *  - POST { action: "turn" }    -> Sub-400ms SSE streaming voice turn with barge-in + sentence chunking
 *  - POST { action: "tts" }     -> Ultra-low-latency ElevenLabs Flash v2.5 neural voice stream (raw pcm_24000 for Android AudioTrack or mp3 for Browser)
 */
import crypto from 'node:crypto';
import {
  buildSealedRtcAndRtmToken,
  getAgoraCredentials,
  RtcRole
} from '../../lib/jarvis/agora-token.js';
import {
  resolveAgoraAppId,
  resolveElevenLabsApiKey,
  getVaultPublicStatus
} from '../../lib/jarvis/vault.js';
import {
  selectCognitiveTier,
  streamCognitiveTurn
} from '../../lib/jarvis/cognitive-router.js';
import {
  applyBargeInToHistory,
  buildJarvisVoiceSystemPrompt,
  detectMoodAndUrgency,
  evaluateSemanticEndOfTurn,
  extractSpeakableSentences,
  formatForVoice
} from '../../lib/jarvis/voice-persona.js';
import {
  buildMemoryPromptSnapshot,
  addEpisodicEvent,
  matchProceduralSkill
} from '../../lib/jarvis/memory-graph.js';
import { inspectAndIsolateUntrustedText } from '../../lib/jarvis/security-guardrails.js';
import { kvSetJson, kvGetJson, kvDelete, getPersistenceMode } from '../../lib/jarvis/state-store.js';

// Default JARVIS-caliber calm male British/neutral voice ID on ElevenLabs (Brian / Adam / custom env override)
const DEFAULT_ELEVENLABS_VOICE_ID = 'nPczCjzI2devNBz1zQrb'; // Brian (deep, calm, articulate JARVIS tone)

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

export default async function handler(request) {
  const url = new URL(request.url);
  const queryAction = (url.searchParams.get('action') || '').toLowerCase();
  const creds = getAgoraCredentials();
  const vaultStatus = getVaultPublicStatus();

  if (request.method === 'GET') {
    return json({
      ok: true,
      engine: 'arix-jarvis-agora-rtc-v40',
      configured: creds.configured,
      appId: creds.appId,
      tokenVersion: '007-AccessToken2',
      elevenLabsConfigured: vaultStatus.elevenLabsConfigured,
      persistence: getPersistenceMode(),
      features: [
        'full_duplex_rtc',
        'agora_conversational_ai_agent',
        'elevenlabs_flash_v2_5_pcm24k',
        'rtm_signaling',
        'barge_in',
        'semantic_eot',
        'sse_sentence_streaming',
        'upstash_redis_persistent'
      ]
    });
  }

  if (request.method !== 'POST') {
    return json({ ok: false, error: 'Method not allowed.' }, 405);
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'Invalid JSON body.' }, 400);
  }

  const action = String(body.action || queryAction || 'token').toLowerCase();

  // 1. Mint Agora AccessToken2 (RTC + RTM)
  if (action === 'token' || action === 'session') {
    if (!creds.configured) {
      return json({ ok: false, error: 'Agora credentials not configured.' }, 503);
    }
    const userId = String(body.userId || 'owner').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'owner';
    const channelName = String(body.channelName || `arix_jarvis_${userId}_${crypto.randomBytes(3).toString('hex')}`)
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 64);
    const uid = Number.isFinite(Number(body.uid)) ? Math.max(0, Math.floor(Number(body.uid))) : crypto.randomInt(1000, 999999);
    const expireSeconds = Math.max(300, Math.min(86400, Number(body.expireSeconds || 3600)));
    const role = String(body.role || 'publisher').toLowerCase() === 'subscriber' ? RtcRole.SUBSCRIBER : RtcRole.PUBLISHER;

    const token = buildSealedRtcAndRtmToken({
      channelName,
      uid,
      rtmUserId: `${userId}_${uid}`,
      role,
      expireSeconds
    });

    return json({
      ok: true,
      appId: creds.appId,
      channelName,
      uid,
      rtmUserId: `${userId}_${uid}`,
      token,
      tokenVersion: '007',
      expiresAt: Math.floor(Date.now() / 1000) + expireSeconds,
      neuralTts: {
        provider: 'elevenlabs_flash_v2_5',
        configured: vaultStatus.elevenLabsConfigured,
        androidFormat: 'pcm_24000',
        webFormat: 'mp3_44100_128'
      },
      audioConfig: {
        sampleRate: 16000,
        playbackSampleRate: 24000,
        aec: true,
        ans: true,
        agc: true,
        bargeInCutoffMs: 40,
        codec: 'opus'
      }
    });
  }

  // 2. Join Agora Conversational AI Cloud Agent into the live RTC channel
  if (action === 'start_agent') {
    const channelName = String(body.channelName || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (!channelName) return json({ ok: false, error: 'channelName is required.' }, 400);
    const userId = String(body.userId || 'owner');
    const ownerName = String(body.ownerName || 'Sir');
    const agentUid = Number.isFinite(Number(body.agentUid)) ? Number(body.agentUid) : 99001;
    const remoteUserUid = String(body.userUid || '*');
    const appId = resolveAgoraAppId();
    const agentToken = buildSealedRtcAndRtmToken({
      channelName,
      uid: agentUid,
      rtmUserId: `arix_agent_${agentUid}`,
      role: RtcRole.PUBLISHER,
      expireSeconds: 3600
    });

    const env = globalThis.process?.env || {};
    const custId = String(env.AGORA_CUSTOMER_ID || '').trim();
    const custSecret = String(env.AGORA_CUSTOMER_SECRET || '').trim();
    const elKey = resolveElevenLabsApiKey();
    const groqKey = String(env.GROQ_API_KEY || '').trim();
    const memorySummary = await buildMemoryPromptSnapshot(userId, '');
    const sysPrompt = buildJarvisVoiceSystemPrompt({ ownerName, memorySummary, mode: 'voice' });

    // If Agora Customer REST credentials are configured, spawn the managed Agora Conversational AI cloud bot directly into the RTC room
    if (custId && custSecret && groqKey) {
      try {
        const auth = 'Basic ' + Buffer.from(`${custId}:${custSecret}`).toString('base64');
        const joinResp = await fetch(`https://api.agora.io/api/conversational-ai-agent/v2/projects/${encodeURIComponent(appId)}/join`, {
          method: 'POST',
          headers: {
            Authorization: auth,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            name: `arix_jarvis_${channelName}`,
            properties: {
              channel: channelName,
              token: agentToken,
              agent_rtc_uid: String(agentUid),
              remote_rtc_uids: [remoteUserUid],
              enable_string_uid: false,
              idle_timeout: 180,
              llm: {
                url: 'https://api.groq.com/openai/v1/chat/completions',
                api_key: groqKey,
                system_messages: [{ role: 'system', content: sysPrompt }],
                greeting_message: `Online and ready, ${ownerName}.`,
                failure_message: 'Hold on, reconnecting my neural core.',
                max_history: 16,
                params: { model: 'llama-3.1-8b-instant', temperature: 0.4 }
              },
              tts: {
                vendor: 'elevenlabs',
                params: {
                  key: elKey,
                  model_id: 'eleven_flash_v2_5',
                  voice_id: String(body.voiceId || env.ELEVENLABS_VOICE_ID || DEFAULT_ELEVENLABS_VOICE_ID)
                }
              },
              asr: { language: 'en-US' }
            }
          }),
          signal: AbortSignal.timeout(15_000)
        });
        const joinData = await joinResp.json().catch(() => ({}));
        if (joinResp.ok && joinData.agent_id) {
          await kvSetJson(`agora_agent:${channelName}`, {
            agentId: joinData.agent_id,
            channelName,
            agentUid,
            mode: 'agora_conversational_ai_managed',
            startedAt: new Date().toISOString()
          }, 7200);
          return json({
            ok: true,
            mode: 'agora_conversational_ai_managed',
            agentId: joinData.agent_id,
            channelName,
            agentUid
          });
        }
      } catch {
        // fall through to hybrid Agora RTC + ElevenLabs PCM streaming mode
      }
    }

    // Hybrid Full-Duplex Mode (works with ONLY App ID + App Certificate + Sealed ElevenLabs key, zero extra Agora REST keys needed)
    const hybridAgentId = `arix_rtc_agent_${crypto.randomBytes(4).toString('hex')}`;
    await kvSetJson(`agora_agent:${channelName}`, {
      agentId: hybridAgentId,
      channelName,
      agentUid,
      mode: 'agora_rtc_elevenlabs_stream',
      startedAt: new Date().toISOString()
    }, 7200);

    return json({
      ok: true,
      mode: 'agora_rtc_elevenlabs_stream',
      agentId: hybridAgentId,
      channelName,
      agentUid,
      agentToken,
      ttsEndpoint: '/api/agora-rtc?action=tts',
      turnEndpoint: '/api/agora-rtc?action=turn'
    });
  }

  // 3. Stop Agora Conversational AI Cloud Agent
  if (action === 'stop_agent') {
    const channelName = String(body.channelName || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const saved = channelName ? await kvGetJson(`agora_agent:${channelName}`, null) : null;
    const agentId = String(body.agentId || saved?.agentId || '');
    const env = globalThis.process?.env || {};
    const custId = String(env.AGORA_CUSTOMER_ID || '').trim();
    const custSecret = String(env.AGORA_CUSTOMER_SECRET || '').trim();
    if (agentId && custId && custSecret && saved?.mode === 'agora_conversational_ai_managed') {
      try {
        const appId = resolveAgoraAppId();
        const auth = 'Basic ' + Buffer.from(`${custId}:${custSecret}`).toString('base64');
        await fetch(`https://api.agora.io/api/conversational-ai-agent/v2/projects/${encodeURIComponent(appId)}/agents/${encodeURIComponent(agentId)}/leave`, {
          method: 'POST',
          headers: { Authorization: auth },
          signal: AbortSignal.timeout(8_000)
        });
      } catch {
        // ignore cleanup error
      }
    }
    if (channelName) await kvDelete(`agora_agent:${channelName}`);
    return json({ ok: true, stopped: true, agentId });
  }

  // 4. Semantic End-of-Turn check
  if (action === 'eot') {
    const res = evaluateSemanticEndOfTurn(body.transcript || '', Number(body.silenceMs || 600));
    return json({ ok: true, ...res });
  }

  // 5. Ultra-Low-Latency Neural TTS Audio Stream (ElevenLabs Flash v2.5 via Sealed Vault)
  if (action === 'tts') {
    const cleanText = formatForVoice(body.text || '');
    if (!cleanText) return json({ ok: false, error: 'text is required.' }, 400);
    const env = globalThis.process?.env || {};
    const prosody = String(body.prosody || 'warm');
    const requestedFormat = String(body.format || 'mp3_44100_128').toLowerCase();
    const isPcm = requestedFormat === 'pcm_24000' || requestedFormat === 'pcm';
    const outputFormat = isPcm ? 'pcm_24000' : 'mp3_44100_128';
    const elKey = resolveElevenLabsApiKey();

    if (elKey) {
      const voiceId = String(body.voiceId || env.ELEVENLABS_VOICE_ID || DEFAULT_ELEVENLABS_VOICE_ID);
      try {
        const elUrl = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream?output_format=${outputFormat}&optimize_streaming_latency=4`;
        const r = await fetch(elUrl, {
          method: 'POST',
          headers: {
            'xi-api-key': elKey,
            'Content-Type': 'application/json',
            Accept: isPcm ? 'application/octet-stream' : 'audio/mpeg'
          },
          body: JSON.stringify({
            text: cleanText,
            model_id: 'eleven_flash_v2_5',
            voice_settings: {
              stability: prosody === 'whisper' ? 0.78 : prosody === 'crisp' ? 0.56 : 0.48,
              similarity_boost: 0.80,
              style: prosody === 'crisp' ? 0.15 : 0.25,
              use_speaker_boost: true
            }
          }),
          signal: AbortSignal.timeout(15_000)
        });
        if (r.ok && r.body) {
          return new Response(r.body, {
            status: 200,
            headers: {
              'Content-Type': isPcm ? 'audio/pcm' : 'audio/mpeg',
              'X-Arix-Voice-Engine': 'elevenlabs-flash-v2.5',
              'X-Arix-Sample-Rate': isPcm ? '24000' : '44100',
              'Cache-Control': 'no-store'
            }
          });
        }
      } catch {
        // fall through to backup TTS
      }
    }

    // Secondary backup: OpenAI TTS-1 if configured
    if (env.OPENAI_API_KEY) {
      try {
        const r = await fetch('https://api.openai.com/v1/audio/speech', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.OPENAI_API_KEY}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'tts-1',
            voice: String(body.voice || 'onyx'),
            input: cleanText,
            response_format: isPcm ? 'pcm' : 'mp3',
            speed: prosody === 'crisp' ? 1.1 : prosody === 'whisper' ? 0.92 : 1.0
          }),
          signal: AbortSignal.timeout(15_000)
        });
        if (r.ok && r.body) {
          return new Response(r.body, {
            status: 200,
            headers: {
              'Content-Type': isPcm ? 'audio/pcm' : 'audio/mpeg',
              'X-Arix-Voice-Engine': 'openai-tts-1',
              'Cache-Control': 'no-store'
            }
          });
        }
      } catch {
        // fall through
      }
    }

    return json({
      ok: true,
      mode: 'client_fallback_tts',
      spokenText: cleanText,
      prosody: {
        style: prosody,
        pitch: prosody === 'whisper' ? 0.92 : 0.98,
        rate: prosody === 'crisp' ? 1.12 : prosody === 'whisper' ? 0.9 : 1.02
      }
    });
  }

  // 6. Sub-400ms Full-Duplex Streaming Voice Turn (SSE sentence-by-sentence)
  if (action === 'turn') {
    const userId = String(body.userId || 'default');
    const utterance = String(body.utterance || body.prompt || '').trim();
    if (!utterance) return json({ ok: false, error: 'utterance is required.' }, 400);

    const ownerName = String(body.ownerName || 'Sir');
    const context = body.context || {};
    const mode = String(body.mode || 'voice');
    const interruptedAtWord = Number(body.interruptedAtWord ?? -1);
    const interruptedAtChar = Number(body.interruptedAtChar ?? -1);

    const history = applyBargeInToHistory(
      Array.isArray(body.history) ? body.history.slice(-12) : [],
      interruptedAtWord,
      interruptedAtChar
    );

    const matchedSkill = await matchProceduralSkill(userId, utterance);
    const mood = detectMoodAndUrgency(utterance, context);
    const tier = selectCognitiveTier({ prompt: utterance, mode });
    const memorySummary = await buildMemoryPromptSnapshot(userId, utterance);

    let contextSummary = '';
    if (context && typeof context === 'object') {
      const safeCtx = { ...context };
      if (safeCtx.screenText) {
        const iso = inspectAndIsolateUntrustedText(safeCtx.screenText, 'android_screen');
        safeCtx.screenText = iso.isolated;
      }
      contextSummary = JSON.stringify(safeCtx).slice(0, 1800);
    }

    const systemPrompt = buildJarvisVoiceSystemPrompt({
      ownerName,
      mood,
      memorySummary,
      contextSummary,
      mode
    });

    const messages = [...history, { role: 'user', content: utterance }];
    const wantsStream = body.stream !== false;

    if (!wantsStream) {
      let full = '';
      for await (const chunk of streamCognitiveTurn({ tier, systemPrompt, messages, maxTokens: mode === 'copilot' ? 40 : 320 })) {
        full += chunk;
      }
      const spoken = formatForVoice(full, { maxSentences: mood.maxSpokenSentences });
      await addEpisodicEvent(userId, { kind: 'voice_turn', title: utterance.slice(0, 80), content: spoken });
      return json({
        ok: true,
        tier,
        mood,
        matchedSkill: matchedSkill ? { id: matchedSkill.id, name: matchedSkill.name, steps: matchedSkill.steps } : null,
        spokenText: spoken,
        rawText: full
      });
    }

    const encoder = new TextEncoder();
    const sse = new ReadableStream({
      async start(controller) {
        const emit = (event, data) => {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        };
        try {
          emit('meta', {
            tier,
            mood,
            neuralVoice: 'elevenlabs_flash_v2_5',
            matchedSkill: matchedSkill ? { id: matchedSkill.id, name: matchedSkill.name, steps: matchedSkill.steps } : null,
            startedAt: Date.now()
          });

          let sentenceBuf = '';
          let fullRaw = '';
          let sentenceIdx = 0;

          for await (const token of streamCognitiveTurn({
            tier,
            systemPrompt,
            messages,
            maxTokens: mode === 'copilot' ? 40 : 360
          })) {
            fullRaw += token;
            sentenceBuf += token;
            emit('token', { t: token });

            const { sentences, remaining } = extractSpeakableSentences(sentenceBuf);
            sentenceBuf = remaining;
            for (const s of sentences) {
              emit('sentence', { index: sentenceIdx++, text: s, prosody: mood.prosody });
            }
          }

          const tail = formatForVoice(sentenceBuf);
          if (tail) {
            emit('sentence', { index: sentenceIdx++, text: tail, prosody: mood.prosody });
          }

          const finalSpoken = formatForVoice(fullRaw);
          await addEpisodicEvent(userId, { kind: 'voice_turn', title: utterance.slice(0, 80), content: finalSpoken });
          emit('done', { spokenText: finalSpoken, tier, sentenceCount: sentenceIdx });
        } catch (err) {
          emit('error', { error: err?.message || 'Voice stream failed.' });
        } finally {
          controller.close();
        }
      }
    });

    return new Response(sse, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive'
      }
    });
  }

  return json({ ok: false, error: `Unknown agora-rtc action: ${action}` }, 400);
}
