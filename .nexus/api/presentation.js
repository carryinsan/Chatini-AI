export const config = { runtime: 'edge' };
export const maxDuration = 300;

// ============================================================================
// ARIXAI PRESENTATION STUDIO — V4 (Arix AI Studio Pro v8)
// - Unlimited custom user-demanded length (1 to 60 slides) with chunked
//   parallel batch generation so long decks never truncate.
// - 12 broadcast-grade 16:9 slide archetypes with anti-monotony rhythm control.
// - LIVE IMAGE SEARCH ONLY (Wikimedia, Openverse, Unsplash, Pexels, Tavily).
//   Strictly ZERO AI image generation & ZERO fake procedural SVG art.
// - Per-slide AI co-editor action (`action: 'edit_slide'`).
// - Preserves full SSE contract: { log }, { done: true, payload }, { error }.
// ============================================================================
import { searchLiveImages } from './image-search.js';

const VERSION = 'arix-presentation-4.0.0';
const DEFAULT_SLIDE_COUNT = 12;
const MIN_SLIDES = 1;
const MAX_SLIDES = 60;
const BATCH_SIZE = 8;
const MAX_TOPIC_CHARS = 3000;
const MAX_CONTEXT_CHARS = 18000;
const GEMINI_MODEL_PRIMARY = process.env.GEMINI_PRESENTATION_MODEL || 'gemini-2.5-flash';
const GEMINI_MODEL_FALLBACK = process.env.GEMINI_PRESENTATION_FALLBACK_MODEL || 'gemini-2.0-flash';
const GROQ_MODEL = process.env.GROQ_PRESENTATION_MODEL || 'llama-3.3-70b-versatile';
const REQUEST_TIMEOUT_MS = 65_000;

export const LAYOUTS_V4 = Object.freeze([
  'title_slide',
  'section_divider',
  'split_image_text',
  'split_text_image',
  'full_image_quote',
  'kpi_spotlight',
  'comparison_matrix',
  'timeline_roadmap',
  'data_chart',
  'bento_grid',
  'bullet_points',
  'closing_cta'
]);

const IMAGE_LAYOUTS = new Set([
  'title_slide',
  'section_divider',
  'split_image_text',
  'split_text_image',
  'full_image_quote',
  'closing_cta'
]);

export const THEME_PALETTES = Object.freeze([
  { id: 'obsidian-aurora', name: 'Obsidian Aurora', mode: 'dark', bg: '#080D1A', surface: '#111A2E', surfaceAlt: '#17233D', ink: '#F8FAFC', muted: '#CBD5E1', a: '#38BDF8', b: '#A78BFA', c: '#34D399', headingFont: 'Segoe UI', bodyFont: 'Segoe UI' },
  { id: 'swiss-paper', name: 'Swiss Editorial', mode: 'light', bg: '#F7F6F2', surface: '#FFFFFF', surfaceAlt: '#EEF0F4', ink: '#0F172A', muted: '#334155', a: '#1D4ED8', b: '#0F766E', c: '#B45309', headingFont: 'Georgia', bodyFont: 'Segoe UI' },
  { id: 'deep-cobalt', name: 'Deep Cobalt', mode: 'dark', bg: '#061121', surface: '#0E1F3A', surfaceAlt: '#152B4D', ink: '#F8FAFC', muted: '#CBD5E1', a: '#60A5FA', b: '#2DD4BF', c: '#C084FC', headingFont: 'Segoe UI', bodyFont: 'Segoe UI' },
  { id: 'executive-gold', name: 'Executive Gold', mode: 'dark', bg: '#0F0C08', surface: '#1C1610', surfaceAlt: '#261E16', ink: '#FFFDF7', muted: '#DDD2BE', a: '#F59E0B', b: '#FBBF24', c: '#FB923C', headingFont: 'Georgia', bodyFont: 'Segoe UI' },
  { id: 'forest-ink', name: 'Forest Ink', mode: 'dark', bg: '#06130E', surface: '#0D221A', surfaceAlt: '#133025', ink: '#F0FDF4', muted: '#C7E2D6', a: '#34D399', b: '#22D3EE', c: '#A3E635', headingFont: 'Segoe UI', bodyFont: 'Segoe UI' },
  { id: 'editorial-warm', name: 'Editorial Warm', mode: 'light', bg: '#FCF9F2', surface: '#FFFFFF', surfaceAlt: '#F3ECE1', ink: '#1C1917', muted: '#44403C', a: '#C2410C', b: '#0F766E', c: '#B45309', headingFont: 'Georgia', bodyFont: 'Segoe UI' }
]);

function cleanString(value, maxChars = 4000) {
  if (value == null) return '';
  return String(value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxChars);
}

function strictCharLimit(value, maxChars) {
  const text = cleanString(value, maxChars + 40);
  if (text.length <= maxChars) return text;
  const room = Math.max(1, maxChars - 3);
  const sliced = text.slice(0, room).trim();
  const cut = sliced.lastIndexOf(' ');
  return `${(cut > Math.floor(room * 0.62) ? sliced.slice(0, cut) : sliced).trim()}...`;
}

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function detectSlideCount(input) {
  if (input && input.slideCount != null && Number.isFinite(Number(input.slideCount)) && Number(input.slideCount) > 0) {
    return clampInt(input.slideCount, MIN_SLIDES, MAX_SLIDES, DEFAULT_SLIDE_COUNT);
  }
  const text = `${input?.topic || ''} ${input?.context || ''}`;
  const m = text.match(/(?:^|\b)(\d{1,2})\s*(?:-|–|—)?\s*(?:slide|slides|page|pages|cards)\b/i);
  if (m) return clampInt(m[1], MIN_SLIDES, MAX_SLIDES, DEFAULT_SLIDE_COUNT);
  const mins = text.match(/(?:^|\b)(\d{1,2})\s*(?:-|–|—)?\s*(?:min|mins|minute|minutes)\b/i);
  if (mins) return clampInt(Math.round(Number(mins[1]) * 1.4), MIN_SLIDES, MAX_SLIDES, DEFAULT_SLIDE_COUNT);
  if (/\b(brief|short|quick|summary|exec|executive)\b/i.test(text)) return 8;
  if (/\b(deep|comprehensive|masterclass|detailed|complete|full course|exhaustive)\b/i.test(text)) return 18;
  return DEFAULT_SLIDE_COUNT;
}

function chooseTheme(topic, requestedThemeId = '') {
  if (requestedThemeId) {
    const exact = THEME_PALETTES.find(t => t.id === requestedThemeId || t.name.toLowerCase() === String(requestedThemeId).toLowerCase());
    if (exact) return exact;
  }
  const t = String(topic || '').toLowerCase();
  if (/\b(academic|research|history|law|literature|education|school|policy|report)\b/.test(t)) return THEME_PALETTES[1]; // Swiss Editorial
  if (/\b(climate|sustainability|biology|nature|environment|health|agriculture|green)\b/.test(t)) return THEME_PALETTES[4]; // Forest Ink
  if (/\b(finance|luxury|investor|revenue|strategy|board|executive|wealth|business)\b/.test(t)) return THEME_PALETTES[3]; // Executive Gold
  if (/\b(culture|art|food|travel|design|brand|story|humanities)\b/.test(t)) return THEME_PALETTES[5]; // Editorial Warm
  if (/\b(cloud|cyber|enterprise|data|saas|architecture|engineering)\b/.test(t)) return THEME_PALETTES[2]; // Deep Cobalt
  return THEME_PALETTES[0]; // Obsidian Aurora
}

function safeJSONParse(value) {
  if (value && typeof value === 'object') return value;
  const text = String(value || '').trim();
  if (!text) return null;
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
  return null;
}

function getGeminiKeys() {
  return [
    process.env.GEMINI_API_KEY_1,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3,
    process.env.GEMINI_API_KEY
  ].filter(Boolean);
}

function getGroqKeys() {
  return [
    process.env.GROQ_API_KEY,
    process.env.GROQ_API_KEY_1,
    process.env.GROQ_API_KEY_2,
    process.env.GROQ_API_KEY_3
  ].filter(Boolean);
}

async function fetchWithTimeout(url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callLLMJson(prompt, sendLog, label = 'Architect') {
  const geminiKeys = getGeminiKeys();
  const groqKeys = getGroqKeys();

  // Try Gemini first for rich structured JSON
  for (const model of [GEMINI_MODEL_PRIMARY, GEMINI_MODEL_FALLBACK]) {
    for (const key of geminiKeys) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
        const res = await fetchWithTimeout(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.55,
              responseMimeType: 'application/json',
              maxOutputTokens: 8192
            }
          })
        });
        if (!res.ok) continue;
        const data = await res.json();
        const raw = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
        const parsed = safeJSONParse(raw);
        if (parsed) return parsed;
      } catch (e) {
        if (sendLog) sendLog(`[${label}] Retrying primary model...`);
      }
    }
  }

  // Fallback to Groq JSON mode
  for (const key of groqKeys) {
    try {
      const res = await fetchWithTimeout('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`
        },
        body: JSON.stringify({
          model: GROQ_MODEL,
          temperature: 0.5,
          response_format: { type: 'json_object' },
          max_tokens: 8000,
          messages: [
            { role: 'system', content: 'You are a world-class presentation designer and content strategist. Always return valid, strict JSON matching the requested schema.' },
            { role: 'user', content: prompt }
          ]
        })
      });
      if (!res.ok) continue;
      const data = await res.json();
      const raw = data?.choices?.[0]?.message?.content || '';
      const parsed = safeJSONParse(raw);
      if (parsed) return parsed;
    } catch {}
  }

  return null;
}

// ============================================================================
// ANTI-MONOTONY RHYTHM & SCHEMA NORMALIZER
// ============================================================================
function pickDiverseLayout(requested, index, total, prevLayout) {
  if (index === 0) return 'title_slide';
  if (total >= 3 && index === total - 1) {
    return requested === 'full_image_quote' ? 'full_image_quote' : 'closing_cta';
  }
  const clean = LAYOUTS_V4.includes(requested) ? requested : 'split_image_text';
  if (clean !== prevLayout && clean !== 'title_slide') return clean;

  const rotation = [
    'split_image_text',
    'kpi_spotlight',
    'bento_grid',
    'split_text_image',
    'comparison_matrix',
    'timeline_roadmap',
    'data_chart',
    'full_image_quote',
    'bullet_points',
    'section_divider'
  ];
  for (let i = 0; i < rotation.length; i++) {
    const candidate = rotation[(index + i) % rotation.length];
    if (candidate !== prevLayout) return candidate;
  }
  return 'split_image_text';
}

function normalizeSlideV4(raw, index, total, prevLayout, topic) {
  const layout = pickDiverseLayout(raw?.layout, index, total, prevLayout);
  const title = strictCharLimit(raw?.title || (index === 0 ? topic : `Key Insight ${index + 1}`), 95);
  const subtitle = strictCharLimit(raw?.subtitle || '', 160);
  const kicker = strictCharLimit(raw?.kicker || raw?.tag || '', 40);
  const bullets = Array.isArray(raw?.bullets)
    ? raw.bullets.map(b => strictCharLimit(b, 150)).filter(Boolean).slice(0, 6)
    : [];

  const metrics = Array.isArray(raw?.metrics)
    ? raw.metrics.slice(0, 4).map(m => ({
        label: strictCharLimit(m?.label || 'Metric', 45),
        value: strictCharLimit(m?.value || '—', 24),
        delta: strictCharLimit(m?.delta || '', 36),
        note: strictCharLimit(m?.note || '', 80)
      }))
    : [];

  const columns = Array.isArray(raw?.columns)
    ? raw.columns.slice(0, 4).map(c => ({
        tag: strictCharLimit(c?.tag || '', 28),
        heading: strictCharLimit(c?.heading || c?.title || 'Pillar', 55),
        body: strictCharLimit(c?.body || '', 160),
        points: Array.isArray(c?.points) ? c.points.map(p => strictCharLimit(p, 95)).filter(Boolean).slice(0, 4) : []
      }))
    : [];

  const timeline = Array.isArray(raw?.timeline)
    ? raw.timeline.slice(0, 5).map((t, idx) => ({
        step: strictCharLimit(t?.step || `Phase ${idx + 1}`, 24),
        title: strictCharLimit(t?.title || `Milestone ${idx + 1}`, 55),
        detail: strictCharLimit(t?.detail || '', 120)
      }))
    : [];

  let table = null;
  if (raw?.table && Array.isArray(raw.table.headers) && Array.isArray(raw.table.rows)) {
    const headers = raw.table.headers.map(h => strictCharLimit(h, 40)).slice(0, 5);
    const rows = raw.table.rows.slice(0, 6).map(r =>
      (Array.isArray(r) ? r : [r]).slice(0, headers.length).map(cell => strictCharLimit(cell, 70))
    );
    if (headers.length >= 2 && rows.length >= 1) table = { headers, rows };
  }

  let chart = null;
  if (raw?.chart && Array.isArray(raw.chart.labels) && Array.isArray(raw.chart.values)) {
    const labels = raw.chart.labels.map(l => strictCharLimit(l, 28)).slice(0, 8);
    const values = raw.chart.values.slice(0, labels.length).map(v => Number(v) || 0);
    if (labels.length >= 2 && values.some(v => v !== 0)) {
      chart = {
        type: ['bar', 'line', 'doughnut'].includes(raw.chart.type) ? raw.chart.type : 'bar',
        seriesName: strictCharLimit(raw.chart.seriesName || 'Value', 36),
        unit: strictCharLimit(raw.chart.unit || '', 16),
        labels,
        values
      };
    }
  }

  const imageQuery = cleanString(raw?.imageQuery || `${topic} ${title}`, 110);
  const imageOrientation = layout === 'split_image_text' || layout === 'split_text_image' ? 'landscape' : 'landscape';

  return {
    slideNumber: index + 1,
    layout,
    kicker,
    title,
    subtitle,
    bullets,
    metrics,
    columns,
    timeline,
    table,
    chart,
    quote: strictCharLimit(raw?.quote || (layout === 'full_image_quote' ? title : ''), 220),
    quoteAuthor: strictCharLimit(raw?.quoteAuthor || raw?.subtitle || '', 80),
    callout: strictCharLimit(raw?.callout || '', 140),
    speakerNotes: cleanString(raw?.speakerNotes || `${title}. ${subtitle || bullets.join(' ')}`, 700),
    imageQuery,
    imageOrientation,
    needsImage: IMAGE_LAYOUTS.has(layout) || Boolean(raw?.needsImage),
    imageUrl: '',
    imageAttribution: '',
    imageSource: '',
    imageCandidates: []
  };
}

// ============================================================================
// CONCURRENT LIVE IMAGE SEARCH HYDRATION (STRICTLY ZERO AI GENERATION)
// ============================================================================
async function hydrateDeckWithLiveImages(slides, topic, sendLog) {
  const usedUrls = new Set();
  const targets = slides.filter(s => s.needsImage);
  if (!targets.length) return slides;

  sendLog(`Searching live photography & diagrams for ${targets.length} visual slides (Live Search Only)...`);

  const concurrency = 5;
  let cursor = 0;

  async function worker() {
    while (cursor < targets.length) {
      const slide = targets[cursor++];
      try {
        let candidates = await searchLiveImages({
          query: slide.imageQuery,
          orientation: slide.imageOrientation || 'landscape',
          count: 6,
          excludeUrls: Array.from(usedUrls)
        });

        // Broaden query if overly specific returned 0
        if (!candidates.length) {
          candidates = await searchLiveImages({
            query: cleanString(`${topic} ${slide.title.split(' ').slice(0, 3).join(' ')}`, 80),
            orientation: 'landscape',
            count: 6,
            excludeUrls: Array.from(usedUrls)
          });
        }

        if (candidates.length) {
          const best = candidates.find(c => !usedUrls.has(c.url)) || candidates[0];
          usedUrls.add(best.url);
          slide.imageUrl = best.url;
          slide.imageAttribution = best.attribution || best.source || 'Live Web Image';
          slide.imageSource = best.source || 'Live Image Search';
          slide.imageCandidates = candidates.slice(0, 6);
        }
      } catch {
        // Non-fatal: slide degrades cleanly to editorial typography layout
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, targets.length) }, () => worker()));
  return slides;
}

// ============================================================================
// DETERMINISTIC FALLBACK DECK (IF ALL LLMS ARE UNREACHABLE)
// ============================================================================
function buildDeterministicFallbackSlides(topic, slideCount) {
  const slides = [];
  let prev = '';
  for (let i = 0; i < slideCount; i++) {
    const layout = pickDiverseLayout(null, i, slideCount, prev);
    prev = layout;
    slides.push(normalizeSlideV4({
      layout,
      kicker: i === 0 ? 'EXECUTIVE BRIEFING' : `SECTION ${String(i).padStart(2, '0')}`,
      title: i === 0 ? topic : i === slideCount - 1 ? `Key Takeaways & Next Steps` : `${topic}: Core Dimension ${i}`,
      subtitle: i === 0 ? `A structured ${slideCount}-slide visual presentation` : `Strategic analysis and practical implications`,
      bullets: [
        `Primary driver shaping ${topic} in this phase`,
        `Actionable framework and measurable impact`,
        `Critical trade-offs, risks, and execution guardrails`
      ],
      metrics: layout === 'kpi_spotlight' ? [
        { label: 'Adoption Impact', value: '3.2x', delta: '+42% YoY', note: 'Measured across benchmark cohorts' },
        { label: 'Efficiency Gain', value: '64%', delta: 'Time saved', note: 'Streamlined workflow execution' },
        { label: 'Quality Score', value: '96/100', delta: 'Top decile', note: 'Validated output consistency' }
      ] : [],
      timeline: layout === 'timeline_roadmap' ? [
        { step: 'Phase 1', title: 'Discovery & Alignment', detail: 'Define scope, stakeholders, and baseline metrics.' },
        { step: 'Phase 2', title: 'Architecture & Build', detail: 'Implement core capabilities with iterative reviews.' },
        { step: 'Phase 3', title: 'Validation & Launch', detail: 'Stress-test deliverables and roll out at scale.' },
        { step: 'Phase 4', title: 'Optimization', detail: 'Measure outcomes and compound continuous gains.' }
      ] : [],
      imageQuery: `${topic} editorial wide shot photography`
    }, i, slideCount, prev, topic));
  }
  return slides;
}

// ============================================================================
// PER-SLIDE AI CO-EDITOR (`action: 'edit_slide'`)
// ============================================================================
async function handleEditSlide(body) {
  const slide = body.slide || {};
  const instruction = cleanString(body.instruction || 'Make this slide clearer, sharper, and more visual', 600);
  const topic = cleanString(body.topic || slide.title || 'Presentation', 300);

  const prompt = `You are an elite presentation designer refining ONE slide in a 16:9 presentation about "${topic}".
Current slide JSON:
${JSON.stringify(slide)}

User refinement instruction: "${instruction}"

Return strictly a single JSON object for the updated slide using one of these layouts:
${LAYOUTS_V4.join(', ')}

Include: layout, kicker, title, subtitle, bullets (max 5 concise points), metrics (if kpi_spotlight), columns (if bento_grid), timeline (if timeline_roadmap), table (if comparison_matrix), chart (if data_chart), quote, quoteAuthor, callout, speakerNotes, imageQuery (concrete real-world photography query for live image search, never abstract jargon).`;

  const updated = await callLLMJson(prompt, null, 'SlideCoEditor');
  if (!updated) {
    return new Response(JSON.stringify({ ok: false, error: 'Could not refine slide right now.' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const normalized = normalizeSlideV4(
    updated,
    Math.max(0, (Number(slide.slideNumber) || 1) - 1),
    Math.max(Number(slide.slideNumber) || 1, 10),
    '',
    topic
  );
  normalized.slideNumber = Number(slide.slideNumber) || 1;

  // Refresh live image only if query changed or slide lacked an image
  if (normalized.needsImage && (normalized.imageQuery !== slide.imageQuery || !slide.imageUrl)) {
    const imgs = await searchLiveImages({ query: normalized.imageQuery, orientation: 'landscape', count: 6 });
    if (imgs.length) {
      normalized.imageUrl = imgs[0].url;
      normalized.imageAttribution = imgs[0].attribution;
      normalized.imageSource = imgs[0].source;
      normalized.imageCandidates = imgs;
    } else if (slide.imageUrl) {
      normalized.imageUrl = slide.imageUrl;
      normalized.imageAttribution = slide.imageAttribution || '';
      normalized.imageSource = slide.imageSource || '';
      normalized.imageCandidates = slide.imageCandidates || [];
    }
  } else {
    normalized.imageUrl = slide.imageUrl || '';
    normalized.imageAttribution = slide.imageAttribution || '';
    normalized.imageSource = slide.imageSource || '';
    normalized.imageCandidates = slide.imageCandidates || [];
  }

  return new Response(JSON.stringify({ ok: true, slide: normalized }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });
}

// ============================================================================
// SSE STREAMING MAIN HANDLER
// ============================================================================
export default async function handler(req) {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON request body' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  // Per-slide AI co-editor route
  if (body && body.action === 'edit_slide') {
    return handleEditSlide(body);
  }

  const topic = cleanString(body?.topic || '', MAX_TOPIC_CHARS);
  const context = cleanString(body?.context || '', MAX_CONTEXT_CHARS);
  if (!topic) {
    return new Response(JSON.stringify({ error: 'Presentation topic is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const requestedCount = detectSlideCount(body);
  const theme = chooseTheme(topic, body?.themeId || body?.theme);
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
        } catch {}
      };
      const sendLog = (msg) => send({ log: String(msg) });

      try {
        sendLog(`Architecting ${requestedCount}-slide 16:9 presentation (${theme.name})...`);

        // Stage 1: Master Narrative Outline + Visual Search Queries
        const outlinePrompt = `Design a world-class, publication-grade ${requestedCount}-slide 16:9 presentation on:
TOPIC: "${topic}"
${context ? `REFERENCE CONTEXT:\n${context.slice(0, 6000)}\n` : ''}

Return strictly a JSON object:
{
  "title": "Compelling deck title (max 75 chars)",
  "subtitle": "Crisp deck subtitle (max 130 chars)",
  "audience": "Target audience",
  "outline": [
    {
      "slideNumber": 1,
      "layout": "one of: ${LAYOUTS_V4.join(', ')}",
      "title": "Punchy headline",
      "intent": "Core message of this slide",
      "imageQuery": "Concrete, visual real-world photo search query (e.g. 'solar farm aerial golden hour landscape', NEVER abstract words)"
    }
  ]
}

STRICT RULES:
1. "outline" MUST contain EXACTLY ${requestedCount} slides numbered 1 to ${requestedCount}.
2. Slide 1 MUST be "title_slide". Final slide (if ${requestedCount} >= 3) MUST be "closing_cta" or "full_image_quote".
3. NEVER use the same layout on two consecutive slides. Mix visual photo slides (split_image_text, split_text_image, full_image_quote, section_divider) with structured analytical slides (kpi_spotlight, data_chart, comparison_matrix, timeline_roadmap, bento_grid).
4. Every imageQuery must describe a real-world photograph or authentic diagram that can be found on Wikimedia, Unsplash, or Pexels.`;

        const outlineData = await callLLMJson(outlinePrompt, sendLog, 'OutlineArchitect');
        const deckTitle = strictCharLimit(outlineData?.title || topic, 90);
        const deckSubtitle = strictCharLimit(outlineData?.subtitle || `Comprehensive ${requestedCount}-slide briefing`, 150);

        let outline = Array.isArray(outlineData?.outline) ? outlineData.outline : [];
        // Ensure exact requestedCount entries in outline
        if (outline.length < requestedCount) {
          for (let i = outline.length; i < requestedCount; i++) {
            outline.push({
              slideNumber: i + 1,
              layout: pickDiverseLayout(null, i, requestedCount, outline[i - 1]?.layout || ''),
              title: i === 0 ? deckTitle : i === requestedCount - 1 ? 'Summary & Strategic Next Steps' : `${deckTitle} — Part ${i}`,
              intent: 'Deliver high-signal, concrete insight with real-world examples.',
              imageQuery: `${topic} editorial photography wide shot`
            });
          }
        } else if (outline.length > requestedCount) {
          outline = outline.slice(0, requestedCount);
        }

        // Stage 2: Chunked Parallel Slide Content Generation (handles 1 to 60 slides cleanly)
        const batches = [];
        for (let i = 0; i < outline.length; i += BATCH_SIZE) {
          batches.push(outline.slice(i, i + BATCH_SIZE));
        }

        sendLog(`Authoring ${requestedCount} slides across ${batches.length} parallel studio batch${batches.length > 1 ? 'es' : ''}...`);

        const batchPromises = batches.map(async (batch, bIdx) => {
          const batchPrompt = `You are authoring slides ${batch[0].slideNumber}–${batch[batch.length - 1].slideNumber} of a ${requestedCount}-slide 16:9 presentation titled "${deckTitle}".
TOPIC: "${topic}"
${context ? `SOURCE CONTEXT:\n${context.slice(0, 5000)}\n` : ''}
SLIDES TO AUTHOR:
${JSON.stringify(batch)}

Return strictly a JSON object: { "slides": [ ... ] } with EXACTLY ${batch.length} slide objects matching the slideNumbers and layouts above.
For each slide, include:
- slideNumber, layout, kicker (short 2-3 word uppercase label), title (max 85 chars), subtitle (max 140 chars), speakerNotes (rich presenter talking points, 2-3 sentences), imageQuery (concrete real photo search query), callout (optional 1-line key takeaway).
- For split_image_text / split_text_image / bullet_points / closing_cta: include "bullets" (3-5 crisp, high-signal points, max 130 chars each).
- For kpi_spotlight: include "metrics": [{ "label", "value", "delta", "note" }] (3 or 4 concrete stats).
- For bento_grid: include "columns": [{ "tag", "heading", "body", "points": [] }] (3 or 4 cards).
- For timeline_roadmap: include "timeline": [{ "step", "title", "detail" }] (4 or 5 chronological milestones).
- For comparison_matrix: include "table": { "headers": [...], "rows": [[...]] } (3-4 columns, 3-5 rows).
- For data_chart: include "chart": { "type": "bar"|"line"|"doughnut", "seriesName", "unit", "labels": [...], "values": [numbers...] } (4-6 real benchmark data points on a COMPARABLE scale where max/min ratio <= 25 so every bar is clearly visible — use log10 or percentage units if spanning orders of magnitude) plus 2-3 "bullets" explaining the trend. Use clean math/scientific notation (e.g. "2.0 × 10³⁰ kg" or "$E = mc^2$") rather than raw ASCII hacks.
- For full_image_quote: include "quote" and "quoteAuthor".
Keep every text field concise so it fits cleanly on a 16:9 slide with zero overflow.`;

          const res = await callLLMJson(batchPrompt, null, `Batch-${bIdx + 1}`);
          return Array.isArray(res?.slides) ? res.slides : [];
        });

        const batchResults = await Promise.all(batchPromises);
        const flatRaw = batchResults.flat();

        // Merge & normalize with anti-monotony rhythm enforcement
        let slides = [];
        let prevLayout = '';
        for (let i = 0; i < requestedCount; i++) {
          const expectedNum = i + 1;
          const found = flatRaw.find(s => Number(s?.slideNumber) === expectedNum) || outline[i] || {};
          const merged = { ...(outline[i] || {}), ...found };
          const norm = normalizeSlideV4(merged, i, requestedCount, prevLayout, topic);
          prevLayout = norm.layout;
          slides.push(norm);
        }

        if (!slides.length) {
          slides = buildDeterministicFallbackSlides(topic, requestedCount);
        }

        // Stage 3: Live Image Search Hydration (strictly real web photos, ZERO AI generation)
        await hydrateDeckWithLiveImages(slides, topic, sendLog);

        const imagesFound = slides.filter(s => Boolean(s.imageUrl)).length;
        sendLog(`Finalized ${slides.length} slides (${imagesFound} live-searched visuals, 16:9 master ready).`);

        const payload = {
          metadata: {
            version: VERSION,
            title: deckTitle,
            subtitle: deckSubtitle,
            topic,
            audience: cleanString(outlineData?.audience || 'General & Executive', 80),
            slideCount: slides.length,
            aspectRatio: '16:9',
            imagePolicy: 'live_image_search_only_no_ai_generation',
            themeId: theme.id,
            themeName: theme.name,
            palette: theme,
            watermark: 'ArixAI Presentation Studio',
            createdAt: new Date().toISOString()
          },
          slides
        };

        send({ done: true, payload });
      } catch (err) {
        send({ error: err?.message || 'Presentation generation failed' });
      } finally {
        try { controller.close(); } catch {}
      }
    }
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive'
    }
  });
}
