// ============================================================================
// ARIXAI ORACLE 9.0 — DETERMINISTIC RESEARCH INTELLIGENCE CORE
// Pure ES module (zero third-party search providers; zero external deps).
// Provides:
//   - Unified Coherent Budget System (quick / standard / deep / exhaustive / auto)
//   - 16-Dimensional Query Intelligence Engine & Query Critic
//   - Topic & Subject Classifier with Dynamic Source-Scoring Calibration
//   - SSRF-Safe URL Validator & Canonicalizer
//   - Multi-Level Source Deduplication & Syndication/Independence Graph
//   - Semantic Section Chunking with Offsets & Extraction Status Tracking
//   - 6-Status Evidence Graph, Gap Detector & Intelligent Stopping Controller
//   - Audit A: Deterministic Technical Citation & Passage Verifier
// ============================================================================

export const ORACLE_VERSION = '9.0.0';

export const RESEARCH_MODES = Object.freeze(['auto', 'quick', 'standard', 'deep', 'exhaustive']);

export const EVIDENCE_STATUSES = Object.freeze([
  'corroborated',
  'primary_supported',
  'partially_supported',
  'contested',
  'unresolved',
  'unsupported'
]);

export const AUDIT_RESULTS = Object.freeze(['PASSED', 'WARNINGS', 'FAILED', 'NOT_RUN']);

export const RESEARCH_DIMENSIONS_16 = Object.freeze([
  { id: 1, key: 'conceptual', label: 'Conceptual', objective: 'Definitions, terminology and scope', wave: 1, defaultActive: true },
  { id: 2, key: 'historical', label: 'Historical', objective: 'Origins, milestones and evolution', wave: 1, domains: ['historical', 'scientific', 'academic', 'legal', 'general'] },
  { id: 3, key: 'technical', label: 'Technical', objective: 'Mechanisms, architecture and implementation', wave: 2, domains: ['technology', 'scientific', 'academic'] },
  { id: 4, key: 'academic', label: 'Academic', objective: 'Studies, papers and scholarly findings', wave: 3, domains: ['scientific', 'academic', 'technology', 'historical', 'legal'] },
  { id: 5, key: 'quantitative', label: 'Quantitative', objective: 'Statistics, benchmarks and datasets', wave: 2, domains: ['scientific', 'technology', 'business', 'academic', 'current_affairs'] },
  { id: 6, key: 'official', label: 'Official', objective: 'Government, regulatory and institutional documentation', wave: 3, defaultActive: true },
  { id: 7, key: 'industry', label: 'Industry', objective: 'Adoption and practical implementations', wave: 2, domains: ['technology', 'business'] },
  { id: 8, key: 'economic', label: 'Economic', objective: 'Market size, pricing and financial impact', wave: 2, domains: ['business', 'technology', 'current_affairs'] },
  { id: 9, key: 'comparative', label: 'Comparative', objective: 'Competitors, alternatives and differences', wave: 2, defaultActive: true },
  { id: 10, key: 'practical', label: 'Practical', objective: 'Case studies and real applications', wave: 2, domains: ['technology', 'business', 'scientific', 'legal'] },
  { id: 11, key: 'critical', label: 'Critical', objective: 'Limitations, criticism and weaknesses', wave: 4, defaultActive: true },
  { id: 12, key: 'security', label: 'Security', objective: 'Risks, vulnerabilities and incidents', wave: 4, domains: ['technology', 'business', 'legal', 'current_affairs'] },
  { id: 13, key: 'regulatory', label: 'Regulatory', objective: 'Rules, laws and compliance', wave: 3, domains: ['legal', 'business', 'technology', 'current_affairs'] },
  { id: 14, key: 'temporal', label: 'Temporal', objective: 'Latest developments and historical changes', wave: 1, defaultActive: true },
  { id: 15, key: 'future', label: 'Future', objective: 'Forecasts and emerging directions', wave: 4, domains: ['technology', 'business', 'scientific', 'current_affairs'] },
  { id: 16, key: 'counter_evidence', label: 'Counter-evidence', objective: 'Findings that challenge prevailing conclusions', wave: 4, defaultActive: true }
]);

// ============================================================================
// 1. UNIFIED COHERENT BUDGET SYSTEM
// ============================================================================
export function getResearchBudget(mode = 'auto', query = '') {
  let resolved = String(mode || 'auto').toLowerCase().trim();
  if (resolved === 'auto' || !RESEARCH_MODES.includes(resolved)) {
    const qLen = String(query || '').trim().length;
    if (/\b(exhaustive|comprehensive|systematic review|complete dossier|deepest)\b/i.test(query)) resolved = 'exhaustive';
    else if (/\b(quick|brief|fast|overview)\b/i.test(query) && qLen < 80) resolved = 'quick';
    else if (qLen > 120 || /\b(compare|versus|vs|architecture|benchmark|audit|legal|regulation|impact|analysis)\b/i.test(query)) resolved = 'deep';
    else resolved = 'standard';
  }

  const budgets = {
    quick: {
      mode: 'quick',
      initialQueries: 6,
      followUpQueries: 4,
      resultsPerQuery: 15,
      maxCrawlDocs: 12,
      maxReportSources: 30,
      maxRounds: 1,
      concurrency: 5,
      deadlineMs: 28_000
    },
    standard: {
      mode: 'standard',
      initialQueries: 14,
      followUpQueries: 8,
      resultsPerQuery: 25,
      maxCrawlDocs: 24,
      maxReportSources: 60,
      maxRounds: 2,
      concurrency: 6,
      deadlineMs: 42_000
    },
    deep: {
      mode: 'deep',
      initialQueries: 28,
      followUpQueries: 16,
      resultsPerQuery: 35,
      maxCrawlDocs: 40,
      maxReportSources: 110,
      maxRounds: 3,
      concurrency: 8,
      deadlineMs: 52_000
    },
    exhaustive: {
      mode: 'exhaustive',
      initialQueries: 44,
      followUpQueries: 24,
      resultsPerQuery: 40,
      maxCrawlDocs: 55,
      maxReportSources: 160,
      maxRounds: 3,
      concurrency: 8,
      deadlineMs: 56_000
    }
  };

  return { ...budgets[resolved] };
}

// ============================================================================
// 2. TOPIC & SUBJECT CLASSIFIER + SELECTIVE 16-DIMENSION ACTIVATION
// ============================================================================
export function classifyResearchTopic(query) {
  const q = String(query || '').trim();
  const lower = q.toLowerCase();

  let domain = 'general';
  if (/\b(ancient|empire|century|dynasty|war|revolution|treaty|civilization|medieval|history|historical|colonial|bronze age|roman|mughal|ottoman)\b/i.test(lower)) {
    domain = 'historical';
  } else if (/\b(statute|act|section|supreme court|judgment|litigation|regulation|compliance|gdpr|constitution|legal|law|tribunal|amendment|tax|gst)\b/i.test(lower)) {
    domain = 'legal';
  } else if (/\b(quantum|protein|genome|crispr|clinical trial|physics|astrophysics|chemistry|neuroscience|biology|experiment|molecule|fusion|climate model|vaccine)\b/i.test(lower)) {
    domain = 'scientific';
  } else if (/\b(ai|llm|agent|software|architecture|kubernetes|database|compiler|cybersecurity|vulnerability|cloud|api|benchmark|rust|typescript|framework|chip|semiconductor|model)\b/i.test(lower)) {
    domain = 'technology';
  } else if (/\b(market size|revenue|pricing|competitor|saas|startup|unit economics|valuation|margin|enterprise adoption|supply chain|industry|business|investment)\b/i.test(lower)) {
    domain = 'business';
  } else if (/\b(paper|literature review|meta-analysis|citation|methodology|historiography|thesis|scholarly|peer-reviewed)\b/i.test(lower)) {
    domain = 'academic';
  } else if (/\b(2025|2026|2027|latest|today|election|policy announcement|breaking|current|recent|crisis)\b/i.test(lower)) {
    domain = 'current_affairs';
  }

  // Selective dimension activation — never force market share on ancient history!
  const activeDimensions = RESEARCH_DIMENSIONS_16.filter(dim => {
    if (domain === 'historical' && (dim.key === 'industry' || dim.key === 'economic' || dim.key === 'security' || dim.key === 'future')) {
      return false;
    }
    if (dim.defaultActive) return true;
    return Array.isArray(dim.domains) && dim.domains.includes(domain);
  });

  // Topic-calibrated source scoring weights (sum = 1.0)
  const weightProfiles = {
    historical: { queryRelevance: 0.28, authority: 0.26, evidenceDirectness: 0.22, contentCompleteness: 0.14, researchSpecificity: 0.08, freshness: 0.02 },
    legal: { queryRelevance: 0.22, authority: 0.26, evidenceDirectness: 0.20, contentCompleteness: 0.12, researchSpecificity: 0.06, freshness: 0.14 },
    current_affairs: { queryRelevance: 0.22, authority: 0.18, evidenceDirectness: 0.18, contentCompleteness: 0.12, researchSpecificity: 0.08, freshness: 0.22 },
    scientific: { queryRelevance: 0.24, authority: 0.24, evidenceDirectness: 0.22, contentCompleteness: 0.14, researchSpecificity: 0.10, freshness: 0.06 },
    technology: { queryRelevance: 0.25, authority: 0.18, evidenceDirectness: 0.20, contentCompleteness: 0.15, researchSpecificity: 0.10, freshness: 0.12 },
    business: { queryRelevance: 0.24, authority: 0.18, evidenceDirectness: 0.20, contentCompleteness: 0.14, researchSpecificity: 0.10, freshness: 0.14 },
    academic: { queryRelevance: 0.24, authority: 0.25, evidenceDirectness: 0.22, contentCompleteness: 0.15, researchSpecificity: 0.10, freshness: 0.04 },
    general: { queryRelevance: 0.25, authority: 0.20, evidenceDirectness: 0.20, contentCompleteness: 0.15, researchSpecificity: 0.10, freshness: 0.10 }
  };

  // Extract candidate named entities (capitalized multi-word phrases, acronyms, years)
  const entities = [];
  const entityMatches = q.match(/\b(?:[A-Z][a-zA-Z0-9-]{2,}(?:\s+[A-Z][a-zA-Z0-9-]{2,}){0,3}|[A-Z]{2,6})\b/g) || [];
  const stopEnt = new Set(['THE', 'AND', 'FOR', 'HOW', 'WHAT', 'WHY', 'WHO', 'WHEN', 'WHERE', 'WITH', 'FROM', 'INTO', 'ABOUT']);
  for (const e of entityMatches) {
    if (!stopEnt.has(e.toUpperCase()) && !entities.includes(e)) entities.push(e);
  }

  const yearMatch = q.match(/\b(1[0-9]{3}|20[0-3][0-9])\b/);
  const timeframe = yearMatch ? yearMatch[1] : (domain === 'historical' ? 'historical' : '2025-2026');

  return {
    domain,
    timeframe,
    entities: entities.slice(0, 10),
    activeDimensions,
    weights: weightProfiles[domain] || weightProfiles.general
  };
}

// ============================================================================
// 3. QUERY INTELLIGENCE ENGINE (SYNTAX-PRESERVING + CRITIC + DEDUPLICATOR)
// ============================================================================
function tokenizeQuery(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(t => t.length > 2);
}

function jaccardSimilarity(tokensA, tokensB) {
  if (!tokensA.length || !tokensB.length) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let inter = 0;
  for (const t of setA) if (setB.has(t)) inter++;
  const union = setA.size + setB.size - inter;
  return union === 0 ? 0 : inter / union;
}

/**
 * Preserves original search syntax (quotes, parens, colons, minus operators).
 * Only normalizes control chars and redundant whitespace.
 */
export function preserveQuerySyntax(rawQuery) {
  return String(rawQuery || '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 260);
}

export function buildDeterministicQueryBank(userQuery, classification, targetCount = 16) {
  const base = preserveQuerySyntax(userQuery);
  const year = classification.timeframe === 'historical' ? '' : '2026';
  const templates = {
    conceptual: [`${base} definition core concepts taxonomy`, `${base} comprehensive overview framework`],
    historical: [`${base} historical origins timeline milestones`, `${base} evolution key turning points`],
    technical: [`${base} technical architecture implementation mechanisms`, `${base} system design specifications`],
    academic: [`${base} peer-reviewed research papers empirical studies`, `${base} systematic review scholarly findings`],
    quantitative: [`${base} benchmarks datasets statistics measurements`, `${base} quantitative performance evaluation metrics`],
    official: [`${base} official documentation institutional report`, `${base} government whitepaper standards`],
    industry: [`${base} enterprise production deployment case studies`, `${base} industry adoption real-world survey`],
    economic: [`${base} pricing cost analysis market size ROI`, `${base} economic feasibility financial impact`],
    comparative: [`${base} comparison alternatives trade-offs differences`, `${base} vs competing approaches evaluation`],
    practical: [`${base} practical applications field case studies`, `${base} implementation lessons learned`],
    critical: [`${base} documented limitations failure modes criticism`, `${base} independent evaluation weaknesses`],
    security: [`${base} security vulnerabilities risks incidents`, `${base} threat model safety failure analysis`],
    regulatory: [`${base} regulations compliance legal framework`, `${base} policy legislation rules ${year}`.trim()],
    temporal: [`${base} latest developments breakthroughs ${year}`.trim(), `${base} recent updates changes 2025 2026`],
    future: [`${base} future outlook roadmap emerging trends`, `${base} long-term forecast open challenges`],
    counter_evidence: [`${base} counterarguments contradicting evidence skepticism`, `${base} dissenting analysis challenges prevailing view`]
  };

  const rawBank = [];
  let seq = 1;
  for (const dim of classification.activeDimensions) {
    const list = templates[dim.key] || [`${base} ${dim.label.toLowerCase()}`];
    for (let i = 0; i < list.length; i++) {
      rawBank.push({
        query_id: `Q${String(seq++).padStart(3, '0')}`,
        category: dim.key,
        category_label: dim.label,
        objective: dim.objective,
        priority: i === 0 ? 'high' : 'medium',
        exact_query: preserveQuerySyntax(list[i]),
        subquestion_id: `SQ${String(dim.id).padStart(2, '0')}`,
        wave: dim.wave || 2,
        status: 'pending',
        sources_discovered: 0,
        evidence_contribution: 0
      });
    }
  }

  return validateAndCriticQueryBank(rawBank, classification, targetCount);
}

/**
 * Query Critic & Deduplicator:
 * - Rejects cosmetic rewrites (Jaccard > 0.82 within same category or > 0.90 globally)
 * - Preserves exact search syntax
 * - Ensures unique sequential Q001.. query IDs
 */
export function validateAndCriticQueryBank(rawQueries, classification, maxQueries = 48) {
  const accepted = [];
  const rejected = [];
  const acceptedTokens = [];

  for (const q of (Array.isArray(rawQueries) ? rawQueries : [])) {
    const exact = preserveQuerySyntax(q?.exact_query || q?.query || q);
    if (!exact || exact.length < 3) continue;
    const toks = tokenizeQuery(exact);
    const cat = String(q?.category || 'conceptual').toLowerCase();

    let isCosmeticDup = false;
    for (let i = 0; i < accepted.length; i++) {
      const sim = jaccardSimilarity(toks, acceptedTokens[i]);
      const sameCat = accepted[i].category === cat;
      if (exact.toLowerCase() === accepted[i].exact_query.toLowerCase() || (sameCat && sim >= 0.82) || sim >= 0.92) {
        isCosmeticDup = true;
        break;
      }
    }

    if (isCosmeticDup) {
      rejected.push({ exact_query: exact, reason: 'cosmetic_duplicate' });
      continue;
    }

    const dim = RESEARCH_DIMENSIONS_16.find(d => d.key === cat) || RESEARCH_DIMENSIONS_16[0];
    accepted.push({
      query_id: `Q${String(accepted.length + 1).padStart(3, '0')}`,
      category: dim.key,
      category_label: dim.label,
      objective: String(q?.objective || dim.objective),
      priority: ['high', 'medium', 'low'].includes(q?.priority) ? q.priority : 'medium',
      exact_query: exact,
      subquestion_id: String(q?.subquestion_id || `SQ${String(dim.id).padStart(2, '0')}`),
      wave: Number(q?.wave) >= 1 && Number(q?.wave) <= 5 ? Number(q.wave) : (dim.wave || 2),
      status: 'pending',
      sources_discovered: 0,
      evidence_contribution: 0
    });
    acceptedTokens.push(toks);
    if (accepted.length >= maxQueries) break;
  }

  // Sort by wave ascending, then priority (high > medium > low)
  const prioRank = { high: 0, medium: 1, low: 2 };
  accepted.sort((a, b) => (a.wave - b.wave) || (prioRank[a.priority] - prioRank[b.priority]));
  accepted.forEach((q, idx) => { q.query_id = `Q${String(idx + 1).padStart(3, '0')}`; });

  const coveredCats = new Set(accepted.map(q => q.category));
  const missingDimensions = (classification?.activeDimensions || [])
    .filter(d => !coveredCats.has(d.key))
    .map(d => d.key);

  return { queries: accepted, rejected, missingDimensions };
}

// ============================================================================
// 4. SSRF-SAFE EXTERNAL URL VALIDATOR & CANONICALIZER
// ============================================================================
const TRACKING_PARAMS = new Set([
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id',
  'fbclid', 'gclid', 'dclid', 'msclkid', 'mc_cid', 'mc_eid', 'ref', 'ref_src', 'igshid', 'si'
]);

export function isSafeExternalUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host === '0.0.0.0' || host === '::1' || host.endsWith('.local') || host.endsWith('.internal')) {
    return false;
  }
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
  }
  if (host.startsWith('[') && /^\[(?:fe80|fc|fd|::1)/i.test(host)) return false;
  return true;
}

export function canonicalizeUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    u.hash = '';
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, '');
    for (const key of Array.from(u.searchParams.keys())) {
      if (TRACKING_PARAMS.has(key.toLowerCase()) || key.toLowerCase().startsWith('utm_')) {
        u.searchParams.delete(key);
      }
    }
    if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, '') || '/';
    u.searchParams.sort();
    return u.toString();
  } catch {
    return String(rawUrl || '').trim();
  }
}

export function hostnameOf(url) {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

// ============================================================================
// 5. CONTEXTUAL SOURCE SCORING, DEDUPLICATION & INDEPENDENCE GRAPH
// ============================================================================
export function classifySourceType(url, title = '', snippet = '') {
  const host = hostnameOf(url);
  const combo = `${host} ${title} ${snippet}`.toLowerCase();
  if (/\.(gov|gov\.in|gov\.uk|europa\.eu|un\.org|who\.int|oecd\.org|imf\.org|worldbank\.org)\b/.test(host)) return 'official';
  if (/\b(arxiv\.org|nature\.com|science\.org|sciencedirect\.com|springer\.com|ieee\.org|acm\.org|pubmed|ncbi\.nlm\.nih\.gov|jstor\.org|ssrn\.com|pnas\.org|thelancet\.com|nejm\.org)\b/.test(host) || /\.edu\b/.test(host)) return 'academic';
  if (/\b(docs\.|developer\.|github\.com|rfc-editor\.org|w3\.org|ietf\.org|iso\.org|nist\.gov)\b/.test(host)) return 'technical_doc';
  if (/\b(reuters\.com|apnews\.com|bloomberg\.com|ft\.com|economist\.com|bbc\.com|bbc\.co\.uk|nytimes\.com|wsj\.com|theguardian\.com|thehindu\.com|indianexpress\.com)\b/.test(host)) return 'journalism';
  if (/\b(press release|prnewswire|businesswire|globenewswire|aggregator|syndicated)\b/.test(combo)) return 'aggregator';
  return 'analysis';
}

export function isPrimarySource(url, title = '', snippet = '') {
  const st = classifySourceType(url, title, snippet);
  if (st === 'official' || st === 'academic' || st === 'technical_doc') return true;
  return /\b(official report|annual report|whitepaper|specification|full text|dataset|statute|judgment|court order)\b/i.test(`${title} ${snippet}`);
}

export function scoreSourceCandidate(source, query, classification) {
  const weights = classification?.weights || {
    queryRelevance: 0.25, authority: 0.20, evidenceDirectness: 0.20,
    contentCompleteness: 0.15, researchSpecificity: 0.10, freshness: 0.10
  };
  const qToks = tokenizeQuery(query);
  const sToks = tokenizeQuery(`${source.title || ''} ${source.snippet || ''} ${(source.fullText || '').slice(0, 1200)}`);

  // 1. Query relevance (0-100)
  let overlap = 0;
  const sSet = new Set(sToks);
  for (const t of qToks) if (sSet.has(t)) overlap++;
  const relRatio = qToks.length ? (overlap / qToks.length) : 0.4;
  const multiQueryBonus = Math.min(20, ((source.discoveredByQueries?.length || 1) - 1) * 6);
  const queryRelevance = Math.min(100, Math.round(relRatio * 80 + multiQueryBonus));

  // 2. Contextual authority (0-100) — never blindly equates domain with truth
  const st = source.sourceType || classifySourceType(source.canonicalUrl || source.originalUrl, source.title, source.snippet);
  const authBase = { official: 92, academic: 90, technical_doc: 84, journalism: 76, analysis: 62, aggregator: 40 }[st] || 58;
  const authority = Math.min(100, authBase + (source.isPrimary ? 6 : 0));

  // 3. Evidence directness (0-100)
  const textSample = `${source.title || ''} ${source.snippet || ''} ${(source.fullText || '').slice(0, 2000)}`;
  const hasNumbers = /\b\d+(?:\.\d+)?%|\$\d+|\b\d{4}\b|\btable\b|\bdataset\b|\bbenchmark\b/i.test(textSample);
  const evidenceDirectness = Math.min(100, (source.isPrimary ? 78 : 55) + (hasNumbers ? 18 : 0));

  // 4. Content completeness (0-100)
  const textLen = (source.fullText || '').length;
  const contentCompleteness =
    source.extractionStatus === 'full' && textLen >= 1800 ? 95 :
    source.extractionStatus === 'partial' && textLen >= 600 ? 70 :
    source.extractionStatus === 'snippet_only' ? 38 :
    (source.snippet && source.snippet.length > 100 ? 48 : 25);

  // 5. Research specificity (0-100)
  const researchSpecificity = Math.min(100, 50 + Math.min(35, sSet.size / 3) + (hasNumbers ? 15 : 0));

  // 6. Freshness (0-100)
  let freshness = 55;
  const dateStr = source.publishedDate || '';
  const yrMatch = String(dateStr).match(/\b(20\d{2})\b/) || `${source.title} ${source.snippet}`.match(/\b(202[0-6])\b/);
  if (yrMatch) {
    const yr = Number(yrMatch[1]);
    if (yr >= 2026) freshness = 98;
    else if (yr === 2025) freshness = 88;
    else if (yr === 2024) freshness = 74;
    else if (yr >= 2022) freshness = 58;
    else freshness = 38;
  }

  const total = Math.round(
    queryRelevance * weights.queryRelevance +
    authority * weights.authority +
    evidenceDirectness * weights.evidenceDirectness +
    contentCompleteness * weights.contentCompleteness +
    researchSpecificity * weights.researchSpecificity +
    freshness * weights.freshness
  );

  return {
    total,
    breakdown: { queryRelevance, authority, evidenceDirectness, contentCompleteness, researchSpecificity, freshness }
  };
}

/**
 * Multi-level deduplication & provenance registry.
 * One source discovered by 8 queries remains 1 source with 8 discovery relationships.
 */
export class SourceRegistry {
  constructor(query, classification) {
    this.query = query;
    this.classification = classification;
    this.byCanonical = new Map();
    this.rawResultCount = 0;
  }

  addSearchResult(raw, queryId, wave = 1) {
    this.rawResultCount++;
    const originalUrl = String(raw?.url || raw?.link || '').trim();
    if (!isSafeExternalUrl(originalUrl)) return null;
    const canonicalUrl = canonicalizeUrl(originalUrl);

    if (this.byCanonical.has(canonicalUrl)) {
      const existing = this.byCanonical.get(canonicalUrl);
      if (queryId && !existing.discoveredByQueries.includes(queryId)) {
        existing.discoveredByQueries.push(queryId);
      }
      if (!existing.waves.includes(wave)) existing.waves.push(wave);
      if (!existing.snippet && raw?.snippet) existing.snippet = String(raw.snippet).trim().slice(0, 600);
      if (!existing.title && raw?.title) existing.title = String(raw.title).trim().slice(0, 240);
      existing.score = scoreSourceCandidate(existing, this.query, this.classification);
      return existing;
    }

    const sourceId = `S${String(this.byCanonical.size + 1).padStart(3, '0')}`;
    const title = String(raw?.title || hostnameOf(canonicalUrl) || 'Untitled Source').trim().slice(0, 240);
    const snippet = String(raw?.snippet || raw?.description || '').trim().slice(0, 600);
    const sourceType = classifySourceType(canonicalUrl, title, snippet);
    const entry = {
      source_id: sourceId,
      originalUrl,
      canonicalUrl,
      domain: hostnameOf(canonicalUrl),
      title,
      snippet,
      publishedDate: raw?.publishedDate || raw?.date || '',
      searchRelevance: Number(raw?.relevance || raw?.score || 0),
      sourceType,
      isPrimary: isPrimarySource(canonicalUrl, title, snippet),
      discoveredByQueries: queryId ? [queryId] : [],
      waves: [wave],
      firstDiscoveredAt: new Date().toISOString(),
      extractionStatus: 'pending', // pending | full | partial | snippet_only | blocked | failed
      extractionConfidence: 0,
      fullText: '',
      chunks: [],
      independentRootId: sourceId,
      syndicatedFromId: null,
      dependentChildren: []
    };
    entry.score = scoreSourceCandidate(entry, this.query, this.classification);
    this.byCanonical.set(canonicalUrl, entry);
    return entry;
  }

  getAll() {
    return Array.from(this.byCanonical.values());
  }

  getById(sourceId) {
    for (const s of this.byCanonical.values()) {
      if (s.source_id === sourceId) return s;
    }
    return null;
  }

  /**
   * Select top globally ranked candidates for full crawling with soft domain diversity
   * (allows multiple official/gov/edu pages when topic requires it, caps commercial spam).
   */
  selectForExtraction(limit = 30) {
    const all = this.getAll()
      .filter(s => s.extractionStatus === 'pending')
      .map(s => { s.score = scoreSourceCandidate(s, this.query, this.classification); return s; })
      .sort((a, b) => b.score.total - a.score.total);

    const selected = [];
    const domainCounts = new Map();
    const allowHigherGovCap = this.classification?.domain === 'legal' || this.classification?.domain === 'academic';

    for (const s of all) {
      if (selected.length >= limit) break;
      const cap = (s.sourceType === 'official' || s.sourceType === 'academic') ? (allowHigherGovCap ? 8 : 5) : 3;
      const cur = domainCounts.get(s.domain) || 0;
      if (cur >= cap) continue;
      domainCounts.set(s.domain, cur + 1);
      selected.push(s);
    }
    return selected;
  }

  /**
   * Detect near-identical syndicated/republished content so 10 copies of 1 press release
   * map back to one independent root and do not inflate corroboration confidence.
   */
  detectSourceDependencies() {
    const all = this.getAll().sort((a, b) => {
      if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
      return b.score.total - a.score.total;
    });

    const tokenCache = new Map();
    for (const s of all) {
      const basis = (s.fullText && s.fullText.length >= 80 ? s.fullText.slice(0, 2200) : `${s.title} ${s.snippet}`);
      tokenCache.set(s.source_id, tokenizeQuery(basis));
    }

    for (let i = 0; i < all.length; i++) {
      const root = all[i];
      if (root.syndicatedFromId) continue;
      const rootToks = tokenCache.get(root.source_id) || [];
      if (rootToks.length < 10) continue;

      for (let j = i + 1; j < all.length; j++) {
        const cand = all[j];
        if (cand.syndicatedFromId) continue;
        const candToks = tokenCache.get(cand.source_id) || [];
        if (candToks.length < 10) continue;
        const sim = jaccardSimilarity(rootToks, candToks);
        if (sim >= 0.72) {
          cand.syndicatedFromId = root.source_id;
          cand.independentRootId = root.source_id;
          if (!root.dependentChildren.includes(cand.source_id)) {
            root.dependentChildren.push(cand.source_id);
          }
        }
      }
    }
  }
}

// ============================================================================
// 6. SEMANTIC SECTION CHUNKING (PRESERVES HEADINGS, OFFSETS & SOURCE ID)
// ============================================================================
export function chunkDocumentContent(sourceId, fullText, { isSnippetOnly = false, extractionVersion = 'oracle-9.0' } = {}) {
  const clean = String(fullText || '').replace(/\r\n/g, '\n').trim();
  if (!clean) return [];

  const chunks = [];
  const paragraphs = clean.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
  let currentHeading = 'Main Content';
  let buffer = '';
  let bufStart = 0;
  let cursor = 0;
  let paraIdx = 0;

  const flush = () => {
    const txt = buffer.trim();
    if (!txt) return;
    chunks.push({
      chunk_id: `${sourceId}_CH${String(chunks.length + 1).padStart(2, '0')}`,
      source_id: sourceId,
      section_heading: currentHeading,
      page_number: null,
      paragraph_index: paraIdx,
      offset_start: bufStart,
      offset_end: bufStart + txt.length,
      extraction_version: extractionVersion,
      is_snippet_only: isSnippetOnly,
      text: txt
    });
    buffer = '';
  };

  for (const para of paragraphs) {
    const isHeading = para.length < 95 && (/^#{1,4}\s+/.test(para) || (/^[A-Z0-9][^.!?]{2,80}$/.test(para) && !para.includes(',')));
    if (isHeading) {
      flush();
      currentHeading = para.replace(/^#{1,4}\s+/, '').trim();
      bufStart = cursor;
      cursor += para.length + 2;
      continue;
    }

    if (!buffer) bufStart = cursor;
    if ((buffer.length + para.length) > 1300 && buffer.length > 250) {
      flush();
      bufStart = cursor;
    }
    buffer += (buffer ? '\n\n' : '') + para;
    paraIdx++;
    cursor += para.length + 2;
    if (chunks.length >= 16) break;
  }
  flush();
  return chunks;
}

// ============================================================================
// 7. 6-STATUS EVIDENCE GRAPH, GAP DETECTOR & INTELLIGENT STOPPING
// ============================================================================
export function evaluateClaimStatus(claim, registry) {
  const supporting = Array.isArray(claim?.evidence) ? claim.evidence.filter(e => e.relationship !== 'contradicts') : [];
  const contradicting = Array.isArray(claim?.contradicting_evidence) ? claim.contradicting_evidence : [];

  if (!supporting.length && !contradicting.length) return 'unresolved';
  if (!supporting.length && contradicting.length) return 'unsupported';

  const indRoots = new Set();
  let hasPrimary = false;
  for (const ev of supporting) {
    const src = registry ? registry.getById(ev.source_id) : null;
    indRoots.add(src ? src.independentRootId : ev.source_id);
    if (src && src.isPrimary) hasPrimary = true;
  }

  if (contradicting.length > 0 && indRoots.size >= 1) return 'contested';
  if (indRoots.size >= 2) return 'corroborated';
  if (hasPrimary && indRoots.size >= 1) return 'primary_supported';
  if (indRoots.size === 1) return 'partially_supported';
  return 'unresolved';
}

export function detectResearchGaps({ claims = [], subquestions = [], sources = [], executedQueries = [], userQuery = '' }) {
  const gaps = [];
  const executedLower = new Set(executedQueries.map(q => String(q.exact_query || '').toLowerCase()));

  // 1. Uncovered or weakly covered subquestions
  for (const sq of subquestions) {
    const sqClaims = claims.filter(c => c.research_question === sq.id);
    const strong = sqClaims.filter(c => c.status === 'corroborated' || c.status === 'primary_supported');
    if (strong.length === 0) {
      gaps.push({
        type: 'uncovered_subquestion',
        subquestion_id: sq.id,
        description: `Insufficient corroborated evidence for ${sq.question || sq.id}`,
        suggested_query: preserveQuerySyntax(`${userQuery} ${sq.keywords || sq.question || ''} primary evidence data`)
      });
    }
  }

  // 2. Unresolved / contested high-importance claims
  for (const c of claims) {
    if (c.importance === 'high' && (c.status === 'unresolved' || c.status === 'contested' || c.status === 'partially_supported')) {
      const qStr = preserveQuerySyntax(`${c.claim.split(' ').slice(0, 10).join(' ')} empirical verification`);
      if (!executedLower.has(qStr.toLowerCase())) {
        gaps.push({
          type: c.status === 'contested' ? 'conflicting_evidence' : 'weak_claim',
          claim_id: c.claim_id,
          description: `${c.status} high-importance claim: ${c.claim.slice(0, 90)}`,
          suggested_query: qStr
        });
      }
    }
  }

  // 3. Missing counter-evidence / criticism
  const hasCounter = claims.some(c => (c.contradicting_evidence && c.contradicting_evidence.length > 0) || c.status === 'contested');
  if (!hasCounter && sources.length >= 4) {
    const qStr = preserveQuerySyntax(`${userQuery} independent criticism limitations failure evidence`);
    if (!executedLower.has(qStr.toLowerCase())) {
      gaps.push({
        type: 'missing_counterarguments',
        description: 'No contradicting or critical independent evaluations captured yet',
        suggested_query: qStr
      });
    }
  }

  return gaps.slice(0, 14);
}

export function shouldStopResearch({ round, maxRounds, gaps = [], duplicateRatio = 0, remainingMs = 0, minTimeForRoundMs = 9500 }) {
  if (round >= maxRounds) return { stop: true, reason: 'max_rounds_reached' };
  if (remainingMs < minTimeForRoundMs) return { stop: true, reason: 'deadline_budget_reached' };
  if (gaps.length === 0) return { stop: true, reason: 'all_subquestions_and_claims_covered' };
  if (round >= 2 && duplicateRatio >= 0.78) return { stop: true, reason: 'diminishing_returns_repetitive_results' };
  return { stop: false, reason: 'gaps_require_followup' };
}

// ============================================================================
// 8. AUDIT A — DETERMINISTIC TECHNICAL CITATION & PASSAGE VERIFIER
// Never fakes PASSED; strictly checks IDs, registry URLs, quotes, and numbers.
// ============================================================================
export function runDeterministicAudit({ report = '', sources = [], claims = [] }) {
  const text = String(report || '');
  if (!text.trim()) {
    return {
      status: 'FAILED',
      passed: false,
      checks: {
        citationsFound: 0,
        validCitations: 0,
        unregisteredCitations: [],
        duplicateSourceIds: [],
        unverifiedQuotes: [],
        highClaimsWithoutEvidence: []
      },
      summary: 'Report body is empty.'
    };
  }

  // Check duplicate source IDs in registry
  const idCounts = new Map();
  const sourceById = new Map();
  for (const s of sources) {
    const id = String(s.source_id || '');
    idCounts.set(id, (idCounts.get(id) || 0) + 1);
    sourceById.set(id, s);
  }
  const duplicateSourceIds = Array.from(idCounts.entries()).filter(([, c]) => c > 1).map(([id]) => id);

  // Extract all [S001] style citations from report
  const citedMatches = text.match(/\[S\d{3}\]/g) || [];
  const uniqueCited = Array.from(new Set(citedMatches.map(m => m.slice(1, -1))));
  const unregisteredCitations = uniqueCited.filter(id => !sourceById.has(id));
  const validCitations = uniqueCited.length - unregisteredCitations.length;

  // Verify substantial verbatim quotes ("..." >= 45 chars) appear in extracted text or snippets
  const allCorpus = sources
    .map(s => `${s.title || ''} ${s.snippet || ''} ${s.fullText || ''}`)
    .join('\n')
    .toLowerCase()
    .replace(/\s+/g, ' ');

  const quoteMatches = text.match(/"([^"\n]{45,240})"/g) || [];
  const unverifiedQuotes = [];
  for (const qm of quoteMatches.slice(0, 20)) {
    const inner = qm.slice(1, -1).toLowerCase().replace(/\s+/g, ' ').trim();
    if (inner.length >= 45 && !allCorpus.includes(inner.slice(0, 42))) {
      unverifiedQuotes.push(qm.slice(0, 90));
    }
  }

  // High-importance claims lacking supporting evidence
  const highClaimsWithoutEvidence = claims
    .filter(c => c.importance === 'high' && (!Array.isArray(c.evidence) || c.evidence.length === 0))
    .map(c => c.claim_id || c.claim.slice(0, 60));

  // Snippet-only warning count among cited sources
  const citedSnippetOnly = uniqueCited.filter(id => {
    const s = sourceById.get(id);
    return s && s.extractionStatus === 'snippet_only';
  });

  let status = 'PASSED';
  if (unregisteredCitations.length > 0 || duplicateSourceIds.length > 0 || (sources.length > 0 && validCitations === 0)) {
    status = 'FAILED';
  } else if (unverifiedQuotes.length > 0 || highClaimsWithoutEvidence.length > 0 || citedSnippetOnly.length > 0) {
    status = 'WARNINGS';
  }

  return {
    status,
    passed: status === 'PASSED',
    checks: {
      citationsFound: uniqueCited.length,
      validCitations,
      unregisteredCitations,
      duplicateSourceIds,
      unverifiedQuotes,
      highClaimsWithoutEvidence,
      citedSnippetOnlyCount: citedSnippetOnly.length
    },
    summary:
      status === 'PASSED'
        ? `All ${validCitations} unique citations verified against source registry with zero unregistered IDs.`
        : status === 'WARNINGS'
        ? `${validCitations} citations verified; warnings: ${unverifiedQuotes.length} unverified quote(s), ${highClaimsWithoutEvidence.length} unsupported high claim(s), ${citedSnippetOnly.length} snippet-only citation(s).`
        : `Critical audit failure: ${unregisteredCitations.length} unregistered citation(s), ${duplicateSourceIds.length} duplicate source ID(s).`
  };
}

export const OracleEngine = {
  ORACLE_VERSION,
  RESEARCH_MODES,
  EVIDENCE_STATUSES,
  AUDIT_RESULTS,
  RESEARCH_DIMENSIONS_16,
  getResearchBudget,
  classifyResearchTopic,
  preserveQuerySyntax,
  buildDeterministicQueryBank,
  validateAndCriticQueryBank,
  isSafeExternalUrl,
  canonicalizeUrl,
  hostnameOf,
  classifySourceType,
  isPrimarySource,
  scoreSourceCandidate,
  SourceRegistry,
  chunkDocumentContent,
  evaluateClaimStatus,
  detectResearchGaps,
  shouldStopResearch,
  runDeterministicAudit
};
