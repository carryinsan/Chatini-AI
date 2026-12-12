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

  const recurrence =
    /\bevery\s+day\b|\bdaily\b/.test(lower) ? 'daily' :
    /\bevery\s+week\b|\bweekly\b|\bevery\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.test(lower) ? 'weekly' :
    /\bevery\s+month\b|\bmonthly\b/.test(lower) ? 'monthly' :
    null;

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

  if (hour === null && !hasTomorrow && !recurrence) return null;
  if (hour === null) {
    hour = 9;
    minute = 0;
    mer = 'am';
  }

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
    time24h: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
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
    const h = parts.find((p) => p.type === 'hour')?.value || '09';
    const m = parts.find((p) => p.type === 'minute')?.value || '00';
    return `${h}:${m}`;
  } catch {
    return `${String(dateObj.getHours()).padStart(2, '0')}:${String(dateObj.getMinutes()).padStart(2, '0')}`;
  }
}

/**
 * Extracts the exact recipient name or phone number from user prompt.
 * Handles both capitalized names ("Allen", "Mom") and lowercase handles ("hpvothrsr").
 */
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
    'him', 'her', 'them', 'someone', 'me', 'myself', 'it', 'this', 'that'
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
  // 1. Explicit quoted text after say/message/write/send/tell
  const quoted = raw.match(/(?:say|saying|message|write|text|tell(?:\s+\w+)?|caption|with\s+message)\s*(?:that\s+)?["'“”]([^"'“”]{1,500})["'“”]/i);
  if (quoted && quoted[1]) return quoted[1].trim();
  // 2. Unquoted "say/tell/message <contact> that <msg>" or "saying <msg>"
  const unquoted = raw.match(/(?:saying|with\s+(?:the\s+)?message(?:\s+that)?|and\s+(?:say|tell\s+(?:him|her|them)|write))\s+(?:that\s+)?(.{2,300})$/i);
  if (unquoted && unquoted[1]) {
    return unquoted[1]
      .replace(/(?:on\s+whatsapp|via\s+whatsapp|by\s+sms|at\s+\d{1,2}(?:[:.\s]\d{2})?\s*(?:am|pm)?)\s*$/i, '')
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
