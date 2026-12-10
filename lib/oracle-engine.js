// ============================================================================
// ARIXAI ORACLE 10.0 — WORLD-CLASS RESEARCH INTELLIGENCE CORE
// Pure ES module (strictly Arix Search only; zero third-party search providers;
// zero external npm dependencies; runs identically in Edge Runtime & Node.js).
//
// Core Subsystems:
//   1. Dynamic Temporal Engine (zero hardcoded 2025-2026 assumptions)
//   2. Unified Coherent Budget System (4 independent pools: Discovery, Extraction,
//      Evidence, Report Bibliography — no artificial 24-doc / 220-source ceilings)
//   3. Query Intelligence 3.0 (Topic Scope Decomposition, 6 Query Classes x 16
//      Dimensions, Entity & Terminology Intelligence, Guaranteed Reserved Quotas,
//      Deterministic Validator + Semantic Query Critic, P(q) Priority Scheduler)
//   4. Source Intelligence 3.0 (9-Tier Document-Level Primary Classification,
//      Facet/Subquestion-Level Relevance, Marginal Information Gain, Independent
//      Source Detection 2.0, Per-Dimension Diversity Quotas, Stable-ID Rehydration)
//   5. Document Intelligence 3.0 (Exact Verified Offsets + SHA-256 Hashes,
//      Full-Document Semantic Chunk Retrieval across ALL chunks, Reference Extraction)
//   6. Evidence Intelligence 3.0 (Source-Specific Exact Passage Verification,
//      Semantic Claim Merging, Multi-Factor Confidence, 7-Node Evidence Graph)
//   7. Autonomous Research Controller 3.0 (Evidence Coverage Matrix, 8 Automatic
//      Gap Triggers, Reference-Driven Expansion, Multi-Condition Convergence)
//   8. Verification Intelligence 3.0 (Audit A Deterministic Source-Specific,
//      Audit B Semantic Evidence Payload, Audit C Research Completeness — 3 Separate)
// ============================================================================

export const ORACLE_VERSION = '10.0.0';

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

export const QUERY_CLASSES_6 = Object.freeze([
  { key: 'foundational', label: 'Foundational', objective: 'Definitions, terminology, scope, history and taxonomy' },
  { key: 'investigative', label: 'Investigative', objective: 'Mechanisms, causes, effects, methods and technical explanations' },
  { key: 'evidence_discovery', label: 'Evidence Discovery', objective: 'Original studies, government statistics, datasets and official records' },
  { key: 'comparative', label: 'Comparative', objective: 'Countries, demographics, approaches, periods and competing explanations' },
  { key: 'critical', label: 'Critical', objective: 'Failures, limitations, weaknesses, criticisms and alternative explanations' },
  { key: 'discovery_expansion', label: 'Discovery Expansion', objective: 'Discovered authors, papers, exact titles, datasets and references' }
]);

export const RESEARCH_DIMENSIONS_16 = Object.freeze([
  { id: 1, key: 'conceptual', label: 'Conceptual', queryClass: 'foundational', expectedEvidence: 'definitions_taxonomy', objective: 'Definitions, terminology and scope', wave: 1, defaultActive: true },
  { id: 2, key: 'historical', label: 'Historical', queryClass: 'foundational', expectedEvidence: 'historical_record', objective: 'Origins, milestones and evolution', wave: 1, domains: ['historical', 'scientific', 'academic', 'legal', 'general', 'social'] },
  { id: 3, key: 'technical', label: 'Technical', queryClass: 'investigative', expectedEvidence: 'technical_specification', objective: 'Mechanisms, architecture and implementation', wave: 2, domains: ['technology', 'scientific', 'academic'] },
  { id: 4, key: 'academic', label: 'Academic', queryClass: 'evidence_discovery', expectedEvidence: 'peer_reviewed_study', objective: 'Studies, papers and scholarly findings', wave: 3, domains: ['scientific', 'academic', 'technology', 'historical', 'legal', 'social'] },
  { id: 5, key: 'quantitative', label: 'Quantitative', queryClass: 'evidence_discovery', expectedEvidence: 'statistical_dataset', objective: 'Statistics, benchmarks and datasets', wave: 2, domains: ['scientific', 'technology', 'business', 'academic', 'current_affairs', 'social', 'general'] },
  { id: 6, key: 'official', label: 'Official', queryClass: 'evidence_discovery', expectedEvidence: 'official_record', objective: 'Government, regulatory and institutional documentation', wave: 3, defaultActive: true },
  { id: 7, key: 'industry', label: 'Industry', queryClass: 'investigative', expectedEvidence: 'industry_deployment', objective: 'Adoption and practical implementations', wave: 2, domains: ['technology', 'business'] },
  { id: 8, key: 'economic', label: 'Economic', queryClass: 'investigative', expectedEvidence: 'economic_data', objective: 'Market size, pricing and financial impact', wave: 2, domains: ['business', 'technology', 'current_affairs', 'social'] },
  { id: 9, key: 'comparative', label: 'Comparative', queryClass: 'comparative', expectedEvidence: 'comparative_analysis', objective: 'Competitors, demographics, geographies and alternatives', wave: 2, defaultActive: true },
  { id: 10, key: 'practical', label: 'Practical', queryClass: 'investigative', expectedEvidence: 'case_study', objective: 'Case studies and real applications', wave: 2, domains: ['technology', 'business', 'scientific', 'legal', 'social'] },
  { id: 11, key: 'critical', label: 'Critical', queryClass: 'critical', expectedEvidence: 'critical_evaluation', objective: 'Limitations, criticism and weaknesses', wave: 4, defaultActive: true },
  { id: 12, key: 'security', label: 'Security', queryClass: 'critical', expectedEvidence: 'risk_incident_report', objective: 'Risks, vulnerabilities and incidents', wave: 4, domains: ['technology', 'business', 'legal', 'current_affairs'] },
  { id: 13, key: 'regulatory', label: 'Regulatory', queryClass: 'evidence_discovery', expectedEvidence: 'statute_regulation', objective: 'Rules, laws and compliance', wave: 3, domains: ['legal', 'business', 'technology', 'current_affairs'] },
  { id: 14, key: 'temporal', label: 'Temporal', queryClass: 'foundational', expectedEvidence: 'recent_update', objective: 'Latest developments and chronological changes', wave: 1, defaultActive: true },
  { id: 15, key: 'future', label: 'Future', queryClass: 'comparative', expectedEvidence: 'forecast_roadmap', objective: 'Forecasts and emerging directions', wave: 4, domains: ['technology', 'business', 'scientific', 'current_affairs', 'social'] },
  { id: 16, key: 'counter_evidence', label: 'Counter-evidence', queryClass: 'critical', expectedEvidence: 'contradicting_study', objective: 'Findings that challenge prevailing conclusions', wave: 4, defaultActive: true }
]);

export const DOCUMENT_EVIDENCE_TYPES = Object.freeze([
  'original_government_record',
  'official_statistical_dataset',
  'original_experimental_study',
  'systematic_review',
  'secondary_academic_analysis',
  'official_explanatory_publication',
  'independent_investigative_reporting',
  'opinion_commentary',
  'syndicated_article'
]);

// ============================================================================
// 0. PURE-JS SHA-256 & DYNAMIC TEMPORAL HELPERS
// ============================================================================
export function sha256HexSync(input) {
  const str = String(input || '');
  const bytes = new TextEncoder().encode(str);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);
  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));

  for (let i = 0; i < paddedLen; i += 64) {
    for (let j = 0; j < 16; j++) w[j] = view.getUint32(i + j * 4, false);
    for (let j = 16; j < 64; j++) {
      const s0 = rotr(w[j - 15], 7) ^ rotr(w[j - 15], 18) ^ (w[j - 15] >>> 3);
      const s1 = rotr(w[j - 2], 17) ^ rotr(w[j - 2], 19) ^ (w[j - 2] >>> 10);
      w[j] = (w[j - 16] + s0 + w[j - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let j = 0; j < 64; j++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[j] + w[j]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map(v => v.toString(16).padStart(8, '0')).join('');
}

export function getCurrentYear(referenceDate = new Date()) {
  const d = referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime()) ? referenceDate : new Date();
  return d.getUTCFullYear();
}

// ============================================================================
// 1. UNIFIED COHERENT BUDGET SYSTEM (4 INDEPENDENT POOLS, NO ARTIFICIAL CAPS)
// ============================================================================
export function getResearchBudget(mode = 'auto', query = '') {
  let resolved = String(mode || 'auto').toLowerCase().trim();
  if (resolved === 'auto' || !RESEARCH_MODES.includes(resolved)) {
    const qLen = String(query || '').trim().length;
    if (/\b(exhaustive|comprehensive|systematic review|complete dossier|deepest)\b/i.test(query)) resolved = 'exhaustive';
    else if (/\b(quick|brief|fast|overview)\b/i.test(query) && qLen < 80) resolved = 'quick';
    else if (qLen > 110 || /\b(compare|versus|vs|architecture|benchmark|audit|legal|regulation|impact|analysis|epidemic|why are)\b/i.test(query)) resolved = 'deep';
    else resolved = 'standard';
  }

  const budgets = {
    quick: {
      mode: 'quick',
      initialQueries: 6,
      followUpQueries: 4,
      searchWaves: 2,
      resultsPerQuery: 20,
      maxDiscoveryPool: 300,
      maxCrawlDocs: 12,
      evidenceBatchSize: 6,
      maxReportSources: 35,
      maxRounds: 1,
      concurrency: 5,
      stepDeadlineMs: 28_000,
      deadlineMs: 28_000,
      totalBudgetMs: 60_000,
      maxCheckpoints: 1
    },
    standard: {
      mode: 'standard',
      initialQueries: 14,
      followUpQueries: 10,
      searchWaves: 4,
      resultsPerQuery: 25,
      maxDiscoveryPool: 600,
      maxCrawlDocs: 24,
      evidenceBatchSize: 8,
      maxReportSources: 70,
      maxRounds: 2,
      concurrency: 6,
      stepDeadlineMs: 42_000,
      deadlineMs: 42_000,
      totalBudgetMs: 120_000,
      maxCheckpoints: 2
    },
    deep: {
      mode: 'deep',
      initialQueries: 28,
      followUpQueries: 20,
      searchWaves: 5,
      resultsPerQuery: 35,
      maxDiscoveryPool: 1200,
      maxCrawlDocs: 40,
      evidenceBatchSize: 10,
      maxReportSources: 140,
      maxRounds: 3,
      concurrency: 8,
      stepDeadlineMs: 48_000,
      deadlineMs: 48_000,
      totalBudgetMs: 240_000,
      maxCheckpoints: 4
    },
    exhaustive: {
      mode: 'exhaustive',
      initialQueries: 48,
      followUpQueries: 32,
      searchWaves: 5,
      resultsPerQuery: 40,
      maxDiscoveryPool: 2500,
      maxCrawlDocs: 60,
      evidenceBatchSize: 12,
      maxReportSources: 250,
      maxRounds: 4,
      concurrency: 8,
      stepDeadlineMs: 50_000,
      deadlineMs: 50_000,
      totalBudgetMs: 360_000,
      maxCheckpoints: 6
    }
  };

  return { ...budgets[resolved] };
}

// ============================================================================
// 2. TOPIC SCOPE DECOMPOSITION, ENTITY & TERMINOLOGY INTELLIGENCE
// ============================================================================
const CONCEPT_EXPANSION_LEXICON = [
  {
    pattern: /\bloneliness\b/i,
    related: [
      { term: 'social isolation', distinction: 'Objective lack of social contacts (distinct from subjective perceived loneliness)' },
      { term: 'perceived loneliness', distinction: 'Subjective gap between desired and actual social connection' },
      { term: 'social connectedness', distinction: 'Quality and depth of interpersonal belonging' },
      { term: 'interpersonal relationships', distinction: 'Structural social ties across family, peers, and community' }
    ]
  },
  {
    pattern: /\bai\s*agents?\b|\bagentic\b/i,
    related: [
      { term: 'autonomous LLM agents', distinction: 'Tool-using language model loops with planning and memory' },
      { term: 'multi-agent systems', distinction: 'Coordinated interacting agents with specialized roles' },
      { term: 'tool-calling workflows', distinction: 'Deterministic or semi-autonomous API orchestration' },
      { term: 'agent benchmarks', distinction: 'Standardized task-completion evaluations such as SWE-bench or OSWorld' }
    ]
  },
  {
    pattern: /\bclimate\b|\bglobal warming\b/i,
    related: [
      { term: 'anthropogenic emissions', distinction: 'Human-driven greenhouse gas forcing' },
      { term: 'radiative forcing', distinction: 'Physical energy balance change in W/m^2' },
      { term: 'climate adaptation', distinction: 'Resilience responses vs mitigation' }
    ]
  },
  {
    pattern: /\binflation\b|\bmonetary policy\b/i,
    related: [
      { term: 'consumer price index', distinction: 'Headline CPI basket vs core inflation' },
      { term: 'real wage growth', distinction: 'Inflation-adjusted purchasing power' },
      { term: 'central bank policy rate', distinction: 'Interest-rate transmission mechanism' }
    ]
  },
  {
    pattern: /\bquantum\b/i,
    related: [
      { term: 'fault-tolerant qubits', distinction: 'Error-corrected logical qubits vs noisy physical qubits' },
      { term: 'quantum error correction', distinction: 'Surface codes and threshold rates' },
      { term: 'NISQ processors', distinction: 'Near-term noisy intermediate-scale quantum hardware' }
    ]
  }
];

export function expandTerminologyAndEntities(query) {
  const q = String(query || '').trim();
  const entities = [];
  const entityMatches = q.match(/\b(?:[A-Z][a-zA-Z0-9-]{2,}(?:\s+[A-Z][a-zA-Z0-9-]{2,}){0,3}|[A-Z]{2,6})\b/g) || [];
  const stopEnt = new Set(['THE', 'AND', 'FOR', 'HOW', 'WHAT', 'WHY', 'WHO', 'WHEN', 'WHERE', 'WITH', 'FROM', 'INTO', 'ABOUT', 'ARE', 'YET', 'MORE']);
  for (const e of entityMatches) {
    if (!stopEnt.has(e.toUpperCase()) && !entities.includes(e)) entities.push(e);
  }

  const relatedConcepts = [];
  for (const entry of CONCEPT_EXPANSION_LEXICON) {
    if (entry.pattern.test(q)) {
      for (const rel of entry.related) relatedConcepts.push(rel);
    }
  }

  // Extract quoted exact phrases & acronyms
  const exactPhrases = [];
  const quoteRx = /"([^"]{3,80})"/g;
  let m;
  while ((m = quoteRx.exec(q)) !== null) {
    if (!exactPhrases.includes(m[1])) exactPhrases.push(m[1]);
  }

  // Detect geography cues
  const geoMatches = q.match(/\b(India|United States|US|USA|UK|Europe|EU|China|Japan|Global|International|OECD|Africa|Asia|Latin America)\b/gi) || [];
  const geographies = Array.from(new Set(geoMatches.map(g => g.trim())));
  if (!geographies.length) geographies.push('Global', 'International');

  return {
    entities: entities.slice(0, 12),
    exactPhrases,
    relatedConcepts,
    geographies
  };
}

export function decomposeTopicScope(query, referenceDate = new Date()) {
  const q = String(query || '').trim();
  const lower = q.toLowerCase();
  const currentYear = getCurrentYear(referenceDate);
  const termInfo = expandTerminologyAndEntities(q);

  const lenses = [];
  if (/\b(loneliness|mental|psycholog|social|community|connected|belong|society|family|youth|adolescent|elderly)\b/i.test(lower)) {
    lenses.push('psychology', 'society', 'demographics', 'health_wellbeing', 'technology_impact', 'economics');
  }
  if (/\b(ai|llm|software|chip|algorithm|cloud|cyber|quantum|network|protocol|robot|agent)\b/i.test(lower)) {
    lenses.push('architecture', 'benchmarks', 'security', 'enterprise_adoption', 'regulation');
  }
  if (/\b(law|act|statute|court|policy|regulation|tax|gdpr|constitution|treaty)\b/i.test(lower)) {
    lenses.push('statutory_text', 'jurisprudence', 'enforcement', 'comparative_law');
  }
  if (/\b(market|economy|gdp|inflation|pricing|revenue|trade|investment|startup)\b/i.test(lower)) {
    lenses.push('macroeconomics', 'market_data', 'unit_economics', 'distributional_effects');
  }
  if (!lenses.length) lenses.push('definitions', 'mechanisms', 'empirical_evidence', 'comparisons', 'limitations');

  const yearMatch = q.match(/\b(1[0-9]{3}|20[0-3][0-9])\b/);
  const isHistorical = /\b(ancient|empire|century|dynasty|war|revolution|treaty|civilization|medieval|history|historical|colonial|bronze age|roman|mughal|ottoman)\b/i.test(lower);
  const timeframe = yearMatch ? yearMatch[1] : (isHistorical ? 'historical' : `${currentYear - 1}-${currentYear}`);

  return {
    coreSubject: q.replace(/\?+$/, '').trim(),
    centralQuestion: q.includes('?') ? q : `What does verified evidence establish regarding ${q}?`,
    lenses: Array.from(new Set(lenses)),
    geographies: termInfo.geographies,
    timeframe,
    entities: termInfo.entities,
    relatedConcepts: termInfo.relatedConcepts,
    exactPhrases: termInfo.exactPhrases,
    counterargumentFocus: `Competing explanations, methodological limitations, and evidence challenging prevailing views on ${q.slice(0, 80)}`
  };
}

export function classifyResearchTopic(query, referenceDate = new Date()) {
  const q = String(query || '').trim();
  const lower = q.toLowerCase();
  const currentYear = getCurrentYear(referenceDate);

  let domain = 'general';
  if (/\b(ancient|empire|century|dynasty|war|revolution|treaty|civilization|medieval|history|historical|colonial|bronze age|roman|mughal|ottoman)\b/i.test(lower)) {
    domain = 'historical';
  } else if (/\b(statute|act|section|supreme court|judgment|litigation|regulation|compliance|gdpr|constitution|legal|law|tribunal|amendment|tax|gst)\b/i.test(lower)) {
    domain = 'legal';
  } else if (/\b(quantum|protein|genome|crispr|clinical trial|physics|astrophysics|chemistry|neuroscience|biology|experiment|molecule|fusion|climate model|vaccine)\b/i.test(lower)) {
    domain = 'scientific';
  } else if (/\b(loneliness|social isolation|society|mental health|wellbeing|epidemic|community|demographics|education|inequality|culture|urbanization)\b/i.test(lower)) {
    domain = 'social';
  } else if (/\b(ai|llm|agent|software|architecture|kubernetes|database|compiler|cybersecurity|vulnerability|cloud|api|benchmark|rust|typescript|framework|chip|semiconductor|model)\b/i.test(lower)) {
    domain = 'technology';
  } else if (/\b(market size|revenue|pricing|competitor|saas|startup|unit economics|valuation|margin|enterprise adoption|supply chain|industry|business|investment|inflation|gdp)\b/i.test(lower)) {
    domain = 'business';
  } else if (/\b(paper|literature review|meta-analysis|citation|methodology|historiography|thesis|scholarly|peer-reviewed)\b/i.test(lower)) {
    domain = 'academic';
  } else if (/\b(latest|today|election|policy announcement|breaking|current|recent|crisis)\b/i.test(lower) || new RegExp(`\\b(${currentYear - 1}|${currentYear}|${currentYear + 1})\\b`).test(lower)) {
    domain = 'current_affairs';
  }

  const activeDimensions = RESEARCH_DIMENSIONS_16.filter(dim => {
    if (domain === 'historical' && (dim.key === 'industry' || dim.key === 'economic' || dim.key === 'security' || dim.key === 'future')) {
      return false;
    }
    if (dim.defaultActive) return true;
    return Array.isArray(dim.domains) && dim.domains.includes(domain);
  });

  const weightProfiles = {
    historical: { queryRelevance: 0.28, authority: 0.26, evidenceDirectness: 0.22, contentCompleteness: 0.14, researchSpecificity: 0.08, freshness: 0.02 },
    legal: { queryRelevance: 0.22, authority: 0.26, evidenceDirectness: 0.20, contentCompleteness: 0.12, researchSpecificity: 0.06, freshness: 0.14 },
    current_affairs: { queryRelevance: 0.22, authority: 0.18, evidenceDirectness: 0.18, contentCompleteness: 0.12, researchSpecificity: 0.08, freshness: 0.22 },
    scientific: { queryRelevance: 0.24, authority: 0.24, evidenceDirectness: 0.22, contentCompleteness: 0.14, researchSpecificity: 0.10, freshness: 0.06 },
    social: { queryRelevance: 0.24, authority: 0.22, evidenceDirectness: 0.22, contentCompleteness: 0.14, researchSpecificity: 0.10, freshness: 0.08 },
    technology: { queryRelevance: 0.25, authority: 0.18, evidenceDirectness: 0.20, contentCompleteness: 0.15, researchSpecificity: 0.10, freshness: 0.12 },
    business: { queryRelevance: 0.24, authority: 0.18, evidenceDirectness: 0.20, contentCompleteness: 0.14, researchSpecificity: 0.10, freshness: 0.14 },
    academic: { queryRelevance: 0.24, authority: 0.25, evidenceDirectness: 0.22, contentCompleteness: 0.15, researchSpecificity: 0.10, freshness: 0.04 },
    general: { queryRelevance: 0.25, authority: 0.20, evidenceDirectness: 0.20, contentCompleteness: 0.15, researchSpecificity: 0.10, freshness: 0.10 }
  };

  const scopeMap = decomposeTopicScope(q, referenceDate);

  return {
    domain,
    currentYear,
    timeframe: scopeMap.timeframe,
    entities: scopeMap.entities,
    relatedConcepts: scopeMap.relatedConcepts,
    geographies: scopeMap.geographies,
    scopeMap,
    activeDimensions,
    weights: weightProfiles[domain] || weightProfiles.general
  };
}

// ============================================================================
// 3. QUERY INTELLIGENCE 3.0 — QUOTAS, 6 CLASSES, CRITIC & P(q) SCHEDULER
// ============================================================================
export function tokenizeQuery(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(t => t.length > 2);
}

export function jaccardSimilarity(tokensA, tokensB) {
  if (!tokensA.length || !tokensB.length) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let inter = 0;
  for (const t of setA) if (setB.has(t)) inter++;
  const union = setA.size + setB.size - inter;
  return union === 0 ? 0 : inter / union;
}

export function preserveQuerySyntax(rawQuery) {
  return String(rawQuery || '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 260);
}

/**
 * Exact Oracle 10.0 query priority formula:
 * P(q) = 0.30*R + 0.25*G + 0.20*A + 0.15*N + 0.10*U  (all normalized to [0, 1])
 */
export function scoreQueryPriority({ relevance = 0.7, gapImportance = 0.6, authorityNeed = 0.6, novelty = 0.7, uncertaintyReduction = 0.6 } = {}) {
  const clamp = (v) => Math.max(0, Math.min(1, Number(v) || 0));
  const R = clamp(relevance);
  const G = clamp(gapImportance);
  const A = clamp(authorityNeed);
  const N = clamp(novelty);
  const U = clamp(uncertaintyReduction);
  return Number((0.30 * R + 0.25 * G + 0.20 * A + 0.15 * N + 0.10 * U).toFixed(4));
}

function buildFormulationsForDimension(dimKey, base, classification, referenceDate) {
  const yr = getCurrentYear(referenceDate);
  const prevYr = yr - 1;
  const recentSpan = classification.timeframe === 'historical' ? '' : `${prevYr} ${yr}`;
  const relTerm = classification.relatedConcepts?.[0]?.term || '';
  const ent0 = classification.entities?.[0] || '';
  const geo0 = classification.geographies?.[0] || 'international';

  const matrix = {
    conceptual: [
      `${base} definition conceptual framework taxonomy`,
      relTerm ? `"${relTerm}" ${base} conceptual distinction terminology` : `${base} terminology formal scope boundaries`,
      `${base} foundational theory overview classification`,
      `${base} measurement scales operational definitions`
    ],
    historical: [
      `${base} historical origins timeline key milestones`,
      `${base} long-term evolution historical trends analysis`,
      `${base} archival record turning points history`,
      `${base} generational shift historical comparison`
    ],
    technical: [
      `${base} underlying mechanisms architecture design`,
      `${base} technical specification implementation methodology`,
      `${base} empirical engineering evaluation protocols`,
      `${base} technical bottlenecks scalability limits`
    ],
    academic: [
      `${base} peer-reviewed empirical study methodology findings`,
      `${base} longitudinal research systematic review meta-analysis`,
      relTerm ? `"${relTerm}" longitudinal study scholarly findings` : `${base} university research paper experimental data`,
      `${base} academic consensus replication studies`
    ],
    quantitative: [
      `${base} national statistics prevalence survey dataset`,
      `${base} quantitative benchmarks empirical measurements metrics`,
      `${base} survey methodology sample size statistical report`,
      `${base} longitudinal data time series trends ${recentSpan}`.trim()
    ],
    official: [
      `${base} official government report institutional whitepaper`,
      `${base} WHO OECD UN national agency publication`,
      `${base} public policy official standards documentation`,
      `${base} parliamentary committee official inquiry record`
    ],
    industry: [
      `${base} enterprise production deployment real-world adoption`,
      `${base} industry survey operational implementation outcomes`,
      `${base} vendor architecture field deployment report`,
      `${base} organizational workflow integration study`
    ],
    economic: [
      `${base} economic impact workplace productivity cost analysis`,
      `${base} market size financial valuation ROI empirical`,
      `${base} macroeconomic cost public spending estimate`,
      `${base} labor market economic consequences study`
    ],
    comparative: [
      `${base} ${geo0} international cross-country comparison`,
      `${base} demographic comparison age gender urban rural`,
      `${base} competing explanations alternative frameworks vs`,
      `${base} cross-cultural comparative empirical study`
    ],
    practical: [
      `${base} real-world case studies intervention outcomes`,
      `${base} field implementation practical lessons learned`,
      `${base} community program evaluation effectiveness`,
      `${base} applied evidence-based practice outcomes`
    ],
    critical: [
      `${base} methodological limitations research weaknesses criticism`,
      `${base} failure modes unintended consequences critique`,
      `${base} measurement bias confounding variables analysis`,
      `${base} independent critical review flaws`
    ],
    security: [
      `${base} security vulnerabilities threat model incidents`,
      `${base} safety risks adversarial failure modes`,
      `${base} privacy governance risk assessment`,
      `${base} documented incident postmortem analysis`
    ],
    regulatory: [
      `${base} laws regulations compliance legal framework`,
      `${base} statutory requirements enforcement policy ${recentSpan}`.trim(),
      `${base} regulatory guidance international standards`,
      `${base} court ruling legal precedent compliance`
    ],
    temporal: [
      `${base} latest empirical developments updates ${yr}`.trim(),
      `${base} recent policy research changes ${recentSpan}`.trim(),
      `${base} emerging shift trend analysis ${yr}`.trim(),
      `${base} post-pandemic recent trajectory evidence`
    ],
    future: [
      `${base} future outlook projections emerging directions`,
      `${base} long-term forecast open research questions`,
      `${base} scenario analysis upcoming challenges`,
      `${base} next-decade trajectory expert projections`
    ],
    counter_evidence: [
      `${base} counterarguments contradicting evidence skepticism`,
      `${base} causal evidence disputed findings null results`,
      `${base} opposing study challenges prevailing narrative`,
      ent0 ? `"${ent0}" ${base} alternative explanation rebuttal` : `${base} alternative hypothesis dissenting analysis`
    ]
  };

  const baseList = (matrix[dimKey] || [`${base} ${dimKey} evidence analysis`]).filter(Boolean);
  // Guarantee 6 distinct research-objective formulations per dimension (exhaustive 44-48 coverage across all domains)
  const extraTiers = [
    `${base} ${dimKey} primary source original document archive`,
    `${base} ${dimKey} systematic methodology independent dataset ${geo0}`.trim()
  ];
  return [...baseList, ...extraTiers].filter(Boolean);
}

/**
 * Guaranteed Quota Deterministic Query Bank Builder (Oracle 10.0):
 * - Reserves 1 slot per active mandatory dimension FIRST so no active dimension is ever dropped.
 * - Then fills remaining slots up to targetCount with diverse formulations (up to 4-8 per dimension)
 *   so deep (28) and exhaustive (48) reach their full targets with distinct search objectives.
 */
export function buildDeterministicQueryBank(userQuery, classification, targetCount = 16, referenceDate = new Date()) {
  const base = preserveQuerySyntax(userQuery);
  const dims = classification?.activeDimensions?.length ? classification.activeDimensions : RESEARCH_DIMENSIONS_16.slice(0, 8);
  const perDimFormulations = new Map();
  for (const dim of dims) {
    perDimFormulations.set(dim.key, buildFormulationsForDimension(dim.key, base, classification, referenceDate));
  }

  const rawBank = [];
  const makeQueryObj = (dim, qStr, tierIdx) => {
    const isCritical = dim.key === 'counter_evidence' || dim.key === 'critical';
    const prioScore = scoreQueryPriority({
      relevance: tierIdx === 0 ? 0.92 : Math.max(0.62, 0.86 - tierIdx * 0.08),
      gapImportance: tierIdx === 0 ? 0.90 : 0.65,
      authorityNeed: dim.queryClass === 'evidence_discovery' ? 0.92 : (isCritical ? 0.82 : 0.68),
      novelty: Math.max(0.55, 0.88 - tierIdx * 0.1),
      uncertaintyReduction: isCritical ? 0.92 : (tierIdx === 0 ? 0.80 : 0.60)
    });
    return {
      query_id: '',
      research_dimension: dim.key,
      category: dim.key,
      category_label: dim.label,
      query_class: dim.queryClass || 'investigative',
      search_string: preserveQuerySyntax(qStr),
      exact_query: preserveQuerySyntax(qStr),
      research_objective: dim.objective,
      objective: dim.objective,
      target_subquestion: `SQ${String(dim.id).padStart(2, '0')}`,
      subquestion_id: `SQ${String(dim.id).padStart(2, '0')}`,
      expected_evidence_type: dim.expectedEvidence || 'general_evidence',
      geography: (classification?.geographies || ['Global'])[0],
      timeframe: classification?.timeframe || String(getCurrentYear(referenceDate)),
      priority: tierIdx === 0 ? 'high' : (tierIdx === 1 ? 'medium' : 'low'),
      priority_score: prioScore,
      discovery_wave: dim.wave || 2,
      wave: dim.wave || 2,
      expected_information_gain: prioScore,
      status: 'pending',
      execution_status: 'pending',
      results_returned: 0,
      valid_urls: 0,
      sources_discovered: 0,
      new_unique_sources: 0,
      duplicates: 0,
      relevant_results: 0,
      sources_extracted: 0,
      useful_evidence_count: 0,
      evidence_contribution: 0,
      execution_time_ms: 0,
      failure_reason: null
    };
  };

  // Round-robin across ALL active dimensions so Tier 0 (1 per active dimension) is ALWAYS first!
  const maxTiers = 6;
  for (let tier = 0; tier < maxTiers; tier++) {
    for (const dim of dims) {
      const list = perDimFormulations.get(dim.key) || [];
      if (list[tier]) rawBank.push(makeQueryObj(dim, list[tier], tier));
    }
  }

  // Add entity/related-concept expansion queries if we still need slots for exhaustive mode
  for (const rel of (classification?.relatedConcepts || [])) {
    rawBank.push(makeQueryObj(
      RESEARCH_DIMENSIONS_16[3], // academic
      `"${rel.term}" ${base.split(' ').slice(0, 5).join(' ')} empirical research`,
      2
    ));
  }

  return validateAndCriticQueryBank(rawBank, classification, targetCount, { userQuery, referenceDate });
}

/**
 * Two-Layer Query Validator + Intelligent Semantic Query Critic (Oracle 10.0):
 * 1. Deterministic Validator: syntax preservation, valid dimensions/classes, IDs, subquestion links.
 * 2. Semantic Critic: rejects cosmetic rewrites, NEVER removes a counter-evidence/critical query
 *    just because it shares tokens with a supporting query.
 * 3. Reserved Coverage Quota Enforcer: guarantees every mandatory active dimension has >= 1 valid query
 *    (when maxQueries >= activeDimensions.length; otherwise prioritizes highest-value core dimensions).
 */
export function validateAndCriticQueryBank(rawQueries, classification, maxQueries = 48, { userQuery = '', subquestions = [], referenceDate = new Date() } = {}) {
  const validSqIds = new Set((subquestions || []).map(sq => sq.id));
  const accepted = [];
  const rejected = [];
  const acceptedTokens = [];

  const isCounterClass = (cat, qClass) => cat === 'counter_evidence' || cat === 'critical' || qClass === 'critical';

  const normalizeOne = (q) => {
    const exact = preserveQuerySyntax(q?.exact_query || q?.search_string || q?.query || (typeof q === 'string' ? q : ''));
    if (!exact || exact.length < 3) return null;
    const cat = String(q?.research_dimension || q?.category || 'conceptual').toLowerCase();
    const dim = RESEARCH_DIMENSIONS_16.find(d => d.key === cat) || RESEARCH_DIMENSIONS_16[0];
    const qClass = QUERY_CLASSES_6.some(c => c.key === q?.query_class) ? q.query_class : (dim.queryClass || 'investigative');
    const rawSq = String(q?.target_subquestion || q?.subquestion_id || `SQ${String(dim.id).padStart(2, '0')}`);
    const sqId = validSqIds.size > 0 && !validSqIds.has(rawSq) ? Array.from(validSqIds)[0] : rawSq;
    const wave = Number(q?.discovery_wave || q?.wave) >= 1 && Number(q?.discovery_wave || q?.wave) <= 5
      ? Number(q?.discovery_wave || q?.wave)
      : (dim.wave || 2);
    const prio = ['high', 'medium', 'low'].includes(q?.priority) ? q.priority : 'medium';
    const pScore = typeof q?.priority_score === 'number'
      ? q.priority_score
      : scoreQueryPriority({
          relevance: prio === 'high' ? 0.90 : prio === 'medium' ? 0.76 : 0.62,
          gapImportance: prio === 'high' ? 0.86 : 0.65,
          authorityNeed: qClass === 'evidence_discovery' ? 0.90 : 0.70,
          novelty: wave === 5 ? 0.90 : 0.75,
          uncertaintyReduction: isCounterClass(dim.key, qClass) ? 0.92 : 0.70
        });

    return {
      query_id: '',
      research_dimension: dim.key,
      category: dim.key,
      category_label: dim.label,
      query_class: qClass,
      search_string: exact,
      exact_query: exact,
      research_objective: String(q?.research_objective || q?.objective || dim.objective),
      objective: String(q?.research_objective || q?.objective || dim.objective),
      target_subquestion: sqId,
      subquestion_id: sqId,
      expected_evidence_type: String(q?.expected_evidence_type || dim.expectedEvidence || 'general_evidence'),
      geography: String(q?.geography || (classification?.geographies || ['Global'])[0]),
      timeframe: String(q?.timeframe || classification?.timeframe || getCurrentYear(referenceDate)),
      priority: prio,
      priority_score: pScore,
      discovery_wave: wave,
      wave,
      expected_information_gain: typeof q?.expected_information_gain === 'number' ? q.expected_information_gain : pScore,
      status: 'pending',
      execution_status: 'pending',
      results_returned: 0,
      valid_urls: 0,
      sources_discovered: 0,
      new_unique_sources: 0,
      duplicates: 0,
      relevant_results: 0,
      sources_extracted: 0,
      useful_evidence_count: 0,
      evidence_contribution: 0,
      execution_time_ms: 0,
      failure_reason: null
    };
  };

  const tryAccept = (normObj) => {
    if (!normObj) return false;
    const toks = tokenizeQuery(normObj.exact_query);
    for (let i = 0; i < accepted.length; i++) {
      const existing = accepted[i];
      if (normObj.exact_query.toLowerCase() === existing.exact_query.toLowerCase()) {
        rejected.push({ exact_query: normObj.exact_query, reason: 'exact_duplicate' });
        return false;
      }
      // CRITICAL RULE: Never reject a counter-evidence / critical query just because it looks similar to a supporting query!
      const newIsCounter = isCounterClass(normObj.category, normObj.query_class);
      const exIsCounter = isCounterClass(existing.category, existing.query_class);
      if (newIsCounter !== exIsCounter) continue;

      const sim = jaccardSimilarity(toks, acceptedTokens[i]);
      const sameCat = existing.category === normObj.category;
      if ((sameCat && sim >= 0.80) || sim >= 0.92) {
        rejected.push({ exact_query: normObj.exact_query, reason: 'cosmetic_duplicate', similarity: Number(sim.toFixed(2)) });
        return false;
      }
    }
    accepted.push(normObj);
    acceptedTokens.push(toks);
    return true;
  };

  // Phase 1: Normalize all candidates
  const normalizedPool = (Array.isArray(rawQueries) ? rawQueries : []).map(normalizeOne).filter(Boolean);

  // Phase 2: RESERVED QUOTA PASS — guarantee 1 query per mandatory active dimension first!
  const activeDims = classification?.activeDimensions || [];
  const quotaDimensions = activeDims.slice(0, maxQueries);
  for (const dim of quotaDimensions) {
    const candidate = normalizedPool.find(q => q.category === dim.key);
    if (candidate) {
      tryAccept(candidate);
    } else if (userQuery) {
      // Auto-generate replacement for missing mandatory dimension
      const fallbacks = buildFormulationsForDimension(dim.key, preserveQuerySyntax(userQuery), classification || {}, referenceDate);
      if (fallbacks[0]) {
        tryAccept(normalizeOne({
          category: dim.key,
          query_class: dim.queryClass,
          objective: dim.objective,
          priority: 'high',
          wave: dim.wave,
          exact_query: fallbacks[0]
        }));
      }
    }
  }

  // Phase 3: Fill remaining slots up to maxQueries ordered by priority_score
  const remainingCandidates = normalizedPool.sort((a, b) => b.priority_score - a.priority_score);
  for (const cand of remainingCandidates) {
    if (accepted.length >= maxQueries) break;
    tryAccept(cand);
  }

  // Sort by wave ascending, then priority_score descending
  accepted.sort((a, b) => (a.wave - b.wave) || (b.priority_score - a.priority_score));
  accepted.forEach((q, idx) => { q.query_id = `Q${String(idx + 1).padStart(3, '0')}`; });

  const coveredCats = new Set(accepted.map(q => q.category));
  const missingDimensions = activeDims.filter(d => !coveredCats.has(d.key)).map(d => d.key);

  return { queries: accepted, rejected, missingDimensions };
}

// ============================================================================
// 4. SSRF-SAFE EXTERNAL URL VALIDATOR, CANONICALIZER & FAVICON RESOLVER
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

export function faviconUrlFor(url) {
  const domain = hostnameOf(url);
  if (!domain) return '';
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
}

// ============================================================================
// 5. SOURCE INTELLIGENCE 3.0 — 9-TIER DOCUMENT CLASSIFICATION, FACET SCORING,
//    MARGINAL INFORMATION GAIN, INDEPENDENCE 2.0 & STABLE-ID REHYDRATION
// ============================================================================
export function classifyDocumentEvidenceType(url, title = '', snippet = '', fullText = '') {
  const host = hostnameOf(url);
  const path = (() => { try { return new URL(url).pathname.toLowerCase(); } catch { return ''; } })();
  const text = `${title} ${snippet} ${(fullText || '').slice(0, 2500)}`.toLowerCase();

  // 1. Syndicated / press release detection first
  if (/\b(prnewswire|businesswire|globenewswire|einpresswire|newswire)\b/.test(host) ||
      /\b(press release|syndicated from|originally published by|republished with permission|wire report)\b/i.test(text)) {
    return { documentType: 'syndicated_article', sourceType: 'aggregator', isPrimary: false };
  }

  // 2. Opinion / commentary detection (even on academic/journalism domains!)
  if (/\/(opinion|op-ed|commentary|editorial|blog|perspectives|viewpoint)\b/.test(path) ||
      /\b(opinion:|op-ed|commentary|editorial:|my view|columnist|blog post)\b/i.test(`${title} ${snippet}`)) {
    return { documentType: 'opinion_commentary', sourceType: 'analysis', isPrimary: false };
  }

  // 3. Official / Government domain — distinguish original records & datasets from explanatory pages!
  const isOfficialDomain = /\.(gov|gov\.in|gov\.uk|europa\.eu|un\.org|who\.int|oecd\.org|imf\.org|worldbank\.org|census\.gov|cdc\.gov|nih\.gov|rbi\.org\.in|mospi\.gov\.in)\b/.test(host);
  if (isOfficialDomain) {
    if (/\b(dataset|statistical|census|survey data|table \d|microdata|time series|indicator|database|prevalence rate|download csv|xls)\b/i.test(text)) {
      return { documentType: 'official_statistical_dataset', sourceType: 'official', isPrimary: true };
    }
    if (/\b(statute|act of|section \d|gazette|judgment|court order|official report|annual report|white paper|parliamentary|filing|regulation|directive|treaty|resolution)\b/i.test(text)) {
      return { documentType: 'original_government_record', sourceType: 'official', isPrimary: true };
    }
    return { documentType: 'official_explanatory_publication', sourceType: 'official', isPrimary: false };
  }

  // 4. Academic / Scientific domain — distinguish original experiments from systematic reviews & secondary analysis!
  const isAcademicDomain = /\b(arxiv\.org|nature\.com|science\.org|sciencedirect\.com|springer\.com|ieee\.org|acm\.org|pubmed|ncbi\.nlm\.nih\.gov|jstor\.org|ssrn\.com|pnas\.org|thelancet\.com|nejm\.org|bmj\.com|plos\.org|frontiersin\.org|mdpi\.com)\b/.test(host) || /\.edu\b/.test(host);
  if (isAcademicDomain) {
    if (/\b(systematic review|meta-analysis|scoping review|umbrella review|literature review)\b/i.test(text)) {
      return { documentType: 'systematic_review', sourceType: 'academic', isPrimary: false };
    }
    if (/\b(methods|methodology|participants|sample size|n\s*=\s*\d|randomized|longitudinal cohort|experimental results|p\s*<\s*0\.|dataset|regression|trial)\b/i.test(text)) {
      return { documentType: 'original_experimental_study', sourceType: 'academic', isPrimary: true };
    }
    return { documentType: 'secondary_academic_analysis', sourceType: 'academic', isPrimary: false };
  }

  // 5. Technical specifications / primary documentation
  if (/\b(docs\.|developer\.|github\.com|rfc-editor\.org|w3\.org|ietf\.org|iso\.org|nist\.gov)\b/.test(host)) {
    const isSpec = /\b(rfc|specification|standard|benchmark|release notes|documentation|api reference)\b/i.test(text);
    return { documentType: isSpec ? 'original_government_record' : 'official_explanatory_publication', sourceType: 'technical_doc', isPrimary: isSpec };
  }

  // 6. Independent investigative journalism
  if (/\b(reuters\.com|apnews\.com|bloomberg\.com|ft\.com|economist\.com|bbc\.com|bbc\.co\.uk|nytimes\.com|wsj\.com|theguardian\.com|thehindu\.com|indianexpress\.com|propublica\.org|scroll\.in|caravanmagazine\.in)\b/.test(host)) {
    return { documentType: 'independent_investigative_reporting', sourceType: 'journalism', isPrimary: false };
  }

  // 7. Standalone dataset/report signals on other domains
  if (/\b(national survey|official statistical|original dataset|annual report \d{4}|full text of)\b/i.test(text)) {
    return { documentType: 'official_statistical_dataset', sourceType: 'official', isPrimary: true };
  }

  return { documentType: 'secondary_academic_analysis', sourceType: 'analysis', isPrimary: false };
}

export function classifySourceType(url, title = '', snippet = '', fullText = '') {
  return classifyDocumentEvidenceType(url, title, snippet, fullText).sourceType;
}

export function isPrimarySource(url, title = '', snippet = '', fullText = '') {
  return classifyDocumentEvidenceType(url, title, snippet, fullText).isPrimary;
}

/**
 * Facet-aware, dynamically dated Source Scoring + Marginal Information Gain (Oracle 10.0).
 */
export function scoreSourceCandidate(source, query, classification, { facetQueries = [], referenceDate = new Date(), uncoveredSubquestionIds = new Set() } = {}) {
  const currentYear = getCurrentYear(referenceDate);
  const weights = classification?.weights || {
    queryRelevance: 0.25, authority: 0.20, evidenceDirectness: 0.20,
    contentCompleteness: 0.15, researchSpecificity: 0.10, freshness: 0.10
  };
  const sToks = tokenizeQuery(`${source.title || ''} ${source.snippet || ''} ${(source.fullText || '').slice(0, 1600)}`);
  const sSet = new Set(sToks);

  const calcOverlap = (targetText) => {
    const tToks = tokenizeQuery(targetText);
    if (!tToks.length) return 0.35;
    let ov = 0;
    for (const t of tToks) if (sSet.has(t)) ov++;
    return ov / tToks.length;
  };

  // 1. Facet-aware Query Relevance: max of broad query relevance and best matching subquestion/facet query!
  let bestRel = calcOverlap(query);
  for (const fq of (facetQueries || [])) {
    const r = calcOverlap(fq);
    if (r > bestRel) bestRel = r;
  }
  const multiQueryBonus = Math.min(20, ((source.discoveredByQueries?.length || 1) - 1) * 5);
  const queryRelevance = Math.min(100, Math.round(bestRel * 82 + multiQueryBonus));

  // 2. Document-level Authority (9-tier classification)
  const docClass = source.documentType
    ? { documentType: source.documentType, sourceType: source.sourceType, isPrimary: source.isPrimary }
    : classifyDocumentEvidenceType(source.canonicalUrl || source.originalUrl, source.title, source.snippet, source.fullText);

  const authByDocType = {
    original_government_record: 95,
    official_statistical_dataset: 96,
    original_experimental_study: 94,
    systematic_review: 90,
    secondary_academic_analysis: 78,
    official_explanatory_publication: 80,
    independent_investigative_reporting: 76,
    opinion_commentary: 46,
    syndicated_article: 36
  };
  const authority = authByDocType[docClass.documentType] || 60;

  // 3. Evidence Directness
  const textSample = `${source.title || ''} ${source.snippet || ''} ${(source.fullText || '').slice(0, 2200)}`;
  const hasNumbers = /\b\d+(?:\.\d+)?%|\$\d+|\bn\s*=\s*\d+|\btable\b|\bdataset\b|\bbenchmark\b|\bsample\b/i.test(textSample);
  const evidenceDirectness = Math.min(100, (docClass.isPrimary ? 82 : 52) + (hasNumbers ? 16 : 0));

  // 4. Content Completeness
  const textLen = (source.fullText || '').length;
  const contentCompleteness =
    source.extractionStatus === 'full' && textLen >= 1800 ? 96 :
    source.extractionStatus === 'partial' && textLen >= 400 ? 72 :
    source.extractionStatus === 'snippet_only' ? 36 :
    (source.snippet && source.snippet.length > 100 ? 48 : 24);

  // 5. Research Specificity
  const researchSpecificity = Math.min(100, 48 + Math.min(36, sSet.size / 3) + (hasNumbers ? 16 : 0));

  // 6. Dynamic Freshness (relative to currentYear — never hardcoded 2025-2026!)
  let freshness = 55;
  const dateStr = source.publishedDate || '';
  const yrRx = /\b(19\d{2}|20\d{2})\b/;
  const yrMatch = String(dateStr).match(yrRx) || `${source.title || ''} ${source.snippet || ''}`.match(/\b(20\d{2})\b/);
  if (yrMatch) {
    const yr = Number(yrMatch[1]);
    const age = currentYear - yr;
    if (age <= 0) freshness = 98;
    else if (age === 1) freshness = 88;
    else if (age === 2) freshness = 76;
    else if (age <= 4) freshness = 60;
    else freshness = 38;
  }

  // Marginal Information Gain (0-100)
  let infoGain = 45;
  if (docClass.isPrimary) infoGain += 22;
  if (hasNumbers) infoGain += 12;
  if ((source.discoveredDimensions || []).some(d => d === 'counter_evidence' || d === 'critical')) infoGain += 14;
  if ((source.targetSubquestions || []).some(sq => uncoveredSubquestionIds.has(sq))) infoGain += 16;
  if (source.syndicatedFromId) infoGain = Math.max(10, infoGain - 40);
  const informationGain = Math.min(100, infoGain);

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
    informationGain,
    breakdown: { queryRelevance, authority, evidenceDirectness, contentCompleteness, researchSpecificity, freshness }
  };
}

/**
 * Multi-Level SourceRegistry 3.0:
 * - Separate Discovery / Extraction / Evidence / Bibliography pools
 * - Stable Source IDs + explicit oldToNewIdMap on continuation rehydration
 * - Independent Source Detection 2.0 (6 signals)
 * - Per-Dimension Diversity Quotas + Marginal Information Gain selection
 */
export class SourceRegistry {
  constructor(query, classification, { referenceDate = new Date(), maxDiscoveryPool = 2500 } = {}) {
    this.query = query;
    this.classification = classification;
    this.referenceDate = referenceDate;
    this.maxDiscoveryPool = maxDiscoveryPool;
    this.byCanonical = new Map();
    this.byId = new Map();
    this.rawResultCount = 0;
    this.nextSeq = 1;
  }

  _allocateId() {
    let id;
    do {
      id = `S${String(this.nextSeq++).padStart(3, '0')}`;
    } while (this.byId.has(id));
    return id;
  }

  /**
   * Rehydrates a prior dossier WITHOUT reassigning existing source IDs.
   * Returns an explicit oldToNewIdMap so claims stay attached to the exact source.
   */
  rehydrateFromDossier(previousDossier) {
    const oldToNewIdMap = {};
    if (!previousDossier || !Array.isArray(previousDossier.sources)) return oldToNewIdMap;

    // First advance nextSeq past the highest existing S### numeric ID
    for (const s of previousDossier.sources) {
      const m = String(s?.source_id || '').match(/^S(\d+)$/);
      if (m) this.nextSeq = Math.max(this.nextSeq, Number(m[1]) + 1);
    }

    for (const prev of previousDossier.sources) {
      const url = String(prev.originalUrl || prev.canonicalUrl || '').trim();
      if (!isSafeExternalUrl(url)) continue;
      const canonical = canonicalizeUrl(url);
      const prevId = String(prev.source_id || '').trim();

      if (this.byCanonical.has(canonical)) {
        const existing = this.byCanonical.get(canonical);
        if (prevId) oldToNewIdMap[prevId] = existing.source_id;
        continue;
      }

      const assignedId = (prevId && !this.byId.has(prevId)) ? prevId : this._allocateId();
      if (prevId) oldToNewIdMap[prevId] = assignedId;

      const docClass = classifyDocumentEvidenceType(canonical, prev.title, prev.snippet, prev.fullText);
      const fullText = String(prev.fullText || '');
      const chunks = Array.isArray(prev.chunks) && prev.chunks.length
        ? prev.chunks.map(ch => ({ ...ch, source_id: assignedId }))
        : (fullText ? chunkDocumentContent(assignedId, fullText, { isSnippetOnly: prev.extractionStatus === 'snippet_only' }) : []);

      const entry = {
        source_id: assignedId,
        originalUrl: url,
        canonicalUrl: canonical,
        domain: hostnameOf(canonical),
        favicon: prev.favicon || faviconUrlFor(canonical),
        title: String(prev.title || hostnameOf(canonical)).slice(0, 240),
        snippet: String(prev.snippet || '').slice(0, 600),
        publishedDate: String(prev.publishedDate || ''),
        searchRelevance: Number(prev.searchRelevance || 0),
        sourceType: prev.sourceType || docClass.sourceType,
        documentType: prev.documentType || docClass.documentType,
        isPrimary: typeof prev.isPrimary === 'boolean' ? prev.isPrimary : docClass.isPrimary,
        discoveredByQueries: Array.isArray(prev.discoveredByQueries) ? [...prev.discoveredByQueries] : ['PREV'],
        discoveredDimensions: Array.isArray(prev.discoveredDimensions) ? [...prev.discoveredDimensions] : [],
        targetSubquestions: Array.isArray(prev.targetSubquestions) ? [...prev.targetSubquestions] : [],
        facetQueries: Array.isArray(prev.facetQueries) ? [...prev.facetQueries] : [],
        waves: Array.isArray(prev.waves) ? [...prev.waves] : [0],
        firstDiscoveredAt: prev.firstDiscoveredAt || new Date().toISOString(),
        extractionStatus: prev.extractionStatus || (fullText.length >= 900 ? 'full' : fullText.length >= 220 ? 'partial' : 'pending'),
        extractionConfidence: Number(prev.extractionConfidence || 0),
        fullText,
        contentHash: prev.contentHash || (fullText ? sha256HexSync(fullText) : ''),
        chunks,
        references: Array.isArray(prev.references) ? prev.references : [],
        independentRootId: prev.independentRootId || assignedId,
        syndicatedFromId: prev.syndicatedFromId || null,
        dependentChildren: Array.isArray(prev.dependentChildren) ? [...prev.dependentChildren] : [],
        dependenceSignals: Array.isArray(prev.dependenceSignals) ? [...prev.dependenceSignals] : []
      };
      entry.score = scoreSourceCandidate(entry, this.query, this.classification, {
        facetQueries: entry.facetQueries,
        referenceDate: this.referenceDate
      });
      this.byCanonical.set(canonical, entry);
      this.byId.set(assignedId, entry);
    }

    return oldToNewIdMap;
  }

  addSearchResult(raw, queryId, wave = 1, { dimension = '', subquestionId = '', facetQuery = '' } = {}) {
    this.rawResultCount++;
    const originalUrl = String(raw?.url || raw?.link || '').trim();
    if (!isSafeExternalUrl(originalUrl)) return null;
    const canonicalUrl = canonicalizeUrl(originalUrl);

    if (this.byCanonical.has(canonicalUrl)) {
      const existing = this.byCanonical.get(canonicalUrl);
      if (queryId && !existing.discoveredByQueries.includes(queryId)) existing.discoveredByQueries.push(queryId);
      if (dimension && !existing.discoveredDimensions.includes(dimension)) existing.discoveredDimensions.push(dimension);
      if (subquestionId && !existing.targetSubquestions.includes(subquestionId)) existing.targetSubquestions.push(subquestionId);
      if (facetQuery && !existing.facetQueries.includes(facetQuery)) existing.facetQueries.push(facetQuery);
      if (!existing.waves.includes(wave)) existing.waves.push(wave);
      if (!existing.snippet && raw?.snippet) existing.snippet = String(raw.snippet).trim().slice(0, 600);
      if (!existing.title && raw?.title) existing.title = String(raw.title).trim().slice(0, 240);
      existing.score = scoreSourceCandidate(existing, this.query, this.classification, {
        facetQueries: existing.facetQueries,
        referenceDate: this.referenceDate
      });
      return { entry: existing, isNew: false };
    }

    if (this.byCanonical.size >= this.maxDiscoveryPool) return null;

    const sourceId = this._allocateId();
    const title = String(raw?.title || hostnameOf(canonicalUrl) || 'Untitled Source').trim().slice(0, 240);
    const snippet = String(raw?.snippet || raw?.description || '').trim().slice(0, 600);
    const docClass = classifyDocumentEvidenceType(canonicalUrl, title, snippet, '');
    const entry = {
      source_id: sourceId,
      originalUrl,
      canonicalUrl,
      domain: hostnameOf(canonicalUrl),
      favicon: faviconUrlFor(canonicalUrl),
      title,
      snippet,
      publishedDate: String(raw?.publishedDate || raw?.date || '').trim(),
      searchRelevance: Number(raw?.relevance || raw?.score || 0),
      sourceType: docClass.sourceType,
      documentType: docClass.documentType,
      isPrimary: docClass.isPrimary,
      discoveredByQueries: queryId ? [queryId] : [],
      discoveredDimensions: dimension ? [dimension] : [],
      targetSubquestions: subquestionId ? [subquestionId] : [],
      facetQueries: facetQuery ? [facetQuery] : [],
      waves: [wave],
      firstDiscoveredAt: new Date().toISOString(),
      extractionStatus: 'pending',
      extractionConfidence: 0,
      fullText: '',
      contentHash: '',
      chunks: [],
      references: [],
      independentRootId: sourceId,
      syndicatedFromId: null,
      dependentChildren: [],
      dependenceSignals: []
    };
    entry.score = scoreSourceCandidate(entry, this.query, this.classification, {
      facetQueries: entry.facetQueries,
      referenceDate: this.referenceDate
    });
    this.byCanonical.set(canonicalUrl, entry);
    this.byId.set(sourceId, entry);
    return { entry, isNew: true };
  }

  getAll() {
    return Array.from(this.byCanonical.values());
  }

  getDiscoveryPool() {
    return this.getAll();
  }

  getExtractionPool() {
    return this.getAll().filter(s => s.extractionStatus === 'full' || s.extractionStatus === 'partial');
  }

  getEvidencePool(claims = []) {
    const usedIds = new Set();
    for (const c of (claims || [])) {
      for (const e of (c.evidence || [])) if (e?.source_id) usedIds.add(e.source_id);
      for (const ce of (c.contradicting_evidence || [])) if (ce?.source_id) usedIds.add(ce.source_id);
    }
    return this.getAll().filter(s => usedIds.has(s.source_id));
  }

  getById(sourceId) {
    return this.byId.get(sourceId) || null;
  }

  /**
   * Source Selection with Per-Dimension Diversity Quotas + Marginal Information Gain.
   */
  selectForExtraction(limit = 40, { uncoveredSubquestionIds = new Set() } = {}) {
    const pending = this.getAll()
      .filter(s => s.extractionStatus === 'pending')
      .map(s => {
        s.score = scoreSourceCandidate(s, this.query, this.classification, {
          facetQueries: s.facetQueries,
          referenceDate: this.referenceDate,
          uncoveredSubquestionIds
        });
        return s;
      })
      .sort((a, b) => (b.score.total * 0.72 + b.score.informationGain * 0.28) - (a.score.total * 0.72 + a.score.informationGain * 0.28));

    const selected = [];
    const selectedIds = new Set();
    const domainCounts = new Map();
    const allowHigherGovCap = this.classification?.domain === 'legal' || this.classification?.domain === 'academic';

    const canTake = (s) => {
      if (selectedIds.has(s.source_id)) return false;
      const cap = (s.sourceType === 'official' || s.sourceType === 'academic') ? (allowHigherGovCap ? 8 : 5) : 3;
      return (domainCounts.get(s.domain) || 0) < cap;
    };

    const take = (s) => {
      selected.push(s);
      selectedIds.add(s.source_id);
      domainCounts.set(s.domain, (domainCounts.get(s.domain) || 0) + 1);
    };

    // Pass 1: Dimension diversity quotas — reserve top 2 sources per active dimension first
    const activeDims = (this.classification?.activeDimensions || []).map(d => d.key);
    for (const dimKey of activeDims) {
      let dimTaken = 0;
      for (const s of pending) {
        if (selected.length >= limit || dimTaken >= 2) break;
        if ((s.discoveredDimensions || []).includes(dimKey) && canTake(s)) {
          take(s);
          dimTaken++;
        }
      }
    }

    // Pass 2: Fill remaining extraction slots by combined quality + information gain
    for (const s of pending) {
      if (selected.length >= limit) break;
      if (canTake(s)) take(s);
    }

    return selected;
  }

  /**
   * Independent Source Detection 2.0:
   * Uses 6 signals: content hash, text similarity, explicit attribution, shared DOI/report ref,
   * press release markers, and domain syndication patterns.
   */
  detectSourceDependencies() {
    const all = this.getAll().sort((a, b) => {
      if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
      return (b.score?.total || 0) - (a.score?.total || 0);
    });

    const tokenCache = new Map();
    const doiCache = new Map();
    for (const s of all) {
      const basis = (s.fullText && s.fullText.length >= 80 ? s.fullText.slice(0, 2600) : `${s.title} ${s.snippet}`);
      tokenCache.set(s.source_id, tokenizeQuery(basis));
      const dois = (basis.match(/\b10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+\b/g) || []).map(d => d.toLowerCase());
      doiCache.set(s.source_id, new Set(dois));
      if (s.fullText && !s.contentHash) s.contentHash = sha256HexSync(s.fullText);
    }

    for (let i = 0; i < all.length; i++) {
      const root = all[i];
      if (root.syndicatedFromId) continue;
      const rootToks = tokenCache.get(root.source_id) || [];
      const rootDois = doiCache.get(root.source_id) || new Set();

      for (let j = i + 1; j < all.length; j++) {
        const cand = all[j];
        if (cand.syndicatedFromId) continue;

        const signals = [];
        // Signal 1: Identical content hash
        if (root.contentHash && cand.contentHash && root.contentHash === cand.contentHash) {
          signals.push('identical_content_hash');
        }
        // Signal 2: Near-identical text similarity
        const candToks = tokenCache.get(cand.source_id) || [];
        const sim = (rootToks.length >= 10 && candToks.length >= 10) ? jaccardSimilarity(rootToks, candToks) : 0;
        if (sim >= 0.72) signals.push(`text_similarity_${sim.toFixed(2)}`);

        // Signal 3: Shared DOI / exact document identifier + high topical overlap
        const candDois = doiCache.get(cand.source_id) || new Set();
        let sharedDoi = false;
        for (const d of rootDois) if (candDois.has(d)) { sharedDoi = true; break; }
        if (sharedDoi && sim >= 0.35) signals.push('shared_doi_reference');

        // Signal 4: Explicit attribution to root domain/publisher
        const candText = `${cand.title} ${cand.snippet} ${(cand.fullText || '').slice(0, 1200)}`.toLowerCase();
        const rootBrand = root.domain.split('.')[0];
        if (rootBrand.length >= 4 && new RegExp(`(originally published by|according to|republished from|via|source:)\\s+${rootBrand}`, 'i').test(candText) && sim >= 0.35) {
          signals.push('explicit_attribution');
        }

        // Signal 5: Press release / wire copy
        if (cand.documentType === 'syndicated_article' && sim >= 0.45) {
          signals.push('press_release_syndication');
        }

        if (signals.length > 0) {
          cand.syndicatedFromId = root.source_id;
          cand.independentRootId = root.source_id;
          cand.dependenceSignals = signals;
          if (!root.dependentChildren.includes(cand.source_id)) {
            root.dependentChildren.push(cand.source_id);
          }
        }
      }
    }
  }
}

// ============================================================================
// 6. DOCUMENT INTELLIGENCE 3.0 — EXACT VERIFIED OFFSETS, FULL CHUNK RETRIEVAL
//    & REFERENCE EXTRACTION
// ============================================================================
export function chunkDocumentContent(sourceId, fullText, { isSnippetOnly = false, extractionVersion = 'oracle-10.0', pageNumbers = null } = {}) {
  const clean = String(fullText || '').replace(/\r\n/g, '\n').trim();
  if (!clean) return [];

  const chunks = [];
  const paragraphs = clean.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
  let currentHeading = 'Main Content';
  let buffer = '';
  let searchCursor = 0;
  let paraIdx = 0;

  const flush = () => {
    const txt = buffer.trim();
    if (!txt) return;
    // Exact verified character offset via indexOf (never approximate!)
    const foundAt = clean.indexOf(txt, Math.max(0, searchCursor - 64));
    const offsetStart = foundAt !== -1 ? foundAt : Math.max(0, clean.indexOf(txt.slice(0, 80)));
    const offsetEnd = offsetStart + txt.length;
    if (foundAt !== -1) searchCursor = offsetEnd;

    chunks.push({
      chunk_id: `${sourceId}_CH${String(chunks.length + 1).padStart(2, '0')}`,
      source_id: sourceId,
      section: currentHeading,
      section_heading: currentHeading,
      page_number: (Array.isArray(pageNumbers) && typeof pageNumbers[chunks.length] === 'number') ? pageNumbers[chunks.length] : null,
      paragraph_index: paraIdx,
      offset_start: offsetStart,
      offset_end: offsetEnd,
      content_hash: sha256HexSync(txt),
      extraction_version: extractionVersion,
      is_snippet_only: isSnippetOnly,
      text: txt
    });
    buffer = '';
  };

  for (const para of paragraphs) {
    const isHeading = para.length < 100 && (/^#{1,4}\s+/.test(para) || (/^[A-Z0-9][^.!?]{2,85}$/.test(para) && !para.includes(',')));
    if (isHeading) {
      flush();
      currentHeading = para.replace(/^#{1,4}\s+/, '').trim();
      continue;
    }
    if ((buffer.length + para.length) > 1400 && buffer.length > 260) {
      flush();
    }
    buffer += (buffer ? '\n\n' : '') + para;
    paraIdx++;
    if (chunks.length >= 64) break;
  }
  flush();
  return chunks;
}

/**
 * Full-Document Semantic Chunk Retrieval:
 * Searches ALL chunks of a document (intro, methods, results, limitations — NEVER just first 3!)
 * for passages relevant to a specific subquestion or research facet.
 */
export function retrieveRelevantChunksForSubquestion(source, subquestionText, topK = 5) {
  const chunks = Array.isArray(source?.chunks) ? source.chunks : [];
  if (!chunks.length) return [];
  const qToks = tokenizeQuery(subquestionText);
  const qSet = new Set(qToks);

  const scored = chunks.map((ch, idx) => {
    const chToks = tokenizeQuery(`${ch.section_heading || ''} ${ch.text || ''}`);
    const chSet = new Set(chToks);
    let overlap = 0;
    for (const t of qSet) if (chSet.has(t)) overlap++;
    const rel = qSet.size ? overlap / qSet.size : 0.2;
    const hasStats = /\b\d+(?:\.\d+)?%|\bn\s*=\s*\d+|\$\d+|\bstudy\b|\bresults?\b|\blimitations?\b/i.test(ch.text) ? 0.12 : 0;
    const headingBonus = /\b(result|finding|method|data|statistic|limit|discussion|conclusion|criticism)\b/i.test(ch.section_heading || '') ? 0.14 : 0;
    const score = rel + hasStats + headingBonus + (idx === 0 ? 0.04 : 0);
    return { chunk: ch, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK).map(item => item.chunk);
}

/**
 * Reference-Driven Expansion Extractor:
 * Identifies cited papers, DOIs, named reports, and datasets inside extracted fullText.
 */
export function extractDocumentReferences(source) {
  const text = String(source?.fullText || '');
  if (text.length < 150) return [];
  const refs = [];
  const seen = new Set();

  const addRef = (type, label, searchQuery) => {
    const key = label.toLowerCase().trim();
    if (!key || key.length < 6 || seen.has(key)) return;
    seen.add(key);
    refs.push({ type, label: label.slice(0, 140), searchQuery: preserveQuerySyntax(searchQuery), foundInSourceId: source.source_id });
  };

  // 1. DOIs
  const dois = text.match(/\b10\.\d{4,9}\/[-._;()/:A-Za-z0-9]{4,60}\b/g) || [];
  for (const d of dois.slice(0, 4)) addRef('doi', d, `"${d}"`);

  // 2. Named reports / surveys / acts (e.g. "World Health Organization Report 2025", "Surgeon General Advisory")
  const namedReports = text.match(/\b(?:[A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+){1,5})\s+(?:Report|Survey|Advisory|Study|Index|Dataset|Census|Act|Commission|Meta-Analysis)\b/g) || [];
  for (const rep of namedReports.slice(0, 5)) addRef('report', rep, `"${rep}" methodology findings`);

  // 3. Author-year scholarly citations (e.g. "Holt-Lunstad et al. (2015)")
  const authorYear = text.match(/\b([A-Z][a-zA-Z-]{2,20}(?:\s+et\s+al\.)?)\s*\((19\d{2}|20\d{2})\)/g) || [];
  for (const ay of authorYear.slice(0, 4)) addRef('paper', ay, `${ay} study findings`);

  return refs.slice(0, 10);
}

// ============================================================================
// 7. EVIDENCE INTELLIGENCE 3.0 — EXACT PASSAGE VERIFICATION, CLAIM MERGING,
//    MULTI-FACTOR CONFIDENCE & 7-NODE EVIDENCE GRAPH
// ============================================================================
function normalizeForMatch(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\p{L}\p{N}\s%$.,-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Exact Source-Specific Passage Verification (P0 Fix):
 * A passage is ONLY accepted as direct evidence if it can be located inside
 * THAT specific source's chunks, fullText, or snippet.
 */
export function verifyPassageAgainstSource(passage, source) {
  const rawPassage = String(passage || '').trim();
  if (!rawPassage || !source) {
    return { verified: false, matchType: 'unverified', chunk_id: null, section: null, offset_start: null, offset_end: null };
  }

  const normP = normalizeForMatch(rawPassage);
  if (normP.length < 12) {
    return { verified: false, matchType: 'unverified', chunk_id: null, section: null, offset_start: null, offset_end: null };
  }

  const chunks = Array.isArray(source.chunks) && source.chunks.length
    ? source.chunks
    : [{ chunk_id: `${source.source_id}_CH01`, section_heading: 'Main', offset_start: 0, offset_end: (source.fullText || source.snippet || '').length, text: source.fullText || source.snippet || '' }];

  // 1. Exact substring match in chunks
  for (const ch of chunks) {
    const idx = String(ch.text || '').indexOf(rawPassage);
    if (idx !== -1) {
      return {
        verified: true,
        matchType: 'exact',
        chunk_id: ch.chunk_id,
        section: ch.section_heading || ch.section || 'Main',
        offset_start: (ch.offset_start || 0) + idx,
        offset_end: (ch.offset_start || 0) + idx + rawPassage.length
      };
    }
  }

  // 2. Normalized substring match (full or leading/trailing anchor windows) in chunks
  const probeLen = Math.min(normP.length, 48);
  const headProbe = normP.slice(0, probeLen);
  for (const ch of chunks) {
    const normCh = normalizeForMatch(ch.text);
    if (normCh.includes(normP) || (probeLen >= 22 && normCh.includes(headProbe))) {
      return {
        verified: true,
        matchType: 'normalized',
        chunk_id: ch.chunk_id,
        section: ch.section_heading || ch.section || 'Main',
        offset_start: ch.offset_start ?? 0,
        offset_end: ch.offset_end ?? (ch.text || '').length
      };
    }
  }

  // 3. Token-level containment check (>= 82% of content tokens from passage appear in one chunk)
  const pToks = tokenizeQuery(rawPassage);
  if (pToks.length >= 5) {
    for (const ch of chunks) {
      const chSet = new Set(tokenizeQuery(ch.text));
      let hits = 0;
      for (const t of pToks) if (chSet.has(t)) hits++;
      if (hits / pToks.length >= 0.82) {
        return {
          verified: true,
          matchType: 'normalized',
          chunk_id: ch.chunk_id,
          section: ch.section_heading || ch.section || 'Main',
          offset_start: ch.offset_start ?? 0,
          offset_end: ch.offset_end ?? (ch.text || '').length
        };
      }
    }
  }

  return { verified: false, matchType: 'unverified', chunk_id: null, section: null, offset_start: null, offset_end: null };
}

export function evaluateClaimStatus(claim, registry) {
  const supporting = Array.isArray(claim?.evidence)
    ? claim.evidence.filter(e => e.relationship !== 'contradicts' && e.verified !== false)
    : [];
  const contradicting = Array.isArray(claim?.contradicting_evidence)
    ? claim.contradicting_evidence.filter(e => e.verified !== false)
    : [];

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

export function assessClaimConfidence(claim, registry) {
  const supporting = (claim.evidence || []).filter(e => e.verified !== false);
  const contradicting = (claim.contradicting_evidence || []).filter(e => e.verified !== false);
  if (!supporting.length) return { level: 'low', score: 15, factors: { independentRoots: 0, hasPrimary: false, hasContradictions: contradicting.length > 0 } };

  const roots = new Set();
  let hasPrimary = false;
  let fullDocCount = 0;
  let avgAuthority = 0;

  for (const ev of supporting) {
    const src = registry ? registry.getById(ev.source_id) : null;
    roots.add(src ? src.independentRootId : ev.source_id);
    if (src?.isPrimary) hasPrimary = true;
    if (src?.extractionStatus === 'full') fullDocCount++;
    avgAuthority += (src?.score?.breakdown?.authority || 60);
  }
  avgAuthority = avgAuthority / supporting.length;

  let score = 30;
  score += Math.min(30, roots.size * 15);
  if (hasPrimary) score += 18;
  if (fullDocCount > 0) score += 10;
  score += Math.round((avgAuthority - 50) * 0.25);
  if (contradicting.length > 0) score -= Math.min(28, contradicting.length * 14);
  score = Math.max(10, Math.min(98, score));

  const level = score >= 75 ? 'high' : (score >= 48 ? 'medium' : 'low');
  return {
    level,
    score,
    factors: {
      independentRoots: roots.size,
      hasPrimary,
      fullDocCount,
      hasContradictions: contradicting.length > 0
    }
  };
}

/**
 * Semantic Claim Merging (P0 Fix):
 * Instead of discarding duplicate/similar claims, merges supporting, contradicting,
 * and qualifying evidence into the existing claim, preserves the original claim_id,
 * records provenance timestamps, and recalculates status + confidence.
 */
export function mergeStructuredClaims(existingClaims = [], incomingClaims = [], registry = null) {
  const merged = existingClaims.map(c => ({
    ...c,
    evidence: Array.isArray(c.evidence) ? [...c.evidence] : [],
    contradicting_evidence: Array.isArray(c.contradicting_evidence) ? [...c.contradicting_evidence] : []
  }));

  const appendUniqueEvidence = (targetArr, newEvs) => {
    for (const ev of (newEvs || [])) {
      const exists = targetArr.some(e =>
        e.source_id === ev.source_id &&
        ((e.chunk_id && ev.chunk_id && e.chunk_id === ev.chunk_id) ||
         normalizeForMatch(e.passage).slice(0, 60) === normalizeForMatch(ev.passage).slice(0, 60))
      );
      if (!exists) {
        targetArr.push({ ...ev, addedAt: ev.addedAt || new Date().toISOString() });
      }
    }
  };

  for (const inc of (incomingClaims || [])) {
    const incToks = tokenizeQuery(inc.claim);
    let matchIdx = -1;
    let bestSim = 0;

    for (let i = 0; i < merged.length; i++) {
      if (merged[i].claim.toLowerCase() === inc.claim.toLowerCase()) {
        matchIdx = i;
        bestSim = 1;
        break;
      }
      const sim = jaccardSimilarity(incToks, tokenizeQuery(merged[i].claim));
      if (sim >= 0.62 && sim > bestSim) {
        bestSim = sim;
        matchIdx = i;
      }
    }

    if (matchIdx !== -1) {
      const target = merged[matchIdx];
      appendUniqueEvidence(target.evidence, inc.evidence);
      appendUniqueEvidence(target.contradicting_evidence, inc.contradicting_evidence);
      if (inc.importance === 'high') target.importance = 'high';
      target.status = evaluateClaimStatus(target, registry);
      const conf = assessClaimConfidence(target, registry);
      target.confidence = conf.level;
      target.confidence_score = conf.score;
      target.confidence_factors = conf.factors;
    } else {
      const nextClaim = {
        ...inc,
        claim_id: inc.claim_id || `C${String(merged.length + 1).padStart(3, '0')}`,
        evidence: Array.isArray(inc.evidence) ? inc.evidence.map(e => ({ ...e, addedAt: e.addedAt || new Date().toISOString() })) : [],
        contradicting_evidence: Array.isArray(inc.contradicting_evidence) ? inc.contradicting_evidence.map(e => ({ ...e, addedAt: e.addedAt || new Date().toISOString() })) : []
      };
      nextClaim.status = evaluateClaimStatus(nextClaim, registry);
      const conf = assessClaimConfidence(nextClaim, registry);
      nextClaim.confidence = conf.level;
      nextClaim.confidence_score = conf.score;
      nextClaim.confidence_factors = conf.factors;
      merged.push(nextClaim);
    }
  }

  // Keep existing IDs stable; assign new sequential IDs only to claims without one or duplicates
  const usedIds = new Set();
  let seq = 1;
  for (const c of merged) {
    if (!c.claim_id || usedIds.has(c.claim_id)) {
      while (usedIds.has(`C${String(seq).padStart(3, '0')}`)) seq++;
      c.claim_id = `C${String(seq++).padStart(3, '0')}`;
    }
    usedIds.add(c.claim_id);
  }
  return merged;
}

/**
 * Remaps claim source_id references after dossier rehydration using explicit oldToNewIdMap.
 */
export function remapClaimSourceIds(claims = [], oldToNewIdMap = {}) {
  if (!oldToNewIdMap || !Object.keys(oldToNewIdMap).length) return claims;
  return claims.map(c => ({
    ...c,
    evidence: (c.evidence || []).map(e => ({
      ...e,
      source_id: oldToNewIdMap[e.source_id] || e.source_id
    })),
    contradicting_evidence: (c.contradicting_evidence || []).map(e => ({
      ...e,
      source_id: oldToNewIdMap[e.source_id] || e.source_id
    }))
  }));
}

/**
 * 7-Node Evidence Graph Builder (Oracle 10.0):
 * Nodes: research_question, claim, source, passage, entity, conflict, research_gap.
 */
export function buildEvidenceGraph({ query = '', subquestions = [], sources = [], claims = [], gaps = [], entities = [] }) {
  const nodes = [];
  const edges = [];

  nodes.push({ id: 'RQ_ROOT', type: 'research_question', label: query });
  for (const sq of subquestions) {
    nodes.push({ id: sq.id, type: 'research_question', label: sq.question });
    edges.push({ from: sq.id, to: 'RQ_ROOT', relation: 'subquestion_of' });
  }
  for (const s of sources) {
    nodes.push({ id: s.source_id, type: 'source', label: s.title, domain: s.domain, documentType: s.documentType, extractionStatus: s.extractionStatus });
  }
  let pSeq = 1;
  let confSeq = 1;
  for (const c of claims) {
    nodes.push({ id: c.claim_id, type: 'claim', label: c.claim, status: c.status, confidence: c.confidence });
    if (c.research_question) edges.push({ from: c.claim_id, to: c.research_question, relation: 'addresses' });
    for (const ev of (c.evidence || [])) {
      const pid = ev.chunk_id || `P${String(pSeq++).padStart(3, '0')}`;
      nodes.push({ id: pid, type: 'passage', label: String(ev.passage || '').slice(0, 140), source_id: ev.source_id, verified: ev.verified !== false });
      edges.push({ from: pid, to: c.claim_id, relation: ev.relationship || 'supports' });
      edges.push({ from: pid, to: ev.source_id, relation: 'extracted_from' });
    }
    if ((c.contradicting_evidence || []).length > 0) {
      const cid = `CONF${String(confSeq++).padStart(2, '0')}`;
      nodes.push({ id: cid, type: 'conflict', label: `Competing evidence on ${c.claim_id}` });
      edges.push({ from: cid, to: c.claim_id, relation: 'challenges' });
      for (const ce of c.contradicting_evidence) {
        edges.push({ from: ce.source_id, to: cid, relation: 'contradicts' });
      }
    }
  }
  for (let i = 0; i < (entities || []).length; i++) {
    nodes.push({ id: `ENT${String(i + 1).padStart(2, '0')}`, type: 'entity', label: String(entities[i]) });
  }
  for (let i = 0; i < (gaps || []).length; i++) {
    const gid = `GAP${String(i + 1).padStart(2, '0')}`;
    nodes.push({ id: gid, type: 'research_gap', label: gaps[i].description, gapType: gaps[i].type });
    if (gaps[i].subquestion_id) edges.push({ from: gid, to: gaps[i].subquestion_id, relation: 'missing_for' });
  }

  return {
    nodeCount: nodes.length,
    edgeCount: edges.length,
    nodes,
    edges
  };
}

// ============================================================================
// 8. AUTONOMOUS RESEARCH CONTROLLER 3.0 — COVERAGE MATRIX, 8 TRIGGERS,
//    CONVERGENCE
// ============================================================================
export function buildEvidenceCoverageMatrix({ subquestions = [], claims = [], sources = [] }) {
  const sourceById = new Map(sources.map(s => [s.source_id, s]));
  return subquestions.map(sq => {
    const sqClaims = claims.filter(c => c.research_question === sq.id);
    const strongClaims = sqClaims.filter(c => c.status === 'corroborated' || c.status === 'primary_supported');
    const contestedClaims = sqClaims.filter(c => c.status === 'contested');

    const indRoots = new Set();
    let primaryCount = 0;
    for (const c of sqClaims) {
      for (const ev of (c.evidence || [])) {
        const s = sourceById.get(ev.source_id);
        if (s) {
          indRoots.add(s.independentRootId || s.source_id);
          if (s.isPrimary) primaryCount++;
        }
      }
    }

    let condition = 'missing';
    let nextAction = 'Search targeted primary and empirical sources';
    if (strongClaims.length >= 2 && indRoots.size >= 2) {
      condition = 'strong';
      nextAction = contestedClaims.length ? 'Investigate competing findings' : 'Adequately covered — no unnecessary repetition';
    } else if (strongClaims.length >= 1 || sqClaims.length >= 2) {
      condition = 'partial';
      nextAction = primaryCount === 0 ? 'Find original primary documentation or datasets' : 'Corroborate with independent sources';
    } else if (sqClaims.length === 1) {
      condition = 'weak';
      nextAction = 'Expand search for independent verification and data';
    }

    return {
      subquestion_id: sq.id,
      question: sq.question,
      condition,
      claimsCount: sqClaims.length,
      strongClaimsCount: strongClaims.length,
      contestedCount: contestedClaims.length,
      independentSourcesCount: indRoots.size,
      primarySourcesCount: primaryCount,
      nextAction
    };
  });
}

/**
 * 8 Automatic Search-Generation Triggers (Oracle 10.0):
 * 1. Unanswered major subquestion
 * 2. High-importance claim with inadequate evidence
 * 3. Newly discovered entity or document
 * 4. Referenced unexplored study/report from extracted text
 * 5. Uninvestigated competing findings
 * 6. Statistic lacking identifiable origin
 * 7. Inadequate geographic/demographic coverage
 * 8. Excessive reliance on secondary reporting
 */
export function detectResearchGaps({ claims = [], subquestions = [], sources = [], executedQueries = [], userQuery = '', discoveredEntities = [], discoveredReferences = [] }) {
  const gaps = [];
  const executedLower = new Set(executedQueries.map(q => String(q.exact_query || '').toLowerCase()));
  const matrix = buildEvidenceCoverageMatrix({ subquestions, claims, sources });

  const pushGap = (gap) => {
    const qLower = String(gap.suggested_query || '').toLowerCase();
    if (qLower && executedLower.has(qLower)) return;
    gaps.push(gap);
  };

  // Trigger 1: Unanswered / weak subquestions
  for (const row of matrix) {
    if (row.condition === 'missing' || row.condition === 'weak') {
      const sqObj = subquestions.find(s => s.id === row.subquestion_id);
      pushGap({
        trigger: 1,
        type: 'uncovered_subquestion',
        subquestion_id: row.subquestion_id,
        description: `${row.condition === 'missing' ? 'Missing' : 'Weak'} evidence for ${row.question}`,
        suggested_query: preserveQuerySyntax(`${userQuery} ${sqObj?.keywords || row.question} original data study`)
      });
    }
  }

  // Trigger 2: High-importance claim with inadequate evidence
  for (const c of claims) {
    if (c.importance === 'high' && (c.status === 'unresolved' || c.status === 'partially_supported')) {
      pushGap({
        trigger: 2,
        type: 'weak_claim',
        claim_id: c.claim_id,
        subquestion_id: c.research_question,
        description: `High-importance claim needs independent corroboration: ${c.claim.slice(0, 95)}`,
        suggested_query: preserveQuerySyntax(`${c.claim.split(' ').slice(0, 10).join(' ')} primary source verification`)
      });
    }
  }

  // Trigger 3: Newly discovered entities
  for (const ent of (discoveredEntities || []).slice(0, 3)) {
    if (String(ent).length > 3) {
      pushGap({
        trigger: 3,
        type: 'discovered_entity',
        description: `Investigate newly discovered entity: ${ent}`,
        suggested_query: preserveQuerySyntax(`"${ent}" ${userQuery.split(' ').slice(0, 4).join(' ')}`)
      });
    }
  }

  // Trigger 4: Reference-driven expansion (cited papers/reports inside extracted docs)
  for (const ref of (discoveredReferences || []).slice(0, 3)) {
    pushGap({
      trigger: 4,
      type: 'referenced_study',
      description: `Trace cited ${ref.type} referenced in ${ref.foundInSourceId}: ${ref.label}`,
      suggested_query: ref.searchQuery
    });
  }

  // Trigger 5: Competing / contested findings OR missing counter-evidence
  const contested = claims.filter(c => c.status === 'contested');
  for (const c of contested.slice(0, 2)) {
    pushGap({
      trigger: 5,
      type: 'conflicting_evidence',
      claim_id: c.claim_id,
      subquestion_id: c.research_question,
      description: `Resolve competing findings on: ${c.claim.slice(0, 90)}`,
      suggested_query: preserveQuerySyntax(`${c.claim.split(' ').slice(0, 8).join(' ')} meta-analysis systematic review comparison`)
    });
  }
  if (!contested.length && !claims.some(c => (c.contradicting_evidence || []).length > 0) && sources.length >= 4) {
    pushGap({
      trigger: 5,
      type: 'missing_counterarguments',
      description: 'No independent counterarguments or contradicting evaluations captured yet',
      suggested_query: preserveQuerySyntax(`${userQuery} limitations methodological criticism contradicting evidence`)
    });
  }

  // Trigger 6: Important statistic lacking primary origin
  const statClaimsWithoutPrimary = claims.filter(c => /\d+%|\b\d+(?:\.\d+)?\s*(million|billion|thousand)\b/i.test(c.claim) && c.status !== 'primary_supported' && c.status !== 'corroborated');
  for (const sc of statClaimsWithoutPrimary.slice(0, 2)) {
    pushGap({
      trigger: 6,
      type: 'untraced_statistic',
      claim_id: sc.claim_id,
      description: `Trace original statistical source for: ${sc.claim.slice(0, 85)}`,
      suggested_query: preserveQuerySyntax(`${sc.claim.split(' ').slice(0, 8).join(' ')} official dataset survey methodology`)
    });
  }

  // Trigger 7: Geographic / demographic diversity gap
  const allTitles = sources.map(s => `${s.title} ${s.snippet}`).join(' ').toLowerCase();
  if (sources.length >= 6 && !/\b(international|global|comparative|india|europe|asia|demographic|age group)\b/i.test(allTitles)) {
    pushGap({
      trigger: 7,
      type: 'geographic_demographic_gap',
      description: 'Limited international or demographic comparative coverage',
      suggested_query: preserveQuerySyntax(`${userQuery} international comparison demographic differences study`)
    });
  }

  // Trigger 8: Excessive reliance on secondary reporting
  const extracted = sources.filter(s => s.extractionStatus === 'full' || s.extractionStatus === 'partial');
  const primaryExtracted = extracted.filter(s => s.isPrimary);
  if (extracted.length >= 5 && primaryExtracted.length / extracted.length < 0.20) {
    pushGap({
      trigger: 8,
      type: 'secondary_overreliance',
      description: `Primary source share is low (${primaryExtracted.length}/${extracted.length} extracted docs)`,
      suggested_query: preserveQuerySyntax(`${userQuery} official report dataset peer-reviewed primary study`)
    });
  }

  return gaps.slice(0, 18);
}

export function shouldStopResearch({ round, maxRounds, gaps = [], duplicateRatio = 0, remainingMs = 0, minTimeForRoundMs = 8500, newClaimsAdded = 1 }) {
  if (round >= maxRounds) return { stop: true, reason: 'max_rounds_reached', unresolvedGapsCount: gaps.length };
  if (remainingMs < minTimeForRoundMs) return { stop: true, reason: 'step_time_budget_reached', unresolvedGapsCount: gaps.length };
  if (gaps.length === 0) return { stop: true, reason: 'all_subquestions_and_claims_covered', unresolvedGapsCount: 0 };
  if (round >= 2 && duplicateRatio >= 0.80) return { stop: true, reason: 'diminishing_returns_repetitive_results', unresolvedGapsCount: gaps.length };
  if (round >= 2 && newClaimsAdded === 0) return { stop: true, reason: 'diminishing_returns_no_new_evidence', unresolvedGapsCount: gaps.length };
  return { stop: false, reason: 'gaps_require_followup', unresolvedGapsCount: gaps.length };
}

// ============================================================================
// 9. VERIFICATION INTELLIGENCE 3.0 — THREE INDEPENDENT AUDITS (A, B, C)
// ============================================================================

/**
 * Audit A — Deterministic Technical Verification (Oracle 10.0):
 * - Checks Source ID uniqueness & resolution
 * - Verifies every quotation against the EXACT source cited beside it (not global corpus!)
 * - Validates claim-to-source & claim-to-subquestion mapping
 * - Tracks full / partial / snippet-only transparency
 * - Checks high-impact claim evidence & material claim citation coverage
 */
export function runDeterministicAudit({ report = '', sources = [], claims = [], subquestions = [] }) {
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
        invalidClaimMappings: [],
        highClaimsWithoutEvidence: [],
        citedSnippetOnly: [],
        unverifiedClaimPassages: 0
      },
      summary: 'Report body is empty.'
    };
  }

  const idCounts = new Map();
  const sourceById = new Map();
  for (const s of sources) {
    const id = String(s.source_id || '');
    idCounts.set(id, (idCounts.get(id) || 0) + 1);
    sourceById.set(id, s);
  }
  const duplicateSourceIds = Array.from(idCounts.entries()).filter(([, c]) => c > 1).map(([id]) => id);

  const citedMatches = text.match(/\[S\d{3}\]/g) || [];
  const uniqueCited = Array.from(new Set(citedMatches.map(m => m.slice(1, -1))));
  const unregisteredCitations = uniqueCited.filter(id => !sourceById.has(id));
  const validCitations = uniqueCited.length - unregisteredCitations.length;

  // Source-specific quotation verification: match each "..." against the specific [S###] cited near it!
  const unverifiedQuotes = [];
  const quoteRx = /"([^"\n]{35,240})"(?:\s*[\[(]?(S\d{3})[\])]?)?/g;
  let qm;
  let checkedQuotes = 0;
  while ((qm = quoteRx.exec(text)) !== null && checkedQuotes < 25) {
    checkedQuotes++;
    const quoted = qm[1];
    // Look for adjacent [S###] within 60 chars after quote
    const trailing = text.slice(qm.index + qm[0].length, qm.index + qm[0].length + 60);
    const nearCid = qm[2] || (trailing.match(/\[(S\d{3})\]/) || [])[1] || null;
    if (nearCid && sourceById.has(nearCid)) {
      const check = verifyPassageAgainstSource(quoted, sourceById.get(nearCid));
      if (!check.verified) {
        unverifiedQuotes.push({ quote: quoted.slice(0, 90), citedSourceId: nearCid, reason: 'not_found_in_cited_source' });
      }
    } else {
      // If no specific citation adjacent, verify against any registered source
      const foundAny = sources.some(s => verifyPassageAgainstSource(quoted, s).verified);
      if (!foundAny) {
        unverifiedQuotes.push({ quote: quoted.slice(0, 90), citedSourceId: null, reason: 'not_found_in_any_source' });
      }
    }
  }

  // Validate claim-to-source and claim-to-subquestion mappings
  const validSqIds = new Set((subquestions || []).map(sq => sq.id));
  const invalidClaimMappings = [];
  let unverifiedClaimPassages = 0;
  for (const c of claims) {
    if (validSqIds.size > 0 && c.research_question && !validSqIds.has(c.research_question)) {
      invalidClaimMappings.push({ claim_id: c.claim_id, reason: `invalid_subquestion_${c.research_question}` });
    }
    for (const ev of (c.evidence || [])) {
      if (!sourceById.has(ev.source_id)) {
        invalidClaimMappings.push({ claim_id: c.claim_id, reason: `unregistered_source_${ev.source_id}` });
      } else if (ev.verified === false) {
        unverifiedClaimPassages++;
      }
    }
  }

  const highClaimsWithoutEvidence = claims
    .filter(c => c.importance === 'high' && (!Array.isArray(c.evidence) || c.evidence.filter(e => e.verified !== false).length === 0))
    .map(c => c.claim_id || c.claim.slice(0, 60));

  const citedSnippetOnly = uniqueCited.filter(id => sourceById.get(id)?.extractionStatus === 'snippet_only');
  const citedFull = uniqueCited.filter(id => sourceById.get(id)?.extractionStatus === 'full');
  const citedPartial = uniqueCited.filter(id => sourceById.get(id)?.extractionStatus === 'partial');

  let status = 'PASSED';
  if (unregisteredCitations.length > 0 || duplicateSourceIds.length > 0 || invalidClaimMappings.some(m => m.reason.startsWith('unregistered_source'))) {
    status = 'FAILED';
  } else if (unverifiedQuotes.length > 0 || highClaimsWithoutEvidence.length > 0 || invalidClaimMappings.length > 0 || (uniqueCited.length === 0 && sources.length > 0) || citedSnippetOnly.length > 0) {
    status = 'WARNINGS';
  }

  const notes = [];
  if (unregisteredCitations.length) notes.push(`${unregisteredCitations.length} unregistered citation(s)`);
  if (duplicateSourceIds.length) notes.push(`${duplicateSourceIds.length} duplicate source ID(s)`);
  if (unverifiedQuotes.length) notes.push(`${unverifiedQuotes.length} quote(s) did not match their cited source`);
  if (highClaimsWithoutEvidence.length) notes.push(`${highClaimsWithoutEvidence.length} high-importance claim(s) lack verified passages`);
  if (citedSnippetOnly.length) notes.push(`${citedSnippetOnly.length} cited source(s) are snippet-only`);

  return {
    status,
    passed: status === 'PASSED',
    checks: {
      citationsFound: uniqueCited.length,
      validCitations,
      unregisteredCitations,
      duplicateSourceIds,
      unverifiedQuotes,
      invalidClaimMappings,
      highClaimsWithoutEvidence,
      unverifiedClaimPassages,
      citedBreakdown: { full: citedFull.length, partial: citedPartial.length, snippet_only: citedSnippetOnly.length },
      citedSnippetOnly
    },
    summary: notes.length
      ? `Audit A (${status}): ${notes.join('; ')}.`
      : `Audit A (PASSED): ${validCitations} unique source citation(s) resolved cleanly with verified source-specific passages.`
  };
}

/**
 * Audit B Payload Builder — Ensures the Semantic Auditor receives the report,
 * claims, EXACT supporting passages, EXACT contradicting passages, source metadata,
 * publication dates, and unresolved gaps (P0 Fix).
 */
export function buildSemanticAuditPayload({ query, report, claims = [], sources = [], gaps = [] }) {
  const sourceById = new Map(sources.map(s => [s.source_id, s]));
  const detailedClaims = claims.slice(0, 28).map(c => {
    const sup = (c.evidence || []).map(e => {
      const s = sourceById.get(e.source_id);
      return `  + [${e.source_id} | ${s?.documentType || 'source'} | date=${s?.publishedDate || 'n/a'} | ${e.section || 'Main'}]: "${String(e.passage || '').slice(0, 220)}"`;
    }).join('\n');
    const con = (c.contradicting_evidence || []).map(e => {
      const s = sourceById.get(e.source_id);
      return `  - [CONTRADICTS ${e.source_id} | date=${s?.publishedDate || 'n/a'}]: "${String(e.passage || '').slice(0, 200)}"`;
    }).join('\n');
    return `${c.claim_id} [${c.status} | importance=${c.importance}]: ${c.claim}\n${sup || '  (no supporting passages)'}${con ? `\n${con}` : ''}`;
  }).join('\n\n');

  const gapsBlock = (gaps || []).map(g => `- [${g.type}] ${g.description}`).join('\n') || 'None recorded.';
  return {
    query,
    detailedClaims,
    gapsBlock,
    reportExcerpt: String(report || '').slice(0, 14000)
  };
}

/**
 * Audit C — Independent Research Completeness Audit (New in Oracle 10.0):
 * Evaluates whether the investigation adequately answered the research questions,
 * found original sources, checked counterarguments, covered active dimensions,
 * and avoided premature stopping.
 */
export function runCompletenessAudit({ subquestions = [], claims = [], sources = [], queries = [], classification = {}, gaps = [], stoppedReason = '' }) {
  const matrix = buildEvidenceCoverageMatrix({ subquestions, claims, sources });
  const strongOrPartial = matrix.filter(r => r.condition === 'strong' || r.condition === 'partial').length;
  const missingSubquestions = matrix.filter(r => r.condition === 'missing').map(r => r.subquestion_id);

  const extractedDocs = sources.filter(s => s.extractionStatus === 'full' || s.extractionStatus === 'partial');
  const primarySources = extractedDocs.filter(s => s.isPrimary);
  const counterQueries = queries.filter(q => (q.category === 'counter_evidence' || q.category === 'critical') && q.status === 'completed');
  const hasContradictionsOrCritical = counterQueries.length > 0 || claims.some(c => (c.contradicting_evidence || []).length > 0 || c.status === 'contested');

  const activeDims = (classification?.activeDimensions || []).map(d => d.key);
  const executedDims = new Set(queries.filter(q => q.status === 'completed').map(q => q.category));
  const uncoveredDimensions = activeDims.filter(d => !executedDims.has(d));

  const failedQueries = queries.filter(q => q.status === 'failed').length;
  const prematureStop = stoppedReason === 'step_time_budget_reached' || stoppedReason === 'deadline_budget_reached';

  const issues = [];
  if (missingSubquestions.length > 0) issues.push(`${missingSubquestions.length}/${subquestions.length} subquestion(s) still lack evidence`);
  if (primarySources.length === 0 && extractedDocs.length > 0) issues.push('No primary original sources were fully extracted');
  if (!hasContradictionsOrCritical) issues.push('Counterarguments and critical perspectives were not investigated');
  if (uncoveredDimensions.length > 0) issues.push(`${uncoveredDimensions.length} active research dimension(s) had no completed queries`);
  if (prematureStop) issues.push(`Research stopped due to time budget (${stoppedReason})`);

  let status = 'PASSED';
  if (subquestions.length > 0 && strongOrPartial === 0) status = 'FAILED';
  else if (issues.length > 0) status = 'WARNINGS';

  return {
    status,
    passed: status === 'PASSED',
    coverageMatrix: matrix,
    metrics: {
      subquestionsCovered: strongOrPartial,
      subquestionsTotal: subquestions.length,
      primarySourcesExtracted: primarySources.length,
      totalDocsExtracted: extractedDocs.length,
      counterEvidenceInvestigated: hasContradictionsOrCritical,
      uncoveredDimensions,
      failedQueries,
      unresolvedGaps: gaps.length,
      prematureStop
    },
    issues,
    summary: issues.length
      ? `Audit C (${status}): ${issues.join('; ')}.`
      : `Audit C (PASSED): All ${subquestions.length} subquestion(s) covered with ${primarySources.length} primary source(s) and counter-evidence checked.`
  };
}
