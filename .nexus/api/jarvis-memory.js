/**
 * Arix JARVIS V38 — Pillar 5: 4-Layer Memory & Procedural Skills API
 * Route: /api/jarvis-memory
 */
import {
  loadUserMemory,
  updateWorkingMemory,
  addEpisodicEvent,
  searchEpisodicMemory,
  upsertGraphEntity,
  queryKnowledgeGraph,
  saveProceduralSkill,
  matchProceduralSkill,
  runSleepConsolidation
} from '../../lib/jarvis/memory-graph.js';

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
    if (qAction === 'sleep_consolidation' || qAction === 'consolidate') {
      return json({ ok: true, morningBrief: await runSleepConsolidation(qUser) });
    }
    if (qAction === 'search') {
      const q = url.searchParams.get('q') || '';
      const episodic = await searchEpisodicMemory(qUser, q, 8);
      const graph = await queryKnowledgeGraph(qUser, q);
      return json({ ok: true, episodic, graph });
    }
    const brain = await loadUserMemory(qUser);
    return json({
      ok: true,
      userId: brain.userId,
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
  const userId = String(body.userId || qUser || 'default');

  switch (action) {
    case 'working':
      return json({ ok: true, working: await updateWorkingMemory(userId, body.patch || body) });
    case 'episodic':
      return json({ ok: true, event: await addEpisodicEvent(userId, body) });
    case 'search':
      return json({
        ok: true,
        episodic: await searchEpisodicMemory(userId, body.query || '', Number(body.limit || 6)),
        graph: await queryKnowledgeGraph(userId, body.query || '')
      });
    case 'upsert_entity':
      return json({ ok: true, entity: await upsertGraphEntity(userId, body) });
    case 'query_graph':
      return json({ ok: true, ...(await queryKnowledgeGraph(userId, body.query || '')) });
    case 'save_skill':
      return json({ ok: true, skill: await saveProceduralSkill(userId, body) });
    case 'match_skill':
      return json({ ok: true, skill: await matchProceduralSkill(userId, body.utterance || '') });
    case 'consolidate':
    case 'sleep_consolidation':
      return json({ ok: true, morningBrief: await runSleepConsolidation(userId) });
    default:
      return json({ ok: false, error: `Unknown jarvis-memory action: ${action}` }, 400);
  }
}
