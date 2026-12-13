/**
 * Arix JARVIS V38 — Pillar 9: Multi-Device Unified Consciousness ("JARVIS Mesh") + IoT Bridge
 * Route: /api/jarvis-mesh
 *
 * Connects Android Phone + Web Studio + Desktop Companion Daemon + Smart Home (Home Assistant / MQTT / Webhook).
 */
import crypto from 'node:crypto';
import { kvGetJson, kvSetJson } from '../../lib/jarvis/state-store.js';
import { classifyActionRisk, verifyConfirmationToken, issueConfirmationToken } from '../../lib/jarvis/security-guardrails.js';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

async function loadMesh(userId) {
  return (await kvGetJson(`mesh:${userId}`, { devices: {}, queue: [] })) || { devices: {}, queue: [] };
}

async function saveMesh(userId, mesh) {
  if (mesh.queue.length > 50) mesh.queue = mesh.queue.slice(-50);
  await kvSetJson(`mesh:${userId}`, mesh, 86400 * 14);
}

export default async function handler(request) {
  const url = new URL(request.url);
  const qAction = (url.searchParams.get('action') || '').toLowerCase();
  const qUser = url.searchParams.get('userId') || 'default';

  if (request.method === 'GET') {
    const mesh = await loadMesh(qUser);
    if (qAction === 'poll') {
      const deviceId = url.searchParams.get('deviceId') || '';
      const pending = mesh.queue.filter((cmd) => !cmd.acked && (!cmd.targetDeviceId || cmd.targetDeviceId === deviceId || cmd.targetDeviceId === 'all'));
      return json({ ok: true, commands: pending, devices: Object.values(mesh.devices) });
    }
    return json({ ok: true, devices: Object.values(mesh.devices), pendingCommands: mesh.queue.filter((c) => !c.acked).length });
  }

  if (request.method !== 'POST') return json({ ok: false, error: 'Method not allowed.' }, 405);

  let body = {};
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'Invalid JSON body.' }, 400);
  }

  const action = String(body.action || qAction || '').toLowerCase();
  const userId = String(body.userId || qUser || 'default');
  const mesh = await loadMesh(userId);

  // 1. Register / heartbeat device (android, desktop, web)
  if (action === 'register_device' || action === 'heartbeat') {
    const deviceId = String(body.deviceId || `dev_${crypto.randomBytes(4).toString('hex')}`);
    mesh.devices[deviceId] = {
      deviceId,
      name: String(body.name || 'Arix Device').slice(0, 64),
      platform: String(body.platform || 'android'),
      capabilities: Array.isArray(body.capabilities) ? body.capabilities : [],
      activeApp: String(body.activeApp || ''),
      lastSeenAt: new Date().toISOString()
    };
    await saveMesh(userId, mesh);
    return json({ ok: true, device: mesh.devices[deviceId] });
  }

  // 2. Handoff / Dispatch command to another device (e.g., Phone -> Desktop open file/URL/run command)
  if (action === 'handoff' || action === 'dispatch') {
    const commandType = String(body.commandType || 'open_url');
    const risk = classifyActionRisk(commandType === 'shell' ? 'desktop_shell' : 'desktop_open_url', body.payload || {});
    if (risk.requiresConfirmation) {
      const check = verifyConfirmationToken(body.confirmationToken, 'desktop_shell', body.payload || {});
      if (!check.valid) {
        return json({
          ok: false,
          requiresConfirmation: true,
          risk,
          confirmationToken: issueConfirmationToken('desktop_shell', body.payload || {}),
          error: 'Tier 2 confirmation required for desktop shell execution.'
        }, 403);
      }
    }

    const item = {
      id: `cmd_${crypto.randomBytes(5).toString('hex')}`,
      fromDeviceId: String(body.fromDeviceId || 'unknown'),
      targetDeviceId: String(body.targetDeviceId || 'desktop'),
      commandType,
      payload: body.payload || {},
      acked: false,
      result: null,
      createdAt: new Date().toISOString()
    };
    mesh.queue.push(item);
    await saveMesh(userId, mesh);
    return json({ ok: true, command: item });
  }

  // 3. Acknowledge / report result from Desktop or Android device
  if (action === 'ack') {
    const cmd = mesh.queue.find((c) => c.id === body.commandId);
    if (!cmd) return json({ ok: false, error: 'Command not found.' }, 404);
    cmd.acked = true;
    cmd.result = body.result || { ok: true };
    cmd.ackedAt = new Date().toISOString();
    await saveMesh(userId, mesh);
    return json({ ok: true, command: cmd });
  }

  // 4. Smart Home & IoT Bridge (Home Assistant REST API / Webhook)
  if (action === 'iot_bridge') {
    const env = globalThis.process?.env || {};
    const haUrl = String(body.homeAssistantUrl || env.HOME_ASSISTANT_URL || '').trim().replace(/\/+$/, '');
    const haToken = String(body.homeAssistantToken || env.HOME_ASSISTANT_TOKEN || '').trim();
    const domain = String(body.domain || 'light').replace(/[^a-z0-9_]/gi, '');
    const service = String(body.service || 'turn_on').replace(/[^a-z0-9_]/gi, '');
    const entityId = String(body.entityId || '').trim();

    if (!haUrl || !haToken) {
      return json({
        ok: false,
        configured: false,
        error: 'Configure HOME_ASSISTANT_URL and HOME_ASSISTANT_TOKEN in Vercel env vars to control Home Assistant / Matter devices.'
      }, 503);
    }

    const resp = await fetch(`${haUrl}/api/services/${domain}/${service}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${haToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ entity_id: entityId, ...(body.serviceData || {}) }),
      signal: AbortSignal.timeout(10_000)
    });
    const text = await resp.text();
    return json({ ok: resp.ok, status: resp.status, domain, service, entityId, response: text.slice(0, 500) }, resp.ok ? 200 : 502);
  }

  return json({ ok: false, error: `Unknown jarvis-mesh action: ${action}` }, 400);
}
