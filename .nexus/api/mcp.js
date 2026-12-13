/**
 * Arix JARVIS V38 — Pillar 2: Universal Model Context Protocol (MCP) HTTP Endpoint
 * Route: /api/mcp (JSON-RPC 2.0)
 */
import { handleMcpJsonRpc, MCP_TOOLS } from '../../lib/jarvis/mcp-registry.js';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

export default async function handler(request) {
  if (request.method === 'GET') {
    return json({
      ok: true,
      protocol: 'MCP/2024-11-05',
      server: 'arix-jarvis-v38-mcp',
      toolCount: MCP_TOOLS.length,
      tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description }))
    });
  }
  if (request.method !== 'POST') return json({ ok: false, error: 'Method not allowed.' }, 405);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400);
  }

  const rpcResp = await handleMcpJsonRpc(body);
  return json(rpcResp, 200);
}
