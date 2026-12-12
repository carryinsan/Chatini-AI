/**
 * Arix Pilot Universal Intent Interpreter & Dynamic Mission Graph (lib/pilot/pilot-intent-graph.js)
 *
 * - Extracts objectives, output formats, scheduled times/timezones, contacts,
 *   and physical-device dependencies.
 * - Compiles ZERO-DISTORTION prompts for dedicated Arix specialist engines
 *   (Arix Research, Arix Slides Studio, Arix Coder) instead of doing them inline.
 * - Resolves parallel-ready DAG waves so independent nodes execute concurrently.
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

export function parseNaturalSchedule(text, defaultTz = 'Asia/Kolkata') {
  const lower = String(text || '').toLowerCase();
  const timeMatch = lower.match(/\b(?:at|by)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i);
  const hasTomorrow = /\btomorrow\b/.test(lower);
  const recurrence =
    /\bevery\s+day\b|\bdaily\b/.test(lower) ? 'daily' :
    /\bevery\s+week\b|\bweekly\b|\bevery\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.test(lower) ? 'weekly' :
    /\bevery\s+month\b|\bmonthly\b/.test(lower) ? 'monthly' :
    null;

  if (!timeMatch && !hasTomorrow && !recurrence) return null;

  let hour = timeMatch ? parseInt(timeMatch[1], 10) : 9;
  const minute = timeMatch && timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
  const mer = timeMatch && timeMatch[3] ? timeMatch[3].toLowerCase() : '';
  if (mer === 'pm' && hour < 12) hour += 12;
  if (mer === 'am' && hour === 12) hour = 0;

  const now = new Date();
  // Convert wall-clock (hour:minute) in defaultTz to exact UTC epoch (works accurately on UTC Vercel servers)
  let targetMs;
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: defaultTz,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    }).formatToParts(now);
    const getP = (t) => parseInt(parts.find((p) => p.type === t)?.value || '0', 10);
    const tzYear = getP('year'), tzMonth = getP('month'), tzDay = getP('day');
    const tzNowAsUtc = Date.UTC(tzYear, tzMonth - 1, tzDay, getP('hour') % 24, getP('minute'), getP('second'));
    const offsetMs = tzNowAsUtc - now.getTime();
    let desiredAsUtc = Date.UTC(tzYear, tzMonth - 1, tzDay + (hasTomorrow ? 1 : 0), hour, minute, 0, 0);
    targetMs = desiredAsUtc - offsetMs;
    if (!hasTomorrow && targetMs <= now.getTime()) {
      targetMs += 24 * 60 * 60 * 1000;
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
    prePhoneAlertAt: new Date(target.getTime() - 15 * 60 * 1000).toISOString()
  };
}

export function interpretMissionIntent(goal, focusMode = 'auto', timezone = 'Asia/Kolkata') {
  const text = String(goal || '').trim();
  const lower = text.toLowerCase();

  const needsResearch =
    focusMode === 'oracle' || focusMode === 'research' ||
    /\b(research|investigate|deep dive|market analysis|compare|find sources|latest news|monitor|fact check)\b/.test(lower);

  const needsSlides =
    focusMode === 'ppt' ||
    /\b(ppt|pptx|presentation|slide deck|slides|pitch deck)\b/.test(lower);

  const needsCode =
    focusMode === 'coder' ||
    /\b(build a website|create a website|web app|codebase|full stack|build an app|html app|react app)\b/.test(lower);

  const needsPdf = /\b(pdf|report document|downloadable report)\b/.test(lower);
  const needsWhatsApp = /\b(whatsapp|send to|message to|forward to)\b/.test(lower);
  const needsCall = /\b(call|phone|dial|ring)\b/.test(lower);
  const wantsAiToSpeakOnCall = needsCall && /\b(tell|talk|speak|explain|inform|ask|say)\b/.test(lower);
  const schedule = parseNaturalSchedule(text, timezone);

  const requiresDevice =
    needsWhatsApp || needsCall ||
    /\b(file manager|local file|notification|brightness|volume|flashlight|bluetooth|location|open app|battery)\b/.test(lower);

  return {
    objective: text,
    needsResearch,
    needsSlides,
    needsCode,
    needsPdf,
    needsWhatsApp,
    needsCall,
    wantsAiToSpeakOnCall,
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
  const base = `VERBATIM USER OBJECTIVE (DO NOT DISTORT, OMIT, OR ALTER ANY REQUIREMENT):\n${originalObjective}`;
  const ctx = contextSummary ? `\n\nVERIFIED UPSTREAM CONTEXT:\n${String(contextSummary).slice(0, 5000)}` : '';
  if (specialist === 'research') {
    return `${base}${ctx}\n\nTASK FOR ARIX RESEARCH: Conduct exhaustive, verified, source-backed research answering every requirement in the verbatim objective above.`;
  }
  if (specialist === 'slides') {
    return `${base}${ctx}\n\nTASK FOR ARIX SLIDES STUDIO: Build a complete, visually structured presentation deck fulfilling every requirement in the verbatim objective above using the verified upstream context.`;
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
      label: 'Delegating to Arix Research',
      priority: 1,
      specialistPrompt: compileZeroDistortionPrompt('research', intent.objective)
    });
  }

  if (intent.needsSlides) {
    add({
      id: 'node_slides',
      type: 'delegate_slides',
      label: 'Delegating to Arix Slides Studio',
      priority: 2,
      dependencies: intent.needsResearch ? ['node_research'] : [],
      specialistPrompt: compileZeroDistortionPrompt('slides', intent.objective)
    });
  }

  if (intent.needsCode) {
    add({
      id: 'node_coder',
      type: 'delegate_coder',
      label: 'Delegating to Arix Coder',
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
 * (e.g., missing recipient for WhatsApp/call/email). Never blocks safe defaultable work.
 */
export function detectMissionAmbiguities(goal, intent) {
  const text = String(goal || '').trim();
  const lower = text.toLowerCase();
  const ambiguities = [];

  const hasPhoneNumber = /\+?\d[\d\s-]{7,15}/.test(text);
  const hasEmail = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(text);
  const hasNamedRecipient =
    /\b(?:to|call|message|whatsapp|text|email|notify|inform|tell)\s+(?:my\s+)?(?:sir|manager|boss|mom|dad|bro|brother|sister|wife|husband|doctor|[A-Z][a-z]{1,24})/i.test(text) &&
    !/\b(?:to|call|message|whatsapp|text|email|notify|inform|tell)\s+(?:him|her|them|someone|this contact|that contact|the contact)\b/i.test(lower);

  if ((intent?.needsWhatsApp || intent?.needsCall) && !hasPhoneNumber && !hasEmail && !hasNamedRecipient) {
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
