/**
 * Arix Pilot Durable Always-On Cloud Workflow Scheduler
 * (lib/pilot/pilot-workflow-scheduler.js)
 *
 * - Persists future & recurring workflows in Upstash Redis independently of browser/phone.
 * - Automatically creates a 15-minute Pre-Flight Phone-On Reminder whenever a scheduled
 *   task requires the physical phone (open app, local file, WhatsApp, SIM call, settings).
 * - Prevents duplicate execution via idempotency keys.
 * - Supports pause, resume, cancel, reschedule, and Vercel Cron / heartbeat ticks.
 */

import { storeGetJson, storeSetJson } from './pilot-store.js';

const WORKFLOWS_KEY = (ownerId) => `pilot:workflows:${ownerId}`;
const GLOBAL_INDEX_KEY = 'pilot:workflows_global_owners';

export async function listWorkflows(ownerId) {
  return (await storeGetJson(WORKFLOWS_KEY(ownerId), [])) || [];
}

export async function createDurableWorkflow(ownerId, input) {
  const workflows = await listWorkflows(ownerId);
  const now = new Date();
  const scheduledAt = input.scheduledAt || new Date(now.getTime() + 60 * 60 * 1000).toISOString();
  const schedMs = new Date(scheduledAt).getTime();
  const requiresPhysicalDevice = Boolean(input.requiresPhysicalDevice);
  const prePhoneAlertAt = requiresPhysicalDevice
    ? new Date(Math.max(now.getTime() + 60_000, schedMs - 15 * 60 * 1000)).toISOString()
    : null;

  const wf = {
    id: `wf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    ownerId,
    missionId: input.missionId || null,
    objective: String(input.objective || 'Scheduled Task').slice(0, 220),
    timezone: input.timezone || 'Asia/Kolkata',
    scheduledAt,
    nextRunAt: scheduledAt,
    recurrence: input.recurrence || null, // null | daily | weekly | monthly
    requiresPhysicalDevice,
    prePhoneAlertAt,
    prePhoneAlertSent: false,
    prePhoneAlert5mSent: false,
    deviceActionPayload: input.deviceActionPayload || null,
    artifactId: input.artifactId || null,
    status: 'scheduled', // scheduled | paused | waiting_for_device | completed | failed | cancelled
    idempotencyKey: `idem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    attempts: 0,
    maxAttempts: 3,
    history: [],
    createdAt: now.toISOString(),
    updatedAt: now.toISOString()
  };

  workflows.unshift(wf);
  await storeSetJson(WORKFLOWS_KEY(ownerId), workflows.slice(0, 80));

  // Register owner in global cron owner index
  const owners = (await storeGetJson(GLOBAL_INDEX_KEY, [])) || [];
  if (!owners.includes(ownerId)) {
    owners.push(ownerId);
    await storeSetJson(GLOBAL_INDEX_KEY, owners.slice(-500));
  }

  return wf;
}

export async function updateWorkflowState(ownerId, workflowId, patch) {
  const workflows = await listWorkflows(ownerId);
  let updated = null;
  const next = workflows.map((wf) => {
    if (wf.id !== workflowId) return wf;
    updated = { ...wf, ...patch, updatedAt: new Date().toISOString() };
    return updated;
  });
  if (updated) {
    await storeSetJson(WORKFLOWS_KEY(ownerId), next);
  }
  return updated;
}

function computeNextRecurrenceIso(currentIso, recurrence) {
  const d = new Date(currentIso);
  if (recurrence === 'daily') d.setDate(d.getDate() + 1);
  else if (recurrence === 'weekly') d.setDate(d.getDate() + 7);
  else if (recurrence === 'monthly') d.setMonth(d.getMonth() + 1);
  else return null;
  return d.toISOString();
}

/**
 * Evaluates due workflows AND 15-minute Pre-Flight Phone-On Reminders for an owner.
 * Called automatically by Vercel Cron, browser heartbeat, or Android APK watchdog.
 */
export async function processDueWorkflowsForOwner(ownerId, deviceOnline = false) {
  const workflows = await listWorkflows(ownerId);
  const nowMs = Date.now();
  const prePhoneAlerts = [];
  const readyForDevice = [];
  const executedCloud = [];
  let changed = false;

  for (const wf of workflows) {
    if (wf.status !== 'scheduled' && wf.status !== 'waiting_for_device') continue;

    // 1A. Fire 15-minute Pre-Flight Phone-On Reminder BEFORE physical-phone tasks
    const runAtMs = new Date(wf.nextRunAt).getTime();
    const minsLeft = Math.max(1, Math.round((runAtMs - nowMs) / 60_000));
    if (
      wf.requiresPhysicalDevice &&
      wf.prePhoneAlertAt &&
      !wf.prePhoneAlertSent &&
      nowMs >= new Date(wf.prePhoneAlertAt).getTime() &&
      nowMs < runAtMs
    ) {
      wf.prePhoneAlertSent = true;
      changed = true;
      const alertMsg = `Heads up! In about ${minsLeft} minutes Arix needs your physical phone turned ON and connected to run: "${wf.objective}". Please keep your phone powered on.`;
      prePhoneAlerts.push({
        workflowId: wf.id,
        stage: '15m',
        message: alertMsg,
        scheduledAt: wf.nextRunAt
      });
      wf.history.push({
        at: new Date().toISOString(),
        event: 'pre_phone_on_reminder_15m',
        detail: alertMsg
      });
    }

    // 1B. Fire 5-minute Final Pre-Flight Phone-On Reminder for physical-phone tasks
    if (
      wf.requiresPhysicalDevice &&
      !wf.prePhoneAlert5mSent &&
      nowMs >= (runAtMs - 5 * 60 * 1000) &&
      nowMs < runAtMs
    ) {
      wf.prePhoneAlert5mSent = true;
      changed = true;
      const finalMsg = `Final reminder (${minsLeft} min left): Please keep your phone powered ON and connected so Arix can run "${wf.objective}".`;
      prePhoneAlerts.push({
        workflowId: wf.id,
        stage: '5m',
        message: finalMsg,
        scheduledAt: wf.nextRunAt
      });
      wf.history.push({
        at: new Date().toISOString(),
        event: 'pre_phone_on_reminder_5m',
        detail: finalMsg
      });
    }

    // 2. Check if scheduled execution time has arrived
    if (nowMs >= new Date(wf.nextRunAt).getTime()) {
      if (wf.requiresPhysicalDevice && !deviceOnline) {
        if (wf.status !== 'waiting_for_device') {
          wf.status = 'waiting_for_device';
          wf.history.push({
            at: new Date().toISOString(),
            event: 'waiting_for_device',
            detail: 'Physical phone is offline/powered off; queued for automatic reconciliation on reconnection.'
          });
          changed = true;
        }
        continue;
      }

      if (wf.requiresPhysicalDevice && deviceOnline) {
        readyForDevice.push({
          workflowId: wf.id,
          idempotencyKey: wf.idempotencyKey,
          objective: wf.objective,
          deviceActionPayload: wf.deviceActionPayload
        });
        wf.attempts += 1;
        wf.history.push({
          at: new Date().toISOString(),
          event: 'dispatched_to_device',
          detail: 'Dispatched to online Android device for real-time execution.'
        });
      } else {
        executedCloud.push({ workflowId: wf.id, objective: wf.objective });
        wf.attempts += 1;
        wf.history.push({
          at: new Date().toISOString(),
          event: 'executed_in_cloud',
          detail: 'Cloud workflow step triggered on schedule.'
        });
      }

      const nextIso = computeNextRecurrenceIso(wf.nextRunAt, wf.recurrence);
      if (nextIso) {
        wf.nextRunAt = nextIso;
        wf.prePhoneAlertAt = wf.requiresPhysicalDevice
          ? new Date(new Date(nextIso).getTime() - 15 * 60 * 1000).toISOString()
          : null;
        wf.prePhoneAlertSent = false;
        wf.prePhoneAlert5mSent = false;
        wf.status = 'scheduled';
      } else {
        wf.status = wf.requiresPhysicalDevice ? 'dispatched' : 'completed';
      }
      wf.updatedAt = new Date().toISOString();
      changed = true;
    }
  }

  if (changed) {
    await storeSetJson(WORKFLOWS_KEY(ownerId), workflows);
  }

  // Compute adaptive polling hint to conserve Vercel Free Tier invocations
  let nextPollMs = 300_000; // 5 min idle default
  for (const wf of workflows) {
    if (wf.status === 'waiting_for_device') {
      nextPollMs = Math.min(nextPollMs, 30_000);
    } else if (wf.status === 'scheduled' && wf.nextRunAt) {
      const delta = new Date(wf.nextRunAt).getTime() - nowMs;
      if (delta <= 25 * 60 * 1000) nextPollMs = Math.min(nextPollMs, 30_000);
      else if (delta <= 2 * 60 * 60 * 1000) nextPollMs = Math.min(nextPollMs, 120_000);
      else nextPollMs = Math.min(nextPollMs, 180_000);
    }
  }

  return {
    checkedCount: workflows.length,
    prePhoneAlerts,
    readyForDevice,
    executedCloud,
    nextPollMs
  };
}

/**
 * Global cron tick: iterates over all registered owners in Redis and evaluates
 * due workflows + 15-minute Pre-Flight Phone-On Reminders.
 */
export async function processAllDueWorkflows() {
  const owners = (await storeGetJson(GLOBAL_INDEX_KEY, [])) || [];
  let ownersProcessed = 0;
  let totalAlerts = 0;
  let totalCloudExecuted = 0;
  for (const ownerId of owners.slice(0, 100)) {
    const res = await processDueWorkflowsForOwner(ownerId, false);
    ownersProcessed += 1;
    totalAlerts += (res.prePhoneAlerts || []).length;
    totalCloudExecuted += (res.executedCloud || []).length;
  }
  return { ownersProcessed, totalAlerts, totalCloudExecuted };
}
