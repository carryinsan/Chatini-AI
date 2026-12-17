/**
 * Arix JARVIS V45.9 — Pillar 5: 4-Layer Memory, Provenance, Visual Recall, Multi-Account Idempotent Sleep Consolidation & Forget API
 * Route: /api/jarvis-memory
 */
import {
  loadUserMemory,
  listActiveMemoryUsers,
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
import { kvGetJson, kvSetJson, kvSetIfNotExists, getPersistenceMode } from '../../lib/jarvis/state-store.js';
import { resolveAuthenticatedUserId, sanitizeUserId, verifyAuthNotRevoked } from '../../lib/jarvis/auth-guard.js';
import { authenticateArixSession } from './otp.js';
import { verifyAndConsumeConfirmationToken, issueConfirmationToken } from '../../lib/jarvis/security-guardrails.js';

const CONSOLIDATION_LEASE_TTL_SECONDS = 72000; // 20 hours

function getUtcDateKey() {
  return new Date().toISOString().slice(0, 10);
}

function verifyCronBearer(request) {
  const cronSecret = String(process.env.CRON_SECRET || '').trim();
  if (!cronSecret) return { ok: false, status: 503, error: 'CRON_SECRET not configured.' };
  const authHdr = String(request?.headers?.get?.('authorization') || '');
  const token = authHdr.startsWith('Bearer ') ? authHdr.slice(7).trim() : '';
  if (!token || token.length !== cronSecret.length) {
    return { ok: false, status: 401, error: 'Unauthorized sleep_consolidation request.' };
  }
  let diff = 0;
  for (let i = 0; i < cronSecret.length; i++) diff |= token.charCodeAt(i) ^ cronSecret.charCodeAt(i);
  return diff === 0 ? { ok: true } : { ok: false, status: 401, error: 'Unauthorized sleep_consolidation request.' };
}

async function runIdempotentConsolidationForUser(
  userId,
  { force = false, leasePreAcquired = false, authSource = '' } = {}
) {
  const uid = sanitizeUserId(userId, 'owner');
  const dateKey = getUtcDateKey();
  const leaseKey = `consolidation_lease:${uid}:${dateKey}`;
  const trustedPreAcquired = Boolean(leasePreAcquired) && (authSource === 'internal_worker' || authSource === 'cron');
  const skipLease = Boolean(force) || trustedPreAcquired;

  if (!skipLease) {
    const acquired = await kvSetIfNotExists(leaseKey, `${dateKey}:${Date.now()}`, CONSOLIDATION_LEASE_TTL_SECONDS);
    if (!acquired) {
      return {
        ok: true,
        skipped: true,
        reason: 'already_consolidated_today',
        userId: uid,
        date: dateKey,
        leaseKey,
        morningBrief: null,
        consolidationReport: null
      };
    }
  }

  const morningBrief = await runSleepConsolidation(uid);
  return {
    ok: true,
    skipped: false,
    userId: uid,
    date: dateKey,
    leaseKey,
    morningBrief,
    consolidationReport: morningBrief?.consolidationReport || null
  };
}

async function runSleepConsolidationAll({ force = false } = {}) {
  const activeUsers = await listActiveMemoryUsers();
  const users = activeUsers.length ? activeUsers : ['owner'];
  const dateKey = getUtcDateKey();
  const results = [];
  let consolidatedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (const uid of users) {
    try {
      const res = await runIdempotentConsolidationForUser(uid, { force, authSource: 'cron' });
      if (res.skipped) skippedCount++;
      else consolidatedCount++;
      results.push({
        userId: res.userId,
        ok: true,
        skipped: res.skipped,
        reason: res.reason || null,
        leaseKey: res.leaseKey,
        counts: res.consolidationReport?.counts || null
      });
    } catch (err) {
      failedCount++;
      results.push({
        userId: uid,
        ok: false,
        skipped: false,
        error: err?.message || 'Consolidation failed.'
      });
    }
  }

  return {
    ok: failedCount === 0,
    date: dateKey,
    totalUsers: users.length,
    consolidatedCount,
    skippedCount,
    failedCount,
    results,
    persistence: getPersistenceMode()
  };
}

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

  if (request.method === 'GET') {
    if (qAction === 'sleep_consolidation_all') {
      const cronCheck = verifyCronBearer(request);
      if (!cronCheck.ok) return json({ ok: false, error: cronCheck.error }, cronCheck.status);
      const force = url.searchParams.get('force') === 'true';
      return json(await runSleepConsolidationAll({ force }));
    }
    if (qAction === 'sleep_consolidation' || qAction === 'consolidate') {
      const cronCheck = verifyCronBearer(request);
      if (!cronCheck.ok) return json({ ok: false, error: cronCheck.error }, cronCheck.status);
      const uid = sanitizeUserId(qUser, 'owner');
      const res = await runIdempotentConsolidationForUser(uid, {
        force: url.searchParams.get('force') === 'true',
        leasePreAcquired: url.searchParams.get('leasePreAcquired') === 'true',
        authSource: 'cron'
      });
      return json({ ...res, persistence: getPersistenceMode() });
    }
    const auth = await resolveMemoryAuth(request, qUser);
    if (!auth.ok) return json({ ok: false, error: auth.error }, 401);
    const revCheck = await verifyAuthNotRevoked(auth);
    if (!revCheck.ok) {
      return json(
        {
          ok: false,
          error: revCheck.error,
          revoked: Boolean(revCheck.revoked),
          ...(revCheck.storeUnavailable ? { storeUnavailable: true } : {})
        },
        revCheck.status || 401
      );
    }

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
      eventSeq: Number(brain.eventSeq || 0),
      persistence: getPersistenceMode(),
      updatedAt: brain.updatedAt,
      working: brain.working,
      episodicCount: brain.episodic?.length || 0,
      entitiesCount: Object.keys(brain.graph?.entities || {}).length,
      relationsCount: brain.graph?.relations?.length || 0,
      proceduralSkills: brain.procedural || [],
      morningBrief: brain.morningBrief || null,
      lastConsolidationReport: brain.lastConsolidationReport || null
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

  // Multi-account nightly sleep consolidation (protected by CRON_SECRET bearer)
  if (action === 'sleep_consolidation_all') {
    const cronCheck = verifyCronBearer(request);
    if (!cronCheck.ok) return json({ ok: false, error: cronCheck.error }, cronCheck.status);
    return json(await runSleepConsolidationAll({ force: body.force === true }));
  }

  // Check CRON_SECRET bearer BEFORE resolveAuthenticatedUserId so valid cron jobs are not rejected as invalid arix1 tokens
  if (action === 'consolidate' || action === 'sleep_consolidation') {
    const cronCheck = verifyCronBearer(request);
    if (cronCheck.ok) {
      const uid = sanitizeUserId(body.userId || qUser, 'owner');
      const res = await runIdempotentConsolidationForUser(uid, {
        force: body.force === true,
        leasePreAcquired: body.leasePreAcquired === true,
        authSource: 'cron'
      });
      return json({ ...res, persistence: getPersistenceMode() });
    }
    const auth = await resolveMemoryAuth(request, body.userId || qUser);
    if (!auth.ok || !auth.authenticated) {
      return json({ ok: false, error: cronCheck.error || auth.error }, cronCheck.status || 401);
    }
    const revCheck = await verifyAuthNotRevoked(auth);
    if (!revCheck.ok) {
      return json(
        {
          ok: false,
          error: revCheck.error,
          revoked: Boolean(revCheck.revoked),
          ...(revCheck.storeUnavailable ? { storeUnavailable: true } : {})
        },
        revCheck.status || 401
      );
    }
    const res = await runIdempotentConsolidationForUser(auth.userId, {
      force: body.force === true,
      leasePreAcquired: body.leasePreAcquired === true,
      authSource: auth.source || ''
    });
    return json({ ...res, persistence: getPersistenceMode() });
  }

  const auth = await resolveMemoryAuth(request, body.userId || qUser);
  if (!auth.ok) return json({ ok: false, error: auth.error }, 401);
  const revCheck = await verifyAuthNotRevoked(auth);
  if (!revCheck.ok) {
    return json(
      {
        ok: false,
        error: revCheck.error,
        revoked: Boolean(revCheck.revoked),
        ...(revCheck.storeUnavailable ? { storeUnavailable: true } : {})
      },
      revCheck.status || 401
    );
  }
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
    default:
      return json({ ok: false, error: `Unknown jarvis-memory action: ${action}` }, 400);
  }
}
