// ============================================================================
// ARIXAI LIVE IMAGE SEARCH & CORS-SAFE ASSET PROXY — V8
// Strictly live web image search ONLY (Wikimedia Commons, Openverse, Unsplash,
// Pexels, Tavily Images). ZERO AI image generation.
// ============================================================================

export const config = { runtime: 'edge' };
export const maxDuration = 30;

const BLOCKED_WATERMARK_DOMAINS = [
  'shutterstock.com',
  'gettyimages.com',
  'istockphoto.com',
  'alamy.com',
  '123rf.com',
  'dreamstime.com',
  'depositphotos.com',
  'vecteezy.com',
  'bigstockphoto.com',
  'canstockphoto.com',
  'pond5.com',
  'stock.adobe.com',
  'as1.ftcdn.net',
  'as2.ftcdn.net',
  't3.ftcdn.net',
  't4.ftcdn.net',
  'media.istockphoto.com',
  'media.gettyimages.com'
];

const FETCH_TIMEOUT_MS = 8500;
const MAX_PROXY_BYTES = 7 * 1024 * 1024; // 7 MB

function getTavilyKeys() {
  return [
    process.env.TAVILY_API_KEY,
    process.env.TAVILY_KEY_2,
    process.env.TAVILY_KEY_3,
    process.env.TAVILY_KEY_4,
    process.env.TAVILY_KEY_5,
    process.env.TAVILY_KEY_6,
    process.env.TAVILY_KEY_7
  ].filter(Boolean);
}

function cleanQuery(q) {
  return String(q || '')
    .replace(/[^\p{L}\p{N}\s\-&,.:/]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
}

export function isWatermarkedOrLowQualityUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return true;
  const lower = rawUrl.toLowerCase();
  if (lower.startsWith('data:') || lower.startsWith('javascript:')) return true;
  if (/\.(svg|ico|cur|bmp)(\?|$)/i.test(lower)) return true;
  if (/(watermark|preview-watermark|thumb_small|favicon|sprite|spacer\.gif|pixel\.gif|1x1)/i.test(lower)) return true;
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    for (const bad of BLOCKED_WATERMARK_DOMAINS) {
      if (host === bad || host.endsWith('.' + bad)) return true;
    }
    return false;
  } catch {
    return true;
  }
}

export function isSafeImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host === '0.0.0.0' || host === '::1' || host.endsWith('.local') || host.endsWith('.internal')) {
    return false;
  }
  // Block RFC1918, loopback, link-local IPv4 literals
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
  }
  if (host.startsWith('[') && (/^\[(?:fe80|fc|fd|::1)/i.test(host))) return false;
  return true;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = FETCH_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'ArixAI-PresentationStudio/8.0 (https://arixai.app)',
        ...(options.headers || {})
      }
    });
  } finally {
    clearTimeout(timer);
  }
}

function scoreCandidate(item, orientation = 'landscape', query = '') {
  let score = 50;
  const w = Number(item.width) || 0;
  const h = Number(item.height) || 0;
  const ratio = w > 0 && h > 0 ? w / h : 1.5;

  if (w >= 1600) score += 22;
  else if (w >= 1200) score += 16;
  else if (w >= 800) score += 10;
  else if (w > 0 && w < 500) score -= 35;

  if (orientation === 'landscape') {
    if (ratio >= 1.35 && ratio <= 2.1) score += 20;
    else if (ratio >= 1.1 && ratio < 1.35) score += 8;
    else if (ratio < 0.95) score -= 18;
  } else if (orientation === 'portrait') {
    if (ratio >= 0.55 && ratio <= 0.92) score += 20;
    else if (ratio > 1.25) score -= 14;
  } else if (orientation === 'square') {
    if (ratio >= 0.85 && ratio <= 1.2) score += 18;
  }

  // Source quality bonuses
  if (item.source === 'Unsplash' || item.source === 'Pexels') score += 14;
  else if (item.source === 'Wikimedia Commons') score += 10;
  else if (item.source === 'Openverse') score += 9;
  else if (item.source === 'Tavily Images') score += 8;

  // Query token overlap with title/alt
  const tokens = cleanQuery(query).toLowerCase().split(/\s+/).filter(t => t.length > 2);
  const titleLower = String(item.title || '').toLowerCase();
  if (tokens.length && titleLower) {
    let hits = 0;
    for (const t of tokens) {
      if (titleLower.includes(t)) hits++;
    }
    score += Math.min(18, hits * 5);
  }

  return Math.round(score);
}

// 1. Wikimedia Commons (Free, no key, real photography, historical, science, places)
async function searchWikimedia(query, limit = 8) {
  try {
    const endpoint =
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6` +
      `&gsrsearch=${encodeURIComponent(query + ' filetype:bitmap')}&gsrlimit=${Math.min(limit * 2, 16)}` +
      `&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1600&format=json&origin=*`;
    const res = await fetchWithTimeout(endpoint);
    if (!res.ok) return [];
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});
    const out = [];
    for (const p of pages) {
      const info = p?.imageinfo?.[0];
      if (!info) continue;
      const mime = String(info.mime || '').toLowerCase();
      if (!mime.startsWith('image/') || mime.includes('svg') || mime.includes('tiff') || mime.includes('gif')) continue;
      const url = info.thumburl || info.url;
      const thumbUrl = info.thumburl || info.url;
      if (!url || !isSafeImageUrl(url) || isWatermarkedOrLowQualityUrl(url)) continue;
      const width = Number(info.thumbwidth || info.width) || 1200;
      const height = Number(info.thumbheight || info.height) || 800;
      if (width < 500 || height < 320) continue;
      const artistRaw = info.extmetadata?.Artist?.value || '';
      const artist = artistRaw.replace(/<[^>]+>/g, '').trim().slice(0, 60);
      const license = info.extmetadata?.LicenseShortName?.value || 'Wikimedia Commons';
      out.push({
        url,
        thumbUrl,
        width,
        height,
        aspectRatio: Number((width / height).toFixed(2)),
        source: 'Wikimedia Commons',
        attribution: artist ? `${artist} (${license})` : license,
        title: String(p.title || '').replace(/^File:/i, '').replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim()
      });
    }
    return out;
  } catch {
    return [];
  }
}

// 2. Openverse (Free Creative Commons photography)
async function searchOpenverse(query, orientation = 'landscape', limit = 8) {
  try {
    const aspectParam = orientation === 'landscape' ? '&aspect_ratio=wide' : orientation === 'portrait' ? '&aspect_ratio=tall' : '';
    const endpoint = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&page_size=${Math.min(limit * 2, 16)}&mature=false${aspectParam}`;
    const res = await fetchWithTimeout(endpoint, { headers: { Accept: 'application/json' } });
    if (!res.ok) return [];
    const data = await res.json();
    const results = Array.isArray(data?.results) ? data.results : [];
    const out = [];
    for (const r of results) {
      const url = r.url;
      if (!url || !isSafeImageUrl(url) || isWatermarkedOrLowQualityUrl(url)) continue;
      const width = Number(r.width) || 1200;
      const height = Number(r.height) || 800;
      if (width < 550 || height < 350) continue;
      out.push({
        url,
        thumbUrl: r.thumbnail || url,
        width,
        height,
        aspectRatio: Number((width / height).toFixed(2)),
        source: 'Openverse',
        attribution: r.creator ? `${r.creator} (${r.license || 'CC'})` : `Openverse (${r.license || 'CC'})`,
        title: String(r.title || query).slice(0, 120)
      });
    }
    return out;
  } catch {
    return [];
  }
}

// 3. Unsplash (Optional high-editorial photography if UNSPLASH_ACCESS_KEY is configured)
async function searchUnsplash(query, orientation = 'landscape', limit = 8) {
  const key = process.env.UNSPLASH_ACCESS_KEY;
  if (!key) return [];
  try {
    const orient = orientation === 'portrait' ? 'portrait' : orientation === 'square' ? 'squarish' : 'landscape';
    const endpoint = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=${Math.min(limit, 12)}&orientation=${orient}&content_filter=high`;
    const res = await fetchWithTimeout(endpoint, {
      headers: { Authorization: `Client-ID ${key}`, 'Accept-Version': 'v1' }
    });
    if (!res.ok) return [];
    const data = await res.json();
    const results = Array.isArray(data?.results) ? data.results : [];
    return results
      .filter(r => r?.urls?.regular && isSafeImageUrl(r.urls.regular))
      .map(r => ({
        url: r.urls.regular,
        thumbUrl: r.urls.small || r.urls.regular,
        width: Number(r.width) || 1600,
        height: Number(r.height) || 1066,
        aspectRatio: Number(((Number(r.width) || 1600) / (Number(r.height) || 1066)).toFixed(2)),
        source: 'Unsplash',
        attribution: r.user?.name ? `Photo by ${r.user.name} on Unsplash` : 'Unsplash',
        title: String(r.alt_description || r.description || query).slice(0, 120)
      }));
  } catch {
    return [];
  }
}

// 4. Pexels (Optional editorial photography if PEXELS_API_KEY is configured)
async function searchPexels(query, orientation = 'landscape', limit = 8) {
  const key = process.env.PEXELS_API_KEY;
  if (!key) return [];
  try {
    const orient = orientation === 'portrait' ? 'portrait' : orientation === 'square' ? 'square' : 'landscape';
    const endpoint = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=${Math.min(limit, 12)}&orientation=${orient}`;
    const res = await fetchWithTimeout(endpoint, { headers: { Authorization: key } });
    if (!res.ok) return [];
    const data = await res.json();
    const photos = Array.isArray(data?.photos) ? data.photos : [];
    return photos
      .filter(p => p?.src?.large2x || p?.src?.large)
      .map(p => ({
        url: p.src.large2x || p.src.large,
        thumbUrl: p.src.medium || p.src.large,
        width: Number(p.width) || 1600,
        height: Number(p.height) || 1066,
        aspectRatio: Number(((Number(p.width) || 1600) / (Number(p.height) || 1066)).toFixed(2)),
        source: 'Pexels',
        attribution: p.photographer ? `Photo by ${p.photographer} on Pexels` : 'Pexels',
        title: String(p.alt || query).slice(0, 120)
      }));
  } catch {
    return [];
  }
}

// 5. Tavily Live Web Image Search (uses existing project TAVILY_API_KEY pool)
async function searchTavilyImages(query, limit = 6) {
  const keys = getTavilyKeys();
  if (!keys.length) return [];
  const apiKey = keys[Math.floor(Math.random() * keys.length)];
  try {
    const res = await fetchWithTimeout('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: apiKey,
        query,
        search_depth: 'basic',
        max_results: Math.min(limit, 6),
        include_images: true,
        include_image_descriptions: true
      })
    });
    if (!res.ok) return [];
    const data = await res.json();
    const images = Array.isArray(data?.images) ? data.images : [];
    const out = [];
    for (const img of images) {
      const url = typeof img === 'string' ? img : img?.url;
      const desc = typeof img === 'object' ? (img.description || query) : query;
      if (!url || !isSafeImageUrl(url) || isWatermarkedOrLowQualityUrl(url)) continue;
      out.push({
        url,
        thumbUrl: url,
        width: 1400,
        height: 900,
        aspectRatio: 1.56,
        source: 'Tavily Images',
        attribution: 'Live Web Image',
        title: String(desc).slice(0, 120)
      });
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Multi-source live image search — strictly real web imagery, ZERO AI generation.
 */
export async function searchLiveImages({
  query,
  orientation = 'landscape',
  count = 6,
  excludeUrls = []
} = {}) {
  const cleaned = cleanQuery(query);
  if (!cleaned) return [];
  const desired = Math.max(1, Math.min(Number(count) || 6, 16));
  const excludeSet = new Set((Array.isArray(excludeUrls) ? excludeUrls : []).map(u => String(u).trim()));

  const settled = await Promise.allSettled([
    searchUnsplash(cleaned, orientation, desired),
    searchPexels(cleaned, orientation, desired),
    searchWikimedia(cleaned, desired),
    searchOpenverse(cleaned, orientation, desired),
    searchTavilyImages(cleaned, desired)
  ]);

  const combined = [];
  const seen = new Set(excludeSet);

  for (const res of settled) {
    if (res.status !== 'fulfilled' || !Array.isArray(res.value)) continue;
    for (const item of res.value) {
      const key = String(item.url || '').trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      combined.push({
        ...item,
        score: scoreCandidate(item, orientation, cleaned)
      });
    }
  }

  combined.sort((a, b) => b.score - a.score);
  return combined.slice(0, desired);
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Fetches an external image server-side with SSRF protection and returns a CORS-safe data URI.
 */
export async function proxyImageToDataUri(rawUrl) {
  if (!isSafeImageUrl(rawUrl)) {
    throw new Error('Blocked unsafe or unsupported image URL');
  }
  const res = await fetchWithTimeout(rawUrl, {
    redirect: 'follow',
    headers: {
      Accept: 'image/jpeg,image/png,image/webp,image/*;q=0.8'
    }
  }, 10000);

  if (!res.ok) {
    throw new Error(`Image fetch failed with status ${res.status}`);
  }
  const contentType = String(res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!contentType.startsWith('image/')) {
    throw new Error(`URL did not return an image (got ${contentType || 'unknown'})`);
  }
  const buf = await res.arrayBuffer();
  if (buf.byteLength === 0 || buf.byteLength > MAX_PROXY_BYTES) {
    throw new Error(`Image size out of bounds (${buf.byteLength} bytes)`);
  }
  const base64 = arrayBufferToBase64(buf);
  return {
    ok: true,
    dataUri: `data:${contentType};base64,${base64}`,
    contentType,
    byteLength: buf.byteLength,
    originalUrl: rawUrl
  };
}

export default async function handler(req) {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }

  try {
    const urlObj = new URL(req.url);
    let body = {};
    if (req.method === 'POST') {
      try {
        body = await req.json();
      } catch {
        return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }

    const action = String(body.action || urlObj.searchParams.get('action') || 'search').toLowerCase();

    if (action === 'proxy') {
      const targetUrl = String(body.url || urlObj.searchParams.get('url') || '').trim();
      if (!targetUrl) {
        return new Response(JSON.stringify({ error: 'Missing image url' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      const proxied = await proxyImageToDataUri(targetUrl);
      return new Response(JSON.stringify(proxied), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const query = String(body.query || urlObj.searchParams.get('q') || urlObj.searchParams.get('query') || '').trim();
    const orientation = String(body.orientation || urlObj.searchParams.get('orientation') || 'landscape').toLowerCase();
    const count = Number(body.count || urlObj.searchParams.get('count') || 8);
    const excludeUrls = Array.isArray(body.excludeUrls) ? body.excludeUrls : [];

    if (!query) {
      return new Response(JSON.stringify({ error: 'Missing search query', images: [] }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const images = await searchLiveImages({ query, orientation, count, excludeUrls });
    return new Response(JSON.stringify({
      ok: true,
      query,
      orientation,
      mode: 'live_image_search_only',
      aiGenerationDisabled: true,
      count: images.length,
      images
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(JSON.stringify({
      ok: false,
      error: err?.message || 'Image search failed',
      images: []
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
