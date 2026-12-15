/**
 * Arix JARVIS V45 — Pillar 1 & 7: Agora Full-Duplex RTC + Multimodal SSE Voice Turns + Neural TTS
 * Route: /api/agora-rtc
 *
 * V45 Fixes & Upgrades:
 *  - Extracts `screenScreenshotBase64` BEFORE JSON.stringify in `action=turn` and forwards to `streamCognitiveTurn`
 *    (forcing Tier 2 Gemini multimodal vision when a screenshot is attached)
 *  - Reads BOTH `completeScreenText` (up to 3000 chars, prompt-injection isolated) and `screenText`
 *  - Adds authenticated userId resolution via `auth-guard.js` + auto fact/commitment extraction
 *  - Keeps ElevenLabs Flash v2.5 -> OpenAI TTS-1 -> Free Edge Neural TTS / Client Fallback chain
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
  updateWorkingMemory,
  matchProceduralSkill,
  autoExtractAndStoreFacts
} from '../../lib/jarvis/memory-graph.js';
import { inspectAndIsolateUntrustedText } from '../../lib/jarvis/security-guardrails.js';
import { kvSetJson, kvGetJson, kvDelete, getPersistenceMode } from '../../lib/jarvis/state-store.js';
import { resolveAuthenticatedUserId, sanitizeUserId, getWorkerBridgeSecret } from '../../lib/jarvis/auth-guard.js';
import { authenticateArixSession } from './otp.js';

const DEFAULT_ELEVENLABS_VOICE_ID = 'nPczCjzI2devNBz1zQrb';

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
      engine: 'arix-jarvis-agora-rtc-v45',
      configured: creds.configured,
      appId: creds.appId,
      tokenVersion: '007-AccessToken2',
      elevenLabsConfigured: vaultStatus.elevenLabsConfigured,
      persistence: getPersistenceMode(),
      features: [
        'full_duplex_rtc',
        'agora_conversational_ai_agent',
        'elevenlabs_flash_v2_5_pcm24k',
        'multimodal_screen_vision_sse',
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
  let auth = resolveAuthenticatedUserId(request, body.userId || 'owner', 'owner');
  if (!auth.ok && auth.source !== 'invalid_bearer' && auth.source !== 'invalid_admin') {
    try {
      const sess = await authenticateArixSession(request);
      if (sess?.authenticated && (sess.user?.id || sess.user?.uid)) {
        auth = { ok: true, authenticated: true, source: 'arix_session', deviceId: auth.deviceId || '', userId: sanitizeUserId(sess.user.id || sess.user.uid, 'owner') };
      }
    } catch { /* ignore */ }
  }
  if (!auth.ok) return json({ ok: false, error: auth.error }, 401);
  const resolvedUserId = auth.userId;

  // 1. Mint Agora AccessToken2 (RTC + RTM)
  if (action === 'token' || action === 'session') {
    if (!creds.configured) {
      return json({ ok: false, error: 'Agora credentials not configured.' }, 503);
    }
    const userId = resolvedUserId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'owner';
    const rawChannel = String(body.channelName || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const channelName = rawChannel || `arix_jarvis_${userId}_${crypto.randomBytes(3).toString('hex')}`;
    const existingOwner = await kvGetJson(`agora_ch_owner:${channelName}`, null);
    if (existingOwner && existingOwner.userId && existingOwner.userId !== resolvedUserId) {
      return json({ ok: false, error: 'Channel belongs to another user.' }, 403);
    }
    await kvSetJson(`agora_ch_owner:${channelName}`, { userId: resolvedUserId, updatedAt: new Date().toISOString() }, 86400);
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
    const chOwnerRec = await kvGetJson(`agora_ch_owner:${channelName}`, null);
    if (chOwnerRec && chOwnerRec.userId && chOwnerRec.userId !== resolvedUserId) {
      return json({ ok: false, error: 'Forbidden: channel belongs to another user.' }, 403);
    }
    if (!chOwnerRec) {
      await kvSetJson(`agora_ch_owner:${channelName}`, { userId: resolvedUserId, createdAt: Date.now() }, 86400);
    }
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
    const memorySummary = await buildMemoryPromptSnapshot(resolvedUserId, '');
    const sysPrompt = buildJarvisVoiceSystemPrompt({ ownerName, memorySummary, mode: 'voice' });

    if (custId && custSecret && groqKey) {
      try {
        const authHdr = 'Basic ' + Buffer.from(`${custId}:${custSecret}`).toString('base64');
        const joinResp = await fetch(`https://api.agora.io/api/conversational-ai-agent/v2/projects/${encodeURIComponent(appId)}/join`, {
          method: 'POST',
          headers: { Authorization: authHdr, 'Content-Type': 'application/json' },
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
            userId: resolvedUserId,
            channelName,
            agentUid,
            mode: 'agora_conversational_ai_managed',
            startedAt: new Date().toISOString()
          }, 7200);
          return json({ ok: true, mode: 'agora_conversational_ai_managed', agentId: joinData.agent_id, channelName, agentUid });
        }
      } catch {
        // fall through to hybrid mode
      }
    }

    const hybridAgentId = `arix_rtc_agent_${crypto.randomBytes(4).toString('hex')}`;
    await kvSetJson(`agora_agent:${channelName}`, {
      agentId: hybridAgentId,
      userId: resolvedUserId,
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
    if (!channelName) return json({ ok: false, error: 'channelName is required.' }, 400);
    const saved = await kvGetJson(`agora_agent:${channelName}`, null);
    if (!saved || !saved.userId || saved.userId !== resolvedUserId) {
      return json({ ok: false, error: 'Forbidden: agent session not owned by caller.' }, 403);
    }
    const agentId = String(saved.agentId || '');
    const env = globalThis.process?.env || {};
    const custId = String(env.AGORA_CUSTOMER_ID || '').trim();
    const custSecret = String(env.AGORA_CUSTOMER_SECRET || '').trim();
    if (agentId && custId && custSecret && saved?.mode === 'agora_conversational_ai_managed') {
      try {
        const appId = resolveAgoraAppId();
        const authHdr = 'Basic ' + Buffer.from(`${custId}:${custSecret}`).toString('base64');
        await fetch(`https://api.agora.io/api/conversational-ai-agent/v2/projects/${encodeURIComponent(appId)}/agents/${encodeURIComponent(agentId)}/leave`, {
          method: 'POST',
          headers: { Authorization: authHdr },
          signal: AbortSignal.timeout(8_000)
        });
      } catch {}
    }
    if (channelName) await kvDelete(`agora_agent:${channelName}`);
    return json({ ok: true, stopped: true, agentId });
  }

  // 4. Semantic End-of-Turn check
  if (action === 'eot') {
    const res = evaluateSemanticEndOfTurn(body.transcript || '', Number(body.silenceMs || 600));
    return json({ ok: true, ...res });
  }

  // 5. Ultra-Low-Latency Neural TTS Audio Stream (ElevenLabs Flash v2.5 -> OpenAI TTS-1 -> Worker Edge Neural TTS -> Client Fallback)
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

    // Secondary fallback: Fly.io Realtime Worker /tts before falling back to local Android TTS
    const workerUrl = String(env.ARIX_WORKER_URL || 'https://arix-jarvis-realtime.fly.dev').replace(/\/+$/, '');
    if (workerUrl) {
      try {
        const workerSecret = String(env.ARIX_WORKER_SECRET || env.JARVIS_WORKER_SECRET || getWorkerBridgeSecret()).trim();
        const wr = await fetch(`${workerUrl}/tts`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(workerSecret ? { 'X-Arix-Worker-Secret': workerSecret } : {})
          },
          body: JSON.stringify({ text: cleanText, format: outputFormat, prosody }),
          signal: AbortSignal.timeout(10_000)
        });
        if (wr.ok && wr.body && (wr.headers.get('content-type') || '').includes('audio/')) {
          return new Response(wr.body, {
            status: 200,
            headers: {
              'Content-Type': isPcm ? 'audio/pcm' : 'audio/mpeg',
              'X-Arix-Voice-Engine': 'worker-neural-tts',
              'Cache-Control': 'no-store'
            }
          });
        }
      } catch {}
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

  // 6. Sub-400ms Full-Duplex Streaming Voice Turn (SSE sentence-by-sentence + Multimodal Screen Vision)
  if (action === 'turn') {
    const utterance = String(body.utterance || body.prompt || '').trim();
    if (!utterance) return json({ ok: false, error: 'utterance is required.' }, 400);

    const ownerName = String(body.ownerName || 'Sir');
    const context = (body.context && typeof body.context === 'object') ? body.context : {};
    const mode = String(body.mode || 'voice');
    const interruptedAtWord = Number(body.interruptedAtWord ?? -1);
    const interruptedAtChar = Number(body.interruptedAtChar ?? -1);

    const history = applyBargeInToHistory(
      Array.isArray(body.history) ? body.history.slice(-12) : [],
      interruptedAtWord,
      interruptedAtChar
    );
    if (interruptedAtWord >= 0 || interruptedAtChar >= 0) {
      updateWorkingMemory(resolvedUserId, {
        lastBargeInAt: new Date().toISOString(),
        interruptedAtWord,
        interruptedAtChar
      }).catch(() => {});
    }

    // Extract screenshot & isolate completeScreenText BEFORE JSON.stringify so base64 never truncates context!
    const safeCtx = { ...context };
    const screenScreenshotBase64 = String(safeCtx.screenScreenshotBase64 || body.imageBase64 || '').trim();
    delete safeCtx.screenScreenshotBase64;

    const rawScreenText = String(safeCtx.completeScreenText || safeCtx.screenText || '').trim();
    delete safeCtx.completeScreenText;
    delete safeCtx.screenText;

    const screenIsolated = rawScreenText
      ? inspectAndIsolateUntrustedText(rawScreenText.slice(0, 3000), 'android_screen').isolated
      : '';
    const metaJson = JSON.stringify(safeCtx).slice(0, 1200);
    const contextSummary = [metaJson, screenIsolated].filter(Boolean).join('\n');

    const matchedSkill = await matchProceduralSkill(resolvedUserId, utterance);
    const mood = detectMoodAndUrgency(utterance, safeCtx);
    const tier = selectCognitiveTier({ prompt: utterance, hasImage: Boolean(screenScreenshotBase64), mode });
    const memorySummary = await buildMemoryPromptSnapshot(resolvedUserId, utterance);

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
      for await (const chunk of streamCognitiveTurn({
        tier,
        systemPrompt,
        messages,
        imageBase64: screenScreenshotBase64,
        imageMimeType: 'image/jpeg',
        maxTokens: mode === 'copilot' ? 40 : 320
      })) {
        full += chunk;
      }
      const spoken = formatForVoice(full, { maxSentences: mood.maxSpokenSentences });
      await addEpisodicEvent(resolvedUserId, { kind: 'voice_turn', title: utterance.slice(0, 80), content: spoken });
      autoExtractAndStoreFacts(resolvedUserId, utterance).catch(() => {});
      return json({
        ok: true,
        tier,
        mood,
        visionAttached: Boolean(screenScreenshotBase64),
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
            visionAttached: Boolean(screenScreenshotBase64),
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
            imageBase64: screenScreenshotBase64,
            imageMimeType: 'image/jpeg',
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
          await addEpisodicEvent(resolvedUserId, { kind: 'voice_turn', title: utterance.slice(0, 80), content: finalSpoken });
          autoExtractAndStoreFacts(resolvedUserId, utterance).catch(() => {});
          emit('done', { spokenText: finalSpoken, tier, sentenceCount: sentenceIdx });
        } catch (err) {
          emit('error', { error: 'Voice stream failed. Please try again.' });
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
