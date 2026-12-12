/**
 * Arix Pilot Silent Background Workflow Scheduler & Completion Reminder Engine
 * (lib/pilot/pilot-workflow-scheduler.js)
 *
 * Zero-Interruption Autonomous Pipeline:
 *  - ZERO pre-time popups or "open your phone" notifications.
 *  - Silent Pre-Prep (10 min before scheduled time, or immediately if < 15 min away):
 *    hands off to REAL Arix Research and/or Arix Slides Studio and builds the exact
 *    requested file (.pdf / slides PDF / .txt) BEFORE the scheduled delivery time.
 *  - Strict Exact-Time Execution: NEVER sends early; NEVER dispatches an unprepared empty file.
 *  - Automatic Stale/Expired Reconciliation: past tasks never remain stuck showing "Scheduled".
 *  - Clean Hygiene: auto-purges legacy Stars/Allen demo entries & supports delete/clear actions.
 */

import { storeGetJson, storeSetJson } from './pilot-store.js';

const WORKFLOWS_KEY = (ownerId) => `pilot:workflows:${ownerId}`;
const REMINDERS_KEY = (ownerId) => `pilot:done_reminders:${ownerId}`;
const GLOBAL_INDEX_KEY = 'pilot:workflows_global_owners';

function isLegacyDemoEntry(item) {
  if (!item || typeof item !== 'object') return false;
  const text = `${item.objective || ''} ${item.detail || ''} ${item.filename || ''} ${item.preparedFilename || ''}`;
  return (
    /research\s+(?:on\s+)?stars.*allen/i.test(text) ||
    /\bStars(?:_Report)?\.txt\b/i.test(text)
  );
}

export async function listWorkflows(ownerId) {
  const raw = (await storeGetJson(WORKFLOWS_KEY(ownerId), [])) || [];
  const cleaned = raw.filter((w) => !isLegacyDemoEntry(w));
  if (cleaned.length !== raw.length) {
    await storeSetJson(WORKFLOWS_KEY(ownerId), cleaned);
  }
  return cleaned;
}

export async function listCompletionReminders(ownerId) {
  const raw = (await storeGetJson(REMINDERS_KEY(ownerId), [])) || [];
  const cleaned = raw.filter((r) => !isLegacyDemoEntry(r));
  if (cleaned.length !== raw.length) {
    await storeSetJson(REMINDERS_KEY(ownerId), cleaned);
  }
  return cleaned;
}

export async function addCompletionReminder(ownerId, reminder) {
  const list = await listCompletionReminders(ownerId);
  const item = {
    id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    workflowId: reminder.workflowId || null,
    objective: String(reminder.objective || 'Task').slice(0, 72),
    detail: String(reminder.detail || 'Done').slice(0, 96),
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

export async function deleteCompletionReminder(ownerId, reminderId) {
  const list = await listCompletionReminders(ownerId);
  const next = list.filter((r) => r.id !== reminderId);
  await storeSetJson(REMINDERS_KEY(ownerId), next);
  return next;
}

export async function clearCompletionReminders(ownerId) {
  await storeSetJson(REMINDERS_KEY(ownerId), []);
  return [];
}

export async function deleteWorkflow(ownerId, workflowId) {
  const workflows = await listWorkflows(ownerId);
  const next = workflows.filter((w) => w.id !== workflowId);
  if (next.length !== workflows.length) {
    await storeSetJson(WORKFLOWS_KEY(ownerId), next);
    return true;
  }
  return false;
}

export async function clearPastWorkflows(ownerId) {
  const workflows = await listWorkflows(ownerId);
  const activeStatuses = new Set(['scheduled', 'preparing', 'ready_to_send', 'waiting_for_device', 'dispatched', 'paused']);
  const next = workflows.filter((w) => activeStatuses.has(w.status));
  await storeSetJson(WORKFLOWS_KEY(ownerId), next);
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
    ? new Date(Math.max(now.getTime() + 5_000, schedMs - prepMinutesBefore * 60 * 1000)).toISOString()
    : null;

  const wf = {
    id: `wf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    ownerId,
    missionId: input.missionId || null,
    objective: String(input.objective || 'Scheduled Task').slice(0, 260),
    cleanTopic: String(input.cleanTopic || input.objective || 'Scheduled Task').slice(0, 240),
    timezone: input.timezone || 'Asia/Kolkata',
    scheduledAt,
    nextRunAt: scheduledAt,
    recurrence: input.recurrence || null,
    requiresPhysicalDevice,
    needsPrep,
    wantsResearch: Boolean(input.wantsResearch),
    wantsSlides: Boolean(input.wantsSlides),
    wantsPdf: Boolean(input.wantsPdf),
    outputFormat: input.outputFormat || (input.wantsSlides ? 'pptx' : (input.wantsPdf ? 'pdf' : 'txt')),
    prepAt,
    prepStartedAt: null,
    prepStatus: needsPrep ? 'pending' : 'not_needed', // pending | running | ready | failed | not_needed
    preparedSummary: '',
    preparedFilename: '',
    preparedMimeType: '',
    preparedContent: '',
    preparedPlainText: '',
    preparedDownloadUrl: '',
    preparedDownloadFilename: '',
    deviceActionPayload: input.deviceActionPayload || null,
    artifactId: input.artifactId || null,
    status: 'scheduled', // scheduled | preparing | ready_to_send | waiting_for_device | dispatched | paused | completed | failed | expired | cancelled
    idempotencyKey: `idem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    attempts: 0,
    maxAttempts: 3,
    dispatchedAt: null,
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
  if (!recurrence) return null;
  const d = new Date(currentIso);
  const r = String(recurrence).toLowerCase().trim();
  if (r === 'daily') d.setDate(d.getDate() + 1);
  else if (r === 'weekdays') {
    do { d.setDate(d.getDate() + 1); } while (d.getDay() === 0 || d.getDay() === 6);
  } else if (r === 'weekends') {
    do { d.setDate(d.getDate() + 1); } while (d.getDay() !== 0 && d.getDay() !== 6);
  } else if (r === 'weekly') d.setDate(d.getDate() + 7);
  else if (r === 'monthly') d.setMonth(d.getMonth() + 1);
  else if (r === 'hourly') d.setHours(d.getHours() + 1);
  else if (/^every_(\d+)h$/.test(r)) {
    const h = Math.max(1, Math.min(24, parseInt(r.match(/^every_(\d+)h$/)[1], 10)));
    d.setHours(d.getHours() + h);
  } else if (/^every_(\d+)m$/.test(r)) {
    const m = Math.max(5, Math.min(180, parseInt(r.match(/^every_(\d+)m$/)[1], 10)));
    d.setMinutes(d.getMinutes() + m);
  } else return null;
  return d.toISOString();
}

/**
 * Evaluates silent auto-prep (10 min prior) and exact-time execution.
 * - NEVER dispatches a needsPrep workflow before its real file is prepared.
 * - Reconciles stale preparing/dispatched/overdue tasks so NO past task stays stuck as "Scheduled".
 */
export async function processDueWorkflowsForOwner(ownerId, deviceOnline = false) {
  const workflows = await listWorkflows(ownerId);
  const nowMs = Date.now();
  const autoPrepDue = [];
  const readyForDevice = [];
  const executedCloud = [];
  let changed = false;

  const activeStatuses = new Set(['scheduled', 'preparing', 'ready_to_send', 'waiting_for_device', 'dispatched']);

  for (const wf of workflows) {
    if (!activeStatuses.has(wf.status)) continue;

    const runAtMs = new Date(wf.nextRunAt).getTime();
    if (!Number.isFinite(runAtMs)) continue;

    // 0a. Recover stuck "preparing" state if > 4 minutes elapsed (e.g. serverless timeout)
    if (wf.status === 'preparing' || wf.prepStatus === 'running') {
      const prepAgeMs = nowMs - new Date(wf.prepStartedAt || wf.updatedAt || 0).getTime();
      if (prepAgeMs > 4 * 60 * 1000) {
        wf.prepStatus = 'pending';
        wf.status = nowMs >= runAtMs ? 'waiting_for_device' : 'scheduled';
        wf.updatedAt = new Date().toISOString();
        changed = true;
      } else {
        continue; // still actively preparing
      }
    }

    // 0b. Reconcile "dispatched" state if device never sent workflow_complete after 3 minutes
    if (wf.status === 'dispatched') {
      const dispAgeMs = nowMs - new Date(wf.dispatchedAt || wf.updatedAt || 0).getTime();
      if (dispAgeMs < 3 * 60 * 1000) continue; // give device 3 minutes to finish & report back
      if (wf.attempts >= (wf.maxAttempts || 3) || (nowMs - runAtMs) > 2 * 60 * 60 * 1000) {
        wf.status = 'expired';
        wf.history.push({
          at: new Date().toISOString(),
          event: 'expired',
          detail: 'Scheduled window elapsed without device confirmation.'
        });
        wf.updatedAt = new Date().toISOString();
        changed = true;
        continue;
      } else {
        wf.status = 'waiting_for_device';
        wf.updatedAt = new Date().toISOString();
        changed = true;
      }
    }

    // 0c. Mark severely overdue (> 2 hours past nextRunAt) non-recurring tasks as expired so they don't linger as "Scheduled"
    if (!wf.recurrence && (nowMs - runAtMs) > 2 * 60 * 60 * 1000) {
      wf.status = 'expired';
      wf.history.push({
        at: new Date().toISOString(),
        event: 'expired',
        detail: 'Scheduled time passed more than 2 hours ago while device was offline.'
      });
      wf.updatedAt = new Date().toISOString();
      changed = true;
      continue;
    }

    // 1. Silent Automatic Pre-Prep (runs 10m before OR immediately if time is already reached and not yet prepped!)
    const prepAtMs = wf.prepAt ? new Date(wf.prepAt).getTime() : (runAtMs - 10 * 60 * 1000);
    if (wf.needsPrep && wf.prepStatus === 'pending' && nowMs >= prepAtMs) {
      autoPrepDue.push({
        workflowId: wf.id,
        objective: wf.objective,
        cleanTopic: wf.cleanTopic || wf.objective,
        wantsResearch: Boolean(wf.wantsResearch),
        wantsSlides: Boolean(wf.wantsSlides),
        wantsPdf: Boolean(wf.wantsPdf),
        outputFormat: wf.outputFormat || 'pdf'
      });
      // Do NOT dispatch yet until prep produces the real file!
      continue;
    }

    // 2. Exact scheduled execution time reached
    if (nowMs >= runAtMs) {
      if (wf.requiresPhysicalDevice && !deviceOnline) {
        if (wf.status !== 'waiting_for_device') {
          wf.status = 'waiting_for_device';
          wf.history.push({
            at: new Date().toISOString(),
            event: 'waiting_for_device',
            detail: 'Scheduled time reached. Waiting for phone connection to execute silently.'
          });
          wf.updatedAt = new Date().toISOString();
          changed = true;
        }
        continue;
      }

      if (wf.requiresPhysicalDevice && deviceOnline) {
        readyForDevice.push({
          workflowId: wf.id,
          idempotencyKey: wf.idempotencyKey,
          objective: wf.objective,
          cleanTopic: wf.cleanTopic || wf.objective,
          outputFormat: wf.outputFormat || 'pdf',
          deviceActionPayload: wf.deviceActionPayload,
          preparedFilename: wf.preparedFilename || '',
          preparedMimeType: wf.preparedMimeType || '',
          preparedSummary: wf.preparedSummary || '',
          preparedContent: wf.preparedContent || '',
          preparedPlainText: wf.preparedPlainText || '',
          preparedDownloadUrl: wf.preparedDownloadUrl || '',
          preparedDownloadFilename: wf.preparedDownloadFilename || ''
        });
        wf.attempts = (wf.attempts || 0) + 1;
        wf.dispatchedAt = new Date().toISOString();
        wf.history.push({
          at: new Date().toISOString(),
          event: 'dispatched_silently_to_device',
          detail: wf.preparedContent
            ? `Dispatched prepared file (${wf.preparedFilename}) silently to device.`
            : 'Dispatched action silently to device.'
        });
      } else {
        executedCloud.push({ workflowId: wf.id, objective: wf.objective });
        wf.attempts = (wf.attempts || 0) + 1;
        wf.history.push({
          at: new Date().toISOString(),
          event: 'executed_in_cloud',
          detail: 'Completed silently in cloud on schedule.'
        });
        await addCompletionReminder(ownerId, {
          workflowId: wf.id,
          objective: wf.objective,
          detail: wf.preparedSummary || 'Cloud scheduled task completed automatically.',
          filename: wf.preparedFilename || ''
        });
      }

      const nextIso = computeNextRecurrenceIso(wf.nextRunAt, wf.recurrence);
      if (nextIso) {
        wf.nextRunAt = nextIso;
        wf.prepAt = wf.needsPrep
          ? new Date(new Date(nextIso).getTime() - 10 * 60 * 1000).toISOString()
          : null;
        wf.prepStatus = wf.needsPrep ? 'pending' : 'not_needed';
        wf.preparedFilename = '';
        wf.preparedContent = '';
        wf.preparedPlainText = '';
        wf.preparedDownloadUrl = '';
        wf.preparedDownloadFilename = '';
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

  // Ultra-Low-Battery & Low-Data Adaptive Polling:
  // 0 active workflows -> 15m deep sleep; tightens automatically only near scheduled run time.
  let activeWorkflowCount = 0;
  let nextPollMs = 900_000;
  for (const wf of workflows) {
    if (!activeStatuses.has(wf.status)) continue;
    activeWorkflowCount += 1;
    if (wf.status === 'waiting_for_device' || wf.status === 'preparing' || wf.status === 'dispatched') {
      nextPollMs = Math.min(nextPollMs, 12_000);
    } else if ((wf.status === 'scheduled' || wf.status === 'ready_to_send') && wf.nextRunAt) {
      const delta = new Date(wf.nextRunAt).getTime() - nowMs;
      if (delta <= 2 * 60 * 1000) nextPollMs = Math.min(nextPollMs, 12_000);
      else if (delta <= 15 * 60 * 1000) nextPollMs = Math.min(nextPollMs, 25_000);
      else if (delta <= 2 * 60 * 60 * 1000) nextPollMs = Math.min(nextPollMs, 90_000);
      else nextPollMs = Math.min(nextPollMs, 300_000);
    }
  }

  const unseenReminders = (await listCompletionReminders(ownerId)).filter((r) => !r.seen);

  return {
    checkedCount: workflows.length,
    activeWorkflowCount,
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
