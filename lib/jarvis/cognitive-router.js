/**
 * Arix JARVIS V45 — Pillar 2 & 12: 3-Tier Cognitive Router & Parallel Agent Swarm
 *
 * Tier 1 — Reflex Layer (<150ms TTFT): Groq llama-3.1-8b-instant / llama-3.3-70b-versatile
 * Tier 2 — Conversational & Multimodal Core (<400ms TTFT): Gemini 2.5 Flash (text + vision)
 *          with automatic 429/503 key + model fallback rotation (`gemini-2.5-flash` -> `gemini-2.0-flash`).
 * Tier 3 — Deep Autonomous Workers & Parallel Swarm: Concurrent specialized sub-agents
 *          (Researcher, Coder, Designer, Scheduler, Analyst) synthesized seamlessly.
 */

function getGroqKeys() {
  const e = globalThis.process?.env || {};
  return [e.GROQ_API_KEY, e.GROQ_API_KEY_2, e.GROQ_KEY_2, e.GROQ_API_KEY_3, e.GROQ_KEY_3, e.GROQ_API_KEY_4, e.GROQ_KEY_4, e.GROQ_API_KEY_5, e.GROQ_KEY_5]
    .map((k) => String(k || '').trim())
    .filter(Boolean);
}

function getGeminiKeys() {
  const e = globalThis.process?.env || {};
  return [
    e.GEMINI_API_KEY, e.GOOGLE_API_KEY,
    e.GEMINI_API_KEY_1, e.GEMINI_API_KEY_2, e.GEMINI_API_KEY_3,
    e.GEMINI_API_KEY_4, e.GEMINI_API_KEY_5, e.GEMINI_API_KEY_6,
    e.GEMINI_API_KEY_7, e.GEMINI_API_KEY_8, e.GEMINI_API_KEY_9
  ]
    .map((k) => String(k || '').trim())
    .filter(Boolean);
}

function rotatedKeys(keys) {
  if (!keys.length) return [];
  const start = Math.floor(Math.random() * keys.length);
  return [...keys.slice(start), ...keys.slice(0, start)];
}

const GEMINI_FALLBACK_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash'];
const GROQ_FAST_MODELS = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];

/**
 * Classifies which cognitive tier should handle a request.
 */
export function selectCognitiveTier({ prompt = '', hasImage = false, forceTier = 0, mode = 'voice' } = {}) {
  if (forceTier === 1 || forceTier === 2 || forceTier === 3) return forceTier;
  if (hasImage || mode === 'vision' || mode === 'gui') return 2;
  const p = String(prompt || '').toLowerCase();
  if (mode === 'copilot') return 1;
  if (/\b(research|build|create a deck|presentation|write code|compare .* across|deep dive|swarm|multi-step|report|plan my week)\b/.test(p)) {
    return 3;
  }
  if (p.length <= 140 && /\b(time|weather|alarm|timer|volume|brightness|open |call |text |whatsapp |turn on|turn off|stop|abort|what is|who is|convert)\b/.test(p)) {
    return 1;
  }
  return 2;
}

function buildGeminiContents(messages = [], imageBase64 = '', imageMimeType = 'image/jpeg') {
  const cleanB64 = String(imageBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
  return messages.map((m, idx) => {
    const parts = [{ text: String(m.content || '') }];
    if (idx === messages.length - 1 && cleanB64) {
      parts.push({
        inlineData: {
          mimeType: imageMimeType || 'image/jpeg',
          data: cleanB64
        }
      });
    }
    return {
      role: m.role === 'assistant' ? 'model' : 'user',
      parts
    };
  });
}

/**
 * Tier 1 Reflex Completion (Groq ultra-low-latency with key/model rotation, falls back to Gemini Flash).
 */
export async function callTier1Reflex({ systemPrompt, messages = [], maxTokens = 220, temperature = 0.35 }) {
  const keys = rotatedKeys(getGroqKeys());
  const preferred = String(globalThis.process?.env?.ARIX_GROQ_STREAM_MODEL || 'llama-3.3-70b-versatile');
  const models = [preferred, ...GROQ_FAST_MODELS.filter((m) => m !== preferred)];

  for (let i = 0; i < Math.min(keys.length, 3); i++) {
    const groqKey = keys[i];
    const model = models[i % models.length];
    try {
      const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${groqKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'system', content: systemPrompt }, ...messages],
          temperature,
          max_tokens: maxTokens
        }),
        signal: AbortSignal.timeout(12_000)
      });
      if (resp.ok) {
        const data = await resp.json();
        const text = data?.choices?.[0]?.message?.content?.trim();
        if (text) return { text, provider: 'groq', model, tier: 1 };
      }
      if (resp.status !== 429 && resp.status < 500) break;
    } catch {
      // try next key/model
    }
  }
  return callTier2Core({ systemPrompt, messages, maxTokens, temperature });
}

/**
 * Tier 2 Conversational & Multimodal Core (Gemini 2.5 Flash + automatic 429/503 model & key rotation).
 */
export async function callTier2Core({
  systemPrompt,
  messages = [],
  imageBase64 = '',
  imageMimeType = 'image/jpeg',
  maxTokens = 600,
  temperature = 0.45,
  jsonMode = false
}) {
  const gKeys = rotatedKeys(getGeminiKeys());
  if (gKeys.length) {
    const contents = buildGeminiContents(messages, imageBase64, imageMimeType);
    const generationConfig = { temperature, maxOutputTokens: maxTokens };
    if (jsonMode) generationConfig.responseMimeType = 'application/json';

    const attempts = Math.min(4, Math.max(gKeys.length, GEMINI_FALLBACK_MODELS.length));
    for (let i = 0; i < attempts; i++) {
      const geminiKey = gKeys[i % gKeys.length];
      const model = GEMINI_FALLBACK_MODELS[i % GEMINI_FALLBACK_MODELS.length];
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`;
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents,
            generationConfig
          }),
          signal: AbortSignal.timeout(25_000)
        });
        if (resp.ok) {
          const data = await resp.json();
          const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
          if (text) return { text, provider: 'gemini', model, tier: 2 };
        }
        if (resp.status !== 429 && resp.status !== 503 && resp.status < 500) break;
      } catch {
        // rotate to next key/model
      }
    }
  }

  // Fallback to Groq 70B if Gemini unavailable and no image required
  const groqKeys = rotatedKeys(getGroqKeys());
  if (groqKeys.length && !imageBase64) {
    for (let i = 0; i < Math.min(groqKeys.length, 2); i++) {
      try {
        const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${groqKeys[i]}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            messages: [{ role: 'system', content: systemPrompt }, ...messages],
            temperature,
            max_tokens: maxTokens,
            ...(jsonMode ? { response_format: { type: 'json_object' } } : {})
          }),
          signal: AbortSignal.timeout(20_000)
        });
        if (resp.ok) {
          const data = await resp.json();
          const text = data?.choices?.[0]?.message?.content?.trim();
          if (text) return { text, provider: 'groq', model: 'llama-3.3-70b-versatile', tier: 2 };
        }
      } catch {
        // try next key
      }
    }
  }

  throw new Error('No AI inference provider available. Configure GEMINI_API_KEY or GROQ_API_KEY in Vercel.');
}

/**
 * Streaming token generator for sub-400ms voice turns (Groq SSE -> Gemini Multimodal SSE with 429/503 rotation).
 * Supports inline `imageBase64` screenshots/camera frames by automatically routing to Gemini multimodal stream.
 */
export async function* streamCognitiveTurn({
  tier = 1,
  systemPrompt,
  messages = [],
  imageBase64 = '',
  imageMimeType = 'image/jpeg',
  maxTokens = 400,
  temperature = 0.4
}) {
  const hasImage = Boolean(String(imageBase64 || '').trim());
  const effectiveTier = hasImage ? 2 : tier;

  if (effectiveTier === 1) {
    const groqKeys = rotatedKeys(getGroqKeys());
    for (let i = 0; i < Math.min(groqKeys.length, 2); i++) {
      try {
        const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${groqKeys[i]}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'llama-3.1-8b-instant',
            messages: [{ role: 'system', content: systemPrompt }, ...messages],
            temperature,
            max_tokens: maxTokens,
            stream: true
          }),
          signal: AbortSignal.timeout(20_000)
        });
        if (resp.ok && resp.body) {
          const reader = resp.body.getReader();
          const decoder = new TextDecoder();
          let buf = '';
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            const lines = buf.split('\n');
            buf = lines.pop() || '';
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith('data:')) continue;
              const payload = trimmed.slice(5).trim();
              if (payload === '[DONE]') return;
              try {
                const parsed = JSON.parse(payload);
                const delta = parsed?.choices?.[0]?.delta?.content;
                if (delta) yield delta;
              } catch {
                // ignore partial line
              }
            }
          }
          return;
        }
        if (resp.status !== 429 && resp.status < 500) break;
      } catch {
        // rotate
      }
    }
  }

  const gKeys = rotatedKeys(getGeminiKeys());
  if (gKeys.length) {
    const contents = buildGeminiContents(messages, imageBase64, imageMimeType);
    const attempts = Math.min(3, Math.max(gKeys.length, GEMINI_FALLBACK_MODELS.length));
    for (let i = 0; i < attempts; i++) {
      const geminiKey = gKeys[i % gKeys.length];
      const model = GEMINI_FALLBACK_MODELS[i % GEMINI_FALLBACK_MODELS.length];
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${encodeURIComponent(geminiKey)}`;
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents,
            generationConfig: { temperature, maxOutputTokens: maxTokens }
          }),
          signal: AbortSignal.timeout(30_000)
        });
        if (resp.ok && resp.body) {
          const reader = resp.body.getReader();
          const decoder = new TextDecoder();
          let buf = '';
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            const lines = buf.split('\n');
            buf = lines.pop() || '';
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith('data:')) continue;
              try {
                const parsed = JSON.parse(trimmed.slice(5).trim());
                const parts = parsed?.candidates?.[0]?.content?.parts || [];
                for (const p of parts) {
                  if (p.text) yield p.text;
                }
              } catch {
                // ignore partial line
              }
            }
          }
          return;
        }
        if (resp.status !== 429 && resp.status !== 503 && resp.status < 500) break;
      } catch {
        // rotate
      }
    }
  }

  // Non-streaming fallback if streaming failed
  const res = await callTier2Core({ systemPrompt, messages, imageBase64, imageMimeType, maxTokens, temperature });
  if (res.text) yield res.text;
}

/**
 * Innovation #5: One Voice, Parallel Agent Swarm
 * Spawns specialized sub-agents concurrently via Promise.allSettled and synthesizes their outputs.
 */
export async function runParallelAgentSwarm({ goal, agents = ['researcher', 'analyst', 'scheduler'], contextSummary = '' }) {
  const rolePrompts = {
    researcher: 'You are the Researcher sub-agent. Provide verified facts, key figures, and crisp domain knowledge for the goal.',
    coder: 'You are the Coder sub-agent. Provide concrete, runnable architecture, API calls, or code snippets for the goal.',
    designer: 'You are the Designer sub-agent. Provide slide structure, visual hierarchy, or UX layout for the goal.',
    scheduler: 'You are the Scheduler sub-agent. Break the goal into concrete timed action steps, dependencies, and reminders.',
    analyst: 'You are the Risk & Trade-off Analyst sub-agent. Identify edge cases, conflicts, costs, and the optimal recommendation.'
  };

  const selected = (Array.isArray(agents) && agents.length ? agents : ['researcher', 'analyst', 'scheduler']).slice(0, 5);
  const startedAt = Date.now();

  const results = await Promise.allSettled(
    selected.map(async (role) => {
      const sys = `${rolePrompts[role] || `You are the ${role} sub-agent.`} Keep output crisp, structured, and high-signal (under 220 words).`;
      const out = await callTier2Core({
        systemPrompt: sys,
        messages: [{ role: 'user', content: `Goal: ${goal}\nContext: ${contextSummary || 'None'}` }],
        maxTokens: 380,
        temperature: 0.35
      });
      return { role, output: out.text, provider: out.provider, model: out.model };
    })
  );

  const workerOutputs = results.map((r, i) => ({
    role: selected[i],
    status: r.status === 'fulfilled' ? 'completed' : 'failed',
    output: r.status === 'fulfilled' ? r.value.output : '',
    error: r.status === 'rejected' ? (r.reason?.message || 'Worker failed') : null
  }));

  const combinedText = workerOutputs
    .filter((w) => w.status === 'completed')
    .map((w) => `[${w.role.toUpperCase()}]: ${w.output}`)
    .join('\n\n');

  let synthesis = combinedText;
  let spokenSummary = 'Swarm completed.';
  if (combinedText) {
    try {
      const syn = await callTier2Core({
        systemPrompt: 'Synthesize these parallel specialist sub-agent reports into (1) a concise executive answer and (2) a 2-sentence voice-ready summary separated by "---VOICE---".',
        messages: [{ role: 'user', content: `Goal: ${goal}\n\n${combinedText}` }],
        maxTokens: 500,
        temperature: 0.3
      });
      const parts = syn.text.split('---VOICE---');
      synthesis = (parts[0] || syn.text).trim();
      spokenSummary = (parts[1] || synthesis.slice(0, 220)).trim();
    } catch {
      spokenSummary = `Finished parallel analysis across ${workerOutputs.filter((w) => w.status === 'completed').length} agents.`;
    }
  }

  return {
    goal,
    durationMs: Date.now() - startedAt,
    workers: workerOutputs,
    synthesis,
    spokenSummary
  };
}

/**
 * V45: Zero-Silence Conversational Choreography (<250ms spoken micro-acknowledgment).
 * Adapts verbosity to user context (ultra-brief when busy/driving, natural when free).
 */
export function getInstantMicroAck(prompt = '', userContext = {}) {
  const p = String(prompt || '').toLowerCase();
  const busy = Boolean(userContext.inMeeting || userContext.motion === 'driving' || userContext.bluetoothType === 'car');
  if (/\b(call|dial|ring)\b/.test(p)) return busy ? 'Dialing.' : 'Connecting the call now.';
  if (/\b(whatsapp|message|text|email|mail)\b/.test(p)) return busy ? 'Drafting.' : 'On it, preparing that message.';
  if (/\b(laptop|desktop|pc|computer|tab|vscode|ide|screen)\b/.test(p)) return busy ? 'Sending to laptop.' : 'Pulling that up on your laptop.';
  if (/\b(remember|promise|visual|router|keys|book|when did)\b/.test(p)) return busy ? 'Checking memory.' : 'Let me check your memory.';
  if (/\b(research|swarm|compare|analyze|report|brief)\b/.test(p)) return busy ? 'Running swarm.' : 'Spinning up the research swarm now.';
  return busy ? 'Got it.' : 'One second.';
}
