/**
 * Arix JARVIS V45.9 — Pillar 9: Multi-Device Unified Consciousness ("JARVIS Mesh") + IoT Bridge
 * Route: /api/jarvis-mesh
 *
 * V45.9 Security & Architecture Upgrades:
 *  - Fail-closed server-side token & device revocation enforced via `verifyAuthNotRevoked(auth)` (401 revoked / 503 store unavailable).
 *  - Mesh privacy on `GET ?action=poll`: `device_token` / `signed_device_token` callers receive ONLY `{ ok: true, commands, device }`
 *    (omitting the full account `devices` array; full `devices` remains on `action=list_devices`).
 *  - Strict structured ACK receipts on `POST action=ack`: requires `body.result` object with boolean `body.result.ok`,
 *    verifies `commandId`, target `deviceId`, and (if supplied) `operation`/`commandType`, rejecting malformed receipts with `400 INVALID_ACK_RECEIPT`.
 *  - Single-use 60-second WebSocket authentication tickets via `POST action=ws_ticket` (`wst_...`).
 *  - Owner-approved device pairing (`create_pairing_code` / `claim_pairing_code`) and durable `revoke_device`.
 */
import crypto from 'node:crypto';
import { kvGetJson, kvSetJson, kvSetJsonDurable, kvSetIfNotExists, kvDelete, isProductionRuntime } from '../../lib/jarvis/state-store.js';
import {
  RISK_TIERS,
  classifyActionRisk,
  evaluateActionPolicy,
  verifyAndConsumeConfirmationToken,
  issueConfirmationToken,
  mapDesktopCommandToRiskAction,
  mapIotCommandToRiskAction,
  assertSafePublicUrl
} from '../../lib/jarvis/security-guardrails.js';
import { getWorkflow, updateWorkflowStep, resolveWorkflowStepByDeviceAck } from '../../lib/jarvis/durable-workflows.js';
import {
  resolveAuthenticatedUserId,
  sanitizeUserId,
  sanitizeDeviceId,
  getWorkerPushHeaders,
  issueSignedDeviceToken,
  issueWsTicket,
  revokeDevice,
  revokeDeviceToken,
  verifyAuthNotRevoked,
  validateDevicePublicKeySpki,
  registerDevicePublicKey,
  getDevicePublicKey,
  rollbackDevicePublicKey,
  verifyDeviceProofOfPossession
} from '../../lib/jarvis/auth-guard.js';
import { authenticateArixSession } from './otp.js';

const PAIRING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ACCOUNT_LEVEL_SOURCES = new Set(['arix_session', 'admin', 'admin_secret', 'worker_secret', 'internal_worker']);
const ALLOWED_PLATFORMS = new Set(['desktop', 'android', 'phone', 'web']);

function normalizePlatform(raw, fallback = 'android') {
  const clean = String(raw || '').trim().toLowerCase();
  return ALLOWED_PLATFORMS.has(clean) ? clean : fallback;
}

function matchesTargetPlatform(targetDeviceId, devicePlatform) {
  const target = String(targetDeviceId || '').trim().toLowerCase();
  const plat = normalizePlatform(devicePlatform, '');
  if (!target || !plat) return false;
  return (
    plat === target ||
    (target === 'phone' && plat === 'android') ||
    (target === 'android' && plat === 'phone')
  );
}

function isDeviceTokenSource(source) {
  return source === 'device_token' || source === 'signed_device_token';
}

function isAccountLevelAuth(auth) {
  return Boolean(auth && auth.ok && auth.authenticated === true && ACCOUNT_LEVEL_SOURCES.has(auth.source));
}

function generatePairingCode() {
  const bytes = crypto.randomBytes(8);
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += PAIRING_ALPHABET[bytes[i] % PAIRING_ALPHABET.length];
  }
  return code;
}

async function resolveMeshAuth(request, requestedUserId, { requireAccountLevel = false } = {}) {
  let auth = resolveAuthenticatedUserId(request, requestedUserId, 'owner');
  if (auth.ok && auth.authenticated) {
    if (!requireAccountLevel || ACCOUNT_LEVEL_SOURCES.has(auth.source)) {
      return auth;
    }
  }
  if (!requireAccountLevel && (auth.source === 'invalid_bearer' || auth.source === 'invalid_admin')) return auth;
  try {
    const sess = await authenticateArixSession(request);
    if (sess?.authenticated && (sess.user?.id || sess.user?.uid)) {
      return {
        ok: true,
        authenticated: true,
        source: 'arix_session',
        deviceId: auth.deviceId || '',
        jti: '',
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

async function saveUserMesh(userId, mesh) {
  if (mesh.queue.length > 50) mesh.queue = mesh.queue.slice(-50);
  const res = await kvSetJsonDurable(`mesh:${userId}`, mesh, 86400 * 14);
  if (!res.ok || (isProductionRuntime() && !res.durable)) {
    return { ok: false, durable: false, error: res.error || 'DURABLE_STORE_UNAVAILABLE' };
  }
  return res;
}
const saveMesh = saveUserMesh;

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
    const revCheck = await verifyAuthNotRevoked(auth);
    if (!revCheck.ok) {
      return json(
        {
          ok: false,
          error: revCheck.error,
          revoked: Boolean(revCheck.revoked),
          ...(revCheck.storeUnavailable ? { storeUnavailable: true } : {})
        },
        revCheck.status || 401
      );
    }

    if (isDeviceTokenSource(auth.source)) {
      const pop = await verifyDeviceProofOfPossession(request, auth);
      if (!pop.ok) {
        return json(
          {
            ok: false,
            error: pop.error,
            popBound: Boolean(pop.popBound),
            ...(pop.storeUnavailable ? { storeUnavailable: true } : {})
          },
          pop.status || 401
        );
      }
    }

    const mesh = await loadMesh(auth.userId);
    if (qAction === 'poll') {
      const requestedDeviceId = String(url.searchParams.get('deviceId') || '').trim();
      if (isDeviceTokenSource(auth.source)) {
        if (!auth.deviceId) {
          return json({ ok: false, error: 'Device token missing bound deviceId.' }, 403);
        }
        if (requestedDeviceId && sanitizeDeviceId(requestedDeviceId, '') !== sanitizeDeviceId(auth.deviceId, '')) {
          return json({ ok: false, error: 'Forbidden: device token can only poll for its own deviceId.' }, 403);
        }
      }
      const effectiveDeviceId = isDeviceTokenSource(auth.source)
        ? sanitizeDeviceId(auth.deviceId || '', '')
        : requestedDeviceId;
      const registeredDevice = effectiveDeviceId ? (mesh.devices?.[effectiveDeviceId] || null) : null;
      const platform = isDeviceTokenSource(auth.source)
        ? normalizePlatform(registeredDevice?.platform, '')
        : normalizePlatform(url.searchParams.get('platform') || registeredDevice?.platform, '');
      const pending = mesh.queue.filter((cmd) => {
        if (cmd.acked) return false;
        const target = String(cmd.targetDeviceId || '').trim();
        const targetLower = target.toLowerCase();
        return (
          !target ||
          targetLower === 'all' ||
          (effectiveDeviceId && targetLower === effectiveDeviceId.toLowerCase()) ||
          matchesTargetPlatform(target, platform)
        );
      });
      if (!isAccountLevelAuth(auth)) {
        return json({ ok: true, commands: pending, device: registeredDevice });
      }
      return json({ ok: true, commands: pending, device: registeredDevice, devices: Object.values(mesh.devices) });
    }
    if (!isAccountLevelAuth(auth)) {
      const ownDeviceId = sanitizeDeviceId(auth.deviceId || '', '');
      const ownDevice = ownDeviceId ? (mesh.devices?.[ownDeviceId] || null) : null;
      const ownPlatform = normalizePlatform(ownDevice?.platform, '');
      const ownPending = mesh.queue.filter((cmd) => {
        if (cmd.acked) return false;
        const target = String(cmd.targetDeviceId || '').trim();
        const targetLower = target.toLowerCase();
        return (
          !target ||
          targetLower === 'all' ||
          (ownDeviceId && targetLower === ownDeviceId.toLowerCase()) ||
          matchesTargetPlatform(target, ownPlatform)
        );
      });
      return json({
        ok: true,
        device: ownDevice,
        devices: ownDevice ? [ownDevice] : [],
        pendingCommands: ownPending.length,
        commands: ownPending
      });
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

  // 0. Owner-Approved Pairing Claim (pre-auth: exchanges a single-use 5-min code + deviceId for a signed arix1. device token)
  if (action === 'claim_pairing_code') {
    const rawCode = String(body.pairingCode || body.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
    if (rawCode.length !== 8) {
      return json({ ok: false, error: 'A valid 8-character pairing code is required.' }, 400);
    }
    const rawDeviceId = String(body.deviceId || '').trim();
    if (!rawDeviceId) {
      return json({ ok: false, error: 'deviceId is required to claim a pairing code.' }, 400);
    }
    const deviceId = sanitizeDeviceId(rawDeviceId, '');
    if (!deviceId) {
      return json({ ok: false, error: 'Invalid deviceId.' }, 400);
    }

    const pairingRec = await kvGetJson(`pair_code:${rawCode}`, null);
    if (!pairingRec || !pairingRec.userId || (pairingRec.expiresAt && Date.now() > Number(pairingRec.expiresAt))) {
      return json({ ok: false, error: 'Pairing code is invalid or expired.' }, 401);
    }

    const rawPubKey = typeof body.publicKeySpkiB64 === 'string' ? body.publicKeySpkiB64.trim() : '';
    if (rawPubKey) {
      const keyCheck = validateDevicePublicKeySpki(rawPubKey);
      if (!keyCheck.ok) {
        return json({ ok: false, error: keyCheck.error || 'INVALID_PUBLIC_KEY_SPKI' }, 400);
      }
    }

    // Atomic single-use claim lock to prevent race conditions
    const claimed = await kvSetIfNotExists(`pair_claimed:${rawCode}`, deviceId, 360);
    if (!claimed) {
      return json({ ok: false, error: 'Pairing code has already been used.' }, 409);
    }

    const targetUserId = sanitizeUserId(pairingRec.userId, 'owner');
    let priorPubKeyRecord = null;
    let pubKeyWritten = false;
    let popBound = false;
    if (rawPubKey) {
      try {
        priorPubKeyRecord = await getDevicePublicKey(targetUserId, deviceId);
      } catch {
        await kvDelete(`pair_claimed:${rawCode}`).catch(() => {});
        return json({ ok: false, error: 'POP_KEY_STORE_UNAVAILABLE', storeUnavailable: true }, 503);
      }
      const pubRes = await registerDevicePublicKey(targetUserId, deviceId, rawPubKey);
      if (!pubRes.ok || (isProductionRuntime() && !pubRes.durable)) {
        const errCode = pubRes.error || 'DURABLE_STORE_UNAVAILABLE';
        const status = errCode === 'DURABLE_STORE_UNAVAILABLE' || (isProductionRuntime() && !pubRes.durable) ? 503 : 400;
        if (status === 503) {
          await kvDelete(`pair_claimed:${rawCode}`).catch(() => {});
        }
        return json({ ok: false, error: errCode }, status);
      }
      pubKeyWritten = true;
      popBound = true;
    }

    const mesh = await loadMesh(targetUserId);
    mesh.devices[deviceId] = {
      deviceId,
      name: String(body.name || pairingRec.deviceName || 'Paired Arix Device').slice(0, 64),
      platform: normalizePlatform(body.platform, normalizePlatform(pairingRec.platform, 'android')),
      capabilities: Array.isArray(body.capabilities) ? body.capabilities : [],
      activeApp: String(body.activeApp || ''),
      pairedAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
      revoked: false,
      popBound
    };
    const persisted = await saveUserMesh(targetUserId, mesh);
    if (!persisted.ok) {
      if (pubKeyWritten) {
        await rollbackDevicePublicKey(targetUserId, deviceId, priorPubKeyRecord).catch(() => {});
      }
      await kvDelete(`pair_claimed:${rawCode}`).catch(() => {});
      return json({ ok: false, error: 'DURABLE_STORE_UNAVAILABLE' }, 503);
    }
    await kvDelete(`pair_code:${rawCode}`);

    const deviceToken = issueSignedDeviceToken(targetUserId, deviceId);
    return json({
      ok: true,
      userId: targetUserId,
      deviceId,
      device: mesh.devices[deviceId],
      deviceToken,
      popBound
    });
  }

  const requireAccountLevel = action === 'create_pairing_code' || action === 'revoke_device';
  const auth = await resolveMeshAuth(request, body.userId || qUser, { requireAccountLevel });
  if (!auth.ok) return json({ ok: false, error: auth.error }, 401);
  const revCheck = await verifyAuthNotRevoked(auth);
  if (!revCheck.ok) {
    return json(
      {
        ok: false,
        error: revCheck.error,
        revoked: Boolean(revCheck.revoked),
        ...(revCheck.storeUnavailable ? { storeUnavailable: true } : {})
      },
      revCheck.status || 401
    );
  }

  const userId = auth.userId;
  const mesh = await loadMesh(userId);

  // 0a. Single-use 60-second WebSocket authentication ticket (`wst_...`)
  if (action === 'ws_ticket') {
    if (!auth.authenticated) {
      return json({ ok: false, error: 'Authenticated device or session required to mint a WebSocket ticket.' }, 401);
    }
    const requestedDeviceId = String(body.deviceId || '').trim();
    if (isDeviceTokenSource(auth.source)) {
      if (!auth.deviceId) {
        return json({ ok: false, error: 'Device token missing bound deviceId.' }, 403);
      }
      if (requestedDeviceId && sanitizeDeviceId(requestedDeviceId, '') !== sanitizeDeviceId(auth.deviceId, '')) {
        return json({ ok: false, error: 'Forbidden: device token can only mint a WS ticket for its own deviceId.' }, 403);
      }
      const pop = await verifyDeviceProofOfPossession(request, auth, body);
      if (!pop.ok) {
        return json({ ok: false, error: pop.error, popBound: Boolean(pop.popBound), ...(pop.storeUnavailable ? { storeUnavailable: true } : {}) }, pop.status || 401);
      }
    }
    const ticketDeviceId = isDeviceTokenSource(auth.source)
      ? sanitizeDeviceId(auth.deviceId, '')
      : sanitizeDeviceId(requestedDeviceId || auth.deviceId || '', '');
    const minted = await issueWsTicket({
      userId,
      deviceId: ticketDeviceId,
      jti: auth.jti || '',
      iat: auth.iat || Math.floor(Date.now() / 1000),
      ttlSeconds: 60
    });
    if (!minted.ok) {
      return json({ ok: false, error: minted.error || 'DURABLE_STORE_UNAVAILABLE' }, 503);
    }
    return json({
      ok: true,
      ticket: minted.ticket,
      userId: minted.userId,
      deviceId: minted.deviceId,
      ttlSeconds: minted.ttlSeconds,
      expiresAt: minted.expiresAt,
      durable: minted.durable
    });
  }

  // 0b. Create Owner-Approved Pairing Code (account-level auth only: arix_session, admin, or worker_secret)
  if (action === 'create_pairing_code') {
    if (!isAccountLevelAuth(auth)) {
      return json({ ok: false, error: 'Forbidden: account-level authentication (session, admin, or worker) is required to create a pairing code.' }, 403);
    }
    const pairingCode = generatePairingCode();
    const ttlSeconds = 300;
    const expiresAt = Date.now() + ttlSeconds * 1000;
    const persisted = await kvSetJsonDurable(`pair_code:${pairingCode}`, {
      userId,
      deviceName: String(body.deviceName || body.name || '').slice(0, 64),
      platform: normalizePlatform(body.platform, ''),
      createdBy: auth.source,
      createdAt: new Date().toISOString(),
      expiresAt
    }, ttlSeconds);
    if (!persisted.ok || (isProductionRuntime() && !persisted.durable)) {
      return json({ ok: false, error: 'DURABLE_STORE_UNAVAILABLE' }, 503);
    }
    return json({
      ok: true,
      pairingCode,
      userId,
      deviceName: String(body.deviceName || body.name || '').slice(0, 64) || null,
      expiresInSeconds: ttlSeconds,
      expiresAt: new Date(expiresAt).toISOString()
    });
  }

  // 0c. Server-Side Device & Token Revocation (account-level auth only)
  if (action === 'revoke_device') {
    if (!isAccountLevelAuth(auth)) {
      return json({ ok: false, error: 'Forbidden: account-level authentication is required to revoke a device.' }, 403);
    }
    const targetDeviceId = sanitizeDeviceId(body.deviceId || '', '');
    const targetJti = String(body.jti || '').trim().slice(0, 80);
    if (!targetDeviceId && !targetJti) {
      return json({ ok: false, error: 'deviceId or jti is required.' }, 400);
    }
    if (targetDeviceId) {
      const devRev = await revokeDevice(userId, targetDeviceId);
      if (!devRev.ok) {
        return json({ ok: false, error: devRev.error || 'DURABLE_STORE_UNAVAILABLE' }, 503);
      }
      if (mesh.devices[targetDeviceId]) {
        mesh.devices[targetDeviceId] = {
          ...mesh.devices[targetDeviceId],
          revoked: true,
          revokedAt: new Date().toISOString()
        };
        const persisted = await saveUserMesh(userId, mesh);
        if (!persisted.ok) {
          return json({ ok: false, error: 'DURABLE_STORE_UNAVAILABLE' }, 503);
        }
      }
    }
    if (targetJti) {
      const tokRev = await revokeDeviceToken(targetJti);
      if (!tokRev.ok) {
        return json({ ok: false, error: tokRev.error || 'DURABLE_STORE_UNAVAILABLE' }, 503);
      }
    }
    return json({
      ok: true,
      revoked: true,
      deviceId: targetDeviceId || null,
      jti: targetJti || null
    });
  }

  // 1. Register / heartbeat device (android, desktop, web)
  if (action === 'register_device' || action === 'heartbeat') {
    const requestedDeviceId = String(body.deviceId || '').trim();
    if (isDeviceTokenSource(auth.source)) {
      if (!auth.deviceId) {
        return json({ ok: false, error: 'Device token missing bound deviceId.' }, 403);
      }
      if (requestedDeviceId && sanitizeDeviceId(requestedDeviceId, '') !== sanitizeDeviceId(auth.deviceId, '')) {
        return json({ ok: false, error: 'Forbidden: device token can only register or heartbeat its own deviceId.' }, 403);
      }
      const pop = await verifyDeviceProofOfPossession(request, auth, body);
      if (!pop.ok) {
        return json(
          {
            ok: false,
            error: pop.error,
            popBound: Boolean(pop.popBound),
            storeUnavailable: pop.status === 503
          },
          pop.status || 401
        );
      }
    }
    const deviceId = isDeviceTokenSource(auth.source)
      ? sanitizeDeviceId(auth.deviceId, 'device')
      : sanitizeDeviceId(requestedDeviceId || `dev_${crypto.randomBytes(4).toString('hex')}`, 'device');

    let popBound = Boolean(mesh.devices[deviceId]?.popBound);
    let priorPubKeyRecord = null;
    let pubKeyWritten = false;
    const rawPubKey = action === 'register_device' && typeof body.publicKeySpkiB64 === 'string'
      ? body.publicKeySpkiB64.trim()
      : '';
    if (rawPubKey) {
      try {
        priorPubKeyRecord = await getDevicePublicKey(userId, deviceId);
      } catch {
        return json({ ok: false, error: 'POP_KEY_STORE_UNAVAILABLE', storeUnavailable: true }, 503);
      }
      const pubRes = await registerDevicePublicKey(userId, deviceId, rawPubKey);
      if (!pubRes.ok || (isProductionRuntime() && !pubRes.durable)) {
        const errCode = pubRes.error || 'DURABLE_STORE_UNAVAILABLE';
        const status = errCode === 'DURABLE_STORE_UNAVAILABLE' || (isProductionRuntime() && !pubRes.durable) ? 503 : 400;
        return json({ ok: false, error: errCode }, status);
      }
      pubKeyWritten = true;
      popBound = true;
    }

    const existingDevice = mesh.devices[deviceId] || null;
    const existingBoundPlatform = normalizePlatform(existingDevice?.platform, '');
    const resolvedPlatform = (isDeviceTokenSource(auth.source) && existingBoundPlatform)
      ? existingBoundPlatform
      : normalizePlatform(body.platform, existingBoundPlatform || 'android');

    mesh.devices[deviceId] = {
      ...(existingDevice || {}),
      deviceId,
      name: String(body.name || existingDevice?.name || 'Arix Device').slice(0, 64),
      platform: resolvedPlatform,
      capabilities: Array.isArray(body.capabilities) ? body.capabilities : (existingDevice?.capabilities || []),
      activeApp: String(body.activeApp || ''),
      revoked: false,
      popBound,
      lastSeenAt: new Date().toISOString()
    };
    const persisted = await saveUserMesh(userId, mesh);
    if (!persisted.ok) {
      if (pubKeyWritten) {
        await rollbackDevicePublicKey(userId, deviceId, priorPubKeyRecord).catch(() => {});
      }
      return json({ ok: false, error: 'DURABLE_STORE_UNAVAILABLE' }, 503);
    }
    // Mint a fresh signed device token only for account-level authenticated callers (or same bound device)
    if (auth.authenticated === true && isAccountLevelAuth(auth)) {
      const deviceToken = issueSignedDeviceToken(userId, deviceId);
      return json({ ok: true, device: mesh.devices[deviceId], deviceToken, ...(popBound ? { popBound: true } : {}) });
    }
    return json({ ok: true, device: mesh.devices[deviceId], ...(popBound ? { popBound: true } : {}) });
  }

  // 2. Handoff / Dispatch / Dispatch-and-Wait command to another device
  if (action === 'handoff' || action === 'dispatch' || action === 'dispatch_and_wait') {
    if (isDeviceTokenSource(auth.source) && (action === 'handoff' || action === 'dispatch' || action === 'dispatch_and_wait')) {
      const pop = await verifyDeviceProofOfPossession(request, auth, body);
      if (!pop.ok) {
        return json({ ok: false, error: pop.error, popBound: Boolean(pop.popBound), ...(pop.storeUnavailable ? { storeUnavailable: true } : {}) }, pop.status || 401);
      }
    }
    const commandType = String(body.commandType || 'open_url');
    const riskAction = mapDesktopCommandToRiskAction(commandType);
    const risk = evaluateActionPolicy(riskAction, body.payload || {});
    if (risk.blocked || risk.allowed === false || risk.tier === RISK_TIERS.DENIED) {
      return json({ ok: false, blocked: true, risk, error: risk.reason }, 403);
    }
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
      fromDeviceId: String(isDeviceTokenSource(auth.source) ? (auth.deviceId || 'unknown') : (body.fromDeviceId || 'unknown')),
      targetDeviceId: String(body.targetDeviceId || 'desktop'),
      commandType,
      payload: body.payload || {},
      acked: false,
      result: null,
      createdAt: new Date().toISOString()
    };
    mesh.queue.push(item);
    const persisted = await saveUserMesh(userId, mesh);
    if (!persisted.ok) {
      return json({ ok: false, error: 'DURABLE_STORE_UNAVAILABLE' }, 503);
    }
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

  // 3. Acknowledge / report result from Desktop or Android device (strict ACK receipt + device-bound authorization)
  if (action === 'ack') {
    const requestedDeviceId = String(body.deviceId || '').trim();
    if (isDeviceTokenSource(auth.source)) {
      if (!auth.deviceId) {
        return json({ ok: false, error: 'Device token missing bound deviceId.' }, 403);
      }
      if (requestedDeviceId && sanitizeDeviceId(requestedDeviceId, '') !== sanitizeDeviceId(auth.deviceId, '')) {
        return json({ ok: false, error: 'Forbidden: device token cannot acknowledge on behalf of another deviceId.' }, 403);
      }
      const pop = await verifyDeviceProofOfPossession(request, auth, body);
      if (!pop.ok) {
        return json({ ok: false, error: pop.error, popBound: Boolean(pop.popBound), ...(pop.storeUnavailable ? { storeUnavailable: true } : {}) }, pop.status || 401);
      }
    }

    const commandId = String(body.commandId || '').trim();
    if (!commandId) {
      return json({ ok: false, error: 'INVALID_ACK_RECEIPT', detail: 'commandId is required.' }, 400);
    }

    if (
      !body.result ||
      typeof body.result !== 'object' ||
      Array.isArray(body.result) ||
      typeof body.result.ok !== 'boolean' ||
      typeof body.result.operation !== 'string' ||
      body.result.operation.trim().length === 0
    ) {
      return json({
        ok: false,
        error: 'INVALID_ACK_RECEIPT',
        detail: 'A structured result object with boolean result.ok and non-empty string result.operation is required.'
      }, 400);
    }

    if (body.result.commandId && String(body.result.commandId).trim() !== commandId) {
      return json({
        ok: false,
        error: 'INVALID_ACK_RECEIPT',
        detail: 'result.commandId does not match commandId.'
      }, 400);
    }

    const cmd = mesh.queue.find((c) => c.id === commandId);
    if (!cmd) return json({ ok: false, error: 'Command not found.' }, 404);

    // Strictly verify result.operation matches queued cmd.commandType (case-insensitive trimmed match)
    const suppliedOp = body.result.operation.trim();
    if (!cmd.commandType || suppliedOp.toLowerCase() !== String(cmd.commandType).trim().toLowerCase()) {
      return json({
        ok: false,
        error: 'INVALID_ACK_RECEIPT',
        detail: `result.operation (${suppliedOp}) does not match queued command (${cmd.commandType || 'unknown'}).`
      }, 400);
    }

    // Verify targetDeviceId match (normalized to match server.mjs: case-insensitive, phone/android alias, worker ackPlatform)
    const ackDeviceId = requestedDeviceId || auth.deviceId || '';
    const target = String(cmd.targetDeviceId || '').trim();
    const targetLower = target.toLowerCase();
    if (targetLower && targetLower !== 'all') {
      const boundDid = sanitizeDeviceId(ackDeviceId, '');
      const ackDevLower = boundDid.toLowerCase();
      const ackPlatform = isDeviceTokenSource(auth.source)
        ? normalizePlatform(mesh.devices?.[boundDid]?.platform, '')
        : (isAccountLevelAuth(auth)
            ? normalizePlatform(body.ackPlatform || body.platform || mesh.devices?.[boundDid]?.platform, '')
            : normalizePlatform(mesh.devices?.[boundDid]?.platform, ''));
      const isPlatformTarget = ALLOWED_PLATFORMS.has(targetLower);
      const matchesDevice = Boolean(ackDevLower) && sanitizeDeviceId(target, '').toLowerCase() === ackDevLower;
      const matchesPlatform = matchesTargetPlatform(target, ackPlatform);
      const matchesTarget = isPlatformTarget ? (matchesPlatform || matchesDevice) : matchesDevice;
      if (!matchesTarget) {
        return json({ ok: false, error: 'Forbidden: command is targeted to a different device.' }, 403);
      }
    }

    // Atomic order: resolve linked workflow BEFORE saving command as acknowledged (never swallow workflow errors)
    let workflowResolution = null;
    try {
      workflowResolution = await resolveWorkflowStepByDeviceAck(userId, cmd.id, ackDeviceId, body.result);
    } catch (wfErr) {
      const errCode = wfErr?.code || wfErr?.message || 'WORKFLOW_RESOLUTION_FAILED';
      const status = errCode === 'DURABLE_STORE_UNAVAILABLE' || errCode === 'WORKFLOW_LOCK_TIMEOUT' ? 503 : 409;
      return json({ ok: false, error: errCode }, status);
    }

    const hasLinkedWorkflow = Boolean(cmd.payload?.workflowId) || (workflowResolution && workflowResolution.error !== 'NO_MATCHING_WORKFLOW_STEP');
    if (hasLinkedWorkflow && (!workflowResolution || workflowResolution.ok !== true)) {
      const errCode = workflowResolution?.error || 'WORKFLOW_RESOLUTION_FAILED';
      const status = errCode === 'DURABLE_STORE_UNAVAILABLE' || errCode === 'WORKFLOW_LOCK_TIMEOUT' ? 503 : 409;
      return json({ ok: false, error: errCode, workflowResolution }, status);
    }

    cmd.acked = true;
    cmd.result = body.result;
    cmd.ackedAt = new Date().toISOString();
    if (ackDeviceId) cmd.ackedByDeviceId = ackDeviceId;
    const persisted = await saveUserMesh(userId, mesh);
    if (!persisted.ok) {
      return json({ ok: false, error: 'DURABLE_STORE_UNAVAILABLE' }, 503);
    }

    return json({ ok: true, command: cmd, workflowResolution });
  }

  // 4. Smart Home & IoT Bridge (Home Assistant REST API or Generic HTTPS Webhook)
  if (action === 'iot_bridge') {
    if (isDeviceTokenSource(auth.source)) {
      const pop = await verifyDeviceProofOfPossession(request, auth, body);
      if (!pop.ok) {
        return json({ ok: false, error: pop.error, popBound: Boolean(pop.popBound), ...(pop.storeUnavailable ? { storeUnavailable: true } : {}) }, pop.status || 401);
      }
    }
    const env = globalThis.process?.env || {};
    const iotDomain = String(body.domain || 'light').replace(/[^a-z0-9_]/gi, '');
    const iotService = String(body.service || 'turn_on').replace(/[^a-z0-9_]/gi, '');
    const iotRiskAction = mapIotCommandToRiskAction(iotDomain, iotService);
    const iotRisk = evaluateActionPolicy(iotRiskAction, { domain: iotDomain, service: iotService, entityId: body.entityId });
    if (iotRisk.blocked || iotRisk.allowed === false || iotRisk.tier === RISK_TIERS.DENIED) {
      return json({ ok: false, blocked: true, risk: iotRisk, error: iotRisk.reason }, 403);
    }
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
