/**
 * Arix JARVIS V45.9 — Pillar 2: Durable Workflow Engine (True Outcome Verification, Strict ACK Receipts & Durable Persistence)
 *
 * Enables multi-step, multi-hour, and multi-day tasks to survive phone reboots,
 * network drops, and Vercel's 60-second serverless function limit via persistent step checkpoints,
 * per-workflow atomic Redis SET NX PX locks, durable Redis persistence honesty,
 * strict structured device-ACK outcome verification, and default `verified: false`.
 */
import crypto from 'node:crypto';
import { kvGetJson, kvSetJson, kvSetJsonDurable, kvDelete, isProductionRuntime, isTestInMemoryStoreEnabled } from './state-store.js';
import { resolveUpstashRedisConfig } from './vault.js';

export const WORKFLOW_STATES = {
  PENDING: 'PENDING',
  RUNNING: 'RUNNING',
  WAITING_CONFIRM: 'WAITING_CONFIRM',
  AWAITING_DEVICE_ACK: 'AWAITING_DEVICE_ACK',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  ABORTED: 'ABORTED',
  CANCELLED: 'CANCELLED'
};

export const VALID_WORKFLOW_TRANSITIONS = Object.freeze({
  PENDING: new Set(['PENDING', 'RUNNING', 'WAITING_CONFIRM', 'AWAITING_DEVICE_ACK', 'COMPLETED', 'FAILED', 'ABORTED', 'CANCELLED']),
  RUNNING: new Set(['RUNNING', 'WAITING_CONFIRM', 'AWAITING_DEVICE_ACK', 'COMPLETED', 'FAILED', 'ABORTED', 'CANCELLED']),
  WAITING_CONFIRM: new Set(['WAITING_CONFIRM', 'RUNNING', 'AWAITING_DEVICE_ACK', 'COMPLETED', 'FAILED', 'ABORTED', 'CANCELLED']),
  AWAITING_DEVICE_ACK: new Set(['AWAITING_DEVICE_ACK', 'COMPLETED', 'FAILED', 'ABORTED', 'CANCELLED']),
  FAILED: new Set(['FAILED', 'PENDING', 'RUNNING', 'ABORTED', 'CANCELLED']),
  COMPLETED: new Set(['COMPLETED']),
  ABORTED: new Set(['ABORTED']),
  CANCELLED: new Set(['CANCELLED'])
});

const LOCAL_WF_LOCKS = new Map();
const REDIS_UNREACHABLE = Symbol('REDIS_UNREACHABLE');
const GENERIC_DEVICE_TARGETS = new Set(['', 'any', 'all', 'desktop', 'android', 'phone', 'web']);
const PLATFORM_DEVICE_TARGETS = new Set(['desktop', 'android', 'phone', 'web']);

function getRedisConfig() {
  const cfg = resolveUpstashRedisConfig();
  return cfg && cfg.url && cfg.token ? cfg : null;
}

async function redisExecRaw(commandArr) {
  if (isTestInMemoryStoreEnabled()) return REDIS_UNREACHABLE;
  const cfg = getRedisConfig();
  if (!cfg) return REDIS_UNREACHABLE;
  try {
    const resp = await fetch(cfg.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(commandArr),
      signal: AbortSignal.timeout(4500)
    });
    if (!resp.ok) return REDIS_UNREACHABLE;
    const data = await resp.json();
    return data?.result ?? null;
  } catch {
    return REDIS_UNREACHABLE;
  }
}

function pruneExpiredLocalLocks(now = Date.now()) {
  for (const [k, entry] of LOCAL_WF_LOCKS.entries()) {
    if (!entry || entry.exp <= now) LOCAL_WF_LOCKS.delete(k);
  }
}

/**
 * Acquire a per-workflow atomic lock using Redis `SET key token PX ttlMs NX`
 * with an in-process Map fallback when Redis is unavailable.
 */
export async function acquireWorkflowLock(
  workflowId,
  { ttlMs = 15_000, waitMs = 2500, retryIntervalMs = 50 } = {}
) {
  const safeId = String(workflowId || '').trim();
  if (!safeId) return { acquired: false, workflowId: '', token: null, mode: 'none' };

  const lockKey = `arix:jarvis:wf_lock:${safeId}`;
  const token = `wflock_${crypto.randomBytes(12).toString('hex')}`;
  const safeTtlMs = Math.max(1000, Math.floor(Number(ttlMs) || 15_000));
  const deadline = Date.now() + Math.max(0, Number(waitMs) || 0);

  while (true) {
    const now = Date.now();
    pruneExpiredLocalLocks(now);

    const existingLocal = LOCAL_WF_LOCKS.get(lockKey);
    if (!existingLocal || existingLocal.exp <= now) {
      const remoteRes = await redisExecRaw(['SET', lockKey, token, 'PX', String(safeTtlMs), 'NX']);
      if (remoteRes === 'OK') {
        LOCAL_WF_LOCKS.set(lockKey, { token, exp: now + safeTtlMs });
        return { acquired: true, workflowId: safeId, lockKey, token, mode: 'redis' };
      }
      if (remoteRes === REDIS_UNREACHABLE) {
        LOCAL_WF_LOCKS.set(lockKey, { token, exp: now + safeTtlMs });
        return { acquired: true, workflowId: safeId, lockKey, token, mode: 'memory' };
      }
    }

    if (Date.now() >= deadline) {
      return { acquired: false, workflowId: safeId, lockKey, token: null, mode: 'contended' };
    }
    await new Promise((r) => setTimeout(r, Math.max(15, Number(retryIntervalMs) || 50)));
  }
}

/**
 * Release a per-workflow lock safely (only removes the lock if the caller's token matches).
 */
export async function releaseWorkflowLock(workflowId, lockToken) {
  const safeId = String(workflowId || '').trim();
  if (!safeId || !lockToken) return false;

  const lockKey = `arix:jarvis:wf_lock:${safeId}`;
  const local = LOCAL_WF_LOCKS.get(lockKey);
  if (local && local.token === lockToken) {
    LOCAL_WF_LOCKS.delete(lockKey);
  }

  const luaScript = "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";
  const evalRes = await redisExecRaw(['EVAL', luaScript, '1', lockKey, String(lockToken)]);
  if (evalRes === REDIS_UNREACHABLE) return true;
  if (evalRes === null) {
    const current = await redisExecRaw(['GET', lockKey]);
    if (current === String(lockToken)) {
      await redisExecRaw(['DEL', lockKey]);
    }
  }
  return true;
}

async function withWorkflowLock(workflowId, fn, opts = {}) {
  const lock = await acquireWorkflowLock(workflowId, opts);
  if (!lock.acquired) {
    const err = new Error(`Workflow ${workflowId} is locked by a concurrent update.`);
    err.code = 'WORKFLOW_LOCK_TIMEOUT';
    throw err;
  }
  try {
    return await fn(lock);
  } finally {
    await releaseWorkflowLock(workflowId, lock.token).catch(() => {});
  }
}

async function loadIndex(userId) {
  return (await kvGetJson(`wf_idx:${userId}`, [])) || [];
}

async function saveIndex(userId, ids) {
  const unique = Array.from(new Set(ids)).slice(-100);
  await kvSetJson(`wf_idx:${userId}`, unique, 86400 * 30);
}

function areAllStepsVerifiedComplete(wf) {
  if (!wf || !Array.isArray(wf.steps) || wf.steps.length === 0) return false;
  return wf.steps.every((s) => s.status === 'COMPLETED' && s.verified === true);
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
    verified: false,
    commandId: st.commandId || null,
    targetDeviceId: st.targetDeviceId || null,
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

  const persisted = await kvSetJsonDurable(`wf:${id}`, wf, 86400 * 30);
  if (!persisted.ok || (isProductionRuntime() && !persisted.durable)) {
    const err = new Error(persisted.error || 'DURABLE_STORE_UNAVAILABLE');
    err.code = 'DURABLE_STORE_UNAVAILABLE';
    throw err;
  }
  wf.durable = Boolean(persisted.durable);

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
  if (!workflowId) return null;
  return await withWorkflowLock(workflowId, async () => {
    const wf = await getWorkflow(workflowId);
    if (!wf) return null;

    const step = wf.steps[stepIndex];
    if (!step) return wf;

    const { nonRetryable, ...stepPatch } = patch || {};
    const currentStepStatus = String(step.status || WORKFLOW_STATES.PENDING);
    const nextStepStatus = stepPatch.status !== undefined ? String(stepPatch.status) : currentStepStatus;

    // Enforce legal state transitions (reject illegal jumps from terminal CANCELLED / ABORTED / COMPLETED)
    if (wf.status === WORKFLOW_STATES.CANCELLED && nextStepStatus !== WORKFLOW_STATES.CANCELLED) {
      const err = new Error(`INVALID_STATE_TRANSITION: Cannot transition step from terminal workflow state ${wf.status} to ${nextStepStatus}.`);
      err.code = 'INVALID_STATE_TRANSITION';
      throw err;
    }
    if (wf.status === WORKFLOW_STATES.ABORTED) {
      if (stepPatch.status !== undefined && nextStepStatus !== WORKFLOW_STATES.ABORTED) {
        const err = new Error(`INVALID_STATE_TRANSITION: Cannot transition step from terminal workflow state ${wf.status} to ${nextStepStatus}.`);
        err.code = 'INVALID_STATE_TRANSITION';
        throw err;
      }
      return wf;
    }
    if (stepPatch.status !== undefined && nextStepStatus !== currentStepStatus) {
      const allowedNext = VALID_WORKFLOW_TRANSITIONS[currentStepStatus];
      if (!allowedNext || !allowedNext.has(nextStepStatus)) {
        const err = new Error(`INVALID_STATE_TRANSITION: Illegal step transition from ${currentStepStatus} to ${nextStepStatus}.`);
        err.code = 'INVALID_STATE_TRANSITION';
        throw err;
      }
    }

    const now = new Date().toISOString();
    Object.assign(step, stepPatch, { updatedAt: now });
    wf.updatedAt = now;

    if (stepPatch.status === WORKFLOW_STATES.AWAITING_DEVICE_ACK) {
      const cmdId = String(
        stepPatch.commandId ||
        stepPatch.output?.commandId ||
        stepPatch.output?.meshCommandId ||
        step.commandId ||
        ''
      ).trim() || null;
      const targetDev = String(
        stepPatch.targetDeviceId ||
        stepPatch.output?.targetDeviceId ||
        step.targetDeviceId ||
        ''
      ).trim() || null;
      step.status = WORKFLOW_STATES.AWAITING_DEVICE_ACK;
      step.verified = false;
      step.commandId = cmdId;
      if (targetDev) step.targetDeviceId = targetDev;
      wf.currentStepIndex = stepIndex;
      wf.status = WORKFLOW_STATES.AWAITING_DEVICE_ACK;
      if (cmdId) {
        const cmdPersisted = await kvSetJsonDurable(`wf_cmd:${cmdId}`, {
          workflowId: wf.id,
          userId: wf.userId,
          stepIndex,
          stepId: step.id,
          targetDeviceId: step.targetDeviceId || null,
          recordedAt: now
        }, 86400 * 14);
        if (!cmdPersisted.ok || (isProductionRuntime() && !cmdPersisted.durable)) {
          const err = new Error(cmdPersisted.error || 'DURABLE_STORE_UNAVAILABLE');
          err.code = 'DURABLE_STORE_UNAVAILABLE';
          throw err;
        }
      }
    } else if (stepPatch.status === WORKFLOW_STATES.COMPLETED) {
      // V45.9: Default verified to FALSE unless caller explicitly passes verified: true
      step.verified = stepPatch.verified === true;
      const nextIdx = stepIndex + 1;
      if (nextIdx >= wf.steps.length) {
        wf.currentStepIndex = wf.steps.length;
        wf.status = areAllStepsVerifiedComplete(wf)
          ? WORKFLOW_STATES.COMPLETED
          : (wf.steps.some((s) => s.status === WORKFLOW_STATES.AWAITING_DEVICE_ACK)
              ? WORKFLOW_STATES.AWAITING_DEVICE_ACK
              : WORKFLOW_STATES.RUNNING);
      } else {
        wf.currentStepIndex = nextIdx;
        wf.status = WORKFLOW_STATES.RUNNING;
      }
    } else if (stepPatch.status === WORKFLOW_STATES.WAITING_CONFIRM) {
      step.verified = false;
      wf.status = WORKFLOW_STATES.WAITING_CONFIRM;
    } else if (stepPatch.status === WORKFLOW_STATES.FAILED) {
      step.verified = false;
      step.retries = (step.retries || 0) + 1;
      const denyRetry = Boolean(nonRetryable) || stepPatch.error === 'DENIED_UNREGISTERED_ACTION';
      if (denyRetry || step.retries > (step.maxRetries || 2)) {
        step.status = WORKFLOW_STATES.FAILED;
        wf.status = WORKFLOW_STATES.FAILED;
      } else {
        step.status = WORKFLOW_STATES.PENDING; // Retryable
        wf.status = WORKFLOW_STATES.RUNNING;
      }
    } else if (stepPatch.status === WORKFLOW_STATES.CANCELLED) {
      step.status = WORKFLOW_STATES.CANCELLED;
      step.verified = false;
      wf.status = WORKFLOW_STATES.CANCELLED;
    }

    const persisted = await kvSetJsonDurable(`wf:${workflowId}`, wf, 86400 * 30);
    if (!persisted.ok || (isProductionRuntime() && !persisted.durable)) {
      const err = new Error(persisted.error || 'DURABLE_STORE_UNAVAILABLE');
      err.code = 'DURABLE_STORE_UNAVAILABLE';
      throw err;
    }
    wf.durable = Boolean(persisted.durable);
    return wf;
  });
}

/**
 * Resolve an AWAITING_DEVICE_ACK workflow step when a verified mesh_ack arrives
 * from the target device. Requires an explicit structured receipt with boolean `ackResult.ok`.
 * Transitions the matching step to COMPLETED (verified: true) if `ackResult.ok === true`,
 * otherwise FAILED, and persists durably under lock.
 */
export async function resolveWorkflowStepByDeviceAck(userId, commandId, ackDeviceId, ackResult = null) {
  const safeCmdId = String(commandId || '').trim();
  if (!safeCmdId) {
    return { ok: false, resolved: false, error: 'MISSING_COMMAND_ID' };
  }

  if (
    !ackResult ||
    typeof ackResult !== 'object' ||
    Array.isArray(ackResult) ||
    typeof ackResult.ok !== 'boolean' ||
    typeof ackResult.operation !== 'string' ||
    ackResult.operation.trim().length === 0
  ) {
    return { ok: false, resolved: false, error: 'INVALID_ACK_RECEIPT' };
  }

  let workflowId = null;
  let hintStepIndex = -1;

  const cmdRef = await kvGetJson(`wf_cmd:${safeCmdId}`, null);
  if (cmdRef && cmdRef.workflowId) {
    if (userId && cmdRef.userId && cmdRef.userId !== userId) {
      return { ok: false, resolved: false, error: 'WORKFLOW_USER_MISMATCH' };
    }
    workflowId = cmdRef.workflowId;
    hintStepIndex = Number.isInteger(cmdRef.stepIndex) ? cmdRef.stepIndex : -1;
  } else if (userId) {
    const userWfs = await listWorkflows(userId);
    for (const candidate of userWfs) {
      const idx = (candidate.steps || []).findIndex(
        (s) =>
          s.commandId === safeCmdId ||
          s.output?.commandId === safeCmdId ||
          s.output?.meshCommandId === safeCmdId
      );
      if (idx >= 0) {
        workflowId = candidate.id;
        hintStepIndex = idx;
        break;
      }
    }
  }

  if (!workflowId) {
    return { ok: false, resolved: false, error: 'NO_MATCHING_WORKFLOW_STEP' };
  }

  return await withWorkflowLock(workflowId, async () => {
    const wf = await getWorkflow(workflowId);
    if (!wf) return { ok: false, resolved: false, error: 'WORKFLOW_NOT_FOUND' };
    if (userId && wf.userId && wf.userId !== userId) {
      return { ok: false, resolved: false, error: 'WORKFLOW_USER_MISMATCH' };
    }
    if (wf.status === WORKFLOW_STATES.ABORTED || wf.status === WORKFLOW_STATES.CANCELLED) {
      return { ok: false, resolved: false, error: 'INVALID_STATE_TRANSITION', workflow: wf };
    }

    let stepIndex = hintStepIndex;
    const matchesCmd = (s) =>
      s &&
      (s.commandId === safeCmdId ||
        s.output?.commandId === safeCmdId ||
        s.output?.meshCommandId === safeCmdId);

    if (stepIndex < 0 || !matchesCmd(wf.steps[stepIndex])) {
      stepIndex = wf.steps.findIndex((s) => s.status === WORKFLOW_STATES.AWAITING_DEVICE_ACK && matchesCmd(s));
    }
    if (stepIndex < 0) {
      stepIndex = wf.steps.findIndex((s) => matchesCmd(s));
    }
    if (stepIndex < 0) {
      return { ok: false, resolved: false, error: 'STEP_NOT_FOUND', workflow: wf };
    }

    const step = wf.steps[stepIndex];
    if (step.status === WORKFLOW_STATES.CANCELLED || step.status === WORKFLOW_STATES.ABORTED) {
      return { ok: false, resolved: false, error: 'INVALID_STATE_TRANSITION', workflow: wf };
    }
    if (step.status === WORKFLOW_STATES.COMPLETED && step.verified === true) {
      return { ok: true, resolved: false, alreadyVerified: true, workflow: wf, stepIndex };
    }

    // Mandatory target-device identity verification (platform targets accept any concrete device ID; concrete targets require exact match)
    const expectedTargetRaw = String(step.targetDeviceId || '').trim();
    const expectedTarget = expectedTargetRaw.toLowerCase();
    const actualDeviceRaw = String(ackDeviceId || '').trim();
    const actualDevice = actualDeviceRaw.toLowerCase();
    const isGenericTarget = GENERIC_DEVICE_TARGETS.has(expectedTarget);
    if (!isGenericTarget) {
      if (!actualDevice) {
        return {
          ok: false,
          resolved: false,
          error: 'MISSING_DEVICE_IDENTITY',
          expectedTarget: step.targetDeviceId,
          workflow: wf
        };
      }
      if (actualDevice !== expectedTarget) {
        return {
          ok: false,
          resolved: false,
          error: 'TARGET_DEVICE_MISMATCH',
          expectedTarget: step.targetDeviceId,
          ackDeviceId,
          workflow: wf
        };
      }
    } else if (PLATFORM_DEVICE_TARGETS.has(expectedTarget) && !actualDevice) {
      return {
        ok: false,
        resolved: false,
        error: 'MISSING_DEVICE_IDENTITY',
        expectedTarget: step.targetDeviceId,
        workflow: wf
      };
    }

    // Validate ackResult.operation against concrete step command/action when applicable
    const ackOp = String(ackResult.operation || '').trim().toLowerCase();
    const wrapperActions = new Set(['desktop_mesh_action', 'phone_mesh_action', 'mesh_deliver', 'think']);
    const concreteExpectedOp = String(
      step.params?.commandType ||
      step.output?.queuedCommand?.commandType ||
      step.output?.commandType ||
      (step.action && !wrapperActions.has(String(step.action).trim().toLowerCase()) ? step.action : '')
    ).trim().toLowerCase();
    if (concreteExpectedOp && ackOp !== concreteExpectedOp) {
      return {
        ok: false,
        resolved: false,
        error: 'INVALID_ACK_RECEIPT',
        expectedOperation: concreteExpectedOp,
        receivedOperation: ackResult.operation,
        workflow: wf
      };
    }

    const now = new Date().toISOString();
    const ackOk = ackResult.ok === true;
    const targetNextStatus = ackOk ? WORKFLOW_STATES.COMPLETED : WORKFLOW_STATES.FAILED;
    const allowedFromStep = VALID_WORKFLOW_TRANSITIONS[String(step.status || WORKFLOW_STATES.PENDING)];
    if (!allowedFromStep || !allowedFromStep.has(targetNextStatus)) {
      return { ok: false, resolved: false, error: 'INVALID_STATE_TRANSITION', workflow: wf };
    }

    if (ackOk) {
      const stepVerified = Boolean(ackResult.ok === true && ackResult.verified === true);
      step.status = WORKFLOW_STATES.COMPLETED;
      step.verified = stepVerified;
      step.outcome = stepVerified ? 'completed_verified' : 'executed_unverified';
      step.error = null;
      step.ackedBy = actualDeviceRaw || 'device';
      step.ackedAt = now;
      step.updatedAt = now;
      step.output = {
        ...(step.output && typeof step.output === 'object' ? step.output : {}),
        delivered: true,
        verified: stepVerified,
        verifiedAck: stepVerified,
        outcome: stepVerified ? 'completed_verified' : 'executed_unverified',
        commandId: safeCmdId,
        ackDeviceId: actualDeviceRaw || 'device',
        deviceResult: ackResult,
        ackedAt: now
      };

      const nextIdx = stepIndex + 1;
      if (nextIdx >= wf.steps.length) {
        wf.currentStepIndex = wf.steps.length;
        wf.status = areAllStepsVerifiedComplete(wf)
          ? WORKFLOW_STATES.COMPLETED
          : WORKFLOW_STATES.RUNNING;
      } else {
        wf.currentStepIndex = nextIdx;
        wf.status = WORKFLOW_STATES.RUNNING;
      }
    } else {
      step.status = WORKFLOW_STATES.FAILED;
      step.verified = false;
      step.ackedBy = String(ackDeviceId || 'device');
      step.ackedAt = now;
      step.updatedAt = now;
      step.error = String(ackResult?.error || 'Device reported command execution failure.');
      step.output = {
        ...(step.output && typeof step.output === 'object' ? step.output : {}),
        delivered: false,
        verified: false,
        verifiedAck: false,
        commandId: safeCmdId,
        ackDeviceId: String(ackDeviceId || 'device'),
        deviceResult: ackResult,
        ackedAt: now
      };
      wf.status = WORKFLOW_STATES.FAILED;
    }

    wf.updatedAt = now;
    const persisted = await kvSetJsonDurable(`wf:${workflowId}`, wf, 86400 * 30);
    if (!persisted.ok || (isProductionRuntime() && !persisted.durable)) {
      return {
        ok: false,
        resolved: false,
        durable: false,
        error: persisted.error || 'DURABLE_STORE_UNAVAILABLE',
        workflow: wf
      };
    }
    wf.durable = Boolean(persisted.durable);
    await kvDelete(`wf_cmd:${safeCmdId}`).catch(() => {});
    return {
      ok: true,
      resolved: true,
      durable: Boolean(persisted.durable),
      verified: step.verified,
      status: step.status,
      stepIndex,
      workflow: wf
    };
  });
}

export async function abortWorkflow(workflowId) {
  if (!workflowId) return null;
  return await withWorkflowLock(workflowId, async () => {
    const wf = await getWorkflow(workflowId);
    if (!wf) return null;
    wf.status = WORKFLOW_STATES.ABORTED;
    wf.updatedAt = new Date().toISOString();
    const persisted = await kvSetJsonDurable(`wf:${workflowId}`, wf, 86400 * 7);
    if (!persisted.ok || (isProductionRuntime() && !persisted.durable)) {
      const err = new Error(persisted.error || 'DURABLE_STORE_UNAVAILABLE');
      err.code = 'DURABLE_STORE_UNAVAILABLE';
      throw err;
    }
    wf.durable = Boolean(persisted.durable);
    return wf;
  });
}

export async function abortAllUserWorkflows(userId = 'default') {
  const list = await listWorkflows(userId);
  let abortedCount = 0;
  for (const wf of list) {
    if (
      wf.status === WORKFLOW_STATES.PENDING ||
      wf.status === WORKFLOW_STATES.RUNNING ||
      wf.status === WORKFLOW_STATES.WAITING_CONFIRM ||
      wf.status === WORKFLOW_STATES.AWAITING_DEVICE_ACK
    ) {
      await abortWorkflow(wf.id);
      abortedCount++;
    }
  }
  return abortedCount;
}
