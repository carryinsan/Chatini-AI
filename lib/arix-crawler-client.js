// Unified Arix v4 Search & Extract Crawler Client
// Single endpoint for both search-and-extract and direct URL extraction.
// Returns ultra-lean [{ url, content }] ready for direct LLM consumption.

export const ARIX_CRAWLER_BASE = (
  (typeof process !== 'undefined' && process.env && process.env.ARIX_CRAWLER_URL) ||
  'https://arix-live-crawler.vercel.app'
).replace(/\/+$/, '');

export const ARIX_SEARCH_EXTRACT_URL = `${ARIX_CRAWLER_BASE}/v1/search-and-extract`;
export const ARIX_EXTRACT_URL = `${ARIX_CRAWLER_BASE}/v1/extract`;

export function getArixApiKey() {
  const envKey = typeof process !== 'undefined' && process.env && process.env.ARIX_API_KEY;
  return String(envKey || 'arix_live_xuI5zyjS9Drle_GtnLyAiayM2PsptwEd7KiFj28SD7k').trim();
}

export const ARIX_QUERY_GENERATOR_GUIDE = `ARIX CRAWLER CAPABILITIES (USE THESE TO MAXIMIZE PRECISION & COVERAGE):
- You are generating queries for the Arix Search-and-Extract Crawler, which searches and extracts clean compressed page content in one step.
- Supported operators (use them whenever they sharpen precision): site:domain.com, filetype:pdf, intitle:keyword, "exact phrase", -exclude_term, after:YYYY-MM-DD, before:YYYY-MM-DD, lang:xx, and Boolean OR / AND with parentheses.
- Dynamic URL count (DO NOT hardcode 20 every time): decide "count" per query based on what the query actually needs (e.g., 5-10 for simple factual lookups or official docs, 12-25 for comparisons/reviews, 25-40 for multi-angle synthesis or research). Only set "deep": true (allows count up to 180, costs 3x quota) when exhaustive multi-source coverage is genuinely required.`;

function deriveTitleFromUrl(url) {
  try {
    const u = new URL(url);
    const seg = u.pathname.split('/').filter(Boolean).pop() || '';
    const cleanSeg = decodeURIComponent(seg).replace(/[-_]+/g, ' ').replace(/\.\w+$/, '').trim();
    return cleanSeg ? `${cleanSeg} — ${u.hostname.replace(/^www\./, '')}` : u.hostname.replace(/^www\./, '');
  } catch {
    return String(url || 'Source page');
  }
}

function normalizeArixSites(data) {
  const rawList = Array.isArray(data)
    ? data
    : (Array.isArray(data?.results)
      ? data.results
      : (Array.isArray(data?.pages) ? data.pages : []));

  const out = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const pageObj = item.page && typeof item.page === 'object' ? item.page : item;
    const url = String(pageObj.url || pageObj.final_url || pageObj.link || '').trim();
    if (!/^https?:\/\//i.test(url)) continue;
    const content = String(
      pageObj.content ?? pageObj.compressed_text ?? pageObj.text ?? pageObj.markdown ?? pageObj.snippet ?? ''
    ).trim();
    const title = String(pageObj.title || '').trim() || deriveTitleFromUrl(url);
    out.push({ url, content, title });
  }
  return out;
}

function buildCombinedSignal(signal, timeoutMs) {
  const timeoutSignal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(timeoutMs)
    : undefined;
  if (signal && timeoutSignal && typeof AbortSignal.any === 'function') {
    return AbortSignal.any([signal, timeoutSignal]);
  }
  return signal || timeoutSignal;
}

/**
 * Search and extract via Arix v4 `/v1/search-and-extract`.
 * Returns `[{ url, content, title }]` (preserving Arix AI-minimal `{ url, content }`).
 */
export async function arixSearchAndExtract(query, opts = {}) {
  const q = String(query || '').trim();
  if (!q) return [];
  const requestedCount = Number(opts.count);
  const wantDeep = Boolean(opts.deep) || (Number.isFinite(requestedCount) && requestedCount > 40);
  const maxCap = wantDeep ? 180 : 40;
  const fallbackCount = Number.isFinite(Number(opts.defaultCount)) ? Number(opts.defaultCount) : 12;
  const count = Math.max(
    1,
    Math.min(maxCap, Number.isFinite(requestedCount) && requestedCount > 0 ? Math.round(requestedCount) : fallbackCount)
  );
  const timeoutMs = Math.max(3000, Math.min(45000, Number(opts.timeoutMs) || 22000));
  const payload = wantDeep ? { query: q, count, deep: true } : { query: q, count };

  try {
    const res = await fetch(ARIX_SEARCH_EXTRACT_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${getArixApiKey()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: buildCombinedSignal(opts.signal, timeoutMs),
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    if (!data || (typeof data === 'object' && !Array.isArray(data) && data.ok === false)) return [];
    return normalizeArixSites(data);
  } catch {
    return [];
  }
}

/**
 * Direct URL extraction via Arix v4 `/v1/extract`.
 * Returns `[{ url, content, title }]`.
 */
export async function arixExtractUrls(urls, opts = {}) {
  const list = (Array.isArray(urls) ? urls : [urls])
    .map((u) => String(u || '').trim())
    .filter((u) => /^https?:\/\//i.test(u))
    .slice(0, 40);
  if (!list.length) return [];
  const timeoutMs = Math.max(3000, Math.min(45000, Number(opts.timeoutMs) || 20000));

  try {
    const res = await fetch(ARIX_EXTRACT_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${getArixApiKey()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ urls: list }),
      signal: buildCombinedSignal(opts.signal, timeoutMs),
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    if (!data || (typeof data === 'object' && !Array.isArray(data) && data.ok === false)) return [];
    return normalizeArixSites(data);
  } catch {
    return [];
  }
}
