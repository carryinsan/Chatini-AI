/**
 * Arix JARVIS V38 — Pillar 6: Proactive Intelligence, Notification Triage & Anticipatory Pre-Work
 * Route: /api/jarvis-proactive
 */
import {
  scoreInterruptibility,
  triageIncomingEvent,
  recordProactiveItem,
  getProactiveDigest
} from '../../lib/jarvis/proactive-engine.js';
import { queryKnowledgeGraph, updateWorkingMemory } from '../../lib/jarvis/memory-graph.js';
import { callTier1Reflex } from '../../lib/jarvis/cognitive-router.js';
import { formatForVoice } from '../../lib/jarvis/voice-persona.js';
import { inspectAndIsolateUntrustedText } from '../../lib/jarvis/security-guardrails.js';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

export default async function handler(request) {
  const url = new URL(request.url);
  const qAction = (url.searchParams.get('action') || '').toLowerCase();
  const qUser = url.searchParams.get('userId') || 'default';

  if (request.method === 'GET') {
    const digest = await getProactiveDigest(qUser, 25);
    return json({ ok: true, count: digest.length, digest });
  }

  if (request.method !== 'POST') return json({ ok: false, error: 'Method not allowed.' }, 405);

  let body = {};
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'Invalid JSON body.' }, 400);
  }

  const action = String(body.action || qAction || 'ingest').toLowerCase();
  const userId = String(body.userId || qUser || 'default');

  // 1. Ingest incoming notification / webhook event -> triage -> interruptibility score
  if (action === 'ingest' || action === 'triage') {
    const triaged = triageIncomingEvent(body.event || body);
    const decision = scoreInterruptibility(triaged, body.context || {});
    const record = { ...triaged, decision };
    await recordProactiveItem(userId, record);

    let spokenCue = '';
    if (decision.deliveryMode === 'SPEAK_NOW') {
      spokenCue = formatForVoice(`${triaged.sender || triaged.app} sent an urgent update: ${triaged.body.slice(0, 110)}`);
    }

    return json({ ok: true, item: record, deliveryMode: decision.deliveryMode, spokenCue });
  }

  // 2. Sync live Android context vector (battery, bluetooth, DND, location label, upcoming event)
  if (action === 'context_sync') {
    const working = await updateWorkingMemory(userId, { contextVector: body.context || {} });
    return json({ ok: true, working });
  }

  // 3. Anticipatory Pre-Work: prepare brief before upcoming meeting / event
  if (action === 'anticipate') {
    const upcomingEvent = body.upcomingEvent || {};
    const title = String(upcomingEvent.title || body.title || '').trim();
    const attendee = String(upcomingEvent.attendee || body.attendee || '').trim();
    if (!title && !attendee) {
      return json({ ok: false, error: 'upcomingEvent.title or attendee is required.' }, 400);
    }

    const graph = await queryKnowledgeGraph(userId, attendee || title);
    const digest = await getProactiveDigest(userId, 10);
    const relevantMsgs = digest.filter((d) =>
      `${d.sender} ${d.title} ${d.body}`.toLowerCase().includes((attendee || title).toLowerCase())
    );
    const isolatedMsgs = inspectAndIsolateUntrustedText(JSON.stringify(relevantMsgs), 'recent_notifications');

    let brief = `Upcoming: ${title}${attendee ? ` with ${attendee}` : ''}.`;
    try {
      const out = await callTier1Reflex({
        systemPrompt: 'You are Arix JARVIS preparing an anticipatory 2-sentence spoken pre-meeting brief. Mention relevant recent messages or open commitments concisely. No markdown.',
        messages: [{
          role: 'user',
          content: `Upcoming event: ${JSON.stringify(upcomingEvent)}\nKnowledge Graph: ${JSON.stringify(graph)}\n${isolatedMsgs.isolated}`
        }],
        maxTokens: 160
      });
      brief = formatForVoice(out.text);
    } catch {
      // keep concise deterministic brief
    }

    return json({ ok: true, spokenBrief: brief, matchedEntities: graph.entities.length, relatedNotifications: relevantMsgs.length });
  }

  return json({ ok: false, error: `Unknown jarvis-proactive action: ${action}` }, 400);
}
