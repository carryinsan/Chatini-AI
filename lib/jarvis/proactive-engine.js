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
  const safeId = String(userId || 'default').replace(/[^a-zA-Z0-9._:-]/g, '_');
  const queue = (await kvGetJson(`proactive:${safeId}`, [])) || [];
  queue.unshift(item);
  const trimmed = queue.slice(0, 60);
  await kvSetJson(`proactive:${safeId}`, trimmed, 86400 * 7);
  return item;
}

export async function getProactiveDigest(userId = 'default', limit = 20) {
  const safeId = String(userId || 'default').replace(/[^a-zA-Z0-9._:-]/g, '_');
  const queue = (await kvGetJson(`proactive:${safeId}`, [])) || [];
  return queue.slice(0, limit);
}
