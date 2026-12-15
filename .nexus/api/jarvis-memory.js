/**
 * Arix JARVIS V45 — Pillar 5: 4-Layer Memory, Visual Recall, Reminders & Forget API
 * Route: /api/jarvis-memory
 */
import {
  loadUserMemory,
  updateWorkingMemory,
  addEpisodicEvent,
  searchEpisodicMemory,
  searchVisualMemory,
  indexVisualMemory,
  deleteMemoryItem,
  upsertGraphEntity,
  queryKnowledgeGraph,
  saveProceduralSkill,
  matchProceduralSkill,
  runSleepConsolidation
} from '../../lib/jarvis/memory-graph.js';
import { kvGetJson, kvSetJson, getPersistenceMode } from '../../lib/jarvis/state-store.js';
import { resolveAuthenticatedUserId, sanitizeUserId } from '../../lib/jarvis/auth-guard.js';
import { authenticateArixSession } from './otp.js';

async function resolveMemoryAuth(request, requestedUserId) {
  let auth = resolveAuthenticatedUserId(request, requestedUserId, 'owner');
  if (auth.ok && auth.authenticated) return auth;
  if (auth.source === 'invalid_bearer' || auth.source === 'invalid_admin') return auth;
  try {
    const sess = await authenticateArixSession(request);
    if (sess?.authenticated && (sess.user?.id || sess.user?.uid)) {
      return {
        ok: true,
        authenticated: true,
        source: 'arix_session',
        deviceId: auth.deviceId || '',
        userId: sanitizeUserId(sess.user.id || sess.user.uid, 'owner')
      };
    }
  } catch { /* ignore */ }
  return auth;
}
import { verifyAndConsumeConfirmationToken, issueConfirmationToken } from '../../lib/jarvis/security-guardrails.js';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

export default async function handler(request) {
  const url = new URL(request.url);
  const qAction = (url.searchParams.get('action') || '').toLowerCase();
  const qUser = url.searchParams.get('userId') || 'owner';

  const verifyCronBearer = () => {
    const cronSecret = String(process.env.CRON_SECRET || '').trim();
    if (!cronSecret) return { ok: false, status: 503, error: 'CRON_SECRET not configured.' };
    const authHdr = String(request.headers.get('authorization') || '');
    const token = authHdr.startsWith('Bearer ') ? authHdr.slice(7).trim() : '';
    if (!token || token.length !== cronSecret.length) return { ok: false, status: 401, error: 'Unauthorized sleep_consolidation request.' };
    let diff = 0;
    for (let i = 0; i < cronSecret.length; i++) diff |= token.charCodeAt(i) ^ cronSecret.charCodeAt(i);
    return diff === 0 ? { ok: true } : { ok: false, status: 401, error: 'Unauthorized sleep_consolidation request.' };
  };

  if (request.method === 'GET') {
    if (qAction === 'sleep_consolidation' || qAction === 'consolidate') {
      const cronCheck = verifyCronBearer();
      if (!cronCheck.ok) return json({ ok: false, error: cronCheck.error }, cronCheck.status);
      const uid = String(qUser || 'owner').replace(/[^a-zA-Z0-9._:@-]/g, '_').slice(0, 64) || 'owner';
      return json({ ok: true, morningBrief: await runSleepConsolidation(uid), persistence: getPersistenceMode() });
    }
    const auth = await resolveMemoryAuth(request, qUser);
    if (!auth.ok) return json({ ok: false, error: auth.error }, 401);
    const uid = auth.userId;
    if (qAction === 'search') {
      const q = url.searchParams.get('q') || '';
      const episodic = await searchEpisodicMemory(uid, q, 8);
      const graph = await queryKnowledgeGraph(uid, q);
      return json({ ok: true, episodic, graph, persistence: getPersistenceMode() });
    }
    if (qAction === 'visual_search') {
      const q = url.searchParams.get('q') || '';
      const visualHits = await searchVisualMemory(uid, q, 8);
      return json({ ok: true, visualHits, persistence: getPersistenceMode() });
    }
    if (qAction === 'reminders') {
      const reminders = (await kvGetJson(`reminders:${uid}`, [])) || [];
      return json({ ok: true, reminders, persistence: getPersistenceMode() });
    }
    if (qAction === 'export') {
      const brain = await loadUserMemory(uid);
      const reminders = (await kvGetJson(`reminders:${uid}`, [])) || [];
      return json({ ok: true, exportedAt: new Date().toISOString(), persistence: getPersistenceMode(), memory: brain, reminders });
    }

    const brain = await loadUserMemory(uid);
    return json({
      ok: true,
      userId: brain.userId,
      persistence: getPersistenceMode(),
      updatedAt: brain.updatedAt,
      working: brain.working,
      episodicCount: brain.episodic?.length || 0,
      entitiesCount: Object.keys(brain.graph?.entities || {}).length,
      relationsCount: brain.graph?.relations?.length || 0,
      proceduralSkills: brain.procedural || [],
      morningBrief: brain.morningBrief || null
    });
  }

  if (request.method !== 'POST') return json({ ok: false, error: 'Method not allowed.' }, 405);

  let body = {};
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'Invalid JSON body.' }, 400);
  }

  const action = String(body.action || qAction || '').toLowerCase();

  // Check CRON_SECRET bearer BEFORE resolveAuthenticatedUserId so valid cron jobs are not rejected as invalid arix1 tokens
  if (action === 'consolidate' || action === 'sleep_consolidation') {
    const cronCheck = verifyCronBearer();
    if (cronCheck.ok) {
      const uid = sanitizeUserId(body.userId || qUser, 'owner');
      return json({ ok: true, morningBrief: await runSleepConsolidation(uid), persistence: getPersistenceMode() });
    }
    const auth = await resolveMemoryAuth(request, body.userId || qUser);
    if (!auth.ok || !auth.authenticated) {
      return json({ ok: false, error: cronCheck.error || auth.error }, cronCheck.status || 401);
    }
    return json({ ok: true, morningBrief: await runSleepConsolidation(auth.userId), persistence: getPersistenceMode() });
  }

  const auth = await resolveMemoryAuth(request, body.userId || qUser);
  if (!auth.ok) return json({ ok: false, error: auth.error }, 401);
  const userId = auth.userId;

  switch (action) {
    case 'working':
      return json({ ok: true, working: await updateWorkingMemory(userId, body.patch || body), persistence: getPersistenceMode() });
    case 'episodic':
      return json({ ok: true, event: await addEpisodicEvent(userId, body), persistence: getPersistenceMode() });
    case 'search':
      return json({
        ok: true,
        episodic: await searchEpisodicMemory(userId, body.query || '', Number(body.limit || 6)),
        graph: await queryKnowledgeGraph(userId, body.query || ''),
        persistence: getPersistenceMode()
      });
    case 'visual_search':
      return json({
        ok: true,
        visualHits: await searchVisualMemory(userId, body.query || '', Number(body.limit || 6)),
        persistence: getPersistenceMode()
      });
    case 'visual_save':
      return json({
        ok: true,
        event: await indexVisualMemory(userId, body),
        persistence: getPersistenceMode()
      });
    case 'export': {
      const brain = await loadUserMemory(userId);
      const reminders = (await kvGetJson(`reminders:${userId}`, [])) || [];
      return json({ ok: true, exportedAt: new Date().toISOString(), persistence: getPersistenceMode(), memory: brain, reminders });
    }
    case 'forget':
    case 'delete_memory': {
      const delPayload = { id: body.id || '', query: body.query || '', entityKey: body.entityKey || '' };
      const check = await verifyAndConsumeConfirmationToken(body.confirmationToken, 'delete_memory', delPayload, { userId });
      if (!check.valid) {
        return json({
          ok: false,
          requiresConfirmation: true,
          confirmationToken: issueConfirmationToken('delete_memory', delPayload, 180, { userId }),
          error: 'Tier 2 confirmation required before deleting memory items.'
        }, 403);
      }
      return json(await deleteMemoryItem(userId, delPayload));
    }
    case 'upsert_entity':
      return json({ ok: true, entity: await upsertGraphEntity(userId, body), persistence: getPersistenceMode() });
    case 'query_graph':
      return json({ ok: true, ...(await queryKnowledgeGraph(userId, body.query || '')), persistence: getPersistenceMode() });
    case 'save_skill':
      return json({ ok: true, skill: await saveProceduralSkill(userId, body), persistence: getPersistenceMode() });
    case 'match_skill':
      return json({ ok: true, skill: await matchProceduralSkill(userId, body.utterance || ''), persistence: getPersistenceMode() });
    case 'reminders': {
      const reminders = (await kvGetJson(`reminders:${userId}`, [])) || [];
      if (body.markFiredId) {
        const updated = reminders.map((r) => (r.id === body.markFiredId ? { ...r, fired: true } : r));
        await kvSetJson(`reminders:${userId}`, updated, 86400 * 30);
        return json({ ok: true, reminders: updated });
      }
      return json({ ok: true, reminders });
    }
    case 'consolidate':
    case 'sleep_consolidation': {
      if (!auth.authenticated) {
        const cronCheck = verifyCronBearer();
        if (!cronCheck.ok) return json({ ok: false, error: cronCheck.error }, cronCheck.status);
      }
      return json({ ok: true, morningBrief: await runSleepConsolidation(userId), persistence: getPersistenceMode() });
    }
    default:
      return json({ ok: false, error: `Unknown jarvis-memory action: ${action}` }, 400);
  }
}
