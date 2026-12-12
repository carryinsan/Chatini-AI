/**
 * Arix Pilot Real Delegation Hub (lib/pilot/pilot-delegation-hub.js)
 *
 * Delegates specialist work directly to the REAL Arix V17 engines:
 *  - Arix Research (.nexus/api/research.js)
 *  - Arix Slides Studio (.nexus/api/presentation.js + .nexus/api/pptx-export.js)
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

export async function delegateToArixResearch(sourceReq, precisePrompt) {
  const req = new Request('https://internal.arix/api/research', {
    method: 'POST',
    headers: cloneAuthHeaders(sourceReq),
    body: JSON.stringify({
      prompt: precisePrompt,
      query: precisePrompt,
      depth: 'deep',
      mode: 'oracle'
    })
  });

  try {
    const resp = await researchHandler(req);
    const raw = await readHandlerText(resp);
    if (!resp || !resp.ok) {
      return { ok: false, engine: 'Arix Research', error: `Research HTTP ${resp?.status || 500}` };
    }

    const events = parseSseEvents(raw);
    let report = '';
    let sources = [];
    for (const ev of events) {
      if (typeof ev.report === 'string' && ev.report.length > report.length) report = ev.report;
      if (typeof ev.markdown === 'string' && ev.markdown.length > report.length) report = ev.markdown;
      if (typeof ev.text === 'string') report += ev.text;
      if (Array.isArray(ev.sources) && ev.sources.length) sources = ev.sources;
      if (ev.payload && typeof ev.payload === 'object') {
        if (typeof ev.payload.report === 'string') report = ev.payload.report;
        if (Array.isArray(ev.payload.sources)) sources = ev.payload.sources;
      }
    }

    if (!report && raw.trim().startsWith('{')) {
      try {
        const obj = JSON.parse(raw);
        report = obj.report || obj.markdown || obj.answer || '';
        if (Array.isArray(obj.sources)) sources = obj.sources;
      } catch {}
    }

    return {
      ok: report.trim().length > 40,
      engine: 'Arix Research (Oracle 11.0)',
      report: report.trim(),
      sources
    };
  } catch (err) {
    return { ok: false, engine: 'Arix Research', error: String(err?.message || err) };
  }
}

export async function delegateToArixSlides(sourceReq, precisePrompt, slideCount = 8) {
  const req = new Request('https://internal.arix/api/presentation', {
    method: 'POST',
    headers: cloneAuthHeaders(sourceReq),
    body: JSON.stringify({
      prompt: precisePrompt,
      slideCount,
      theme: 'auto'
    })
  });

  try {
    const resp = await presentationHandler(req);
    const raw = await readHandlerText(resp);
    if (!resp || !resp.ok) {
      return { ok: false, engine: 'Arix Slides Studio', error: `Slides HTTP ${resp?.status || 500}` };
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
