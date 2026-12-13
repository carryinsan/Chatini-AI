/**
 * Arix JARVIS V38 — Pillar 2: Durable Workflow Engine (Vercel Free-Tier Checkpointed State Machine)
 *
 * Enables multi-step, multi-hour, and multi-day tasks to survive phone reboots,
 * network drops, and Vercel's 60-second serverless function limit via persistent step checkpoints.
 */
import crypto from 'node:crypto';
import { kvGetJson, kvSetJson } from './state-store.js';

export const WORKFLOW_STATES = {
  PENDING: 'PENDING',
  RUNNING: 'RUNNING',
  WAITING_CONFIRM: 'WAITING_CONFIRM',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  ABORTED: 'ABORTED'
};

async function loadIndex(userId) {
  return (await kvGetJson(`wf_idx:${userId}`, [])) || [];
}

async function saveIndex(userId, ids) {
  const unique = Array.from(new Set(ids)).slice(-100);
  await kvSetJson(`wf_idx:${userId}`, unique, 86400 * 30);
}

export async function createWorkflow({
  userId = 'default',
  title = 'Untitled Workflow',
  goal = '',
  steps = [],
  scheduleAt = null,
  metadata = {}
}) {
  const id = `wf_${crypto.randomBytes(6).toString('hex')}`;
  const now = new Date().toISOString();
  const normalizedSteps = (Array.isArray(steps) ? steps : []).map((st, idx) => ({
    index: idx,
    id: st.id || `step_${idx + 1}`,
    name: String(st.name || st.action || `Step ${idx + 1}`),
    action: String(st.action || 'think'),
    params: st.params || {},
    status: 'PENDING',
    retries: 0,
    maxRetries: Number(st.maxRetries || 2),
    output: null,
    error: null,
    updatedAt: now
  }));

  const wf = {
    id,
    userId,
    title: String(title).slice(0, 140),
    goal: String(goal).slice(0, 1000),
    status: WORKFLOW_STATES.PENDING,
    currentStepIndex: 0,
    totalSteps: normalizedSteps.length,
    steps: normalizedSteps,
    scheduleAt: scheduleAt || null,
    metadata,
    createdAt: now,
    updatedAt: now
  };

  await kvSetJson(`wf:${id}`, wf, 86400 * 30);
  const idx = await loadIndex(userId);
  idx.push(id);
  await saveIndex(userId, idx);
  return wf;
}

export async function getWorkflow(workflowId) {
  if (!workflowId) return null;
  return await kvGetJson(`wf:${workflowId}`, null);
}

export async function listWorkflows(userId = 'default') {
  const ids = await loadIndex(userId);
  const list = [];
  for (const id of ids.slice(-30).reverse()) {
    const wf = await getWorkflow(id);
    if (wf) list.push(wf);
  }
  return list;
}

export async function updateWorkflowStep(workflowId, stepIndex, patch = {}) {
  const wf = await getWorkflow(workflowId);
  if (!wf) return null;
  if (wf.status === WORKFLOW_STATES.ABORTED) return wf;

  const step = wf.steps[stepIndex];
  if (!step) return wf;

  Object.assign(step, patch, { updatedAt: new Date().toISOString() });
  wf.updatedAt = new Date().toISOString();

  if (patch.status === 'COMPLETED') {
    const nextIdx = stepIndex + 1;
    if (nextIdx >= wf.steps.length) {
      wf.status = WORKFLOW_STATES.COMPLETED;
      wf.currentStepIndex = wf.steps.length;
    } else {
      wf.currentStepIndex = nextIdx;
      wf.status = WORKFLOW_STATES.RUNNING;
    }
  } else if (patch.status === 'WAITING_CONFIRM') {
    wf.status = WORKFLOW_STATES.WAITING_CONFIRM;
  } else if (patch.status === 'FAILED') {
    step.retries = (step.retries || 0) + 1;
    if (step.retries > (step.maxRetries || 2)) {
      wf.status = WORKFLOW_STATES.FAILED;
    } else {
      step.status = 'PENDING'; // Retryable
      wf.status = WORKFLOW_STATES.RUNNING;
    }
  }

  await kvSetJson(`wf:${workflowId}`, wf, 86400 * 30);
  return wf;
}

export async function abortWorkflow(workflowId) {
  const wf = await getWorkflow(workflowId);
  if (!wf) return null;
  wf.status = WORKFLOW_STATES.ABORTED;
  wf.updatedAt = new Date().toISOString();
  await kvSetJson(`wf:${workflowId}`, wf, 86400 * 7);
  return wf;
}

export async function abortAllUserWorkflows(userId = 'default') {
  const list = await listWorkflows(userId);
  let abortedCount = 0;
  for (const wf of list) {
    if (wf.status === WORKFLOW_STATES.PENDING || wf.status === WORKFLOW_STATES.RUNNING || wf.status === WORKFLOW_STATES.WAITING_CONFIRM) {
      await abortWorkflow(wf.id);
      abortedCount++;
    }
  }
  return abortedCount;
}
