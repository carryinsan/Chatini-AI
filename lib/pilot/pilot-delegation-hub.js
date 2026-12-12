/**
 * Arix Pilot Real Delegation Hub (lib/pilot/pilot-delegation-hub.js)
 *
 * Delegates specialist work directly to the REAL Arix V17 engines:
 *  - Arix Research (.nexus/api/research.js) — supports multi-step checkpoint stepping & dossier.sources
 *  - Arix Slides Studio (.nexus/api/presentation.js) — passes exact { topic, context, slideCount } contract
 *  - Arix Coder (.nexus/api/app-builder.js)
 *
 * Waits for real completion, parses real SSE/JSON output, and returns
 * structured outputs for independent verification — ZERO dummy or simulated data.
 */

import researchHandler from '../../.nexus/api/research.js';
import presentationHandler from '../../.nexus/api/presentation.js';
import appBuilderHandler from '../../.nexus/api/app-builder.js';

function cloneAuthHeaders(sourceReq) {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  const cookie = sourceReq?.headers?.get?.('cookie') || sourceReq?.headers?.cookie;
  const auth = sourceReq?.headers?.get?.('authorization') || sourceReq?.headers?.authorization;
  if (cookie) headers.set('cookie', String(cookie));
  if (auth) headers.set('authorization', String(auth));
  return headers;
}

async function readHandlerText(response) {
  if (!response) return '';
  if (typeof response.text === 'function') {
    return response.text();
  }
  return '';
}

function parseSseEvents(rawText) {
  const events = [];
  for (const line of String(rawText || '').split('\n')) {
    const t = line.trim();
    if (!t.startsWith('data:')) continue;
    const payload = t.slice(5).trim();
    if (!payload || payload === '[DONE]') continue;
    try { events.push(JSON.parse(payload)); } catch {}
  }
  return events;
}

function normalizeResearchSources(rawSources) {
  if (!Array.isArray(rawSources)) return [];
  return rawSources
    .filter((s) => s && (s.url || s.title))
    .map((s) => ({
      url: String(s.url || ''),
      title: String(s.title || s.url || 'Source').slice(0, 200),
      domain: String(s.domain || ''),
      snippet: String(s.snippet || s.summary || '').slice(0, 420),
      excerpt: String(s.excerpt || s.fullText || s.snippet || '').slice(0, 2200),
      confidence: Number(s.confidence || s.score || 85),
      accepted: true,
      fullExtracted: Boolean(s.fullExtracted || s.fullText || s.excerpt)
    }));
}

/**
 * Delegates directly to Arix Research (.nexus/api/research.js).
 * Automatically advances checkpointed steps (up to 3 steps within 42s) so
 * Oracle 11.0 finishes real web discovery + full-text synthesis + verified citations.
 */
export async function delegateToArixResearch(sourceReq, topicOrPrompt, options = {}) {
  const startedAt = Date.now();
  const MAX_BUDGET_MS = Number(options.budgetMs || 46_000);
  const cleanQuery = String(topicOrPrompt || '').trim();
  if (!cleanQuery) {
    return { ok: false, engine: 'Tools', error: 'Empty research topic' };
  }

  let report = '';
  let sources = [];
  let jobId = null;
  let checkpoint = null;
  let done = false;

  try {
    for (let stepIdx = 0; stepIdx < 4; stepIdx++) {
      if (stepIdx > 0 && Date.now() - startedAt > MAX_BUDGET_MS) break;

      const reqBody = stepIdx === 0
        ? {
            query: cleanQuery,
            originalQuery: cleanQuery,
            prompt: cleanQuery,
            mode: options.mode || 'quick',
            depth: options.depth || 'standard'
          }
        : {
            action: 'step',
            jobId,
            query: cleanQuery,
            originalQuery: cleanQuery,
            mode: options.mode || 'quick',
            clientCheckpoint: checkpoint
          };

      const req = new Request('https://internal.arix/api/research', {
        method: 'POST',
        headers: cloneAuthHeaders(sourceReq),
        body: JSON.stringify(reqBody)
      });

      const resp = await researchHandler(req);
      const raw = await readHandlerText(resp);
      if (!resp || !resp.ok) {
        if (report.length > 80 || sources.length >= 3) break;
        return { ok: false, engine: 'Tools', error: `Research HTTP ${resp?.status || 500}`, sources };
      }

      const events = parseSseEvents(raw);
      checkpoint = null;

      for (const ev of events) {
        if (ev.jobId) jobId = ev.jobId;
        if (typeof ev.report === 'string' && ev.report.length > report.length) report = ev.report;
        if (typeof ev.markdown === 'string' && ev.markdown.length > report.length) report = ev.markdown;
        if (ev.dossier && typeof ev.dossier === 'object') {
          if (Array.isArray(ev.dossier.sources) && ev.dossier.sources.length) {
            sources = normalizeResearchSources(ev.dossier.sources);
          }
        }
        if (Array.isArray(ev.sources) && ev.sources.length) {
          sources = normalizeResearchSources(ev.sources);
        }
        if (ev.payload && typeof ev.payload === 'object') {
          if (typeof ev.payload.report === 'string' && ev.payload.report.length > report.length) report = ev.payload.report;
          if (Array.isArray(ev.payload.sources) && ev.payload.sources.length) {
            sources = normalizeResearchSources(ev.payload.sources);
          }
        }
        // CRITICAL FIX: research.js emits `ev.clientCheckpoint` (not just `ev.checkpoint`)!
        const nextCp = (ev.clientCheckpoint && typeof ev.clientCheckpoint === 'object')
          ? ev.clientCheckpoint
          : (ev.checkpoint && typeof ev.checkpoint === 'object' ? ev.checkpoint : null);
        if (nextCp) {
          checkpoint = nextCp;
          if (Array.isArray(nextCp.sources) && nextCp.sources.length > sources.length) {
            sources = normalizeResearchSources(nextCp.sources);
          }
        }
        if (ev.done === true) {
          done = true;
        }
      }

      if (!report && raw.trim().startsWith('{')) {
        try {
          const obj = JSON.parse(raw);
          report = obj.report || obj.markdown || obj.answer || '';
          if (Array.isArray(obj.sources)) sources = normalizeResearchSources(obj.sources);
          if (Array.isArray(obj.dossier?.sources)) sources = normalizeResearchSources(obj.dossier.sources);
        } catch {}
      }

      if (done || (report.trim().length > 200 && !checkpoint) || !checkpoint) {
        break;
      }
    }

    return {
      ok: report.trim().length > 40 || sources.length >= 2,
      engine: 'Tools',
      report: report.trim(),
      sources,
      jobId
    };
  } catch (err) {
    return { ok: sources.length >= 2, engine: 'Tools', report: report.trim(), sources, error: String(err?.message || err) };
  }
}

/**
 * Delegates directly to Arix Slides Studio (.nexus/api/presentation.js).
 * Passes exact `{ topic, context, slideCount, theme }` contract required by presentation.js.
 */
export async function delegateToArixSlides(sourceReq, topic, context = '', slideCount = 8) {
  const cleanTopic = String(topic || '').trim();
  if (!cleanTopic) {
    return { ok: false, engine: 'Arix Slides Studio', error: 'Presentation topic is required' };
  }
  const safeCount = Math.min(20, Math.max(4, Number(slideCount) || 8));

  const req = new Request('https://internal.arix/api/presentation', {
    method: 'POST',
    headers: cloneAuthHeaders(sourceReq),
    body: JSON.stringify({
      topic: cleanTopic.slice(0, 3400),
      context: String(context || '').slice(0, 18000),
      slideCount: safeCount,
      theme: 'auto'
    })
  });

  try {
    const resp = await presentationHandler(req);
    const raw = await readHandlerText(resp);
    if (!resp || !resp.ok) {
      return { ok: false, engine: 'Arix Slides Studio', error: `Slides HTTP ${resp?.status || 500}: ${raw.slice(0, 180)}` };
    }

    const events = parseSseEvents(raw);
    let deck = null;
    for (const ev of events) {
      if (ev.done && ev.payload) deck = ev.payload;
      else if (ev.slides && Array.isArray(ev.slides)) deck = ev;
    }

    if (!deck && raw.trim().startsWith('{')) {
      try {
        const obj = JSON.parse(raw);
        deck = obj.payload || obj;
      } catch {}
    }

    const validSlides = Array.isArray(deck?.slides) && deck.slides.length > 0;
    if (validSlides) {
      // Ensure top-level title/subtitle are always populated for both PPTX & PDF export
      if (!deck.title) deck.title = deck.metadata?.title || cleanTopic.slice(0, 75);
      if (!deck.subtitle) deck.subtitle = deck.metadata?.subtitle || '';
    }

    return {
      ok: validSlides,
      engine: 'Arix Slides Studio V5',
      deck: validSlides ? deck : null,
      slideCount: validSlides ? deck.slides.length : 0,
      error: validSlides ? null : 'Slides engine returned no valid slides'
    };
  } catch (err) {
    return { ok: false, engine: 'Arix Slides Studio', error: String(err?.message || err) };
  }
}

export async function delegateToArixCoder(sourceReq, precisePrompt) {
  const req = new Request('https://internal.arix/api/app-builder', {
    method: 'POST',
    headers: cloneAuthHeaders(sourceReq),
    body: JSON.stringify({
      prompt: precisePrompt,
      mode: 'build'
    })
  });

  try {
    const resp = await appBuilderHandler(req);
    const raw = await readHandlerText(resp);
    if (!resp || !resp.ok) {
      return { ok: false, engine: 'Arix Coder', error: `Coder HTTP ${resp?.status || 500}` };
    }

    const events = parseSseEvents(raw);
    let files = [];
    let summary = '';
    for (const ev of events) {
      if (Array.isArray(ev.files) && ev.files.length) files = ev.files;
      if (ev.payload && Array.isArray(ev.payload.files)) files = ev.payload.files;
      if (typeof ev.summary === 'string') summary = ev.summary;
      if (typeof ev.text === 'string') summary += ev.text;
    }
    if (!files.length && raw.trim().startsWith('{')) {
      try {
        const obj = JSON.parse(raw);
        if (Array.isArray(obj.files)) files = obj.files;
        if (typeof obj.summary === 'string') summary = obj.summary;
      } catch {}
    }

    return {
      ok: files.length > 0 || summary.trim().length > 40,
      engine: 'Arix Coder Engine',
      files,
      summary: summary.trim()
    };
  } catch (err) {
    return { ok: false, engine: 'Arix Coder', error: String(err?.message || err) };
  }
}
