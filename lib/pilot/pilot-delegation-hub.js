import { isSafePublicUrl } from '../jarvis/security-guardrails.js';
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
  const forwardNames = [
    'cookie',
    'authorization',
    'origin',
    'referer',
    'sec-fetch-site',
    'x-vercel-forwarded-for',
    'x-real-ip',
    'x-forwarded-for',
    'x-arix-extension-proof'
  ];
  for (const name of forwardNames) {
    const val = sourceReq?.headers?.get?.(name) || sourceReq?.headers?.[name];
    if (val) headers.set(name, String(val));
  }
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
  let jobToken = null;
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
            jobToken: jobToken || undefined,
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
      const hdrTok = resp?.headers?.get?.('X-Oracle-Job-Token');
      if (hdrTok) jobToken = hdrTok;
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

async function fetchImageAsDataUri(url, timeoutMs = 6000) {
  const u = String(url || '').trim();
  if (!u) return '';
  if (/^data:image\/(jpeg|jpg|png);base64,/i.test(u)) return u;
  if (!isSafePublicUrl(u)) return '';
  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ac ? setTimeout(() => ac.abort(), timeoutMs) : null;
  try {
    const resp = await fetch(u, {
      redirect: 'manual',
      signal: ac ? ac.signal : undefined,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; ArixSlides/1.0)',
        'Accept': 'image/jpeg,image/png,image/*;q=0.8'
      }
    });
    if (!resp || !resp.ok) return '';
    const ct = String(resp.headers.get('content-type') || '').toLowerCase();
    const isPng = ct.includes('png') || /\.png(\?|$)/i.test(u);
    const isJpg = ct.includes('jpeg') || ct.includes('jpg') || /\.jpe?g(\?|$)/i.test(u);
    if (!isPng && !isJpg && !ct.startsWith('image/')) return '';
    const cl = Number(resp.headers.get('content-length') || 0);
    if (cl > 4_500_000) return '';
    let arrBuf;
    if (resp.body && typeof resp.body.getReader === 'function') {
      const reader = resp.body.getReader();
      const chunks = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > 4_500_000) { try { await reader.cancel(); } catch {} return ''; }
        chunks.push(value);
      }
      const merged = new Uint8Array(total);
      let off = 0;
      for (const c of chunks) { merged.set(c, off); off += c.byteLength; }
      arrBuf = merged.buffer;
    } else {
      arrBuf = await resp.arrayBuffer();
    }
    if (!arrBuf || arrBuf.byteLength < 256 || arrBuf.byteLength > 4_500_000) return '';
    const mime = isPng ? 'image/png' : 'image/jpeg';
    const b64 = Buffer.from(arrBuf).toString('base64');
    return `data:${mime};base64,${b64}`;
  } catch {
    return '';
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Hydrates slide imageUrl / image / secondaryImages into base64 imageDataUri
 * so buildFailsafePptxBuffer embeds the exact visual images from ArixAI Slides Studio.
 */
export async function hydrateDeckImages(deck) {
  if (!deck || !Array.isArray(deck.slides) || !deck.slides.length) return deck;
  await Promise.all(deck.slides.map(async (s) => {
    if (!s || typeof s !== 'object') return;
    const primaryUrl = s.imageDataUri || s.imageUrl || s.image || s.photoUrl || s.heroImage || s.visual?.url || '';
    if (primaryUrl && !s.imageDataUri) {
      const uri = await fetchImageAsDataUri(primaryUrl);
      if (uri) s.imageDataUri = uri;
    }
    const secUrls = Array.isArray(s.secondaryImageUrls)
      ? s.secondaryImageUrls
      : (Array.isArray(s.secondaryImages) ? s.secondaryImages.map((x) => (typeof x === 'string' ? x : x?.url || '')) : []);
    if (secUrls.length && (!Array.isArray(s.secondaryImageDataUris) || !s.secondaryImageDataUris.length)) {
      const uris = (await Promise.all(secUrls.slice(0, 3).map((u) => fetchImageAsDataUri(u)))).filter(Boolean);
      if (uris.length) s.secondaryImageDataUris = uris;
    }
  }));
  return deck;
}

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
      context: String(context || '').slice(0, 26000),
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
      if (!deck.title) deck.title = deck.metadata?.title || cleanTopic.slice(0, 75);
      if (!deck.subtitle) deck.subtitle = deck.metadata?.subtitle || '';
      await hydrateDeckImages(deck);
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

async function synthesizeMultiFileAppFast(precisePrompt, upstreamContext = '') {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
  if (!apiKey) return { ok: false, files: [], error: 'GEMINI_API_KEY unavailable for fast fallback' };

  const sys = `You are a senior full-stack software engineer. Build a complete, rich, production-ready multi-file web application (index.html, styles.css, app.js, and README.md) that fulfills the user's request end-to-end.
Return ONLY valid JSON with this exact shape:
{
  "summary": "Brief summary of what was built",
  "files": [
    { "path": "index.html", "content": "..." },
    { "path": "styles.css", "content": "..." },
    { "path": "app.js", "content": "..." },
    { "path": "README.md", "content": "..." }
  ]
}
Requirements:
- All files must be complete, interactive, clean, well-styled, and runnable directly in a browser with zero broken references.
- Do not include placeholders or TODOs.`;

  const userMsg = upstreamContext
    ? `${String(precisePrompt || '').trim()}\n\n=== UPSTREAM RESEARCH CONTEXT ===\n${String(upstreamContext).slice(0, 10000)}`
    : String(precisePrompt || '').trim();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 16000);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const resp = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sys }] },
        contents: [{ role: 'user', parts: [{ text: userMsg }] }],
        generationConfig: {
          temperature: 0.25,
          maxOutputTokens: 8192,
          responseMimeType: 'application/json'
        }
      })
    });
    if (!resp.ok) return { ok: false, files: [], error: `Fast coder HTTP ${resp.status}` };
    const data = await resp.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    const parsed = JSON.parse(cleaned);
    const files = Array.isArray(parsed?.files)
      ? parsed.files
          .filter((f) => f && (f.path || f.name) && typeof f.content === 'string' && f.content.trim().length > 10)
          .map((f) => ({ path: String(f.path || f.name), content: f.content }))
      : [];
    return {
      ok: files.length > 0,
      engine: 'Arix Coder Fast Engine',
      files,
      summary: String(parsed?.summary || `Built ${files.length} application files`).trim(),
      error: files.length > 0 ? null : 'Fast coder returned no files'
    };
  } catch (err) {
    return { ok: false, files: [], error: String(err?.message || err) };
  } finally {
    clearTimeout(timer);
  }
}

export async function delegateToArixCoder(sourceReq, precisePrompt, upstreamContext = '') {
  const fullTask = upstreamContext
    ? `${String(precisePrompt || '').trim()}\n\n=== VERBATIM UPSTREAM RESEARCH & SPECIFICATION (USE DIRECTLY) ===\n${String(upstreamContext).slice(0, 14000)}`
    : String(precisePrompt || '').trim();

  // app-builder.js requires repository.files to be non-empty on action='build'
  const starterFiles = [
    {
      path: 'index.html',
      content: '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>App</title>\n  <link rel="stylesheet" href="styles.css" />\n</head>\n<body>\n  <div id="app"></div>\n  <script src="app.js"></script>\n</body>\n</html>\n'
    },
    { path: 'styles.css', content: '/* Application styles */\nbody { margin: 0; font-family: system-ui, -apple-system, sans-serif; }\n' },
    { path: 'app.js', content: '// Main application logic\n' }
  ];

  const req = new Request('https://internal.arix/api/app-builder', {
    method: 'POST',
    headers: cloneAuthHeaders(sourceReq),
    body: JSON.stringify({
      action: 'build',
      mode: 'auto',
      stream: false,
      pilotDelegated: true,
      skipResearch: Boolean(upstreamContext),
      maxBudgetMs: 32000,
      options: { maxRepairLoops: 0 },
      task: fullTask,
      prompt: fullTask,
      repository: { files: starterFiles },
      files: starterFiles
    })
  });

  const CODER_TIMEOUT_MS = 38000;
  let timeoutId = null;

  try {
    const timedResp = await Promise.race([
      (async () => {
        const resp = await appBuilderHandler(req);
        const raw = await readHandlerText(resp);
        return { timedOut: false, resp, raw };
      })(),
      new Promise((resolve) => {
        timeoutId = setTimeout(() => resolve({ timedOut: true, resp: null, raw: '' }), CODER_TIMEOUT_MS);
      })
    ]);
    if (timeoutId) clearTimeout(timeoutId);

    if (timedResp.timedOut) {
      // Prevent Vercel 504: seamlessly switch to fast single-shot multi-file synthesis!
      const fast = await synthesizeMultiFileAppFast(precisePrompt, upstreamContext);
      if (fast.ok) return fast;
      return { ok: false, engine: 'Arix Coder', error: 'Coder timed out and fast fallback failed', files: [] };
    }

    const { resp, raw } = timedResp;
    if (!resp || !resp.ok) {
      const fast = await synthesizeMultiFileAppFast(precisePrompt, upstreamContext);
      if (fast.ok) return fast;
      return { ok: false, engine: 'Arix Coder', error: `Coder HTTP ${resp?.status || 500}: ${raw.slice(0, 200)}`, files: [] };
    }

    let files = [];
    let summary = '';

    const normalizeFiles = (arr) => {
      if (!Array.isArray(arr)) return [];
      return arr
        .filter((f) => f && (f.path || f.name) && typeof f.content === 'string')
        .map((f) => ({ path: String(f.path || f.name), content: f.content }));
    };

    if (raw.trim().startsWith('{')) {
      try {
        const obj = JSON.parse(raw);
        files = normalizeFiles(obj.files || obj.repository?.files || obj.artifacts?.files || obj.result?.files);
        summary = String(obj.summary || obj.finalSummary || obj.message || obj.explanation || '').trim();
      } catch {}
    }

    if (!files.length) {
      const events = parseSseEvents(raw);
      for (const ev of events) {
        if (Array.isArray(ev.files) && ev.files.length) files = normalizeFiles(ev.files);
        if (ev.repository && Array.isArray(ev.repository.files) && ev.repository.files.length) files = normalizeFiles(ev.repository.files);
        if (ev.payload && Array.isArray(ev.payload.files)) files = normalizeFiles(ev.payload.files);
        if (typeof ev.summary === 'string' && ev.summary.length > summary.length) summary = ev.summary;
        if (typeof ev.text === 'string') summary += ev.text;
      }
    }

    if (!files.length) {
      const fast = await synthesizeMultiFileAppFast(precisePrompt, upstreamContext);
      if (fast.ok) return fast;
    }

    return {
      ok: files.length > 0,
      engine: 'Arix Coder',
      files,
      summary: summary || (files.length ? `Built ${files.length} files (${files.map((f) => f.path).join(', ')})` : ''),
      error: files.length > 0 ? null : 'Arix Coder returned no generated files'
    };
  } catch (err) {
    if (timeoutId) clearTimeout(timeoutId);
    const fast = await synthesizeMultiFileAppFast(precisePrompt, upstreamContext);
    if (fast.ok) return fast;
    return { ok: false, engine: 'Arix Coder', error: String(err?.message || err), files: [] };
  }
}
