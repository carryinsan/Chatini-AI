/**
 * Arix JARVIS V38 — Pillar 6: Proactive Intelligence, Interruptibility & Anticipatory Pre-Work
 *
 * Scores every incoming event (email, calendar, notification, web monitor, commitment)
 * on Urgency x Relevance vs. User Busyness (meeting, driving, sleeping, DND, earbuds)
 * and classifies into SPEAK_NOW | AMBIENT_CARD | BATCH_DIGEST.
 */
import { kvGetJson, kvSetJson } from './state-store.js';

export function scoreInterruptibility(event = {}, userContext = {}) {
  const urgency = Math.max(0, Math.min(10, Number(event.urgency ?? 5)));
  const relevance = Math.max(0, Math.min(10, Number(event.relevance ?? 5)));
  const basePriority = (urgency * 0.6) + (relevance * 0.4); // 0..10

  // Compute user busyness penalty
  let busynessPenalty = 0;
  const reasons = [];

  if (userContext.dndEnabled) {
    busynessPenalty += 4.5;
    reasons.push('DND active');
  }
  if (userContext.inMeeting) {
    busynessPenalty += 3.5;
    reasons.push('in meeting');
  }
  if (userContext.motion === 'driving' || userContext.bluetoothType === 'car') {
    // Driving: suppress visual cards, allow only high-urgency voice
    busynessPenalty += 1.5;
    reasons.push('driving');
  }
  const hour = Number.isFinite(userContext.localHour) ? userContext.localHour : new Date().getHours();
  if (hour >= 23 || hour < 6) {
    busynessPenalty += 4.0;
    reasons.push('sleeping hours');
  }
  if (userContext.bluetoothType === 'earbuds') {
    // Wearing earbuds lowers friction for gentle spoken cues
    busynessPenalty = Math.max(0, busynessPenalty - 1.5);
    reasons.push('earbuds connected');
  }

  const netScore = Number((basePriority - busynessPenalty).toFixed(2));

  let deliveryMode = 'BATCH_DIGEST';
  if (urgency >= 9 || netScore >= 6.5) {
    deliveryMode = 'SPEAK_NOW';
  } else if (netScore >= 3.5 && userContext.motion !== 'driving') {
    deliveryMode = 'AMBIENT_CARD';
  }

  return {
    basePriority: Number(basePriority.toFixed(2)),
    busynessPenalty: Number(busynessPenalty.toFixed(2)),
    netScore,
    deliveryMode,
    reasons
  };
}

/**
 * Classifies an incoming Android notification or webhook event and computes urgency/relevance.
 */
export function triageIncomingEvent({ app = '', sender = '', title = '', body = '', kind = 'notification' }) {
  const combined = `${title} ${body}`.toLowerCase();
  let urgency = 4;
  let relevance = 5;
  let category = 'general';

  if (/\b(otp|verification code|security alert|login attempt|fraud|debited|payment failed)\b/.test(combined)) {
    urgency = 9;
    relevance = 9;
    category = 'security_or_finance';
  } else if (/\b(urgent|asap|emergency|missed call|calling now|reschedule|cancelled|canceled|meeting in \d+ min)\b/.test(combined)) {
    urgency = 8;
    relevance = 8;
    category = 'urgent_comms';
  } else if (/\b(deadline|invoice|budget|deck|presentation|manager|sir|boss|client|interview)\b/.test(combined)) {
    urgency = 7;
    relevance = 8;
    category = 'work_priority';
  } else if (/\b(sale|offer|discount|promo|unsubscribe|newsletter|cashback|coupon)\b/.test(combined)) {
    urgency = 1;
    relevance = 1;
    category = 'noise_promo';
  }

  if (/whatsapp|gmail|calendar|phone|dialer|slack|teams/i.test(app)) {
    relevance = Math.min(10, relevance + 1);
  }

  return {
    app,
    sender: sender || title,
    title,
    body: String(body || '').slice(0, 400),
    kind,
    category,
    urgency,
    relevance,
    ts: new Date().toISOString()
  };
}

export async function recordProactiveItem(userId = 'default', item) {
  const safeId = String(userId || 'default').replace(/[^a-zA-Z0-9._:@-]/g, '_');
  const queue = (await kvGetJson(`proactive:${safeId}`, [])) || [];
  queue.unshift(item);
  const trimmed = queue.slice(0, 60);
  await kvSetJson(`proactive:${safeId}`, trimmed, 86400 * 7);
  return item;
}

export async function getProactiveDigest(userId = 'default', limit = 20) {
  const safeId = String(userId || 'default').replace(/[^a-zA-Z0-9._:@-]/g, '_');
  const queue = (await kvGetJson(`proactive:${safeId}`, [])) || [];
  return queue.slice(0, limit);
}

/**
 * V44: LLM-Backed Intelligent Notification Triage (cross-references calendar & memory graph).
 * Falls back gracefully to fast heuristic triage when no LLM key is configured.
 */
export async function triageIncomingEventWithLlm(event = {}, userContext = {}, memoryContext = '') {
  const baseline = triageIncomingEvent(event);
  const env = globalThis.process?.env || {};
  const groqKey = String(env.GROQ_API_KEY || '').trim();
  if (!groqKey) return baseline;
  try {
    const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${groqKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'llama-3.1-8b-instant',
        temperature: 0.15,
        max_tokens: 160,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: 'Triage an incoming user notification. Return JSON: {"urgency":0-10,"relevance":0-10,"category":"string","spokenSuggestion":"1 concise sentence suggesting a concrete action or empty string"}'
          },
          {
            role: 'user',
            content: JSON.stringify({ event: baseline, userContext, memoryContext: String(memoryContext || '').slice(0, 500) })
          }
        ]
      }),
      signal: AbortSignal.timeout(4500)
    });
    if (resp.ok) {
      const data = await resp.json();
      const parsed = JSON.parse(data?.choices?.[0]?.message?.content || '{}');
      return {
        ...baseline,
        urgency: Number.isFinite(parsed.urgency) ? Math.max(0, Math.min(10, Number(parsed.urgency))) : baseline.urgency,
        relevance: Number.isFinite(parsed.relevance) ? Math.max(0, Math.min(10, Number(parsed.relevance))) : baseline.relevance,
        category: String(parsed.category || baseline.category),
        spokenSuggestion: String(parsed.spokenSuggestion || '').slice(0, 220),
        triagedBy: 'llm'
      };
    }
  } catch { /* fallback to baseline */ }
  return baseline;
}

/**
 * V44: Pre-Computed "Zero-Ask" Tactical Brief (Shadow Anticipation).
 */
export async function precomputeZeroAskBrief(userId = 'owner', opts = {}) {
  const normalized = typeof opts === 'string' ? { eventTitle: opts } : (opts && typeof opts === 'object' ? opts : {});
  const { eventTitle = '', participants = [], memoryHits = [], openCommitments = [] } = normalized;
  const safeId = String(userId || 'owner').replace(/[^a-zA-Z0-9._:@-]/g, '_');
  const who = Array.isArray(participants) && participants.length ? participants.join(', ') : 'the upcoming session';
  const topMem = (memoryHits || []).slice(0, 3).map((m) => m.title || m.content).filter(Boolean);
  const topComm = (openCommitments || []).slice(0, 2).map((c) => c.name || c).filter(Boolean);
  const spokenBrief = [
    `Quick brief for ${eventTitle || who}:`,
    topComm.length ? `Open commitments: ${topComm.join('; ')}.` : '',
    topMem.length ? `Recent context: ${topMem[0].slice(0, 120)}.` : 'No unresolved blockers found.'
  ].filter(Boolean).join(' ');

  const brief = {
    eventTitle: String(eventTitle || 'Upcoming Event'),
    participants,
    spokenBrief,
    memoryCount: topMem.length,
    commitmentCount: topComm.length,
    createdAt: new Date().toISOString()
  };
  await kvSetJson(`zero_ask_brief:${safeId}`, brief, 86400);
  return brief;
}

export async function getLatestZeroAskBrief(userId = 'owner') {
  const safeId = String(userId || 'owner').replace(/[^a-zA-Z0-9._:@-]/g, '_');
  return await kvGetJson(`zero_ask_brief:${safeId}`, null);
}

/**
 * V44: Earned-Trust Digital Twin (Per-Contact Tone & Scoped Autonomy Rules).
 */
export async function setContactAutonomyRule(userId = 'owner', { contact = '', tone = 'warm', autonomy = 'ask', maxSpendInr = 0 } = {}) {
  const safeId = String(userId || 'owner').replace(/[^a-zA-Z0-9._:@-]/g, '_');
  const key = String(contact || '').trim().toLowerCase();
  if (!key) return null;
  const rules = (await kvGetJson(`twin_rules:${safeId}`, {})) || {};
  rules[key] = {
    contact: String(contact).trim(),
    tone: ['formal', 'warm', 'casual', 'hinglish', 'gujarati'].includes(tone) ? tone : 'warm',
    autonomy: ['ask', 'draft_only', 'autopilot_low_stakes'].includes(autonomy) ? autonomy : 'ask',
    maxSpendInr: Math.max(0, Number(maxSpendInr || 0)),
    updatedAt: new Date().toISOString()
  };
  await kvSetJson(`twin_rules:${safeId}`, rules, 86400 * 90);
  return rules[key];
}

export async function getContactAutonomyRule(userId = 'owner', contact = '') {
  const safeId = String(userId || 'owner').replace(/[^a-zA-Z0-9._:@-]/g, '_');
  const rules = (await kvGetJson(`twin_rules:${safeId}`, {})) || {};
  const key = String(contact || '').trim().toLowerCase();
  return key ? (rules[key] || null) : rules;
}
