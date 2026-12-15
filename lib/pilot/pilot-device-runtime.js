/**
 * Arix Pilot Universal Device Runtime & Action Receipt Ledger
 * (lib/pilot/pilot-device-runtime.js)
 *
 * Manages:
 *  - Paired devices, live capability discovery, heartbeat & revocation
 *  - Unified Action Protocol (actionId, idempotencyKey, permissionScope, receipt)
 *  - Offline pending action queue & automatic reconciliation when phone reconnects
 */

import { storeGetJson, storeSetJson } from './pilot-store.js';

const DEVICES_KEY = (ownerId) => `pilot:devices:${ownerId}`;
const RECEIPTS_KEY = (ownerId) => `pilot:receipts:${ownerId}`;
const PENDING_ACTIONS_KEY = (ownerId) => `pilot:pending_actions:${ownerId}`;

export async function registerOrHeartbeatDevice(ownerId, deviceInfo) {
  const devices = (await storeGetJson(DEVICES_KEY(ownerId), [])) || [];
  const now = new Date().toISOString();
  const deviceId = String(deviceInfo?.deviceId || deviceInfo?.device || 'android_primary')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 64);

  const existing = devices.find((d) => d.id === deviceId);
  const record = {
    id: deviceId,
    ownerId,
    platform: deviceInfo?.platform || 'android',
    name: deviceInfo?.device || existing?.name || 'Android Phone',
    permissions: deviceInfo?.perms || existing?.permissions || {},
    status: existing?.revokedAt ? 'revoked' : 'online',
    heartbeatAt: now,
    pairedAt: existing?.pairedAt || now,
    revokedAt: existing?.revokedAt || null
  };

  // Conservation optimization: skip Upstash write if device is already online with unchanged permissions & < 4 min since last write
  const prevMs = existing?.heartbeatAt ? new Date(existing.heartbeatAt).getTime() : 0;
  const permsChanged = JSON.stringify(existing?.permissions || {}) !== JSON.stringify(record.permissions || {});
  const needsPersist = !existing || existing.status !== record.status || permsChanged || (Date.now() - prevMs) >= 240_000;
  if (needsPersist) {
    const next = [record, ...devices.filter((d) => d.id !== deviceId)].slice(0, 12);
    await storeSetJson(DEVICES_KEY(ownerId), next);
  }

  // Pull any queued offline actions ready to reconcile now that the phone is online
  const pending = (await storeGetJson(PENDING_ACTIONS_KEY(ownerId), [])) || [];
  const toDispatch = record.status === 'online' ? pending.filter((a) => a.status === 'waiting_for_device' && (!a.deviceId || a.deviceId === deviceId)) : [];
  return { device: record, pendingActions: toDispatch };
}

export async function listDevices(ownerId) {
  const devices = (await storeGetJson(DEVICES_KEY(ownerId), [])) || [];
  const nowMs = Date.now();
  return devices.map((d) => {
    if (d.revokedAt) return { ...d, status: 'revoked' };
    const ageMs = nowMs - new Date(d.heartbeatAt || 0).getTime();
    return { ...d, status: ageMs <= 360_000 ? 'online' : 'offline' };
  });
}

export async function revokeDevice(ownerId, deviceId) {
  const devices = (await storeGetJson(DEVICES_KEY(ownerId), [])) || [];
  let found = null;
  const next = devices.map((d) => {
    if (d.id !== deviceId) return d;
    found = { ...d, status: 'revoked', revokedAt: new Date().toISOString() };
    return found;
  });
  await storeSetJson(DEVICES_KEY(ownerId), next);
  if (found) {
    const pending = (await storeGetJson(PENDING_ACTIONS_KEY(ownerId), [])) || [];
    const hasOtherActiveDevices = next.some((d) => !d.revokedAt && d.status !== 'revoked');
    const filtered = pending.filter((p) => {
      if (p.deviceId === deviceId) return false;
      if (!p.deviceId && !hasOtherActiveDevices) return false;
      return true;
    });
    if (filtered.length !== pending.length) {
      await storeSetJson(PENDING_ACTIONS_KEY(ownerId), filtered);
    }
  }
  return found;
}

export async function queueOfflineDeviceAction(ownerId, actionSpec) {
  const list = (await storeGetJson(PENDING_ACTIONS_KEY(ownerId), [])) || [];
  const idem = actionSpec.idempotencyKey || `act_idem_${Date.now()}`;
  const existing = list.find((x) => x.idempotencyKey && x.idempotencyKey === idem);
  if (existing) return existing;
  const item = {
    actionId: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    missionId: actionSpec.missionId || null,
    deviceId: actionSpec.deviceId || null,
    action: actionSpec.action,
    params: actionSpec.params || {},
    idempotencyKey: idem,
    status: 'waiting_for_device',
    createdAt: new Date().toISOString()
  };
  list.unshift(item);
  await storeSetJson(PENDING_ACTIONS_KEY(ownerId), list.slice(0, 50));
  return item;
}

export async function recordActionReceipt(ownerId, receipt) {
  const receipts = (await storeGetJson(RECEIPTS_KEY(ownerId), [])) || [];
  const entry = {
    receiptId: `rcpt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    actionId: receipt.actionId || null,
    missionId: receipt.missionId || null,
    action: receipt.action,
    params: receipt.params || {},
    ok: Boolean(receipt.ok),
    message: String(receipt.message || ''),
    verifiedAt: new Date().toISOString()
  };
  receipts.unshift(entry);
  await storeSetJson(RECEIPTS_KEY(ownerId), receipts.slice(0, 120));

  // Clear matching pending action if it was queued offline
  if (receipt.actionId) {
    const pending = (await storeGetJson(PENDING_ACTIONS_KEY(ownerId), [])) || [];
    const remaining = pending.filter((a) => a.actionId !== receipt.actionId);
    if (remaining.length !== pending.length) {
      await storeSetJson(PENDING_ACTIONS_KEY(ownerId), remaining);
    }
  }
  return entry;
}

export async function listActionReceipts(ownerId, limit = 30) {
  const receipts = (await storeGetJson(RECEIPTS_KEY(ownerId), [])) || [];
  return receipts.slice(0, limit);
}
