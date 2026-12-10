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
    await fetch(`${url}/set/arix:oracle11:doc:${encodeURIComponent(docKey)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: JSON.stringify(entry), ex: 86400 * 2 })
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
    await fetch(`${url}/set/arix:oracle11:job:${encodeURIComponent(job.jobId)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: serialized, ex: 86400 * 3 })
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

async function fetchCoordinated(url, options = {}, timeoutMs = 12000, deadline = Date.now() + 30000, parentSignal = null) {
  const budgetMs = Math.min(timeoutMs, Math.max(1500, remainingMs(deadline)));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), budgetMs);
  const onParentAbort = () => ctrl.abort();
  if (parentSignal) {
    if (parentSignal.aborted) { clearTimeout(timer); throw new Error('Research job cancelled'); }
    parentSignal.addEventListener('abort', onParentAbort, { once: true });
  }
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
    if (parentSignal) parentSignal.removeEventListener('abort', onParentAbort);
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
async function callModelJson({ system, user, deadline, signal, temperature = 0.15, maxTokens = 6144 }) {
  const geminiKeys = getGeminiKeys();
  const groqKeys = getGroqKeys();

  for (const model of [GEMINI_RESEARCH_MODEL, GEMINI_FALLBACK_MODEL, GEMINI_LITE_MODEL]) {
    for (const key of geminiKeys) {
      if (remainingMs(deadline) < 2000 || signal?.aborted) break;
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
        }, 16000, deadline, signal);
        if (!res.ok) continue;
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
        const parsed = safeJsonParse(text, null);
        if (parsed) return parsed;
      } catch {}
    }
  }

  for (const groqModel of [GROQ_RESEARCH_MODEL, GROQ_FAST_MODEL]) {
    for (const key of groqKeys) {
      if (remainingMs(deadline) < 1800 || signal?.aborted) break;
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
              { role: 'user', content: user.slice(0, 18000) }
            ]
          })
        }, 15000, deadline, signal);
        if (!res.ok) continue;
        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content || '';
        const parsed = safeJsonParse(text, null);
        if (parsed) return parsed;
      } catch {}
    }
  }
  return null;
}

async function callModelText({ system, user, deadline, signal, temperature = 0.25, maxTokens = 8192 }) {
  const geminiKeys = getGeminiKeys();
  const groqKeys = getGroqKeys();

  for (const model of [GEMINI_RESEARCH_MODEL, GEMINI_FALLBACK_MODEL, GEMINI_LITE_MODEL]) {
    for (const key of geminiKeys) {
      if (remainingMs(deadline) < 2200 || signal?.aborted) break;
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
        }, 28000, deadline, signal);
        if (!res.ok) continue;
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
        if (text && text.trim().length > 80) return text.trim();
      } catch {}
    }
  }

  for (const groqModel of [GROQ_RESEARCH_MODEL, GROQ_FAST_MODEL]) {
    for (const key of groqKeys) {
      if (remainingMs(deadline) < 1800 || signal?.aborted) break;
      try {
        // Bound payload for Groq TPM limits while preserving the full user prompt at the top
        const boundedUser = user.length > 22000 ? user.slice(0, 22000) : user;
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
        }, 24000, deadline, signal);
        if (!res.ok) continue;
        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content || '';
        if (text && text.trim().length > 80) return text.trim();
      } catch {}
    }
  }
  return null;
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
async function reviewQueryBankWithLLM({ coreSearchTopic, subquestions, queryBank, deadline, signal }) {
  if (!queryBank.length || remainingMs(deadline) < 7500 || signal?.aborted) {
    return { queries: queryBank, reviewed: false, improvedCount: 0 };
  }

  const sampleList = queryBank.slice(0, 32).map(q =>
    `${q.query_id} [${q.query_class} | ${q.subquestion_id} | w${q.wave}]: ${q.exact_query}`
  ).join('\n');

  const system = `You are ArixAI Research Independent Semantic Query Reviewer.
Audit the candidate search queries for a research investigation on "${coreSearchTopic}".
Rules:
1. Flag ONLY queries that are redundant, overly generic, off-topic, exceed 14 words, or collapse distinct concepts (e.g., merging two separate entities or metrics into one vague phrase).
2. For each flagged query_id, propose a sharper, cleaner, search-engine-ready replacement exact_query (4-11 words) that stays strictly on topic.
3. Preserve quoted phrases, site: operators, and counter-evidence / limitations queries. NEVER remove critical/counter-evidence queries.
Return strict JSON: { "improvements": [{ "query_id": "Q005", "improved_query": "...", "reason": "..." }] }`;

  const user = `CORE SEARCH TOPIC: "${coreSearchTopic}"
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
  // Hard cap LLM planner at 8.5s so Stage 4 search ALWAYS has a full discovery window!
  const llmPlannerDeadline = Math.min(deadline, Date.now() + 8500);

  const system = `You are ArixAI Research Adaptive Query Planner.
Design a 100% prompt-adaptive investigation plan, custom subquestions, natural search queries, and an organic report blueprint tailored strictly to the user's exact prompt — NEVER use rigid search presets or generic academic filler (never invent irrelevant "Official Documents & Records", "Regulatory & Governance", or "Real-World Case Studies" angles unless the user actually asked for them).

RULES:
1. PROMPT-NATIVE SUBQUESTIONS: Create 4 to 7 concrete subquestions (SQ01..SQ07) derived directly from the exact questions, entities, constraints, dates, and deliverables in the user's prompt.
2. FULLY ADAPTIVE SEARCH QUERIES: Organize 12 to 24 natural, high-precision web search queries (4 to 11 words each) into 3 to 6 adaptive search angles tailored specifically to THIS prompt's exact entities, named sources, dates/timeframes, disputes, and data needs.
3. NEVER copy raw personal data rows (like scorecards) or meta-instructions into search queries. Keep every exact_query clean and search-engine ready.
4. Include at least one angle that checks counter-evidence, disputes, or opposing perspectives relevant to the user's actual prompt.
5. ADAPTIVE REPORT STRUCTURE: Propose 4 to 7 tailored section titles that directly answer EVERY deliverable in the user's original prompt.
Return strict JSON.`;

  const user = `USER'S FULL ORIGINAL PROMPT:
"""
${String(originalQuery || coreSearchTopic).slice(0, 7500)}
"""
CORE SEARCH TOPIC: "${coreSearchTopic}"
DETECTED INTENT: ${intentProfile.intentLabel} (${intentProfile.intentType})
${intentProfile.directQuestions.length ? `EXPLICIT USER QUESTIONS:\n${intentProfile.directQuestions.map(q => `- ${q}`).join('\n')}` : ''}
${intentProfile.comparedEntities.length ? `COMPARED ENTITIES: ${intentProfile.comparedEntities.join(' vs ')}` : ''}
${continuationInstruction ? `CONTINUATION FOCUS: "${continuationInstruction}"` : ''}
DOMAIN: ${classification.domain} | TIMEFRAME: ${classification.timeframe}

Generate ${Math.min(24, Math.max(12, Math.floor(budget.initialQueries * 0.7)))} fully adaptive, prompt-specific search queries and custom subquestions in strict JSON:
{
  "scope": "One crisp formal sentence defining the exact research scope",
  "subquestions": [
    { "id": "SQ01", "question": "Concrete prompt-specific question to answer", "priority": "high" }
  ],
  "report_structure": ["Tailored Section 1", "Tailored Section 2", "Tailored Section 3"],
  "live_presets": [
    {
      "label": "Prompt-Specific Search Angle Name",
      "rationale": "Why this search angle directly retrieves evidence for the user's prompt",
      "query_class": "foundational|investigative|evidence_discovery|comparative|critical|discovery_expansion",
      "category": "overview|primary_data|official|mechanisms|technical|limitations|counter_evidence|emerging_future|comparative|quantitative|regulatory",
      "queries": [
        {
          "exact_query": "concise high-yield search query (4-11 words)",
          "subquestion_id": "SQ01",
          "wave": 1,
          "priority": "high|medium"
        }
      ]
    }
  ]
}`;

  const llmPlan = await callModelJson({ system, user, deadline: llmPlannerDeadline, signal, temperature: 0.2, maxTokens: 3200 });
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

  if (llmPlan && Array.isArray(llmPlan.live_presets)) {
    llmPlan.live_presets.forEach((preset, pIdx) => {
      const pId = `LIVE${String(pIdx + 1).padStart(2, '0')}`;
      const pLabel = String(preset?.label || `Live Strategy ${pIdx + 1}`).trim().slice(0, 90);
      const pRationale = String(preset?.rationale || 'Tailored live search strategy').trim().slice(0, 200);
      const pClass = preset?.query_class || 'investigative';
      const pCat = preset?.category || 'mechanisms';
      const pQueries = [];
      for (const q of (Array.isArray(preset?.queries) ? preset.queries : [])) {
        const qText = typeof q === 'string' ? q.trim() : String(q?.exact_query || '').trim();
        if (!qText || qText.length < 5) continue;
        pQueries.push(qText);
        combinedCandidates.push({
          exact_query: qText,
          query_class: (typeof q === 'object' && q?.query_class) ? q.query_class : pClass,
          category: (typeof q === 'object' && q?.category) ? q.category : pCat,
          subquestion_id: (typeof q === 'object' && q?.subquestion_id) ? q.subquestion_id : (det.subquestions[0]?.id || 'SQ01'),
          objective: pRationale,
          preset_id: pId,
          preset_label: pLabel,
          preset_source: 'llm_live_preset',
          wave: (typeof q === 'object' && Number(q?.wave) >= 1 && Number(q?.wave) <= 4) ? Number(q.wave) : 1,
          priority: (typeof q === 'object' && q?.priority === 'medium') ? 'medium' : 'high',
          priority_score: scoreQueryPriority({
            relevance: 0.95,
            gapImportance: 0.92,
            authorityNeed: pClass === 'evidence_discovery' ? 0.94 : 0.84,
            novelty: 0.90,
            uncertaintyReduction: pClass === 'critical' ? 0.94 : 0.84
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
        subquestion_id: q.subquestion_id || det.subquestions[0]?.id || 'SQ01',
        objective: String(q.objective || 'Targeted live research investigation').slice(0, 180),
        preset_id: 'LIVE01',
        preset_label: 'Adaptive Live Search',
        preset_source: 'llm_live_preset',
        wave: Number(q.wave) >= 1 && Number(q.wave) <= 4 ? Number(q.wave) : 1,
        priority: q.priority === 'high' ? 'high' : 'medium',
        priority_score: scoreQueryPriority({
          relevance: 0.92,
          gapImportance: q.priority === 'high' ? 0.90 : 0.74,
          authorityNeed: q.query_class === 'evidence_discovery' ? 0.92 : 0.80,
          novelty: 0.88,
          uncertaintyReduction: q.query_class === 'critical' ? 0.92 : 0.80
        })
      });
    }
  }

  // Adaptive Query Policy: when LLM adaptive queries succeeded, NEVER flood Wave 1-2 with rigid preset templates!
  // Only append lightweight prompt-adaptive fallback queries at Wave 3+ if more queries are needed.
  const hasRichAdaptive = combinedCandidates.length >= 6;
  const detFallback = hasRichAdaptive
    ? det.queryBank
        .filter(q => q.preset_source === 'live_adaptive')
        .slice(0, Math.max(0, budget.initialQueries - combinedCandidates.length))
        .map(q => ({ ...q, wave: Math.max(3, q.wave || 3), priority_score: Math.min(0.76, q.priority_score || 0.72) }))
    : det.queryBank;
  combinedCandidates.push(...detFallback);
  const validated = validateAndCriticQueryBank(combinedCandidates, classification, budget.initialQueries, {
    subquestions: activeSubquestions,
    enforceQuotas: !hasRichAdaptive
  });

  // Independent LLM Semantic Query Reviewer (ONLY if generous time remains so search is NEVER starved!)
  const reviewDeadline = Math.min(deadline, Date.now() + 4500);
  const reviewed = (remainingMs(deadline) >= 15000 && !signal?.aborted)
    ? await reviewQueryBankWithLLM({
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
// REPORT SYNTHESIS ENGINE 4.0 (ADAPTIVE USER-QUERY-FIRST + PROTECTED BUDGET)
// ============================================================================
async function synthesizeVerifiedReport({ rawUserPrompt, coreSearchTopic, classification, plan, sources, claims, coverageMatrix, gaps, deadline, signal }) {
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

  const covBlock = (coverageMatrix || []).map(r =>
    `- ${r.subquestion_id} (${r.condition.toUpperCase()}): ${r.question} (${r.claimsCount} claims, ${r.independentSourcesCount} independent sources)`
  ).join('\n');

  const sourceList = topSources.map(s =>
    `[${s.source_id}] ${s.title} (${s.domain}, doc_type=${s.documentType}, extraction=${s.extractionStatus}, date=${s.publishedDate || 'n/a'}) — ${s.originalUrl}`
  ).join('\n');

  const intentProfile = plan?.intentProfile || analyzeQueryIntentProfile(rawUserPrompt || coreSearchTopic, classification);
  const adaptiveOutline = Array.isArray(plan?.adaptiveReportStructure) && plan.adaptiveReportStructure.length
    ? plan.adaptiveReportStructure.map((h, i) => `${i + 1}. ${h}`).join('\n')
    : '';

  // Include compact excerpts from up to 24 diverse full/partial + query-relevant sources across the full pool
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

  // Tier 1: Full rich synthesis (full prompt + claims + 24 excerpts + 60 sources)
  let report = await callModelText({ system, user: userTier1, deadline, signal, temperature: 0.22, maxTokens: 8192 });
  if (report) return report;

  // Tier 2: Compact high-signal retry (guarantees fit under tight TPM limits like Groq while keeping the FULL user prompt)
  if (!signal?.aborted) {
    const compactRetryDeadline = Math.max(deadline, Date.now() + 14_000);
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
    if (report) return report;
  }

  // Tier 3: Ultra-focused failsafe retry (ensures user prompt is ALWAYS answered by an LLM if any key is alive)
  if (!signal?.aborted) {
    const emergencyDeadline = Math.max(deadline, Date.now() + 10_000);
    const userTier3 = `Answer the following user prompt directly, thoroughly, and analytically using the user's supplied facts and the retrieved source snippets below. Cite source IDs like [S001] where relevant.

USER PROMPT:
${String(rawUserPrompt || coreSearchTopic).slice(0, 7500)}

RETRIEVED SOURCES:
${topSources.slice(0, 10).map(s => `[${s.source_id}] ${s.title} (${s.domain}): ${(s.snippet || '').slice(0, 220)}`).join('\n')}`;
    report = await callModelText({ system: 'You are ArixAI Research Report Writer. Answer the user prompt directly, thoroughly, and accurately using the provided data and sources.', user: userTier3, deadline: emergencyDeadline, signal, temperature: 0.2, maxTokens: 3200 });
    if (report) return report;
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
  return sections.join('\n\n');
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

async function executeOraclePipeline({ job, previousDossier, continuationAction, continuationInstruction, resumeCheckpoint, send, signal }) {
  const stepStartMs = Date.now();
  const budget = getResearchBudget(job.mode, job.originalQuery);
  const stepDeadline = stepStartMs + budget.stepDeadlineMs;
  // Protected synthesis reserve: discovery/extraction MUST yield before this cutoff so synthesis NEVER starves!
  const workCutoff = stepDeadline - Math.min(budget.synthesisReserveMs, Math.floor(budget.stepDeadlineMs * 0.42));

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

  // Stage 4: Multi-Wave Arix Search Discovery (Guaranteed Search Floor + Zero-Source Failsafe)
  if (!isResumeSynthesize) {
  const initialWaves = Math.min(4, budget.searchWaves || 4);
  const waveNames = {
    1: 'Executing live adaptive search presets',
    2: 'Investigating data, methods, and comparisons',
    3: 'Finding official reports and primary studies',
    4: 'Checking limitations and counterarguments'
  };
  // Adaptive phase partitioning: give Discovery up to 18.5s with high concurrency (up to 12) so 30-50+ queries finish cleanly without deadline_exceeded!
  const discoveryTargetSources = budget.mode === 'quick' ? 28 : (budget.mode === 'standard' ? 45 : 65);
  const effectiveSearchCutoff = Math.min(
    Math.max(workCutoff - 10_000, stepStartMs + 22_000),
    Date.now() + 18_500
  );
  const searchConcurrency = Math.min(12, Math.max(8, (budget.concurrency || 6) + 4));

  for (let wave = 1; wave <= initialWaves; wave++) {
    if (remainingMs(effectiveSearchCutoff) < 3500 || signal?.aborted) break;
    if (wave >= 2 && registry.getAll().length >= discoveryTargetSources) break;
    const waveQueries = allQueries
      .filter(q => q.wave === wave && q.status === 'pending')
      .sort((a, b) => {
        const aLive = a.preset_source === 'llm_live_preset' ? 1 : 0;
        const bLive = b.preset_source === 'llm_live_preset' ? 1 : 0;
        if (aLive !== bLive) return bLive - aLive;
        return (b.priority_score || 0) - (a.priority_score || 0);
      });
    if (!waveQueries.length) continue;

    logEvent(PIPELINE_STAGES_10[3], waveNames[wave] || `Search wave ${wave}`, `${waveNames[wave]} (${waveQueries.length} searches)...`, 'running', { wave });

    const waveMaxPages = (wave === 1 && waveQueries.length <= 14) ? budget.maxPaginationPages : 1;
    await parallelMap(waveQueries, async (qObj) => {
      // Pre-launch guard: never launch a query with < 3.5s left just to fail with deadline_exceeded
      if (remainingMs(effectiveSearchCutoff) < 3500 || signal?.aborted) {
        qObj.status = 'skipped_budget';
        qObj.execution_status = 'skipped_budget';
        qObj.failure_reason = null;
        return;
      }
      qObj.status = 'running';
      qObj.execution_status = 'running';
      // Grace finish deadline: once launched, give each in-flight search at least 5.5s to complete cleanly
      const queryDeadline = Math.max(effectiveSearchCutoff, Math.min(stepDeadline - 12_000, Date.now() + 5_500));
      let res = await searchArixDiscovery(qObj.exact_query, budget.resultsPerQuery, queryDeadline, signal, {
        maxPages: waveMaxPages,
        coreSearchTopic
      });
      // Single fast retry if a transient deadline/timeout occurred and healthy budget remains
      if (!res.ok && (res.error === 'deadline_exceeded' || res.error === 'timeout') && remainingMs(stepDeadline) > 16_000 && !signal?.aborted) {
        const retryDeadline = Math.min(stepDeadline - 12_000, Date.now() + 5_000);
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
    logEvent(PIPELINE_STAGES_10[3], `Found ${uniqueNow} unique sources`, `Discovered ${uniqueNow} clean, unique sources so far (${registry.rawResultCount} results checked).`, 'done', {
      wave,
      rawResults: registry.rawResultCount,
      uniqueSources: uniqueNow,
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

  // Checkpoint check: if deep/exhaustive mode still has pending initial-wave queries and global budget remains, checkpoint cleanly!
  const remainingPendingInitial = allQueries.filter(q => q.wave <= initialWaves && q.status === 'pending').length;
  const elapsedGlobalNow = globalElapsedBeforeStep + (Date.now() - stepStartMs);
  if (
    remainingPendingInitial >= 8 &&
    registry.getAll().length < 15 &&
    budget.maxCheckpoints > stepCount &&
    elapsedGlobalNow < budget.totalBudgetMs - budget.synthesisReserveMs &&
    !signal?.aborted &&
    remainingMs(workCutoff) < 4500
  ) {
    job.status = 'checkpointed';
    job.checkpoint = {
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
    logEvent(PIPELINE_STAGES_10[3], 'Saving progress', `Saved ${registry.getAll().length} sources; continuing next search batch automatically...`, 'running');
    send({
      checkpointed: true,
      done: false,
      jobId: job.jobId,
      stage: PIPELINE_STAGES_10[3],
      stepCount,
      nextStepUrl: `/api/research/${job.jobId}/step`,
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

  // Dedicated Synthesis Checkpoint: when Redis is active and < 20s remains before Stage 9,
  // hand off to a fresh step so the Report Writer AI gets a full, uninterrupted synthesis window!
  if (
    !isResumeSynthesize &&
    hasUpstashRedis() &&
    remainingMs(stepDeadline) < 20_000 &&
    stepCount < (budget.maxCheckpoints || 3) + 2 &&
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
    logEvent(PIPELINE_STAGES_10[8], 'Preparing final report', `Collected ${fullDiscoveryPool.length} sources and ${claims.length} verified findings; opening dedicated synthesis window...`, 'running');
    send({
      checkpointed: true,
      done: false,
      jobId: job.jobId,
      stage: 'synthesize',
      stepCount,
      nextStepUrl: `/api/research/${job.jobId}/step`,
      uniqueSources: fullDiscoveryPool.length
    });
    return;
  }

  // Stage 9: Adaptive User-Query-First Verified Report Synthesis (PROTECTED BUDGET — NEVER STARVES!)
  const synthesisDeadline = Math.max(stepDeadline, Date.now() + Math.max(budget.synthesisReserveMs, 26_000));
  const reportOnlyDeadline = Math.max(Date.now() + 24_000, synthesisDeadline - 3_500);
  logEvent(PIPELINE_STAGES_10[8], 'Writing your research report', `Writing your tailored report from ${claims.length} verified findings and ${fullDiscoveryPool.length} clean sources...`, 'running');
  const report = await synthesizeVerifiedReport({
    rawUserPrompt: job.originalQuery,
    coreSearchTopic,
    classification,
    plan,
    sources: fullDiscoveryPool,
    claims,
    coverageMatrix,
    gaps,
    deadline: reportOnlyDeadline,
    signal
  });

  // Stage 10: Three Independent Verification Audits (Audit A, Audit B with protected window, Rigorous Audit C)
  const auditBDeadline = Math.max(synthesisDeadline, Date.now() + 5_500);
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
export default async function handler(req) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204 });

  const urlObj = new URL(req.url);
  const pathParts = urlObj.pathname.replace(/^\/api\/research\/?/i, '').split('/').filter(Boolean);

  // GET /api/research/:jobId or GET /api/research/:jobId/events
  if (req.method === 'GET' && pathParts.length >= 1) {
    const jobId = pathParts[0];
    const sub = pathParts[1] || '';
    const job = await loadJobCheckpoint(jobId);
    if (!job) {
      return new Response(JSON.stringify({ ok: false, error: 'Research job not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (sub === 'events') {
      return new Response(JSON.stringify({ ok: true, jobId, status: job.status, stage: job.stage, persistenceMode: job.persistenceMode, events: job.events || [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    return new Response(JSON.stringify({ ok: true, job }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  // POST /api/research/:jobId/cancel
  if (req.method === 'POST' && pathParts.length === 2 && pathParts[1] === 'cancel') {
    const jobId = pathParts[0];
    const ctrl = ACTIVE_CONTROLLERS.get(jobId);
    if (ctrl) ctrl.abort();
    const job = await loadJobCheckpoint(jobId);
    if (job) {
      job.status = 'cancelled';
      await saveJobCheckpoint(job);
    }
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

  let body = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  let previousDossier = body.previousDossier || null;
  let continuationAction = String(body.continuationAction || '').trim();
  let continuationInstruction = String(body.continuationInstruction || '').trim();
  let originalQuery = String(body.originalQuery || body.query || '').trim();
  let resumeCheckpoint = null;
  let existingJob = null;

  // Handle POST /api/research/:jobId/step (true durable cursor continuation) or /resume
  if (pathParts.length === 2 && (pathParts[1] === 'step' || pathParts[1] === 'resume')) {
    const prevJob = await loadJobCheckpoint(pathParts[0]);
    if (prevJob) {
      if (pathParts[1] === 'step' && prevJob.checkpoint) {
        existingJob = prevJob;
        resumeCheckpoint = prevJob.checkpoint;
        originalQuery = prevJob.originalQuery || prevJob.query;
        body.mode = prevJob.mode;
      } else if (prevJob.dossier) {
        previousDossier = prevJob.dossier;
        continuationAction = continuationAction || 'investigate_gaps';
        continuationInstruction = continuationInstruction || 'Investigate remaining missing evidence';
        originalQuery = originalQuery || prevJob.originalQuery || prevJob.query;
        body.mode = body.mode || prevJob.mode;
      }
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
  const job = existingJob || {
    jobId,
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
      'X-Oracle-Version': ORACLE_VERSION
    }
  });
}
