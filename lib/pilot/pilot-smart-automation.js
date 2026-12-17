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


/**
 * Fast 0ms pre-filter: detects whether a user prompt might contain a standing,
 * conditional, recurring, or one-time automation/memory rule so normal queries pay 0ms overhead.
 */
export function looksLikeRuleCandidate(text) {
  const raw = String(text || '').trim();
  if (!raw || raw.length < 14) return false;
  const lower = raw.toLowerCase();
  // Exclude pure research/document/slide/timer-only requests unless they also express a conditional trigger
  const hasTriggerCue = /\b(whenever|every\s*time|any\s*time|if\s+[\w\s]{1,35}\s+(?:calls?|rings?|phones?|messages?|texts?|whatsapps?|sms|sends?|drops?|goes?|reaches?|disconnects?|connects?)|when\s+[\w\s]{1,35}\s+(?:calls?|rings?|phones?|messages?|texts?|whatsapps?|sms|drops?|goes?)|next\s+time\s+[\w\s]{1,35}\s+(?:calls?|messages?|texts?)|always\s+(?:pick\s*up|answer|decline|reject|reply|forward|say|tell)|remember\s+(?:this|it|that|to\s+always)|auto[- ]?(?:answer|pick\s*up|reply|decline|forward))\b/.test(lower);
  return hasTriggerCue;
}

/**
 * AI-Compiled Flexible Custom Rule Engine (no rigid regex limit!).
 * Translates ANY natural-language standing or one-time instruction into a strict,
 * precision executable rule using all wired native Android APK actions.
 */
export async function compileCustomRuleWithAI(goal, runLLM) {
  const raw = String(goal || '').trim();
  if (!looksLikeRuleCandidate(raw)) return null;

  const systemPrompt = `You are Arix Klyq's Precision Rule Compiler.
Your job is to decide if the user's message is a standing rule (recurring / every time) OR a one-time conditional trigger rule ("next time X calls...", "if X calls once..."), and translate it into a strict, error-free JSON rule using the exact wired Android APK actions.

Wired native Android actions you can put in "actions":
- answer_call: { "speaker": true, "aiAnswer": true|false, "brief": "exact words AI speaks", "handoverToUser": true|false }
  (Use handoverToUser: true when user says "then I will speak", "route to me", "you will not say anything after", "don't hang up", etc. Use handoverToUser: false & endCallAfterSpeak: true when AI should speak and then hang up!)
- decline_call: {}
- end_call: {}
- autonomous_call: { "contact": "Name", "brief": "exact words to speak" }
- whatsapp_send: { "contact": "Name", "message": "exact message" }
- send_sms: { "contact": "Name", "message": "exact message" }
- speak: { "text": "exact words to speak aloud" }
- set_ringer_mode: { "mode": "normal"|"vibrate"|"silent" }
- set_volume: { "level": 0-100, "stream": "media"|"ring"|"alarm"|"call"|"notification" }
- set_brightness: { "level": 0-100 }
- set_dnd: { "enabled": true|false }
- set_speakerphone: { "enabled": true|false }
- flashlight: { "on": true|false }
- open_app: { "appName": "App Name" }
- add_calendar_event: { "title": "...", "start": "...", "location": "..." }
- set_alarm: { "hour": 7, "minute": 0, "time24h": "07:00", "label": "..." }
- set_timer: { "seconds": 300, "label": "..." }
- screen_click_text: { "text": "..." }
- screen_lock: {}

Return ONLY valid JSON:
{
  "isRule": true|false,
  "name": "Short clear rule name (3-8 words)",
  "triggerType": "incoming_call"|"missed_call"|"incoming_message"|"incoming_sms"|"notification_keyword"|"battery_below"|"network_change",
  "contact": "Exact contact name or empty string",
  "keyword": "Keyword filter for SMS/notifications or empty string",
  "threshold": null or integer (for battery_below),
  "networkTarget": "" or "WIFI"|"CELLULAR"|"OFFLINE",
  "oneTime": true (if once/next time/single trigger) | false (if whenever/always/every time/forever/remember always),
  "verifyContactNow": true (if user asked to find/confirm the contact right now) | false,
  "handoverToUser": true (if user will take over speaking and AI must stay silent & NOT hang up) | false,
  "endCallAfterSpeak": true (if AI should hang up after speaking) | false,
  "spokenScript": "Exact natural spoken script AI must say (empty if not speaking)",
  "actions": [
    { "action": "...", "params": { ... } }
  ],
  "strictInstructions": "One crisp sentence summarizing the exact behavior Klyq will strictly follow."
}`;

  try {
    if (typeof runLLM === 'function') {
      const res = await runLLM({
        systemPrompt,
        userPrompt: `User instruction:\n${raw}`,
        jsonMode: true,
        temperature: 0.1,
        maxTokens: 900,
        timeoutMs: 14000
      });
      const txt = String(res?.text || '');
      const m = txt.match(/\{[\s\S]*\}/);
      if (m) {
        const obj = JSON.parse(m[0]);
        if (obj && obj.isRule === true && obj.triggerType && Array.isArray(obj.actions) && obj.actions.length > 0) {
          const lower = raw.toLowerCase();
          const explicitRecurring = /\b(whenever|always|every\s*time|forever|all\s+the\s+time)\b/.test(lower);
          const explicitOnce = /\b(only\s+once|just\s+once|one\s+time|next\s+time\s+only)\b/.test(lower);
          const oneTime = explicitOnce ? true : (explicitRecurring ? false : Boolean(obj.oneTime));
          const handoverToUser = Boolean(obj.handoverToUser) || /\b(i\s+will\s+speak|i'll\s+speak|i\s+will\s+talk|route\s+(?:the\s+call\s+)?to|hand\s*(?:over|it\s+to)|you\s+will\s+not\s+say\s+anything|don'?t\s+(?:hang\s+up|end\s+the\s+call))\b/i.test(raw);
          const endCallAfterSpeak = handoverToUser ? false : Boolean(obj.endCallAfterSpeak ?? (obj.triggerType === 'incoming_call'));
          const verifyContactNow = Boolean(obj.verifyContactNow) || /\b(find\s+(?:his|her|their|the)?\s*contact|confirm\s+(?:that\s+)?(?:you\s+)?find|check\s+(?:his|her)?\s*contact|show\s+(?:me\s+)?(?:his|her)?\s*(?:contact|number))\b/i.test(raw);
          return {
            name: String(obj.name || (obj.contact ? `Rule: ${obj.contact}` : 'Custom Smart Rule')).slice(0, 80),
            triggerType: String(obj.triggerType),
            contact: String(obj.contact || '').trim(),
            keyword: String(obj.keyword || '').trim(),
            threshold: obj.threshold != null ? Number(obj.threshold) : null,
            networkTarget: String(obj.networkTarget || '').toUpperCase().trim(),
            message: String(obj.spokenScript || obj.actions?.[0]?.params?.brief || obj.actions?.[0]?.params?.message || obj.strictInstructions || '').trim(),
            spokenScript: String(obj.spokenScript || '').trim(),
            actionType: String(obj.actions[0]?.action || 'answer_call'),
            actions: obj.actions.slice(0, 6),
            handoverToUser,
            endCallAfterSpeak,
            verifyCallEnded: endCallAfterSpeak,
            verifyContactNow,
            oneTime,
            aiCompiled: true,
            strictInstructions: String(obj.strictInstructions || '').trim(),
            rawObjective: raw
          };
        }
      }
    }
  } catch (e) {
    console.warn('[Arix Klyq Rule Compiler] LLM fallback to parser:', e?.message || e);
  }

  // Fallback to deterministic parser if LLM unavailable
  return parseConditionalRule(raw);
}

export async function createSmartRule(ownerId, rule) {
  const list = await listSmartRules(ownerId);
  const now = new Date().toISOString();
  const id = `rule_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const entry = {
    id,
    name: String(rule.name || (rule.contact ? `Rule: ${rule.contact}` : 'Smart Rule')).slice(0, 80),
    status: 'active',
    triggerType: String(rule.triggerType || 'incoming_call'),
    contact: String(rule.contact || '').trim(),
    keyword: String(rule.keyword || '').trim(),
    threshold: rule.threshold != null ? Number(rule.threshold) : null,
    networkTarget: String(rule.networkTarget || '').trim(),
    message: String(rule.message || rule.spokenScript || '').trim(),
    spokenScript: String(rule.spokenScript || rule.message || '').trim(),
    actionType: String(rule.actionType || (Array.isArray(rule.actions) && rule.actions[0]?.action) || 'answer_call'),
    actions: Array.isArray(rule.actions) && rule.actions.length ? rule.actions.slice(0, 6) : null,
    handoverToUser: Boolean(rule.handoverToUser),
    endCallAfterSpeak: rule.handoverToUser ? false : Boolean(rule.endCallAfterSpeak ?? rule.verifyCallEnded ?? true),
    verifyCallEnded: rule.handoverToUser ? false : Boolean(rule.verifyCallEnded ?? rule.endCallAfterSpeak ?? true),
    verifyContactNow: Boolean(rule.verifyContactNow),
    oneTime: rule.oneTime !== false,
    aiCompiled: Boolean(rule.aiCompiled),
    strictInstructions: String(rule.strictInstructions || '').trim(),
    rawObjective: String(rule.rawObjective || '').slice(0, 500),
    createdAt: now,
    updatedAt: now,
    triggerCount: 0,
    lastTriggeredAt: null
  };
  list.unshift(entry);
  await storeSetJson(RULES_KEY(ownerId), list.slice(0, 50));
  return entry;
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
