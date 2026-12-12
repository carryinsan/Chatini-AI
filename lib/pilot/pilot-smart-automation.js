/**
 * Arix Klyq Smart Automation, Call Auto-Responder & Recurring Routine Engine
 * (lib/pilot/pilot-smart-automation.js)
 *
 * Durable memory for:
 *  - Incoming / missed call auto-responder rules ("If X calls me, tell him Y")
 *  - WhatsApp / notification keyword auto-reply & auto-forward rules
 *  - Battery-threshold & device-state triggers
 *  - Multi-step 1-tap routines (Good Night, Study Mode, Meeting Mode, Driving Mode, Battery Saver)
 *  - One-time auto-expiring rules (stored until completed, then cleared automatically) & recurring rules
 */

import { storeGetJson, storeSetJson } from './pilot-store.js';

const RULES_KEY = (ownerId) => `pilot:smart_rules:${ownerId}`;

export const BUILTIN_ROUTINES = {
  good_night: {
    id: 'good_night',
    label: 'Good Night Mode',
    summary: 'Turns on DND, lowers brightness to 10%, lowers volume to 15%.',
    actions: [
      { action: 'set_dnd', params: { enabled: true } },
      { action: 'set_brightness', params: { level: 10 } },
      { action: 'set_volume', params: { level: 15 } }
    ]
  },
  study_mode: {
    id: 'study_mode',
    label: 'Study Focus Mode',
    summary: 'Enables DND, sets comfortable 45% brightness, silences media volume.',
    actions: [
      { action: 'set_dnd', params: { enabled: true } },
      { action: 'set_brightness', params: { level: 45 } },
      { action: 'set_volume', params: { level: 10 } }
    ]
  },
  meeting_mode: {
    id: 'meeting_mode',
    label: 'Meeting Mode',
    summary: 'Enables DND and mutes volume to 5%.',
    actions: [
      { action: 'set_dnd', params: { enabled: true } },
      { action: 'set_volume', params: { level: 5 } }
    ]
  },
  driving_mode: {
    id: 'driving_mode',
    label: 'Driving Mode',
    summary: 'Disables DND, boosts volume to 85% and brightness to 75% for hands-free voice.',
    actions: [
      { action: 'set_dnd', params: { enabled: false } },
      { action: 'set_volume', params: { level: 85 } },
      { action: 'set_brightness', params: { level: 75 } }
    ]
  },
  battery_saver: {
    id: 'battery_saver',
    label: 'Ultra Battery Saver',
    summary: 'Drops brightness to 12%, lowers volume to 25%, turns off flashlight.',
    actions: [
      { action: 'flashlight', params: { on: false } },
      { action: 'set_brightness', params: { level: 12 } },
      { action: 'set_volume', params: { level: 25 } }
    ]
  },
  morning_wake: {
    id: 'morning_wake',
    label: 'Morning Reset',
    summary: 'Turns off DND, sets brightness to 70% and volume to 65%.',
    actions: [
      { action: 'set_dnd', params: { enabled: false } },
      { action: 'set_brightness', params: { level: 70 } },
      { action: 'set_volume', params: { level: 65 } }
    ]
  }
};

/**
 * Parses natural-language conditional rules:
 *  - "If Allen calls me, tell him I am outside and the key is at the doorstep"
 *  - "When Mom messages me on WhatsApp, reply I am in class"
 *  - "If battery drops below 20%, turn on DND and lower brightness"
 *  - "If I get a notification about school, forward it to Dad"
 */
export function parseConditionalRule(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  const isRecurring = /\b(always|every\s*time|whenever|forever|all\s+the\s+time)\b/.test(lower);

  // 1. Incoming / Missed Call Auto-Responder Rule
  const callMatch = raw.match(
    /\b(?:if|when|whenever)\s+(?:my\s+)?([a-zA-Z0-9._+-]+(?:\s+[a-zA-Z0-9._+-]+){0,2}?)\s+(?:calls?|rings?|phones?)(?:\s+me)?\s*,?\s*(?:then\s+)?(?:tell\s+(?:him|her|them)|say|inform\s+(?:him|her|them)|talk\s+to\s+(?:him|her|them)\s+and\s+say|answer\s+and\s+say|reply|message\s+(?:him|her|them))\s*(?:that\s+)?(.{2,400})$/i
  );
  if (callMatch && callMatch[1] && callMatch[2]) {
    const contact = callMatch[1].trim();
    const message = callMatch[2].replace(/^["'“”]+|["'“”]+$/g, '').trim();
    return {
      triggerType: 'incoming_call',
      contact,
      message,
      actionType: 'autonomous_call',
      verifyCallEnded: true,
      oneTime: !isRecurring,
      rawObjective: raw
    };
  }

  // 2. Incoming WhatsApp / Message Auto-Reply Rule
  const msgMatch = raw.match(
    /\b(?:if|when|whenever)\s+(?:my\s+)?([a-zA-Z0-9._+-]+(?:\s+[a-zA-Z0-9._+-]+){0,2}?)\s+(?:messages?|texts?|whatsapps?|pings?)(?:\s+me)?(?:\s+on\s+whatsapp)?\s*,?\s*(?:then\s+)?(?:reply|respond|tell\s+(?:him|her|them)|say|send)\s*(?:that\s+)?(.{2,400})$/i
  );
  if (msgMatch && msgMatch[1] && msgMatch[2]) {
    const contact = msgMatch[1].trim();
    const message = msgMatch[2].replace(/^["'“”]+|["'“”]+$/g, '').trim();
    return {
      triggerType: 'incoming_message',
      contact,
      message,
      actionType: 'whatsapp_send',
      verifyCallEnded: false,
      oneTime: !isRecurring,
      rawObjective: raw
    };
  }

  // 3. Notification Keyword Auto-Forward Rule
  const notifMatch = raw.match(
    /\b(?:if|when|whenever)\s+(?:i\s+get|there\s+is|any)\s+(?:a\s+)?notification\s+(?:about|with|containing|from)\s+([a-zA-Z0-9\s._+-]{2,40}?)\s*,?\s*(?:then\s+)?(?:forward|send|share)(?:\s+it)?\s+to\s+([a-zA-Z0-9._+-]+(?:\s+[a-zA-Z0-9._+-]+){0,2})/i
  );
  if (notifMatch && notifMatch[1] && notifMatch[2]) {
    return {
      triggerType: 'notification_keyword',
      keyword: notifMatch[1].trim(),
      contact: notifMatch[2].trim(),
      message: '',
      actionType: 'whatsapp_send',
      verifyCallEnded: false,
      oneTime: !isRecurring,
      rawObjective: raw
    };
  }

  // 4. Battery Low Trigger Rule
  const batMatch = raw.match(/\b(?:if|when|whenever)\s+(?:my\s+)?battery\s+(?:is\s+|drops?\s+|goes?\s+)?(?:below|under|<)\s*(\d{1,2})\s*%?/i);
  if (batMatch && batMatch[1]) {
    const threshold = Math.max(5, Math.min(80, parseInt(batMatch[1], 10)));
    return {
      triggerType: 'battery_below',
      threshold,
      contact: '',
      message: raw,
      actionType: 'battery_saver',
      verifyCallEnded: false,
      oneTime: !isRecurring,
      rawObjective: raw
    };
  }

  return null;
}

/**
 * Detects built-in 1-tap routines from natural language ("activate study mode", "good night mode", etc.)
 */
export function detectBuiltinRoutine(text) {
  const lower = String(text || '').toLowerCase();
  if (/\b(good\s*night|sleep\s*mode|bedtime\s*mode)\b/.test(lower)) return BUILTIN_ROUTINES.good_night;
  if (/\b(study\s*mode|focus\s*mode|exam\s*mode)\b/.test(lower)) return BUILTIN_ROUTINES.study_mode;
  if (/\b(meeting\s*mode|silent\s*meeting|class\s*mode)\b/.test(lower)) return BUILTIN_ROUTINES.meeting_mode;
  if (/\b(driving\s*mode|car\s*mode|hands\s*free\s*mode)\b/.test(lower)) return BUILTIN_ROUTINES.driving_mode;
  if (/\b(battery\s*saver|save\s*battery|power\s*saving\s*mode)\b/.test(lower)) return BUILTIN_ROUTINES.battery_saver;
  if (/\b(morning\s*reset|wake\s*up\s*mode|normal\s*mode)\b/.test(lower)) return BUILTIN_ROUTINES.morning_wake;
  return null;
}

export async function listSmartRules(ownerId) {
  const list = (await storeGetJson(RULES_KEY(ownerId), [])) || [];
  return Array.isArray(list) ? list : [];
}

export async function createSmartRule(ownerId, parsed) {
  const rules = await listSmartRules(ownerId);
  const rule = {
    id: `rule_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    triggerType: parsed.triggerType,
    contact: parsed.contact || '',
    keyword: parsed.keyword || '',
    threshold: parsed.threshold || null,
    message: parsed.message || '',
    actionType: parsed.actionType || 'autonomous_call',
    verifyCallEnded: Boolean(parsed.verifyCallEnded),
    oneTime: parsed.oneTime !== false,
    status: 'active', // active | paused | completed
    triggerCount: 0,
    lastTriggeredAt: null,
    rawObjective: String(parsed.rawObjective || '').slice(0, 260),
    createdAt: new Date().toISOString()
  };
  rules.unshift(rule);
  await storeSetJson(RULES_KEY(ownerId), rules.slice(0, 50));
  return rule;
}

export async function completeSmartRule(ownerId, ruleId, detail = '') {
  const rules = await listSmartRules(ownerId);
  let target = null;
  const next = [];
  for (const r of rules) {
    if (r.id !== ruleId) {
      next.push(r);
      continue;
    }
    target = {
      ...r,
      triggerCount: (r.triggerCount || 0) + 1,
      lastTriggeredAt: new Date().toISOString(),
      lastDetail: String(detail || '').slice(0, 180)
    };
    if (r.oneTime) {
      // Stored until task is done — mark completed and keep minimal audit record (or drop from active pool)
      target.status = 'completed';
    }
    next.push(target);
  }
  await storeSetJson(RULES_KEY(ownerId), next);
  return target;
}

export async function deleteSmartRule(ownerId, ruleId) {
  const rules = await listSmartRules(ownerId);
  const next = rules.filter((r) => r.id !== ruleId);
  await storeSetJson(RULES_KEY(ownerId), next);
  return next;
}

export async function updateSmartRuleStatus(ownerId, ruleId, status) {
  const rules = await listSmartRules(ownerId);
  const next = rules.map((r) => (r.id === ruleId ? { ...r, status } : r));
  await storeSetJson(RULES_KEY(ownerId), next);
  return next;
}
