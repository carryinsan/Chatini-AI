/**
 * Arix JARVIS V45 — Pillar 2: Universal Model Context Protocol (MCP) Tool Server Registry
 *
 * Exposes all Arix capabilities via standard JSON-RPC 2.0 MCP methods:
 *   - initialize
 *   - tools/list
 *   - tools/call
 *   - resources/list
 *
 * V45 Fixes & Upgrades:
 *  - Fixes broken Google Calendar & Gmail MCP imports and switch dispatch (supports both switch cases and tool.execute())
 *  - Normalizes riskAction on every tool so Tier 0/1/2 security checks are deterministic
 *  - Adds 3-tier free web_research fallback (Tavily -> Gemini Search Grounding -> DuckDuckGo Instant Answer)
 *  - Adds 9 new real-world JARVIS tools: google_gmail_draft, google_gmail_send, google_calendar_create,
 *    google_tasks, fetch_webpage (Jina Reader + SSRF guard), weather_and_local (free Open-Meteo),
 *    reminder_schedule (Redis-backed for 60s Fly.io watcher), iot_home_control, visual_memory_save.
 */
import crypto from 'node:crypto';
import { RISK_TIERS, classifyActionRisk, evaluateActionPolicy, verifyAndConsumeConfirmationToken, issueConfirmationToken, mapDesktopCommandToRiskAction, mapPhoneCommandToRiskAction, mapIotCommandToRiskAction, isSafePublicUrl, assertSafePublicUrl, inspectAndIsolateUntrustedText } from './security-guardrails.js';
import {
  searchEpisodicMemory,
  queryKnowledgeGraph,
  upsertGraphEntity,
  saveProceduralSkill,
  loadUserMemory,
  searchVisualMemory,
  indexVisualMemory
} from './memory-graph.js';
import {
  precomputeZeroAskBrief,
  getLatestZeroAskBrief,
  setContactAutonomyRule,
  getContactAutonomyRule
} from './proactive-engine.js';
import {
  fetchUpcomingCalendarEvents,
  fetchRecentGmailMessages,
  createCalendarEvent,
  createGmailDraft,
  sendGmailMessage,
  listGoogleTasks,
  createGoogleTask
} from './google-connectors.js';
import { kvGetJson, kvSetJson, kvSetJsonDurable } from './state-store.js';
import { createWorkflow, listWorkflows } from './durable-workflows.js';
import { runParallelAgentSwarm, callTier2Core } from './cognitive-router.js';
import { getWorkerPushHeaders } from './auth-guard.js';

export const MCP_TOOLS = [
  {
    name: 'memory_search',
    description: 'Search episodic memory and semantic knowledge graph for people, projects, commitments, and past events.',
    riskAction: 'read_memory',
    inputSchema: {
      type: 'object',
      properties: {
        userId: { type: 'string' },
        query: { type: 'string' },
        limit: { type: 'number' }
      },
      required: ['query']
    }
  },
  {
    name: 'memory_upsert_entity',
    description: 'Store or update a person, project, commitment, or preference in the user semantic knowledge graph.',
    riskAction: 'save_memory',
    inputSchema: {
      type: 'object',
      properties: {
        userId: { type: 'string' },
        name: { type: 'string' },
        type: { type: 'string', enum: ['person', 'project', 'commitment', 'preference', 'place'] },
        attributes: { type: 'object' },
        relations: { type: 'array' }
      },
      required: ['name', 'type']
    }
  },
  {
    name: 'procedural_save_skill',
    description: 'Save a learned reusable voice or GUI automation routine ("Show Once, Automate Forever").',
    riskAction: 'save_skill',
    inputSchema: {
      type: 'object',
      properties: {
        userId: { type: 'string' },
        name: { type: 'string' },
        triggerPhrases: { type: 'array', items: { type: 'string' } },
        steps: { type: 'array' }
      },
      required: ['name', 'steps']
    }
  },
  {
    name: 'swarm_execute',
    description: 'Spawn 2-5 specialized cloud sub-agents in parallel (researcher, coder, designer, scheduler, analyst) and synthesize results.',
    riskAction: 'research',
    inputSchema: {
      type: 'object',
      properties: {
        goal: { type: 'string' },
        agents: { type: 'array', items: { type: 'string' } },
        contextSummary: { type: 'string' }
      },
      required: ['goal']
    }
  },
  {
    name: 'workflow_create',
    description: 'Create a durable checkpointed multi-step workflow that survives phone reboots and serverless restarts.',
    riskAction: 'save_note',
    inputSchema: {
      type: 'object',
      properties: {
        userId: { type: 'string' },
        title: { type: 'string' },
        goal: { type: 'string' },
        steps: { type: 'array' }
      },
      required: ['title', 'steps']
    }
  },
  {
    name: 'web_research',
    description: 'Run live web search (Tavily -> Gemini Google Search grounding -> DuckDuckGo) for up-to-date facts and news.',
    riskAction: 'web_search',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' }
      },
      required: ['query']
    }
  },
  {
    name: 'fetch_webpage',
    description: 'Read and extract clean markdown text from any public http/https webpage URL via Jina Reader.',
    riskAction: 'web_search',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string' }
      },
      required: ['url']
    }
  },
  {
    name: 'weather_and_local',
    description: 'Get live weather, temperature, wind, and forecast for any city or coordinates (free Open-Meteo, zero API key).',
    riskAction: 'weather',
    inputSchema: {
      type: 'object',
      properties: {
        city: { type: 'string' },
        lat: { type: 'number' },
        lon: { type: 'number' }
      }
    }
  },
  {
    name: 'reminder_schedule',
    description: 'Schedule a persistent cloud reminder that fires via the 24/7 Fly.io proactive watcher onto phone & desktop.',
    riskAction: 'set_alarm',
    inputSchema: {
      type: 'object',
      properties: {
        userId: { type: 'string' },
        title: { type: 'string' },
        dueIso: { type: 'string' },
        inMinutes: { type: 'number' },
        note: { type: 'string' }
      },
      required: ['title']
    }
  },
  {
    name: 'device_gui_plan',
    description: 'Generate the next universal Android Accessibility/Vision GUI step for any app on the Play Store.',
    riskAction: 'read_screen',
    inputSchema: {
      type: 'object',
      properties: {
        goal: { type: 'string' },
        uiTree: { type: 'array' },
        activeApp: { type: 'string' }
      },
      required: ['goal']
    }
  },
  {
    name: 'pstn_autonomous_call',
    description: 'Initiate an autonomous cloud PSTN/Agora voice call (Tier 2: requires explicit confirmation token).',
    riskAction: 'autonomous_call',
    inputSchema: {
      type: 'object',
      properties: {
        phone: { type: 'string' },
        contact: { type: 'string' },
        objective: { type: 'string' },
        confirmationToken: { type: 'string' }
      },
      required: ['phone', 'objective']
    }
  },
  {
    name: 'visual_memory_search',
    description: 'Search Photographic Real-World Visual Memory captured via Visor AR Mode (e.g., router passwords, whiteboards, books, keys).',
    riskAction: 'read_memory',
    inputSchema: {
      type: 'object',
      properties: { userId: { type: 'string' }, query: { type: 'string' } },
      required: ['query']
    }
  },
  {
    name: 'visual_memory_save',
    description: 'Save a visual snapshot description, detected objects, and text into Photographic Visual Memory.',
    riskAction: 'save_memory',
    inputSchema: {
      type: 'object',
      properties: {
        userId: { type: 'string' },
        summary: { type: 'string' },
        objects: { type: 'array', items: { type: 'string' } },
        textFound: { type: 'string' },
        locationHint: { type: 'string' }
      },
      required: ['summary']
    }
  },
  {
    name: 'zero_ask_brief',
    description: 'Fetch or pre-compute a 15-second Zero-Ask tactical meeting brief from past emails, commitments, and memory.',
    riskAction: 'read_memory',
    inputSchema: {
      type: 'object',
      properties: { userId: { type: 'string' }, eventTitle: { type: 'string' }, participants: { type: 'array', items: { type: 'string' } } }
    }
  },
  {
    name: 'digital_twin_rule',
    description: 'Read or update Earned-Trust Digital Twin per-contact tone and autonomy rules (ask, draft_only, autopilot_low_stakes).',
    riskAction: 'save_memory',
    inputSchema: {
      type: 'object',
      properties: { userId: { type: 'string' }, contact: { type: 'string' }, tone: { type: 'string' }, autonomy: { type: 'string' }, maxSpendInr: { type: 'number' } }
    }
  },
  {
    name: 'google_calendar_upcoming',
    description: 'Reads upcoming events from the user connected Google Calendar via OAuth.',
    riskAction: 'read_calendar',
    inputSchema: { type: 'object', properties: { hoursAhead: { type: 'number' }, maxResults: { type: 'number' } } },
    async execute({ hoursAhead = 48, maxResults = 12 } = {}, ctx) {
      return await fetchUpcomingCalendarEvents(ctx.userId || 'owner', { hoursAhead: Number(hoursAhead || 48), maxResults: Number(maxResults || 12) });
    }
  },
  {
    name: 'google_calendar_create',
    description: 'Creates a new event in the user connected Google Calendar.',
    riskAction: 'add_calendar_event',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        startIso: { type: 'string' },
        endIso: { type: 'string' },
        location: { type: 'string' },
        description: { type: 'string' },
        attendees: { type: 'array', items: { type: 'string' } }
      },
      required: ['title', 'startIso']
    },
    async execute(args = {}, ctx) {
      return await createCalendarEvent(ctx.userId || 'owner', args);
    }
  },
  {
    name: 'google_gmail_search',
    description: 'Searches recent emails from the user connected Gmail via OAuth.',
    riskAction: 'read_email',
    inputSchema: { type: 'object', properties: { query: { type: 'string' }, maxResults: { type: 'number' } } },
    async execute({ query = 'newer_than:7d', maxResults = 8 } = {}, ctx) {
      return await fetchRecentGmailMessages(ctx.userId || 'owner', { query, maxResults: Number(maxResults || 8) });
    }
  },
  {
    name: 'google_gmail_draft',
    description: 'Creates an email draft in the user connected Gmail (Tier 1 reversible).',
    riskAction: 'create_draft',
    inputSchema: {
      type: 'object',
      properties: { to: { type: 'string' }, subject: { type: 'string' }, body: { type: 'string' } },
      required: ['to', 'body']
    },
    async execute(args = {}, ctx) {
      const res = await createGmailDraft(ctx.userId || 'owner', args);
      const ok = res?.ok !== false && !res?.error;
      const verified = Boolean(ok && (res?.verificationEvidence?.verified || res?.draftId || res?.messageId));
      return { ...res, ok, verified, outcome: ok ? 'draft_created' : 'draft_failed' };
    }
  },
  {
    name: 'google_gmail_send',
    description: 'Sends an email via the user connected Gmail (Tier 2: requires explicit confirmation token).',
    riskAction: 'send_email',
    inputSchema: {
      type: 'object',
      properties: { to: { type: 'string' }, subject: { type: 'string' }, body: { type: 'string' }, confirmationToken: { type: 'string' } },
      required: ['to', 'body']
    },
    async execute(args = {}, ctx) {
      const res = await sendGmailMessage(ctx.userId || 'owner', args);
      const ok = res?.ok !== false && !res?.error;
      const verified = Boolean(ok && (res?.verificationEvidence?.verified || res?.draftId || res?.messageId));
      return { ...res, ok, verified, outcome: ok ? 'email_sent' : 'email_send_failed' };
    }
  },
  {
    name: 'google_tasks',
    description: 'Lists open Google Tasks or creates a new Google Task when title is provided.',
    riskAction: 'save_note',
    inputSchema: {
      type: 'object',
      properties: { title: { type: 'string' }, notes: { type: 'string' }, dueIso: { type: 'string' }, maxResults: { type: 'number' } }
    },
    async execute(args = {}, ctx) {
      if (args.title) return await createGoogleTask(ctx.userId || 'owner', args);
      return await listGoogleTasks(ctx.userId || 'owner', { maxResults: Number(args.maxResults || 15) });
    }
  },
  {
    name: 'iot_home_control',
    description: 'Control smart home devices (lights, switches, climate, scenes) via Home Assistant REST API.',
    riskAction: 'iot_scene',
    inputSchema: {
      type: 'object',
      properties: { domain: { type: 'string' }, service: { type: 'string' }, entityId: { type: 'string' }, serviceData: { type: 'object' } },
      required: ['domain', 'service', 'entityId']
    }
  },
  {
    name: 'desktop_mesh_action',
    description: 'Execute a real-time Second Body action on the user laptop (get_active_window, get_clipboard, set_clipboard, capture_screen, open_ide_file, browser_open_tabs, write_file, media_control, system_stats, open_project).',
    riskAction: 'desktop_open_url',
    inputSchema: {
      type: 'object',
      properties: { userId: { type: 'string' }, commandType: { type: 'string' }, targetDeviceId: { type: 'string' }, payload: { type: 'object' } },
      required: ['commandType']
    }
  },
  {
    name: 'phone_mesh_action',
    description: 'Queue a real-time action for the user connected Android phone over JARVIS Mesh (requires device ACK for verification).',
    riskAction: 'open_app',
    inputSchema: {
      type: 'object',
      properties: { userId: { type: 'string' }, commandType: { type: 'string' }, targetDeviceId: { type: 'string' }, payload: { type: 'object' } },
      required: ['commandType']
    }
  }
];

export const REGISTERED_MCP_TOOLS = Object.freeze(new Set(MCP_TOOLS.map((t) => t.name)));

export function isRegisteredMcpTool(name) {
  return typeof name === 'string' && REGISTERED_MCP_TOOLS.has(name.trim());
}

export const LIVE_SEARCH_FALLBACK_DISCLOSURE = 'Live web search was unavailable; this response is from model knowledge rather than verified live sources.';
export const LIVE_SEARCH_RETRIEVAL_NOTE = 'Sources were retrieved from live web search, but individual claims have not been independently cross-checked or verified.';

function normalizeResearchSources(rawItems = [], retrievedAt = new Date().toISOString()) {
  return (Array.isArray(rawItems) ? rawItems : [])
    .map((item) => ({
      title: String(item?.title || item?.name || '').trim().slice(0, 200),
      url: String(item?.url || item?.uri || item?.link || '').trim(),
      publishedAt: item?.publishedAt || item?.published_date || item?.publishedDate || null,
      retrievedAt
    }))
    .filter((s) => Boolean(s.url));
}

export async function run3TierWebResearch(query) {
  const q = String(query || '').trim();
  const retrievedAt = new Date().toISOString();
  if (!q) {
    return {
      provider: 'none',
      liveSearchUsed: false,
      knowledgeFallback: true,
      sourcesFound: 0,
      claimsChecked: false,
      crossChecked: false,
      verified: false,
      verificationNote: LIVE_SEARCH_FALLBACK_DISCLOSURE,
      sources: [],
      results: [],
      summary: '',
      disclosure: LIVE_SEARCH_FALLBACK_DISCLOSURE,
      note: LIVE_SEARCH_FALLBACK_DISCLOSURE,
      retrievedAt
    };
  }
  const env = globalThis.process?.env || {};

  // Tier 1: Tavily Search API (if configured)
  const tavilyKey = String(env.TAVILY_API_KEY || '').trim();
  if (tavilyKey) {
    try {
      const resp = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: tavilyKey, query: q, max_results: 5, search_depth: 'basic' }),
        signal: AbortSignal.timeout(10_000)
      });
      if (resp.ok) {
        const data = await resp.json();
        const sources = normalizeResearchSources(data?.results || [], retrievedAt).slice(0, 5);
        if (sources.length > 0) {
          return {
            provider: 'tavily',
            liveSearchUsed: true,
            knowledgeFallback: false,
            sourcesFound: sources.length,
            claimsChecked: false,
            crossChecked: false,
            verified: false,
            verificationNote: LIVE_SEARCH_RETRIEVAL_NOTE,
            sources,
            results: data.results,
            retrievedAt
          };
        }
      }
    } catch { /* fall through */ }
  }

  // Tier 2: Gemini 2.5 Flash native Google Search Grounding (free tier compatible)
  let geminiFallbackText = '';
  const geminiKey = String(env.GEMINI_API_KEY || env.GOOGLE_API_KEY || env.GEMINI_API_KEY_1 || '').trim();
  if (geminiKey) {
    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: `Search the live web and give a crisp, factual 3-sentence answer with key figures for: ${q}` }] }],
            tools: [{ google_search: {} }],
            generationConfig: { temperature: 0.2, maxOutputTokens: 320 }
          }),
          signal: AbortSignal.timeout(12_000)
        }
      );
      if (resp.ok) {
        const data = await resp.json();
        const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
        const chunks = data?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
        const sources = normalizeResearchSources(
          chunks.map((c) => ({ title: c?.web?.title || '', url: c?.web?.uri || '', publishedAt: c?.web?.publishedAt || null })),
          retrievedAt
        ).slice(0, 5);
        if (text && sources.length > 0) {
          return {
            provider: 'gemini_google_search',
            liveSearchUsed: true,
            knowledgeFallback: false,
            sourcesFound: sources.length,
            claimsChecked: false,
            crossChecked: false,
            verified: false,
            verificationNote: LIVE_SEARCH_RETRIEVAL_NOTE,
            summary: text,
            sources,
            results: sources,
            retrievedAt
          };
        }
        if (text) {
          geminiFallbackText = text;
        }
      }
    } catch { /* fall through */ }
  }

  // Tier 3: Keyless DuckDuckGo Instant Answer API
  try {
    const resp = await fetch(`https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`, {
      signal: AbortSignal.timeout(8000)
    });
    if (resp.ok) {
      const d = await resp.json();
      const abstract = String(d.AbstractText || d.Answer || '').trim();
      const related = (d.RelatedTopics || []).slice(0, 4).map((t) => ({
        title: String(t?.Text || '').slice(0, 140),
        url: String(t?.FirstURL || '')
      })).filter((r) => r.title && r.url);
      const rawSources = [];
      if (d.AbstractURL) {
        rawSources.push({ title: String(d.Heading || abstract || q).slice(0, 140), url: String(d.AbstractURL), publishedAt: null });
      }
      rawSources.push(...related);
      const sources = normalizeResearchSources(rawSources, retrievedAt).slice(0, 5);
      if (sources.length > 0) {
        return {
          provider: 'duckduckgo',
          liveSearchUsed: true,
          knowledgeFallback: false,
          sourcesFound: sources.length,
          claimsChecked: false,
          crossChecked: false,
          verified: false,
          verificationNote: LIVE_SEARCH_RETRIEVAL_NOTE,
          summary: abstract,
          sources,
          results: related,
          retrievedAt
        };
      }
    }
  } catch { /* ignore */ }

  // Honest fallback: live web search unavailable or returned 0 external results
  return {
    provider: geminiFallbackText ? 'model_knowledge_fallback' : 'none',
    liveSearchUsed: false,
    knowledgeFallback: true,
    sourcesFound: 0,
    claimsChecked: false,
    crossChecked: false,
    verified: false,
    verificationNote: LIVE_SEARCH_FALLBACK_DISCLOSURE,
    sources: [],
    results: [],
    ...(geminiFallbackText ? { summary: geminiFallbackText } : {}),
    disclosure: LIVE_SEARCH_FALLBACK_DISCLOSURE,
    note: LIVE_SEARCH_FALLBACK_DISCLOSURE,
    retrievedAt
  };
}

async function fetchWeatherOpenMeteo({ city = '', lat, lon } = {}) {
  let latitude = Number(lat);
  let longitude = Number(lon);
  let placeLabel = String(city || '').trim();

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    const q = placeLabel || 'Patan, Gujarat';
    const geoResp = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=en&format=json`,
      { signal: AbortSignal.timeout(7000) }
    );
    const geo = geoResp.ok ? await geoResp.json() : null;
    const hit = geo?.results?.[0];
    if (!hit) return { ok: false, error: `Could not locate "${q}" for weather.` };
    latitude = hit.latitude;
    longitude = hit.longitude;
    placeLabel = [hit.name, hit.admin1, hit.country].filter(Boolean).join(', ');
  }

  const wResp = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=2`,
    { signal: AbortSignal.timeout(7000) }
  );
  if (!wResp.ok) return { ok: false, error: `Weather API HTTP ${wResp.status}` };
  const w = await wResp.json();
  return {
    ok: true,
    location: placeLabel || `${latitude},${longitude}`,
    current: w.current || {},
    daily: w.daily || {},
    units: w.current_units || {}
  };
}

function pushMeshNonBlocking(userId, cmd) {
  const workerUrl = String(globalThis.process?.env?.ARIX_WORKER_URL || 'https://arix-jarvis-realtime.fly.dev').replace(/\/+$/, '');
  fetch(`${workerUrl}/mesh-push`, {
    method: 'POST',
    headers: getWorkerPushHeaders(),
    body: JSON.stringify({ userId, type: 'mesh_command', command: cmd, targetDeviceId: cmd.targetDeviceId || 'all' }),
    signal: AbortSignal.timeout(2500)
  }).catch(() => {});
}

export async function executeMcpTool(name, args = {}, ctx = {}) {
  const normalizedName = typeof name === 'string' ? name.trim() : '';
  const tool = normalizedName && REGISTERED_MCP_TOOLS.has(normalizedName)
    ? MCP_TOOLS.find((t) => t.name === normalizedName)
    : null;
  if (!tool) {
    return {
      ok: false,
      isError: true,
      error: 'UNREGISTERED_TOOL_DENIED',
      verified: false,
      toolName: normalizedName,
      content: [{ type: 'text', text: `UNREGISTERED_TOOL_DENIED: ${normalizedName || '(empty)'}` }]
    };
  }
  name = normalizedName;

  const rawUid = ctx.authenticated && ctx.userId ? ctx.userId : (ctx.userId || args.userId || 'owner');
  const userId = String(rawUid).replace(/[^a-zA-Z0-9._:@-]/g, '_').slice(0, 64) || 'owner';

  // Enforce Pillar 10 3-Tier Security Gate on every MCP call (with atomic single-use token consumption)
  const effectiveRiskAction = name === 'desktop_mesh_action'
    ? mapDesktopCommandToRiskAction(args.commandType)
    : (name === 'phone_mesh_action'
        ? mapPhoneCommandToRiskAction(args.commandType)
        : (name === 'iot_home_control'
            ? mapIotCommandToRiskAction(args.domain, args.service)
            : (tool.riskAction || name)));
  const risk = evaluateActionPolicy(effectiveRiskAction, args);
  if (risk.blocked || risk.allowed === false || risk.tier === RISK_TIERS.DENIED) {
    return {
      ok: false,
      isError: true,
      blocked: true,
      verified: false,
      risk,
      error: 'ACTION_DENIED_BY_POLICY',
      content: [{ type: 'text', text: `Action denied by default policy (${effectiveRiskAction}): ${risk.reason}` }]
    };
  }
  if (risk.requiresConfirmation) {
    const check = await verifyAndConsumeConfirmationToken(
      args.confirmationToken,
      effectiveRiskAction,
      args,
      { userId }
    );
    if (!check.valid) {
      return {
        isError: false,
        requiresConfirmation: true,
        risk,
        confirmationToken: issueConfirmationToken(effectiveRiskAction, args, 180, { userId }),
        content: [{ type: 'text', text: `Tier 2 confirmation required before executing ${name}: ${risk.reason}` }]
      };
    }
  }

  // Support tools that define an inline async execute(args, ctx) handler (Google Calendar, Gmail, Tasks, etc.)
  if (typeof tool.execute === 'function') {
    try {
      const out = await tool.execute(args, { userId });
      const ok = out?.ok !== false && !out?.error;
      const verified = Boolean(out?.verified === true);
      return {
        ok,
        isError: !ok,
        verified,
        ...(out?.outcome ? { outcome: out.outcome } : {}),
        ...(out?.queued !== undefined ? { queued: Boolean(out.queued) } : {}),
        ...(out?.awaitingDeviceAck !== undefined ? { awaitingDeviceAck: Boolean(out.awaitingDeviceAck) } : {}),
        ...(out?.commandId ? { commandId: out.commandId } : {}),
        structuredContent: out,
        content: [{ type: 'text', text: JSON.stringify(out) }]
      };
    } catch (err) {
      return {
        ok: false,
        isError: true,
        verified: false,
        error: err?.message || 'execution error',
        content: [{ type: 'text', text: `Tool ${name} failed: ${err?.message || 'execution error'}` }]
      };
    }
  }

  switch (name) {
    case 'memory_search': {
      const episodic = await searchEpisodicMemory(userId, args.query || '', Number(args.limit || 6));
      const graph = await queryKnowledgeGraph(userId, args.query || '');
      return { isError: false, structuredContent: { episodic, graph }, content: [{ type: 'text', text: JSON.stringify({ episodic, graph }) }] };
    }
    case 'memory_upsert_entity': {
      const entity = await upsertGraphEntity(userId, args);
      return { isError: false, structuredContent: entity, content: [{ type: 'text', text: JSON.stringify(entity) }] };
    }
    case 'procedural_save_skill': {
      const skill = await saveProceduralSkill(userId, args);
      return { isError: false, structuredContent: skill, content: [{ type: 'text', text: JSON.stringify(skill) }] };
    }
    case 'swarm_execute': {
      const swarm = await runParallelAgentSwarm(args);
      return { isError: false, structuredContent: swarm, content: [{ type: 'text', text: swarm.synthesis }] };
    }
    case 'workflow_create': {
      try {
        const wf = await createWorkflow({ ...args, userId });
        return { isError: false, structuredContent: wf, content: [{ type: 'text', text: JSON.stringify(wf) }] };
      } catch (err) {
        return {
          ok: false,
          isError: true,
          verified: false,
          error: err?.code || 'DURABLE_STORE_UNAVAILABLE',
          content: [{ type: 'text', text: err?.message || 'DURABLE_STORE_UNAVAILABLE' }]
        };
      }
    }
    case 'web_research': {
      const search = await run3TierWebResearch(String(args.query || ''));
      const sources = Array.isArray(search.sources) ? search.sources : [];
      return {
        ok: true,
        isError: false,
        verified: false,
        claimsChecked: false,
        crossChecked: false,
        liveSearchUsed: Boolean(search.liveSearchUsed),
        knowledgeFallback: Boolean(search.knowledgeFallback),
        sourcesFound: Number(search.sourcesFound ?? sources.length),
        verificationNote: search.verificationNote || (search.liveSearchUsed ? LIVE_SEARCH_RETRIEVAL_NOTE : LIVE_SEARCH_FALLBACK_DISCLOSURE),
        sources,
        ...(search.disclosure ? { disclosure: search.disclosure } : {}),
        structuredContent: search,
        content: [{ type: 'text', text: JSON.stringify(search) }]
      };
    }
    case 'fetch_webpage': {
      const targetUrl = String(args.url || '').trim();
      const ssrfCheck = await assertSafePublicUrl(targetUrl);
      if (!ssrfCheck.ok) {
        return { isError: true, content: [{ type: 'text', text: 'Blocked non-public or invalid URL.' }] };
      }
      try {
        const resp = await fetch(`https://r.jina.ai/${targetUrl}`, {
          headers: { Accept: 'text/plain' },
          signal: AbortSignal.timeout(10_000)
        });
        const md = resp.ok ? (await resp.text()).slice(0, 6000) : '';
        const iso = inspectAndIsolateUntrustedText(md, 'webpage');
        return {
          isError: !resp.ok,
          structuredContent: { url: targetUrl, excerpt: md, tainted: iso.tainted },
          content: [{ type: 'text', text: md ? iso.isolated : `Failed to read ${targetUrl}` }]
        };
      } catch (e) {
        return { isError: true, content: [{ type: 'text', text: e?.message || 'Webpage fetch failed' }] };
      }
    }
    case 'weather_and_local': {
      const weather = await fetchWeatherOpenMeteo(args);
      return { isError: !weather.ok, structuredContent: weather, content: [{ type: 'text', text: JSON.stringify(weather) }] };
    }
    case 'reminder_schedule': {
      const safeUid = userId.replace(/[^a-zA-Z0-9._:@-]/g, '_');
      const nowMs = Date.now();
      let dueMs = Number.isFinite(Date.parse(args.dueIso || ''))
        ? Date.parse(args.dueIso)
        : (nowMs + Math.max(1, Number(args.inMinutes || 15)) * 60_000);
      if (dueMs < nowMs) dueMs = nowMs + 60_000;
      const reminder = {
        id: `rem_${crypto.randomBytes(4).toString('hex')}`,
        title: String(args.title || 'Reminder').slice(0, 160),
        note: String(args.note || '').slice(0, 300),
        dueAt: new Date(dueMs).toISOString(),
        dueMs,
        fired: false,
        createdAt: new Date(nowMs).toISOString()
      };
      const list = (await kvGetJson(`reminders:${safeUid}`, [])) || [];
      list.push(reminder);
      await kvSetJson(`reminders:${safeUid}`, list.slice(-60), 86400 * 30);
      return { isError: false, structuredContent: reminder, content: [{ type: 'text', text: JSON.stringify(reminder) }] };
    }
    case 'device_gui_plan': {
      const plan = await callTier2Core({
        systemPrompt: 'You are an Android GUI Agent. Return ONLY valid JSON. You may return 1-3 deterministic speculative steps in "steps" when consecutive controls are already visible: {"action":"click_node|type_text|tap|swipe|global_action|done","nodeId":0,"x":0,"y":0,"text":"","reason":"","steps":[{"action":"click_node|type_text","nodeId":0,"text":""}]}',
        messages: [{ role: 'user', content: `Goal: ${args.goal}\nActive App: ${args.activeApp || 'unknown'}\nUI Tree: ${JSON.stringify((args.uiTree || []).slice(0, 60))}` }],
        jsonMode: true,
        maxTokens: 320
      });
      return { isError: false, content: [{ type: 'text', text: plan.text }] };
    }
    case 'pstn_autonomous_call': {
      return {
        isError: false,
        structuredContent: { readyToDial: true, phone: args.phone, contact: args.contact, objective: args.objective },
        content: [{ type: 'text', text: `Authorized to dial ${args.contact || args.phone} via /api/pstn-call.` }]
      };
    }
    case 'visual_memory_search': {
      const visualHits = await searchVisualMemory(userId, args.query || '', 5);
      return { isError: false, structuredContent: { visualHits }, content: [{ type: 'text', text: JSON.stringify(visualHits) }] };
    }
    case 'visual_memory_save': {
      const saved = await indexVisualMemory(userId, args);
      return { isError: false, structuredContent: saved, content: [{ type: 'text', text: JSON.stringify(saved || {}) }] };
    }
    case 'zero_ask_brief': {
      const brief = args.eventTitle
        ? await precomputeZeroAskBrief(userId, {
            eventTitle: args.eventTitle,
            participants: args.participants || [],
            memoryHits: await searchEpisodicMemory(userId, args.eventTitle, 4)
          })
        : await getLatestZeroAskBrief(userId);
      return { isError: false, structuredContent: { brief }, content: [{ type: 'text', text: JSON.stringify(brief || { note: 'No pre-computed brief yet.' }) }] };
    }
    case 'digital_twin_rule': {
      const result = (args.contact && (args.tone || args.autonomy))
        ? await setContactAutonomyRule(userId, args)
        : await getContactAutonomyRule(userId, args.contact || '');
      return { isError: false, structuredContent: { result }, content: [{ type: 'text', text: JSON.stringify(result || {}) }] };
    }
    case 'iot_home_control': {
      const env = globalThis.process?.env || {};
      const haUrl = String(env.HOME_ASSISTANT_URL || '').trim().replace(/\/+$/, '');
      const haToken = String(env.HOME_ASSISTANT_TOKEN || '').trim();
      if (!haUrl || !haToken) {
        return { isError: false, structuredContent: { configured: false }, content: [{ type: 'text', text: 'Home Assistant is not configured (set HOME_ASSISTANT_URL and HOME_ASSISTANT_TOKEN).' }] };
      }
      const domain = String(args.domain || 'light').replace(/[^a-z0-9_]/gi, '');
      const service = String(args.service || 'turn_on').replace(/[^a-z0-9_]/gi, '');
      const resp = await fetch(`${haUrl}/api/services/${domain}/${service}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${haToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity_id: String(args.entityId || ''), ...(args.serviceData || {}) }),
        signal: AbortSignal.timeout(8000)
      });
      const text = await resp.text();
      return { isError: !resp.ok, structuredContent: { ok: resp.ok, status: resp.status, response: text.slice(0, 300) }, content: [{ type: 'text', text: resp.ok ? `Executed ${domain}.${service} on ${args.entityId}.` : text.slice(0, 300) }] };
    }
    case 'desktop_mesh_action':
    case 'phone_mesh_action': {
      const safeUid = userId.replace(/[^a-zA-Z0-9._:@-]/g, '_');
      const isPhone = name === 'phone_mesh_action';
      const mesh = (await kvGetJson(`mesh:${safeUid}`, { devices: {}, queue: [] })) || { devices: {}, queue: [] };
      const cmd = {
        id: `cmd_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
        commandType: String(args.commandType || (isPhone ? 'open_app' : 'get_active_window')),
        payload: args.payload || {},
        targetDeviceId: String(args.targetDeviceId || (isPhone ? 'android' : 'desktop')),
        acked: false,
        createdAt: new Date().toISOString()
      };
      mesh.queue = [...(mesh.queue || []), cmd].slice(-50);
      const persisted = await kvSetJsonDurable(`mesh:${safeUid}`, mesh, 86400 * 14);
      if (!persisted.ok) {
        return {
          ok: false,
          isError: true,
          verified: false,
          error: 'DURABLE_STORE_UNAVAILABLE',
          content: [{ type: 'text', text: 'DURABLE_STORE_UNAVAILABLE: Could not durably queue device mesh command.' }]
        };
      }
      pushMeshNonBlocking(safeUid, cmd);
      const outcomePayload = {
        ok: true,
        queued: true,
        awaitingDeviceAck: true,
        verified: false,
        outcome: 'queued_for_device',
        commandId: cmd.id,
        targetDeviceId: cmd.targetDeviceId,
        queuedCommand: cmd
      };
      return {
        ...outcomePayload,
        isError: false,
        structuredContent: outcomePayload,
        content: [{ type: 'text', text: JSON.stringify(outcomePayload) }]
      };
    }
    default:
      return {
        ok: false,
        isError: true,
        error: 'UNREGISTERED_TOOL_DENIED',
        verified: false,
        content: [{ type: 'text', text: `UNREGISTERED_TOOL_DENIED: Tool ${name} has no handler.` }]
      };
  }
}

export async function handleMcpJsonRpc(rpcBody, authCtx = {}) {
  const id = rpcBody?.id ?? null;
  const method = String(rpcBody?.method || '');
  const params = rpcBody?.params || {};

  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        serverInfo: { name: 'arix-jarvis-v46-mcp', version: '46.2.0' },
        capabilities: { tools: { listChanged: false }, resources: { listChanged: false } }
      }
    };
  }

  if (method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        tools: MCP_TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema }))
      }
    };
  }

  if (method === 'resources/list') {
    const allowCompat = process.env.ARIX_ALLOW_UNVERIFIED_COMPAT === '1';
    if (!authCtx.authenticated && !allowCompat) {
      return { jsonrpc: '2.0', id, error: { code: -32001, message: 'Authentication required to list user resources.' } };
    }
    const userId = String(authCtx.authenticated ? authCtx.userId : (authCtx.userId || 'owner')).replace(/[^a-zA-Z0-9._:@-]/g, '_').slice(0, 64) || 'owner';
    const brain = await loadUserMemory(userId);
    const wfs = await listWorkflows(userId);
    return {
      jsonrpc: '2.0',
      id,
      result: {
        resources: [
          { uri: `arix://memory/${userId}/graph`, name: 'Personal Knowledge Graph', mimeType: 'application/json' },
          { uri: `arix://memory/${userId}/skills`, name: `Procedural Skills (${brain.procedural?.length || 0})`, mimeType: 'application/json' },
          { uri: `arix://workflows/${userId}`, name: `Durable Workflows (${wfs.length})`, mimeType: 'application/json' }
        ]
      }
    };
  }

  if (method === 'tools/call') {
    const allowCompat = process.env.ARIX_ALLOW_UNVERIFIED_COMPAT === '1';
    if (!authCtx.authenticated && !allowCompat) {
      return { jsonrpc: '2.0', id, error: { code: -32001, message: 'Authentication required to execute MCP tools.' } };
    }
    const callArgs = { ...(params.arguments || {}) };
    if (authCtx.userId) callArgs.userId = authCtx.userId;
    const result = await executeMcpTool(params.name, callArgs, { userId: authCtx.userId, authenticated: Boolean(authCtx.authenticated) });
    return { jsonrpc: '2.0', id, result };
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${method}` }
  };
}
