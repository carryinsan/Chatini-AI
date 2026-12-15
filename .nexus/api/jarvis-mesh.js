/**
 * Arix JARVIS V45 — Pillar 9: Multi-Device Unified Consciousness ("JARVIS Mesh") + IoT Bridge
 * Route: /api/jarvis-mesh
 *
 * V45 Upgrades:
 *  - Pushes dispatched commands non-blocking to Fly.io Realtime Worker (`POST /mesh-push`) for <50ms instant delivery
 *  - Adds `action: "dispatch_and_wait"` (polls Redis up to 8s for `cmd.acked === true` so voice turns can read live laptop results)
 *  - Hardened with `auth-guard.js` identity resolution
 */
import crypto from 'node:crypto';
import { kvGetJson, kvSetJson } from '../../lib/jarvis/state-store.js';
import { classifyActionRisk, verifyAndConsumeConfirmationToken, issueConfirmationToken, mapDesktopCommandToRiskAction, mapIotCommandToRiskAction, isSafePublicUrl, assertSafePublicUrl } from '../../lib/jarvis/security-guardrails.js';
import { getWorkflow, updateWorkflowStep } from '../../lib/jarvis/durable-workflows.js';
import { resolveAuthenticatedUserId, sanitizeUserId, getWorkerPushHeaders, issueSignedDeviceToken } from '../../lib/jarvis/auth-guard.js';
import { authenticateArixSession } from './otp.js';

async function resolveMeshAuth(request, requestedUserId) {
  let auth = resolveAuthenticatedUserId(request, requestedUserId, 'owner');
  if (auth.ok && auth.authenticated) return auth;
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

async function loadMesh(userId) {
  return (await kvGetJson(`mesh:${userId}`, { devices: {}, queue: [] })) || { devices: {}, queue: [] };
}

async function saveMesh(userId, mesh) {
  if (mesh.queue.length > 50) mesh.queue = mesh.queue.slice(-50);
  await kvSetJson(`mesh:${userId}`, mesh, 86400 * 14);
}

function pushToWorkerNonBlocking(userId, command) {
  const workerUrl = String(globalThis.process?.env?.ARIX_WORKER_URL || 'https://arix-jarvis-realtime.fly.dev').replace(/\/+$/, '');
  fetch(`${workerUrl}/mesh-push`, {
    method: 'POST',
    headers: getWorkerPushHeaders(),
    body: JSON.stringify({
      userId,
      type: 'mesh_command',
      command,
      targetDeviceId: command.targetDeviceId || 'all'
    }),
    signal: AbortSignal.timeout(2500)
  }).catch(() => {});
}

export default async function handler(request) {
  const url = new URL(request.url);
  const qAction = (url.searchParams.get('action') || '').toLowerCase();
  const qUser = url.searchParams.get('userId') || 'owner';

  if (request.method === 'GET') {
    const auth = await resolveMeshAuth(request, qUser);
    if (!auth.ok) return json({ ok: false, error: auth.error }, 401);
    const mesh = await loadMesh(auth.userId);
    if (qAction === 'poll') {
      const deviceId = url.searchParams.get('deviceId') || '';
      const platform = url.searchParams.get('platform') || '';
      const pending = mesh.queue.filter((cmd) =>
        !cmd.acked && (
          !cmd.targetDeviceId ||
          cmd.targetDeviceId === 'all' ||
          cmd.targetDeviceId === deviceId ||
          (platform && cmd.targetDeviceId === platform)
        )
      );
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
  const auth = await resolveMeshAuth(request, body.userId || qUser);
  if (!auth.ok) return json({ ok: false, error: auth.error }, 401);
  const userId = auth.userId;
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
    // NEVER mint a signed arix1. device token unless caller identity was cryptographically verified
    if (auth.authenticated === true) {
      const deviceToken = issueSignedDeviceToken(userId, deviceId);
      return json({ ok: true, device: mesh.devices[deviceId], deviceToken });
    }
    return json({ ok: true, device: mesh.devices[deviceId] });
  }

  // 2. Handoff / Dispatch / Dispatch-and-Wait command to another device
  if (action === 'handoff' || action === 'dispatch' || action === 'dispatch_and_wait') {
    const commandType = String(body.commandType || 'open_url');
    const riskAction = mapDesktopCommandToRiskAction(commandType);
    const risk = classifyActionRisk(riskAction, body.payload || {});
    if (risk.requiresConfirmation) {
      const check = await verifyAndConsumeConfirmationToken(body.confirmationToken, riskAction, body.payload || {}, { userId });
      if (!check.valid) {
        return json({
          ok: false,
          requiresConfirmation: true,
          risk,
          confirmationToken: issueConfirmationToken(riskAction, body.payload || {}, 180, { userId }),
          error: `Tier 2 confirmation required for desktop ${commandType} execution.`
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
    pushToWorkerNonBlocking(userId, item);

    if (action === 'dispatch_and_wait') {
      const timeoutMs = Math.min(8000, Math.max(1000, Number(body.waitMs || 7500)));
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 250));
        const latest = await loadMesh(userId);
        const found = (latest.queue || []).find((c) => c.id === item.id);
        if (found?.acked) {
          return json({ ok: true, command: found, result: found.result, waitedMs: timeoutMs - Math.max(0, deadline - Date.now()) });
        }
      }
      return json({ ok: true, command: item, timedOut: true, note: 'Command queued and pushed, but device has not replied within timeout.' });
    }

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
    if (cmd.commandType === 'shadow_result' && cmd.payload?.workflowId) {
      const wf = await getWorkflow(cmd.payload.workflowId).catch(() => null);
      if (wf && wf.userId && wf.userId === userId) {
        await updateWorkflowStep(cmd.payload.workflowId, 1, {
          status: 'COMPLETED',
          output: { delivered: true, verifiedAck: true, meshCommandId: cmd.id, deviceResult: cmd.result, ackedAt: cmd.ackedAt }
        }).catch(() => {});
      }
    }
    return json({ ok: true, command: cmd });
  }

  // 4. Smart Home & IoT Bridge (Home Assistant REST API or Generic HTTPS Webhook)
  if (action === 'iot_bridge') {
    const env = globalThis.process?.env || {};
    const iotDomain = String(body.domain || 'light').replace(/[^a-z0-9_]/gi, '');
    const iotService = String(body.service || 'turn_on').replace(/[^a-z0-9_]/gi, '');
    const iotRiskAction = mapIotCommandToRiskAction(iotDomain, iotService);
    const iotRisk = classifyActionRisk(iotRiskAction, { domain: iotDomain, service: iotService, entityId: body.entityId });
    if (iotRisk.requiresConfirmation) {
      const iotPayload = { domain: iotDomain, service: iotService, entityId: String(body.entityId || '') };
      const check = await verifyAndConsumeConfirmationToken(body.confirmationToken, iotRiskAction, iotPayload, { userId });
      if (!check.valid) {
        return json({
          ok: false,
          requiresConfirmation: true,
          risk: iotRisk,
          confirmationToken: issueConfirmationToken(iotRiskAction, iotPayload, 180, { userId }),
          error: `Tier 2 confirmation required for sensitive IoT action ${iotDomain}.${iotService}.`
        }, 403);
      }
    }

    const webhookUrl = String(body.webhookUrl || '').trim();
    if (webhookUrl) {
      const whCheck = await assertSafePublicUrl(webhookUrl, { httpsOnly: true });
      if (!whCheck.ok) {
        return json({ ok: false, error: 'Webhook URL must be a valid public HTTPS endpoint.' }, 400);
      }
      const wResp = await fetch(webhookUrl, {
        method: 'POST',
        redirect: 'manual',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'arix_jarvis_iot',
          domain: String(body.domain || 'device'),
          service: String(body.service || 'trigger'),
          entityId: String(body.entityId || ''),
          data: body.serviceData || {}
        }),
        signal: AbortSignal.timeout(10_000)
      });
      const text = await wResp.text().catch(() => '');
      return json({ ok: wResp.ok, mode: 'webhook', status: wResp.status, response: text.slice(0, 500) }, wResp.ok ? 200 : 502);
    }

    if (body.homeAssistantUrl) {
      const haCheck = await assertSafePublicUrl(String(body.homeAssistantUrl).trim(), { httpsOnly: true });
      if (!haCheck.ok) {
        return json({ ok: false, error: 'homeAssistantUrl must be a valid public HTTPS endpoint.' }, 400);
      }
    }
    const customHaUrl = String(body.homeAssistantUrl || '').trim().replace(/\/+$/, '');
    const haUrl = customHaUrl || String(env.HOME_ASSISTANT_URL || '').trim().replace(/\/+$/, '');
    // Never forward server env HOME_ASSISTANT_TOKEN to a caller-supplied URL (prevents token exfiltration via SSRF)
    const haToken = customHaUrl
      ? String(body.homeAssistantToken || '').trim()
      : String(body.homeAssistantToken || env.HOME_ASSISTANT_TOKEN || '').trim();
    const domain = iotDomain;
    const service = iotService;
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
      redirect: 'manual',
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
