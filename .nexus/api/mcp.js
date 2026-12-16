/**
 * Arix JARVIS V45 — Pillar 2: Universal Model Context Protocol (MCP) HTTP Endpoint
 * Route: /api/mcp (JSON-RPC 2.0)
 */
import { handleMcpJsonRpc, MCP_TOOLS } from '../../lib/jarvis/mcp-registry.js';
import { resolveAuthenticatedUserId, sanitizeUserId, verifyAuthNotRevoked } from '../../lib/jarvis/auth-guard.js';
import { authenticateArixSession } from './otp.js';

async function resolveRouteAuth(request, requestedUserId) {
  const auth = resolveAuthenticatedUserId(request, requestedUserId, 'owner');
  if (auth.ok && auth.authenticated) {
    const rev = await verifyAuthNotRevoked(auth);
    if (!rev.ok) {
      return { ok: false, authenticated: false, source: 'revoked', error: rev.error || 'Device or session token has been revoked.' };
    }
    return auth;
  }
  if (auth.source === 'invalid_bearer' || auth.source === 'invalid_admin') return auth;
  try {
    const sess = await authenticateArixSession(request);
    if (sess?.authenticated && (sess.user?.id || sess.user?.uid)) {
      return {
        ok: true,
        authenticated: true,
        source: 'arix_session',
        deviceId: auth.deviceId || '',
        userId: sanitizeUserId(sess.user.id || sess.user.uid, 'owner')
      };
    }
  } catch { /* ignore */ }
  return auth;
}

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
      server: 'arix-jarvis-v45-mcp',
      toolCount: MCP_TOOLS.length,
      tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description, riskAction: t.riskAction || t.name }))
    });
  }
  if (request.method !== 'POST') return json({ ok: false, error: 'Method not allowed.' }, 405);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400);
  }

  const reqUid = body?.params?.arguments?.userId || body?.params?.userId || 'owner';
  const auth = await resolveRouteAuth(request, reqUid);
  if (!auth.ok) return json({ jsonrpc: '2.0', id: body?.id ?? null, error: { code: -32001, message: auth.error } }, 401);

  const rpcResp = await handleMcpJsonRpc(body, auth);
  return json(rpcResp, 200);
}
