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
  loadUserMemory
} from './memory-graph.js';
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
        systemPrompt: 'You are an Android GUI Agent. Return ONLY valid JSON: {"action":"click_node|type_text|tap|swipe|global_action|done","nodeId":0,"x":0,"y":0,"text":"","reason":""}',
        messages: [{ role: 'user', content: `Goal: ${args.goal}\nActive App: ${args.activeApp || 'unknown'}\nUI Tree: ${JSON.stringify((args.uiTree || []).slice(0, 60))}` }],
        jsonMode: true,
        maxTokens: 250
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
