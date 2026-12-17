/**
 * Arix JARVIS V45.8 — Unified 14-State Activity Machine
 *
 * Tracks the live operational state of JARVIS across voice, chat, pilot, and device-mesh turns,
 * persisted in Upstash Redis with a rolling 25-event audit timeline.
 */
import crypto from 'node:crypto';
import { kvGetJson, kvSetJson } from './state-store.js';

export const JARVIS_STATES = Object.freeze({
  IDLE: 'IDLE',
  LISTENING: 'LISTENING',
  UNDERSTANDING: 'UNDERSTANDING',
  THINKING: 'THINKING',
  RESEARCHING: 'RESEARCHING',
  PLANNING: 'PLANNING',
  WAITING_APPROVAL: 'WAITING_APPROVAL',
  EXECUTING: 'EXECUTING',
  VERIFYING: 'VERIFYING',
  SPEAKING: 'SPEAKING',
  INTERRUPTED: 'INTERRUPTED',
  RECOVERING: 'RECOVERING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED'
});

const VALID_STATE_SET = new Set(Object.values(JARVIS_STATES));
const MAX_ACTIVITY_HISTORY = 25;

function safeUserId(userId = 'owner') {
  return String(userId || 'owner').replace(/[^a-zA-Z0-9._:@-]/g, '_').slice(0, 64) || 'owner';
}

export function isValidJarvisState(state) {
  if (typeof state !== 'string') return false;
  return VALID_STATE_SET.has(state.trim().toUpperCase());
}

/**
 * Records a state transition for a user into Redis (current state + last 25 events).
 */
export async function recordJarvisActivity(
  userId = 'owner',
  entryOrState = {},
  positionalSummary = ''
) {
  const opts = typeof entryOrState === 'string'
    ? { state: entryOrState, summary: positionalSummary }
    : (entryOrState && typeof entryOrState === 'object' ? entryOrState : {});
  const { state = JARVIS_STATES.IDLE, mode = 'voice', summary = '', taskId = null, verified = false, deviceId = '' } = opts;
  const normalized = String(state || '').trim().toUpperCase();
  if (!VALID_STATE_SET.has(normalized)) {
    return {
      ok: false,
      error: `Invalid JARVIS state: ${state}. Must be one of ${Array.from(VALID_STATE_SET).join(', ')}.`
    };
  }

  const uid = safeUserId(userId);
  const key = `jarvis_activity:${uid}`;
  const existing = (await kvGetJson(key, null)) || { userId: uid, current: null, history: [] };
  const event = {
    id: `act_${crypto.randomBytes(4).toString('hex')}`,
    state: normalized,
    mode: String(mode || 'voice').slice(0, 32),
    summary: String(summary || '').slice(0, 240),
    taskId: taskId ? String(taskId).slice(0, 80) : null,
    verified: Boolean(verified),
    deviceId: String(deviceId || '').slice(0, 64),
    ts: new Date().toISOString()
  };

  const history = Array.isArray(existing.history) ? existing.history.slice(-(MAX_ACTIVITY_HISTORY - 1)) : [];
  history.push(event);

  const next = {
    userId: uid,
    current: event,
    history,
    updatedAt: event.ts
  };

  await kvSetJson(key, next, 86400 * 7);
  return { ok: true, current: event, historyCount: history.length };
}

/**
 * Retrieves the current JARVIS activity state and recent 25-event history for a user.
 */
export async function getJarvisActivityState(userId = 'owner') {
  const uid = safeUserId(userId);
  const stored = await kvGetJson(`jarvis_activity:${uid}`, null);
  if (stored && typeof stored === 'object' && stored.current) {
    return {
      userId: uid,
      state: stored.current.state || JARVIS_STATES.IDLE,
      states: Object.values(JARVIS_STATES),
      current: stored.current,
      history: Array.isArray(stored.history) ? stored.history.slice(-MAX_ACTIVITY_HISTORY) : [],
      updatedAt: stored.updatedAt || stored.current.ts
    };
  }
  const idleEvent = {
    id: 'act_idle',
    state: JARVIS_STATES.IDLE,
    mode: 'system',
    summary: 'Standing by.',
    taskId: null,
    verified: true,
    deviceId: '',
    ts: new Date().toISOString()
  };
  return {
    userId: uid,
    state: JARVIS_STATES.IDLE,
    states: Object.values(JARVIS_STATES),
    current: idleEvent,
    history: [],
    updatedAt: idleEvent.ts
  };
}
