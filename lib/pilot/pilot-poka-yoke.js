import { auditActionForPrivacyAndSafety } from '../arix-privacy-guard.js';
/**
 * Arix Klyq — Poka-Yoke Deterministic Mistake-Proofing Engine
 * (lib/pilot/pilot-poka-yoke.js)
 *
 * Silent backend guardrails that make wrong-time alarms/timers, cancel-creates-new-alarm,
 * hallucinated default parameters, and ungrounded action claims structurally impossible.
 */

const CANCEL_VERBS_RX = /\b(remove|cancel|delete|stop|clear|dismiss|turn\s+off|switch\s+off|disable|unset|kill|abort|erase|discard|drop)\b/i;
const CREATE_VERBS_RX = /\b(set|create|add|start|schedule|put|make|remind|wake|ring|alert|notify|arm)\b/i;
const QUERY_VERBS_RX = /\b(list|show|what(?:'s| are| is)|check|view|any|do\s+i\s+have)\b/i;
const CLOCK_NOUNS_RX = /\b(alarm|alarms|timer|timers|countdown|reminder|reminders)\b/i;

/**
 * PY-1: Intent Polarity Classifier for Clock / Schedule / Rule commands.
 * Returns 'CANCEL' | 'QUERY' | 'CREATE' | 'NONE'
 */
export function classifyClockPolarity(text) {
  const lower = String(text || '').toLowerCase().trim();
  if (!lower || !CLOCK_NOUNS_RX.test(lower) && !/\b(wake\s+me\s+up|remind\s+me)\b/.test(lower)) {
    return 'NONE';
  }
  // Cancel ALWAYS takes precedence over create when user says "remove/cancel/delete/stop/turn off ..."
  // Exception: "cancel my 6am alarm and set a 7am alarm" -> handle separately only if explicit "and set/create"
  const hasCancel = CANCEL_VERBS_RX.test(lower);
  const hasCreate = CREATE_VERBS_RX.test(lower);
  const hasQuery = QUERY_VERBS_RX.test(lower);

  if (hasCancel && !/\b(?:and|instead|then)\s+(?:set|create|add|schedule|make)\b/.test(lower)) {
    return 'CANCEL';
  }
  if (hasQuery && !hasCreate && !hasCancel) {
    return 'QUERY';
  }
  if (hasCreate || /\b(timer|alarm|reminder|wake\s+me\s+up|remind\s+me)\b/.test(lower)) {
    return 'CREATE';
  }
  return 'NONE';
}

/**
 * PY-1b: Dedicated Cancel / Remove / Stop Parser for Alarms, Timers & Reminders.
 * Returns structured cancel target when polarity is CANCEL, otherwise null.
 */
export function parseCancelAlarmTimerReminder(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  if (classifyClockPolarity(raw) !== 'CANCEL') return null;

  const lower = raw.toLowerCase();
  const wantsAll = /\b(all|every|everything)\b/.test(lower);
  const kind = /\b(timer|timers|countdown)\b/.test(lower)
    ? 'timer'
    : (/\b(alarm|alarms)\b/.test(lower)
      ? 'alarm'
      : (/\b(reminder|reminders)\b/.test(lower) ? 'reminder' : 'any'));

  // Extract optional target time (e.g., "remove my 6:30 am alarm" -> "06:30")
  let targetTime24h = null;
  const tm = lower.match(/\b(\d{1,2})(?:[:.\s]+([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)\b/i)
    || lower.match(/\b(\d{1,2}):([0-5]\d)\b/);
  if (tm) {
    let h = parseInt(tm[1], 10);
    const m = tm[2] ? parseInt(tm[2], 10) : 0;
    const mer = (tm[3] || '').replace(/\./g, '').toLowerCase();
    if (mer === 'pm' && h < 12) h += 12;
    if (mer === 'am' && h === 12) h = 0;
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      targetTime24h = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }

  // Extract optional label keyword
  const labelHint = raw
    .replace(CANCEL_VERBS_RX, ' ')
    .replace(/\b(the|my|all|every|please|for|at|of|set|alarm|alarms|timer|timers|reminder|reminders|countdown)\b/gi, ' ')
    .replace(/\b\d{1,2}(?:[:.\s]+[0-5]\d)?\s*(?:a\.?m\.?|p\.?m\.?)?\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    cancel: true,
    kind,
    wantsAll,
    targetTime24h,
    labelHint: labelHint.length >= 2 ? labelHint.slice(0, 60) : ''
  };
}

/**
 * PY-3: Wall-Clock & Duration Integrity Verifier.
 * Confirms parsed hour/minute/seconds are strictly grounded in the user's raw text
 * and within valid bounds (0..23, 0..59, >= 1s). Never allows silent fallback times.
 */
export function verifyClockIntegrity(rawText, parsed) {
  if (!parsed || typeof parsed !== 'object') return { ok: false, reason: 'Empty clock object' };
  if (classifyClockPolarity(rawText) === 'CANCEL') {
    return { ok: false, reason: 'Blocked: user asked to cancel/remove, not create' };
  }
  const [hStr, mStr] = String(parsed.time24h || '').split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (!Number.isInteger(h) || h < 0 || h > 23 || !Number.isInteger(m) || m < 0 || m > 59) {
    return { ok: false, reason: `Invalid time24h: ${parsed.time24h}` };
  }
  if (parsed.kind === 'timer') {
    const sec = Number(parsed.durationSec || 0);
    if (!Number.isFinite(sec) || sec < 1 || sec > 7 * 24 * 3600) {
      return { ok: false, reason: `Invalid timer duration: ${sec}s` };
    }
  }
  // Ensure the raw text actually contained a time or duration number (never silently invented)
  if (!/\d/.test(String(rawText || '')) && !/\b(noon|midnight|half\s+an?\s+hour|quarter\s+hour|an?\s+hour|a\s+minute)\b/i.test(String(rawText || ''))) {
    return { ok: false, reason: 'No explicit time or duration stated by user' };
  }
  return { ok: true };
}

/**
 * PY-4: Server-Side Action Audit Filter.
 * Strips hallucinated or polarity-violating <arix_action> blocks from any LLM output.
 */
export function auditLlmActionBlocks(markdown, userPrompt) {
  const text = String(markdown || '');
  if (!/<arix_action>/i.test(text)) return text;
  const polarity = classifyClockPolarity(userPrompt);
  const hasExplicitNumber = /\d/.test(String(userPrompt || ''));

  return text.replace(/<arix_action>([\s\S]*?)<\/arix_action>/gi, (full, inner) => {
    try {
      const obj = JSON.parse(String(inner || '').trim());
      const act = String(obj?.action || '').toLowerCase().trim();
      const p = obj?.params || {};

      // Hard block: NEVER emit set_alarm / set_timer / schedule_job when user asked to CANCEL/REMOVE!
      if (polarity === 'CANCEL' && (act === 'set_alarm' || act === 'set_timer' || act === 'schedule_job')) {
        return '';
      }
      // Hard block: NEVER emit set_alarm / set_timer if user gave no time/number at all!
      if ((act === 'set_alarm' || act === 'set_timer') && !hasExplicitNumber && !/\b(noon|midnight|an?\s+hour|a\s+minute)\b/i.test(String(userPrompt || ''))) {
        return '';
      }
      // Hard block: Invalid alarm bounds (validate hour/minute even when hour is omitted or time24h is given)
      if (act === 'set_alarm') {
        if (p.time24h && /^\d{1,2}:\d{2}$/.test(String(p.time24h).trim())) {
          const [th, tm] = String(p.time24h).trim().split(':').map(Number);
          if (th < 0 || th > 23 || tm < 0 || tm > 59) return '';
        } else {
          const h = Number(p.hour);
          const m = Number(p.minute ?? 0);
          if (p.hour == null || !Number.isInteger(h) || h < 0 || h > 23 || !Number.isInteger(m) || m < 0 || m > 59) {
            return '';
          }
        }
      }
      // Hard block: Invalid timer bounds
      if (act === 'set_timer') {
        const s = Number(p.seconds ?? p.durationSec ?? 0);
        if (!Number.isFinite(s) || s < 1 || s > 7 * 24 * 3600) return '';
      }
      // Privacy & Device Anti-Misuse Gate
      const priv = auditActionForPrivacyAndSafety(act, p, userPrompt);
      if (!priv.allowed) return '';
      return full;
    } catch {
      return '';
    }
  });
}
