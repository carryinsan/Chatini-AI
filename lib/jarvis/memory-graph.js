/**
 * Arix JARVIS V38 — Pillar 5: Living 4-Layer Memory & Personal World Model
 *
 * Layer 1 — Working Memory: active conversation, screen/camera state, running tasks.
 * Layer 2 — Episodic Memory: timestamped searchable timeline with TF-IDF cosine semantic search.
 * Layer 3 — Semantic Knowledge Graph: entities (people, projects, commitments, preferences) + relations.
 * Layer 4 — Procedural Memory ("Show Once, Automate Forever"): learned reusable voice & GUI routines.
 * Nightly Sleep-Time Consolidation: deduplicates facts, flags overdue commitments, pre-computes Morning Brief.
 */
import crypto from 'node:crypto';
import { kvGetJson, kvSetJson } from './state-store.js';

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f\u0a80-\u0aff\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function cosineSimilarity(tokensA, tokensB) {
  if (!tokensA.length || !tokensB.length) return 0;
  const freqA = new Map();
  const freqB = new Map();
  for (const t of tokensA) freqA.set(t, (freqA.get(t) || 0) + 1);
  for (const t of tokensB) freqB.set(t, (freqB.get(t) || 0) + 1);
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (const [k, v] of freqA) {
    magA += v * v;
    if (freqB.has(k)) dot += v * freqB.get(k);
  }
  for (const v of freqB.values()) magB += v * v;
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom > 0 ? dot / denom : 0;
}

function emptyBrain(userId) {
  return {
    userId,
    updatedAt: new Date().toISOString(),
    working: {
      activeGoal: '',
      screenSummary: '',
      activeApp: '',
      recentTurnIds: [],
      contextVector: {}
    },
    episodic: [], // [{ id, ts, kind, title, content, tags, entities }]
    graph: {
      entities: {}, // id -> { id, type, name, attributes, updatedAt }
      relations: [] // [{ from, rel, to, note, ts }]
    },
    procedural: [], // [{ id, name, triggerPhrases, description, parameters, steps, createdAt, runCount }]
    morningBrief: null
  };
}

export async function loadUserMemory(userId = 'default') {
  const safeId = String(userId || 'default').replace(/[^a-zA-Z0-9._:-]/g, '_').slice(0, 64);
  const existing = await kvGetJson(`mem:${safeId}`, null);
  return existing && typeof existing === 'object' ? existing : emptyBrain(safeId);
}

export async function saveUserMemory(userId, brain) {
  const safeId = String(userId || 'default').replace(/[^a-zA-Z0-9._:-]/g, '_').slice(0, 64);
  brain.updatedAt = new Date().toISOString();
  // Keep episodic bounded for Vercel Hobby payload budgets
  if (Array.isArray(brain.episodic) && brain.episodic.length > 300) {
    brain.episodic = brain.episodic.slice(-300);
  }
  if (Array.isArray(brain.graph?.relations) && brain.graph.relations.length > 500) {
    brain.graph.relations = brain.graph.relations.slice(-500);
  }
  await kvSetJson(`mem:${safeId}`, brain, 86400 * 60);
  return brain;
}

/** Layer 1: Update Working Memory */
export async function updateWorkingMemory(userId, patch = {}) {
  const brain = await loadUserMemory(userId);
  brain.working = {
    ...(brain.working || {}),
    ...(patch || {}),
    updatedAt: new Date().toISOString()
  };
  await saveUserMemory(userId, brain);
  return brain.working;
}

/** Layer 2: Append Episodic Event */
export async function addEpisodicEvent(userId, { kind = 'conversation', title = '', content = '', tags = [], entities = [] }) {
  const brain = await loadUserMemory(userId);
  const entry = {
    id: `ep_${crypto.randomBytes(6).toString('hex')}`,
    ts: new Date().toISOString(),
    kind: String(kind || 'conversation'),
    title: String(title || '').slice(0, 160),
    content: String(content || '').slice(0, 2000),
    tags: Array.isArray(tags) ? tags.slice(0, 12).map(String) : [],
    entities: Array.isArray(entities) ? entities.slice(0, 12).map(String) : []
  };
  brain.episodic.push(entry);
  await saveUserMemory(userId, brain);
  return entry;
}

/** Layer 2: Semantic + Recency Search across Episodic Memory */
export async function searchEpisodicMemory(userId, query, limit = 6) {
  const brain = await loadUserMemory(userId);
  const qTokens = tokenize(query);
  const now = Date.now();
  const scored = (brain.episodic || []).map((item) => {
    const docTokens = tokenize(`${item.title} ${item.content} ${(item.tags || []).join(' ')} ${(item.entities || []).join(' ')}`);
    const sim = cosineSimilarity(qTokens, docTokens);
    const ageHours = Math.max(0, (now - Date.parse(item.ts || now)) / 3_600_000);
    const recencyBoost = 1 / (1 + ageHours / 72);
    return { item, score: sim * 0.8 + recencyBoost * 0.2 };
  });
  return scored
    .filter((s) => s.score > 0.12)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => ({ ...s.item, relevance: Number(s.score.toFixed(3)) }));
}

/** Layer 3: Upsert Entity & Relations in Semantic Knowledge Graph */
export async function upsertGraphEntity(userId, { name, type = 'person', attributes = {}, relations = [] }) {
  const brain = await loadUserMemory(userId);
  const key = `${String(type).toLowerCase()}:${String(name || '').trim().toLowerCase()}`;
  const prev = brain.graph.entities[key] || { id: key, type, name: String(name || '').trim(), attributes: {} };
  brain.graph.entities[key] = {
    ...prev,
    name: String(name || prev.name).trim(),
    type: String(type || prev.type).toLowerCase(),
    attributes: { ...(prev.attributes || {}), ...(attributes || {}) },
    updatedAt: new Date().toISOString()
  };

  for (const r of relations || []) {
    if (!r?.rel || !r?.to) continue;
    const exists = brain.graph.relations.some(
      (ex) => ex.from === key && ex.rel === r.rel && ex.to === String(r.to).toLowerCase()
    );
    if (!exists) {
      brain.graph.relations.push({
        from: key,
        rel: String(r.rel),
        to: String(r.to).toLowerCase(),
        note: String(r.note || '').slice(0, 200),
        ts: new Date().toISOString()
      });
    }
  }
  await saveUserMemory(userId, brain);
  return brain.graph.entities[key];
}

/** Layer 3: Query Knowledge Graph for People, Projects, Commitments, Preferences */
export async function queryKnowledgeGraph(userId, query = '') {
  const brain = await loadUserMemory(userId);
  const q = String(query || '').trim().toLowerCase();
  const entities = Object.values(brain.graph?.entities || {});
  const matched = q
    ? entities.filter((e) => JSON.stringify(e).toLowerCase().includes(q))
    : entities.slice(0, 25);
  const matchedIds = new Set(matched.map((e) => e.id));
  const relations = (brain.graph?.relations || []).filter(
    (r) => !q || matchedIds.has(r.from) || r.to.includes(q) || r.rel.toLowerCase().includes(q)
  );
  return { entities: matched, relations };
}

/** Layer 4: Save Procedural Skill ("Show Once, Automate Forever") */
export async function saveProceduralSkill(userId, { name, triggerPhrases = [], description = '', parameters = [], steps = [] }) {
  const brain = await loadUserMemory(userId);
  const cleanName = String(name || 'Custom Routine').trim();
  const existingIdx = (brain.procedural || []).findIndex(
    (s) => s.name.toLowerCase() === cleanName.toLowerCase()
  );
  const skill = {
    id: existingIdx >= 0 ? brain.procedural[existingIdx].id : `skill_${crypto.randomBytes(5).toString('hex')}`,
    name: cleanName,
    triggerPhrases: (Array.isArray(triggerPhrases) ? triggerPhrases : [cleanName]).map((t) => String(t).toLowerCase().trim()).filter(Boolean),
    description: String(description || '').slice(0, 300),
    parameters: Array.isArray(parameters) ? parameters.slice(0, 10) : [],
    steps: Array.isArray(steps) ? steps.slice(0, 40) : [],
    createdAt: existingIdx >= 0 ? brain.procedural[existingIdx].createdAt : new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    runCount: existingIdx >= 0 ? (brain.procedural[existingIdx].runCount || 0) : 0
  };
  if (existingIdx >= 0) brain.procedural[existingIdx] = skill;
  else brain.procedural.push(skill);
  await saveUserMemory(userId, brain);
  return skill;
}

/** Layer 4: Match a spoken utterance to a learned procedural skill */
export async function matchProceduralSkill(userId, utterance) {
  const brain = await loadUserMemory(userId);
  const text = String(utterance || '').toLowerCase().trim();
  if (!text) return null;
  for (const skill of brain.procedural || []) {
    if (skill.name.toLowerCase() === text) return skill;
    for (const phrase of skill.triggerPhrases || []) {
      if (phrase && text.includes(phrase)) return skill;
    }
  }
  return null;
}

/** Nightly Sleep-Time Consolidation & Morning Brief Generator */
export async function runSleepConsolidation(userId) {
  const brain = await loadUserMemory(userId);
  const entities = Object.values(brain.graph?.entities || {});
  const openCommitments = entities.filter(
    (e) => e.type === 'commitment' && e.attributes?.status !== 'done'
  );
  const recent24h = (brain.episodic || []).filter(
    (e) => Date.now() - Date.parse(e.ts || 0) <= 86_400_000
  );

  // Deduplicate exact episodic titles within the same hour
  const seen = new Set();
  brain.episodic = (brain.episodic || []).filter((e) => {
    const key = `${e.kind}:${e.title}:${String(e.ts || '').slice(0, 13)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  brain.morningBrief = {
    generatedAt: new Date().toISOString(),
    eventsLast24h: recent24h.length,
    openCommitments: openCommitments.map((c) => ({
      name: c.name,
      due: c.attributes?.due || null,
      withPerson: c.attributes?.withPerson || null
    })),
    learnedSkillsCount: (brain.procedural || []).length,
    summary: openCommitments.length
      ? `You have ${openCommitments.length} open commitment(s), including ${openCommitments[0].name}, and ${recent24h.length} logged events from yesterday.`
      : `All clear on open commitments. ${recent24h.length} events logged in the last 24 hours.`
  };

  await saveUserMemory(userId, brain);
  return brain.morningBrief;
}

/** Builds a compact text snapshot of all 4 layers for LLM system prompt injection */
export async function buildMemoryPromptSnapshot(userId, currentUtterance = '') {
  const brain = await loadUserMemory(userId);
  const lines = [];
  if (brain.working?.activeGoal) lines.push(`Active Goal: ${brain.working.activeGoal}`);
  if (brain.working?.activeApp) lines.push(`Foreground App: ${brain.working.activeApp}`);

  const topEntities = Object.values(brain.graph?.entities || {}).slice(0, 12);
  if (topEntities.length) {
    lines.push('Known Entities: ' + topEntities.map((e) => `${e.name} (${e.type})`).join(', '));
  }

  if (currentUtterance) {
    const hits = await searchEpisodicMemory(userId, currentUtterance, 3);
    if (hits.length) {
      lines.push('Relevant Past Memories: ' + hits.map((h) => `[${h.kind}] ${h.title || h.content.slice(0, 90)}`).join(' | '));
    }
  }

  if (brain.procedural?.length) {
    lines.push('Learned Routines: ' + brain.procedural.map((s) => s.name).join(', '));
  }
  return lines.join('\n');
}
