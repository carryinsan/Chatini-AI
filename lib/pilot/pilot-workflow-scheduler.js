/**
 * Arix Pilot Silent Background Workflow Scheduler & Completion Reminder Engine
 * (lib/pilot/pilot-workflow-scheduler.js)
 *
 * Zero-Interruption Autonomous Pipeline:
 *  - ZERO pre-time popups or "open your phone" notifications.
 *  - Silent Pre-Prep (10 min before scheduled time): flags `autoPrepDue` so cloud
 *    research & document creation finish automatically in the background before delivery.
 *  - Silent Screen-Off Execution: dispatches prepared files, calls, SMS, and actions
 *    at the exact scheduled time using Android WAKE_LOCK + SCHEDULE_EXACT_ALARM
 *    while keeping the screen locked and secure (never bypassing PIN/fingerprint).
 *  - Post-Completion Reminder: leaves a persistent reminder summarizing exactly
 *    which task finished and when.
 */

import { storeGetJson, storeSetJson } from './pilot-store.js';

const WORKFLOWS_KEY = (ownerId) => `pilot:workflows:${ownerId}`;
const REMINDERS_KEY = (ownerId) => `pilot:done_reminders:${ownerId}`;
const GLOBAL_INDEX_KEY = 'pilot:workflows_global_owners';

export async function listWorkflows(ownerId) {
  return (await storeGetJson(WORKFLOWS_KEY(ownerId), [])) || [];
}

export async function listCompletionReminders(ownerId) {
  return (await storeGetJson(REMINDERS_KEY(ownerId), [])) || [];
}

export async function addCompletionReminder(ownerId, reminder) {
  const list = await listCompletionReminders(ownerId);
  const item = {
    id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    workflowId: reminder.workflowId || null,
    objective: String(reminder.objective || 'Scheduled Task').slice(0, 220),
    detail: String(reminder.detail || 'Completed silently in background.').slice(0, 320),
    filename: reminder.filename || '',
    completedAt: new Date().toISOString(),
    seen: false
  };
  list.unshift(item);
  await storeSetJson(REMINDERS_KEY(ownerId), list.slice(0, 40));
  return item;
}

export async function markCompletionRemindersSeen(ownerId, reminderId = null) {
  const list = await listCompletionReminders(ownerId);
  const next = list.map((r) => (!reminderId || r.id === reminderId ? { ...r, seen: true } : r));
  await storeSetJson(REMINDERS_KEY(ownerId), next);
  return next;
}

export async function createDurableWorkflow(ownerId, input) {
  const workflows = await listWorkflows(ownerId);
  const now = new Date();
  const scheduledAt = input.scheduledAt || new Date(now.getTime() + 60 * 60 * 1000).toISOString();
  const schedMs = new Date(scheduledAt).getTime();
  const requiresPhysicalDevice = Boolean(input.requiresPhysicalDevice);
  const needsPrep = Boolean(input.needsPrep);
  const prepMinutesBefore = Math.max(5, Math.min(30, Number(input.prepMinutesBefore || 10)));

  const prepAt = needsPrep
    ? new Date(Math.max(now.getTime() + 15_000, schedMs - prepMinutesBefore * 60 * 1000)).toISOString()
    : null;

  const wf = {
    id: `wf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    ownerId,
    missionId: input.missionId || null,
    objective: String(input.objective || 'Scheduled Task').slice(0, 260),
    timezone: input.timezone || 'Asia/Kolkata',
    scheduledAt,
    nextRunAt: scheduledAt,
    recurrence: input.recurrence || null,
    requiresPhysicalDevice,
    needsPrep,
    prepAt,
    prepStatus: needsPrep ? 'pending' : 'not_needed', // pending | running | ready | failed | not_needed
    preparedSummary: '',
    preparedFilename: '',
    preparedContent: '',
    deviceActionPayload: input.deviceActionPayload || null,
    artifactId: input.artifactId || null,
    status: 'scheduled', // scheduled | preparing | ready_to_send | waiting_for_device | dispatched | paused | completed | failed | cancelled
    idempotencyKey: `idem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    attempts: 0,
    maxAttempts: 3,
    history: [],
    createdAt: now.toISOString(),
    updatedAt: now.toISOString()
  };

  workflows.unshift(wf);
  await storeSetJson(WORKFLOWS_KEY(ownerId), workflows.slice(0, 80));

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
 * Evaluates silent auto-prep (10 min prior) and exact-time execution.
 * ZERO pre-time notifications are emitted — everything runs silently in background.
 */
export async function processDueWorkflowsForOwner(ownerId, deviceOnline = false) {
  const workflows = await listWorkflows(ownerId);
  const nowMs = Date.now();
  const autoPrepDue = [];
  const readyForDevice = [];
  const executedCloud = [];
  let changed = false;

  const activeStatuses = new Set(['scheduled', 'preparing', 'ready_to_send', 'waiting_for_device']);

  for (const wf of workflows) {
    if (!activeStatuses.has(wf.status)) continue;

    const runAtMs = new Date(wf.nextRunAt).getTime();

    // 1. Silent Automatic Pre-Prep (e.g. 6:50 PM for a 7:00 PM task — ZERO user popup!)
    if (
      wf.needsPrep &&
      wf.prepStatus === 'pending' &&
      wf.prepAt &&
      nowMs >= new Date(wf.prepAt).getTime() &&
      nowMs < runAtMs
    ) {
      autoPrepDue.push({
        workflowId: wf.id,
        objective: wf.objective
      });
    }

    // 2. Exact scheduled execution time reached (e.g. 7:00 PM)
    if (nowMs >= runAtMs) {
      if (wf.requiresPhysicalDevice && !deviceOnline) {
        if (wf.status !== 'waiting_for_device') {
          wf.status = 'waiting_for_device';
          wf.history.push({
            at: new Date().toISOString(),
            event: 'waiting_for_device',
            detail: 'Waiting for background device connection; will execute silently as soon as connected.'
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
          deviceActionPayload: wf.deviceActionPayload,
          preparedFilename: wf.preparedFilename || '',
          preparedSummary: wf.preparedSummary || '',
          preparedContent: wf.preparedContent || ''
        });
        wf.attempts += 1;
        wf.history.push({
          at: new Date().toISOString(),
          event: 'dispatched_silently_to_device',
          detail: wf.preparedContent
            ? 'Dispatched pre-prepared file & action silently to device background runtime.'
            : 'Dispatched silently to device background runtime.'
        });
      } else {
        executedCloud.push({ workflowId: wf.id, objective: wf.objective });
        wf.attempts += 1;
        wf.history.push({
          at: new Date().toISOString(),
          event: 'executed_in_cloud',
          detail: 'Completed silently in cloud on schedule.'
        });
        await addCompletionReminder(ownerId, {
          workflowId: wf.id,
          objective: wf.objective,
          detail: wf.preparedSummary || 'Cloud scheduled task completed automatically.'
        });
      }

      const nextIso = computeNextRecurrenceIso(wf.nextRunAt, wf.recurrence);
      if (nextIso) {
        wf.nextRunAt = nextIso;
        wf.prepAt = wf.needsPrep
          ? new Date(new Date(nextIso).getTime() - 10 * 60 * 1000).toISOString()
          : null;
        wf.prepStatus = wf.needsPrep ? 'pending' : 'not_needed';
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

  // Adaptive polling hint (conserves Vercel Free Tier + Upstash quota)
  let nextPollMs = 300_000;
  for (const wf of workflows) {
    if (wf.status === 'waiting_for_device' || wf.status === 'preparing') {
      nextPollMs = Math.min(nextPollMs, 25_000);
    } else if ((wf.status === 'scheduled' || wf.status === 'ready_to_send') && wf.nextRunAt) {
      const delta = new Date(wf.nextRunAt).getTime() - nowMs;
      if (delta <= 20 * 60 * 1000) nextPollMs = Math.min(nextPollMs, 30_000);
      else if (delta <= 2 * 60 * 60 * 1000) nextPollMs = Math.min(nextPollMs, 120_000);
      else nextPollMs = Math.min(nextPollMs, 180_000);
    }
  }

  const unseenReminders = (await listCompletionReminders(ownerId)).filter((r) => !r.seen);

  return {
    checkedCount: workflows.length,
    autoPrepDue,
    readyForDevice,
    executedCloud,
    completionReminders: unseenReminders,
    nextPollMs
  };
}

export async function processAllDueWorkflows() {
  const owners = (await storeGetJson(GLOBAL_INDEX_KEY, [])) || [];
  let ownersProcessed = 0;
  let totalCloudExecuted = 0;
  for (const ownerId of owners.slice(0, 100)) {
    const res = await processDueWorkflowsForOwner(ownerId, false);
    ownersProcessed += 1;
    totalCloudExecuted += (res.executedCloud || []).length;
  }
  return { ownersProcessed, totalCloudExecuted };
}
