/**
 * ARIXAI NEXUS Personal Autonomy OS API
 * Auth: existing ArixAI HttpOnly session (api/otp.js).
 * Storage: per-user Upstash Redis document with optimistic CAS updates.
 * External/device actions are recorded as pending until their real connector exists.
 */
import { authenticateArixSession } from './otp.js';

const VERSION = 'nexus-1.1.0';
const TTL_SECONDS = 60 * 60 * 24 * 365;
const DOMAINS = new Set([
  'communication', 'schedule', 'wellbeing', 'knowledge', 'learning', 'files',
  'environment', 'finance', 'travel', 'media', 'device', 'shopping',
  'business', 'automation', 'personal'
]);
const AUTONOMY_LEVELS = new Set(['assistant', 'autopilot', 'supervised', 'mission_protection']);
const CAS_SCRIPT = `
local current = redis.call('GET', KEYS[1]) or ''
if current ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'EX', tonumber(ARGV[3]))
return 1
`;

const LOCAL_ACTIONS = new Set(['create_task', 'create_reminder', 'create_flow', 'save_policy', 'generate_report']);
const DEVICE_ACTIONS = new Set([
  'configure_focus', 'set_screen_time_goal', 'block_app', 'usage_report', 'device_setting',
  'launch_app', 'notification_summary', 'read_notifications', 'voice_assistant', 'call_phone',
  'send_sms', 'camera_capture', 'location_trigger', 'manage_files', 'bluetooth_connect',
  'set_dnd', 'start_screen_capture', 'set_brightness', 'set_wallpaper', 'set_alarm'
]);
const CONNECTOR_ACTIONS = new Set([
  'draft_email', 'send_email', 'calendar_create', 'calendar_update', 'file_search',
  'research', 'shopping_compare', 'expense_summary', 'travel_plan', 'smart_home_control',
  'message_prepare', 'business_report', 'media_manage', 'knowledge_capture', 'learn_practice',
  'gmail_search', 'gmail_read', 'gmail_draft', 'gmail_send', 'calendar_find_conflicts'
]);

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin'
    }
  });
}

function redisConfig() {
  const env = globalThis.process?.env || {};
  const url = String(env.UPSTASH_REDIS_REST_URL || env.UPSTASH_URL || "https://immortal-eagle-36171.upstash.io").replace(/\/$/, '');
  const token = String(env.UPSTASH_REDIS_REST_TOKEN || env.UPSTASH_TOKEN || "AY1LAAIgcDE5MjFiMmNkNGQ4M2M0ODQ2YWNhYjU0YmFmMzlhNjliNw");
  if (!/^https:\/\//i.test(url) || !token) {
    const error = new Error('NEXUS storage is not configured. Set the existing Upstash REST URL and token in Vercel Environment Variables.');
    error.status = 503;
    error.code = 'NEXUS_STORAGE_NOT_CONFIGURED';
    throw error;
  }
  return { url, token };
}

async function redis(command) {
  const { url, token } = redisConfig();
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(9000)
  });
  if (!response.ok) throw new Error(`NEXUS storage request failed (${response.status}).`);
  const payload = await response.json();
  if (payload.error) throw new Error('NEXUS storage rejected the request.');
  return payload.result;
}

function initialState() {
  return {
    version: 1,
    missions: [],
    flows: [],
    tasks: [],
    policies: [],
    autonomy: {},
    audit: [],
    reports: [],
    updatedAt: new Date().toISOString()
  };
}

function cleanState(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return initialState();
  const base = initialState();
  return {
    ...base,
    ...value,
    missions: Array.isArray(value.missions) ? value.missions.slice(-200) : [],
    flows: Array.isArray(value.flows) ? value.flows.slice(-200) : [],
    tasks: Array.isArray(value.tasks) ? value.tasks.slice(-500) : [],
    policies: Array.isArray(value.policies) ? value.policies.slice(-200) : [],
    autonomy: value.autonomy && typeof value.autonomy === 'object' ? value.autonomy : {},
    audit: Array.isArray(value.audit) ? value.audit.slice(-200) : [],
    reports: Array.isArray(value.reports) ? value.reports.slice(-100) : []
  };
}

function pushAudit(state, type, detail = {}) {
  state.audit.push({ id: crypto.randomUUID(), type, detail, at: new Date().toISOString() });
  if (state.audit.length > 200) state.audit = state.audit.slice(-200);
}

async function loadState(userId) {
  const key = `arix:nexus:v1:user:${userId}`;
  const raw = await redis(['GET', key]);
  let parsed = null;
  if (raw) {
    try { parsed = JSON.parse(raw); } catch { throw new Error('Stored NEXUS data could not be decoded.'); }
  }
  return { key, raw: raw || '', state: cleanState(parsed) };
}

async function mutateState(userId, mutator) {
  const key = `arix:nexus:v1:user:${userId}`;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const rawValue = await redis(['GET', key]);
    const raw = rawValue || '';
    let current = initialState();
    if (raw) {
      try { current = cleanState(JSON.parse(raw)); }
      catch { throw new Error('Stored NEXUS data could not be decoded.'); }
    }
    const next = cleanState(current);
    const result = await mutator(next);
    next.updatedAt = new Date().toISOString();
    const saved = await redis(['EVAL', CAS_SCRIPT, '1', key, raw, JSON.stringify(next), String(TTL_SECONDS)]);
    if (Number(saved) === 1) return { state: next, result };
  }
  const error = new Error('NEXUS data changed repeatedly. Please retry the operation.');
  error.status = 409;
  error.code = 'NEXUS_WRITE_CONFLICT';
  throw error;
}

function validateSameOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return;
  const requestUrl = new URL(request.url);
  let originUrl;
  try { originUrl = new URL(origin); } catch { throw Object.assign(new Error('Invalid request origin.'), { status: 403 }); }
  if (originUrl.origin !== requestUrl.origin) {
    throw Object.assign(new Error('Cross-origin NEXUS requests are not allowed.'), { status: 403 });
  }
}

async function requireUser(request) {
  validateSameOrigin(request);
  const result = await authenticateArixSession(request);
  if (!result?.authenticated || !result.user?.uid) {
    throw Object.assign(new Error('Sign in to your ArixAI account to use NEXUS.'), { status: 401, code: 'AUTH_REQUIRED' });
  }
  return String(result.user.uid);
}


const LIVE_MODEL = String(globalThis.process?.env?.ARIX_NEXUS_LIVE_MODEL || 'gemini-3.8-live').trim();
const LIVE_SYSTEM_INSTRUCTION = `You are Arix, the real-time voice interface for ARIXAI NEXUS. Speak naturally, warmly, and concisely. The user may speak in English, Hindi, Gujarati, or another supported language; follow the user's language. You are an interface to NEXUS, not an unrestricted phone-control agent.

When the user asks you to plan, research, organise, prepare, or carry out multi-step work, call create_nexus_mission with the complete instruction. This creates a real, account-owned mission proposal and stores it in NEXUS. It does NOT execute sensitive external actions. Tell the user that the proposal is in Mission Control and requires their review/approval. Do not say a task, call, email, message, upload, purchase, device setting, or scheduled automation has completed unless the NEXUS tool result explicitly confirms that exact result.

Use get_nexus_status when asked what NEXUS has saved or completed. Only report the returned counts and statuses. Google Search is available for current research; distinguish sourced findings from assumptions. Never claim to control the phone, WhatsApp, contacts, files, camera, microphone, calendar, email, or device when no corresponding connector or Android capability is present. Do not make calls, send messages, share files, delete data, make purchases, or change device settings. Such actions require their real connector/device adapter and the relevant user approval. If the user gives a future time, preserve it in the proposed plan; do not promise that a website will wake a locked phone or run a job after the browser closes. Be explicit about anything waiting for Android or an external connector.`;

const LIVE_FUNCTION_DECLARATIONS = [
  {
    name: 'create_nexus_mission',
    description: 'Compile the user request into a real NEXUS mission proposal and save it to the signed-in account. Call when the user explicitly asks for a task, plan, research, report, reminder, project, or multi-step outcome. The proposal remains awaiting approval; this function does not execute calls, messages, payments, file sharing, Android controls, or third-party actions.',
    parameters: {
      type: 'OBJECT',
      properties: {
        instruction: { type: 'STRING', description: 'The complete user request, preserving people, dates, times, conditions, exceptions, requested deliverables and desired recipients.' }
      },
      required: ['instruction']
    }
  },
  {
    name: 'get_nexus_status',
    description: 'Read real NEXUS mission and task counts and the latest mission statuses for the signed-in user. Use when asked what has been saved, approved, completed, or is waiting.',
    parameters: { type: 'OBJECT', properties: {} }
  }
];

// Gemini keys stay server-side and may use any of the provider variable names
// already supported by the original ArixAI project / Google Gen AI SDK.
// Gemini Developer API ephemeral auth tokens are supported on v1alpha only.
// The browser must use the matching v1alpha constrained Live WebSocket method.
function getGeminiKeys() {
  const env = globalThis.process?.env || {};
  return [
    env.GEMINI_API_KEY_1, env.GEMINI_API_KEY_2, env.GEMINI_API_KEY_3,
    env.GEMINI_API_KEY_4, env.GEMINI_API_KEY_5, env.GEMINI_API_KEY_6,
    env.GEMINI_API_KEY_7, env.GEMINI_API_KEY_8, env.GEMINI_API_KEY_9,
    env.GEMINI_API_KEY, env.GOOGLE_API_KEY, env.GOOGLE_GENAI_API_KEY,
    env.GOOGLE_GENERATIVE_AI_API_KEY
  ].map(value => String(value || '').trim()).filter(Boolean)
    .filter((value, index, all) => all.indexOf(value) === index);
}

// These four Groq credentials are migrated from the original server-only
// api/app-builder.js file. They are used only by this server route, never sent
// to the browser. Keep environment overrides first, as in the original app.
const ORIGINAL_ARIX_GROQ_KEYS = [
  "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",
  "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",
  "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",
  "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"
];

function getGroqKeys() {
  const env = globalThis.process?.env || {};
  return [
    env.GROQ_API_KEY, env.GROQ_API_KEY_1, env.GROQ_KEY, env.GROQ_KEY_1,
    env.GROQ_API_KEY_2, env.GROQ_KEY_2,
    env.GROQ_API_KEY_3, env.GROQ_KEY_3,
    env.GROQ_API_KEY_4, env.GROQ_KEY_4,
    env.GROQ_API_KEY_5, env.GROQ_KEY_5,
    ...ORIGINAL_ARIX_GROQ_KEYS
  ].map(value => String(value || '').trim()).filter(Boolean)
    .filter((value, index, all) => all.indexOf(value) === index);
}

async function createLiveToken(userId) {
  const minuteBucket = Math.floor(Date.now() / 60000);
  const rateKey = `arix:nexus:live-token-rate:${userId}:${minuteBucket}`;
  const count = Number(await redis(['INCR', rateKey]));
  if (count === 1) await redis(['EXPIRE', rateKey, '75']);
  if (count > 6) throw Object.assign(new Error('Too many Live sessions were requested. Wait a minute before starting another session.'), { status: 429, code: 'LIVE_TOKEN_RATE_LIMIT' });

  const keys = getGeminiKeys();
  if (!keys.length) throw Object.assign(new Error('Gemini Live is not configured. Add an existing GEMINI_API_KEY to Vercel Environment Variables.'), { status: 503, code: 'LIVE_PROVIDER_NOT_CONFIGURED' });

  const now = Date.now();
  const expiresAt = new Date(now + 30 * 60 * 1000).toISOString();
  const newSessionExpireTime = new Date(now + 60 * 1000).toISOString();
  const setupConfig = {
    responseModalities: ['AUDIO'],
    systemInstruction: { parts: [{ text: LIVE_SYSTEM_INSTRUCTION }] },
    tools: [
      { googleSearch: {} },
      { functionDeclarations: LIVE_FUNCTION_DECLARATIONS }
    ],
    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } },
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    sessionResumption: {}
  };

  let lastStatus = 502;
  let lastProviderMessage = '';
  for (const key of keys) {
    try {
      const response = await fetch('https://generativelanguage.googleapis.com/v1alpha/auth_tokens', {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uses: 1,
          expireTime: expiresAt,
          newSessionExpireTime,
          liveConnectConstraints: {
            model: `models/${LIVE_MODEL}`,
            config: setupConfig
          }
        }),
        signal: AbortSignal.timeout(12000)
      });
      const responseText = await response.text();
      let payload = {};
      try { payload = responseText ? JSON.parse(responseText) : {}; } catch { payload = {}; }
      if (!response.ok) {
        lastStatus = response.status;
        lastProviderMessage = String(payload?.error?.message || payload?.message || responseText || `HTTP ${response.status}`)
          .replace(/[\r\n\t]+/g, ' ').slice(0, 280);
        continue;
      }
      if (!payload?.name || typeof payload.name !== 'string') {
        lastStatus = 502;
        lastProviderMessage = 'Google returned a successful response without an ephemeral token name.';
        continue;
      }
      return {
        token: payload.name,
        model: LIVE_MODEL,
        setupConfig,
        expiresAt,
        newSessionExpiresAt: newSessionExpireTime,
        limits: { uses: 1, sessionMinutes: 15, videoSessionMinutes: 2 }
      };
    } catch {
      // Try the next configured Gemini key without exposing provider credentials.
    }
  }
  const details = lastProviderMessage ? ` Google response: ${lastProviderMessage}` : '';
  const error = new Error(lastStatus === 429
    ? `Gemini Live rate limit reached. Wait before retrying.${details}`
    : `Gemini Live token creation failed (HTTP ${lastStatus}). Confirm the existing Gemini Developer API key is valid for Live API and retry.${details}`);
  error.status = lastStatus === 429 ? 429 : 502;
  error.code = 'LIVE_TOKEN_ISSUE_FAILED';
  throw error;
}

function createMissionRecord(plan) {
  const id = crypto.randomUUID();
  return {
    id,
    title: String(plan.objective || 'NEXUS mission').slice(0, 180),
    plan,
    status: 'awaiting_approval',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

function parseJsonText(raw) {
  const cleaned = String(raw || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  return JSON.parse(cleaned);
}

async function callGemini(prompt) {
  const env = globalThis.process?.env || {};
  const keys = getGeminiKeys();
  // Use the current Gemini Flash text model for compilation. Gemini 3.8 Live
  // remains reserved for bidirectional audio/video sessions.
  const model = String(env.ARIX_NEXUS_GEMINI_MODEL || env.ARIX_GEMINI_FAST_MODEL || env.ARIX_GEMINI_MODEL || 'gemini-3.8-flash').trim();
  for (const key of keys) {
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: prompt }] },
          contents: [{ role: 'user', parts: [{ text: 'Convert my instruction into a proposed NEXUS plan. Return only JSON.' }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
        }),
        signal: AbortSignal.timeout(18000)
      });
      if (!response.ok) continue;
      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('');
      if (text) return parseJsonText(text);
    } catch { /* try the next configured provider key */ }
  }
  return null;
}

async function callGroq(prompt, instruction) {
  const env = globalThis.process?.env || {};
  const keys = getGroqKeys();
  const model = String(env.ARIX_GROQ_CHEAP_MODEL || env.ARIX_GROQ_STRONG_MODEL || 'openai/gpt-oss-20b').trim();
  for (const key of keys) {
    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          temperature: 0.1,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: prompt },
            { role: 'user', content: instruction }
          ]
        }),
        signal: AbortSignal.timeout(18000)
      });
      if (!response.ok) continue;
      const data = await response.json();
      const text = data.choices?.[0]?.message?.content;
      if (text) return parseJsonText(text);
    } catch { /* try the next configured provider key */ }
  }
  return null;
}

function sanitizeParameters(value, depth = 0) {
  if (depth > 5) return null;
  if (typeof value === 'string') return value.slice(0, 1000);
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'boolean' || value === null) return value;
  if (Array.isArray(value)) return value.slice(0, 40).map(item => sanitizeParameters(item, depth + 1));
  if (value && typeof value === 'object') {
    const output = {};
    for (const [key, item] of Object.entries(value).slice(0, 60)) {
      if (['__proto__', 'prototype', 'constructor'].includes(key)) continue;
      const safeValue = sanitizeParameters(item, depth + 1);
      if (safeValue !== undefined) output[key.slice(0, 80)] = safeValue;
    }
    return output;
  }
  return undefined;
}

function classifyExecution(type) {
  if (LOCAL_ACTIONS.has(type)) return 'local';
  if (DEVICE_ACTIONS.has(type)) return 'android_required';
  if (CONNECTOR_ACTIONS.has(type)) return 'connector_required';
  return 'manual_review';
}

function normalizePlan(raw, instruction, timezone) {
  if (!raw || typeof raw !== 'object') throw new Error('The intent compiler returned an invalid plan.');
  const rawActions = Array.isArray(raw.actions) ? raw.actions : [];
  const actions = rawActions.slice(0, 25).map((action, index) => {
    const proposedType = String(action?.type || 'review_required').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 50);
    const domainCandidate = String(action?.domain || 'personal').toLowerCase();
    const domain = DOMAINS.has(domainCandidate) ? domainCandidate : 'personal';
    const type = [...LOCAL_ACTIONS, ...DEVICE_ACTIONS, ...CONNECTOR_ACTIONS].includes(proposedType) ? proposedType : 'review_required';
    const parameters = action?.parameters && typeof action.parameters === 'object' && !Array.isArray(action.parameters) ? action.parameters : {};
    return {
      id: `action_${index + 1}`,
      type,
      domain,
      description: String(action?.description || action?.title || 'Review this requested step.').slice(0, 240),
      parameters: sanitizeParameters(parameters),
      execution: classifyExecution(type),
      requiresApproval: true,
      status: 'awaiting_approval'
    };
  });
  const rawPolicies = Array.isArray(raw.policies) ? raw.policies : [];
  const policies = rawPolicies.slice(0, 15).map((policy) => ({
    name: String(policy?.name || 'Personal rule').slice(0, 90),
    domain: DOMAINS.has(String(policy?.domain || '').toLowerCase()) ? String(policy.domain).toLowerCase() : 'personal',
    description: String(policy?.description || '').slice(0, 240),
    config: policy?.config && typeof policy.config === 'object' && !Array.isArray(policy.config) ? sanitizeParameters(policy.config) : {}
  }));
  const rawFlows = Array.isArray(raw.flows) ? raw.flows : [];
  const flows = rawFlows.slice(0, 10).map(flow => ({
    name: String(flow?.name || 'Personal flow').slice(0, 90),
    trigger: String(flow?.trigger || 'manual').slice(0, 120),
    conditions: Array.isArray(flow?.conditions) ? flow.conditions.slice(0, 10).map(x => String(x).slice(0, 160)) : [],
    exceptions: Array.isArray(flow?.exceptions) ? flow.exceptions.slice(0, 10).map(x => String(x).slice(0, 160)) : [],
    steps: Array.isArray(flow?.steps) ? flow.steps.slice(0, 15).map(x => String(x).slice(0, 180)) : [],
    enabled: false,
    runtimeStatus: 'stored_not_running'
  }));
  return {
    objective: String(raw.objective || instruction).slice(0, 280),
    summary: String(raw.summary || 'Review the proposed actions below.').slice(0, 500),
    timezone: String(timezone || 'Asia/Kolkata').slice(0, 80),
    actions,
    policies,
    flows,
    createdAt: new Date().toISOString(),
    executionNotice: 'Only local NEXUS records can be completed by the website. Device operations need the Android companion; external operations need a connected provider.'
  };
}

async function reviseFlowDefinition(currentFlow, instruction) {
  const prompt = `You are NEXUS FLOW's cautious workflow editor. Revise the existing flow only according to the user's requested change. Preserve every field and condition that the user did not ask to change. Do not claim that any action has been executed. Return strict JSON only with keys name, trigger, conditions, exceptions, steps. All arrays must contain plain text strings. Existing flow: ${JSON.stringify({ name: currentFlow.name, trigger: currentFlow.trigger, conditions: currentFlow.conditions || [], exceptions: currentFlow.exceptions || [], steps: currentFlow.steps || [] })}. Requested change: ${instruction}`;
  const raw = await callGemini(prompt) || await callGroq(prompt, instruction);
  if (!raw || typeof raw !== 'object') throw Object.assign(new Error('No configured model provider could revise this flow.'), { status: 503, code: 'NEXUS_INTENT_PROVIDER_UNAVAILABLE' });
  const cleanLines = (value, max, itemMax) => Array.isArray(value) ? value.slice(0, max).map(item => String(item).slice(0, itemMax)) : [];
  const revised = {
    name: String(raw.name || currentFlow.name).slice(0, 100),
    trigger: String(raw.trigger || currentFlow.trigger).slice(0, 120),
    conditions: cleanLines(raw.conditions ?? currentFlow.conditions, 10, 160),
    exceptions: cleanLines(raw.exceptions ?? currentFlow.exceptions, 10, 160),
    steps: cleanLines(raw.steps ?? currentFlow.steps, 15, 180)
  };
  if (!revised.name || !revised.trigger || !revised.steps.length) throw new Error('The revised flow was incomplete; no changes were saved.');
  return revised;
}

async function compileInstruction(instruction, context = {}) {
  const systemPrompt = `You are the ARIXAI NEXUS Intent Compiler. Translate a user's instruction into a cautious, reviewable action plan. Do not execute anything. Do not claim access to devices, emails, calendars, files, payments, or app usage. Never invent dates, times, people, providers, limits, or device state. Preserve exceptions and conditions. Separate local task/reminder creation from Android device actions and third-party connector actions. Sending, purchasing, deleting, sharing, financial operations, calls and messages always require explicit approval. If a request is ambiguous, create a review_required action and explain the ambiguity. Use only these domains: ${[...DOMAINS].join(', ')}. Use action types from this list only: ${[...LOCAL_ACTIONS, ...DEVICE_ACTIONS, ...CONNECTOR_ACTIONS].join(', ')}. Return strict JSON with keys: objective, summary, actions [{type,domain,description,parameters}], policies [{name,domain,description,config}], flows [{name,trigger,conditions,exceptions,steps}]. Keep parameters plain JSON. User timezone: ${String(context.timezone || 'Asia/Kolkata')}. Current local time supplied by user: ${String(context.now || 'not supplied')}.`;
  const raw = await callGemini(systemPrompt + `\nUser instruction: ${instruction}`) || await callGroq(systemPrompt, instruction);
  if (!raw) {
    const error = new Error('NEXUS could not complete intent compilation with the available Gemini or Groq providers. Check provider-key validity, model availability, and provider rate limits; the original ArixAI server-side Groq fallback keys are also enabled.');
    error.status = 503;
    error.code = 'NEXUS_INTENT_PROVIDER_UNAVAILABLE';
    throw error;
  }
  return normalizePlan(raw, instruction, context.timezone);
}

function reportFromState(state) {
  const missions = state.missions || [];
  const tasks = state.tasks || [];
  const statuses = missions.reduce((acc, item) => {
    const key = item.status || 'unknown';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
  return {
    generatedAt: new Date().toISOString(),
    source: 'nexus_mission_records',
    missionsCreated: missions.length,
    missionsByStatus: statuses,
    tasksCreated: tasks.length,
    tasksCompleted: tasks.filter(task => task.status === 'completed').length,
    enabledFlows: (state.flows || []).filter(flow => flow.enabled).length,
    policiesSaved: (state.policies || []).length,
    deviceUsage: { available: false, reason: 'Actual app usage requires Android UsageStatsManager access from the native companion. NEXUS will not estimate or fabricate screen-time data.' }
  };
}

function executeLocalAction(state, mission, action) {
  const params = action.parameters || {};
  const now = new Date().toISOString();
  if (action.type === 'create_task' || action.type === 'create_reminder') {
    const task = {
      id: crypto.randomUUID(),
      type: action.type === 'create_reminder' ? 'reminder' : 'task',
      title: String(params.title || action.description).slice(0, 160),
      details: String(params.details || '').slice(0, 500),
      dueAt: params.dueAt && !Number.isNaN(Date.parse(params.dueAt)) ? new Date(params.dueAt).toISOString() : null,
      status: 'open',
      sourceMissionId: mission.id,
      createdAt: now
    };
    state.tasks.push(task);
    action.resultId = task.id;
    action.status = 'completed';
    action.completedAt = now;
    return;
  }
  if (action.type === 'create_flow') {
    const flow = {
      id: crypto.randomUUID(),
      name: String(params.name || action.description).slice(0, 100),
      trigger: String(params.trigger || 'manual').slice(0, 120),
      conditions: Array.isArray(params.conditions) ? params.conditions.slice(0, 10) : [],
      exceptions: Array.isArray(params.exceptions) ? params.exceptions.slice(0, 10) : [],
      steps: Array.isArray(params.steps) ? params.steps.slice(0, 15) : [action.description],
      enabled: false,
      runtimeStatus: 'stored_not_running',
      createdAt: now
    };
    state.flows.push(flow);
    action.resultId = flow.id;
    action.status = 'stored';
    action.note = 'Flow definition stored. A persistent scheduler/Android companion is required to run time- or device-triggered flows.';
    return;
  }
  if (action.type === 'save_policy') {
    const policy = {
      id: crypto.randomUUID(),
      name: String(params.name || action.description).slice(0, 100),
      domain: DOMAINS.has(String(params.domain || action.domain)) ? String(params.domain || action.domain) : action.domain,
      config: params,
      enabled: false,
      enforcementStatus: 'stored_not_enforced',
      createdAt: now
    };
    state.policies.push(policy);
    action.resultId = policy.id;
    action.status = 'stored';
    action.note = 'Policy saved. Enforcement depends on an available platform adapter.';
    return;
  }
  if (action.type === 'generate_report') {
    const report = reportFromState(state);
    state.reports.push(report);
    action.status = 'completed';
    action.completedAt = now;
    action.result = report;
    return;
  }
}

async function performAction(userId, body) {
  const action = String(body.action || '').toLowerCase();

  if (action === 'live_token') {
    return await createLiveToken(userId);
  }

  if (action === 'live_create_mission') {
    const instruction = String(body.instruction || '').trim();
    if (!instruction || instruction.length > 6000) throw Object.assign(new Error('Speak or provide an instruction up to 6,000 characters.'), { status: 400 });
    const plan = await compileInstruction(instruction, {
      timezone: String(body.timezone || 'Asia/Kolkata'),
      now: String(body.now || new Date().toISOString())
    });
    const mission = createMissionRecord(plan);
    const { state } = await mutateState(userId, next => {
      next.missions.push(mission);
      pushAudit(next, 'mission_created_from_live_voice', { missionId: mission.id, actionCount: plan.actions.length });
    });
    return {
      mission: state.missions.find(item => item.id === mission.id),
      userMessage: 'Mission proposal saved. It is awaiting approval and has not executed device or external actions.'
    };
  }

  if (action === 'live_get_status') {
    const { state } = await loadState(userId);
    const recentMissions = state.missions.slice(-8).reverse().map(mission => ({
      id: mission.id,
      title: mission.title,
      status: mission.status,
      createdAt: mission.createdAt,
      actions: (mission.plan?.actions || []).slice(0, 12).map(item => ({
        description: item.description,
        status: item.status || 'planned',
        execution: item.execution
      }))
    }));
    return {
      counts: {
        missions: state.missions.length,
        awaitingApproval: state.missions.filter(item => item.status === 'awaiting_approval').length,
        completedMissions: state.missions.filter(item => item.status === 'completed').length,
        openTasks: state.tasks.filter(item => item.status === 'open').length,
        completedTasks: state.tasks.filter(item => item.status === 'completed').length
      },
      recentMissions
    };
  }
  if (action === 'compile') {
    const instruction = String(body.instruction || '').trim();
    if (!instruction || instruction.length > 6000) throw Object.assign(new Error('Enter an instruction up to 6,000 characters.'), { status: 400 });
    return { plan: await compileInstruction(instruction, { timezone: body.timezone, now: body.now }) };
  }

  if (action === 'state' || action === 'bootstrap') {
    const { state } = await loadState(userId);
    return { state, report: reportFromState(state) };
  }

  if (action === 'save_mission') {
    const submitted = body.plan;
    if (!submitted || typeof submitted !== 'object' || !Array.isArray(submitted.actions)) throw Object.assign(new Error('A compiled mission plan is required.'), { status: 400 });
    const plan = normalizePlan(submitted, String(submitted.objective || 'NEXUS mission'), String(submitted.timezone || 'Asia/Kolkata'));
    const id = crypto.randomUUID();
    const { state } = await mutateState(userId, next => {
      const mission = { id, title: String(plan.objective || 'NEXUS mission').slice(0, 180), plan, status: 'awaiting_approval', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      next.missions.push(mission);
      pushAudit(next, 'mission_created', { missionId: id, actionCount: plan.actions.length });
      return mission;
    });
    return { mission: state.missions.find(item => item.id === id) };
  }

  if (action === 'approve_mission') {
    const missionId = String(body.missionId || '');
    const { state, result } = await mutateState(userId, next => {
      const mission = next.missions.find(item => item.id === missionId);
      if (!mission) throw Object.assign(new Error('Mission not found.'), { status: 404 });
      if (mission.status !== 'awaiting_approval') throw Object.assign(new Error('This mission is no longer awaiting approval.'), { status: 409 });
      for (const task of mission.plan.actions) {
        if (task.execution === 'local') executeLocalAction(next, mission, task);
        else if (task.execution === 'android_required') {
          task.status = 'waiting_for_android';
          task.note = 'Not executed: the website cannot control Android apps. Connect the native companion and grant the relevant Android access first.';
        } else if (task.execution === 'connector_required') {
          task.status = 'waiting_for_connector';
          task.note = 'Not executed: connect the relevant provider before this action can run.';
        } else {
          task.status = 'requires_manual_review';
        }
      }

      // Approved compiler proposals become persisted definitions, never active automations.
      for (const policy of Array.isArray(mission.plan.policies) ? mission.plan.policies.slice(0, 15) : []) {
        const policyId = crypto.randomUUID();
        next.policies.push({
          id: policyId,
          name: String(policy.name || 'Personal rule').slice(0, 100),
          domain: DOMAINS.has(String(policy.domain || '').toLowerCase()) ? String(policy.domain).toLowerCase() : 'personal',
          description: String(policy.description || '').slice(0, 240),
          config: policy.config && typeof policy.config === 'object' ? sanitizeParameters(policy.config) : {},
          enabled: false,
          enforcementStatus: 'stored_not_enforced',
          sourceMissionId: missionId,
          createdAt: new Date().toISOString()
        });
      }
      for (const proposedFlow of Array.isArray(mission.plan.flows) ? mission.plan.flows.slice(0, 10) : []) {
        next.flows.push({
          id: crypto.randomUUID(),
          name: String(proposedFlow.name || 'Personal flow').slice(0, 100),
          trigger: String(proposedFlow.trigger || 'manual').slice(0, 120),
          conditions: Array.isArray(proposedFlow.conditions) ? proposedFlow.conditions.slice(0, 10).map(value => String(value).slice(0, 160)) : [],
          exceptions: Array.isArray(proposedFlow.exceptions) ? proposedFlow.exceptions.slice(0, 10).map(value => String(value).slice(0, 160)) : [],
          steps: Array.isArray(proposedFlow.steps) ? proposedFlow.steps.slice(0, 15).map(value => String(value).slice(0, 180)) : [],
          enabled: false,
          runtimeStatus: 'stored_not_running',
          sourceMissionId: missionId,
          createdAt: new Date().toISOString()
        });
      }
      const statuses = mission.plan.actions.map(item => item.status);
      mission.status = statuses.every(item => item === 'completed') ? 'completed' : (statuses.some(item => item === 'completed') ? 'partially_completed' : 'waiting_for_capability');
      mission.approvedAt = new Date().toISOString();
      mission.updatedAt = mission.approvedAt;
      pushAudit(next, 'mission_approved', { missionId, status: mission.status });
      return mission;
    });
    return { mission: result, state };
  }

  if (action === 'delete_mission') {
    const missionId = String(body.missionId || '');
    const { state } = await mutateState(userId, next => {
      next.missions = next.missions.filter(item => item.id !== missionId);
      pushAudit(next, 'mission_deleted', { missionId });
    });
    return { state };
  }

  if (action === 'task_update') {
    const { taskId, status } = body;
    if (!['open', 'completed', 'dismissed'].includes(status)) throw Object.assign(new Error('Invalid task status.'), { status: 400 });
    const { state } = await mutateState(userId, next => {
      const task = next.tasks.find(item => item.id === String(taskId));
      if (!task) throw Object.assign(new Error('Task not found.'), { status: 404 });
      task.status = status;
      task.updatedAt = new Date().toISOString();
      pushAudit(next, 'task_updated', { taskId, status });
    });
    return { state };
  }

  if (action === 'flow_save') {
    const flow = body.flow;
    if (!flow || typeof flow !== 'object') throw Object.assign(new Error('Flow details are required.'), { status: 400 });
    const id = crypto.randomUUID();
    const { state } = await mutateState(userId, next => {
      next.flows.push({
        id,
        name: String(flow.name || 'New flow').slice(0, 100),
        trigger: String(flow.trigger || 'manual').slice(0, 120),
        conditions: Array.isArray(flow.conditions) ? flow.conditions.slice(0, 10).map(x => String(x).slice(0, 160)) : [],
        exceptions: Array.isArray(flow.exceptions) ? flow.exceptions.slice(0, 10).map(x => String(x).slice(0, 160)) : [],
        steps: Array.isArray(flow.steps) ? flow.steps.slice(0, 15).map(x => String(x).slice(0, 180)) : [],
        enabled: false,
        runtimeStatus: 'stored_not_running',
        createdAt: new Date().toISOString()
      });
      pushAudit(next, 'flow_saved', { flowId: id });
    });
    return { state, flow: state.flows.find(item => item.id === id) };
  }

  if (action === 'flow_revise') {
    const flowId = String(body.flowId || '');
    const instruction = String(body.instruction || '').trim();
    if (!flowId || !instruction || instruction.length > 3000) throw Object.assign(new Error('Choose a flow and enter a change request up to 3,000 characters.'), { status: 400 });
    const loaded = await loadState(userId);
    const existing = loaded.state.flows.find(flow => flow.id === flowId);
    if (!existing) throw Object.assign(new Error('Flow not found.'), { status: 404 });
    const revised = await reviseFlowDefinition(existing, instruction);
    const { state } = await mutateState(userId, next => {
      const flow = next.flows.find(item => item.id === flowId);
      if (!flow) throw Object.assign(new Error('Flow no longer exists.'), { status: 404 });
      flow.revisionHistory = [...(Array.isArray(flow.revisionHistory) ? flow.revisionHistory : []), {
        name: flow.name, trigger: flow.trigger, conditions: flow.conditions || [],
        exceptions: flow.exceptions || [], steps: flow.steps || [], revisedAt: new Date().toISOString()
      }].slice(-5);
      Object.assign(flow, revised, { runtimeStatus: flow.enabled ? 'stored_not_running' : 'paused', updatedAt: new Date().toISOString() });
      pushAudit(next, 'flow_revised', { flowId, instruction: instruction.slice(0, 180) });
    });
    return { state, flow: state.flows.find(item => item.id === flowId) };
  }

  if (action === 'flow_undo') {
    const flowId = String(body.flowId || '');
    const { state } = await mutateState(userId, next => {
      const flow = next.flows.find(item => item.id === flowId);
      if (!flow) throw Object.assign(new Error('Flow not found.'), { status: 404 });
      if (!Array.isArray(flow.revisionHistory) || !flow.revisionHistory.length) throw Object.assign(new Error('There is no saved revision to undo.'), { status: 409 });
      const previous = flow.revisionHistory.pop();
      Object.assign(flow, previous, { updatedAt: new Date().toISOString(), runtimeStatus: flow.enabled ? 'stored_not_running' : 'paused' });
      pushAudit(next, 'flow_revision_undone', { flowId });
    });
    return { state };
  }

  if (action === 'flow_update') {
    const flowId = String(body.flowId || '');
    const op = String(body.operation || 'pause');
    if (!['pause', 'resume', 'delete'].includes(op)) throw Object.assign(new Error('Invalid flow operation.'), { status: 400 });
    const { state } = await mutateState(userId, next => {
      const flow = next.flows.find(item => item.id === flowId);
      if (!flow && op !== 'delete') throw Object.assign(new Error('Flow not found.'), { status: 404 });
      if (op === 'delete') next.flows = next.flows.filter(item => item.id !== flowId);
      if (op === 'pause') { flow.enabled = false; flow.runtimeStatus = 'paused'; }
      if (op === 'resume') { flow.enabled = true; flow.runtimeStatus = 'stored_not_running'; flow.note = 'Enabled as a definition only. No persistent trigger runner is deployed yet.'; }
      pushAudit(next, `flow_${op}`, { flowId });
    });
    return { state };
  }

  if (action === 'policy_save') {
    const policy = body.policy;
    if (!policy || typeof policy !== 'object') throw Object.assign(new Error('Policy details are required.'), { status: 400 });
    const { state, result } = await mutateState(userId, next => {
      const item = {
        id: crypto.randomUUID(),
        name: String(policy.name || 'Personal rule').slice(0, 100),
        domain: DOMAINS.has(String(policy.domain || 'personal')) ? String(policy.domain || 'personal') : 'personal',
        description: String(policy.description || '').slice(0, 240),
        config: policy.config && typeof policy.config === 'object' ? policy.config : {},
        enabled: false,
        enforcementStatus: 'stored_not_enforced',
        createdAt: new Date().toISOString()
      };
      next.policies.push(item);
      pushAudit(next, 'policy_saved', { policyId: item.id });
      return item;
    });
    return { state, policy: result };
  }

  if (action === 'autonomy_update') {
    const domain = String(body.domain || '').toLowerCase();
    const level = String(body.level || '').toLowerCase();
    if (!DOMAINS.has(domain) || !AUTONOMY_LEVELS.has(level)) throw Object.assign(new Error('Choose a valid domain and autonomy level.'), { status: 400 });
    const { state } = await mutateState(userId, next => {
      next.autonomy[domain] = level;
      pushAudit(next, 'autonomy_updated', { domain, level });
    });
    return { state };
  }

  if (action === 'report') {
    const { state } = await loadState(userId);
    return { report: reportFromState(state), recentAudit: state.audit.slice(-30).reverse() };
  }

  if (action === 'purge') {
    await redis(['DEL', `arix:nexus:v1:user:${userId}`]);
    return { purged: true };
  }

  throw Object.assign(new Error('Unsupported NEXUS action.'), { status: 400 });
}

export default async function handler(request) {
  try {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204 });
    if (request.method === 'GET') {
      const url = new URL(request.url);
      if (url.searchParams.get('health') === '1') return json({ ok: true, service: 'ArixAI NEXUS', version: VERSION });
      const userId = await requireUser(request);
      const result = await performAction(userId, { action: 'bootstrap' });
      return json({ ok: true, version: VERSION, ...result });
    }
    if (request.method !== 'POST') return json({ ok: false, error: 'Method not allowed.' }, 405);
    const raw = await request.text();
    if (raw.length > 40000) return json({ ok: false, error: 'Request too large.' }, 413);
    let body;
    try { body = raw ? JSON.parse(raw) : {}; }
    catch { return json({ ok: false, error: 'Invalid JSON.' }, 400); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ ok: false, error: 'Invalid request body.' }, 400);
    const userId = await requireUser(request);
    const result = await performAction(userId, body);
    return json({ ok: true, version: VERSION, ...result });
  } catch (error) {
    const status = Number(error?.status) || (error?.code === 'NEXUS_STORAGE_NOT_CONFIGURED' ? 503 : 500);
    return json({ ok: false, error: error?.message || 'NEXUS request failed.', code: error?.code || 'NEXUS_ERROR' }, status);
  }
}
