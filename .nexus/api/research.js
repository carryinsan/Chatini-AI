// ============================================================================
// ARIXAI ORACLE 11.0 — ADVANCED AUTONOMOUS RESEARCH ORCHESTRATOR & DURABLE API
// STRICT SEARCH POLICY: Arix Search ONLY (web-crawler-pink.vercel.app/api/crawler)
// & Arix Rust Crawler ONLY (arix-web-crawler-chi.vercel.app/api/crawler).
// ZERO third-party search providers (no Tavily, Brave, Google, Bing, OpenAlex,
// or Semantic Scholar). ZERO new external search API keys required.
//
// 10-Stage Durable Checkpointed Pipeline & Routes (via api/[...path].js):
//   POST /api/research               — Live SSE research execution (Oracle 11.0)
//   POST /api/research/start         — Start a tracked Oracle 11.0 research job
//   POST /api/research/:jobId/step   — Advance a checkpointed job from its exact cursor
//   GET  /api/research/:jobId        — Inspect full job state, sources, claims, report & 3 audits
//   GET  /api/research/:jobId/events — Inspect job execution event timeline
//   POST /api/research/:jobId/cancel — Trigger coordinated cancellation
//   POST /api/research/:jobId/resume — Continue from saved checkpoint / dossier (stable source IDs)
// ============================================================================

export const config = { runtime: 'edge' };
export const maxDuration = 60;

import { enforceAiEndpointAccess, getTrustedClientIp } from './auth.js';

import {
  ORACLE_VERSION,
  PIPELINE_STAGES_10,
  PASSAGE_MATCH_TYPES,
  getResearchBudget,
  extractCoreSearchTopic,
  classifyResearchTopic,
  analyzeQueryIntentProfile,
  buildLiveQueryPresets,
  preserveQuerySyntax,
  buildAdaptiveSubquestions,
  buildDeterministicQueryBank,
  validateAndCriticQueryBank,
  scoreQueryPriority,
  computeQueryYield,
  isSafeExternalUrl,
  isRelevantCleanResult,
  classifyDocumentEvidenceType,
  SourceRegistry,
  sha256HexSync,
  chunkDocumentContent,
  retrieveChunksPerSubquestion,
  extractDocumentReferences,
  verifyPassageAgainstSource,
  evaluateClaimStatus,
  mergeStructuredClaims,
  remapClaimSourceIds,
  buildEvidenceGraph,
  buildEvidenceCoverageMatrix,
  detectResearchGaps,
  shouldStopResearch,
  runDeterministicAudit,
  buildSemanticAuditPayload,
  runCompletenessAudit
} from '../../lib/oracle-engine.js';

const ARIX_DISCOVERY_ENDPOINT = 'https://web-crawler-pink.vercel.app/api/crawler';
const ARIX_CRAWLER_HOST = (process.env.ARIX_CRAWLER_URL || 'https://arix-web-crawler-chi.vercel.app').replace(/\/+$/, '');
const ARIX_CRAWLER_ENDPOINT = `${ARIX_CRAWLER_HOST}/api/crawler`;

const GEMINI_RESEARCH_MODEL = process.env.GEMINI_RESEARCH_MODEL || 'gemini-2.5-flash';
const GEMINI_FALLBACK_MODEL = 'gemini-2.0-flash';
const GEMINI_LITE_MODEL = 'gemini-2.5-flash-lite';
const GROQ_RESEARCH_MODEL = process.env.GROQ_RESEARCH_MODEL || 'llama-3.3-70b-versatile';
const GROQ_FAST_MODEL = 'llama-3.1-8b-instant';

// In-memory job registry, independent DocumentStore (250k chars / 200 chunks),
// active AbortControllers, and identical-query response cache
const RESEARCH_JOBS = new Map();
const DOCUMENT_STORE = new Map(); // docKey (contentHash or source_id) -> { fullText, chunks, updatedAt }
const ACTIVE_CONTROLLERS = new Map();
const SEARCH_QUERY_CACHE = new Map(); // cacheKey -> { ts, payload }
const SEARCH_CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_DOC_STORE_CHARS = 250000;
const MAX_DOC_STORE_CHUNKS = 200;

function hasUpstashRedis() {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

function getGeminiKeys() {
  return Array.from(new Set([
    process.env.GEMINI_API_KEY_1,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3,
    process.env.GEMINI_API_KEY_4,
    process.env.GEMINI_API_KEY_5,
    process.env.GEMINI_API_KEY_6,
    process.env.GEMINI_API_KEY_7,
    process.env.GEMINI_API_KEY_8,
    process.env.GEMINI_API_KEY_9,
    process.env.GEMINI_API_KEY
  ].filter(Boolean)));
}

function getGroqKeys() {
  return Array.from(new Set([
    process.env.GROQ_API_KEY,
    process.env.GROQ_API_KEY_1,
    process.env.GROQ_API_KEY_2,
    process.env.GROQ_API_KEY_3,
    process.env.GROQ_API_KEY_4,
    process.env.GROQ_KEY,
    process.env.GROQ_KEY_1,
    process.env.GROQ_KEY_2,
    process.env.GROQ_KEY_3
  ].filter(Boolean)));
}

// ============================================================================
// INDEPENDENT DOCUMENT STORE (DECOUPLED FROM DOSSIER CHECKPOINT — NO 12K CAP)
// ============================================================================
async function saveDocumentToStore(docKey, fullText, chunks) {
  if (!docKey || !fullText) return;
  const boundedText = String(fullText).slice(0, MAX_DOC_STORE_CHARS);
  const boundedChunks = Array.isArray(chunks) ? chunks.slice(0, MAX_DOC_STORE_CHUNKS) : [];
  const entry = { fullText: boundedText, chunks: boundedChunks, charLength: boundedText.length, updatedAt: Date.now() };
  DOCUMENT_STORE.set(docKey, entry);

  // Evict oldest in-memory entries if store grows beyond 350 docs
  if (DOCUMENT_STORE.size > 350) {
    const oldestKey = DOCUMENT_STORE.keys().next().value;
    if (oldestKey) DOCUMENT_STORE.delete(oldestKey);
  }

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return;
  try {
    await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['SET', `arix:oracle11:doc:${docKey}`, JSON.stringify(entry), 'EX', String(86400 * 2)])
    }).catch(() => {});
  } catch {}
}

async function loadDocumentFromStore(docKey) {
  if (!docKey) return null;
  if (DOCUMENT_STORE.has(docKey)) return DOCUMENT_STORE.get(docKey);
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  try {
    const res = await fetch(`${url}/get/arix:oracle11:doc:${encodeURIComponent(docKey)}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.result) return null;
    const parsed = JSON.parse(data.result);
    DOCUMENT_STORE.set(docKey, parsed);
    return parsed;
  } catch {
    return null;
  }
}

// ============================================================================
// DURABLE JOB CHECKPOINT PERSISTENCE (10-STAGE CURSOR + DOSSIER)
// ============================================================================
async function saveJobCheckpoint(job) {
  job.updatedAt = new Date().toISOString();
  job.persistenceMode = hasUpstashRedis() ? 'upstash_redis' : 'session_memory_only';
  RESEARCH_JOBS.set(job.jobId, job);

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return;
  try {
    const serialized = JSON.stringify({
      jobId: job.jobId,
      version: ORACLE_VERSION,
      originalQuery: job.originalQuery,
      coreSearchTopic: job.coreSearchTopic || '',
      query: job.originalQuery,
      continuationInstruction: job.continuationInstruction || '',
      mode: job.mode,
      status: job.status,
      stage: job.stage || 'init',
      checkpoint: job.checkpoint || null,
      persistenceMode: 'upstash_redis',
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
      metrics: job.metrics,
      events: (job.events || []).slice(-140),
      dossier: job.dossier || null,
      report: job.report || '',
      audit: job.audit || null
    });
    await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['SET', `arix:oracle11:job:${job.jobId}`, serialized, 'EX', String(86400 * 3)])
    }).catch(() => {});
  } catch {}
}

async function loadJobCheckpoint(jobId) {
  if (RESEARCH_JOBS.has(jobId)) return RESEARCH_JOBS.get(jobId);
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  try {
    const res = await fetch(`${url}/get/arix:oracle11:job:${encodeURIComponent(jobId)}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.result) return null;
    const parsed = JSON.parse(data.result);
    RESEARCH_JOBS.set(jobId, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function remainingMs(deadline) {
  return Math.max(0, deadline - Date.now());
}

function safeJsonParse(raw, fallback = null) {
  if (raw && typeof raw === 'object') return raw;
  const text = String(raw || '').trim();
  if (!text) return fallback;
  try { return JSON.parse(text); } catch {}
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    try { return JSON.parse(fenced[1].trim()); } catch {}
  }
  const firstObj = text.indexOf('{');
  const firstArr = text.indexOf('[');
  const start = firstObj === -1 ? firstArr : (firstArr === -1 ? firstObj : Math.min(firstObj, firstArr));
  if (start !== -1) {
    const end = text[start] === '[' ? text.lastIndexOf(']') : text.lastIndexOf('}');
    if (end > start) {
      try { return JSON.parse(text.slice(start, end + 1)); } catch {}
    }
  }
  return fallback;
}

async function sleepMs(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

const SIGNAL_ABORT_HUBS = new WeakMap();
function subscribeParentAbort(parentSignal, onAbort) {
  if (!parentSignal) return () => {};
  let hub = SIGNAL_ABORT_HUBS.get(parentSignal);
  if (!hub) {
    hub = new Set();
    SIGNAL_ABORT_HUBS.set(parentSignal, hub);
    parentSignal.addEventListener('abort', () => {
      for (const fn of hub) { try { fn(); } catch {} }
      hub.clear();
    }, { once: true });
  }
  hub.add(onAbort);
  return () => { hub.delete(onAbort); };
}

async function fetchCoordinated(url, options = {}, timeoutMs = 12000, deadline = Date.now() + 30000, parentSignal = null) {
  const budgetMs = Math.min(timeoutMs, Math.max(1500, remainingMs(deadline)));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), budgetMs);
  let unsub = null;
  if (parentSignal) {
    if (parentSignal.aborted) { clearTimeout(timer); throw new Error('Research job cancelled'); }
    unsub = subscribeParentAbort(parentSignal, () => ctrl.abort());
  }
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
    if (unsub) unsub();
  }
}

async function parallelMap(items, worker, concurrency = 6, signal = null) {
  const results = new Array(items.length);
  let cursor = 0;
  async function runner() {
    while (cursor < items.length) {
      if (signal && signal.aborted) break;
      const idx = cursor++;
      try {
        results[idx] = await worker(items[idx], idx);
      } catch (e) {
        results[idx] = { error: e?.message || 'worker_error' };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, items.length)) }, () => runner()));
  return results;
}

// ============================================================================
// LLM CALLERS — GEMINI PRIMARY + GROQ FALLBACK
// ============================================================================
const KEY_COOLDOWN_UNTIL = new Map();
function isKeyCoolingDown(tag) {
  const until = KEY_COOLDOWN_UNTIL.get(tag);
  if (!until) return false;
  if (Date.now() >= until) { KEY_COOLDOWN_UNTIL.delete(tag); return false; }
  return true;
}
function markKeyCooldown(tag, ms = 60_000) {
  KEY_COOLDOWN_UNTIL.set(tag, Date.now() + ms);
}

function rotateKeys(keys, offset = 0) {
  if (!Array.isArray(keys) || keys.length <= 1 || !offset) return keys || [];
  const shift = ((offset % keys.length) + keys.length) % keys.length;
  return keys.slice(shift).concat(keys.slice(0, shift));
}

async function callModelJson({ system, user, deadline, signal, temperature = 0.15, maxTokens = 6144, keyOffset = 0 }) {
  const geminiKeys = rotateKeys(getGeminiKeys(), keyOffset);
  const groqKeys = rotateKeys(getGroqKeys(), keyOffset);

  for (const model of [GEMINI_RESEARCH_MODEL, GEMINI_LITE_MODEL, GEMINI_FALLBACK_MODEL]) {
    let keyTries = 0;
    for (const key of geminiKeys) {
      if (remainingMs(deadline) < 1800 || signal?.aborted || keyTries >= 2) break;
      const kTag = `g:${model}:${key.slice(-8)}`;
      if (isKeyCoolingDown(kTag)) continue;
      keyTries++;
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
        const genCfg = { temperature, responseMimeType: 'application/json', maxOutputTokens: maxTokens };
        if (/gemini-2\.5/i.test(model)) {
          genCfg.thinkingConfig = { thinkingBudget: 0 };
        }
        const res = await fetchCoordinated(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: 'user', parts: [{ text: user }] }],
            generationConfig: genCfg
          })
        }, 9000, deadline, signal);
        if (!res.ok) {
          if (res.status === 429 || res.status === 401 || res.status === 403 || res.status === 400 || res.status === 404) {
            markKeyCooldown(kTag, res.status === 429 ? 25_000 : 120_000);
          }
          continue;
        }
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
        const parsed = safeJsonParse(text, null);
        if (parsed) return parsed;
      } catch {}
    }
  }

  for (const groqModel of [GROQ_RESEARCH_MODEL, GROQ_FAST_MODEL]) {
    let keyTries = 0;
    for (const key of groqKeys) {
      if (remainingMs(deadline) < 1600 || signal?.aborted || keyTries >= 2) break;
      const kTag = `q:${groqModel}:${key.slice(-8)}`;
      if (isKeyCoolingDown(kTag)) continue;
      keyTries++;
      try {
        const res = await fetchCoordinated('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
          body: JSON.stringify({
            model: groqModel,
            temperature,
            response_format: { type: 'json_object' },
            max_tokens: Math.min(6000, maxTokens),
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: user.slice(0, 16000) }
            ]
          })
        }, 9000, deadline, signal);
        if (!res.ok) {
          if (res.status === 429 || res.status === 401 || res.status === 403 || res.status === 404) {
            markKeyCooldown(kTag, res.status === 429 ? 25_000 : 120_000);
          }
          continue;
        }
        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content || '';
        const parsed = safeJsonParse(text, null);
        if (parsed) return parsed;
      } catch {}
    }
  }
  return null;
}

async function callModelText({ system, user, deadline, signal, temperature = 0.25, maxTokens = 8192, keyOffset = 0, preferGroq = false, ignoreRateLimitCooldown = false, perAttemptMs = 10500 }) {
  const geminiKeys = rotateKeys(getGeminiKeys(), keyOffset);
  const groqKeys = rotateKeys(getGroqKeys(), keyOffset);

  const tryGemini = async () => {
    for (const model of [GEMINI_RESEARCH_MODEL, GEMINI_LITE_MODEL, GEMINI_FALLBACK_MODEL]) {
      let keyTries = 0;
      for (const key of geminiKeys) {
        if (remainingMs(deadline) < 2000 || signal?.aborted || keyTries >= 2) break;
        const kTag = `g:${model}:${key.slice(-8)}`;
        if (!ignoreRateLimitCooldown && isKeyCoolingDown(kTag)) continue;
        keyTries++;
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
          const genCfg = { temperature, maxOutputTokens: maxTokens };
          if (/gemini-2\.5/i.test(model)) {
            genCfg.thinkingConfig = { thinkingBudget: 0 };
          }
          const res = await fetchCoordinated(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: system }] },
              contents: [{ role: 'user', parts: [{ text: user }] }],
              generationConfig: genCfg
            })
          }, perAttemptMs, deadline, signal);
          if (!res.ok) {
            if (res.status === 429 || res.status === 401 || res.status === 403 || res.status === 400 || res.status === 404) {
              markKeyCooldown(kTag, res.status === 429 ? 25_000 : 120_000);
            }
            continue;
          }
          const data = await res.json();
          const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
          if (text && text.trim().length > 80) return text.trim();
        } catch {}
      }
    }
    return null;
  };

  const tryGroq = async () => {
    for (const groqModel of [GROQ_RESEARCH_MODEL, GROQ_FAST_MODEL]) {
      let keyTries = 0;
      for (const key of groqKeys) {
        if (remainingMs(deadline) < 1800 || signal?.aborted || keyTries >= 2) break;
        const kTag = `q:${groqModel}:${key.slice(-8)}`;
        if (!ignoreRateLimitCooldown && isKeyCoolingDown(kTag)) continue;
        keyTries++;
        try {
          const boundedUser = user.length > 18000 ? user.slice(0, 18000) : user;
          const res = await fetchCoordinated('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
            body: JSON.stringify({
              model: groqModel,
              temperature,
              max_tokens: Math.min(groqModel === GROQ_FAST_MODEL ? 4096 : 6144, maxTokens),
              messages: [
                { role: 'system', content: system },
                { role: 'user', content: boundedUser }
              ]
            })
          }, perAttemptMs, deadline, signal);
          if (!res.ok) {
            if (res.status === 429 || res.status === 401 || res.status === 403 || res.status === 404) {
              markKeyCooldown(kTag, res.status === 429 ? 25_000 : 120_000);
            }
            continue;
          }
          const data = await res.json();
          const text = data?.choices?.[0]?.message?.content || '';
          if (text && text.trim().length > 80) return text.trim();
        } catch {}
      }
    }
    return null;
  };

  if (preferGroq && groqKeys.length > 0) {
    return (await tryGroq()) || (await tryGemini());
  }
  return (await tryGemini()) || (await tryGroq());
}

// ============================================================================
// ARIX SEARCH DISCOVERY 4.0 (STRICTLY ARIX SEARCH ONLY — BOUNDED MULTI-PAGE PAGINATION)
// ============================================================================
function normalizeArixSearchItems(payload) {
  const rawList = Array.isArray(payload)
    ? payload
    : (payload?.results || payload?.items || payload?.data || payload?.links || payload?.organic || []);
  const out = [];
  for (const item of (Array.isArray(rawList) ? rawList : [])) {
    if (!item || typeof item !== 'object') continue;
    const url = String(item.url || item.link || item.href || '').trim();
    if (!url || !isSafeExternalUrl(url)) continue;
    out.push({
      url,
      title: String(item.title || item.name || url).replace(/\s+/g, ' ').trim().slice(0, 260),
      snippet: String(item.snippet || item.description || item.content || item.summary || '').replace(/\s+/g, ' ').trim().slice(0, 800),
      publishedDate: item.publishedDate || item.date || item.published || null
    });
  }
  return out;
}

function extractPaginationToken(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const nextUrl = payload.nextUrl || payload.next_url || payload.nextPageUrl || null;
  const nextCursor = payload.nextCursor || payload.next_cursor || payload.cursor || payload.nextPageToken || null;
  const nextPage = payload.nextPage || payload.next_page || null;
  if (nextUrl && isSafeExternalUrl(nextUrl)) return { type: 'url', value: String(nextUrl) };
  if (nextCursor) return { type: 'cursor', value: String(nextCursor) };
  if (nextPage && Number.isFinite(Number(nextPage))) return { type: 'page', value: Number(nextPage) };
  return null;
}

async function fetchArixDiscoveryPage(url, deadline, signal, maxRetries = 2) {
  let lastError = 'search_failed';
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    if (remainingMs(deadline) < 2200 || signal?.aborted) {
      return { ok: false, results: [], rawCount: 0, nextToken: null, error: signal?.aborted ? 'cancelled' : 'deadline_exceeded' };
    }
    try {
      const res = await fetchCoordinated(url, {
        method: 'GET',
        headers: { Accept: 'application/json' }
      }, 9000, deadline, signal);

      if (res.status === 429 || res.status >= 500) {
        lastError = `http_${res.status}`;
        if (attempt < maxRetries && remainingMs(deadline) > 4000) {
          await sleepMs(350 * attempt);
          continue;
        }
        return { ok: false, results: [], rawCount: 0, nextToken: null, error: lastError };
      }
      if (!res.ok) {
        return { ok: false, results: [], rawCount: 0, nextToken: null, error: `http_${res.status}` };
      }

      const data = await res.json();
      const rawCount = Array.isArray(data)
        ? data.length
        : (Array.isArray(data?.results) ? data.results.length
          : Array.isArray(data?.items) ? data.items.length
          : Array.isArray(data?.data) ? data.data.length : 0);
      const items = normalizeArixSearchItems(data);
      const nextToken = extractPaginationToken(data);
      return { ok: true, results: items, rawCount, nextToken, error: null };
    } catch (e) {
      lastError = e?.name === 'AbortError' ? 'timeout' : (e?.message || 'network_error');
      if (attempt < maxRetries && remainingMs(deadline) > 4000 && !signal?.aborted) {
        await sleepMs(300 * attempt);
        continue;
      }
    }
  }
  return { ok: false, results: [], rawCount: 0, nextToken: null, error: lastError };
}

async function searchArixDiscovery(queryString, maxResults = 15, deadline, signal, opts = {}) {
  const cleanQ = preserveQuerySyntax(queryString);
  const maxPages = Math.max(1, Math.min(4, Number(opts.maxPages || 1)));
  const coreSearchTopic = opts.coreSearchTopic || '';
  const cacheKey = `${cleanQ.toLowerCase()}::${maxResults}::p${maxPages}`;
  const cached = SEARCH_QUERY_CACHE.get(cacheKey);
  if (cached && (Date.now() - cached.ts) < SEARCH_CACHE_TTL_MS) {
    return { ...cached.payload, fromCache: true };
  }

  const startedAt = Date.now();
  const seenUrls = new Set();
  const combinedResults = [];
  let totalRawCount = 0;
  let totalFilteredJunk = 0;
  let pagesFetched = 0;
  let lastError = null;
  let anyPageOk = false;

  let nextUrl = `${ARIX_DISCOVERY_ENDPOINT}?q=${encodeURIComponent(cleanQ)}&limit=${encodeURIComponent(String(maxResults))}`;

  for (let page = 1; page <= maxPages; page++) {
    if (!nextUrl || remainingMs(deadline) < (page === 1 ? 1200 : 3500) || signal?.aborted) break;
    const pageRes = await fetchArixDiscoveryPage(nextUrl, deadline, signal, page === 1 ? 2 : 1);
    pagesFetched++;
    if (!pageRes.ok) {
      lastError = pageRes.error;
      if (page === 1) break;
      else break;
    }
    anyPageOk = true;
    totalRawCount += pageRes.rawCount || pageRes.results.length;

    let addedOnPage = 0;
    for (const item of pageRes.results) {
      if (seenUrls.has(item.url)) continue;
      // Oracle 11.0 Relevance & Cleanliness Gate (blocks NSFW, footer links, zero-relevance junk)
      if (coreSearchTopic && !isRelevantCleanResult(item, coreSearchTopic, cleanQ)) {
        totalFilteredJunk++;
        continue;
      }
      seenUrls.add(item.url);
      combinedResults.push(item);
      addedOnPage++;
      if (combinedResults.length >= maxResults * maxPages) break;
    }

    // Stop pagination if no next token or diminishing returns (< 2 new clean hits)
    if (!pageRes.nextToken || addedOnPage < 2 || combinedResults.length >= maxResults * maxPages) {
      break;
    }
    if (pageRes.nextToken.type === 'url') {
      nextUrl = pageRes.nextToken.value;
    } else if (pageRes.nextToken.type === 'cursor') {
      nextUrl = `${ARIX_DISCOVERY_ENDPOINT}?q=${encodeURIComponent(cleanQ)}&limit=${encodeURIComponent(String(maxResults))}&cursor=${encodeURIComponent(pageRes.nextToken.value)}`;
    } else if (pageRes.nextToken.type === 'page') {
      nextUrl = `${ARIX_DISCOVERY_ENDPOINT}?q=${encodeURIComponent(cleanQ)}&limit=${encodeURIComponent(String(maxResults))}&page=${encodeURIComponent(String(pageRes.nextToken.value))}`;
    } else {
      break;
    }
  }

  const durationMs = Date.now() - startedAt;
  if (!anyPageOk) {
    return {
      ok: false,
      status: 'failed',
      results: [],
      rawCount: 0,
      filteredJunkCount: 0,
      pagesFetched,
      durationMs,
      error: lastError || 'search_failed'
    };
  }

  const payload = {
    ok: true,
    status: combinedResults.length > 0 ? 'completed' : 'empty',
    results: combinedResults,
    rawCount: totalRawCount,
    filteredJunkCount: totalFilteredJunk,
    pagesFetched,
    durationMs,
    error: null
  };
  SEARCH_QUERY_CACHE.set(cacheKey, { ts: Date.now(), payload });
  return payload;
}

// ============================================================================
// ARIX RUST CRAWLER EXTRACTION 4.0 (FULL 250K / 200-CHUNK DOCUMENT STORE)
// ============================================================================
function stripHtmlToCleanText(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<(h[1-4]|p|div|li|tr|blockquote|section|article)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function crawlDocumentWithArix(source, deadline, signal) {
  if (!source || !isSafeExternalUrl(source.originalUrl)) {
    return { status: 'failed', fullText: '', chunks: [], confidence: 0, references: [] };
  }
  if (source.extractionStatus === 'full' && source.fullText && source.fullText.length > 600) {
    return {
      status: 'full',
      fullText: source.fullText,
      chunks: source.chunks || [],
      confidence: source.extractionConfidence || 0.9,
      references: source.references || []
    };
  }

  let extractedText = '';
  let publishedDate = source.publishedDate || null;

  // Primary: Arix Rust Crawler
  if (remainingMs(deadline) > 1500 && !signal?.aborted) {
    try {
      const crawlerUrl = `${ARIX_CRAWLER_ENDPOINT}?url=${encodeURIComponent(source.originalUrl)}`;
      const res = await fetchCoordinated(crawlerUrl, {
        method: 'GET',
        headers: { Accept: 'application/json, text/plain, text/html' }
      }, 5200, deadline, signal);
      if (res.ok) {
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          const data = await res.json();
          extractedText = String(data?.markdown || data?.content || data?.text || data?.body || data?.article || '').trim();
          if (!publishedDate && (data?.publishedDate || data?.date || data?.published)) {
            publishedDate = data.publishedDate || data.date || data.published;
          }
        } else {
          const raw = await res.text();
          extractedText = raw.includes('<html') || raw.includes('<body') ? stripHtmlToCleanText(raw) : raw.trim();
        }
      }
    } catch {}
  }

  // Secondary fallback: Direct public page fetch if crawler returned empty
  if (extractedText.length < 350 && remainingMs(deadline) > 1500 && !signal?.aborted) {
    try {
      const res = await fetchCoordinated(source.originalUrl, {
        method: 'GET',
        headers: { Accept: 'text/html, text/plain;q=0.9', 'User-Agent': 'ArixAI-Research/1.0' }
      }, 3800, deadline, signal);
      if (res.ok) {
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('text/html') || ct.includes('text/plain') || ct.includes('application/xhtml')) {
          const raw = (await res.text()).slice(0, 350000);
          const cleaned = ct.includes('html') ? stripHtmlToCleanText(raw) : raw.trim();
          if (cleaned.length > extractedText.length) extractedText = cleaned;
        }
      }
    } catch {}
  }

  extractedText = extractedText.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, MAX_DOC_STORE_CHARS);
  const len = extractedText.length;

  let status = 'snippet_only';
  let confidence = 0.25;
  if (len >= 1200) {
    status = 'full';
    confidence = Math.min(0.98, 0.72 + Math.min(0.26, len / 18000));
  } else if (len >= 380) {
    status = 'partial';
    confidence = 0.52;
  } else if (source.snippet && source.snippet.length >= 60) {
    status = 'snippet_only';
    extractedText = source.snippet;
    confidence = 0.28;
  } else {
    status = 'failed';
    confidence = 0;
  }

  const chunks = extractedText.length >= 80 ? chunkDocumentContent(source.source_id, extractedText, { isSnippetOnly: status === 'snippet_only' }) : [];
  const references = len >= 600 ? extractDocumentReferences(extractedText, source.source_id) : [];

  source.extractionStatus = status;
  source.extractionConfidence = Number(confidence.toFixed(2));
  source.fullText = extractedText;
  source.fullTextCharLength = extractedText.length;
  source.chunks = chunks;
  source.chunkCount = chunks.length;
  source.references = references;
  source.contentHash = extractedText ? sha256HexSync(extractedText.slice(0, 20000)) : null;
  if (publishedDate) source.publishedDate = publishedDate;
  source.documentType = classifyDocumentEvidenceType(source.originalUrl, source.title, extractedText.slice(0, 1200));

  // Persist full document (up to 250k chars / 200 chunks) in independent DocumentStore
  if (status === 'full' || status === 'partial') {
    const docKey = source.contentHash || source.source_id;
    source.documentStoreKey = docKey;
    await saveDocumentToStore(docKey, extractedText, chunks);
  }

  return { status, fullText: extractedText, chunks, confidence, references };
}

async function crawlDocumentsBatch(sources, deadline, signal, concurrency = 5) {
  let full = 0;
  let partial = 0;
  let snippetOnly = 0;
  let failed = 0;

  await parallelMap(sources, async (src) => {
    if (remainingMs(deadline) < 1200 || signal?.aborted) return;
    const res = await crawlDocumentWithArix(src, deadline, signal);
    if (res.status === 'full') full++;
    else if (res.status === 'partial') partial++;
    else if (res.status === 'snippet_only') snippetOnly++;
    else failed++;
  }, concurrency, signal);

  return { full, partial, snippetOnly, failed };
}

// ============================================================================
// QUERY INTELLIGENCE 4.0 — PLANNER + INDEPENDENT SEMANTIC QUERY REVIEWER
// ============================================================================
async function reviewQueryBankWithLLM({ originalQuery, coreSearchTopic, subquestions, queryBank, deadline, signal }) {
  if (!queryBank.length || remainingMs(deadline) < 6000 || signal?.aborted) {
    return { queries: queryBank, reviewed: false, improvedCount: 0 };
  }

  const sampleList = queryBank.slice(0, 40).map(q =>
    `${q.query_id} [${q.preset_label || q.query_class} | ${q.subquestion_id} | w${q.wave}]: ${q.exact_query}`
  ).join('\n');

  const system = `You are ArixAI Research Independent Semantic Query Reviewer.
Audit the candidate search queries against what the user ACTUALLY wants answered in their prompt.
Rules:
1. Flag ONLY queries that are rigid/generic academic filler (e.g. "definition scope conceptual boundaries", "theoretical foundations", "real-world case studies" when not asked for), redundant, off-topic, or exceed 14 words.
2. For each flagged query_id, propose a sharper, high-value, search-engine-ready replacement exact_query (4-11 words) aligned directly to the user's exact questions, entities, constraints, or data needs.
3. Preserve quoted phrases, site: operators, and counter-evidence / limitations queries relevant to the user's prompt.
Return strict JSON: { "improvements": [{ "query_id": "Q005", "improved_query": "...", "reason": "..." }] }`;

  const user = `USER'S ORIGINAL PROMPT:
"""
${String(originalQuery || coreSearchTopic).slice(0, 3500)}
"""
CORE TOPIC: "${coreSearchTopic}"
SUBQUESTIONS (${subquestions.length}):
${subquestions.slice(0, 12).map(sq => `- ${sq.id}: ${sq.question}`).join('\n')}

CANDIDATE QUERIES:
${sampleList}`;

  const review = await callModelJson({ system, user, deadline, signal, temperature: 0.1, maxTokens: 2048 });
  const improvements = Array.isArray(review?.improvements) ? review.improvements : [];
  if (!improvements.length) {
    return { queries: queryBank, reviewed: Boolean(review), improvedCount: 0 };
  }

  const byId = new Map(queryBank.map(q => [q.query_id, q]));
  let improvedCount = 0;
  for (const imp of improvements.slice(0, 14)) {
    const qObj = byId.get(String(imp?.query_id || '').trim());
    const candidate = preserveQuerySyntax(String(imp?.improved_query || '').trim());
    if (!qObj || !candidate || candidate.length < 8 || candidate.length > 130) continue;
    qObj.original_query_before_review = qObj.exact_query;
    qObj.exact_query = candidate;
    qObj.reviewer_note = String(imp?.reason || 'Sharpened by Semantic Query Reviewer').slice(0, 140);
    improvedCount++;
  }
  return { queries: queryBank, reviewed: true, improvedCount };
}

async function generateMultiDimensionalPlan({ originalQuery, coreSearchTopic, continuationInstruction, classification, budget, continuationAction, previousDossier, deadline, signal }) {
  const intentProfile = analyzeQueryIntentProfile(originalQuery, classification);
  const detLivePresets = buildLiveQueryPresets(originalQuery, classification, intentProfile);
  const adaptiveSq = buildAdaptiveSubquestions(coreSearchTopic, classification, budget);
  const detRaw = buildDeterministicQueryBank(originalQuery, classification, budget.initialQueries, {
    subquestions: adaptiveSq.subquestions,
    lensToSqMap: adaptiveSq.lensToSqMap
  });
  const det = {
    scope: `Adaptive ${intentProfile.intentLabel.toLowerCase()} for ${coreSearchTopic}.`,
    subquestions: adaptiveSq.subquestions,
    lensToSqMap: adaptiveSq.lensToSqMap,
    queryBank: detRaw.queries || [],
    liveQueryPresets: detLivePresets.presets || [],
    adaptiveReportStructure: []
  };

  if (remainingMs(deadline) < 6000 || signal?.aborted) {
    return {
      scope: det.scope,
      intentProfile,
      liveQueryPresets: det.liveQueryPresets,
      adaptiveReportStructure: det.adaptiveReportStructure,
      subquestions: det.subquestions,
      queryBank: det.queryBank,
      plannerMode: 'adaptive_deterministic',
      semanticReview: { reviewed: false, improvedCount: 0 }
    };
  }
  // Give LLM Adaptive Planner up to 13s so it builds 50+ distinct, 100% prompt-aligned queries!
  const llmPlannerDeadline = Math.min(deadline, Date.now() + 13_000);
  const minRequiredQueries = Math.max(50, budget.initialQueries || 54);
  const targetAdaptiveCount = Math.max(54, budget.initialQueries || 54);

  const system = `You are ArixAI Research Adaptive Query Planner.
Your job is to deeply analyze the user's exact prompt — every single question, entity, date, metric, comparison, dispute, constraint, and deliverable — and craft AT LEAST ${minRequiredQueries} (target ${targetAdaptiveCount}) HIGH-VALUE, COMPLETELY DISTINCT, NON-DUPLICATE, search-engine-ready web queries aligned DIRECTLY to what the user wants answered.

STRICT ANTI-RIGIDITY & ZERO-DUPLICATE POLICY (PROMPT-NATIVE SUBQUESTIONS & ADAPTIVE QUERIES):
- NEVER use a rigid search preset framework or fixed academic checklist.
- NEVER invent generic boilerplate queries like "definition scope conceptual boundaries", "theoretical foundations", "regulatory governance", or "real-world case studies" unless the user's prompt actually asks for them.
- MINIMUM QUANTITY & UNIQUENESS REQUIREMENT: Generate AT LEAST ${minRequiredQueries} genuinely DISTINCT queries across 7 to 10 organic, prompt-specific research angles (6-8 distinct queries per angle). Every single query MUST target a DIFFERENT specific sub-question, entity, metric, year, primary source, scenario, edge case, or counter-evidence angle — ZERO paraphrases, ZERO near-duplicates, ZERO repeated word templates!
- Keep every exact_query crisp and search-engine ready (4 to 11 words; preserve exact names, years, model numbers, quoted phrases, or site: operators when useful).
- NEVER copy raw personal data rows (like user scorecards, private numbers, or meta-instructions) verbatim into search queries — instead search for the external facts, benchmarks, official data, or rules needed to evaluate the user's data.
- Include targeted counter-evidence / dispute / limitation queries directly stress-testing the user's actual prompt.
- Propose an organic report_structure of EXACTLY 4 distinct, non-overlapping section titles designed to DIRECTLY ANSWER every part of the user's prompt.
Return strict JSON.`;

  const user = `USER'S FULL ORIGINAL PROMPT:
"""
${String(originalQuery || coreSearchTopic).slice(0, 8500)}
"""
CORE TOPIC: "${coreSearchTopic}"
${intentProfile.directQuestions.length ? `EXPLICIT USER QUESTIONS DETECTED:\n${intentProfile.directQuestions.map(q => `- ${q}`).join('\n')}` : ''}
${intentProfile.comparedEntities.length ? `COMPARED ENTITIES: ${intentProfile.comparedEntities.join(' vs ')}` : ''}
${continuationInstruction ? `CONTINUATION FOCUS: "${continuationInstruction}"` : ''}
RESEARCH DEPTH MODE: ${budget.mode}
MANDATORY TARGET: Generate AT LEAST ${minRequiredQueries} (target ${targetAdaptiveCount}) COMPLETELY DISTINCT, non-duplicate, prompt-specific search queries across 7-10 organic angles.

Return strict JSON:
{
  "scope": "One crisp formal sentence defining what this investigation will answer for the user",
  "subquestions": [
    { "id": "SQ01", "question": "Concrete question derived directly from the user's prompt", "priority": "high" }
  ],
  "report_structure": ["Distinct Part 1", "Distinct Part 2", "Distinct Part 3", "Distinct Part 4"],
  "research_angles": [
    {
      "label": "Organic Prompt-Specific Angle Name",
      "rationale": "Exact reason this angle directly answers the user's prompt",
      "is_counter_check": false,
      "queries": [
        {
          "exact_query": "concise high-value search query (4-11 words)",
          "subquestion_id": "SQ01",
          "wave": 1,
          "priority": "high|medium"
        }
      ]
    }
  ]
}`;

  const llmPlan = await callModelJson({ system, user, deadline: llmPlannerDeadline, signal, temperature: 0.28, maxTokens: 6144 });
  const combinedCandidates = [];
  const llmPresetsOut = [];

  // Prefer prompt-native LLM subquestions over generic deterministic lenses whenever available
  let activeSubquestions = det.subquestions;
  if (llmPlan && Array.isArray(llmPlan.subquestions) && llmPlan.subquestions.length >= 2) {
    const cleanLlmSq = llmPlan.subquestions
      .map((sq, idx) => {
        const qTxt = String(sq?.question || '').trim().slice(0, 220);
        if (!qTxt || qTxt.length < 8) return null;
        return {
          id: `SQ${String(idx + 1).padStart(2, '0')}`,
          lensKey: 'adaptive_prompt',
          question: qTxt,
          keywords: qTxt.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length > 2).slice(0, 6).join(' '),
          expectedEvidence: 'prompt_targeted_evidence',
          priority: sq?.priority === 'medium' ? 'medium' : 'high'
        };
      })
      .filter(Boolean)
      .slice(0, 8);
    if (cleanLlmSq.length >= 2) {
      activeSubquestions = cleanLlmSq;
    }
  }

  const rawAngles = Array.isArray(llmPlan?.research_angles)
    ? llmPlan.research_angles
    : (Array.isArray(llmPlan?.live_presets) ? llmPlan.live_presets : null);

  if (rawAngles) {
    rawAngles.forEach((angle, pIdx) => {
      const pId = `ADAPT${String(pIdx + 1).padStart(2, '0')}`;
      const pLabel = String(angle?.label || `Adaptive Angle ${pIdx + 1}`).trim().slice(0, 90);
      const pRationale = String(angle?.rationale || 'Directly aligned to the user prompt').trim().slice(0, 200);
      const isCounter = Boolean(angle?.is_counter_check) || /counter|dispute|critic|limit|risk|oppos|flaw/i.test(`${pLabel} ${pRationale}`);
      const pClass = angle?.query_class || (isCounter ? 'critical' : 'investigative');
      const pCat = angle?.category || (isCounter ? 'counter_evidence' : 'mechanisms');
      const pQueries = [];
      for (const q of (Array.isArray(angle?.queries) ? angle.queries : [])) {
        const qText = typeof q === 'string' ? q.trim() : String(q?.exact_query || '').trim();
        if (!qText || qText.length < 5) continue;
        const qIsCounter = isCounter || /limit|critic|dispute|fail|drawback|risk|counter|flaw/i.test(qText);
        pQueries.push(qText);
        combinedCandidates.push({
          exact_query: qText,
          query_class: (typeof q === 'object' && q?.query_class) ? q.query_class : (qIsCounter ? 'critical' : pClass),
          category: (typeof q === 'object' && q?.category) ? q.category : (qIsCounter ? 'counter_evidence' : pCat),
          subquestion_id: (typeof q === 'object' && q?.subquestion_id) ? q.subquestion_id : (activeSubquestions[0]?.id || 'SQ01'),
          objective: pRationale,
          preset_id: pId,
          preset_label: pLabel,
          preset_source: 'llm_live_preset',
          wave: (typeof q === 'object' && Number(q?.wave) >= 1 && Number(q?.wave) <= 4) ? Number(q.wave) : (pIdx < 2 ? 1 : (pIdx < 4 ? 2 : 3)),
          priority: (typeof q === 'object' && q?.priority === 'medium') ? 'medium' : 'high',
          priority_score: scoreQueryPriority({
            relevance: 0.96,
            gapImportance: 0.92,
            authorityNeed: pClass === 'evidence_discovery' ? 0.94 : 0.86,
            novelty: 0.92,
            uncertaintyReduction: qIsCounter ? 0.95 : 0.86
          })
        });
      }
      if (pQueries.length) {
        llmPresetsOut.push({
          preset_id: pId,
          label: pLabel,
          rationale: pRationale,
          query_class: pClass,
          source: 'llm_live_preset',
          queries: pQueries
        });
      }
    });
  } else if (llmPlan && Array.isArray(llmPlan.queries)) {
    for (const q of llmPlan.queries) {
      if (!q?.exact_query) continue;
      combinedCandidates.push({
        exact_query: String(q.exact_query).trim(),
        query_class: q.query_class || 'investigative',
        category: q.category || 'mechanisms',
        subquestion_id: q.subquestion_id || activeSubquestions[0]?.id || 'SQ01',
        objective: String(q.objective || 'Directly aligned to the user prompt').slice(0, 180),
        preset_id: 'ADAPT01',
        preset_label: 'Adaptive Prompt Search',
        preset_source: 'llm_live_preset',
        wave: Number(q.wave) >= 1 && Number(q.wave) <= 4 ? Number(q.wave) : 1,
        priority: q.priority === 'high' ? 'high' : 'medium',
        priority_score: scoreQueryPriority({
          relevance: 0.94,
          gapImportance: q.priority === 'high' ? 0.92 : 0.78,
          authorityNeed: q.query_class === 'evidence_discovery' ? 0.92 : 0.82,
          novelty: 0.90,
          uncertaintyReduction: q.query_class === 'critical' ? 0.94 : 0.82
        })
      });
    }
  }

  // Check how many genuinely distinct adaptive queries Pass 1 produced
  let prelimValidated = validateAndCriticQueryBank(combinedCandidates, classification, Math.max(targetAdaptiveCount, minRequiredQueries + 16), {
    subquestions: activeSubquestions,
    enforceQuotas: false
  });

  // PASS 2: Parallel Adaptive Query Expansion — if Pass 1 produced fewer than minRequiredQueries (50+),
  // dispatch 2 parallel LLM expansion calls (rotated keys) to generate genuinely NEW, DISTINCT,
  // non-overlapping prompt-aligned queries until we cross 50+ distinct queries (ZERO rigid presets!).
  if (prelimValidated.queries.length < minRequiredQueries && remainingMs(deadline) > 9000 && !signal?.aborted) {
    const deficit = Math.max(18, minRequiredQueries - prelimValidated.queries.length + 10);
    const perExpander = Math.min(32, Math.max(16, Math.ceil(deficit / 2) + 4));
    const existingList = prelimValidated.queries.map(q => `- ${q.exact_query}`).join('\n');
    const expDeadline = Math.min(deadline, Date.now() + 9000);

    const expansionSpecs = [
      {
        focus: 'deep primary data, exact metrics, official documentation, granular sub-questions, benchmarks, and real-world evidence',
        waveBase: 2,
        isCounter: false,
        keyOffset: 1
      },
      {
        focus: 'edge cases, opposing viewpoints, criticisms, failure modes, alternative options, regional/temporal comparisons, and hidden constraints',
        waveBase: 3,
        isCounter: true,
        keyOffset: 2
      }
    ];

    const expResults = await Promise.all(expansionSpecs.map(async (spec, sIdx) => {
      if (remainingMs(expDeadline) < 2500 || signal?.aborted) return [];
      const expSys = `You are ArixAI Research Adaptive Query Expander ${sIdx + 1}.
Generate ${perExpander} BRAND-NEW, COMPLETELY DISTINCT, non-duplicate web search queries (4-11 words each) directly answering the user's prompt with focus on: ${spec.focus}.
RULES:
1. NEVER repeat or paraphrase ANY query already listed under EXISTING QUERIES.
2. NEVER use rigid academic filler ("definition scope conceptual boundaries", "theoretical foundations", etc.).
3. Every query must target a distinct angle, entity, metric, year, primary source, or counter-check tied directly to the user's prompt.
Return strict JSON: { "queries": [{ "exact_query": "...", "angle_label": "...", "subquestion_id": "SQ01", "wave": ${spec.waveBase}, "is_counter": ${spec.isCounter} }] }`;
      const expUser = `USER'S ORIGINAL PROMPT:\n"""\n${String(originalQuery || coreSearchTopic).slice(0, 5000)}\n"""\nCORE TOPIC: "${coreSearchTopic}"\nSUBQUESTIONS:\n${activeSubquestions.map(sq => `- ${sq.id}: ${sq.question}`).join('\n')}\n\nEXISTING QUERIES (DO NOT DUPLICATE OR PARAPHRASE ANY OF THESE):\n${existingList.slice(0, 4500)}\n\nReturn ${perExpander} brand-new, completely distinct queries in strict JSON.`;
      const parsed = await callModelJson({ system: expSys, user: expUser, deadline: expDeadline, signal, temperature: 0.38, maxTokens: 3200, keyOffset: spec.keyOffset });
      const arr = Array.isArray(parsed?.queries) ? parsed.queries : [];
      return arr.map(q => {
        const qText = typeof q === 'string' ? q.trim() : String(q?.exact_query || '').trim();
        if (!qText || qText.length < 5) return null;
        const isCtr = Boolean(q?.is_counter) || spec.isCounter || /limit|critic|dispute|fail|drawback|risk|counter|flaw/i.test(qText);
        return {
          exact_query: qText,
          query_class: isCtr ? 'critical' : 'evidence_discovery',
          category: isCtr ? 'counter_evidence' : 'quantitative',
          subquestion_id: (typeof q === 'object' && q?.subquestion_id) ? q.subquestion_id : (activeSubquestions[0]?.id || 'SQ01'),
          objective: String(q?.angle_label || spec.focus).slice(0, 180),
          preset_id: `ADAPT_EXP${sIdx + 1}`,
          preset_label: String(q?.angle_label || (spec.isCounter ? 'Adaptive Counter-Evidence & Edge Cases' : 'Adaptive Deep Data & Primary Sources')).slice(0, 90),
          preset_source: 'llm_live_preset',
          wave: (typeof q === 'object' && Number(q?.wave) >= 1 && Number(q?.wave) <= 4) ? Number(q.wave) : spec.waveBase,
          priority: 'high',
          priority_score: scoreQueryPriority({
            relevance: 0.93,
            gapImportance: 0.89,
            authorityNeed: isCtr ? 0.86 : 0.93,
            novelty: 0.94,
            uncertaintyReduction: isCtr ? 0.95 : 0.85
          })
        };
      }).filter(Boolean);
    }));

    for (const batch of expResults) {
      combinedCandidates.push(...batch);
    }
    prelimValidated = validateAndCriticQueryBank(combinedCandidates, classification, Math.max(targetAdaptiveCount, minRequiredQueries + 16), {
      subquestions: activeSubquestions,
      enforceQuotas: false
    });
  }

  // PASS 3 (Zero-Duplicate Adaptive Floor): Ensure we ALWAYS meet minRequiredQueries (50+)
  // even if an LLM provider was partially rate-limited, using distinct prompt-derived angles (zero duplicates!).
  const hasRichAdaptive = combinedCandidates.length >= 6;
  if (prelimValidated.queries.length < minRequiredQueries) {
    const adaptiveSeeds = [
      ...(detLivePresets.flatQueries || []),
      ...det.queryBank
    ];
    for (const q of adaptiveSeeds) {
      combinedCandidates.push({
        ...q,
        wave: Math.max(3, Math.min(4, Number(q.wave) || 3)),
        priority_score: Math.min(0.78, q.priority_score || 0.72)
      });
    }
    // Synthesize additional distinct prompt-anchored faceted queries from user's subquestions & entities if still < minRequiredQueries
    const yr = new Date().getFullYear();
    const extraFacets = [
      `official report statistics ${yr}`, `independent benchmark evaluation ${yr}`, `expert consensus analysis`,
      `cost breakdown pricing comparison`, `implementation challenges failure cases`, `longitudinal outcomes empirical data`,
      `methodology limitations critique`, `alternative approaches trade-offs`, `primary dataset figures ${yr}`,
      `recent policy update ${yr - 1} ${yr}`, `technical specifications performance`, `real world deployment metrics`,
      `controversies disputed claims`, `best practices lessons learned`, `forecast outlook ${yr} ${yr + 1}`,
      `regulatory compliance requirements`, `user feedback reliability issues`, `open source vs commercial comparison`,
      `scalability bottlenecks latency`, `security privacy risk assessment`, `case comparison evidence review`,
      `audit findings verification`, `key metrics KPIs benchmark`, `hidden costs operational overhead`,
      `migration transition strategy`, `academic peer reviewed study`, `industry survey results ${yr}`,
      `regional differences global comparison`, `root cause analysis factors`, `counterarguments opposing evidence`
    ];
    const topicAnchors = Array.from(new Set([
      coreSearchTopic,
      ...(intentProfile.comparedEntities || []).slice(0, 3),
      ...activeSubquestions.map(sq => String(sq.keywords || '').split(/\s+/).slice(0, 4).join(' ')).filter(s => s.length >= 6)
    ])).filter(Boolean);

    let fIdx = 0;
    while (fIdx < extraFacets.length * Math.max(1, topicAnchors.length) && combinedCandidates.length < minRequiredQueries * 2) {
      const anchor = topicAnchors[fIdx % topicAnchors.length];
      const facet = extraFacets[Math.floor(fIdx / topicAnchors.length) % extraFacets.length];
      const qStr = `${anchor} ${facet}`.replace(/\s+/g, ' ').trim();
      const isCtr = /critique|failure|bottleneck|risk|controvers|disputed|hidden|counter|oppos/i.test(facet);
      combinedCandidates.push({
        exact_query: qStr,
        query_class: isCtr ? 'critical' : 'investigative',
        category: isCtr ? 'counter_evidence' : 'mechanisms',
        subquestion_id: activeSubquestions[fIdx % activeSubquestions.length]?.id || 'SQ01',
        objective: `Adaptive distinct search covering ${facet}`,
        preset_id: 'ADAPT_FLOOR',
        preset_label: 'Adaptive Multi-Angle Coverage',
        preset_source: 'live_adaptive',
        wave: (fIdx % 2 === 0) ? 3 : 4,
        priority: 'medium',
        priority_score: 0.70
      });
      fIdx++;
    }
  }

  const validated = validateAndCriticQueryBank(combinedCandidates, classification, Math.max(targetAdaptiveCount, minRequiredQueries), {
    subquestions: activeSubquestions,
    enforceQuotas: !hasRichAdaptive && combinedCandidates.length === 0
  });

  // Independent LLM Semantic Query Reviewer (ONLY if generous time remains so search is NEVER starved!)
  const reviewDeadline = Math.min(deadline, Date.now() + 4500);
  const reviewed = (remainingMs(deadline) >= 15000 && !signal?.aborted)
    ? await reviewQueryBankWithLLM({
        originalQuery,
        coreSearchTopic,
        subquestions: activeSubquestions,
        queryBank: validated.queries,
        deadline: reviewDeadline,
        signal
      })
    : { queries: validated.queries, reviewed: false, improvedCount: 0 };

  const mergedPresets = llmPresetsOut.length ? llmPresetsOut : det.liveQueryPresets;
  const adaptiveReportStructure = Array.isArray(llmPlan?.report_structure)
    ? llmPlan.report_structure.map(s => String(s || '').trim()).filter(Boolean).slice(0, 7)
    : [];

  return {
    scope: (llmPlan?.scope && String(llmPlan.scope).trim().length > 15) ? String(llmPlan.scope).trim() : det.scope,
    intentProfile,
    liveQueryPresets: mergedPresets,
    adaptiveReportStructure,
    subquestions: activeSubquestions,
    queryBank: reviewed.queries,
    plannerMode: llmPlan ? 'adaptive_prompt_driven' : 'adaptive_deterministic',
    semanticReview: { reviewed: reviewed.reviewed, improvedCount: reviewed.improvedCount }
  };
}

// ============================================================================
// EVIDENCE INTELLIGENCE 4.0 — SUBQUESTION-SPECIFIC RETRIEVAL + ATOMIC CLAIMS
// ============================================================================
async function extractStructuredClaimsBatched({ query, coreSearchTopic, subquestions, sources, registry, budget, deadline, signal }) {
  const readableSources = sources.filter(s =>
    (s.extractionStatus === 'full' || s.extractionStatus === 'partial' || s.extractionStatus === 'snippet_only' || (s.snippet && s.snippet.length >= 60)) &&
    (s.fullText || s.snippet)
  );
  // Ensure top snippet-backed sources have real chunks if crawler hasn't touched them yet (zero fabrication: uses exact retrieved snippet)
  for (const s of readableSources.slice(0, 24)) {
    if ((!s.chunks || !s.chunks.length) && (s.fullText || s.snippet)) {
      const txt = String(s.fullText || s.snippet || '').trim();
      if (txt.length >= 50) {
        s.chunks = chunkDocumentContent(s.source_id, txt, { isSnippetOnly: !s.fullText || s.extractionStatus === 'snippet_only' });
      }
    }
  }
  if (!readableSources.length) {
    return { claims: [], discoveredEntities: [], passagesVerified: 0, passagesRejected: 0, newPassagesAdded: 0 };
  }

  // Hydrate full chunks from DocumentStore if any source only has checkpointed metadata
  for (const s of readableSources) {
    if ((!s.chunks || !s.chunks.length) && s.documentStoreKey) {
      const stored = await loadDocumentFromStore(s.documentStoreKey);
      if (stored) {
        s.fullText = stored.fullText;
        s.chunks = stored.chunks;
      }
    }
  }

  // Subquestion-specific hybrid chunk retrieval (Oracle 11.0 — avoids diluting focus across 20 subquestions!)
  const chunksBySq = retrieveChunksPerSubquestion(readableSources, subquestions, 5);

  // Group subquestions into compact batches of 3-4 so each LLM call has crisp, focused evidence
  const sqBatches = [];
  const batchSize = 3;
  for (let i = 0; i < subquestions.length; i += batchSize) {
    const sqSlice = subquestions.slice(i, i + batchSize);
    const batchChunks = [];
    const seenChunkKeys = new Set();
    for (const sq of sqSlice) {
      const sqChunks = (chunksBySq instanceof Map ? chunksBySq.get(sq.id) : chunksBySq?.[sq.id]) || [];
      for (const ch of sqChunks) {
        const key = `${ch.source_id}:${ch.chunk_id}`;
        if (!seenChunkKeys.has(key)) {
          seenChunkKeys.add(key);
          batchChunks.push(ch);
        }
      }
    }
    if (batchChunks.length) {
      sqBatches.push({ subquestions: sqSlice, chunks: batchChunks.slice(0, 14) });
    }
  }

  // Fallback batch from top readable sources if subquestion matching yielded few chunks
  if (!sqBatches.length) {
    const fallbackChunks = readableSources.slice(0, 10).map(s => ({
      source_id: s.source_id,
      chunk_id: `${s.source_id}_C01`,
      section: 'Excerpt',
      text: (s.fullText || s.snippet || '').slice(0, 1200)
    }));
    sqBatches.push({ subquestions: subquestions.slice(0, 6), chunks: fallbackChunks });
  }

  let accumulatedClaims = [];
  let totalNewPassagesAdded = 0;
  const discoveredEntities = new Set();
  let passagesVerified = 0;
  let passagesRejected = 0;
  const validSqIds = new Set(subquestions.map(sq => sq.id));

  const runBatch = async (batch) => {
    if (remainingMs(deadline) < 1800 || signal?.aborted) return null;

    const evidenceContext = batch.chunks.map(ch => {
      const src = registry.getById(ch.source_id);
      const meta = src ? `${src.title} (${src.domain}, ${src.documentType}, date=${src.publishedDate || 'n/a'})` : ch.source_id;
      return `[${ch.source_id} | ${ch.chunk_id} | ${ch.section}] ${meta}\n${ch.text}`;
    }).join('\n\n---\n\n');

    const system = `You are ArixAI Research Evidence Extractor.
Extract ATOMIC, independently verifiable claims strictly grounded in the source passages provided below, prioritizing facts that directly answer the user's original query.
MANDATORY RULES:
1. Every claim MUST be atomic (one concrete factual proposition, statistic, benchmark, policy, finding, or disagreement relevant to answering the user's query).
2. Capture structured qualifiers whenever present: population, geography, timeframe, unit, method. Never merge findings from different countries, populations, or timeframes into one claim.
3. For every evidence item, copy an EXACT VERBATIM substring from that source's passage above. Do NOT paraphrase inside the "passage" field.
4. Actively extract contradicting_evidence, limitations, disputes, and caveats whenever present in the passages.
5. Map each claim to the most relevant research_question ID from the batch list.
Return strict JSON.`;

    const user = `USER'S ORIGINAL QUERY: "${String(query || coreSearchTopic).slice(0, 3000)}"
CORE RESEARCH TOPIC: "${coreSearchTopic}"
BATCH SUBQUESTIONS:
${batch.subquestions.map(sq => `- ${sq.id}: ${sq.question}`).join('\n')}

SOURCE PASSAGES:
${evidenceContext.slice(0, 15500)}

Return JSON:
{
  "claims": [
    {
      "claim": "Atomic factual claim with exact figures/dates when stated",
      "research_question": "${batch.subquestions[0]?.id || 'SQ01'}",
      "importance": "high|medium|low",
      "qualifiers": {
        "population": "",
        "geography": "",
        "timeframe": "",
        "unit": "",
        "method": ""
      },
      "evidence": [
        { "source_id": "S001", "passage": "Exact verbatim passage copied from S001", "section": "Section heading", "relationship": "supports|qualifies" }
      ],
      "contradicting_evidence": [
        { "source_id": "S005", "passage": "Exact verbatim contradicting passage copied from S005", "section": "Section heading", "relationship": "contradicts" }
      ]
    }
  ],
  "discovered_entities": ["Exact paper title, official body, dataset, or entity worth follow-up search"]
}`;

    const parsed = await callModelJson({ system, user, deadline, signal, temperature: 0.1, maxTokens: 4500 });
    return parsed ? { batch, parsed } : null;
  };

  const batchResults = await Promise.all(sqBatches.slice(0, 3).map(b => runBatch(b)));
  for (const resItem of batchResults) {
    if (!resItem) continue;
    const { batch, parsed } = resItem;

    for (const ent of (Array.isArray(parsed.discovered_entities) ? parsed.discovered_entities : [])) {
      if (typeof ent === 'string' && ent.trim().length > 3) discoveredEntities.add(ent.trim().slice(0, 120));
    }

    const rawClaims = Array.isArray(parsed.claims) ? parsed.claims : [];
    const verifiedBatchClaims = [];

    for (const c of rawClaims.slice(0, 24)) {
      const claimText = String(c?.claim || '').trim().slice(0, 380);
      if (claimText.length < 10) continue;

      const rawSq = String(c?.research_question || batch.subquestions[0]?.id || 'SQ01');
      const sqId = validSqIds.has(rawSq) ? rawSq : (batch.subquestions[0]?.id || 'SQ01');

      const verifyList = (list, defaultRel) => {
        const out = [];
        for (const ev of (Array.isArray(list) ? list : [])) {
          const src = ev?.source_id ? registry.getById(ev.source_id) : null;
          if (!src) continue;
          const passageText = String(ev.passage || '').trim().slice(0, 480);
          const check = verifyPassageAgainstSource(passageText, src);
          if (check.verified) {
            passagesVerified++;
            out.push({
              source_id: src.source_id,
              chunk_id: check.chunk_id,
              section: check.section || String(ev.section || 'Main').slice(0, 80),
              offset_start: check.offset_start,
              offset_end: check.offset_end,
              passage: passageText,
              matchType: check.matchType,
              isVerifiedQuote: Boolean(check.isVerifiedQuote),
              verified: true,
              relationship: defaultRel === 'contradicts' ? 'contradicts' : (ev.relationship === 'qualifies' ? 'qualifies' : 'supports')
            });
          } else {
            passagesRejected++;
          }
        }
        return out;
      };

      const verifiedSup = verifyList(c.evidence, 'supports');
      const verifiedCon = verifyList(c.contradicting_evidence, 'contradicts');
      if (!verifiedSup.length && !verifiedCon.length) continue;

      verifiedBatchClaims.push({
        claim: claimText,
        research_question: sqId,
        importance: ['high', 'medium', 'low'].includes(c.importance) ? c.importance : 'medium',
        qualifiers: c.qualifiers && typeof c.qualifiers === 'object' ? {
          population: String(c.qualifiers.population || '').trim().slice(0, 100),
          geography: String(c.qualifiers.geography || '').trim().slice(0, 100),
          timeframe: String(c.qualifiers.timeframe || '').trim().slice(0, 80),
          unit: String(c.qualifiers.unit || '').trim().slice(0, 60),
          method: String(c.qualifiers.method || '').trim().slice(0, 100)
        } : {},
        evidence: verifiedSup,
        contradicting_evidence: verifiedCon
      });
    }

    const merged = mergeStructuredClaims(accumulatedClaims, verifiedBatchClaims, registry);
    accumulatedClaims = Array.isArray(merged) ? merged : (Array.isArray(merged?.claims) ? merged.claims : accumulatedClaims);
    totalNewPassagesAdded += Number(merged?.newPassagesAdded || 0);
  }

  return {
    claims: accumulatedClaims,
    discoveredEntities: Array.from(discoveredEntities).slice(0, 14),
    passagesVerified,
    passagesRejected,
    newPassagesAdded: totalNewPassagesAdded
  };
}

// ============================================================================
// MULTI-WRITER REPORT SYNTHESIS ENGINE 5.0 (ARCHITECT + PARALLEL WRITERS)
// Multiple specialized Writer AIs run in parallel to DIRECTLY ANSWER the user's
// prompt using retrieved sources + user-supplied info (NEVER just summarize!).
// ============================================================================
async function planMultiWriterSections({ fullOriginalPrompt, coreSearchTopic, plan, claims, topSources, mode, deadline, signal }) {
  // Always partition into 4 strictly MECE (Mutually Exclusive, Collectively Exhaustive) specialist parts
  const desiredWriters = 4;
  const organicHeadings = Array.isArray(plan?.adaptiveReportStructure) && plan.adaptiveReportStructure.length >= 2
    ? plan.adaptiveReportStructure.slice(0, desiredWriters)
    : [];

  const attachExclusions = (sections) => sections.map((sec, idx) => {
    const others = sections
      .filter((_, oIdx) => oIdx !== idx)
      .map(o => `- "${o.heading}" (${o.writer_role}): owns ${o.prompt_deliverables}`)
      .join('\n');
    return {
      ...sec,
      forbidden_topics: sec.forbidden_topics || others
    };
  });

  const buildDeterministicBlueprint = () => {
    const fallbackHeadings = organicHeadings.length >= 4
      ? organicHeadings.slice(0, 4)
      : [
          `Part 1 — Direct Answer & Executive Verdict: ${coreSearchTopic}`,
          `Part 2 — Deep Evidence, Data, Calculations & Technical Analysis`,
          `Part 3 — Comparative Trade-Offs, Disputes, Risks & Counter-Evidence`,
          `Part 4 — Actionable Roadmap, Scenarios & Final Recommendations`
        ];
    const roles = [
      'Part 1: Executive Verdict & Direct Answer Writer',
      'Part 2: Quantitative, Technical & User-Data Analyst Writer',
      'Part 3: Comparative Trade-Offs, Risks & Counter-Evidence Writer',
      'Part 4: Decision Framework, Scenarios & Action Plan Writer'
    ];
    const deliverables = [
      'Deliver the decisive direct answer, top-line verdict, and high-level conclusions to the user prompt immediately. Do NOT put detailed tables, deep risk audits, or step-by-step action plans here.',
      'Execute ALL quantitative calculations, scorecards, data breakdowns, technical mechanisms, and structured Markdown tables using the user-supplied numbers/data combined with verified sources [S###]. Do NOT write an executive intro or final recommendations.',
      'Analyze ALL competing options, head-to-head trade-offs, disputed facts, counter-evidence, edge cases, and failure modes directly relevant to the user prompt. Do NOT repeat the verdict or quantitative tables from Parts 1–2.',
      'Deliver concrete, decision-ready recommendations, scenario playbooks, implementation steps, and resolve every remaining question or constraint from the user prompt. Do NOT repeat the analysis from Parts 1–3.'
    ];
    return attachExclusions(fallbackHeadings.map((heading, idx) => ({
      section_id: `W${idx + 1}`,
      writer_role: roles[idx],
      heading: String(heading).replace(/^#+\s*/, '').trim(),
      assigned_user_questions: [deliverables[idx]],
      prompt_deliverables: deliverables[idx],
      writing_instructions: 'Own ONLY your assigned part. Directly answer your assigned user questions using verified sources [S###] and user-supplied facts. NEVER repeat other writers\' sections and NEVER merely summarize articles.'
    })));
  };

  if (remainingMs(deadline) < 9_500 || signal?.aborted) {
    return { sections: buildDeterministicBlueprint(), mode: 'deterministic_blueprint' };
  }

  const archDeadline = Math.min(deadline - 20_000, Date.now() + 4500);
  const system = `You are the Lead Report Architect for a 4-Writer Parallel Research Team.
Your job is to create a STRICT MECE (Mutually Exclusive, Collectively Exhaustive) 4-part partition of the user's prompt so 4 parallel Specialist Writer AIs each write a COMPLETELY DIFFERENT part of the final report — with ZERO overlap and ZERO missed user question, detail, or constraint!

MANDATORY RULES:
1. EXACTLY 4 DISTINCT PARTS (W1, W2, W3, W4): Every single question, sub-question, user-provided fact, number, constraint, and deliverable in the user's prompt MUST be assigned to EXACTLY ONE writer — NEVER leave even a single user detail unassigned, and NEVER assign the same topic to two writers!
2. ZERO DUPLICATION: For each writer, explicitly list "assigned_user_questions" (what ONLY this writer owns) AND "do_not_cover" (what the other 3 writers own so this writer stays strictly in its lane).
3. ANSWER THE PROMPT — NOT SUMMARIES: Design all 4 parts to directly answer, compute, evaluate, and solve the user's prompt using retrieved sources [S###] + user-supplied info.
4. Keep headings crisp, specific, and tailored to THIS prompt.
Return strict JSON: { "sections": [{ "section_id": "W1", "writer_role": "...", "heading": "...", "assigned_user_questions": ["..."], "prompt_deliverables": "...", "do_not_cover": "...", "writing_instructions": "..." }] }`;

  const user = `USER'S FULL ORIGINAL PROMPT (EVERY SINGLE QUESTION & DETAIL MUST BE ASSIGNED TO ONE OF THE 4 WRITERS):
"""
${fullOriginalPrompt.slice(0, 7500)}
"""
CORE TOPIC: "${coreSearchTopic}"
${organicHeadings.length ? `PLANNED ORGANIC OUTLINE:\n${organicHeadings.map((h, i) => `${i + 1}. ${h}`).join('\n')}` : ''}
AVAILABLE VERIFIED CLAIMS: ${claims.length} | AVAILABLE SOURCES: ${topSources.length}
Return EXACTLY 4 mutually exclusive, collectively exhaustive writer assignments in strict JSON.`;

  const arch = await callModelJson({ system, user, deadline: archDeadline, signal, temperature: 0.12, maxTokens: 2200 });
  const rawSections = Array.isArray(arch?.sections) ? arch.sections : [];
  const cleanSections = rawSections
    .map((s, idx) => {
      const heading = String(s?.heading || '').replace(/^#+\s*/, '').trim().slice(0, 130);
      if (!heading || heading.length < 3) return null;
      const assignedQs = Array.isArray(s?.assigned_user_questions)
        ? s.assigned_user_questions.map(x => String(x || '').trim()).filter(Boolean).slice(0, 8)
        : [];
      return {
        section_id: `W${idx + 1}`,
        writer_role: String(s?.writer_role || `Part ${idx + 1} Specialist Writer`).trim().slice(0, 90),
        heading,
        assigned_user_questions: assignedQs,
        prompt_deliverables: String(s?.prompt_deliverables || assignedQs.join('; ') || 'Answer this exclusive part of the user prompt directly.').trim().slice(0, 500),
        forbidden_topics: String(s?.do_not_cover || '').trim().slice(0, 500),
        writing_instructions: String(s?.writing_instructions || 'Directly answer ONLY your assigned part using verified sources [S###] and user-provided facts.').trim().slice(0, 450)
      };
    })
    .filter(Boolean)
    .slice(0, desiredWriters);

  if (cleanSections.length === desiredWriters) {
    return { sections: attachExclusions(cleanSections), mode: 'llm_architect_mece4' };
  }
  return { sections: buildDeterministicBlueprint(), mode: 'deterministic_blueprint' };
}

// Deterministic duplicate-section/paragraph scrubber + Optional Lead Editor Completeness Verification
async function integrateAndVerifyCombinedReport({ assembledReport, sectionsPlan, fullOriginalPrompt, claimsBlock, sourceList, deadline, signal }) {
  // Step 1: Deterministic deduplication of accidentally repeated headings or identical paragraphs across writers
  const seenParagraphs = new Set();
  const seenHeadings = new Set();
  const dedupedBlocks = [];
  for (const rawBlock of String(assembledReport || '').split(/\n{2,}/)) {
    const block = rawBlock.trim();
    if (!block) continue;
    if (/^#{2,3}\s+/.test(block)) {
      const hKey = block.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (seenHeadings.has(hKey)) continue;
      seenHeadings.add(hKey);
      dedupedBlocks.push(block);
      continue;
    }
    const pKey = block.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (pKey.length > 60 && seenParagraphs.has(pKey)) continue;
    if (pKey.length > 60) seenParagraphs.add(pKey);
    dedupedBlocks.push(block);
  }
  let combined = dedupedBlocks.join('\n\n').trim();

  // Step 2: Lead Editor Completeness Audit (checks that ZERO user questions/info were left behind!)
  if (remainingMs(deadline) < 6500 || signal?.aborted) {
    return { report: combined, editorVerified: false, gapsPatched: 0 };
  }

  const editorDeadline = Math.min(deadline, Date.now() + 7500);
  const editorSys = `You are the Lead Editor & Completeness Auditor for a 4-Writer Research Team.
Compare the COMBINED 4-PART REPORT against EVERY SINGLE question, constraint, user-supplied data point, calculation, and deliverable in the USER'S ORIGINAL PROMPT.
Return strict JSON:
{
  "all_user_questions_answered": true|false,
  "missed_items": ["Exact question or user detail that was missed or only superficially touched"],
  "patch_markdown": "If missed_items is non-empty, write a crisp, authoritative Markdown section (starting with ### Additional Verified Details & Unanswered Points) that directly answers ONLY the missed items using the verified sources [S###] and user data. If nothing was missed, return an empty string."
}`;
  const editorUser = `USER'S FULL ORIGINAL PROMPT:
"""
${fullOriginalPrompt.slice(0, 6000)}
"""

COMBINED 4-PART REPORT (WRITTEN BY 4 PARALLEL WRITERS):
${combined.slice(0, 12000)}

VALID SOURCE REGISTRY (cite only these IDs):
${sourceList.slice(0, 3500)}`;

  const check = await callModelJson({ system: editorSys, user: editorUser, deadline: editorDeadline, signal, temperature: 0.1, maxTokens: 2048, keyOffset: 4 });
  const missed = Array.isArray(check?.missed_items) ? check.missed_items.filter(Boolean) : [];
  const patchMd = String(check?.patch_markdown || '').trim();
  if (missed.length > 0 && patchMd.length > 40) {
    combined = `${combined}\n\n${patchMd}`;
    return { report: combined, editorVerified: true, gapsPatched: missed.length };
  }
  return { report: combined, editorVerified: Boolean(check), gapsPatched: 0 };
}

function cleanWriterSectionOutput(text, expectedHeading) {
  let out = String(text || '').trim();
  out = out.replace(/^```(?:markdown|md)?\s*/i, '').replace(/\s*```$/i, '').trim();
  if (!out) return '';
  if (!/^##\s+/.test(out)) {
    out = `## ${expectedHeading}\n\n${out}`;
  }
  return out;
}

async function synthesizeVerifiedReport({ rawUserPrompt, coreSearchTopic, classification, plan, sources, claims, coverageMatrix, gaps, mode = 'standard', logEvent = null, deadline, signal }) {
  const topSources = sources.slice(0, 60);
  const claimsBlock = claims.map(c => {
    const qParts = Object.entries(c.qualifiers || {}).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join(', ');
    const sup = (c.evidence || []).map(e =>
      `[${e.source_id}] (${e.relationship}, ${e.matchType || 'verified'}${e.isVerifiedQuote ? ', EXACT_QUOTE' : ', PARAPHRASE_ONLY'}): "${e.passage.slice(0, 220)}"`
    ).join(' | ');
    const con = (c.contradicting_evidence || []).map(e =>
      `[${e.source_id}] (contradicts, ${e.matchType || 'verified'}): "${e.passage.slice(0, 200)}"`
    ).join(' | ');
    return `- ${c.claim_id} [${c.status.toUpperCase()} | ${c.importance} | ${c.research_question}${qParts ? ` | ${qParts}` : ''}]: ${c.claim}\n  Support: ${sup || 'None'}${con ? `\n  Contradictions: ${con}` : ''}`;
  }).join('\n');

  const sourceList = topSources.map(s =>
    `[${s.source_id}] ${s.title} (${s.domain}, doc_type=${s.documentType}, extraction=${s.extractionStatus}, date=${s.publishedDate || 'n/a'}) — ${s.originalUrl}`
  ).join('\n');

  const intentProfile = plan?.intentProfile || analyzeQueryIntentProfile(rawUserPrompt || coreSearchTopic, classification);
  const adaptiveOutline = Array.isArray(plan?.adaptiveReportStructure) && plan.adaptiveReportStructure.length
    ? plan.adaptiveReportStructure.map((h, i) => `${i + 1}. ${h}`).join('\n')
    : '';

  const excerptCandidates = sources
    .filter(s => s.extractionStatus === 'full' || s.extractionStatus === 'partial' || (s.snippet && s.snippet.length >= 70))
    .sort((a, b) => {
      const rankStatus = (s) => (s.extractionStatus === 'full' ? 3 : s.extractionStatus === 'partial' ? 2 : 1);
      const diff = rankStatus(b) - rankStatus(a);
      if (diff !== 0) return diff;
      return Number(b.compositeScore || 0) - Number(a.compositeScore || 0);
    })
    .slice(0, 24);
  const topExcerpts = excerptCandidates
    .map(s => `[${s.source_id}] ${s.title} (${s.domain}, ${s.publishedDate || 'date n/a'}):\n${(s.fullText || s.snippet || '').slice(0, 550)}`)
    .join('\n\n');

  const fullOriginalPrompt = String(rawUserPrompt || coreSearchTopic).slice(0, 14000);

  // ==========================================================================
  // TIER 1: MULTI-WRITER PARALLEL REPORT SYNTHESIS (3-5 Specialist Writer AIs)
  // ==========================================================================
  const writerTeamMeta = {
    enabled: true,
    architectMode: 'skipped',
    plannedWriters: 0,
    succeededWriters: 0,
    roles: []
  };

  const writersDeadline = Math.min(deadline - 10_500, Date.now() + 24_000);
  const geminiKeyCount = getGeminiKeys().length;
  const groqKeyCount = getGroqKeys().length;

  if (remainingMs(writersDeadline) >= 5500 && !signal?.aborted) {
    const blueprint = await planMultiWriterSections({
      fullOriginalPrompt,
      coreSearchTopic,
      plan,
      claims,
      topSources,
      mode,
      deadline,
      signal
    });
    const sectionsPlan = blueprint.sections || [];
    writerTeamMeta.architectMode = blueprint.mode;
    writerTeamMeta.plannedWriters = sectionsPlan.length;
    writerTeamMeta.roles = sectionsPlan.map(s => `${s.writer_role}: ${s.heading}`);

    if (typeof logEvent === 'function' && sectionsPlan.length) {
      logEvent(
        PIPELINE_STAGES_10[8],
        `Dispatching ${sectionsPlan.length} specialist report writers`,
        `Coordinating ${sectionsPlan.length} parallel AI writers to answer every part of your prompt directly using ${sources.length} verified sources...`,
        'running',
        { writerRoles: writerTeamMeta.roles }
      );
    }

    const otherHeadingsList = sectionsPlan.map((s, i) => `${i + 1}. ## ${s.heading} (${s.writer_role})`).join('\n');

    const writeSection = async (sec, idx) => {
      if (idx > 0) await sleepMs(idx * 120);
      if (remainingMs(writersDeadline) < 2500 || signal?.aborted) return null;

      const secTokens = new Set(`${sec.heading} ${sec.prompt_deliverables} ${sec.writing_instructions}`.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length > 3));
      const rankedExcerpts = [...excerptCandidates]
        .sort((a, b) => {
          const scoreText = (s) => {
            const hay = `${s.title || ''} ${(s.fullText || s.snippet || '').slice(0, 500)}`.toLowerCase();
            let hits = 0;
            for (const t of secTokens) if (hay.includes(t)) hits++;
            return hits * 10 + (s.extractionStatus === 'full' ? 3 : 1);
          };
          return scoreText(b) - scoreText(a);
        })
        .slice(0, 14)
        .map(s => `[${s.source_id}] ${s.title} (${s.domain}, ${s.publishedDate || 'date n/a'}):\n${(s.fullText || s.snippet || '').slice(0, 520)}`)
        .join('\n\n');

      const otherWritersExclusion = sectionsPlan
        .filter((_, oIdx) => oIdx !== idx)
        .map(o => `- DO NOT COVER "${o.heading}" (${o.writer_role}): ${o.prompt_deliverables}`)
        .join('\n');
      const assignedQBlock = Array.isArray(sec.assigned_user_questions) && sec.assigned_user_questions.length
        ? sec.assigned_user_questions.map((q, qI) => `${qI + 1}. ${q}`).join('\n')
        : sec.prompt_deliverables;

      const writerSystem = `You are Specialist Writer ${idx + 1} of ${sectionsPlan.length} (${sec.writer_role}) on the ArixAI Multi-Writer Research Team.
YOUR #1 MANDATE: Write ONLY Part ${idx + 1} of the report — DIRECTLY AND COMPLETELY ANSWERING YOUR EXCLUSIVELY ASSIGNED PART of the user's prompt using BOTH the user's supplied data/constraints AND the verified web sources [S###] below.

STRICT RULES — NEVER VIOLATE:
1. STRICT NON-OVERLAP (ZERO DUPLICATION WITH OTHER 3 WRITERS): The other 3 writers are writing completely different parts in parallel. You MUST stay 100% inside your assigned scope and MUST NOT write intros, conclusions, tables, or paragraphs covering topics listed under DO NOT COVER below.
2. COMPLETE COVERAGE OF YOUR ASSIGNED PART: Do NOT skip or gloss over even a single assigned user question, number, constraint, or deliverable.
3. ANSWER THE PROMPT — NEVER JUST SUMMARIZE SOURCES: Do NOT write "Source S001 says X; Source S002 notes Y." Instead, directly solve your assigned user questions, render clear verdicts, perform requested calculations/tables/comparisons/audits/models, and weave [S###] citations inline to back up every external fact.
4. BEGIN IMMEDIATELY WITH "## ${sec.heading}": Write ONLY this section (no meta-commentary about being a writer, no generic opening or closing recap unless you are Part 1 or Part 4 respectively).
5. STRICT CITATION & QUOTE DISCIPLINE: Cite retrieved sources inline using exact registry IDs like [S001], [S004]. Never invent a source ID or URL. Only use double quotes ("...") for exact verbatim substrings from an EXACT_QUOTE passage below.
6. CRISP EXECUTIVE FORMATTING: Use clean ### subheadings, Markdown tables where structured comparisons/numbers help, and LaTeX math ($...$ / $$...$$) for formulas.`;

      const writerUser = `=== USER'S EXACT ORIGINAL PROMPT (FULL CONTEXT) ===
"""
${fullOriginalPrompt.slice(0, 4800)}
"""

=== YOUR EXCLUSIVE PART (${sec.section_id} — ${sec.writer_role}) ===
HEADING: ## ${sec.heading}
QUESTIONS & DELIVERABLES EXCLUSIVELY ASSIGNED TO YOU (ANSWER EVERY SINGLE ONE COMPLETELY):
${assignedQBlock}
WRITING INSTRUCTIONS: ${sec.writing_instructions}

=== STRICT DO-NOT-COVER EXCLUSIONS (OWNED BY THE OTHER 3 WRITERS — NEVER REPEAT THESE!) ===
${otherWritersExclusion}${sec.forbidden_topics ? `\nAdditional exclusions: ${sec.forbidden_topics}` : ''}

VERIFIED CLAIMS (${claims.length}):
${claimsBlock.slice(0, 3200) || 'Synthesize directly from the verified source excerpts below and the user-provided facts in the prompt.'}

MOST RELEVANT SOURCE EXCERPTS FOR YOUR SECTION:
${rankedExcerpts.slice(0, 4200) || topExcerpts.slice(0, 3600)}

UNRESOLVED EVIDENCE GAPS (flag honestly if relevant to your section):
${gaps.slice(0, 4).map(g => `- ${g.description}`).join('\n') || 'None recorded.'}

SOURCE REGISTRY (valid IDs only):
${sourceList.slice(0, 2200)}`;

      const preferGroqForWriter = groqKeyCount > 0 && (geminiKeyCount === 0 || (geminiKeyCount <= 2 && idx >= 2));
      let sectionText = await callModelText({
        system: writerSystem,
        user: writerUser,
        deadline: writersDeadline,
        signal,
        temperature: 0.22,
        maxTokens: 2400,
        keyOffset: idx,
        preferGroq: preferGroqForWriter,
        perAttemptMs: 9500
      });

      if (!sectionText && remainingMs(writersDeadline) > 3500 && !signal?.aborted) {
        const compactWriterUser = `USER PROMPT:\n${fullOriginalPrompt.slice(0, 3200)}\n\nWRITE ONLY SECTION: ## ${sec.heading}\nGOAL: ${sec.prompt_deliverables}\nDirectly answer the user's prompt using the sources below (do NOT just summarize sources). Cite [S###].\n\nSOURCES:\n${rankedExcerpts.slice(0, 2800)}`;
        sectionText = await callModelText({
          system: writerSystem,
          user: compactWriterUser,
          deadline: writersDeadline,
          signal,
          temperature: 0.2,
          maxTokens: 2000,
          keyOffset: idx + 2,
          preferGroq: !preferGroqForWriter && groqKeyCount > 0,
          perAttemptMs: 7500
        });
      }

      return sectionText ? cleanWriterSectionOutput(sectionText, sec.heading) : null;
    };

    const sectionDrafts = await Promise.all(sectionsPlan.map((sec, idx) => writeSection(sec, idx)));
    const completedSections = sectionDrafts.filter(Boolean);
    writerTeamMeta.succeededWriters = completedSections.length;

    if (completedSections.length >= Math.max(2, Math.ceil(sectionsPlan.length / 2))) {
      const rawAssembled = completedSections.join('\n\n').trim();
      if (rawAssembled.length >= 250) {
        const integrated = await integrateAndVerifyCombinedReport({
          assembledReport: rawAssembled,
          sectionsPlan,
          fullOriginalPrompt,
          claimsBlock,
          sourceList,
          deadline: Math.min(deadline, Date.now() + 6000),
          signal
        });
        writerTeamMeta.editorVerified = integrated.editorVerified;
        writerTeamMeta.gapsPatched = integrated.gapsPatched;
        if (typeof logEvent === 'function') {
          logEvent(
            PIPELINE_STAGES_10[8],
            `Combined report complete (${completedSections.length} distinct writers)`,
            `Assembled and verified ${completedSections.length}/${sectionsPlan.length} non-overlapping parallel AI writers covering every user question${integrated.gapsPatched ? ` (+${integrated.gapsPatched} gap-fill detail integrated)` : ''}.`,
            'done',
            { writerTeam: writerTeamMeta }
          );
        }
        return { report: integrated.report, writerTeam: writerTeamMeta };
      }
    }
  }

  // Fallback Tier 1B: Single cohesive writer pass (if parallel multi-writer had insufficient budget or < half succeeded)
  const system = `You are ArixAI Research Report Writer.
Your #1 job is to DIRECTLY, COMPLETELY, AND RIGOROUSLY ANSWER THE USER'S ORIGINAL PROMPT using BOTH the user's supplied data/constraints AND the verified web sources provided below.

CRITICAL RULES — NEVER VIOLATE:
1. ANSWER THE USER'S PROMPT DIRECTLY (NEVER JUST SUMMARIZE SOURCES): Do NOT write a generic summary of retrieved articles or a shallow list of source facts. Treat the USER'S ORIGINAL PROMPT as your exact assignment: execute every deliverable, calculation, audit, table, comparison, probability model, and verdict the user asked for.
2. USE USER-SUPPLIED DATA + RETRIEVED SOURCES TOGETHER: If the user gave personal data, scorecards, numbers, constraints, or specific disputed items, work through EVERY SINGLE ONE step-by-step and combine them with the retrieved web evidence [S###]. Where web sources do not yet confirm a specific sub-item, state clearly what is verified vs. unverified while still completing all user-requested math, scenario modeling, and structured analysis.
3. DIRECT ANSWER FIRST (ZERO META-FILLER): Open immediately with the decisive answer/verdict and key findings. Never say "This report investigates..." or mention software version numbers.
4. FULLY ADAPTIVE STRUCTURE: Organize headings and tables strictly around the user's requested deliverables — never force generic academic headings onto the report.
5. STRICT CITATION DISCIPLINE: Cite retrieved web sources inline using exact registry IDs such as [S001], [S004]. Never invent a source ID or URL.
6. STRICT QUOTE DISCIPLINE: Only place text in double quotes ("...") if it appears verbatim in an EXACT_QUOTE passage below, immediately followed by its [S###] citation.
7. FORMAL PREMIUM FORMATTING: Use clean Markdown ## and ### headings, crisp Markdown tables for structured comparisons/audits/scorecards, and LaTeX math ($...$ inline, $$...$$ block) when formulas help.`;

  const userTier1 = `=== USER'S EXACT ORIGINAL PROMPT (YOU MUST DIRECTLY ANSWER EVERY PART OF THIS) ===
"""
${fullOriginalPrompt}
"""

CORE TOPIC: "${coreSearchTopic}"
RESEARCH APPROACH: ${intentProfile.intentLabel}
${adaptiveOutline ? `SUGGESTED ORGANIC OUTLINE (adapt freely to answer every user deliverable):\n${adaptiveOutline}` : ''}
DOMAIN: ${classification.domain} | SCOPE: ${plan.scope}

VERIFIED CLAIMS (${claims.length}):
${claimsBlock || 'Synthesize directly from the verified source excerpts below and the user-provided data in the prompt.'}

${topExcerpts ? `VERIFIED SOURCE EXCERPTS (TOP ${excerptCandidates.length} SOURCES):\n${topExcerpts}\n` : ''}
UNRESOLVED EVIDENCE GAPS:
${gaps.slice(0, 10).map(g => `- ${g.description}`).join('\n') || 'None recorded.'}

SOURCE REGISTRY (${topSources.length} shown of ${sources.length} unique discovered):
${sourceList}`;

  let report = await callModelText({ system, user: userTier1, deadline, signal, temperature: 0.22, maxTokens: 8192 });
  if (report) return { report, writerTeam: { ...writerTeamMeta, succeededWriters: 1, fallbackSingleWriter: true } };

  // Tier 2: Compact high-signal retry (strictly clamped to remaining invocation budget so Vercel NEVER kills stream)
  if (!signal?.aborted && remainingMs(deadline) >= 4000) {
    const compactRetryDeadline = deadline;
    const compactExcerpts = excerptCandidates.slice(0, 12)
      .map(s => `[${s.source_id}] ${s.title} (${s.domain}): ${(s.fullText || s.snippet || '').slice(0, 320)}`)
      .join('\n\n');
    const compactClaims = claims.slice(0, 18)
      .map(c => `- ${c.claim} ${(c.evidence || []).map(e => `[${e.source_id}]`).join(' ')}`)
      .join('\n');
    const userTier2 = `=== USER'S EXACT ORIGINAL PROMPT (ANSWER EVERY DELIVERABLE DIRECTLY) ===
"""
${String(rawUserPrompt || coreSearchTopic).slice(0, 10000)}
"""

VERIFIED FINDINGS:
${compactClaims || 'Use the verified source excerpts below and the user-supplied data.'}

TOP VERIFIED SOURCE EXCERPTS:
${compactExcerpts || topSources.slice(0, 10).map(s => `[${s.source_id}] ${s.title} (${s.domain}) — ${(s.snippet || '').slice(0, 200)}`).join('\n')}`;
    report = await callModelText({ system, user: userTier2, deadline: compactRetryDeadline, signal, temperature: 0.2, maxTokens: 4096 });
    if (report) return { report, writerTeam: { ...writerTeamMeta, succeededWriters: 1, fallbackSingleWriter: true } };
  }

  // Tier 3: Ultra-focused failsafe retry (strictly clamped to remaining invocation budget)
  if (!signal?.aborted && remainingMs(deadline) >= 3000) {
    const emergencyDeadline = deadline;
    const userTier3 = `Answer the following user prompt directly, thoroughly, and analytically using the user's supplied facts and the retrieved source snippets below. Cite source IDs like [S001] where relevant.

USER PROMPT:
${String(rawUserPrompt || coreSearchTopic).slice(0, 7500)}

RETRIEVED SOURCES:
${topSources.slice(0, 10).map(s => `[${s.source_id}] ${s.title} (${s.domain}): ${(s.snippet || '').slice(0, 220)}`).join('\n')}`;
    report = await callModelText({ system: 'You are ArixAI Research Report Writer. Answer the user prompt directly, thoroughly, and accurately using the provided data and sources.', user: userTier3, deadline: emergencyDeadline, signal, temperature: 0.2, maxTokens: 3200 });
    if (report) return { report, writerTeam: { ...writerTeamMeta, succeededWriters: 1, fallbackSingleWriter: true } };
  }

  // Tier 4: Cross-Provider Cooldown-Bypass Emergency Synthesis (never fail silently due to earlier 429 cooldowns)
  if (!signal?.aborted && remainingMs(deadline) >= 2200) {
    const emergencyUser = `Answer the user's prompt directly, thoroughly, and structurally using the retrieved sources [S###] below. Organize into clear ## sections covering every angle of the prompt.

USER PROMPT:
${String(rawUserPrompt || coreSearchTopic).slice(0, 4500)}

TOP VERIFIED SOURCES:
${topSources.slice(0, 14).map(s => `[${s.source_id}] ${s.title} (${s.domain}): ${(s.snippet || '').slice(0, 180)}`).join('\n')}`;
    report = await callModelText({
      system: 'You are ArixAI Research Report Writer. Write a clear, comprehensive, well-structured Markdown report that directly answers the user prompt using the cited [S###] sources.',
      user: emergencyUser,
      deadline,
      signal,
      temperature: 0.2,
      maxTokens: 2800,
      preferGroq: groqKeyCount > 0,
      ignoreRateLimitCooldown: true,
      perAttemptMs: 6500
    });
    if (report) return { report, writerTeam: { ...writerTeamMeta, succeededWriters: 1, fallbackEmergencyBypass: true } };
  }

  // Deterministic zero-hallucination fallback (only if every LLM provider/key is completely unreachable)
  const findings = claims.slice(0, 18).map(c =>
    `- **${c.claim}** (${c.status.replace(/_/g, ' ')}) ${(c.evidence || []).map(e => `[${e.source_id}]`).join(' ')}`
  ).join('\n');
  const conflicts = claims.filter(c => c.status === 'contested').map(c =>
    `- **${c.claim}**: Supported by ${(c.evidence || []).map(e => `[${e.source_id}]`).join(', ')}; challenged by ${(c.contradicting_evidence || []).map(e => `[${e.source_id}]`).join(', ')}.`
  ).join('\n');
  const topSourceBullets = topSources.slice(0, 15).map(s =>
    `- [${s.source_id}] **${s.title}** (${s.domain}, ${s.extractionStatus.replace(/_/g, ' ')}) — ${(s.snippet || '').slice(0, 220)}`
  ).join('\n');
  const sections = [
    `## Direct Research Findings: ${coreSearchTopic}\n\n*Note: The live report-synthesis model was temporarily unavailable; below is the structured evidence compiled from ${sources.length} verified sources for your prompt.*\n\n${findings || topSourceBullets || 'Retrieved sources are cataloged in the Source Library for direct inspection.'}`
  ];
  if (findings && topSourceBullets) {
    sections.push(`## Key Retrieved Sources\n\n${topSourceBullets}`);
  }
  if (conflicts) {
    sections.push(`## Disagreements & Counter-Evidence\n\n${conflicts}`);
  }
  if (gaps.length) {
    sections.push(`## Open Questions & Evidence Gaps\n\n${gaps.slice(0, 10).map(g => `- ${g.description}`).join('\n')}`);
  }
  return { report: sections.join('\n\n'), writerTeam: { ...writerTeamMeta, succeededWriters: 0, deterministicFallback: true } };
}

// ============================================================================
// AUDIT B — SEMANTIC VERIFICATION ENGINE
// ============================================================================
async function runSemanticAudit({ query, report, claims, sources, gaps, deadline, signal }) {
  if (remainingMs(deadline) < 1800 || signal?.aborted) {
    return {
      status: 'NOT_RUN',
      executed: false,
      issues: [],
      summary: 'Semantic verification did not run before the step time limit expired (Audit A and Audit C still apply).'
    };
  }

  const payload = buildSemanticAuditPayload({ query, report, claims, sources, gaps });
  const system = `You are ArixAI Research Independent Semantic Verifier (Audit B). Compare the report against the original supporting passages, contradicting passages, source metadata, dates, and unresolved gaps. Check for: exaggeration, misleading comparisons, incorrect calculations, unsupported inference, hidden contradictory evidence, misrepresented findings, outdated claims, and unsupported citations. Return strict JSON.`;

  const user = `RESEARCH TOPIC: "${payload.query}"

CLAIMS WITH ORIGINAL SUPPORTING & CONTRADICTING PASSAGES:
${payload.detailedClaims || 'None'}

UNRESOLVED RESEARCH GAPS:
${payload.gapsBlock}

REPORT TO AUDIT:
${payload.reportExcerpt}

Return JSON:
{
  "status": "PASSED|WARNINGS|FAILED",
  "issues": [{ "severity": "critical|warning", "type": "exaggeration|misleading_comparison|incorrect_calculation|unsupported_inference|hidden_contradiction|misrepresented_finding|outdated_claim|unsupported_citation", "detail": "..." }],
  "summary": "Clear 1-sentence verdict in plain English"
}`;

  const res = await callModelJson({ system, user, deadline, signal, temperature: 0.05, maxTokens: 2048 });
  if (!res || !['PASSED', 'WARNINGS', 'FAILED'].includes(res.status)) {
    return {
      status: 'NOT_RUN',
      executed: false,
      issues: [],
      summary: 'Semantic verification model unavailable; explicitly marked NOT_RUN.'
    };
  }
  return {
    status: res.status,
    executed: true,
    issues: Array.isArray(res.issues) ? res.issues.slice(0, 15) : [],
    summary: String(res.summary || 'Semantic audit completed.')
  };
}

// ============================================================================
// CENTRAL ORACLE 11.0 10-STAGE DURABLE PIPELINE
// ============================================================================
function serializeSourcesForCheckpoint(sources, includeBoundedFullText = true) {
  return sources.map(s => ({
    source_id: s.source_id,
    originalUrl: s.originalUrl,
    canonicalUrl: s.canonicalUrl,
    domain: s.domain,
    favicon: s.favicon,
    title: s.title,
    snippet: s.snippet,
    publishedDate: s.publishedDate,
    sourceType: s.sourceType,
    documentType: s.documentType,
    isPrimary: s.isPrimary,
    score: s.score,
    credibilityScore: s.score?.credibilityScore ?? 0,
    relevanceScore: s.score?.relevanceScore ?? 0,
    independenceScore: s.score?.independenceScore ?? 0,
    discoveryBreadth: s.discoveryBreadth ?? (s.discoveredByQueries?.length || 1),
    discoveredByQueries: s.discoveredByQueries,
    discoveredDimensions: s.discoveredDimensions,
    targetSubquestions: s.targetSubquestions,
    waves: s.waves,
    extractionStatus: s.extractionStatus,
    extractionConfidence: s.extractionConfidence,
    contentHash: s.contentHash,
    documentStoreKey: s.documentStoreKey || s.contentHash || null,
    fullTextCharLength: s.fullTextCharLength || (s.fullText || '').length,
    chunkCount: s.chunkCount || (s.chunks || []).length,
    fullText: includeBoundedFullText ? (s.fullText || '').slice(0, 24000) : '',
    chunks: includeBoundedFullText ? (s.chunks || []).slice(0, 24) : [],
    references: (s.references || []).slice(0, 8),
    independentRootId: s.independentRootId,
    syndicatedFromId: s.syndicatedFromId,
    dependentChildren: s.dependentChildren,
    dependenceSignals: s.dependenceSignals || []
  }));
}

// Ultra-compact stateless checkpoint payload (< 100 KB) sent to client so multi-step durable continuation
// works 100% reliably across Vercel serverless cold starts EVEN WITHOUT Upstash Redis!
function buildCompactClientCheckpoint(checkpoint, includeExcerptsForSynthesis = false) {
  if (!checkpoint) return null;
  const rawSources = Array.isArray(checkpoint.sources) ? checkpoint.sources : [];
  const compactSources = rawSources.slice(0, includeExcerptsForSynthesis ? 70 : 100).map((s, idx) => ({
    source_id: s.source_id,
    originalUrl: s.originalUrl,
    canonicalUrl: s.canonicalUrl,
    domain: s.domain,
    favicon: s.favicon,
    title: String(s.title || '').slice(0, 180),
    snippet: String(s.snippet || '').slice(0, 280),
    publishedDate: s.publishedDate || null,
    sourceType: s.sourceType,
    documentType: s.documentType,
    isPrimary: Boolean(s.isPrimary),
    score: s.score,
    credibilityScore: s.credibilityScore ?? s.score?.credibilityScore ?? 0,
    relevanceScore: s.relevanceScore ?? s.score?.relevanceScore ?? 0,
    independenceScore: s.independenceScore ?? s.score?.independenceScore ?? 0,
    discoveryBreadth: s.discoveryBreadth ?? 1,
    discoveredByQueries: (s.discoveredByQueries || []).slice(0, 4),
    discoveredDimensions: (s.discoveredDimensions || []).slice(0, 4),
    targetSubquestions: (s.targetSubquestions || []).slice(0, 4),
    waves: (s.waves || []).slice(0, 4),
    extractionStatus: s.extractionStatus || 'pending',
    extractionConfidence: s.extractionConfidence || 0,
    contentHash: s.contentHash || null,
    documentStoreKey: s.documentStoreKey || null,
    fullTextCharLength: s.fullTextCharLength || 0,
    chunkCount: s.chunkCount || 0,
    fullText: (includeExcerptsForSynthesis && idx < 18) ? String(s.fullText || '').slice(0, 1500) : '',
    chunks: [],
    references: [],
    independentRootId: s.independentRootId || null,
    syndicatedFromId: s.syndicatedFromId || null
  }));
  const compactQueries = (Array.isArray(checkpoint.allQueries) ? checkpoint.allQueries : []).map(q => ({
    query_id: q.query_id,
    exact_query: q.exact_query,
    search_string: q.exact_query,
    category: q.category,
    query_class: q.query_class,
    subquestion_id: q.subquestion_id,
    preset_source: q.preset_source,
    preset_label: q.preset_label,
    wave: q.wave,
    priority: q.priority,
    priority_score: q.priority_score,
    status: q.status,
    execution_status: q.execution_status || q.status,
    results_returned: q.results_returned || 0,
    valid_urls: q.valid_urls || 0,
    sources_discovered: q.sources_discovered || 0,
    new_unique_sources: q.new_unique_sources || 0,
    duplicates: q.duplicates || 0,
    yield_score: q.yield_score || 0,
    failure_reason: q.failure_reason || null
  }));
  const compactPlan = checkpoint.plan ? {
    scope: checkpoint.plan.scope,
    intentProfile: checkpoint.plan.intentProfile,
    liveQueryPresets: (checkpoint.plan.liveQueryPresets || []).slice(0, 10),
    adaptiveReportStructure: checkpoint.plan.adaptiveReportStructure || [],
    subquestions: checkpoint.plan.subquestions || [],
    plannerMode: checkpoint.plan.plannerMode,
    semanticReview: checkpoint.plan.semanticReview || null
  } : null;
  return {
    stage: checkpoint.stage || 'discovery',
    stepCount: checkpoint.stepCount || 1,
    globalElapsedMs: checkpoint.globalElapsedMs || 0,
    coreSearchTopic: checkpoint.coreSearchTopic || '',
    plan: compactPlan,
    allQueries: compactQueries,
    sources: compactSources,
    claims: Array.isArray(checkpoint.claims) ? checkpoint.claims.slice(0, 45) : [],
    gaps: Array.isArray(checkpoint.gaps) ? checkpoint.gaps.slice(0, 16) : [],
    rounds: Array.isArray(checkpoint.rounds) ? checkpoint.rounds : [],
    discoveredEntities: Array.isArray(checkpoint.discoveredEntities) ? checkpoint.discoveredEntities.slice(0, 20) : [],
    totalPassagesVerified: checkpoint.totalPassagesVerified || 0,
    totalPassagesRejected: checkpoint.totalPassagesRejected || 0,
    totalPagesFetched: checkpoint.totalPagesFetched || 0,
    totalFilteredJunk: checkpoint.totalFilteredJunk || 0,
    stoppedReason: checkpoint.stoppedReason || 'checkpointed'
  };
}

async function executeOraclePipeline({ job, previousDossier, continuationAction, continuationInstruction, resumeCheckpoint, send, signal }) {
  const stepStartMs = Date.now();
  const budget = getResearchBudget(job.mode, job.originalQuery);
  // HARD UNBREAKABLE VERCEL CEILING: 44s max per serverless invocation (16s safety margin before Vercel 60s SIGKILL!)
  const HARD_STEP_DEADLINE = stepStartMs + 44_000;
  const stepDeadline = Math.min(stepStartMs + budget.stepDeadlineMs, HARD_STEP_DEADLINE);
  // Protected synthesis reserve: discovery/extraction MUST yield before this cutoff so synthesis NEVER starves!
  const workCutoff = stepDeadline - Math.min(budget.synthesisReserveMs, Math.floor((stepDeadline - stepStartMs) * 0.42));

  const logEvent = (stage, phaseLabel, message, status = 'info', data = null) => {
    const ev = { ts: new Date().toISOString(), stage, phaseLabel, status, message, ...(data ? { data } : {}) };
    job.stage = stage;
    job.events.push(ev);
    send({ log: message, phaseLabel, stage, status, event: ev });
  };

  // Stage 1: Topic Decomposition & Core Search Topic Distillation
  const coreSearchTopic = resumeCheckpoint?.coreSearchTopic || extractCoreSearchTopic(job.originalQuery);
  job.coreSearchTopic = coreSearchTopic;
  const classification = classifyResearchTopic(job.originalQuery);

  const registry = new SourceRegistry(job.originalQuery, classification, { maxDiscoveryPool: budget.maxDiscoveryPool });
  let plan = resumeCheckpoint?.plan || null;
  let allQueries = resumeCheckpoint?.allQueries || [];
  let claims = resumeCheckpoint?.claims || [];
  let gaps = resumeCheckpoint?.gaps || [];
  let rounds = resumeCheckpoint?.rounds || [];
  let totalPassagesVerified = resumeCheckpoint?.totalPassagesVerified || 0;
  let totalPassagesRejected = resumeCheckpoint?.totalPassagesRejected || 0;
  let totalPagesFetched = resumeCheckpoint?.totalPagesFetched || 0;
  let totalFilteredJunk = resumeCheckpoint?.totalFilteredJunk || 0;
  const allDiscoveredEntities = new Set(resumeCheckpoint?.discoveredEntities || classification.entities || []);
  let stoppedReason = resumeCheckpoint?.stoppedReason || 'completed';
  const stepCount = (resumeCheckpoint?.stepCount || 0) + 1;
  const globalElapsedBeforeStep = resumeCheckpoint?.globalElapsedMs || 0;

  if (resumeCheckpoint?.sources?.length) {
    registry.rehydrateFromDossier({ sources: resumeCheckpoint.sources });
    // Hydrate full documents from DocumentStore
    for (const s of registry.getAll()) {
      if (s.documentStoreKey) {
        const stored = await loadDocumentFromStore(s.documentStoreKey);
        if (stored) {
          s.fullText = stored.fullText;
          s.chunks = stored.chunks;
          s.fullTextCharLength = stored.charLength;
          s.chunkCount = stored.chunks.length;
        }
      }
    }
    logEvent(
      PIPELINE_STAGES_10[0],
      `Continuing step ${stepCount}`,
      `Resuming your investigation on "${coreSearchTopic}" with ${registry.getAll().length} sources and ${claims.length} verified findings.`,
      'done'
    );
  } else {
    logEvent(
      PIPELINE_STAGES_10[0],
      'Understanding your topic',
      `Starting ${budget.mode} research on "${coreSearchTopic}" across ${classification.activeDimensions.length} research lenses.`,
      'done',
      { mode: budget.mode, domain: classification.domain, coreSearchTopic, activeLenses: classification.activeDimensions.map(d => d.key) }
    );

    if (previousDossier && Array.isArray(previousDossier.sources)) {
      const idMap = registry.rehydrateFromDossier(previousDossier);
      for (const s of registry.getAll()) {
        if (s.documentStoreKey) {
          const stored = await loadDocumentFromStore(s.documentStoreKey);
          if (stored) {
            s.fullText = stored.fullText;
            s.chunks = stored.chunks;
          }
        }
      }
      if (Array.isArray(previousDossier.claims)) {
        claims = remapClaimSourceIds(previousDossier.claims, idMap);
      }
      logEvent(
        'continuation',
        'Loading previous research',
        `Loaded ${registry.getAll().length} saved sources and ${claims.length} verified findings to continue: ${continuationInstruction || continuationAction || 'deeper investigation'}.`,
        'done'
      );
    }
  }

  // Stage 2 & 3: Query Intelligence 4.0 + Independent Semantic Query Review
  if (!plan) {
    logEvent(PIPELINE_STAGES_10[1], 'Building research plan', 'Designing targeted questions and reviewing search angles...', 'running');
    plan = await generateMultiDimensionalPlan({
      originalQuery: job.originalQuery,
      coreSearchTopic,
      continuationInstruction,
      classification,
      budget,
      continuationAction,
      previousDossier,
      deadline: workCutoff,
      signal
    });
    allQueries = [...plan.queryBank];
    logEvent(
      PIPELINE_STAGES_10[2],
      'Research plan ready',
      `Designed ${plan.liveQueryPresets?.length || 0} live search presets (${allQueries.length} targeted queries) tailored for ${(plan.intentProfile?.intentLabel || 'this investigation').toLowerCase()}${plan.semanticReview?.improvedCount ? ` — ${plan.semanticReview.improvedCount} queries sharpened` : ''}.`,
      'done',
      { queryCount: allQueries.length, subquestions: plan.subquestions, semanticReview: plan.semanticReview }
    );
  }

  const isResumeSynthesize = resumeCheckpoint?.stage === 'synthesize';
  const isResumeExtract = resumeCheckpoint?.stage === 'extract';

  // Stage 4: Complete Multi-Wave Arix Search Discovery (Runs ALL queries — zero stuck pending after 29!)
  if (!isResumeSynthesize) {
  if (!isResumeExtract) {
  const waveNames = {
    1: 'Running adaptive primary searches',
    2: 'Investigating data, evidence, and comparisons',
    3: 'Deepening primary sources and technical details',
    4: 'Checking counterarguments, disputes, and edge cases',
    5: 'Executing targeted follow-up searches',
    6: 'Completing exhaustive discovery sweep'
  };
  // Vercel Timeout-Safe Partitioning: give discovery a generous per-step window (up to 32s on deep/exhaustive)
  // and checkpoint seamlessly if ANY pending queries remain, so 100% of queries execute completely across steps!
  const discoveryTargetSources = budget.mode === 'quick' ? 28 : (budget.mode === 'standard' ? 45 : 65);
  const maxDiscoverySteps = Math.max(10, (budget.maxCheckpoints || 6) + 4);
  const canCheckpointMoreDiscovery = stepCount < maxDiscoverySteps;
  const effectiveSearchCutoff = canCheckpointMoreDiscovery
    ? Math.min(stepDeadline - 10_000, stepStartMs + 32_000)
    : Math.min(Math.max(workCutoff - 6_000, stepStartMs + 22_000), stepDeadline - 14_000);
  const searchConcurrency = Math.min(12, Math.max(8, (budget.concurrency || 6) + 4));

  // Iterate over ALL distinct waves present in allQueries (never orphan wave 5/6 queries!)
  const distinctWaves = Array.from(new Set(allQueries.map(q => Number(q.wave) || 1))).sort((a, b) => a - b);

  for (const wave of distinctWaves) {
    if (remainingMs(effectiveSearchCutoff) < 3000 || signal?.aborted) break;
    const waveQueries = allQueries
      .filter(q => (Number(q.wave) || 1) === wave && q.status === 'pending')
      .sort((a, b) => {
        const aLive = a.preset_source === 'llm_live_preset' ? 1 : 0;
        const bLive = b.preset_source === 'llm_live_preset' ? 1 : 0;
        if (aLive !== bLive) return bLive - aLive;
        return (b.priority_score || 0) - (a.priority_score || 0);
      });
    if (!waveQueries.length) continue;

    logEvent(PIPELINE_STAGES_10[3], waveNames[wave] || `Search wave ${wave}`, `${waveNames[wave] || `Running search wave ${wave}`} (${waveQueries.length} searches)...`, 'running', { wave });

    const waveMaxPages = (wave === 1 && waveQueries.length <= 14) ? Math.min(2, budget.maxPaginationPages) : 1;
    await parallelMap(waveQueries, async (qObj) => {
      // Pre-launch guard: if this Vercel step's discovery window is nearly up, leave as 'pending'
      // when another checkpoint step is available so the NEXT step runs it completely!
      if (remainingMs(effectiveSearchCutoff) < 3000 || signal?.aborted) {
        if (!canCheckpointMoreDiscovery || signal?.aborted) {
          qObj.status = 'skipped_budget';
          qObj.execution_status = 'skipped_budget';
          qObj.failure_reason = null;
        }
        return;
      }
      qObj.status = 'running';
      qObj.execution_status = 'running';
      // Grace finish deadline: once launched, give each in-flight search at least 6s to complete cleanly
      const queryDeadline = Math.max(effectiveSearchCutoff, Math.min(stepDeadline - 6_500, Date.now() + 6_000));
      let res = await searchArixDiscovery(qObj.exact_query, budget.resultsPerQuery, queryDeadline, signal, {
        maxPages: waveMaxPages,
        coreSearchTopic
      });
      // Single fast retry if a transient deadline/timeout occurred and healthy budget remains
      if (!res.ok && (res.error === 'deadline_exceeded' || res.error === 'timeout') && remainingMs(stepDeadline) > 12_000 && !signal?.aborted) {
        const retryDeadline = Math.min(stepDeadline - 6_500, Date.now() + 5_000);
        res = await searchArixDiscovery(qObj.exact_query, Math.min(15, budget.resultsPerQuery), retryDeadline, signal, {
          maxPages: 1,
          coreSearchTopic
        });
      }
      qObj.execution_time_ms = res.durationMs || 0;
      qObj.results_returned = res.rawCount || 0;
      qObj.pages_fetched = res.pagesFetched || 1;
      qObj.filtered_junk = res.filteredJunkCount || 0;
      qObj.valid_urls = res.results.length;
      totalPagesFetched += qObj.pages_fetched;
      totalFilteredJunk += qObj.filtered_junk;

      if (!res.ok) {
        if (res.error === 'deadline_exceeded') {
          if (canCheckpointMoreDiscovery && !signal?.aborted) {
            // Re-queue cleanly for the next durable step instead of dropping!
            qObj.status = 'pending';
            qObj.execution_status = 'pending';
            qObj.failure_reason = null;
          } else {
            qObj.status = 'skipped_budget';
            qObj.execution_status = 'skipped_budget';
            qObj.failure_reason = null;
          }
        } else {
          qObj.status = 'failed';
          qObj.execution_status = 'failed';
          qObj.failure_reason = res.error || 'search_failed';
        }
        qObj.yield_score = 0;
        return;
      }

      let newlyAdded = 0;
      let dupes = 0;
      let highQualityAdded = 0;
      for (const h of res.results) {
        const added = registry.addSearchResult(h, qObj.query_id, wave, {
          dimension: qObj.category,
          subquestionId: qObj.subquestion_id,
          facetQuery: qObj.exact_query
        });
        if (added?.isNew) {
          newlyAdded++;
          if ((added.entry?.score?.credibilityScore || 0) >= 72) highQualityAdded++;
        } else if (added) {
          dupes++;
        }
      }
      qObj.sources_discovered = res.results.length;
      qObj.new_unique_sources = newlyAdded;
      qObj.duplicates = dupes;
      qObj.status = res.status;
      qObj.execution_status = res.status;
      qObj.yield_score = computeQueryYield(qObj);
    }, searchConcurrency, signal);

    const uniqueNow = registry.getAll().length;
    const completedSoFar = allQueries.filter(q => q.status === 'completed' || q.status === 'empty').length;
    logEvent(PIPELINE_STAGES_10[3], `Found ${uniqueNow} unique sources`, `Completed ${completedSoFar}/${allQueries.length} searches — ${uniqueNow} clean unique sources discovered (${registry.rawResultCount} results checked).`, 'done', {
      wave,
      completedQueries: completedSoFar,
      totalQueries: allQueries.length,
      rawResults: registry.rawResultCount,
      uniqueSources: uniqueNow,
      discoveryTargetSources,
      filteredJunk: totalFilteredJunk
    });
  }

  // Failsafe Zero-Source Emergency Rescue: NEVER proceed to synthesis with 0 executed searches!
  if (registry.getAll().length === 0 && !signal?.aborted) {
    const rescueCutoff = Math.min(stepDeadline - 8_000, Date.now() + 10_000);
    if (remainingMs(rescueCutoff) >= 2000) {
      const rescueCandidates = allQueries
        .filter(q => q.status === 'pending' || q.status === 'failed')
        .sort((a, b) => {
          const aLive = a.preset_source === 'llm_live_preset' ? 1 : 0;
          const bLive = b.preset_source === 'llm_live_preset' ? 1 : 0;
          if (aLive !== bLive) return bLive - aLive;
          return (b.priority_score || 0) - (a.priority_score || 0);
        })
        .slice(0, 6);
      if (rescueCandidates.length) {
        logEvent(PIPELINE_STAGES_10[3], 'Running priority live searches', `Executing ${rescueCandidates.length} highest-priority live searches...`, 'running');
        await parallelMap(rescueCandidates, async (qObj) => {
          if (remainingMs(rescueCutoff) < 1500 || signal?.aborted) return;
          qObj.status = 'running';
          qObj.execution_status = 'running';
          const res = await searchArixDiscovery(qObj.exact_query, 20, rescueCutoff, signal, {
            maxPages: 1,
            coreSearchTopic
          });
          qObj.execution_time_ms = res.durationMs || 0;
          qObj.results_returned = res.rawCount || 0;
          qObj.pages_fetched = res.pagesFetched || 1;
          qObj.filtered_junk = res.filteredJunkCount || 0;
          qObj.valid_urls = res.results.length;
          totalPagesFetched += qObj.pages_fetched;
          totalFilteredJunk += qObj.filtered_junk;
          if (!res.ok) {
            qObj.status = 'failed';
            qObj.execution_status = 'failed';
            qObj.failure_reason = res.error || 'search_failed';
            qObj.yield_score = 0;
            return;
          }
          let newlyAdded = 0;
          let dupes = 0;
          for (const h of res.results) {
            const added = registry.addSearchResult(h, qObj.query_id, 1, {
              dimension: qObj.category,
              subquestionId: qObj.subquestion_id,
              facetQuery: qObj.exact_query
            });
            if (added?.isNew) newlyAdded++;
            else if (added) dupes++;
          }
          qObj.sources_discovered = res.results.length;
          qObj.new_unique_sources = newlyAdded;
          qObj.duplicates = dupes;
          qObj.status = res.status;
          qObj.execution_status = res.status;
          qObj.yield_score = computeQueryYield(qObj);
        }, 6, signal);
        logEvent(PIPELINE_STAGES_10[3], `Found ${registry.getAll().length} unique sources`, `Priority search recovered ${registry.getAll().length} clean unique sources.`, 'done');
      }
    }
  }

  // Durable Discovery Checkpoint (Vercel Timeout Overcome):
  // If ANY planned queries are still pending, checkpoint immediately and continue seamlessly in the next Vercel step
  // (using BOTH Upstash Redis when available AND compact stateless clientCheckpoint so cold isolates never lose state!).
  const remainingPendingQueries = allQueries.filter(q => q.status === 'pending' || q.status === 'running').length;
  const elapsedGlobalNow = globalElapsedBeforeStep + (Date.now() - stepStartMs);
  if (
    remainingPendingQueries > 0 &&
    canCheckpointMoreDiscovery &&
    !signal?.aborted
  ) {
    for (const q of allQueries) {
      if (q.status === 'running') {
        q.status = 'pending';
        q.execution_status = 'pending';
      }
    }
    const completedSoFar = allQueries.filter(q => q.status === 'completed' || q.status === 'empty').length;
    job.status = 'checkpointed';
    job.checkpoint = {
      stage: 'discovery',
      stepCount,
      globalElapsedMs: elapsedGlobalNow,
      coreSearchTopic,
      plan,
      allQueries,
      sources: serializeSourcesForCheckpoint(registry.getAll(), false),
      claims,
      gaps,
      rounds,
      discoveredEntities: Array.from(allDiscoveredEntities),
      totalPassagesVerified,
      totalPassagesRejected,
      totalPagesFetched,
      totalFilteredJunk,
      stoppedReason: 'checkpointed_discovery'
    };
    await saveJobCheckpoint(job);
    logEvent(
      PIPELINE_STAGES_10[3],
      `Continuing search batch (${completedSoFar}/${allQueries.length})`,
      `Completed ${completedSoFar}/${allQueries.length} searches (${registry.getAll().length} unique sources); automatically running remaining ${remainingPendingQueries} searches in fresh step...`,
      'running'
    );
    send({
      checkpointed: true,
      done: false,
      jobId: job.jobId,
      stage: 'discovery',
      stepCount,
      nextStepUrl: '/api/research',
      stepAction: 'step',
      clientCheckpoint: buildCompactClientCheckpoint(job.checkpoint, false),
      uniqueSources: registry.getAll().length,
      remainingPendingQueries
    });
    return;
  }

  } // end if (!isResumeExtract)

  // Clean Extract Checkpoint (Vercel 60s Limit Protection):
  // After all 50-72+ searches finish, if < 18s remain in this Vercel step, open a fresh window for
  // full-article crawling & claim extraction so they NEVER get truncated or push past 60s!
  if (
    !isResumeExtract &&
    remainingMs(HARD_STEP_DEADLINE) < 18_000 &&
    stepCount < 12 &&
    !signal?.aborted
  ) {
    job.status = 'checkpointed';
    job.checkpoint = {
      stage: 'extract',
      stepCount,
      globalElapsedMs: globalElapsedBeforeStep + (Date.now() - stepStartMs),
      coreSearchTopic,
      plan,
      allQueries,
      sources: serializeSourcesForCheckpoint(registry.getAll(), false),
      claims,
      gaps,
      rounds,
      discoveredEntities: Array.from(allDiscoveredEntities),
      totalPassagesVerified,
      totalPassagesRejected,
      totalPagesFetched,
      totalFilteredJunk,
      stoppedReason: 'checkpointed_extract'
    };
    await saveJobCheckpoint(job);
    logEvent(PIPELINE_STAGES_10[4], 'Opening document reading window', `All ${allQueries.length} searches finished (${registry.getAll().length} unique sources); opening fresh step to read top articles & extract verified findings...`, 'running');
    send({
      checkpointed: true,
      done: false,
      jobId: job.jobId,
      stage: 'extract',
      stepCount,
      nextStepUrl: '/api/research',
      stepAction: 'step',
      clientCheckpoint: buildCompactClientCheckpoint(job.checkpoint, false),
      uniqueSources: registry.getAll().length
    });
    return;
  }

  // Stage 5: Document Intelligence (Guaranteed Protected Reading Window — ALWAYS reads top articles!)
  const crawlBatchLimit = Math.min(budget.maxCrawlDocs, budget.mode === 'quick' ? 8 : 14);
  const unreadTargets = registry.selectForExtraction(crawlBatchLimit);
  const crawlCutoff = Math.min(Math.max(workCutoff - 6_500, Date.now() + 7_500), stepDeadline - 20_000);
  if (unreadTargets.length && remainingMs(crawlCutoff) > 1500 && !signal?.aborted) {
    logEvent(PIPELINE_STAGES_10[4], 'Reading full articles & reports', `Reading the top ${unreadTargets.length} most relevant sources in full...`, 'running');
    const crawlStats = await crawlDocumentsBatch(unreadTargets, crawlCutoff, signal, 7);
    registry.detectSourceDependencies();
    const fullOrPartial = registry.getExtractionPool().length;
    const snippetOnlyCount = registry.getAll().filter(s => s.extractionStatus === 'snippet_only').length;
    logEvent(
      PIPELINE_STAGES_10[4],
      `Read ${fullOrPartial} full sources`,
      `Read ${crawlStats.full} full documents and ${crawlStats.partial} partial documents${snippetOnlyCount ? ` (${snippetOnlyCount} available as short previews)` : ''}.`,
      'done',
      { fullCount: crawlStats.full, partialCount: crawlStats.partial, snippetOnlyCount }
    );
  }

  // Stages 6 & 7: Evidence Intelligence + Autonomous Adaptive Research Controller (Guaranteed Verification Window!)
  const extractFloorCutoff = registry.getAll().length > 0
    ? Math.max(workCutoff, Math.min(stepDeadline - 14_000, Date.now() + 8_500))
    : workCutoff;
  const startRound = rounds.length + 1;
  for (let round = startRound; round <= budget.maxRounds; round++) {
    const activeRoundCutoff = (round === startRound && claims.length === 0) ? extractFloorCutoff : workCutoff;
    if (remainingMs(activeRoundCutoff) < 2500 || signal?.aborted) {
      stoppedReason = signal?.aborted ? 'cancelled' : 'protected_synthesis_window';
      break;
    }

    logEvent(PIPELINE_STAGES_10[5], `Checking facts (Round ${round})`, 'Extracting atomic findings and verifying every quote against its exact source...', 'running');
    const beforeClaimCount = claims.length;
    const extracted = await extractStructuredClaimsBatched({
      query: job.originalQuery,
      coreSearchTopic,
      subquestions: plan.subquestions,
      sources: registry.getAll(),
      registry,
      budget,
      deadline: activeRoundCutoff,
      signal
    });

    totalPassagesVerified += extracted.passagesVerified || 0;
    totalPassagesRejected += extracted.passagesRejected || 0;
    for (const ent of (extracted.discoveredEntities || [])) allDiscoveredEntities.add(ent);

    let newPassagesAdded = extracted.newPassagesAdded || 0;
    if (extracted.claims.length) {
      const merged = mergeStructuredClaims(claims, extracted.claims, registry);
      claims = Array.isArray(merged) ? merged : (merged.claims || claims);
      newPassagesAdded = Math.max(newPassagesAdded, Number(merged?.newPassagesAdded || 0));
    }
    const newClaimsAdded = Math.max(0, claims.length - beforeClaimCount);

    const discoveredReferences = [];
    for (const s of registry.getExtractionPool()) {
      for (const ref of (s.references || [])) discoveredReferences.push(ref);
    }

    gaps = detectResearchGaps({
      claims,
      subquestions: plan.subquestions,
      sources: registry.getAll(),
      executedQueries: allQueries,
      userQuery: coreSearchTopic,
      discoveredEntities: Array.from(allDiscoveredEntities),
      discoveredReferences: discoveredReferences.slice(0, 8)
    });

    const stopDecision = shouldStopResearch({
      round,
      maxRounds: budget.maxRounds,
      gaps,
      duplicateRatio: rounds.length ? (rounds[rounds.length - 1].duplicateRatio || 0) : 0,
      remainingMs: remainingMs(workCutoff),
      newClaimsAdded: round === 1 ? Math.max(1, newClaimsAdded) : newClaimsAdded,
      newPassagesAdded: round === 1 ? Math.max(1, newPassagesAdded) : newPassagesAdded
    });

    rounds.push({
      round,
      claimsTotal: claims.length,
      newClaimsAdded,
      newPassagesAdded,
      gapsDetected: gaps.length,
      stopDecision
    });

    if (stopDecision.stop) {
      stoppedReason = stopDecision.reason;
      logEvent(PIPELINE_STAGES_10[6], 'Evidence check complete', `Verified ${claims.length} findings across ${registry.getExtractionPool().length} full documents.`, 'done');
      break;
    }

    // Build Wave 5 follow-up queries prioritized by P(q)
    const followUpCandidates = gaps.slice(0, Math.min(8, budget.followUpQueries)).map(g => ({
      category: g.type === 'missing_counterarguments' || g.type === 'conflicting_evidence' ? 'counter_evidence'
        : (g.type === 'referenced_study' || g.type === 'discovered_entity') ? 'official' : 'critical',
      query_class: (g.type === 'referenced_study' || g.type === 'discovered_entity') ? 'discovery_expansion' : 'critical',
      objective: g.description,
      priority: 'high',
      priority_score: scoreQueryPriority({ relevance: 0.88, gapImportance: 0.92, authorityNeed: 0.85, novelty: 0.90, uncertaintyReduction: 0.88 }),
      wave: 5,
      subquestion_id: g.subquestion_id || plan.subquestions[0]?.id || 'SQ01',
      exact_query: g.suggested_query
    }));

    const validatedFollowUps = validateAndCriticQueryBank(followUpCandidates, classification, 8, {
      subquestions: plan.subquestions,
      enforceQuotas: false
    }).queries;
    if (!validatedFollowUps.length) {
      stoppedReason = 'no_new_followup_queries';
      break;
    }

    validatedFollowUps.forEach(q => {
      q.query_id = `Q${String(allQueries.length + 1).padStart(3, '0')}`;
      allQueries.push(q);
    });

    logEvent(PIPELINE_STAGES_10[6], `Investigating ${gaps.length} missing angles`, `Running ${validatedFollowUps.length} targeted follow-up searches to fill evidence gaps...`, 'running');
    const beforeTotal = registry.getAll().length;
    let totalHits = 0;

    await parallelMap(validatedFollowUps, async (qObj) => {
      if (remainingMs(workCutoff) < 3500 || signal?.aborted) {
        qObj.status = 'skipped_budget';
        qObj.execution_status = 'skipped_budget';
        qObj.failure_reason = null;
        return;
      }
      qObj.status = 'running';
      qObj.execution_status = 'running';
      const followDeadline = Math.max(workCutoff, Math.min(stepDeadline - 12_000, Date.now() + 5_500));
      const res = await searchArixDiscovery(qObj.exact_query, Math.min(18, budget.resultsPerQuery), followDeadline, signal, {
        maxPages: 1,
        coreSearchTopic
      });
      qObj.execution_time_ms = res.durationMs || 0;
      qObj.results_returned = res.rawCount || 0;
      qObj.pages_fetched = res.pagesFetched || 1;
      qObj.filtered_junk = res.filteredJunkCount || 0;
      qObj.valid_urls = res.results.length;
      totalPagesFetched += qObj.pages_fetched;
      totalFilteredJunk += qObj.filtered_junk;

      if (!res.ok) {
        if (res.error === 'deadline_exceeded') {
          qObj.status = 'skipped_budget';
          qObj.execution_status = 'skipped_budget';
          qObj.failure_reason = null;
        } else {
          qObj.status = 'failed';
          qObj.execution_status = 'failed';
          qObj.failure_reason = res.error || 'search_failed';
        }
        qObj.yield_score = 0;
        return;
      }

      totalHits += res.results.length;
      let addedCount = 0;
      let highQual = 0;
      for (const h of res.results) {
        const added = registry.addSearchResult(h, qObj.query_id, 5, {
          dimension: qObj.category,
          subquestionId: qObj.subquestion_id,
          facetQuery: qObj.exact_query
        });
        if (added?.isNew) {
          addedCount++;
          if ((added.entry?.score?.credibilityScore || 0) >= 72) highQual++;
        }
      }
      qObj.sources_discovered = res.results.length;
      qObj.new_unique_sources = addedCount;
      qObj.duplicates = Math.max(0, res.results.length - addedCount);
      qObj.status = res.status;
      qObj.execution_status = res.status;
      qObj.yield_score = computeQueryYield(qObj);
    }, Math.min(8, Math.max(6, budget.concurrency || 6)), signal);

    const newUnique = registry.getAll().length - beforeTotal;
    rounds[rounds.length - 1].duplicateRatio = totalHits > 0 ? Number((1 - newUnique / totalHits).toFixed(2)) : 1;

    if (newUnique > 0 && remainingMs(workCutoff) > 3500) {
      const uncoveredIds = new Set(gaps.filter(g => g.subquestion_id).map(g => g.subquestion_id));
      const followCrawl = registry.selectForExtraction(Math.min(12, newUnique), { uncoveredSubquestionIds: uncoveredIds });
      await crawlDocumentsBatch(followCrawl, workCutoff, signal, 5);
      registry.detectSourceDependencies();
    }
  }

  } // end if (!isResumeSynthesize)

  // Stage 8: Evidence Graph & Coverage Matrix
  const fullDiscoveryPool = registry.getDiscoveryPool().sort((a, b) => (b.score?.total || 0) - (a.score?.total || 0));
  const extractionPool = registry.getExtractionPool();
  const evidencePool = registry.getEvidencePool(claims);
  const coverageMatrix = buildEvidenceCoverageMatrix({ subquestions: plan.subquestions, claims, sources: fullDiscoveryPool });
  const evidenceGraph = buildEvidenceGraph({
    query: coreSearchTopic,
    subquestions: plan.subquestions,
    sources: fullDiscoveryPool,
    claims,
    gaps,
    entities: Array.from(allDiscoveredEntities)
  });

  // Guarantee zero dangling 'pending' or 'running' queries before finalizing
  for (const q of allQueries) {
    if (q.status === 'pending' || q.status === 'running') {
      q.status = 'skipped_budget';
      q.execution_status = 'skipped_budget';
    }
  }

  // Dedicated Multi-Writer Synthesis Checkpoint (Vercel 60s Limit Trick):
  // When < 28s remains before Stage 9, hand off to a fresh Vercel invocation (works WITH or WITHOUT Redis via clientCheckpoint!)
  // so the Multi-Writer Report Team gets a full, uninterrupted 44s synthesis & audit window!
  if (
    !isResumeSynthesize &&
    remainingMs(HARD_STEP_DEADLINE) < 28_000 &&
    stepCount < 14 &&
    !signal?.aborted
  ) {
    job.status = 'checkpointed';
    job.checkpoint = {
      stage: 'synthesize',
      stepCount,
      globalElapsedMs: globalElapsedBeforeStep + (Date.now() - stepStartMs),
      coreSearchTopic,
      plan,
      allQueries,
      sources: serializeSourcesForCheckpoint(fullDiscoveryPool, true),
      claims,
      gaps,
      rounds,
      discoveredEntities: Array.from(allDiscoveredEntities),
      totalPassagesVerified,
      totalPassagesRejected,
      totalPagesFetched,
      totalFilteredJunk,
      stoppedReason
    };
    await saveJobCheckpoint(job);
    logEvent(PIPELINE_STAGES_10[8], 'Opening dedicated multi-writer synthesis window', `Finished all searches (${fullDiscoveryPool.length} clean sources, ${claims.length} verified findings); opening fresh window for parallel report writers...`, 'running');
    send({
      checkpointed: true,
      done: false,
      jobId: job.jobId,
      stage: 'synthesize',
      stepCount,
      nextStepUrl: '/api/research',
      stepAction: 'step',
      clientCheckpoint: buildCompactClientCheckpoint(job.checkpoint, true),
      uniqueSources: fullDiscoveryPool.length
    });
    return;
  }

  // Stage 9: Multi-Writer Parallel Report Synthesis (STRICTLY CLAMPED INSIDE HARD_STEP_DEADLINE — NEVER HITS VERCEL 60s KILL!)
  const synthesisDeadline = HARD_STEP_DEADLINE;
  const reportOnlyDeadline = Math.max(Date.now() + 12_000, HARD_STEP_DEADLINE - 4_000);
  logEvent(PIPELINE_STAGES_10[8], 'Writing your research report', `Coordinating 4 parallel AI writers to answer every part of your prompt directly from ${claims.length} verified findings and ${fullDiscoveryPool.length} clean sources...`, 'running');
  const synthResult = await synthesizeVerifiedReport({
    rawUserPrompt: job.originalQuery,
    coreSearchTopic,
    classification,
    plan,
    sources: fullDiscoveryPool,
    claims,
    coverageMatrix,
    gaps,
    mode: budget.mode,
    logEvent,
    deadline: reportOnlyDeadline,
    signal
  });
  const report = typeof synthResult === 'string' ? synthResult : (synthResult?.report || '');
  const writerTeam = (synthResult && typeof synthResult === 'object') ? (synthResult.writerTeam || null) : null;

  // Stage 10: Three Independent Verification Audits (STRICTLY CLAMPED INSIDE HARD_STEP_DEADLINE!)
  const auditBDeadline = Math.min(HARD_STEP_DEADLINE - 1_000, Date.now() + 4_500);
  logEvent(PIPELINE_STAGES_10[9], 'Verifying citations & completeness', 'Running 3 independent checks: quote verification, factual accuracy, and coverage completeness...', 'running');
  const auditA = runDeterministicAudit({ report, sources: fullDiscoveryPool, claims, subquestions: plan.subquestions });
  const auditB = await runSemanticAudit({ query: coreSearchTopic, report, claims, sources: fullDiscoveryPool, gaps, deadline: auditBDeadline, signal });
  const auditC = runCompletenessAudit({
    subquestions: plan.subquestions,
    claims,
    sources: fullDiscoveryPool,
    queries: allQueries,
    classification,
    gaps,
    stoppedReason
  });

  const audit = {
    auditA,
    auditB,
    auditC,
    verifiedAt: new Date().toISOString()
  };

  logEvent(
    PIPELINE_STAGES_10[9],
    'Verification complete',
    `Checks complete — Citations: ${auditA.status} • Factuality: ${auditB.status} • Completeness: ${auditC.status}.`,
    (auditA.status === 'FAILED' || auditB.status === 'FAILED') ? 'error' : 'done'
  );

  const citedIds = Array.from(new Set((report.match(/\[S\d{3}(?:\s*,\s*S\d{3})*\]/g) || []).flatMap(m => m.match(/S\d{3}/g) || [])));
  const bibliographyPool = fullDiscoveryPool.filter(s => citedIds.includes(s.source_id));
  const serializedSources = serializeSourcesForCheckpoint(fullDiscoveryPool, true);

  const metrics = {
    queriesGenerated: allQueries.length,
    queriesCompleted: allQueries.filter(q => q.status === 'completed').length,
    queriesEmpty: allQueries.filter(q => q.status === 'empty').length,
    queriesFailed: allQueries.filter(q => q.status === 'failed').length,
    queriesExecuted: allQueries.filter(q => q.status === 'completed' || q.status === 'empty').length,
    pagesFetched: totalPagesFetched,
    filteredJunkCount: totalFilteredJunk,
    rawResultsCollected: registry.rawResultCount,
    discoveryPoolCount: fullDiscoveryPool.length,
    uniqueSources: fullDiscoveryPool.length,
    extractionPoolCount: extractionPool.length,
    documentsReadFull: fullDiscoveryPool.filter(s => s.extractionStatus === 'full').length,
    documentsReadPartial: fullDiscoveryPool.filter(s => s.extractionStatus === 'partial').length,
    snippetOnlySources: fullDiscoveryPool.filter(s => s.extractionStatus === 'snippet_only').length,
    evidencePoolCount: evidencePool.length,
    bibliographyCount: bibliographyPool.length,
    independentSourcesCount: fullDiscoveryPool.filter(s => !s.syndicatedFromId).length,
    primarySourcesCount: extractionPool.filter(s => s.isPrimary).length,
    claimsExtracted: claims.length,
    corroboratedClaims: claims.filter(c => c.status === 'corroborated' || c.status === 'primary_supported').length,
    contestedClaims: claims.filter(c => c.status === 'contested').length,
    passagesVerified: totalPassagesVerified,
    passagesRejected: totalPassagesRejected,
    roundsCompleted: rounds.length,
    stepsCompleted: stepCount,
    writersUsed: writerTeam?.succeededWriters || 1,
    stoppedReason,
    durationMs: globalElapsedBeforeStep + (Date.now() - stepStartMs)
  };

  const dossier = {
    version: ORACLE_VERSION,
    jobId: job.jobId,
    originalQuery: job.originalQuery,
    coreSearchTopic,
    query: coreSearchTopic,
    continuationInstruction: continuationInstruction || '',
    mode: budget.mode,
    persistenceMode: hasUpstashRedis() ? 'upstash_redis' : 'session_memory_only',
    classification: {
      domain: classification.domain,
      timeframe: classification.timeframe,
      entities: Array.from(allDiscoveredEntities),
      relatedConcepts: classification.relatedConcepts || [],
      lenses: classification.scopeMap?.lenses || []
    },
    scope: plan.scope,
    intentProfile: plan.intentProfile || analyzeQueryIntentProfile(job.originalQuery, classification),
    liveQueryPresets: plan.liveQueryPresets || [],
    adaptiveReportStructure: plan.adaptiveReportStructure || [],
    plannerMode: plan.plannerMode,
    semanticReview: plan.semanticReview || null,
    subquestions: plan.subquestions,
    coverageMatrix,
    queries: allQueries,
    sources: serializedSources,
    citedSourceIds: citedIds,
    claims,
    evidenceGraph,
    gaps,
    rounds,
    writerTeam,
    metrics,
    audit
  };

  job.status = signal?.aborted ? 'cancelled' : 'completed';
  job.checkpoint = null;
  job.metrics = metrics;
  job.dossier = dossier;
  job.report = report;
  job.audit = audit;
  await saveJobCheckpoint(job);

  const contextForChat = `[ARIXAI VERIFIED RESEARCH DOSSIER — JOB ${job.jobId}]
Audits — Citations (A): ${auditA.status} | Factuality (B): ${auditB.status} | Completeness (C): ${auditC.status}
Sources: ${metrics.discoveryPoolCount} clean unique discovered | ${metrics.extractionPoolCount} read | ${metrics.evidencePoolCount} contributed verified evidence | ${metrics.bibliographyCount} cited.

${report}`;

  send({
    done: true,
    checkpointed: false,
    jobId: job.jobId,
    context: contextForChat,
    report,
    dossier,
    audit,
    metrics
  });
}

// ============================================================================
// HTTP ROUTE DISPATCHER (/api/research, /start, /:jobId, /:jobId/events, /cancel, /resume, /step)
// ============================================================================
function getResearchCallerOwnerKey(access, req) {
  const uid = access?.user?.id || access?.user?.uid;
  if (uid) return `u:${String(uid).replace(/[^a-zA-Z0-9._@-]/g, '_').slice(0, 80)}`;
  return `g:${getTrustedClientIp(req)}`;
}

function constantTimeStrEqual(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  if (!sa || sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  return diff === 0;
}

function isJobOwnedByCaller(job, ownerKey, suppliedToken = '') {
  if (!job) return false;
  if (job.jobToken && suppliedToken && constantTimeStrEqual(job.jobToken, suppliedToken)) return true;
  if (job.ownerId) return constantTimeStrEqual(job.ownerId, ownerKey);
  return false;
}

function sanitizeJobForClient(job) {
  if (!job || typeof job !== 'object') return job;
  const copy = { ...job };
  delete copy.jobToken;
  return copy;
}

export default async function handler(req) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204 });

  const urlObj = new URL(req.url);
  const pathParts = urlObj.pathname.replace(/^\/api\/research\/?/i, '').split('/').filter(Boolean);

  const isStatusRead = req.method === 'GET' && pathParts.length >= 1;
  const isPathCancel = req.method === 'POST' && pathParts.length === 2 && pathParts[1] === 'cancel';
  const isPathStepOrResume = req.method === 'POST' && pathParts.length === 2 && (pathParts[1] === 'step' || pathParts[1] === 'resume');

  let parsedPostBody = null;
  if (req.method === 'POST' && !isPathCancel) {
    try {
      parsedPostBody = await req.json();
      if (!parsedPostBody || typeof parsedPostBody !== 'object') parsedPostBody = {};
    } catch {
      parsedPostBody = {};
    }
  }
  const bodyAction = String(parsedPostBody?.action || '').toLowerCase();
  const isBodyControlAction =
    req.method === 'POST' &&
    (bodyAction === 'step' ||
      bodyAction === 'status' ||
      bodyAction === 'cancel' ||
      Boolean(parsedPostBody?.clientCheckpoint && typeof parsedPostBody.clientCheckpoint === 'object'));
  const isControlOrRead = isStatusRead || isPathCancel || isPathStepOrResume || isBodyControlAction;

  const access = await enforceAiEndpointAccess(req, {
    route: isControlOrRead ? 'research-status' : 'research',
    userPerHour: isControlOrRead ? 300 : 30,
    guestPerHour: isControlOrRead ? 60 : 6
  });
  if (!access.authorized) {
    return new Response(JSON.stringify({ ok: false, error: access.error || 'Authentication required' }), {
      status: access.status || 401,
      headers: { 'Content-Type': 'application/json' }
    });
  }
  const callerOwnerKey = getResearchCallerOwnerKey(access, req);
  const headerJobToken = String(req.headers.get('x-research-job-token') || urlObj.searchParams.get('token') || '').trim();

  // GET /api/research/:jobId or GET /api/research/:jobId/events
  if (isStatusRead) {
    const jobId = pathParts[0];
    const sub = pathParts[1] || '';
    const job = await loadJobCheckpoint(jobId);
    if (!job) {
      return new Response(JSON.stringify({ ok: false, error: 'Research job not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (!isJobOwnedByCaller(job, callerOwnerKey, headerJobToken)) {
      return new Response(JSON.stringify({ ok: false, error: 'Forbidden: research job access denied' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (sub === 'events') {
      return new Response(JSON.stringify({ ok: true, jobId, status: job.status, stage: job.stage, persistenceMode: job.persistenceMode, events: job.events || [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    return new Response(JSON.stringify({ ok: true, job: sanitizeJobForClient(job) }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  // POST /api/research/:jobId/cancel
  if (isPathCancel) {
    const jobId = pathParts[0];
    const job = await loadJobCheckpoint(jobId);
    if (!job) {
      return new Response(JSON.stringify({ ok: false, error: 'Research job not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (!isJobOwnedByCaller(job, callerOwnerKey, headerJobToken)) {
      return new Response(JSON.stringify({ ok: false, error: 'Forbidden: research job access denied' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    const ctrl = ACTIVE_CONTROLLERS.get(jobId);
    if (ctrl) ctrl.abort();
    job.status = 'cancelled';
    await saveJobCheckpoint(job);
    return new Response(JSON.stringify({ ok: true, jobId, status: 'cancelled' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  let body = parsedPostBody;
  if (!body) {
    try {
      body = await req.json();
    } catch {
      body = {};
    }
  }
  const suppliedJobToken = String(body.jobToken || headerJobToken || '').trim();

  // Single-segment Vercel-safe status: POST /api/research { action: 'status', jobId }
  if (String(body.action || '').toLowerCase() === 'status' && body.jobId) {
    const statusJobId = String(body.jobId).trim();
    const sJob = await loadJobCheckpoint(statusJobId);
    if (!sJob) {
      return new Response(JSON.stringify({ ok: false, error: 'Research job not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (!isJobOwnedByCaller(sJob, callerOwnerKey, suppliedJobToken)) {
      return new Response(JSON.stringify({ ok: false, error: 'Forbidden: research job access denied' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    return new Response(JSON.stringify({ ok: true, job: sanitizeJobForClient(sJob) }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  // Single-segment Vercel-safe cancel: POST /api/research { action: 'cancel', jobId }
  if (String(body.action || '').toLowerCase() === 'cancel' && body.jobId) {
    const cancelJobId = String(body.jobId).trim();
    const cJob = await loadJobCheckpoint(cancelJobId);
    if (!cJob) {
      return new Response(JSON.stringify({ ok: false, error: 'Research job not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (!isJobOwnedByCaller(cJob, callerOwnerKey, suppliedJobToken)) {
      return new Response(JSON.stringify({ ok: false, error: 'Forbidden: research job access denied' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    const ctrl = ACTIVE_CONTROLLERS.get(cancelJobId);
    if (ctrl) ctrl.abort();
    cJob.status = 'cancelled';
    await saveJobCheckpoint(cJob);
    return new Response(JSON.stringify({ ok: true, jobId: cancelJobId, status: 'cancelled' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  let previousDossier = body.previousDossier || null;
  let continuationAction = String(body.continuationAction || '').trim();
  let continuationInstruction = String(body.continuationInstruction || '').trim();
  let originalQuery = String(body.originalQuery || body.query || '').trim();
  let resumeCheckpoint = null;
  let existingJob = null;

  // Handle BOTH single-segment POST /api/research { action: 'step', jobId, clientCheckpoint } (zero-404 on Vercel!)
  // AND legacy POST /api/research/:jobId/step or /resume
  const isBodyStep = String(body.action || '').toLowerCase() === 'step' || Boolean(body.clientCheckpoint && typeof body.clientCheckpoint === 'object');
  const isPathStep = pathParts.length === 2 && (pathParts[1] === 'step' || pathParts[1] === 'resume');
  if (isBodyStep || isPathStep) {
    const stepTargetJobId = isPathStep ? pathParts[0] : String(body.jobId || '').trim();
    const isStepMode = isBodyStep || (isPathStep && pathParts[1] === 'step');
    const prevJob = stepTargetJobId ? await loadJobCheckpoint(stepTargetJobId) : null;
    if (prevJob) {
      if (!isJobOwnedByCaller(prevJob, callerOwnerKey, suppliedJobToken)) {
        return new Response(JSON.stringify({ ok: false, error: 'Forbidden: research job access denied' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      if (isStepMode && prevJob.checkpoint) {
        existingJob = prevJob;
        resumeCheckpoint = prevJob.checkpoint;
        originalQuery = originalQuery || prevJob.originalQuery || prevJob.query;
        body.mode = body.mode || prevJob.mode;
      } else if (isStepMode && body.clientCheckpoint && typeof body.clientCheckpoint === 'object') {
        existingJob = prevJob;
        resumeCheckpoint = body.clientCheckpoint;
        originalQuery = originalQuery || prevJob.originalQuery || prevJob.query || String(body.clientCheckpoint.coreSearchTopic || '').trim();
        body.mode = body.mode || prevJob.mode;
      } else if (prevJob.dossier) {
        previousDossier = prevJob.dossier;
        continuationAction = continuationAction || 'investigate_gaps';
        continuationInstruction = continuationInstruction || 'Investigate remaining missing evidence';
        originalQuery = originalQuery || prevJob.originalQuery || prevJob.query;
        body.mode = body.mode || prevJob.mode;
      }
    } else if (isStepMode && body.clientCheckpoint && typeof body.clientCheckpoint === 'object') {
      // Stateless Vercel cold-start fallback: hydrate exact cursor from clientCheckpoint even without Redis!
      resumeCheckpoint = body.clientCheckpoint;
      originalQuery = originalQuery || String(body.clientCheckpoint.coreSearchTopic || '').trim();
    }
  }

  // Always preserve originalTopic cleanly separate from continuation instruction
  if (previousDossier && previousDossier.originalQuery && continuationAction) {
    originalQuery = previousDossier.originalQuery;
  }

  if (!originalQuery) {
    return new Response(JSON.stringify({ ok: false, error: 'Research query is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const jobId = existingJob ? existingJob.jobId : `orc11_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const jobToken = existingJob?.jobToken || crypto.randomUUID().replace(/-/g, '');
  const job = existingJob || {
    jobId,
    ownerId: callerOwnerKey,
    jobToken,
    version: ORACLE_VERSION,
    originalQuery,
    coreSearchTopic: extractCoreSearchTopic(originalQuery),
    query: originalQuery,
    continuationInstruction,
    mode: String(body.mode || 'auto').toLowerCase(),
    status: 'running',
    stage: 'init',
    checkpoint: null,
    persistenceMode: hasUpstashRedis() ? 'upstash_redis' : 'session_memory_only',
    createdAt: new Date().toISOString(),
    events: [],
    metrics: null,
    dossier: null,
    report: '',
    audit: null
  };
  job.status = 'running';
  await saveJobCheckpoint(job);

  const jobCtrl = new AbortController();
  ACTIVE_CONTROLLERS.set(jobId, jobCtrl);
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
        } catch {}
      };
      // SSE keep-alive heartbeat every 8s prevents Vercel/CDN/proxy idle disconnects during parallel LLM synthesis
      const keepAliveTimer = setInterval(() => {
        try { controller.enqueue(encoder.encode(': keepalive\n\n')); } catch {}
      }, 8000);
      try {
        await executeOraclePipeline({
          job,
          previousDossier,
          continuationAction,
          continuationInstruction,
          resumeCheckpoint,
          send,
          signal: jobCtrl.signal
        });
      } catch (err) {
        job.status = 'failed';
        await saveJobCheckpoint(job);
        send({ error: err?.message || 'Research execution failed', jobId });
      } finally {
        clearInterval(keepAliveTimer);
        ACTIVE_CONTROLLERS.delete(jobId);
        try { controller.close(); } catch {}
      }
    }
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Oracle-Job-Id': jobId,
      'X-Oracle-Job-Token': jobToken,
      'X-Oracle-Version': ORACLE_VERSION
    }
  });
}
