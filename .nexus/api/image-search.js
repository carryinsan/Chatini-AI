import { isSafePublicUrl } from '../../lib/jarvis/security-guardrails.js';
import { verifyAndLimit } from './auth.js';
// ============================================================================
// ARIXAI KEYLESS LIVE IMAGE SEARCH & CORS-SAFE ASSET PROXY — V10
// Strictly live web image search ONLY — 100% KEYLESS (ZERO external paid API
// keys required!): Wikipedia REST Summary, Wikipedia PageImages, Wikimedia
// Commons, Openverse CC, NASA Image Library, iNaturalist Taxa Photos,
// Art Institute of Chicago IIIF, Metropolitan Museum Open Access, Library of
// Congress Photos, and Internet Archive Public Images. ZERO AI generation.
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
  'media.gettyimages.com',
  'freepik.com',
  'pngtree.com',
  'clipartmax.com',
  'cleanpng.com',
  'dreamstime.com',
  'istock.com',
  'vectorstock.com',
  'dissolve.com',
  'agefotostock.com'
];

const FETCH_TIMEOUT_MS = 7500;
const MAX_PROXY_BYTES = 8 * 1024 * 1024; // 8 MB
const PROXY_CACHE = new Map();
const MAX_PROXY_CACHE_ENTRIES = 80;

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'into', 'over', 'about', 'that', 'this',
  'editorial', 'wide', 'shot', 'photography', 'photo', 'image', 'picture', 'high',
  'resolution', 'cinematic', 'modern', 'aesthetic', 'background', 'visual', 'scene',
  'golden', 'hour', 'landscape', 'portrait', 'illustration', 'diagram', 'minimalist',
  'clean', 'professional', 'stunning', 'ultra', 'realistic', 'wallpaper', 'banner',
  'slide', 'presentation', 'concept', 'abstract', 'futuristic', 'digital', 'creative'
]);

function cleanQuery(q) {
  return String(q || '')
    .replace(/[^\p{L}\p{N}\s\-&,.:/]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
}

function simplifyQueryForFallback(query, maxTokens = 3) {
  const tokens = cleanQuery(query)
    .toLowerCase()
    .split(/\s+/)
    .filter(t => t.length > 2 && !STOP_WORDS.has(t));
  if (tokens.length <= maxTokens) return tokens.join(' ');
  return tokens.slice(0, maxTokens).join(' ');
}

function detectImageDomain(query) {
  const q = String(query || '').toLowerCase();
  if (/\b(space|nasa|planet|star|galaxy|nebula|orbit|rocket|astronaut|mars|moon|earth|satellite|cosmos|solar|telescope|black hole|climate|atmosphere|aerospace|launch|iss|rover|jwst)\b/.test(q)) {
    return 'space_science';
  }
  if (/\b(animal|wildlife|bird|plant|flower|tree|forest|ocean|marine|coral|species|biology|botany|ecology|insect|mammal|reptile|mushroom|fungi|leaf|ecosystem|biodiversity|tiger|whale|eagle|butterfly)\b/.test(q)) {
    return 'nature_bio';
  }
  if (/\b(history|ancient|medieval|war|empire|painting|sculpture|museum|renaissance|architecture|heritage|civilization|art|culture|monument|constitution|law|historical|artifact|dynasty|century)\b/.test(q)) {
    return 'history_culture';
  }
  if (/\b(chip|semiconductor|server|datacenter|robot|factory|wind turbine|solar panel|battery|circuit|microscope|laboratory|hospital|surgery|genome|train|bridge|skyscraper|city|finance|stock exchange)\b/.test(q)) {
    return 'tech_industry';
  }
  return 'general_editorial';
}

export function isWatermarkedOrLowQualityUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return true;
  const lower = rawUrl.toLowerCase();
  if (lower.startsWith('data:') || lower.startsWith('javascript:')) return true;
  if (/\.(svg|ico|cur|bmp|tiff|tif|gif|pdf|djvu)(\?|$)/i.test(lower)) return true;
  if (/(watermark|preview-watermark|thumb_small|favicon|sprite|spacer\.gif|pixel\.gif|1x1|blank\.png|icon_|logo_small|placeholder|no_image|default_avatar|commons-logo|wiki-logo)/i.test(lower)) return true;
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

function normalizeImageDedupKey(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return `${u.hostname.toLowerCase()}${u.pathname}`.replace(/\/+$/, '');
  } catch {
    return String(rawUrl || '').trim().toLowerCase();
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = FETCH_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'ArixAI-PresentationStudio/10.0 (https://arixai.app)',
        ...(options.headers || {})
      }
    });
  } finally {
    clearTimeout(timer);
  }
}

function extractQueryTokens(query) {
  return cleanQuery(query)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(t => t.length > 2 && !STOP_WORDS.has(t));
}

function computeRelevanceHits(item, tokens) {
  if (!tokens.length) return { hits: 1, ratio: 1, exactPhrase: false };
  let urlSlug = '';
  try {
    urlSlug = decodeURIComponent(new URL(item.url).pathname).toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  } catch {}
  const titleNorm = String(item.title || '').toLowerCase();
  const descNorm = String(item.description || '').toLowerCase();
  const haystack = `${titleNorm} ${descNorm} ${urlSlug}`;
  let hits = 0;
  let titleHits = 0;
  for (const t of tokens) {
    const stem = t.length >= 5 ? t.slice(0, t.length - 1) : t;
    const inTitle = titleNorm.includes(t) || (stem.length >= 4 && titleNorm.includes(stem));
    const inAny = inTitle || haystack.includes(t) || (stem.length >= 4 && haystack.includes(stem));
    if (inAny) hits++;
    if (inTitle) titleHits++;
  }
  const phrase = tokens.slice(0, 3).join(' ');
  const exactPhrase = phrase.length >= 5 && (titleNorm.includes(phrase) || descNorm.includes(phrase));
  return { hits, titleHits, ratio: hits / tokens.length, exactPhrase };
}

function scoreCandidate(item, orientation = 'landscape', query = '') {
  let score = 40;
  const w = Number(item.width) || 0;
  const h = Number(item.height) || 0;
  const ratio = w > 0 && h > 0 ? w / h : 1.5;

  // Resolution quality
  if (w >= 1600) score += 20;
  else if (w >= 1200) score += 16;
  else if (w >= 900) score += 11;
  else if (w >= 650) score += 5;
  else if (w > 0 && w < 520) score -= 38;

  // Aspect ratio fitness
  if (orientation === 'landscape') {
    if (ratio >= 1.32 && ratio <= 2.05) score += 20;
    else if (ratio >= 1.1 && ratio < 1.32) score += 10;
    else if (ratio > 2.5) score -= 18;
    else if (ratio < 0.88) score -= 26;
  } else if (orientation === 'portrait') {
    if (ratio >= 0.58 && ratio <= 0.92) score += 20;
    else if (ratio >= 0.92 && ratio <= 1.15) score += 8;
    else if (ratio > 1.35) score -= 18;
  } else if (orientation === 'square') {
    if (ratio >= 0.82 && ratio <= 1.22) score += 18;
  }

  // Source quality bonuses (all 100% keyless, high-editorial reliability)
  if (item.source === 'Wikipedia') score += 18;
  else if (item.source === 'NASA Image Library') score += 16;
  else if (item.source === 'iNaturalist') score += 15;
  else if (item.source === 'Wikimedia Commons') score += 14;
  else if (item.source === 'Openverse') score += 13;
  else if (item.source === 'Art Institute of Chicago' || item.source === 'Metropolitan Museum') score += 10;
  else if (item.source === 'Library of Congress') score += 9;
  else if (item.source === 'Internet Archive') score += 7;

  // Strict semantic relevance scoring (primary ranking signal)
  const tokens = extractQueryTokens(query);
  const { hits, titleHits, ratio: matchRatio, exactPhrase } = computeRelevanceHits(item, tokens);
  const titleLower = String(item.title || '').toLowerCase();

  if (tokens.length > 0) {
    if (hits === 0) {
      const isSemanticEngine = item.source === 'Wikipedia' || item.source === 'Wikimedia Commons' || item.source === 'Openverse';
      score -= isSemanticEngine ? 24 : 58;
    } else {
      score += Math.round(matchRatio * 48) + Math.min(22, hits * 7) + Math.min(12, titleHits * 4);
      if (exactPhrase) score += 12;
    }
  }
  if (item.source === 'Wikipedia' && Number(item.searchRank) > 0 && Number(item.searchRank) <= 3) {
    score += (4 - Number(item.searchRank)) * 6;
  }

  // Prefer photographic JPEGs over PNG logos/charts unless explicitly asked
  const urlLower = String(item.url || '').toLowerCase();
  if (/\.(jpe?g)(\?|$)/i.test(urlLower)) score += 5;

  // Penalize noisy non-photographic files unless explicitly requested
  if (/\b(page|scan|pdf|djvu|flag of|coat of arms|emblem|seal of|signature|map of|locator map|blank map|diagram|logo|wordmark|icon|chart|graph|newspaper|book cover|frontispiece|title page|stamp|coin|postage)\b/i.test(titleLower)
    && !/\b(map|flag|document|manuscript|diagram|emblem|logo|stamp|coin|book|newspaper)\b/i.test(query)) {
    score -= 34;
  }

  // Penalize software UI screenshots unless explicitly requested
  const combinedMeta = `${titleLower} ${urlLower}`;
  if (/\b(screenshot|blender|gui|user[ _-]?interface|desktop|toolbar|menu[ _-]?bar|viewport|window[ _-]?capture|webpage|ide[ _-]?screen|ubuntu|gnome|kde|macos[ _-]?window)\b/i.test(combinedMeta)
    && !/\b(screenshot|ui|interface|software|app|dashboard|screen|blender|desktop)\b/i.test(query)) {
    score -= 52;
  }

  item.relevanceHits = hits;
  return Math.round(score);
}

// 1. Wikipedia REST Exact Lead Summary (100% Free, Zero Key — ultra-accurate canonical hero photo for named entities/concepts)
async function searchWikipediaExactSummary(query) {
  try {
    const slug = cleanQuery(query).replace(/\s+/g, '_');
    if (!slug || slug.length > 80) return [];
    const endpoint = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(slug)}`;
    const res = await fetchWithTimeout(endpoint, { headers: { Accept: 'application/json' } }, 4500);
    if (!res.ok) return [];
    const data = await res.json();
    const orig = data?.originalimage;
    const thumb = data?.thumbnail;
    const url = orig?.source || thumb?.source;
    if (!url || !isSafeImageUrl(url) || isWatermarkedOrLowQualityUrl(url)) return [];
    const width = Number(orig?.width || thumb?.width) || 1200;
    const height = Number(orig?.height || thumb?.height) || 800;
    if (width < 520 || height < 320) return [];
    return [{
      url,
      thumbUrl: thumb?.source || url,
      width,
      height,
      aspectRatio: Number((width / height).toFixed(2)),
      source: 'Wikipedia',
      attribution: `Wikipedia (${data.title || 'CC'})`,
      title: String(data.title || query).slice(0, 120),
      description: String(data.extract || '').slice(0, 260),
      searchRank: 1
    }];
  } catch {
    return [];
  }
}

// 2. Wikimedia Commons (100% Free, Zero Key — real photography, science, architecture, landmarks)
async function searchWikimedia(query, limit = 8) {
  try {
    const endpoint =
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6` +
      `&gsrsearch=${encodeURIComponent(query + ' filetype:bitmap')}&gsrlimit=${Math.min(limit * 2, 18)}` +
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
      if (width < 520 || height < 320) continue;
      const artistRaw = info.extmetadata?.Artist?.value || '';
      const artist = artistRaw.replace(/<[^>]+>/g, '').trim().slice(0, 60);
      const license = info.extmetadata?.LicenseShortName?.value || 'Wikimedia Commons';
      const descRaw = `${info.extmetadata?.ImageDescription?.value || ''} ${info.extmetadata?.Categories?.value || ''}`.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 320);
      out.push({
        url,
        thumbUrl,
        width,
        height,
        aspectRatio: Number((width / height).toFixed(2)),
        source: 'Wikimedia Commons',
        attribution: artist ? `${artist} (${license})` : license,
        title: String(p.title || '').replace(/^File:/i, '').replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim(),
        description: descRaw
      });
    }
    return out;
  } catch {
    return [];
  }
}

// 3. Wikipedia PageImages Search API (100% Free, Zero Key — canonical high-res lead photography)
async function searchWikipediaMedia(query, limit = 8) {
  try {
    const endpoint =
      `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}` +
      `&gsrlimit=${Math.min(limit * 2, 12)}&prop=pageimages|extracts&exintro=1&explaintext=1&exchars=240&piprop=thumbnail|original&pithumbsize=1400&pilicense=free&format=json&origin=*`;
    const res = await fetchWithTimeout(endpoint);
    if (!res.ok) return [];
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});
    const out = [];
    for (const p of pages) {
      const thumb = p?.thumbnail;
      const orig = p?.original;
      const url = thumb?.source || orig?.source;
      if (!url || !isSafeImageUrl(url) || isWatermarkedOrLowQualityUrl(url)) continue;
      const width = Number(thumb?.width || orig?.width) || 1200;
      const height = Number(thumb?.height || orig?.height) || 800;
      if (width < 500 || height < 320) continue;
      out.push({
        url,
        thumbUrl: thumb?.source || url,
        width,
        height,
        aspectRatio: Number((width / height).toFixed(2)),
        source: 'Wikipedia',
        attribution: `Wikipedia (${p.title || 'CC'})`,
        title: String(p.title || query).slice(0, 120),
        description: String(p.extract || '').slice(0, 260),
        searchRank: Number(p.index) || 9
      });
    }
    return out;
  } catch {
    return [];
  }
}

// 4. Openverse Public CC API (100% Free, Zero Key — modern Creative Commons photography across Flickr, StockSnap, Wikimedia)
async function searchOpenverse(query, orientation = 'landscape', limit = 8) {
  try {
    const aspectParam = orientation === 'landscape' ? '&aspect_ratio=wide' : orientation === 'portrait' ? '&aspect_ratio=tall' : '';
    const endpoint = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&page_size=${Math.min(limit * 2, 18)}&mature=false&category=photograph${aspectParam}`;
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
        title: String(r.title || query).slice(0, 120),
        description: Array.isArray(r.tags) ? r.tags.map(t => t?.name || '').join(' ').slice(0, 240) : ''
      });
    }
    return out;
  } catch {
    return [];
  }
}

// 5. NASA Image & Video Library (100% Free, Zero Key — ultra-HD space, earth, science, engineering)
async function searchNasaImages(query, limit = 6) {
  try {
    const endpoint = `https://images-api.nasa.gov/search?q=${encodeURIComponent(query)}&media_type=image&page_size=${Math.min(limit * 2, 12)}`;
    const res = await fetchWithTimeout(endpoint, { headers: { Accept: 'application/json' } }, 6500);
    if (!res.ok) return [];
    const data = await res.json();
    const items = Array.isArray(data?.collection?.items) ? data.collection.items : [];
    const out = [];
    for (const it of items) {
      const link = Array.isArray(it?.links) ? it.links.find(l => l?.href && (l.rel === 'preview' || l.render === 'image')) : null;
      const meta = Array.isArray(it?.data) ? it.data[0] : {};
      const thumbUrl = link?.href || '';
      if (!thumbUrl || !isSafeImageUrl(thumbUrl) || isWatermarkedOrLowQualityUrl(thumbUrl)) continue;
      const url = thumbUrl.replace(/~thumb\.(jpg|jpeg|png)$/i, '~medium.$1');
      out.push({
        url,
        thumbUrl,
        width: 1400,
        height: 900,
        aspectRatio: 1.56,
        source: 'NASA Image Library',
        attribution: meta?.center ? `NASA / ${meta.center}` : 'NASA Public Domain',
        title: String(meta?.title || query).slice(0, 120),
        description: String(meta?.description || '').slice(0, 260)
      });
    }
    return out;
  } catch {
    return [];
  }
}

// 6. iNaturalist Public Taxa Photos API (100% Free, Zero Key — crisp nature, wildlife, ecology, botany photography)
async function searchINaturalist(query, limit = 6) {
  try {
    const endpoint = `https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(query)}&per_page=${Math.min(limit * 2, 10)}`;
    const res = await fetchWithTimeout(endpoint, { headers: { Accept: 'application/json' } }, 5500);
    if (!res.ok) return [];
    const data = await res.json();
    const results = Array.isArray(data?.results) ? data.results : [];
    const out = [];
    for (const r of results) {
      const photo = r?.default_photo;
      if (!photo) continue;
      const rawUrl = photo.large_url || photo.medium_url || photo.url || '';
      const url = rawUrl.replace(/\/square\./i, '/large.').replace(/\/medium\./i, '/large.');
      if (!url || !isSafeImageUrl(url) || isWatermarkedOrLowQualityUrl(url)) continue;
      const dims = photo.original_dimensions || {};
      const width = Number(dims.width) || 1200;
      const height = Number(dims.height) || 850;
      if (width < 500 || height < 320) continue;
      out.push({
        url,
        thumbUrl: photo.medium_url || url,
        width,
        height,
        aspectRatio: Number((width / height).toFixed(2)),
        source: 'iNaturalist',
        attribution: String(photo.attribution || 'iNaturalist (CC)').slice(0, 80),
        title: String(r.preferred_common_name || r.name || query).slice(0, 120),
        description: `${r.name || ''} ${r.iconic_taxon_name || ''} nature wildlife`.trim()
      });
    }
    return out;
  } catch {
    return [];
  }
}

// 7. Art Institute of Chicago Open Access API (100% Free, Zero Key — IIIF high-res art, history, design, architecture)
async function searchArtInstitute(query, limit = 5) {
  try {
    const endpoint = `https://api.artic.edu/api/v1/artworks/search?q=${encodeURIComponent(query)}&limit=${Math.min(limit * 2, 10)}&fields=id,title,artist_title,image_id,is_public_domain`;
    const res = await fetchWithTimeout(endpoint, { headers: { Accept: 'application/json' } }, 6500);
    if (!res.ok) return [];
    const data = await res.json();
    const iiifBase = data?.config?.iiif_url || 'https://www.artic.edu/iiif/2';
    const items = Array.isArray(data?.data) ? data.data : [];
    const out = [];
    for (const it of items) {
      if (!it?.image_id) continue;
      const url = `${iiifBase}/${it.image_id}/full/1200,/0/default.jpg`;
      const thumbUrl = `${iiifBase}/${it.image_id}/full/600,/0/default.jpg`;
      if (!isSafeImageUrl(url)) continue;
      out.push({
        url,
        thumbUrl,
        width: 1200,
        height: 850,
        aspectRatio: 1.41,
        source: 'Art Institute of Chicago',
        attribution: it.artist_title ? `${it.artist_title} (Art Institute of Chicago)` : 'Art Institute of Chicago (CC0)',
        title: String(it.title || query).slice(0, 120)
      });
    }
    return out;
  } catch {
    return [];
  }
}

// 8. Metropolitan Museum of Art Open Access API (100% Free, Zero Key — museum artifacts, history, culture)
async function searchMetMuseum(query, limit = 4) {
  try {
    const searchUrl = `https://collectionapi.metmuseum.org/public/collection/v1/search?hasImages=true&isPublicDomain=true&q=${encodeURIComponent(query)}`;
    const res = await fetchWithTimeout(searchUrl, { headers: { Accept: 'application/json' } }, 5000);
    if (!res.ok) return [];
    const data = await res.json();
    const ids = Array.isArray(data?.objectIDs) ? data.objectIDs.slice(0, Math.min(limit, 4)) : [];
    if (!ids.length) return [];
    const details = await Promise.allSettled(
      ids.map(id => fetchWithTimeout(`https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`, { headers: { Accept: 'application/json' } }, 4500).then(r => r.ok ? r.json() : null))
    );
    const out = [];
    for (const d of details) {
      if (d.status !== 'fulfilled' || !d.value) continue;
      const obj = d.value;
      const url = obj.primaryImageSmall || obj.primaryImage;
      if (!url || !isSafeImageUrl(url) || isWatermarkedOrLowQualityUrl(url)) continue;
      out.push({
        url,
        thumbUrl: obj.primaryImageSmall || url,
        width: 1200,
        height: 900,
        aspectRatio: 1.33,
        source: 'Metropolitan Museum',
        attribution: obj.artistDisplayName ? `${obj.artistDisplayName} (The Met CC0)` : 'The Metropolitan Museum of Art (CC0)',
        title: String(obj.title || query).slice(0, 120)
      });
    }
    return out;
  } catch {
    return [];
  }
}

// 9. Library of Congress Public Photos API (100% Free, Zero Key — historical, civic, documentary photography)
async function searchLibraryOfCongress(query, limit = 5) {
  try {
    const endpoint = `https://www.loc.gov/photos/?q=${encodeURIComponent(query)}&fo=json&c=${Math.min(limit * 2, 10)}`;
    const res = await fetchWithTimeout(endpoint, { headers: { Accept: 'application/json' } }, 6000);
    if (!res.ok) return [];
    const data = await res.json();
    const results = Array.isArray(data?.results) ? data.results : [];
    const out = [];
    for (const r of results) {
      const urls = Array.isArray(r?.image_url) ? r.image_url : [];
      const best = urls.find(u => /\.(jpg|jpeg|png)(\?|$)/i.test(String(u))) || urls[0];
      if (!best || !isSafeImageUrl(best) || isWatermarkedOrLowQualityUrl(best)) continue;
      out.push({
        url: best,
        thumbUrl: best,
        width: 1200,
        height: 850,
        aspectRatio: 1.41,
        source: 'Library of Congress',
        attribution: 'Library of Congress Public Archive',
        title: String(r.title || query).slice(0, 120)
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function runKeylessProviders(query, orientation, desired, domainHint) {
  const tasks = [
    searchWikipediaExactSummary(query),
    searchWikimedia(query, desired),
    searchWikipediaMedia(query, desired),
    searchOpenverse(query, orientation, desired)
  ];
  if (domainHint === 'space_science') {
    tasks.push(searchNasaImages(query, desired));
  } else if (domainHint === 'nature_bio') {
    tasks.push(searchINaturalist(query, desired));
  } else if (domainHint === 'history_culture') {
    tasks.push(searchArtInstitute(query, Math.min(5, desired)));
    tasks.push(searchMetMuseum(query, Math.min(4, desired)));
    tasks.push(searchLibraryOfCongress(query, Math.min(5, desired)));
  } else if (domainHint === 'tech_industry') {
    tasks.push(searchNasaImages(query, 4));
    tasks.push(searchLibraryOfCongress(query, 4));
  } else {
    tasks.push(searchLibraryOfCongress(query, 4));
  }
  return Promise.allSettled(tasks);
}

/**
 * Multi-source 100% KEYLESS live image search — strictly real web imagery, ZERO external API keys, ZERO AI generation.
 */
export async function searchLiveImages({
  query,
  orientation = 'landscape',
  count = 6,
  excludeUrls = []
} = {}) {
  const cleaned = cleanQuery(query);
  if (!cleaned) return [];
  const desired = Math.max(1, Math.min(Number(count) || 6, 18));
  const excludeKeys = new Set((Array.isArray(excludeUrls) ? excludeUrls : []).map(normalizeImageDedupKey));
  const domainHint = detectImageDomain(cleaned);

  const combined = [];
  const seen = new Set(excludeKeys);

  const collectSettled = (settled, activeQuery) => {
    for (const res of settled) {
      if (res.status !== 'fulfilled' || !Array.isArray(res.value)) continue;
      for (const item of res.value) {
        const key = normalizeImageDedupKey(item.url);
        if (!item.url || !key || seen.has(key)) continue;
        seen.add(key);
        const score = scoreCandidate(item, orientation, activeQuery);
        combined.push({
          ...item,
          score
        });
      }
    }
  };

  // Tier 1: Exact concrete query across keyless federated providers
  const tier1 = await runKeylessProviders(cleaned, orientation, desired, domainHint);
  collectSettled(tier1, cleaned);

  // Tier 2: Simplified 3-noun phrase cascade if < 3 high-quality hits
  if (combined.filter(c => c.score >= 55).length < Math.min(3, desired)) {
    const simplified = simplifyQueryForFallback(cleaned, 3);
    if (simplified && simplified.toLowerCase() !== cleaned.toLowerCase()) {
      const tier2 = await runKeylessProviders(simplified, orientation, desired, domainHint);
      collectSettled(tier2, simplified);
    }
  }

  // Tier 3: Tight 2-noun core entity fallback if still < 2 hits
  if (combined.filter(c => c.score >= 50).length < Math.min(2, desired)) {
    const coreTwo = simplifyQueryForFallback(cleaned, 2);
    if (coreTwo && coreTwo.toLowerCase() !== cleaned.toLowerCase()) {
      const tier3 = await Promise.allSettled([
        searchWikipediaMedia(coreTwo, desired),
        searchWikimedia(coreTwo, desired),
        searchOpenverse(coreTwo, orientation, desired)
      ]);
      collectSettled(tier3, coreTwo);
    }
  }

  const queryTokens = extractQueryTokens(cleaned);
  let selected = queryTokens.length > 0
    ? combined.filter(c => (c.relevanceHits || 0) >= 1 && c.score >= 45)
    : combined;
  if (!selected.length) {
    // Graceful semantic fallback: allow top-ranked Wikipedia/Wikimedia/Openverse/NASA/iNaturalist hits that cleared quality checks
    selected = combined.filter(c =>
      (c.source === 'Wikipedia' || c.source === 'Wikimedia Commons' || c.source === 'Openverse' || c.source === 'NASA Image Library' || c.source === 'iNaturalist') && c.score >= 48
    );
  }
  selected.sort((a, b) => b.score - a.score);
  return selected.slice(0, desired);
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
 * Fetches an external image server-side with SSRF protection, retry, and LRU caching, returning a CORS-safe data URI.
 */
export async function proxyImageToDataUri(rawUrl) {
  if (!isSafeImageUrl(rawUrl) || !isSafePublicUrl(rawUrl)) {
    throw new Error('Blocked unsafe or unsupported image URL');
  }
  if (PROXY_CACHE.has(rawUrl)) {
    return PROXY_CACHE.get(rawUrl);
  }

  let lastErr = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetchWithTimeout(rawUrl, {
        redirect: 'manual',
        headers: {
          Accept: 'image/jpeg,image/png,image/webp,image/*;q=0.8'
        }
      }, 9500);

      if (!res.ok) {
        throw new Error(`Image fetch failed with status ${res.status}`);
      }
      const contentType = String(res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!contentType.startsWith('image/') || contentType.includes('svg')) {
        throw new Error(`URL did not return an image (got ${contentType || 'unknown'})`);
      }
      const clHeader = Number(res.headers.get('content-length') || 0);
      if (clHeader > MAX_PROXY_BYTES) {
        throw new Error(`Image exceeds maximum allowed size (${clHeader} bytes)`);
      }
      let buf;
      if (res.body && typeof res.body.getReader === 'function') {
        const reader = res.body.getReader();
        const chunks = [];
        let totalBytes = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          totalBytes += value.byteLength;
          if (totalBytes > MAX_PROXY_BYTES) {
            try { await reader.cancel(); } catch {}
            throw new Error(`Image exceeds maximum allowed size (${totalBytes} bytes)`);
          }
          chunks.push(value);
        }
        const merged = new Uint8Array(totalBytes);
        let offset = 0;
        for (const c of chunks) { merged.set(c, offset); offset += c.byteLength; }
        buf = merged.buffer;
      } else {
        buf = await res.arrayBuffer();
      }
      if (buf.byteLength === 0 || buf.byteLength > MAX_PROXY_BYTES) {
        throw new Error(`Image size out of bounds (${buf.byteLength} bytes)`);
      }
      const base64 = arrayBufferToBase64(buf);
      const result = {
        ok: true,
        dataUri: `data:${contentType};base64,${base64}`,
        contentType,
        byteLength: buf.byteLength,
        originalUrl: rawUrl
      };
      PROXY_CACHE.set(rawUrl, result);
      if (PROXY_CACHE.size > MAX_PROXY_CACHE_ENTRIES) {
        const oldest = PROXY_CACHE.keys().next().value;
        if (oldest) PROXY_CACHE.delete(oldest);
      }
      return result;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Image proxy failed');
}

export default async function handler(req) {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }

  const auth = await verifyAndLimit(req, 'none', 'image_search');
  if (!auth.authorized && !auth.isCreator) {
    return new Response(JSON.stringify({ error: auth.error || 'Unauthorized' }), {
      status: auth.status || 401,
      headers: { 'Content-Type': 'application/json' }
    });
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
      mode: 'live_image_search_only_keyless',
      externalApiKeysRequired: false,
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
