/**
 * Arix JARVIS V38 — Pillar 2: Universal Model Context Protocol (MCP) Tool Server Registry
 *
 * Exposes all Arix capabilities via standard JSON-RPC 2.0 MCP methods:
 *   - initialize
 *   - tools/list
 *   - tools/call
 *   - resources/list
 *
 * Every tool carries a strict JSON Schema, risk tier classification, and typed execution handler.
 */
import { classifyActionRisk, verifyConfirmationToken } from './security-guardrails.js';
import {
  searchEpisodicMemory,
  queryKnowledgeGraph,
  upsertGraphEntity,
  saveProceduralSkill,
  loadUserMemory,
  searchVisualMemory
} from './memory-graph.js';
import {
  precomputeZeroAskBrief,
  getLatestZeroAskBrief,
  setContactAutonomyRule,
  getContactAutonomyRule
} from './proactive-engine.js';
import { kvGetJson, kvSetJson } from './state-store.js';
import { createWorkflow, listWorkflows } from './durable-workflows.js';
import { runParallelAgentSwarm, callTier2Core } from './cognitive-router.js';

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
    description: 'Run live web search via Tavily (if configured) + AI synthesis for up-to-date facts.',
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
    description: 'Initiate an autonomous cloud PSTN/Twilio/Exotel voice call (Tier 2: requires explicit confirmation token).',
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
    riskTier: 0,
    inputSchema: { type: 'object', properties: { hoursAhead: { type: 'number' } } },
    async execute({ hoursAhead = 48 } = {}, ctx) {
      return await fetchUpcomingCalendarEvents(ctx.userId || 'owner', { hoursAhead: Number(hoursAhead || 48) });
    }
  },
  {
    name: 'google_gmail_search',
    description: 'Searches recent emails from the user connected Gmail via OAuth.',
    riskTier: 0,
    inputSchema: { type: 'object', properties: { query: { type: 'string' }, maxResults: { type: 'number' } } },
    async execute({ query = 'newer_than:7d', maxResults = 8 } = {}, ctx) {
      return await fetchRecentGmailMessages(ctx.userId || 'owner', { query, maxResults: Number(maxResults || 8) });
    }
  },
  {
    name: 'desktop_mesh_action',
    description: 'Execute a real-time Second Body action on the user laptop (get_active_window, get_clipboard, set_clipboard, capture_screen, open_ide_file, browser_open_tabs, write_file).',
    riskAction: 'desktop_handoff',
    inputSchema: {
      type: 'object',
      properties: { userId: { type: 'string' }, commandType: { type: 'string' }, payload: { type: 'object' } },
      required: ['commandType']
    }
  }
];

async function runTavilySearch(query) {
  const key = String(globalThis.process?.env?.TAVILY_API_KEY || '').trim();
  if (!key) return { results: [], note: 'TAVILY_API_KEY not configured; falling back to LLM knowledge.' };
  const resp = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: key, query, max_results: 5, search_depth: 'basic' }),
    signal: AbortSignal.timeout(10_000)
  });
  if (!resp.ok) return { results: [] };
  const data = await resp.json();
  return { results: data?.results || [] };
}

export async function executeMcpTool(name, args = {}) {
  const tool = MCP_TOOLS.find((t) => t.name === name);
  if (!tool) {
    return { isError: true, content: [{ type: 'text', text: `Unknown MCP tool: ${name}` }] };
  }

  // Enforce Pillar 10 3-Tier Security Gate on every MCP call
  const risk = classifyActionRisk(tool.riskAction || name, args);
  if (risk.requiresConfirmation) {
    const check = verifyConfirmationToken(args.confirmationToken, tool.riskAction || name, args.payload || args);
    if (!check.valid) {
      return {
        isError: false,
        requiresConfirmation: true,
        risk,
        content: [{ type: 'text', text: `Tier 2 confirmation required before executing ${name}: ${risk.reason}` }]
      };
    }
  }

  const userId = String(args.userId || 'default');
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
      const wf = await createWorkflow({ userId, ...args });
      return { isError: false, structuredContent: wf, content: [{ type: 'text', text: JSON.stringify(wf) }] };
    }
    case 'web_research': {
      const search = await runTavilySearch(String(args.query || ''));
      return { isError: false, structuredContent: search, content: [{ type: 'text', text: JSON.stringify(search) }] };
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
    case 'desktop_mesh_action': {
      const safeUid = userId.replace(/[^a-zA-Z0-9._:-]/g, '_');
      const mesh = (await kvGetJson(`mesh:${safeUid}`, { devices: {}, queue: [] })) || { devices: {}, queue: [] };
      const cmd = {
        id: `cmd_${Date.now().toString(36)}`,
        commandType: String(args.commandType || 'get_active_window'),
        payload: args.payload || {},
        targetDeviceId: 'all',
        acked: false,
        createdAt: new Date().toISOString()
      };
      mesh.queue = [...(mesh.queue || []), cmd].slice(-50);
      await kvSetJson(`mesh:${safeUid}`, mesh, 86400 * 14);
      return { isError: false, structuredContent: { queued: cmd }, content: [{ type: 'text', text: JSON.stringify(cmd) }] };
    }
    default:
      return { isError: true, content: [{ type: 'text', text: `Tool ${name} has no handler.` }] };
  }
}

export async function handleMcpJsonRpc(rpcBody) {
  const id = rpcBody?.id ?? null;
  const method = String(rpcBody?.method || '');
  const params = rpcBody?.params || {};

  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        serverInfo: { name: 'arix-jarvis-v38-mcp', version: '38.0.0' },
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
    const userId = String(params.userId || 'default');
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
    const result = await executeMcpTool(params.name, params.arguments || {});
    return { jsonrpc: '2.0', id, result };
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${method}` }
  };
}
