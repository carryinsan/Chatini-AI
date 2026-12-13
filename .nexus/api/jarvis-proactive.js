/**
 * Arix JARVIS V38 — Pillar 6: Proactive Intelligence, Notification Triage & Anticipatory Pre-Work
 * Route: /api/jarvis-proactive
 */
import {
  scoreInterruptibility,
  triageIncomingEvent,
  triageIncomingEventWithLlm,
  precomputeZeroAskBrief,
  getLatestZeroAskBrief,
  setContactAutonomyRule,
  getContactAutonomyRule,
  recordProactiveItem,
  getProactiveDigest
} from '../../lib/jarvis/proactive-engine.js';
import { loadUserMemory, searchEpisodicMemory, queryKnowledgeGraph, updateWorkingMemory } from '../../lib/jarvis/memory-graph.js';
import { fetchUpcomingCalendarEvents, fetchRecentGmailMessages } from '../../lib/jarvis/google-connectors.js';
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

  // 1. Ingest incoming notification / webhook event -> LLM-powered triage + Digital Twin autonomy rule -> interruptibility score
  if (action === 'ingest' || action === 'triage') {
    const evt = body.event || body;
    let memoryContext = '';
    try {
      const brain = await loadUserMemory(userId);
      const recentEp = (brain?.episodic || []).slice(0, 8).map((e) => `${e.title || ''}: ${e.content || ''}`).join(' | ');
      memoryContext = recentEp.slice(0, 800);
    } catch {}
    const triaged = await triageIncomingEventWithLlm(evt, body.context || {}, memoryContext);
    const autonomyRule = triaged.sender ? await getContactAutonomyRule(userId, triaged.sender) : null;
    const decision = scoreInterruptibility(triaged, body.context || {});
    const record = { ...triaged, autonomyRule, decision };
    await recordProactiveItem(userId, record);

    let spokenCue = '';
    if (decision.deliveryMode === 'SPEAK_NOW') {
      spokenCue = formatForVoice(`${triaged.sender || triaged.app} sent an urgent update: ${(triaged.body || triaged.title || '').slice(0, 110)}`);
    }

    return json({ ok: true, item: record, deliveryMode: decision.deliveryMode, autonomyRule, spokenCue });
  }

  // 1b. Pre-computed Zero-Ask Brief fed by real Google Calendar + Gmail + Vector Memory + Commitments
  if (action === 'zero_ask_brief') {
    const existing = !body.refresh ? await getLatestZeroAskBrief(userId) : null;
    if (existing && !body.eventTitle) {
      return json({ ok: true, brief: existing, cached: true });
    }
    const [calRes, mailRes, brain] = await Promise.all([
      fetchUpcomingCalendarEvents(userId, { hoursAhead: 24, maxResults: 5 }).catch(() => ({ connected: false, events: [] })),
      fetchRecentGmailMessages(userId, { query: 'newer_than:3d', maxResults: 5 }).catch(() => ({ connected: false, messages: [] })),
      loadUserMemory(userId).catch(() => null)
    ]);
    const nextEvent = (calRes.events || [])[0] || null;
    const eventTitle = String(body.eventTitle || nextEvent?.title || (body.triggerType ? `${body.triggerType} brief` : 'Daily Brief'));
    const participants = Array.isArray(body.participants) && body.participants.length
      ? body.participants
      : (nextEvent?.attendees || []);

    const searchQuery = [eventTitle, ...participants].filter(Boolean).join(' ') || 'upcoming';
    const memHits = await searchEpisodicMemory(userId, searchQuery, 5).catch(() => []);
    const emailHits = (mailRes.messages || []).slice(0, 3).map((m) => ({
      title: `Email from ${m.from}: ${m.subject}`,
      content: m.snippet
    }));
    const combinedMemoryHits = [...memHits, ...emailHits];

    const entities = Object.values(brain?.graph?.entities || {});
    const openCommitments = entities
      .filter((e) => e.type === 'commitment' || e.type === 'task' || e.attributes?.status === 'open')
      .map((e) => e.name)
      .slice(0, 5);

    const brief = await precomputeZeroAskBrief(userId, {
      eventTitle,
      participants,
      memoryHits: combinedMemoryHits,
      openCommitments
    });
    return json({
      ok: true,
      brief,
      sources: {
        googleConnected: Boolean(calRes.connected || mailRes.connected),
        calendarEvents: (calRes.events || []).length,
        recentEmails: (mailRes.messages || []).length,
        memoryHits: memHits.length
      }
    });
  }

  // 1c. Earned-Trust Digital Twin contact autonomy rule (passes structured object matching proactive-engine.js)
  if (action === 'autonomy_rule') {
    const contact = String(body.contact || '').trim();
    if (!contact) return json({ ok: false, error: 'contact is required.' }, 400);
    const autonomyMode = body.autonomy || body.mode;
    if (autonomyMode || body.tone || body.maxSpendInr !== undefined) {
      const saved = await setContactAutonomyRule(userId, {
        contact,
        tone: String(body.tone || 'warm'),
        autonomy: String(autonomyMode || 'ask'),
        maxSpendInr: Number(body.maxSpendInr || 0)
      });
      return json({ ok: true, rule: saved });
    }
    const existing = await getContactAutonomyRule(userId, contact);
    return json({ ok: true, rule: existing });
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
