/**
 * Arix Pilot Universal Intent Interpreter & Dynamic Mission Graph (lib/pilot/pilot-intent-graph.js)
 *
 * - Accurately parses natural-language schedules including space/dot-separated times
 *   ("At 3 20 pm", "at 3:20 pm", "at 3.20pm", "in 10 minutes", "tomorrow at 8 30 am").
 * - Extracts exact recipient, delivery channel, output format, and clean core topic.
 * - Compiles ZERO-DISTORTION prompts for dedicated Arix specialist engines
 *   (Arix Research, Arix Slides Studio, Arix Coder) instead of doing them inline.
 */

const PHYSICAL_DEVICE_ACTIONS = new Set([
  'whatsapp_send', 'call_sim', 'autonomous_call', 'send_sms',
  'search_file', 'read_file', 'save_file', 'read_notifications',
  'open_app', 'set_brightness', 'set_volume', 'set_dnd',
  'flashlight', 'get_location', 'get_battery', 'get_contacts'
]);

export function requiresPhysicalPhone(actionType) {
  return PHYSICAL_DEVICE_ACTIONS.has(String(actionType || '').toLowerCase());
}

/**
 * Parses natural-language scheduling expressions accurately in the user's timezone.
 * Supports:
 *  - Relative: "in 5 minutes", "after 15 mins", "in 1 hour 30 minutes", "in 2 hours"
 *  - Clock with :, ., or space: "at 3 20 pm", "at 3:20 pm", "at 3.20pm", "by 7 pm", "at 15 20", "3:20 pm"
 *  - Period words: "at 7 in the evening", "at 9 in the morning", "at 2 in the afternoon", "at 10 at night"
 *  - Day/recurrence: "today", "tomorrow", "daily", "every day", "weekly", "monthly"
 */
export function parseNaturalSchedule(text, defaultTz = 'Asia/Kolkata') {
  const raw = String(text || '').trim();
  const lower = raw.toLowerCase();
  const now = new Date();

  let recurrence = null;
  const everyH = lower.match(/\bevery\s+(\d{1,2})\s*(?:hours?|hrs?)\b/);
  const everyM = lower.match(/\bevery\s+(\d{1,3})\s*(?:minutes?|mins?)\b/);
  if (everyH) recurrence = `every_${Math.max(1, Math.min(24, parseInt(everyH[1], 10)))}h`;
  else if (everyM) recurrence = `every_${Math.max(5, Math.min(180, parseInt(everyM[1], 10)))}m`;
  else if (/\b(every\s+hour|hourly)\b/.test(lower)) recurrence = 'hourly';
  else if (/\b(every\s+weekday|weekdays|mon(?:day)?\s*(?:to|-)\s*fri(?:day)?)\b/.test(lower)) recurrence = 'weekdays';
  else if (/\b(every\s+weekend|weekends)\b/.test(lower)) recurrence = 'weekends';
  else if (/\b(every\s+day|daily|each\s+day)\b/.test(lower)) recurrence = 'daily';
  else if (/\b(every\s+week|weekly)\b/.test(lower)) recurrence = 'weekly';
  else if (/\b(every\s+month|monthly)\b/.test(lower)) recurrence = 'monthly';

  // 1. Relative schedule: "in 10 minutes", "after 5 mins", "in 1 hour 20 minutes"
  const relMatch = lower.match(/\b(?:in|after)\s+(?:(\d{1,2})\s*(?:hours?|hrs?|h))?\s*(?:and\s+)?(?:(\d{1,3})\s*(?:minutes?|mins?|m))?\b/i);
  if (relMatch && (relMatch[1] || relMatch[2])) {
    const addH = relMatch[1] ? parseInt(relMatch[1], 10) : 0;
    const addM = relMatch[2] ? parseInt(relMatch[2], 10) : 0;
    const totalMs = (addH * 60 + addM) * 60 * 1000;
    if (totalMs >= 30_000 && totalMs <= 7 * 24 * 60 * 60 * 1000) {
      const target = new Date(now.getTime() + totalMs);
      const time24h = formatTime24hInTz(target, defaultTz);
      return {
        scheduledAt: target.toISOString(),
        time24h,
        timezone: defaultTz,
        recurrence,
        prePhoneAlertAt: new Date(Math.max(now.getTime(), target.getTime() - 10 * 60 * 1000)).toISOString(),
        minutesUntil: Math.round(totalMs / 60000)
      };
    }
  }

  const hasTomorrow = /\btomorrow\b/.test(lower);
  const hasToday = /\btoday\b/.test(lower);

  // 2. Clock time:
  //    a) Explicit "at/by/around/before H[:. ]MM am|pm" or "at/by H am|pm" or "at/by HH:MM" or "at/by HH MM"
  //    b) Standalone "H[:. ]MM am|pm" or "H am|pm" (without "at", e.g. "send pdf 3 20 pm")
  let hour = null;
  let minute = 0;
  let mer = '';

  const patterns = [
    // "at 3 20 pm", "at 3:20 pm", "at 3.20pm", "by 11 45 am"
    /\b(?:at|by|around|before|on)\s+(\d{1,2})(?:[:.\s]+([0-5]\d))\s*(a\.?m\.?|p\.?m\.?)\b/i,
    // "at 3:20" or "at 15:20" or "at 15.20" (colon or dot required when no am/pm so "at 3 2026" doesn't misparse)
    /\b(?:at|by|around|before)\s+(\d{1,2})[:.]([0-5]\d)\b/i,
    // "at 7 pm", "by 7pm", "at 7 in the evening"
    /\b(?:at|by|around|before)\s+(\d{1,2})\s*(a\.?m\.?|p\.?m\.?)\b/i,
    // Standalone "3 20 pm", "3:20 pm", "3.20pm"
    /\b(\d{1,2})(?:[:.\s]+([0-5]\d))\s*(a\.?m\.?|p\.?m\.?)\b/i,
    // Standalone "7 pm", "7pm"
    /\b(\d{1,2})\s*(a\.?m\.?|p\.?m\.?)\b/i,
    // "at 7" (bare hour with explicit "at/by" and optional time-of-day word)
    /\b(?:at|by)\s+(\d{1,2})(?:\s+o'?clock)?(?:\s+(?:in\s+the\s+)?(morning|afternoon|evening|night))?\b/i
  ];

  for (let i = 0; i < patterns.length; i++) {
    const m = lower.match(patterns[i]);
    if (!m) continue;
    const hVal = parseInt(m[1], 10);
    if (isNaN(hVal) || hVal > 23) continue;

    if (i === 0 || i === 3) {
      hour = hVal;
      minute = parseInt(m[2], 10);
      mer = m[3].replace(/\./g, '').toLowerCase();
    } else if (i === 1) {
      hour = hVal;
      minute = parseInt(m[2], 10);
      mer = '';
    } else if (i === 2 || i === 4) {
      hour = hVal;
      minute = 0;
      mer = m[2].replace(/\./g, '').toLowerCase();
    } else if (i === 5) {
      // Avoid matching things like "at 100%" or "at 2026"
      if (hVal === 0 || hVal > 23) continue;
      hour = hVal;
      minute = 0;
      const period = (m[2] || '').toLowerCase();
      if (period === 'morning') mer = 'am';
      else if (period === 'afternoon' || period === 'evening' || period === 'night') mer = 'pm';
    }
    break;
  }

  // Also check period-of-day words anywhere near time if mer is still empty
  if (hour !== null && !mer && hour >= 1 && hour <= 12) {
    if (/\b(in the evening|in the afternoon|at night|tonight)\b/.test(lower)) mer = 'pm';
    else if (/\b(in the morning)\b/.test(lower)) mer = 'am';
  }

  // Poka-Yoke: NEVER silently invent 09:00 AM when user did not state an explicit clock hour!
  if (hour === null) return null;

  if (mer === 'pm' && hour < 12) hour += 12;
  if (mer === 'am' && hour === 12) hour = 0;

  // Convert wall-clock (hour:minute) in defaultTz to exact UTC epoch
  let targetMs;
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: defaultTz,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    }).formatToParts(now);
    const getP = (t) => parseInt(parts.find((p) => p.type === t)?.value || '0', 10);
    const tzYear = getP('year'), tzMonth = getP('month'), tzDay = getP('day');
    const tzNowHour = getP('hour') % 24;
    const tzNowAsUtc = Date.UTC(tzYear, tzMonth - 1, tzDay, tzNowHour, getP('minute'), getP('second'));
    const offsetMs = tzNowAsUtc - now.getTime();

    // Smart AM/PM inference when meridiem was omitted and hour is 1..12:
    // If today's AM time already passed, try PM today before rolling to tomorrow!
    if (!mer && hour >= 1 && hour <= 11 && !hasTomorrow) {
      const amCandidate = Date.UTC(tzYear, tzMonth - 1, tzDay, hour, minute, 0, 0) - offsetMs;
      const pmCandidate = Date.UTC(tzYear, tzMonth - 1, tzDay, hour + 12, minute, 0, 0) - offsetMs;
      if (amCandidate <= now.getTime() && pmCandidate > now.getTime()) {
        hour += 12;
      }
    }

    const desiredAsUtc = Date.UTC(tzYear, tzMonth - 1, tzDay + (hasTomorrow ? 1 : 0), hour, minute, 0, 0);
    targetMs = desiredAsUtc - offsetMs;
    if (!hasTomorrow && !hasToday && targetMs <= now.getTime()) {
      targetMs += 24 * 60 * 60 * 1000;
    } else if (hasToday && targetMs <= now.getTime()) {
      // Even if user said "today", if it's slightly past, schedule 1 min from now or next day if > 6h past
      if (now.getTime() - targetMs > 6 * 60 * 60 * 1000) {
        targetMs += 24 * 60 * 60 * 1000;
      } else {
        targetMs = now.getTime() + 60 * 1000;
      }
    }
  } catch {
    const fallback = new Date(now.getTime());
    if (hasTomorrow) fallback.setDate(fallback.getDate() + 1);
    fallback.setHours(hour, minute, 0, 0);
    if (!hasTomorrow && fallback.getTime() <= now.getTime()) fallback.setDate(fallback.getDate() + 1);
    targetMs = fallback.getTime();
  }

  const target = new Date(targetMs);
  return {
    scheduledAt: target.toISOString(),
    time24h: formatTime24hInTz(target, defaultTz),
    timezone: defaultTz,
    recurrence,
    prePhoneAlertAt: new Date(Math.max(now.getTime(), target.getTime() - 10 * 60 * 1000)).toISOString(),
    minutesUntil: Math.round((target.getTime() - now.getTime()) / 60000)
  };
}

function formatTime24hInTz(dateObj, tz) {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(dateObj);
    const rawH = parseInt(parts.find((p) => p.type === 'hour')?.value || '0', 10);
    const rawM = parseInt(parts.find((p) => p.type === 'minute')?.value || '0', 10);
    const h = String(((Number.isFinite(rawH) ? rawH : 0) % 24 + 24) % 24).padStart(2, '0');
    const m = String(Math.max(0, Math.min(59, Number.isFinite(rawM) ? rawM : 0))).padStart(2, '0');
    return `${h}:${m}`;
  } catch {
    return `${String(dateObj.getHours() % 24).padStart(2, '0')}:${String(dateObj.getMinutes()).padStart(2, '0')}`;
  }
}

/**
 * Extracts the exact recipient name or phone number from user prompt.
 * Handles both capitalized names ("Allen", "Mom") and lowercase handles ("hpvothrsr").
 */
/**
 * Parses Reminders, Alarms, and Countdown Timers accurately across casual phrasings:
 *  - Timers: "set a timer for 10 minutes", "5 min timer", "timer 30 seconds", "countdown 1 hour 15 min"
 *  - Alarms: "set an alarm for 6:30 am", "wake me up at 7 am", "alarm 6 30 am", "daily alarm 6 am"
 *  - Reminders: "remind me to drink water in 15 minutes", "set a reminder at 8 pm to call Mom"
 */
export function parseReminderAlarmTimer(text, defaultTz = 'Asia/Kolkata') {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();

  // Poka-Yoke PY-1: HARD-REJECT cancel / remove / delete / stop / dismiss / turn-off requests!
  // It is structurally impossible for a remove/cancel request to set a new alarm/timer.
  if (/\b(remove|cancel|delete|stop|clear|dismiss|turn\s+off|switch\s+off|disable|unset|kill|abort|erase|discard)\b/.test(lower) &&
      !/\b(?:and|instead|then)\s+(?:set|create|add|schedule|make)\b/.test(lower)) {
    return null;
  }

  // Poka-Yoke: HARD-REJECT pure query requests ("what alarms do I have", "show my timers")
  if (/^\s*(?:show|list|what(?:'s| are| is)|check|view|do\s+i\s+have)\b/.test(lower) &&
      !/\b(set|create|add|start|schedule|remind|wake)\b/.test(lower)) {
    return null;
  }

  // Do NOT hijack WhatsApp/call/research/PDF/PPT delivery tasks
  if (/\b(whatsapp|send\s+(?:it|this|the\s+\w+)\s+to|share\s+(?:it|this|the\s+\w+)\s+(?:to|with)|deep\s+research|create\s+(?:a\s+)?(?:pdf|ppt|pptx|slides)|make\s+(?:a\s+)?(?:pdf|ppt|pptx|slides))\b/.test(lower)) {
    return null;
  }

  const isTimer = /\b(timer|countdown|stopwatch)\b/.test(lower);
  const isAlarm = /\b(alarm|wake\s+me\s+up|wake\s+up\s+alarm)\b/.test(lower);
  const isReminder = /\b(remind\s+me|reminder|alert\s+me|notify\s+me)\b/.test(lower);
  if (!isTimer && !isAlarm && !isReminder) return null;

  const kind = isTimer ? 'timer' : (isAlarm ? 'alarm' : 'reminder');
  const now = new Date();
  let triggerMs = null;
  let exactDurationSec = null;
  let explicitTime24h = null;
  let recurrence = null;

  // 1. Exact relative duration match (never confuse "6:30 am" with "30 m"!)
  // Strip clock times with am/pm or colons before scanning for durations so "6:30 am" never matches as duration!
  const textWithoutClock = raw
    .replace(/\b\d{1,2}[:.]\d{2}\s*(?:a\.?m\.?|p\.?m\.?)?\b/gi, ' ')
    .replace(/\b\d{1,2}\s*(?:a\.?m\.?|p\.?m\.?)\b/gi, ' ');

  if (/\bhalf\s+an?\s+hour\b/i.test(textWithoutClock)) {
    exactDurationSec = 1800;
  } else if (/\bquarter\s+(?:of\s+an?\s+)?hour\b/i.test(textWithoutClock)) {
    exactDurationSec = 900;
  } else if (/\b(?:for|in|after)\s+an?\s+hour\b/i.test(textWithoutClock)) {
    exactDurationSec = 3600;
  } else if (/\b(?:for|in|after)\s+a\s+minute\b/i.test(textWithoutClock)) {
    exactDurationSec = 60;
  } else {
    const hMatch = textWithoutClock.match(/\b(\d{1,2}(?:\.\d+)?)\s*(?:hours?|hrs?|hr)\b/i);
    const mMatch = textWithoutClock.match(/\b(\d{1,3}(?:\.\d+)?)\s*(?:minutes?|mins?|min)\b/i);
    const sMatch = textWithoutClock.match(/\b(\d{1,3})\s*(?:seconds?|secs?|sec)\b/i);
    // Compact form like "10m", "5h", "30s" only when standalone (not part of am/pm)
    const hShort = !hMatch ? textWithoutClock.match(/\b(\d{1,2})h\b/i) : null;
    const mShort = !mMatch ? textWithoutClock.match(/\b(\d{1,3})m\b/i) : null;
    const sShort = !sMatch ? textWithoutClock.match(/\b(\d{1,3})s\b/i) : null;

    const hrs = hMatch ? parseFloat(hMatch[1]) : (hShort ? parseInt(hShort[1], 10) : 0);
    const mins = mMatch ? parseFloat(mMatch[1]) : (mShort ? parseInt(mShort[1], 10) : 0);
    const secs = sMatch ? parseInt(sMatch[1], 10) : (sShort ? parseInt(sShort[1], 10) : 0);
    const totalSec = Math.round(hrs * 3600 + mins * 60 + secs);
    if (totalSec >= 1 && totalSec <= 7 * 24 * 3600) {
      exactDurationSec = totalSec;
    }
  }

  if (exactDurationSec !== null) {
    triggerMs = now.getTime() + exactDurationSec * 1000;
  }

  // 2. Exact wall-clock schedule ("at 6:30 am", "for 7 pm", "alarm 06:30", "wake me up at 6 30 am", "tomorrow at 9 am")
  if (!triggerMs) {
    const normalizedForClock = raw
      .replace(/\bfor\s+(\d{1,2}(?:[:.\s]+[0-5]\d)?\s*(?:a\.?m\.?|p\.?m\.?)?)\b/i, 'at $1')
      .replace(/\b(?:alarm|reminder|wake\s+me\s+up)\s+(\d{1,2}[:.][0-5]\d)\b/i, 'alarm at $1')
      .replace(/\bnoon\b/i, 'at 12:00 pm')
      .replace(/\bmidnight\b/i, 'at 12:00 am');
    const sched = parseNaturalSchedule(normalizedForClock, defaultTz);
    if (sched && sched.scheduledAt && sched.time24h) {
      triggerMs = new Date(sched.scheduledAt).getTime();
      explicitTime24h = sched.time24h;
      recurrence = sched.recurrence || null;
    }
  }

  // Poka-Yoke PY-2: Zero-Guess Parameter Gate!
  // If user asked to set an alarm/timer/reminder WITHOUT specifying any time/duration,
  // return needsClarification instead of inventing a fake time!
  if (!triggerMs || !Number.isFinite(triggerMs)) {
    if (/\b(set|create|add|start|schedule|put|remind\s+me|wake\s+me\s+up)\b/.test(lower)) {
      return { needsClarification: true, kind, missing: kind === 'timer' ? 'duration' : 'time' };
    }
    return null;
  }

  const target = new Date(triggerMs);
  // Preserve exact user wall-clock time24h (zero UTC drift!) for clock alarms, or tz-formatted target for relative timers
  const time24h = explicitTime24h || formatTime24hInTz(target, defaultTz);
  const durationSec = exactDurationSec !== null ? exactDurationSec : Math.max(1, Math.round((triggerMs - now.getTime()) / 1000));

  // Extract clean human label
  let label = raw
    .replace(/^\s*(?:please\s+)?(?:set|start|create|add|put|schedule)\s+(?:a\s+|an\s+|me\s+a\s+)?(?:timer|alarm|reminder|countdown)\s*/i, '')
    .replace(/^\s*(?:please\s+)?(?:remind\s+me|wake\s+me\s+up|alert\s+me|notify\s+me)\s*/i, '')
    .replace(/\b(?:for|in|after|at|by|around)\s+\d{1,2}(?:[:.\s]+[0-5]\d)?\s*(?:a\.?m\.?|p\.?m\.?|hours?|hrs?|hr|h|minutes?|mins?|min|m|seconds?|secs?|sec|s)\b/gi, ' ')
    .replace(/\b\d{1,3}(?:\.\d+)?\s*(?:hours?|hrs?|hr|minutes?|mins?|min|seconds?|secs?|sec)\b/gi, ' ')
    .replace(/\b(?:today|tomorrow|daily|every\s+day|every\s+weekday|weekdays|weekends|hourly)\b/gi, ' ')
    .replace(/^\s*(?:to|about|for|that)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!label || label.length < 2) {
    label = kind === 'timer' ? 'Timer' : (kind === 'alarm' ? 'Alarm' : 'Reminder');
  }

  return {
    kind,
    label: label.slice(0, 120),
    scheduledAt: target.toISOString(),
    triggerAtMs: triggerMs,
    time24h,
    timezone: defaultTz,
    recurrence,
    durationSec
  };
}

export function extractDeliveryTarget(text) {
  const raw = String(text || '').trim();
  const phoneMatch = raw.match(/\+?\d[\d\s-]{8,15}/);
  if (phoneMatch) return phoneMatch[0].replace(/\s+/g, '').trim();

  const patterns = [
    /\b(?:share|send|forward|deliver|email)\s+(?:it|this|that|the\s+(?:pdf|file|report|ppt|pptx|slides|presentation|doc|document))?\s*(?:to|with)\s+([a-zA-Z0-9._+-]+(?:\s+[a-zA-Z0-9._+-]+){0,2})/i,
    /\b(?:whatsapp|message|text|sms|call|dial|ring|notify|inform)\s+(?:to\s+)?(?:my\s+)?([a-zA-Z0-9._+-]+(?:\s+[a-zA-Z0-9._+-]+){0,2})/i
  ];

  const stopWords = new Set([
    'at', 'by', 'on', 'in', 'after', 'before', 'around', 'today', 'tomorrow',
    'daily', 'weekly', 'monthly', 'every', 'and', 'then', 'about', 'regarding',
    'with', 'via', 'whatsapp', 'sms', 'email', 'pdf', 'ppt', 'pptx', 'file',
    'him', 'her', 'them', 'someone', 'me', 'myself', 'it', 'this', 'that', 'saying', 'say', 'tell', 'telling', 'write', 'message'
  ]);

  for (const rx of patterns) {
    const m = raw.match(rx);
    if (!m || !m[1]) continue;
    const tokens = m[1].trim().split(/\s+/);
    const kept = [];
    for (const tok of tokens) {
      const cleanTok = tok.replace(/[,.;:!?]+$/, '');
      if (!cleanTok || stopWords.has(cleanTok.toLowerCase())) break;
      if (/^\d{1,2}(:\d{2})?$/.test(cleanTok)) break;
      kept.push(cleanTok);
    }
    if (kept.length) return kept.join(' ');
  }
  return '';
}

/**
 * Detects the single canonical output file format requested by the user.
 */
export function extractOutputFormat(text, focusMode = 'auto') {
  const lower = String(text || '').toLowerCase();
  if (focusMode === 'ppt' || /\b(pptx|ppt|powerpoint|presentation|slide\s*deck|slides|pitch\s*deck)\b/.test(lower)) {
    return 'pptx';
  }
  if (/\b(pdf|printable\s+report|pdf\s+report)\b/.test(lower)) return 'pdf';
  if (/\b(docx|word\s+doc|word\s+document)\b/.test(lower)) return 'docx';
  if (/\b(xlsx|excel|spreadsheet)\b/.test(lower)) return 'xlsx';
  if (/\b(csv)\b/.test(lower)) return 'csv';
  if (/\b(html|webpage)\b/.test(lower)) return 'html';
  if (/\b(markdown|\.md)\b/.test(lower)) return 'md';
  if (/\b(\.txt|text\s+file)\b/.test(lower)) return 'txt';
  return null;
}

/**
 * Strips scheduling and delivery wrappers so Arix Research / Arix Slides receives the pure topic.
 */
export function extractCleanTopic(text) {
  let s = String(text || '').trim();
  // Remove leading schedule phrases: "At 3 20 pm", "Tomorrow at 7pm", "In 10 minutes"
  s = s.replace(/^\s*(?:today|tomorrow)?\s*(?:at|by|around|in|after)\s+\d{1,2}(?:[:.\s]+[0-5]\d)?\s*(?:a\.?m\.?|p\.?m\.?|minutes?|mins?|hours?|hrs?)?\s*,?\s*/i, '');
  // Remove trailing schedule phrases
  s = s.replace(/\b(?:today|tomorrow)?\s*(?:at|by|around)\s+\d{1,2}(?:[:.\s]+[0-5]\d)?\s*(?:a\.?m\.?|p\.?m\.?)?\b/gi, ' ');
  // Remove ANY delivery clause from "and then send/share/whatsapp..." onwards (even with trailing "on whatsapp" or short names like "hp")
  s = s.replace(/\b(?:and\s+)?(?:then\s+)?(?:share|send|forward|deliver|whatsapp|message|sms)\b[\s\S]*$/i, '');
  // Remove file creation command fluff while keeping core topic
  s = s.replace(/\b(?:and\s+)?(?:create|make|generate|export|save)\s+(?:a\s+|the\s+)?(?:pdf|pptx|ppt|slides|presentation|file|document)\b/gi, ' ');
  s = s.replace(/^\s*(?:please\s+)?(?:do\s+|run\s+|perform\s+)?(?:a\s+)?(?:deep\s+)?(?:research|presentation|slides|ppt)\s+(?:on|about|for)\s+/i, '');
  s = s.replace(/\s+/g, ' ').replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, '').trim();
  return s || String(text || '').trim();
}

/**
 * Extracts the exact message text the user explicitly asked to send (e.g.
 * 'say "Happy birthday"', 'message Allen that meeting is at 5', 'tell him I am on my way').
 * Returns '' if the user did not specify custom message text.
 */
export function extractExactUserMessage(text) {
  const raw = String(text || '').trim();
  if (!raw) return '';
  const quoted = raw.match(/(?:say|saying|message|write|text|tell(?:\s+\w+)?|caption|with\s+message)\s*(?:that\s+)?["'“”]([^"'“”]{1,500})["'“”]/i);
  if (quoted && quoted[1]) return quoted[1].trim();
  const unquoted = raw.match(/\b(?:saying|with\s+(?:the\s+)?message(?:\s+that)?|and\s+(?:say|tell\s+(?:him|her|them)|write))\s+(?:that\s+)?(.{2,300})$/i);
  if (unquoted && unquoted[1]) {
    return unquoted[1]
      .replace(/\b(?:saying|say|tell|with\s+(?:the\s+)?message)\b[\s\S]*$/i, '').replace(/\b(?:on\s+whatsapp|via\s+whatsapp|by\s+sms|at\s+\d{1,2}(?:[:.\s]\d{2})?\s*(?:am|pm)?)\s*$/i, '')
      .replace(/^["'“”]+|["'“”]+$/g, '')
      .trim();
  }
  return '';
}

export function interpretMissionIntent(goal, focusMode = 'auto', timezone = 'Asia/Kolkata') {
  const text = String(goal || '').trim();
  const lower = text.toLowerCase();

  const needsResearch =
    focusMode === 'oracle' || focusMode === 'research' ||
    /\b(research|deep\s+research|investigate|deep\s+dive|market\s+analysis|current\s+affairs|compare|find\s+sources|latest\s+news|monitor|fact\s+check)\b/.test(lower);

  const needsSlides =
    focusMode === 'ppt' ||
    /\b(ppt|pptx|powerpoint|presentation|slide\s*deck|slides|pitch\s*deck)\b/.test(lower);

  const needsCode =
    focusMode === 'coder' ||
    /\b(build\s+a\s+website|create\s+a\s+website|web\s+app|codebase|full\s+stack|build\s+an\s+app|html\s+app|react\s+app)\b/.test(lower);

  const outputFormat = extractOutputFormat(text, focusMode);
  const needsPdf = outputFormat === 'pdf' || /\b(pdf|report\s+document|downloadable\s+report)\b/.test(lower);
  const needsSms = /\b(sms|text\s+message)\b/.test(lower);
  const needsWhatsApp = !needsSms && /\b(whatsapp|send\s+(?:it\s+|this\s+|the\s+\w+\s+)?to|share\s+(?:it\s+|this\s+|the\s+\w+\s+)?(?:to|with)|message\s+to|forward\s+(?:it\s+)?to|deliver\s+(?:it\s+)?to)\b/.test(lower);
  const needsCall = /\b(call|phone|dial|ring)\b/.test(lower);
  const wantsAiToSpeakOnCall = needsCall && /\b(tell|talk|speak|explain|inform|ask|say)\b/.test(lower);
  const recipient = extractDeliveryTarget(text);
  const cleanTopic = extractCleanTopic(text);
  const userMessage = extractExactUserMessage(text);
  const schedule = parseNaturalSchedule(text, timezone);

  const requiresDevice =
    needsWhatsApp || needsSms || needsCall ||
    /\b(file\s+manager|local\s+file|notification|brightness|volume|flashlight|bluetooth|location|open\s+app|battery)\b/.test(lower);

  return {
    objective: text,
    cleanTopic,
    needsResearch,
    needsSlides,
    needsCode,
    needsPdf,
    outputFormat: outputFormat || (needsSlides ? 'pptx' : (needsPdf ? 'pdf' : null)),
    needsWhatsApp,
    needsSms,
    needsCall,
    wantsAiToSpeakOnCall,
    recipient,
    userMessage,
    schedule,
    requiresDevice
  };
}

/**
 * Zero-Distortion Specialist Prompt Compiler:
 * Preserves the user's exact verbatim intent & constraints when delegating to
 * Arix Research, Arix Slides Studio, or Arix Coder.
 */
export function compileZeroDistortionPrompt(specialist, originalObjective, contextSummary = '') {
  const cleanTopic = extractCleanTopic(originalObjective);
  const base = `TOPIC: ${cleanTopic}\n\nVERBATIM USER OBJECTIVE (DO NOT DISTORT, OMIT, OR ALTER ANY REQUIREMENT):\n${originalObjective}`;
  const ctx = contextSummary ? `\n\nVERIFIED UPSTREAM CONTEXT:\n${String(contextSummary).slice(0, 6000)}` : '';
  if (specialist === 'research') {
    return `${base}${ctx}\n\nTASK FOR ARIX RESEARCH: Conduct exhaustive, verified, source-backed research answering every requirement in the topic above. Focus purely on factual research content (do not output device JSON actions).`;
  }
  if (specialist === 'slides') {
    return `${base}${ctx}\n\nTASK FOR ARIX SLIDES STUDIO: Build a complete, visually structured presentation deck fulfilling every requirement in the topic above using the verified upstream context.`;
  }
  if (specialist === 'coder') {
    return `${base}${ctx}\n\nTASK FOR ARIX CODER: Build complete, production-ready, tested code fulfilling every requirement in the verbatim objective above.`;
  }
  return `${base}${ctx}`;
}

export function buildDynamicMissionGraph(missionId, intent) {
  const nodes = [];
  const add = (node) => nodes.push({
    missionId,
    status: 'pending',
    attempts: 0,
    maxAttempts: 2,
    verificationStatus: 'unverified',
    dependencies: [],
    requiresPhysicalDevice: false,
    ...node
  });

  if (intent.needsResearch) {
    add({
      id: 'node_research',
      type: 'delegate_research',
      label: 'Researching & gathering verified sources',
      priority: 1,
      specialistPrompt: compileZeroDistortionPrompt('research', intent.objective)
    });
  }

  if (intent.needsSlides) {
    add({
      id: 'node_slides',
      type: 'delegate_slides',
      label: 'Building presentation slides',
      priority: 2,
      dependencies: intent.needsResearch ? ['node_research'] : [],
      specialistPrompt: compileZeroDistortionPrompt('slides', intent.objective)
    });
  }

  if (intent.needsCode) {
    add({
      id: 'node_coder',
      type: 'delegate_coder',
      label: 'Building project codebase',
      priority: 2,
      dependencies: intent.needsResearch ? ['node_research'] : [],
      specialistPrompt: compileZeroDistortionPrompt('coder', intent.objective)
    });
  }

  if (intent.schedule) {
    add({
      id: 'node_schedule',
      type: 'schedule_workflow',
      label: `Scheduling durable workflow (${intent.schedule.time24h})`,
      priority: 3,
      dependencies: nodes.map((n) => n.id),
      requiresPhysicalDevice: intent.requiresDevice,
      schedule: intent.schedule
    });
  }

  return {
    version: 1,
    nodes
  };
}

export function getReadyParallelNodes(graph) {
  const nodes = Array.isArray(graph?.nodes) ? graph.nodes : [];
  const completedIds = new Set(
    nodes
      .filter((n) => n.status === 'completed' || n.status === 'completed_degraded')
      .map((n) => n.id)
  );
  return nodes.filter((n) => {
    if (n.status !== 'pending') return false;
    return (n.dependencies || []).every((dep) => completedIds.has(dep));
  });
}

/**
 * Detects genuine material ambiguities before irreversible or external actions
 * (e.g., missing recipient for WhatsApp/call/email). Never blocks when a recipient is named.
 */
export function detectMissionAmbiguities(goal, intent) {
  const text = String(goal || '').trim();
  const lower = text.toLowerCase();
  const ambiguities = [];

  const hasExtractedRecipient = Boolean(intent?.recipient && intent.recipient.length >= 2);
  const hasPhoneNumber = /\+?\d[\d\s-]{7,15}/.test(text);
  const hasEmail = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(text);
  const hasNamedRecipient =
    hasExtractedRecipient ||
    (/\b(?:to|with|call|message|whatsapp|text|email|notify|inform|tell)\s+(?:my\s+)?[a-zA-Z0-9._+-]{2,28}/i.test(text) &&
      !/\b(?:to|with|call|message|whatsapp|text|email|notify|inform|tell)\s+(?:him|her|them|someone|this contact|that contact|the contact)\b/i.test(lower));

  if ((intent?.needsWhatsApp || intent?.needsSms || intent?.needsCall) && !hasPhoneNumber && !hasEmail && !hasNamedRecipient) {
    ambiguities.push({
      field: 'recipient',
      severity: 'blocking_external',
      question: 'Who should Arix send this to or call? Please share the exact contact name or phone number.'
    });
  }

  if (intent?.wantsAiToSpeakOnCall && text.split(/\s+/).length <= 5 && !/\b(about|explain|report|project|topic|meeting|remind|tell)\b/i.test(lower)) {
    ambiguities.push({
      field: 'call_topic',
      severity: 'clarify_before_call',
      question: 'What exact message or topic should Arix explain during the call?'
    });
  }

  return ambiguities;
}
