// ============================================================================
// ARIXAI ORACLE 11.0 — ADVANCED AUTONOMOUS RESEARCH INTELLIGENCE CORE
// Pure ES module (strictly Arix Search only; zero third-party search providers;
// zero external npm dependencies; runs identically in Edge Runtime & Node.js).
//
// Core Subsystems:
//   1. Smart Topic Distillation (separates crisp search topic from long user briefs)
//   2. Adaptive Multi-Stage Research Budgets (4 independent pools + global budgets)
//   3. Query Intelligence 4.0 (20 Adaptive Lenses, 6 Query Classes, 8-20 Adaptive
//      Subquestions, Stable Lens-to-Subquestion Mapping, 3-Level Query Expansion,
//      Mathematically Enforceable Class Quotas, P(q) Priority & Y(q) Yield)
//   4. Source Intelligence 4.0 (NSFW/Spam/Footer Gate, 9-Tier Document-Level
//      Classification, Separated Credibility / Relevance / Independence / Breadth,
//      Independence Detection 2.0, Source-Type Coverage Quotas, Stable-ID Rehydration)
//   5. Document Intelligence 4.0 (Large-Doc Chunking up to 250k chars / 200 chunks,
//      Exact Verified Offsets + SHA-256, Independent Subquestion-Specific Hybrid Retrieval)
//   6. Evidence Intelligence 4.0 (4 Strict Match Types: exact, normalized_exact,
//      semantic_support, unverified — NO 48-char prefix or token-containment quote bugs;
//      Atomic Claims + Qualifier-Aware Merging; 7-Node Evidence Graph)
//   7. Autonomous Research Controller 4.0 (Marginal Research Improvement Stopping,
//      Evidence Coverage Matrix, 8 Automatic Triggers, Reference-Driven Expansion)
//   8. Three Independent Audits (Audit A Exact Quote & Citation, Audit B Semantic
//      Factuality Payload, Audit C Rigorous Completeness with Counter-Evidence Proof)
// ============================================================================

export const ORACLE_VERSION = '11.0.0';

export const RESEARCH_MODES = Object.freeze(['auto', 'quick', 'standard', 'deep', 'exhaustive']);

export const EVIDENCE_STATUSES = Object.freeze([
  'corroborated',
  'primary_supported',
  'partially_supported',
  'contested',
  'unresolved',
  'unsupported'
]);

export const PASSAGE_MATCH_TYPES = Object.freeze([
  'exact',
  'normalized_exact',
  'semantic_support',
  'unverified'
]);

export const AUDIT_RESULTS = Object.freeze(['PASSED', 'WARNINGS', 'FAILED', 'NOT_RUN']);

export const QUERY_CLASSES_6 = Object.freeze([
  { key: 'foundational', label: 'Foundational', objective: 'Definitions, terminology, concepts and history' },
  { key: 'investigative', label: 'Investigative', objective: 'Mechanisms, causes, outcomes and technical explanations' },
  { key: 'evidence_discovery', label: 'Evidence Discovery', objective: 'Original studies, datasets, government records and reports' },
  { key: 'comparative', label: 'Comparative', objective: 'Countries, approaches, demographics and alternatives' },
  { key: 'critical', label: 'Critical', objective: 'Limitations, negative findings, criticisms and counterarguments' },
  { key: 'discovery_expansion', label: 'Discovery Expansion', objective: 'Newly discovered people, institutions, papers, reports and references' }
]);

// 20 Adaptive Research Lenses (Section 3C — planner selects applicable lenses per topic)
export const RESEARCH_LENSES_20 = Object.freeze([
  { id: 1, key: 'definition_scope', label: 'Definition & Scope', queryClass: 'foundational', expectedEvidence: 'definitions_taxonomy', objective: 'Definition and conceptual boundaries', wave: 1, defaultActive: true },
  { id: 2, key: 'terminology', label: 'Terminology & Names', queryClass: 'foundational', expectedEvidence: 'terminology_glossary', objective: 'Terminology and alternative names', wave: 1, defaultActive: true },
  { id: 3, key: 'historical', label: 'Origins & History', queryClass: 'foundational', expectedEvidence: 'historical_record', objective: 'Origins and historical development', wave: 1, domains: ['historical', 'scientific', 'academic', 'legal', 'social', 'general'] },
  { id: 4, key: 'theoretical', label: 'Theoretical Foundations', queryClass: 'foundational', expectedEvidence: 'theoretical_framework', objective: 'Theoretical foundations and models', wave: 1, domains: ['scientific', 'academic', 'social', 'economics'] },
  { id: 5, key: 'mechanisms', label: 'Mechanisms & Processes', queryClass: 'investigative', expectedEvidence: 'mechanistic_analysis', objective: 'Mechanisms and underlying processes', wave: 2, defaultActive: true },
  { id: 6, key: 'technical', label: 'Technical Architecture', queryClass: 'investigative', expectedEvidence: 'technical_specification', objective: 'Technical architecture and implementation', wave: 2, domains: ['technology', 'scientific', 'academic'] },
  { id: 7, key: 'academic', label: 'Original Academic Research', queryClass: 'evidence_discovery', expectedEvidence: 'peer_reviewed_study', objective: 'Original peer-reviewed academic research', wave: 3, domains: ['scientific', 'academic', 'technology', 'social', 'legal', 'economics'] },
  { id: 8, key: 'systematic_reviews', label: 'Systematic Reviews', queryClass: 'evidence_discovery', expectedEvidence: 'systematic_review', objective: 'Systematic reviews and meta-analyses', wave: 3, domains: ['scientific', 'academic', 'social', 'economics'] },
  { id: 9, key: 'empirical_experiments', label: 'Experiments & Empirical Evidence', queryClass: 'evidence_discovery', expectedEvidence: 'experimental_study', objective: 'Experiments and empirical outcomes', wave: 2, domains: ['scientific', 'technology', 'social', 'academic', 'education'] },
  { id: 10, key: 'quantitative', label: 'Statistics & Datasets', queryClass: 'evidence_discovery', expectedEvidence: 'statistical_dataset', objective: 'Statistics, benchmarks and original datasets', wave: 2, defaultActive: true },
  { id: 11, key: 'official', label: 'Official Documents & Records', queryClass: 'evidence_discovery', expectedEvidence: 'official_record', objective: 'Official government and institutional records', wave: 3, defaultActive: true },
  { id: 12, key: 'industry', label: 'Industry Implementation', queryClass: 'investigative', expectedEvidence: 'industry_deployment', objective: 'Industry adoption and production deployments', wave: 2, domains: ['technology', 'business'] },
  { id: 13, key: 'case_studies', label: 'Real-World Case Studies', queryClass: 'investigative', expectedEvidence: 'case_study', objective: 'Real-world case studies and field outcomes', wave: 2, domains: ['technology', 'business', 'scientific', 'legal', 'social', 'current_affairs'] },
  { id: 14, key: 'economic', label: 'Economic & Financial Impact', queryClass: 'investigative', expectedEvidence: 'economic_data', objective: 'Economic, cost and financial impact', wave: 2, domains: ['business', 'technology', 'current_affairs', 'social', 'economics'] },
  { id: 15, key: 'geographic_demographic', label: 'Geographic & Demographic Differences', queryClass: 'comparative', expectedEvidence: 'demographic_comparison', objective: 'Geographic and demographic variations', wave: 2, defaultActive: true },
  { id: 16, key: 'comparative', label: 'Comparative Approaches', queryClass: 'comparative', expectedEvidence: 'comparative_analysis', objective: 'Comparative approaches and alternatives', wave: 2, defaultActive: true },
  { id: 17, key: 'risks', label: 'Risks & Unintended Consequences', queryClass: 'critical', expectedEvidence: 'risk_incident_report', objective: 'Risks, failures and unintended consequences', wave: 4, defaultActive: true },
  { id: 18, key: 'counter_evidence', label: 'Critical Findings & Negative Results', queryClass: 'critical', expectedEvidence: 'contradicting_study', objective: 'Critical findings, negative results and counterarguments', wave: 4, defaultActive: true },
  { id: 19, key: 'regulatory', label: 'Regulatory & Governance', queryClass: 'evidence_discovery', expectedEvidence: 'statute_regulation', objective: 'Regulatory, legal and governance developments', wave: 3, domains: ['legal', 'business', 'technology', 'current_affairs', 'social'] },
  { id: 20, key: 'emerging_future', label: 'Emerging Research & Uncertainties', queryClass: 'discovery_expansion', expectedEvidence: 'emerging_developments', objective: 'Emerging research, latest updates and open uncertainties', wave: 4, defaultActive: true }
]);

// Backward-compatible alias for v9/v10 callers
export const RESEARCH_DIMENSIONS_16 = Object.freeze(RESEARCH_LENSES_20.slice(0, 16));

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

export const PIPELINE_STAGES_10 = Object.freeze([
  'stage_1_planning',
  'stage_2_discovery',
  'stage_3_registry',
  'stage_4_crawling',
  'stage_5_chunking',
  'stage_6_evidence',
  'stage_7_adaptive',
  'stage_8_coverage',
  'stage_9_synthesis',
  'stage_10_verification'
]);

// ============================================================================
// 0. PURE-JS SHA-256, DYNAMIC TEMPORAL HELPERS & SMART TOPIC DISTILLATION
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

/**
 * Distills a clean, concise search topic (<= 90 chars) from arbitrarily long
 * multi-paragraph user research prompts (e.g. a 4,000-char CLAT scorecard brief)
 * so deterministic search queries NEVER dump raw instructions into Arix Search!
 */
export function extractCoreSearchTopic(rawQuery) {
  const full = String(rawQuery || '').trim();
  if (!full) return '';

  // Take first non-empty line or first sentence, stripping leading markdown/boilerplate verbs
  const firstLine = full.split(/\r?\n/).map(l => l.replace(/^#+\s*/, '').trim()).find(Boolean) || full;
  let cleaned = firstLine
    .replace(/^(?:please\s+)?(?:conduct|write|create|build|prepare|generate|give\s+me|do|run|perform|produce)\s+(?:an?\s+)?(?:[\w,-]+\s+){0,10}?(?:research\s+)?(?:report|analysis|study|brief|investigation|dossier|review|overview|guide|assessment|evaluation)\s+(?:on|about|for|into|of)\s+/i, '')
    .replace(/\s+to\s+(?:determine|calculate|estimate|predict|evaluate|find)\s+my\s+\b[\s\S]*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length > 92) {
    cleaned = cleaned.split(/[.;:\n]/)[0].trim();
  }
  if (cleaned.length > 92) {
    cleaned = cleaned.split(/\s+/).slice(0, 11).join(' ');
  }
  return cleaned || full.slice(0, 80);
}

// ============================================================================
// 1. ADAPTIVE MULTI-STAGE RESEARCH BUDGETS (ORACLE 11.0)
// ============================================================================
export function getResearchBudget(mode = 'auto', query = '') {
  let resolved = String(mode || 'auto').toLowerCase().trim();
  if (resolved === 'auto' || !RESEARCH_MODES.includes(resolved)) {
    const qLen = String(query || '').trim().length;
    if (/\b(exhaustive|systematic review|complete dossier|deepest|ultra-deep)\b/i.test(query)) resolved = 'exhaustive';
    else if (/\b(quick|brief|fast|overview)\b/i.test(query) && qLen < 90) resolved = 'quick';
    else if (qLen > 120 || /\b(compare|versus|vs|architecture|benchmark|audit|legal|regulation|impact|analysis|scorecard|objection|rank|epidemic|why are)\b/i.test(query)) resolved = 'deep';
    else resolved = 'standard';
  }

  const budgets = {
    quick: {
      mode: 'quick',
      initialQueries: 50,
      followUpQueries: 10,
      searchWaves: 4,
      resultsPerQuery: 20,
      maxPaginationPages: 1,
      maxDiscoveryPool: 1200,
      maxCrawlDocs: 20,
      evidenceBatchSize: 6,
      maxReportSources: 60,
      maxRounds: 1,
      concurrency: 10,
      stepDeadlineMs: 44_000,
      synthesisReserveMs: 22_000,
      deadlineMs: 44_000,
      totalBudgetMs: 240_000,
      maxCheckpoints: 6
    },
    standard: {
      mode: 'standard',
      initialQueries: 54,
      followUpQueries: 18,
      searchWaves: 4,
      resultsPerQuery: 25,
      maxPaginationPages: 2,
      maxDiscoveryPool: 1600,
      maxCrawlDocs: 35,
      evidenceBatchSize: 8,
      maxRounds: 2,
      maxReportSources: 100,
      concurrency: 10,
      stepDeadlineMs: 46_000,
      synthesisReserveMs: 24_000,
      deadlineMs: 46_000,
      totalBudgetMs: 320_000,
      maxCheckpoints: 8
    },
    deep: {
      mode: 'deep',
      initialQueries: 60,
      followUpQueries: 28,
      searchWaves: 5,
      resultsPerQuery: 35,
      maxPaginationPages: 3,
      maxDiscoveryPool: 2400,
      maxCrawlDocs: 60,
      evidenceBatchSize: 10,
      maxRounds: 3,
      maxReportSources: 160,
      concurrency: 12,
      stepDeadlineMs: 48_000,
      synthesisReserveMs: 24_000,
      deadlineMs: 48_000,
      totalBudgetMs: 420_000,
      maxCheckpoints: 10
    },
    exhaustive: {
      mode: 'exhaustive',
      initialQueries: 72,
      followUpQueries: 44,
      searchWaves: 6,
      resultsPerQuery: 40,
      maxPaginationPages: 4,
      maxDiscoveryPool: 4000,
      maxCrawlDocs: 110,
      evidenceBatchSize: 12,
      maxRounds: 5,
      maxReportSources: 280,
      concurrency: 12,
      stepDeadlineMs: 48_000,
      synthesisReserveMs: 24_000,
      deadlineMs: 48_000,
      totalBudgetMs: 600_000,
      maxCheckpoints: 12
    }
  };

  return { ...budgets[resolved] };
}

// ============================================================================
// 2. QUERY INTELLIGENCE 4.0 — 3-LEVEL EXPANSION, TOPIC DECOMPOSITION & LENSES
// ============================================================================
const THREE_LEVEL_LEXICON = [
  {
    pattern: /\bai\b.*\beducation\b|\beducational\s+ai\b/i,
    linguistic: ['EdTech AI', 'generative AI in classrooms', 'automated tutoring'],
    conceptual: [
      { term: 'intelligent tutoring systems', distinction: 'Structured adaptive instructional software (distinct from general-purpose LLM chatbots)' },
      { term: 'adaptive learning', distinction: 'Dynamic pacing and difficulty adjustment based on student mastery' },
      { term: 'automated assessment', distinction: 'Algorithmic grading and rubric feedback systems' },
      { term: 'educational data mining', distinction: 'Statistical modeling of student clickstream and interaction logs' },
      { term: 'learning analytics', distinction: 'Institutional dashboards and early-warning retention analytics' }
    ]
  },
  {
    pattern: /\bloneliness\b/i,
    linguistic: ['social disconnectedness', 'chronic isolation', 'solitude'],
    conceptual: [
      { term: 'social isolation', distinction: 'Objective lack of social contacts (distinct from subjective perceived loneliness)' },
      { term: 'perceived loneliness', distinction: 'Subjective gap between desired and actual social connection' },
      { term: 'social connectedness', distinction: 'Quality and depth of interpersonal belonging' }
    ]
  },
  {
    pattern: /\bai\s*agents?\b|\bagentic\b/i,
    linguistic: ['autonomous LLM workflows', 'agentic AI', 'tool-using models'],
    conceptual: [
      { term: 'multi-agent systems', distinction: 'Coordinated interacting agents with specialized roles' },
      { term: 'tool-calling workflows', distinction: 'Deterministic or semi-autonomous API orchestration' },
      { term: 'agent benchmarks', distinction: 'Standardized task-completion evaluations such as SWE-bench or OSWorld' }
    ]
  },
  {
    pattern: /\bclat\b/i,
    linguistic: ['Common Law Admission Test', 'Consortium of NLUs', 'CLAT UG'],
    conceptual: [
      { term: 'provisional answer key objections', distinction: 'Formal ₹500/question challenges submitted before final key release' },
      { term: 'question withdrawal denominator reduction', distinction: 'Removing a defective question lowers total marks without granting universal +1 bonus' },
      { term: 'NLU domicile reservation cutoff', distinction: 'State-quota closing ranks (distinct from All-India Unreserved cutoffs)' }
    ]
  }
];

export function expandQueryThreeLevels(query) {
  const core = extractCoreSearchTopic(query);
  const full = String(query || '').trim();

  // Level 1: Linguistic & Entity extraction from core + full text
  const entities = [];
  const entityMatches = full.match(/\b(?:[A-Z][a-zA-Z0-9-]{2,}(?:\s+[A-Z][a-zA-Z0-9-]{2,}){0,3}|[A-Z]{2,6})\b/g) || [];
  const stopEnt = new Set([
    'THE', 'AND', 'FOR', 'HOW', 'WHAT', 'WHY', 'WHO', 'WHEN', 'WHERE', 'WITH', 'FROM', 'INTO', 'ABOUT',
    'ARE', 'YET', 'MORE', 'STRICT', 'CRITICAL', 'RULES', 'DELIVERABLES', 'REQUIRED', 'REPORT', 'CONDUCT', 'MY', 'VERIFIED'
  ]);
  for (const e of entityMatches) {
    if (!stopEnt.has(e.toUpperCase()) && !entities.includes(e)) entities.push(e);
  }

  const linguistic = [];
  const relatedConcepts = [];
  for (const entry of THREE_LEVEL_LEXICON) {
    if (entry.pattern.test(full)) {
      linguistic.push(...(entry.linguistic || []));
      relatedConcepts.push(...(entry.conceptual || []));
    }
  }

  const exactPhrases = [];
  const quoteRx = /"([^"]{3,80})"/g;
  let m;
  while ((m = quoteRx.exec(full)) !== null) {
    if (!exactPhrases.includes(m[1])) exactPhrases.push(m[1]);
  }

  const geoMatches = full.match(/\b(India|Gujarat|United States|US|USA|UK|Europe|EU|China|Japan|Global|International|OECD|Africa|Asia)\b/gi) || [];
  const geographies = Array.from(new Set(geoMatches.map(g => g.trim())));
  if (!geographies.length) geographies.push('Global', 'International');

  return {
    coreTopic: core,
    linguistic: Array.from(new Set(linguistic)).slice(0, 8),
    relatedConcepts: relatedConcepts.slice(0, 8),
    entities: entities.slice(0, 14),
    exactPhrases: exactPhrases.slice(0, 6),
    geographies
  };
}

export function decomposeTopicScope(query, referenceDate = new Date()) {
  const full = String(query || '').trim();
  const core = extractCoreSearchTopic(full);
  const lower = full.toLowerCase();
  const currentYear = getCurrentYear(referenceDate);
  const exp = expandQueryThreeLevels(full);

  const yearMatch = full.match(/\b(1[0-9]{3}|20[0-3][0-9])\b/);
  const isHistorical = /\b(ancient|empire|century|dynasty|war|revolution|treaty|civilization|medieval|history|historical|colonial|bronze age|roman|mughal|ottoman)\b/i.test(lower);
  const timeframe = yearMatch ? yearMatch[1] : (isHistorical ? 'historical' : `${currentYear - 1}-${currentYear}`);

  // Extract explicit user-requested deliverables if present (e.g. numbered sections in a detailed prompt)
  const explicitDeliverables = [];
  const delivMatches = full.match(/(?:^|\n)\s*\d+\.\s+([^\n]{8,120})/g) || [];
  for (const dm of delivMatches.slice(0, 10)) {
    const cleanD = dm.replace(/^\s*\d+\.\s+/, '').replace(/:$/, '').trim();
    if (cleanD.length >= 8 && !/^strict time filter|^be honest|^cross-verify/i.test(cleanD)) {
      explicitDeliverables.push(cleanD);
    }
  }

  return {
    coreSubject: core,
    rawPromptLength: full.length,
    isDetailedUserBrief: full.length > 260,
    explicitDeliverables,
    centralQuestion: core.includes('?') ? core : `What does verified evidence establish regarding ${core}?`,
    geographies: exp.geographies,
    timeframe,
    linguistic: exp.linguistic,
    entities: exp.entities,
    relatedConcepts: exp.relatedConcepts,
    exactPhrases: exp.exactPhrases
  };
}

export function classifyResearchTopic(query, referenceDate = new Date()) {
  const full = String(query || '').trim();
  const core = extractCoreSearchTopic(full);
  const lower = `${core} ${full.slice(0, 600)}`.toLowerCase();
  const currentYear = getCurrentYear(referenceDate);

  let domain = 'general';
  if (/\b(clat|jee|neet|upsc|exam|answer key|objection|cutoff|allotment|rank predictor|scorecard)\b/i.test(lower)) {
    domain = 'current_affairs';
  } else if (/\b(ancient|empire|century|dynasty|war|revolution|treaty|civilization|medieval|history|historical|colonial|bronze age|roman|mughal|ottoman)\b/i.test(lower)) {
    domain = 'historical';
  } else if (/\b(statute|act|section|supreme court|judgment|litigation|regulation|compliance|gdpr|constitution|legal|law|tribunal|amendment|tax|gst)\b/i.test(lower)) {
    domain = 'legal';
  } else if (/\b(quantum|protein|genome|crispr|clinical trial|physics|astrophysics|chemistry|neuroscience|biology|experiment|molecule|fusion|climate model|vaccine)\b/i.test(lower)) {
    domain = 'scientific';
  } else if (/\b(education|classroom|student|pedagogy|learning|loneliness|social isolation|society|mental health|wellbeing|epidemic|community|demographics|inequality|culture)\b/i.test(lower)) {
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

  // Adaptive lens selection from RESEARCH_LENSES_20 (never force irrelevant lenses!)
  const activeLenses = RESEARCH_LENSES_20.filter(lens => {
    if (domain === 'historical' && ['industry', 'economic', 'emerging_future'].includes(lens.key)) return false;
    if (domain === 'current_affairs' && ['theoretical', 'historical', 'technical'].includes(lens.key)) return false;
    if (lens.defaultActive) return true;
    return Array.isArray(lens.domains) && lens.domains.includes(domain);
  });

  const weightProfiles = {
    historical: { queryRelevance: 0.28, authority: 0.26, evidenceDirectness: 0.22, contentCompleteness: 0.14, researchSpecificity: 0.08, freshness: 0.02 },
    legal: { queryRelevance: 0.22, authority: 0.26, evidenceDirectness: 0.20, contentCompleteness: 0.12, researchSpecificity: 0.06, freshness: 0.14 },
    current_affairs: { queryRelevance: 0.24, authority: 0.18, evidenceDirectness: 0.18, contentCompleteness: 0.10, researchSpecificity: 0.08, freshness: 0.22 },
    scientific: { queryRelevance: 0.24, authority: 0.24, evidenceDirectness: 0.22, contentCompleteness: 0.14, researchSpecificity: 0.10, freshness: 0.06 },
    social: { queryRelevance: 0.24, authority: 0.22, evidenceDirectness: 0.22, contentCompleteness: 0.14, researchSpecificity: 0.10, freshness: 0.08 },
    technology: { queryRelevance: 0.25, authority: 0.18, evidenceDirectness: 0.20, contentCompleteness: 0.15, researchSpecificity: 0.10, freshness: 0.12 },
    business: { queryRelevance: 0.24, authority: 0.18, evidenceDirectness: 0.20, contentCompleteness: 0.14, researchSpecificity: 0.10, freshness: 0.14 },
    academic: { queryRelevance: 0.24, authority: 0.25, evidenceDirectness: 0.22, contentCompleteness: 0.15, researchSpecificity: 0.10, freshness: 0.04 },
    general: { queryRelevance: 0.25, authority: 0.20, evidenceDirectness: 0.20, contentCompleteness: 0.15, researchSpecificity: 0.10, freshness: 0.10 }
  };

  const scopeMap = decomposeTopicScope(full, referenceDate);

  return {
    domain,
    coreTopic: core,
    currentYear,
    timeframe: scopeMap.timeframe,
    entities: scopeMap.entities,
    linguistic: scopeMap.linguistic,
    relatedConcepts: scopeMap.relatedConcepts,
    geographies: scopeMap.geographies,
    scopeMap,
    activeLenses,
    activeDimensions: activeLenses, // backward-compatible alias
    weights: weightProfiles[domain] || weightProfiles.general
  };
}

/**
 * Dynamically analyzes the user's exact query intent, explicit questions,
 * compared entities, constraints, and preferred investigation process so no
 * two queries are forced into a rigid predefined framework or skeleton.
 */
export function analyzeQueryIntentProfile(rawQuery, classification = null, referenceDate = new Date()) {
  const full = String(rawQuery || '').trim();
  const lower = full.toLowerCase();
  const core = classification?.coreTopic || extractCoreSearchTopic(full);
  const currentYear = getCurrentYear(referenceDate);

  // Extract explicit user questions ending in '?'
  const directQuestions = [];
  const seenQ = new Set();
  for (const seg of full.split(/(?<=[?\n])/)) {
    const cleaned = seg.replace(/^[-*•\d.)\s]+/, '').trim();
    if (cleaned.endsWith('?') && cleaned.length >= 12 && cleaned.length <= 220) {
      const key = cleaned.toLowerCase();
      if (!seenQ.has(key)) {
        seenQ.add(key);
        directQuestions.push(cleaned);
      }
    }
  }

  // Extract compared entities ONLY from the opening prompt scope (<= 240 chars) and reject verb/preposition fragments
  const openingScope = full.split(/\r?\n/).slice(0, 2).join(' ').slice(0, 240);
  const comparedEntities = [];
  const invalidEntityRe = /^(?:of|the|a|an|in|on|for|to|by|with|from|that|this|if|whether|how|why|what|when|where|my|our|their)\b|\b(?:vs\.?|versus|flipping|withdrawing|keeping|dropping|doing|making|having|being|getting)$/i;
  const addEntity = (val) => {
    const clean = String(val || '')
      .replace(/^(?:please\s+)?(?:compare|comparing|evaluate|analyze|analyse|choose between|difference between|between|which is better:?|should i (?:use|buy|choose|pick)|is|are)\s+/i, '')
      .replace(/[?.,;:!]+$/, '')
      .trim();
    const wordCount = clean ? clean.split(/\s+/).length : 0;
    if (
      clean.length >= 2 &&
      clean.length <= 40 &&
      wordCount <= 4 &&
      !invalidEntityRe.test(clean) &&
      !comparedEntities.some(e => e.toLowerCase() === clean.toLowerCase())
    ) {
      comparedEntities.push(clean);
    }
  };
  const vsMatch = openingScope.match(/\b([A-Za-z0-9][A-Za-z0-9.+\- ]{1,34})\s+(?:vs\.?|versus)\s+([A-Za-z0-9][A-Za-z0-9.+\- ]{1,34}?)(?=\s+(?:for|in|on|with|to|vs\.?|versus)\b|[?.,;\n]|$)/i);
  if (vsMatch) {
    addEntity(vsMatch[1]);
    addEntity(vsMatch[2]);
  }
  const cmpMatch = openingScope.match(/\b(?:compare|comparing|difference between|choose between|between)\s+([A-Za-z0-9][A-Za-z0-9.+\- ]{1,34})\s+(?:and|or)\s+([A-Za-z0-9][A-Za-z0-9.+\- ]{1,34}?)(?=\s+(?:for|in|on|with|to)\b|[?.,;\n]|$)/i);
  if (cmpMatch) {
    addEntity(cmpMatch[1]);
    addEntity(cmpMatch[2]);
  }
  if (comparedEntities.length < 2) comparedEntities.length = 0;

  // Detect explicit format & analytical needs
  const wantsTable = /\b(table|matrix|comparison|compare|versus|vs\.?|side[- ]by[- ]side|breakdown|ranking|benchmark)\b/i.test(lower);
  const wantsCalculation = /\b(calculate|calculation|scorecard|marks|rank|cutoff|roi|cost|budget|pricing|formula|model|projection|estimate|probability|bayesian|ratio|margin|valuation)\b/i.test(lower);
  const wantsDecision = /\b(should i|which is better|best option|recommend|recommendation|worth it|choose|decision|pros and cons|trade[- ]?offs)\b/i.test(lower);
  const wantsHowTo = /\b(how to|step[- ]by[- ]step|architecture|implement|implementation|build|design|setup|configure|deploy|protocol|workflow)\b/i.test(lower);
  const wantsRecent = /\b(latest|recent|current|today|new|update|updates|trend|trends|forecast|outlook)\b/i.test(lower) || new RegExp(`\\b(${currentYear}|${currentYear + 1})\\b`).test(lower);

  const domain = classification?.domain || 'general';
  let intentType = 'exploratory_synthesis';
  let intentLabel = 'Comprehensive Research Synthesis';
  let reportBlueprintHint = 'Lead with a direct, authoritative answer to the user query, followed by organic evidence-backed sections tailored strictly to the topic.';

  if (comparedEntities.length >= 2 || (wantsDecision && /\b(vs\.?|versus|compare|alternative|option)\b/i.test(lower))) {
    intentType = 'comparative_decision';
    intentLabel = 'Comparative Decision Analysis';
    reportBlueprintHint = 'Open with a direct verdict answering which option fits best and under what conditions, followed by a structured comparison table, dimension-by-dimension evidence, and clear trade-offs.';
  } else if (wantsCalculation) {
    intentType = 'quantitative_analytical';
    intentLabel = 'Quantitative & Analytical Investigation';
    reportBlueprintHint = 'Lead with the core numerical/analytical answer, present verified data tables and explicit calculations, distinguish user-supplied premises from verified external benchmarks, and note key sensitivities.';
  } else if (wantsHowTo || domain === 'technology') {
    intentType = 'technical_blueprint';
    intentLabel = 'Technical & Implementation Analysis';
    reportBlueprintHint = 'Start with a direct architectural or technical answer, then cover core mechanisms, real-world benchmarks or trade-offs, and documented failure modes or edge cases.';
  } else if (domain === 'legal') {
    intentType = 'regulatory_legal';
    intentLabel = 'Regulatory & Legal Analysis';
    reportBlueprintHint = 'Lead with the direct legal/regulatory conclusion for the relevant jurisdiction, cite governing statutes, rules, or decisions, and highlight compliance obligations, exceptions, and open legal ambiguities.';
  } else if (/\b(why|cause|causes|driver|drivers|impact of|effect of|consequence|mechanism|explain)\b/i.test(lower)) {
    intentType = 'causal_investigative';
    intentLabel = 'Causal & Empirical Investigation';
    reportBlueprintHint = 'Open with a clear, direct explanation of the primary causes or mechanisms, weigh the strength of empirical evidence across competing explanations, and surface counter-evidence or unresolved debates.';
  } else if (wantsRecent || domain === 'current_affairs') {
    intentType = 'current_intelligence';
    intentLabel = 'Current Intelligence Briefing';
    reportBlueprintHint = 'Lead with the latest verified status and key developments with explicit dates, separate confirmed facts from projections or commentary, and highlight what remains in flux.';
  } else if (domain === 'historical') {
    intentType = 'historical_contextual';
    intentLabel = 'Historical & Archival Analysis';
    reportBlueprintHint = 'Answer the central historical question directly, trace key turning points with primary and scholarly sources, and note historiographical debates or archival limits.';
  }

  // Adaptive preferred lenses prioritized for THIS query (without forcing irrelevant boilerplate lenses)
  const priorityLensMap = {
    comparative_decision: ['comparative', 'quantitative', 'economic', 'risks', 'counter_evidence', 'case_studies', 'industry', 'emerging_future'],
    quantitative_analytical: ['quantitative', 'official', 'empirical_experiments', 'comparative', 'economic', 'counter_evidence', 'risks', 'emerging_future'],
    technical_blueprint: ['technical', 'mechanisms', 'comparative', 'industry', 'case_studies', 'risks', 'counter_evidence', 'emerging_future'],
    regulatory_legal: ['regulatory', 'official', 'case_studies', 'geographic_demographic', 'risks', 'counter_evidence', 'emerging_future'],
    causal_investigative: ['mechanisms', 'empirical_experiments', 'academic', 'systematic_reviews', 'quantitative', 'counter_evidence', 'risks', 'case_studies'],
    current_intelligence: ['official', 'emerging_future', 'quantitative', 'regulatory', 'case_studies', 'counter_evidence', 'risks', 'comparative'],
    historical_contextual: ['historical', 'official', 'academic', 'mechanisms', 'geographic_demographic', 'counter_evidence', 'definition_scope'],
    exploratory_synthesis: ['definition_scope', 'mechanisms', 'quantitative', 'official', 'comparative', 'case_studies', 'counter_evidence', 'risks', 'emerging_future']
  };

  return {
    intentType,
    intentLabel,
    coreTopic: core,
    directQuestions: directQuestions.slice(0, 6),
    explicitDeliverables: (classification?.scopeMap?.explicitDeliverables || []).slice(0, 6),
    comparedEntities: comparedEntities.slice(0, 4),
    needsComparisonTable: wantsTable || comparedEntities.length >= 2,
    needsQuantitativeData: wantsCalculation || wantsTable,
    needsDecisionRecommendation: wantsDecision,
    wantsRecent,
    priorityLensKeys: priorityLensMap[intentType] || priorityLensMap.exploratory_synthesis,
    reportBlueprintHint
  };
}

/**
 * Generates LIVE, query-adaptive search presets dynamically from the user's
 * actual query, entities, direct questions, and intent profile — rather than
 * relying solely on static predefined academic templates.
 */
export function buildLiveQueryPresets(rawQuery, classification = null, intentProfile = null, referenceDate = new Date()) {
  const full = String(rawQuery || '').trim();
  const cls = classification || classifyResearchTopic(full, referenceDate);
  const profile = intentProfile || analyzeQueryIntentProfile(full, cls, referenceDate);
  const core = cls.coreTopic || extractCoreSearchTopic(full);
  const yr = getCurrentYear(referenceDate);
  const recentTag = cls.timeframe === 'historical' ? '' : String(yr);
  const geo = (cls.geographies && cls.geographies[0] && cls.geographies[0] !== 'Global') ? cls.geographies[0] : '';

  const presets = [];
  const flatQueries = [];
  const seen = new Set();

  const cleanSearchPhrase = (text, maxWords = 10) => {
    const cleaned = preserveQuerySyntax(
      String(text || '')
        .replace(/^(please\s+)?(tell me|explain|compare|analyze|analyse|what is|what are|how does|how do|why is|why are|can you|could you|should i|give me|find|research)\s+/i, '')
        .replace(/[?!]+$/g, '')
    );
    return cleaned.split(/\s+/).slice(0, maxWords).join(' ').trim();
  };

  const pushPreset = (presetId, label, rationale, queryClass, category, queries, wave = 1, priority = 'high') => {
    const accepted = [];
    for (const raw of queries) {
      const q = preserveQuerySyntax(raw);
      const key = q.toLowerCase();
      if (!q || q.length < 6 || seen.has(key)) continue;
      seen.add(key);
      accepted.push(q);
      flatQueries.push({
        exact_query: q,
        search_string: q,
        query_class: queryClass,
        category,
        category_label: label,
        objective: rationale,
        research_objective: rationale,
        preset_id: presetId,
        preset_label: label,
        preset_source: 'live_adaptive',
        wave,
        discovery_wave: wave,
        priority,
        priority_score: scoreQueryPriority({
          relevance: 0.96,
          gapImportance: priority === 'high' ? 0.94 : 0.78,
          authorityNeed: queryClass === 'evidence_discovery' ? 0.94 : 0.84,
          novelty: 0.90,
          uncertaintyReduction: queryClass === 'critical' ? 0.94 : 0.84
        })
      });
    }
    if (accepted.length) {
      presets.push({
        preset_id: presetId,
        label,
        rationale,
        query_class: queryClass,
        source: 'live_adaptive',
        queries: accepted
      });
    }
  };

  // Preset 1: Direct User Question & Deliverable Queries (skip personal scorecard/data rows!)
  const isPersonalDataLine = (s) => {
    const txt = String(s || '');
    if (/\b(\d+\s*correct|\d+\s*wrong|\d+\s*unattempted|q\d+\s*[–-]\s*\d+|my\s+(score|marks|rank|category|percentile|domicile|scorecard))\b/i.test(txt)) return true;
    const digitRatio = (txt.replace(/[^0-9/]/g, '').length) / Math.max(1, txt.length);
    return digitRatio > 0.22;
  };
  const userAskQueries = [];
  for (const dq of (profile.directQuestions || []).slice(0, 3)) {
    if (isPersonalDataLine(dq)) continue;
    const phrase = cleanSearchPhrase(dq, 10);
    if (phrase.length >= 6) userAskQueries.push(recentTag ? `${phrase} ${recentTag}` : phrase);
  }
  for (const deliv of (profile.explicitDeliverables || []).slice(0, 3)) {
    if (isPersonalDataLine(deliv)) continue;
    const phrase = cleanSearchPhrase(deliv, 9);
    if (phrase.length >= 6) {
      const needsCore = !phrase.toLowerCase().includes(core.toLowerCase().split(' ')[0] || '');
      userAskQueries.push(needsCore ? `${core.split(' ').slice(0, 5).join(' ')} ${phrase}` : phrase);
    }
  }
  if (userAskQueries.length) {
    pushPreset(
      'LP01',
      'Direct User Question Targeting',
      'Targeted directly at the explicit questions and deliverables in the user query.',
      'investigative',
      'mechanisms',
      userAskQueries,
      1,
      'high'
    );
  }

  // Preset 2: Live Comparative Decision Presets (when comparing entities)
  if ((profile.comparedEntities || []).length >= 2) {
    const [e1, e2] = profile.comparedEntities;
    pushPreset(
      'LP02',
      `${e1} vs ${e2} Head-to-Head`,
      `Direct head-to-head benchmarks, pricing, and real-world trade-offs between ${e1} and ${e2}.`,
      'comparative',
      'comparative',
      [
        `"${e1}" vs "${e2}" comparison ${recentTag}`.trim(),
        `"${e1}" vs "${e2}" benchmark performance ${recentTag}`.trim(),
        `"${e1}" limitations drawbacks vs "${e2}"`,
        `"${e2}" limitations drawbacks vs "${e1}"`
      ],
      1,
      'high'
    );
  }

  // Preset 3: Intent-Tailored Authoritative Evidence Preset
  if (profile.intentType === 'quantitative_analytical') {
    pushPreset(
      'LP03',
      'Primary Data & Quantitative Benchmarks',
      'Fetches official figures, datasets, cutoffs, pricing, or empirical metrics needed for quantitative analysis.',
      'evidence_discovery',
      'quantitative',
      [
        `${core} official data figures ${recentTag}`.trim(),
        `${core} statistics benchmark analysis ${geo} ${recentTag}`.trim(),
        `${core} methodology official report ${recentTag}`.trim()
      ],
      1,
      'high'
    );
  } else if (profile.intentType === 'technical_blueprint') {
    pushPreset(
      'LP03',
      'Architecture, Benchmarks & Production Patterns',
      'Retrieves engineering documentation, real-world benchmarks, and production architecture trade-offs.',
      'investigative',
      'technical',
      [
        `${core} architecture documentation guide ${recentTag}`.trim(),
        `${core} production benchmarks latency scale ${recentTag}`.trim(),
        `${core} engineering trade-offs best practices`
      ],
      1,
      'high'
    );
  } else if (profile.intentType === 'regulatory_legal') {
    pushPreset(
      'LP03',
      'Governing Statutes, Rulings & Compliance',
      'Targets primary legal texts, regulatory guidance, and binding judicial or agency decisions.',
      'evidence_discovery',
      'regulatory',
      [
        `${core} official statute regulation text ${geo}`.trim(),
        `${core} compliance guidance ruling ${geo} ${recentTag}`.trim(),
        `${core} enforcement exceptions legal analysis ${recentTag}`.trim()
      ],
      1,
      'high'
    );
  } else if (profile.intentType === 'current_intelligence') {
    pushPreset(
      'LP03',
      'Latest Verified Developments & Official Releases',
      'Focuses on the most recent primary announcements, updates, and verified reporting.',
      'evidence_discovery',
      'emerging_future',
      [
        `${core} latest update official announcement ${recentTag}`.trim(),
        `${core} ${geo} recent developments report ${recentTag}`.trim(),
        `${core} verified facts timeline ${recentTag}`.trim()
      ],
      1,
      'high'
    );
  } else if (profile.intentType === 'historical_contextual') {
    pushPreset(
      'LP03',
      'Primary Archival & Scholarly Sources',
      'Retrieves primary historical records, chronological turning points, and peer-reviewed historiography.',
      'evidence_discovery',
      'historical',
      [
        `${core} primary source historical record`,
        `${core} historians consensus analysis`,
        `${core} causes consequences timeline`
      ],
      1,
      'high'
    );
  } else {
    pushPreset(
      'LP03',
      'Primary Evidence & Core Findings',
      'Retrieves authoritative reports, empirical studies, and direct evidence on the core topic.',
      'evidence_discovery',
      'official',
      [
        `${core} official report evidence ${recentTag}`.trim(),
        `${core} empirical study findings ${geo} ${recentTag}`.trim(),
        `${core} key factors analysis ${recentTag}`.trim()
      ],
      1,
      'high'
    );
  }

  // Preset 4: Dedicated Counter-Evidence & Risk Verification (always adaptive to topic)
  pushPreset(
    'LP04',
    'Counter-Evidence, Risks & Limitations',
    'Actively tests for contradicting evidence, documented failure modes, and methodological caveats.',
    'critical',
    'counter_evidence',
    [
      `${core} limitations criticisms drawbacks ${recentTag}`.trim(),
      `${core} counterarguments disputed evidence risks`
    ],
    2,
    'high'
  );

  return { presets, flatQueries };
}

/**
 * Generates adaptive 8-20 subquestions with STABLE lens-to-subquestion mapping
 * (fixes v10 bug where dimensions 13-16 were dumped into SQ01!).
 */
export function buildAdaptiveSubquestions(query, classification) {
  const core = classification?.coreTopic || extractCoreSearchTopic(query);
  const intentProfile = analyzeQueryIntentProfile(query, classification);
  const deliverables = classification?.scopeMap?.explicitDeliverables || [];
  const rawActiveLenses = classification?.activeLenses || RESEARCH_LENSES_20.slice(0, 10);

  // Order lenses dynamically by relevance to this query's intent profile
  const priorityOrder = new Map((intentProfile.priorityLensKeys || []).map((k, idx) => [k, idx]));
  const activeLenses = [...rawActiveLenses].sort((a, b) => {
    const pa = priorityOrder.has(a.key) ? priorityOrder.get(a.key) : 99;
    const pb = priorityOrder.has(b.key) ? priorityOrder.get(b.key) : 99;
    return pa - pb;
  });

  const subquestions = [];
  const lensToSqMap = {};

  // First, honor explicit direct questions & deliverables from the user's prompt (excluding personal scorecard/data rows)
  const isPersonalRow = (s) => (
    /\b\d+\s*(?:correct|wrong|unattempted|skipped|marks|%|seats)\b/i.test(String(s || '')) ||
    /^\s*(?:Q\d+|GK|Logical|English|Quantitative|Legal|Wrong|Unattempted|Notable|Exam Date|Question Booklet|Category|Verified Provisional)\b/i.test(String(s || '')) ||
    /\d+\s*\/\s*\d+/.test(String(s || ''))
  );
  const userPriorities = [
    ...(intentProfile.directQuestions || []),
    ...deliverables
  ]
    .filter(v => v && !isPersonalRow(v))
    .filter((v, i, arr) => arr.findIndex(x => x.toLowerCase() === v.toLowerCase()) === i);

  for (let i = 0; i < userPriorities.length && subquestions.length < 4; i++) {
    const id = `SQ${String(subquestions.length + 1).padStart(2, '0')}`;
    subquestions.push({
      id,
      lensKey: 'user_deliverable',
      question: userPriorities[i],
      keywords: tokenizeQuery(userPriorities[i]).slice(0, 6).join(' '),
      expectedEvidence: 'user_requested_deliverable',
      priority: 'high'
    });
  }

  // Next, add ONLY minimal intent-aligned lenses (capped tightly so user deliverables dominate instead of rigid generic lenses)
  const targetMaxSq = subquestions.length >= 3 ? 7 : 8;
  for (const lens of activeLenses) {
    if (subquestions.length >= targetMaxSq) break;
    // Skip generic regulatory/case-study filler when the prompt is not legal/policy and already has user-defined deliverables
    if (subquestions.length >= 2 && (lens.key === 'regulatory' || lens.key === 'case_studies') && classification?.domain !== 'legal' && classification?.domain !== 'policy') {
      continue;
    }
    const id = `SQ${String(subquestions.length + 1).padStart(2, '0')}`;
    subquestions.push({
      id,
      lensKey: lens.key,
      question: `${lens.label}: ${lens.objective} regarding ${core}`,
      keywords: `${lens.label.toLowerCase()} ${lens.objective.split(' ').slice(0, 4).join(' ')}`,
      expectedEvidence: lens.expectedEvidence,
      priority: lens.wave <= 2 ? 'high' : 'medium'
    });
    lensToSqMap[lens.key] = id;
  }

  // Ensure every active lens has a stable mapped subquestion ID
  for (const lens of activeLenses) {
    if (!lensToSqMap[lens.key]) {
      const sameClassSq = subquestions.find(sq => {
        const l = RESEARCH_LENSES_20.find(x => x.key === sq.lensKey);
        return l && l.queryClass === lens.queryClass;
      });
      lensToSqMap[lens.key] = sameClassSq ? sameClassSq.id : subquestions[subquestions.length - 1].id;
    }
  }

  return { subquestions, lensToSqMap };
}

// ============================================================================
// 3. QUERY INTELLIGENCE 4.0 — CLASS QUOTAS, P(q), Y(q) & VALIDATOR/CRITIC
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
    .slice(0, 220);
}

export function scoreQueryPriority({ relevance = 0.7, gapImportance = 0.6, authorityNeed = 0.6, novelty = 0.7, uncertaintyReduction = 0.6 } = {}) {
  const clamp = (v) => Math.max(0, Math.min(1, Number(v) || 0));
  return Number((0.30 * clamp(relevance) + 0.25 * clamp(gapImportance) + 0.20 * clamp(authorityNeed) + 0.15 * clamp(novelty) + 0.10 * clamp(uncertaintyReduction)).toFixed(4));
}

/**
 * Exact Oracle 11.0 Query Yield Analyser:
 * Y(q) = new_relevant_unique_sources / valid_results_returned
 */
export function computeQueryYield(qObj) {
  const valid = Number(qObj?.valid_urls || 0);
  if (valid <= 0) return 0;
  const newRel = Number(qObj?.new_relevant_unique_sources ?? qObj?.new_unique_sources ?? 0);
  return Number(Math.max(0, Math.min(1, newRel / valid)).toFixed(4));
}

/**
 * Mathematically enforceable 6-class query quota allocation (Section 3F).
 */
export function allocateClassQuotas(totalQueries = 28) {
  const t = Math.max(6, Number(totalQueries) || 28);
  const ratios = {
    foundational: 0.12,
    investigative: 0.25,
    evidence_discovery: 0.25,
    comparative: 0.14,
    critical: 0.14,
    discovery_expansion: 0.10
  };
  const quotas = {};
  let sum = 0;
  for (const cls of QUERY_CLASSES_6) {
    const q = Math.max(1, Math.floor(t * (ratios[cls.key] || 0.15)));
    quotas[cls.key] = q;
    sum += q;
  }
  const order = ['evidence_discovery', 'investigative', 'critical', 'comparative', 'foundational', 'discovery_expansion'];
  let idx = 0;
  while (sum < t) {
    quotas[order[idx % order.length]]++;
    sum++;
    idx++;
  }
  return quotas;
}

function buildFormulationsForLens(lensKey, coreTopic, classification, referenceDate) {
  const yr = getCurrentYear(referenceDate);
  const prevYr = yr - 1;
  const recentSpan = classification.timeframe === 'historical' ? '' : `${prevYr} ${yr}`;
  const relTerm = classification.relatedConcepts?.[0]?.term || '';
  const geo0 = classification.geographies?.[0] || 'international';

  const matrix = {
    definition_scope: [
      `${coreTopic} definition scope conceptual boundaries`,
      `${coreTopic} core framework overview taxonomy`,
      `${coreTopic} formal classification key concepts`
    ],
    terminology: [
      relTerm ? `"${relTerm}" ${coreTopic} conceptual distinction` : `${coreTopic} terminology alternative names glossary`,
      `${coreTopic} key concepts definitions comparison`,
      `${coreTopic} scholarly vocabulary taxonomy`
    ],
    historical: [
      `${coreTopic} historical origins milestones timeline`,
      `${coreTopic} evolution long-term historical trend`,
      `${coreTopic} archival record turning points`
    ],
    theoretical: [
      `${coreTopic} theoretical foundations models framework`,
      `${coreTopic} conceptual theory scholarly debate`,
      `${coreTopic} underlying principles model`
    ],
    mechanisms: [
      `${coreTopic} underlying mechanisms causes outcomes`,
      `${coreTopic} how it works process evaluation`,
      `${coreTopic} causal pathways empirical mechanism`
    ],
    technical: [
      `${coreTopic} technical architecture implementation system`,
      `${coreTopic} engineering benchmarks evaluation methodology`,
      `${coreTopic} specifications design trade-offs`
    ],
    academic: [
      `${coreTopic} peer-reviewed empirical study findings`,
      `${coreTopic} longitudinal research methodology results`,
      `${coreTopic} university research paper analysis`
    ],
    systematic_reviews: [
      `${coreTopic} systematic literature review meta-analysis`,
      `${coreTopic} umbrella review evidence synthesis`,
      `${coreTopic} replication studies consensus`
    ],
    empirical_experiments: [
      `${coreTopic} randomized controlled trial experimental outcomes`,
      `${coreTopic} empirical evaluation sample size effect size`,
      `${coreTopic} field experiment measured impact`
    ],
    quantitative: [
      `${coreTopic} statistics survey methodology dataset`,
      `${coreTopic} quantitative data metrics benchmarks ${recentSpan}`.trim(),
      `${coreTopic} prevalence numbers official figures`
    ],
    official: [
      `${coreTopic} official report government agency publication`,
      `${coreTopic} institutional whitepaper official guidelines`,
      `${coreTopic} primary source official record`
    ],
    industry: [
      `${coreTopic} enterprise deployment industry adoption`,
      `${coreTopic} production implementation outcomes survey`,
      `${coreTopic} operational integration case report`
    ],
    case_studies: [
      `${coreTopic} real-world case studies field outcomes`,
      `${coreTopic} practical implementation lessons learned`,
      `${coreTopic} applied program evaluation results`
    ],
    economic: [
      `${coreTopic} economic impact costs return on investment`,
      `${coreTopic} financial analysis pricing budget`,
      `${coreTopic} macroeconomic cost accessibility`
    ],
    geographic_demographic: [
      `${coreTopic} ${geo0} international regional comparison`,
      `${coreTopic} demographic differences population breakdown`,
      `${coreTopic} cross-country comparative outcomes`
    ],
    comparative: [
      `${coreTopic} comparison alternatives competing approaches`,
      `${coreTopic} versus benchmark evaluation trade-offs`,
      `${coreTopic} comparative effectiveness analysis`
    ],
    risks: [
      `${coreTopic} risks failure modes unintended consequences`,
      `${coreTopic} bias safety vulnerabilities documented incidents`,
      `${coreTopic} reliability limitations empirical evidence`
    ],
    counter_evidence: [
      `${coreTopic} negative findings contradicting evidence criticism`,
      `${coreTopic} disputed claims methodological flaws skepticism`,
      `${coreTopic} null results opposing study rebuttal`
    ],
    regulatory: [
      `${coreTopic} regulations governance policy compliance ${recentSpan}`.trim(),
      `${coreTopic} legal framework rules enforcement`,
      `${coreTopic} official guidelines standards`
    ],
    emerging_future: [
      `${coreTopic} latest developments updates ${yr}`.trim(),
      `${coreTopic} open research gaps emerging directions`,
      `${coreTopic} recent findings trajectory ${recentSpan}`.trim()
    ]
  };

  const base = matrix[lensKey] || [`${coreTopic} ${lensKey} evidence analysis`];
  return [
    ...base,
    `${coreTopic} ${lensKey} primary document original data`,
    `${coreTopic} ${lensKey} independent evaluation ${geo0}`.trim()
  ];
}

export function buildDeterministicQueryBank(userQuery, classification, targetCount = 28, referenceDate = new Date()) {
  // CRITICAL FIX: ALWAYS use distilled coreTopic (<= 90 chars), NEVER dump a 4,000-char prompt into Arix Search!
  const coreTopic = classification?.coreTopic || extractCoreSearchTopic(userQuery);
  const { subquestions, lensToSqMap } = buildAdaptiveSubquestions(userQuery, classification);
  const lenses = classification?.activeLenses?.length ? classification.activeLenses : RESEARCH_LENSES_20.slice(0, 12);

  const perLens = new Map();
  for (const lens of lenses) {
    perLens.set(lens.key, buildFormulationsForLens(lens.key, coreTopic, classification, referenceDate));
  }

  const intentProfile = analyzeQueryIntentProfile(userQuery, classification, referenceDate);
  const livePresetBundle = buildLiveQueryPresets(userQuery, classification, intentProfile, referenceDate);
  const rawBank = [...(livePresetBundle.flatQueries || [])];
  const makeQuery = (lens, qStr, tierIdx) => {
    const isCritical = lens.queryClass === 'critical';
    const pScore = scoreQueryPriority({
      relevance: tierIdx === 0 ? 0.92 : Math.max(0.64, 0.86 - tierIdx * 0.07),
      gapImportance: tierIdx === 0 ? 0.90 : 0.68,
      authorityNeed: lens.queryClass === 'evidence_discovery' ? 0.92 : (isCritical ? 0.84 : 0.70),
      novelty: Math.max(0.55, 0.88 - tierIdx * 0.09),
      uncertaintyReduction: isCritical ? 0.92 : 0.74
    });
    const sqId = lensToSqMap[lens.key] || subquestions[0]?.id || 'SQ01';
    return {
      query_id: '',
      research_dimension: lens.key,
      category: lens.key,
      category_label: lens.label,
      query_class: lens.queryClass,
      search_string: preserveQuerySyntax(qStr),
      exact_query: preserveQuerySyntax(qStr),
      research_objective: lens.objective,
      objective: lens.objective,
      target_subquestion: sqId,
      subquestion_id: sqId,
      expected_evidence_type: lens.expectedEvidence,
      geography: (classification?.geographies || ['Global'])[0],
      timeframe: classification?.timeframe || String(getCurrentYear(referenceDate)),
      priority: tierIdx === 0 ? 'high' : (tierIdx === 1 ? 'medium' : 'low'),
      priority_score: pScore,
      discovery_wave: lens.wave || 2,
      wave: lens.wave || 2,
      expected_information_gain: pScore,
      status: 'pending',
      execution_status: 'pending',
      results_returned: 0,
      valid_urls: 0,
      sources_discovered: 0,
      new_unique_sources: 0,
      new_relevant_unique_sources: 0,
      duplicates: 0,
      query_yield: 0,
      execution_time_ms: 0,
      failure_reason: null
    };
  };

  // Round-robin across all active lenses (6 tiers deep so exhaustive 56+ reaches full target cleanly)
  for (let tier = 0; tier < 5; tier++) {
    for (const lens of lenses) {
      const list = perLens.get(lens.key) || [];
      if (list[tier]) rawBank.push(makeQuery(lens, list[tier], tier));
    }
  }

  // Add Level 2 Conceptual Expansion queries
  for (const rel of (classification?.relatedConcepts || [])) {
    rawBank.push(makeQuery(
      RESEARCH_LENSES_20[6], // academic
      `"${rel.term}" ${coreTopic.split(' ').slice(0, 5).join(' ')} empirical evidence`,
      1
    ));
  }

  return validateAndCriticQueryBank(rawBank, classification, targetCount, {
    userQuery: coreTopic,
    subquestions,
    lensToSqMap,
    referenceDate
  });
}

export function validateAndCriticQueryBank(rawQueries, classification, maxQueries = 56, { userQuery = '', subquestions = [], lensToSqMap = {}, referenceDate = new Date(), enforceQuotas = true } = {}) {
  const coreTopic = classification?.coreTopic || extractCoreSearchTopic(userQuery);
  const validSqIds = new Set((subquestions || []).map(sq => sq.id));
  const accepted = [];
  const rejected = [];
  const acceptedTokens = [];

  const isCounterClass = (cat, qClass) => cat === 'counter_evidence' || cat === 'risks' || cat === 'critical' || qClass === 'critical';

  const normalizeOne = (q) => {
    const exact = preserveQuerySyntax(q?.exact_query || q?.search_string || q?.query || (typeof q === 'string' ? q : ''));
    if (!exact || exact.length < 3) return null;
    const cat = String(q?.research_dimension || q?.category || 'definition_scope').toLowerCase();
    const lens = RESEARCH_LENSES_20.find(d => d.key === cat) || RESEARCH_LENSES_20[0];
    const qClass = QUERY_CLASSES_6.some(c => c.key === q?.query_class) ? q.query_class : lens.queryClass;

    // STABLE LENS-TO-SUBQUESTION MAPPING (fixes v10 SQ01 overflow bug!)
    const rawSq = String(q?.target_subquestion || q?.subquestion_id || '');
    const mappedSq = (rawSq && (!validSqIds.size || validSqIds.has(rawSq)))
      ? rawSq
      : (lensToSqMap[lens.key] || (subquestions.find(sq => sq.lensKey === lens.key)?.id) || subquestions[0]?.id || `SQ${String(lens.id).padStart(2, '0')}`);

    const wave = Number(q?.discovery_wave || q?.wave) >= 1 && Number(q?.discovery_wave || q?.wave) <= 6
      ? Number(q?.discovery_wave || q?.wave)
      : (lens.wave || 2);
    const prio = ['high', 'medium', 'low'].includes(q?.priority) ? q.priority : 'medium';
    const pScore = typeof q?.priority_score === 'number'
      ? q.priority_score
      : scoreQueryPriority({
          relevance: prio === 'high' ? 0.90 : prio === 'medium' ? 0.76 : 0.64,
          gapImportance: prio === 'high' ? 0.86 : 0.66,
          authorityNeed: qClass === 'evidence_discovery' ? 0.90 : 0.72,
          novelty: wave >= 5 ? 0.90 : 0.75,
          uncertaintyReduction: isCounterClass(lens.key, qClass) ? 0.92 : 0.70
        });

    return {
      query_id: '',
      research_dimension: lens.key,
      category: lens.key,
      category_label: lens.label,
      query_class: qClass,
      search_string: exact,
      exact_query: exact,
      research_objective: String(q?.research_objective || q?.objective || lens.objective),
      objective: String(q?.research_objective || q?.objective || lens.objective),
      preset_id: q?.preset_id || null,
      preset_label: q?.preset_label || null,
      preset_source: q?.preset_source || 'adaptive_lens',
      target_subquestion: mappedSq,
      subquestion_id: mappedSq,
      expected_evidence_type: String(q?.expected_evidence_type || lens.expectedEvidence),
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
      new_relevant_unique_sources: 0,
      duplicates: 0,
      query_yield: 0,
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
      // NEVER reject a counter-evidence / critical query due to overlap with supporting queries!
      if (isCounterClass(normObj.category, normObj.query_class) !== isCounterClass(existing.category, existing.query_class)) {
        continue;
      }
      const sim = jaccardSimilarity(toks, acceptedTokens[i]);
      const strictSame = enforceQuotas ? 0.80 : 0.72;
      const strictGlobal = enforceQuotas ? 0.92 : 0.82;
      if ((existing.category === normObj.category && sim >= strictSame) || sim >= strictGlobal) {
        rejected.push({ exact_query: normObj.exact_query, reason: 'cosmetic_duplicate', similarity: Number(sim.toFixed(2)) });
        return false;
      }
    }
    accepted.push(normObj);
    acceptedTokens.push(toks);
    return true;
  };

  const normalizedPool = (Array.isArray(rawQueries) ? rawQueries : []).map(normalizeOne).filter(Boolean);

  const activeLenses = classification?.activeLenses || classification?.activeDimensions || [];

  // When enforceQuotas is false (pure prompt-adaptive mode), NEVER inject rigid 20-lens boilerplate or force 6-class quotas.
  if (enforceQuotas) {
    // Pass 1: Reserved Lens Quota — guarantee 1 query per active lens
    for (const lens of activeLenses.slice(0, maxQueries)) {
      const candidate = normalizedPool.find(q => q.category === lens.key);
      if (candidate) {
        tryAccept(candidate);
      } else if (coreTopic) {
        const fallbacks = buildFormulationsForLens(lens.key, coreTopic, classification || {}, referenceDate);
        if (fallbacks[0]) {
          tryAccept(normalizeOne({
            category: lens.key,
            query_class: lens.queryClass,
            objective: lens.objective,
            priority: 'high',
            wave: lens.wave,
            exact_query: fallbacks[0]
          }));
        }
      }
    }

    // Pass 2: Enforce 6-Class Quotas before filling general slots
    const classQuotas = allocateClassQuotas(maxQueries);
    for (const cls of QUERY_CLASSES_6) {
      const need = classQuotas[cls.key] || 1;
      const clsCandidates = normalizedPool.filter(q => q.query_class === cls.key).sort((a, b) => b.priority_score - a.priority_score);
      for (const cand of clsCandidates) {
        if (accepted.length >= maxQueries) break;
        const curClassCount = accepted.filter(a => a.query_class === cls.key).length;
        if (curClassCount >= need) break;
        tryAccept(cand);
      }
    }
  }

  // Pass 3: Fill remaining slots up to maxQueries ordered by priority_score
  for (const cand of normalizedPool.sort((a, b) => b.priority_score - a.priority_score)) {
    if (accepted.length >= maxQueries) break;
    tryAccept(cand);
  }

  accepted.sort((a, b) => (a.wave - b.wave) || (b.priority_score - a.priority_score));
  accepted.forEach((q, idx) => { q.query_id = `Q${String(idx + 1).padStart(3, '0')}`; });

  const coveredLenses = new Set(accepted.map(q => q.category));
  const missingDimensions = activeLenses.filter(d => !coveredLenses.has(d.key)).map(d => d.key);

  const classDistribution = {};
  for (const cls of QUERY_CLASSES_6) {
    classDistribution[cls.key] = accepted.filter(q => q.query_class === cls.key).length;
  }

  return { queries: accepted, rejected, missingDimensions, classDistribution };
}

// ============================================================================
// 4. SSRF-SAFE URL VALIDATOR, CANONICALIZER, FAVICON & JUNK/NSFW GATE
// ============================================================================
const TRACKING_PARAMS = new Set([
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id',
  'fbclid', 'gclid', 'dclid', 'msclkid', 'mc_cid', 'mc_eid', 'ref', 'ref_src', 'igshid', 'si',
  'mtm_source', 'mtm_medium', 'mtm_campaign', 'mtm_content'
]);

const BLOCKED_JUNK_DOMAINS = /(?:^|\.)(pornhub\.com|pornhub\.xxx|xvideos\.com|xnxx\.com|theporndude\.com|onlyfans\.com|status\.brave\.app|talk\.brave\.com|account\.brave\.com)$/i;
const BLOCKED_FOOTER_PATHS = /^\/(wallet|firewall-vpn|playlist|brave-rewards|brave-news|brave-ads|terms-of-use|transparency|download|search\/api)\b/i;

export function isSafeExternalUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
  if (parsed.username || parsed.password) return false;
  const host = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (!host || host === 'localhost' || host === 'localhost.localdomain' || host === 'metadata' || host === 'metadata.google.internal' || host === 'instance-data' || host === '0.0.0.0' || host === '::1' || host === '[::1]' || host === '[::]' || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.localhost')) {
    return false;
  }
  // Reject alternative numeric/octal/hex IPv4 encodings (e.g. 2130706433, 0x7f000001, 0177.0.0.1)
  if (/^(?:0x[0-9a-f]+|\d+)$/i.test(host)) return false;
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const parts = [Number(ipv4[1]), Number(ipv4[2]), Number(ipv4[3]), Number(ipv4[4])];
    if (parts.some((n) => n > 255)) return false;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT 100.64.0.0/10
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
  }
  if (host.includes(':')) {
    const bare = host.replace(/^\[|\]$/g, '').replace(/\.+$/, '');
    if (bare === '::' || bare === '::1' || /^(?:0*:){1,7}0*1$/i.test(bare) || /^(?:0*:){1,7}0*$/i.test(bare)) return false;
    if (/^(?:fe[89abcdef][0-9a-f]:|2002:|0*100:|fc|fd|ff|::ffff:|64:ff9b:)/i.test(bare) || /^::[0-9a-f]{1,4}:[0-9a-f]{1,4}$/i.test(bare)) return false;
  }
  return true;
}

/**
 * Filters out NSFW spam, search-engine footer links (like brave.com/wallet),
 * and zero-relevance off-topic noise BEFORE polluting the Source Registry.
 */
export function isRelevantCleanResult(raw, coreTopic = '', facetQuery = '') {
  const url = String(raw?.url || raw?.link || '').trim();
  if (!isSafeExternalUrl(url)) return false;
  let parsed;
  try { parsed = new URL(url); } catch { return false; }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

  if (BLOCKED_JUNK_DOMAINS.test(host)) return false;
  if (host === 'brave.com' && BLOCKED_FOOTER_PATHS.test(parsed.pathname)) return false;
  if (host === 'hackerone.com' && /^\/brave\b/i.test(parsed.pathname)) return false;

  // Check topical relevance against coreTopic + facetQuery (prevents random Tokyo/Seattle/Pizza/Lyrics fallback pollution!)
  const targetTokens = new Set([
    ...tokenizeQuery(coreTopic),
    ...tokenizeQuery(facetQuery)
  ]);
  if (targetTokens.size >= 2) {
    const resTokens = tokenizeQuery(`${raw?.title || ''} ${raw?.snippet || ''} ${parsed.pathname.replace(/[-_/]/g, ' ')}`);
    let hits = 0;
    for (const t of resTokens) if (targetTokens.has(t)) hits++;
    if (hits === 0) return false;
  }
  return true;
}

export function canonicalizeUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    u.hash = '';
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, '');
    for (const key of Array.from(u.searchParams.keys())) {
      if (TRACKING_PARAMS.has(key.toLowerCase()) || key.toLowerCase().startsWith('utm_') || key.toLowerCase().startsWith('mtm_')) {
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
// 5. SOURCE INTELLIGENCE 4.0 — SEPARATED CREDIBILITY / RELEVANCE / INDEPENDENCE
//    / BREADTH, 9-TIER DOC CLASSIFICATION & STABLE-ID REHYDRATION
// ============================================================================
export function classifyDocumentEvidenceType(url, title = '', snippet = '', fullText = '') {
  const host = hostnameOf(url);
  const path = (() => { try { return new URL(url).pathname.toLowerCase(); } catch { return ''; } })();
  const text = `${title} ${snippet} ${(fullText || '').slice(0, 2500)}`.toLowerCase();

  if (/\b(prnewswire|businesswire|globenewswire|einpresswire|newswire)\b/.test(host) ||
      /\b(press release|syndicated from|originally published by|republished with permission|wire report)\b/i.test(text)) {
    return { documentType: 'syndicated_article', sourceType: 'aggregator', isPrimary: false };
  }

  if (/\/(opinion|op-ed|commentary|editorial|blog|perspectives|viewpoint)\b/.test(path) ||
      /\b(opinion:|op-ed|commentary|editorial:|my view|columnist|blog post)\b/i.test(`${title} ${snippet}`)) {
    return { documentType: 'opinion_commentary', sourceType: 'analysis', isPrimary: false };
  }

  const isOfficialDomain = /\.(gov|gov\.in|gov\.uk|europa\.eu|un\.org|who\.int|oecd\.org|imf\.org|worldbank\.org|census\.gov|cdc\.gov|nih\.gov|rbi\.org\.in|mospi\.gov\.in|consortiumofnlus\.ac\.in)\b/.test(host);
  if (isOfficialDomain) {
    if (/\b(dataset|statistical|census|survey data|table \d|microdata|time series|indicator|database|prevalence rate|download csv|xls)\b/i.test(text)) {
      return { documentType: 'official_statistical_dataset', sourceType: 'official', isPrimary: true };
    }
    if (/\b(statute|act of|section \d|gazette|judgment|court order|official report|annual report|white paper|parliamentary|filing|regulation|directive|treaty|resolution|notification|provisional answer key)\b/i.test(text)) {
      return { documentType: 'original_government_record', sourceType: 'official', isPrimary: true };
    }
    return { documentType: 'official_explanatory_publication', sourceType: 'official', isPrimary: false };
  }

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

  if (/\b(docs\.|developer\.|github\.com|rfc-editor\.org|w3\.org|ietf\.org|iso\.org|nist\.gov)\b/.test(host)) {
    const isSpec = /\b(rfc|specification|standard|benchmark|release notes|documentation|api reference)\b/i.test(text);
    return { documentType: isSpec ? 'original_government_record' : 'official_explanatory_publication', sourceType: 'technical_doc', isPrimary: isSpec };
  }

  if (/\b(reuters\.com|apnews\.com|bloomberg\.com|ft\.com|economist\.com|bbc\.com|bbc\.co\.uk|nytimes\.com|wsj\.com|theguardian\.com|thehindu\.com|indianexpress\.com|propublica\.org|scroll\.in)\b/.test(host)) {
    return { documentType: 'independent_investigative_reporting', sourceType: 'journalism', isPrimary: false };
  }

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
 * Oracle 11.0 Source Scoring — Strictly separates:
 *   1. credibilityScore (NEVER inflated by repeated discovery!)
 *   2. relevanceScore (calibrated against individual subquestion requirements)
 *   3. independenceScore
 *   4. discoveryBreadth (tracked independently as discoverability signal)
 */
export function scoreSourceCandidate(source, query, classification, { facetQueries = [], referenceDate = new Date(), uncoveredSubquestionIds = new Set() } = {}) {
  const currentYear = getCurrentYear(referenceDate);
  const coreTopic = classification?.coreTopic || extractCoreSearchTopic(query);
  const weights = classification?.weights || {
    queryRelevance: 0.25, authority: 0.20, evidenceDirectness: 0.20,
    contentCompleteness: 0.15, researchSpecificity: 0.10, freshness: 0.10
  };
  const sToks = tokenizeQuery(`${source.title || ''} ${source.snippet || ''} ${(source.fullText || '').slice(0, 1800)}`);
  const sSet = new Set(sToks);

  const calcOverlap = (targetText) => {
    const tToks = tokenizeQuery(targetText);
    if (!tToks.length) return 0.3;
    let ov = 0;
    for (const t of tToks) if (sSet.has(t)) ov++;
    return ov / tToks.length;
  };

  // 1. Relevance (0-100) — NO repeated-discovery inflation!
  let bestRel = calcOverlap(coreTopic);
  for (const fq of (facetQueries || [])) {
    const r = calcOverlap(fq);
    if (r > bestRel) bestRel = r;
  }
  const queryRelevance = Math.min(100, Math.round(bestRel * 100));

  // 2. Credibility / Authority (0-100) — strictly document/publisher credibility
  const docClass = source.documentType
    ? { documentType: source.documentType, sourceType: source.sourceType, isPrimary: source.isPrimary }
    : classifyDocumentEvidenceType(source.canonicalUrl || source.originalUrl, source.title, source.snippet, source.fullText);

  const authByDocType = {
    original_government_record: 95,
    official_statistical_dataset: 96,
    original_experimental_study: 94,
    systematic_review: 90,
    secondary_academic_analysis: 76,
    official_explanatory_publication: 80,
    independent_investigative_reporting: 78,
    opinion_commentary: 46,
    syndicated_article: 34
  };
  const authority = authByDocType[docClass.documentType] || 60;

  // 3. Evidence Directness (0-100)
  const textSample = `${source.title || ''} ${source.snippet || ''} ${(source.fullText || '').slice(0, 2200)}`;
  const hasNumbers = /\b\d+(?:\.\d+)?%|\$\d+|\bn\s*=\s*\d+|\btable\b|\bdataset\b|\bbenchmark\b|\bsample\b/i.test(textSample);
  const evidenceDirectness = Math.min(100, (docClass.isPrimary ? 82 : 52) + (hasNumbers ? 16 : 0));

  // 4. Content Completeness (0-100)
  const textLen = (source.fullText || '').length;
  const contentCompleteness =
    source.extractionStatus === 'full' && textLen >= 1800 ? 96 :
    source.extractionStatus === 'partial' && textLen >= 400 ? 72 :
    source.extractionStatus === 'snippet_only' ? 36 :
    (source.snippet && source.snippet.length > 100 ? 48 : 24);

  // 5. Research Specificity (0-100)
  const researchSpecificity = Math.min(100, 48 + Math.min(36, sSet.size / 3) + (hasNumbers ? 16 : 0));

  // 6. Dynamic Freshness (0-100)
  let freshness = 55;
  const dateStr = source.publishedDate || '';
  const yrMatch = String(dateStr).match(/\b(19\d{2}|20\d{2})\b/) || `${source.title || ''} ${source.snippet || ''}`.match(/\b(20\d{2})\b/);
  if (yrMatch) {
    const age = currentYear - Number(yrMatch[1]);
    if (age <= 0) freshness = 98;
    else if (age === 1) freshness = 88;
    else if (age === 2) freshness = 76;
    else if (age <= 4) freshness = 60;
    else freshness = 38;
  }

  // Separate explicit attributes (v11 requirement)
  const credibilityScore = Math.round(authority * 0.60 + evidenceDirectness * 0.40);
  const independenceScore = source.syndicatedFromId ? 20 : 100;
  const discoveryBreadth = (source.discoveredByQueries || []).length;

  let infoGain = 45;
  if (docClass.isPrimary) infoGain += 22;
  if (hasNumbers) infoGain += 12;
  if ((source.discoveredDimensions || []).some(d => d === 'counter_evidence' || d === 'risks')) infoGain += 14;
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
    credibilityScore,
    relevanceScore: queryRelevance,
    independenceScore,
    discoveryBreadth,
    informationGain,
    breakdown: { queryRelevance, authority, evidenceDirectness, contentCompleteness, researchSpecificity, freshness }
  };
}

export class SourceRegistry {
  constructor(query, classification, { referenceDate = new Date(), maxDiscoveryPool = 4000 } = {}) {
    this.query = query;
    this.coreTopic = classification?.coreTopic || extractCoreSearchTopic(query);
    this.classification = classification;
    this.referenceDate = referenceDate;
    this.maxDiscoveryPool = maxDiscoveryPool;
    this.byCanonical = new Map();
    this.byId = new Map();
    this.rawResultCount = 0;
    this.filteredJunkCount = 0;
    this.nextSeq = 1;
  }

  _allocateId() {
    let id;
    do {
      id = `S${String(this.nextSeq++).padStart(3, '0')}`;
    } while (this.byId.has(id));
    return id;
  }

  rehydrateFromDossier(previousDossier, documentStore = null) {
    const oldToNewIdMap = {};
    if (!previousDossier || !Array.isArray(previousDossier.sources)) return oldToNewIdMap;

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

      // Prefer complete stored document from DocumentStore when available!
      const storedDoc = documentStore && typeof documentStore.get === 'function' ? documentStore.get(prev.contentHash || canonical) : null;
      const fullText = String(storedDoc?.fullText || prev.fullText || '');
      const chunks = Array.isArray(storedDoc?.chunks) && storedDoc.chunks.length
        ? storedDoc.chunks.map(ch => ({ ...ch, source_id: assignedId }))
        : (Array.isArray(prev.chunks) && prev.chunks.length
            ? prev.chunks.map(ch => ({ ...ch, source_id: assignedId }))
            : (fullText ? chunkDocumentContent(assignedId, fullText, { isSnippetOnly: prev.extractionStatus === 'snippet_only' }) : []));

      const docClass = classifyDocumentEvidenceType(canonical, prev.title, prev.snippet, fullText);
      const entry = {
        source_id: assignedId,
        originalUrl: url,
        canonicalUrl: canonical,
        domain: hostnameOf(canonical),
        favicon: prev.favicon || faviconUrlFor(canonical),
        title: String(prev.title || hostnameOf(canonical)).slice(0, 240),
        snippet: String(prev.snippet || '').slice(0, 600),
        publishedDate: String(prev.publishedDate || ''),
        searchRank: Number(prev.searchRank || 0),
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
      entry.score = scoreSourceCandidate(entry, this.coreTopic, this.classification, {
        facetQueries: entry.facetQueries,
        referenceDate: this.referenceDate
      });
      this.byCanonical.set(canonical, entry);
      this.byId.set(assignedId, entry);
    }

    return oldToNewIdMap;
  }

  addSearchResult(raw, queryId, wave = 1, { dimension = '', subquestionId = '', facetQuery = '', searchRank = 0, skipRelevanceGate = false } = {}) {
    this.rawResultCount++;
    const originalUrl = String(raw?.url || raw?.link || '').trim();
    if (!isSafeExternalUrl(originalUrl)) return null;
    if (!skipRelevanceGate && !isRelevantCleanResult(raw, this.coreTopic, facetQuery)) {
      this.filteredJunkCount++;
      return null;
    }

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
      existing.score = scoreSourceCandidate(existing, this.coreTopic, this.classification, {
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
      searchRank: Number(searchRank || 0),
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
    entry.score = scoreSourceCandidate(entry, this.coreTopic, this.classification, {
      facetQueries: entry.facetQueries,
      referenceDate: this.referenceDate
    });
    this.byCanonical.set(canonicalUrl, entry);
    this.byId.set(sourceId, entry);
    return { entry, isNew: true };
  }

  getAll() { return Array.from(this.byCanonical.values()); }
  getDiscoveryPool() { return this.getAll(); }
  getExtractionPool() { return this.getAll().filter(s => s.extractionStatus === 'full' || s.extractionStatus === 'partial'); }
  getEvidencePool(claims = []) {
    const usedIds = new Set();
    for (const c of (claims || [])) {
      for (const e of (c.evidence || [])) if (e?.source_id) usedIds.add(e.source_id);
      for (const ce of (c.contradicting_evidence || [])) if (ce?.source_id) usedIds.add(ce.source_id);
    }
    return this.getAll().filter(s => usedIds.has(s.source_id));
  }
  getById(sourceId) { return this.byId.get(sourceId) || null; }

  selectForExtraction(limit = 60, { uncoveredSubquestionIds = new Set() } = {}) {
    const pending = this.getAll()
      .filter(s => s.extractionStatus === 'pending')
      .map(s => {
        s.score = scoreSourceCandidate(s, this.coreTopic, this.classification, {
          facetQueries: s.facetQueries,
          referenceDate: this.referenceDate,
          uncoveredSubquestionIds
        });
        return s;
      })
      .sort((a, b) => (b.score.total * 0.70 + b.score.informationGain * 0.30) - (a.score.total * 0.70 + a.score.informationGain * 0.30));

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

    // Pass 1: Source-type & lens diversity quotas
    const activeLenses = (this.classification?.activeLenses || []).map(d => d.key);
    for (const lensKey of activeLenses) {
      let taken = 0;
      for (const s of pending) {
        if (selected.length >= limit || taken >= 2) break;
        if ((s.discoveredDimensions || []).includes(lensKey) && canTake(s)) {
          take(s);
          taken++;
        }
      }
    }

    // Pass 2: Fill remaining slots by quality + information gain
    for (const s of pending) {
      if (selected.length >= limit) break;
      if (canTake(s)) take(s);
    }
    return selected;
  }

  detectSourceDependencies() {
    const all = this.getAll().sort((a, b) => {
      if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
      return (b.score?.credibilityScore || 0) - (a.score?.credibilityScore || 0);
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
        if (root.contentHash && cand.contentHash && root.contentHash === cand.contentHash) signals.push('identical_content_hash');
        const candToks = tokenCache.get(cand.source_id) || [];
        const sim = (rootToks.length >= 10 && candToks.length >= 10) ? jaccardSimilarity(rootToks, candToks) : 0;
        if (sim >= 0.72) signals.push(`text_similarity_${sim.toFixed(2)}`);

        const candDois = doiCache.get(cand.source_id) || new Set();
        for (const d of rootDois) if (candDois.has(d) && sim >= 0.35) { signals.push('shared_doi_reference'); break; }

        const candText = `${cand.title} ${cand.snippet} ${(cand.fullText || '').slice(0, 1200)}`.toLowerCase();
        const rootBrand = root.domain.split('.')[0];
        if (rootBrand.length >= 4 && new RegExp(`(originally published by|according to|republished from|via|source:)\\s+${rootBrand}`, 'i').test(candText) && sim >= 0.35) {
          signals.push('explicit_attribution');
        }
        if (cand.documentType === 'syndicated_article' && sim >= 0.45) signals.push('press_release_syndication');

        if (signals.length > 0) {
          cand.syndicatedFromId = root.source_id;
          cand.independentRootId = root.source_id;
          cand.dependenceSignals = signals;
          if (!root.dependentChildren.includes(cand.source_id)) root.dependentChildren.push(cand.source_id);
        }
      }
    }
  }
}

// ============================================================================
// 6. DOCUMENT INTELLIGENCE 4.0 — LARGE-DOC CHUNKING (250k/200 CHUNKS) &
//    INDEPENDENT SUBQUESTION-SPECIFIC HYBRID RETRIEVAL
// ============================================================================
export function chunkDocumentContent(sourceId, fullText, { isSnippetOnly = false, extractionVersion = 'oracle-11.0', pageNumbers = null } = {}) {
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
    const foundAt = clean.indexOf(txt, Math.max(0, searchCursor - 64));
    const offsetStart = foundAt !== -1 ? foundAt : Math.max(0, clean.indexOf(txt.slice(0, 80)));
    const offsetEnd = offsetStart + txt.length;
    if (foundAt !== -1) searchCursor = offsetEnd;

    chunks.push({
      chunk_id: `${sourceId}_CH${String(chunks.length + 1).padStart(3, '0')}`,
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
    if ((buffer.length + para.length) > 1500 && buffer.length > 260) {
      flush();
    }
    buffer += (buffer ? '\n\n' : '') + para;
    paraIdx++;
    if (chunks.length >= 200) break;
  }
  flush();
  return chunks;
}

export function retrieveRelevantChunksForSubquestion(source, subquestionText, topK = 3) {
  const chunks = Array.isArray(source?.chunks) ? source.chunks : [];
  if (!chunks.length) return [];
  const qToks = tokenizeQuery(subquestionText);
  const qSet = new Set(qToks);

  const scored = chunks.map((ch, idx) => {
    const chToks = tokenizeQuery(`${ch.section_heading || ''} ${ch.text || ''}`);
    const tfMap = new Map();
    for (const t of chToks) tfMap.set(t, (tfMap.get(t) || 0) + 1);

    // BM25-style saturated term frequency score
    let bm25 = 0;
    const lenNorm = Math.max(1, chToks.length / 120);
    for (const qt of qSet) {
      const tf = tfMap.get(qt) || 0;
      if (tf > 0) bm25 += (tf * 2.2) / (tf + 1.2 * lenNorm);
    }
    const rel = qSet.size ? bm25 / qSet.size : 0.1;
    const hasStats = /\b\d+(?:\.\d+)?%|\bn\s*=\s*\d+|\$\d+|₹\d+|\btable\b|\bresults?\b|\blimitations?\b/i.test(ch.text) ? 0.14 : 0;
    const headingBonus = /\b(result|finding|method|data|statistic|limit|discussion|conclusion|criticism|objection|cutoff|rank)\b/i.test(ch.section_heading || '') ? 0.16 : 0;
    return { chunk: ch, score: rel + hasStats + headingBonus + (idx === 0 ? 0.03 : 0) };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK).map(item => item.chunk);
}

/**
 * Independent Subquestion-Specific Document Retrieval (Critical v11 Fix!):
 * Never collapses all subquestions into one blob. Retrieves best chunks
 * independently for EACH subquestion across the entire document.
 */
export function retrieveChunksPerSubquestion(sourcesOrSource, subquestions = [], topKPerSq = 3) {
  const sourceList = Array.isArray(sourcesOrSource) ? sourcesOrSource : (sourcesOrSource ? [sourcesOrSource] : []);
  const result = {};
  for (const sq of (subquestions || [])) {
    const focus = `${sq.question || ''} ${sq.keywords || ''}`.trim();
    const collected = [];
    for (const src of sourceList) {
      const hits = retrieveRelevantChunksForSubquestion(src, focus, topKPerSq);
      for (const ch of hits) {
        collected.push({ ...ch, source_id: ch.source_id || src.source_id });
      }
    }
    collected.sort((a, b) => (b._score || 0) - (a._score || 0));
    result[sq.id] = collected.slice(0, Math.max(topKPerSq, Math.min(8, topKPerSq * 2)));
  }
  return result;
}

export function extractDocumentReferences(source, fallbackSourceId = '') {
  const text = typeof source === 'string' ? source : String(source?.fullText || '');
  const srcId = typeof source === 'string' ? fallbackSourceId : (source?.source_id || fallbackSourceId);
  if (text.length < 150) return [];
  const refs = [];
  const seen = new Set();

  const addRef = (type, label, searchQuery) => {
    const key = label.toLowerCase().trim();
    if (!key || key.length < 6 || seen.has(key)) return;
    // Reject navigation junk like "Rank List Sample Papers Notification NLUs Study"
    if (/\b(sample papers|login|sign up|privacy policy|terms of use|cookie|subscribe|newsletter)\b/i.test(label)) return;
    seen.add(key);
    refs.push({ type, label: label.slice(0, 140), searchQuery: preserveQuerySyntax(searchQuery), foundInSourceId: srcId });
  };

  const dois = text.match(/\b10\.\d{4,9}\/[-._;()/:A-Za-z0-9]{4,60}\b/g) || [];
  for (const d of dois.slice(0, 6)) addRef('doi', d, `"${d}"`);

  const namedReports = text.match(/\b(?:[A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+){1,4})\s+(?:Report|Survey|Advisory|Study|Index|Dataset|Census|Act|Commission|Meta-Analysis|Guidelines)\b/g) || [];
  for (const rep of namedReports.slice(0, 8)) addRef('report', rep, `"${rep}" findings`);

  const authorYear = text.match(/\b([A-Z][a-zA-Z-]{2,20}(?:\s+et\s+al\.)?)\s*\((19\d{2}|20\d{2})\)/g) || [];
  for (const ay of authorYear.slice(0, 6)) addRef('paper', ay, `${ay} study findings`);

  return refs.slice(0, 14);
}

// ============================================================================
// 7. EVIDENCE INTELLIGENCE 4.0 — 4 STRICT MATCH TYPES, ATOMIC CLAIMS &
//    QUALIFIER-AWARE CLAIM MERGING
// ============================================================================
function normalizeForMatch(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\p{L}\p{N}\s%$₹.,-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strict 4-Tier Passage Verification (Critical v11 Fix!):
 *   1. 'exact'            (isVerifiedQuote: true)  — COMPLETE verbatim passage inside source
 *   2. 'normalized_exact' (isVerifiedQuote: true)  — COMPLETE normalized passage inside source (NO 48-char prefix shortcut!)
 *   3. 'semantic_support' (isVerifiedQuote: false) — paraphrased meaning supported by >= 72% token containment
 *   4. 'unverified'       (isVerifiedQuote: false) — cannot be confirmed
 */
export function verifyPassageAgainstSource(passage, source) {
  const rawPassage = String(passage || '').trim();
  if (!rawPassage || !source) {
    return { verified: false, isVerifiedQuote: false, matchType: 'unverified', chunk_id: null, section: null, offset_start: null, offset_end: null };
  }

  const normP = normalizeForMatch(rawPassage);
  if (normP.length < 12) {
    return { verified: false, isVerifiedQuote: false, matchType: 'unverified', chunk_id: null, section: null, offset_start: null, offset_end: null };
  }

  const chunks = Array.isArray(source.chunks) && source.chunks.length
    ? source.chunks
    : [{ chunk_id: `${source.source_id}_CH001`, section_heading: 'Main', offset_start: 0, offset_end: (source.fullText || source.snippet || '').length, text: source.fullText || source.snippet || '' }];

  // Tier 1: COMPLETE exact verbatim match
  for (const ch of chunks) {
    const idx = String(ch.text || '').indexOf(rawPassage);
    if (idx !== -1) {
      return {
        verified: true,
        isVerifiedQuote: true,
        matchType: 'exact',
        chunk_id: ch.chunk_id,
        section: ch.section_heading || ch.section || 'Main',
        offset_start: (ch.offset_start || 0) + idx,
        offset_end: (ch.offset_start || 0) + idx + rawPassage.length
      };
    }
  }

  // Tier 2: COMPLETE normalized exact match (requires ENTIRE normalized passage, NEVER just a 48-char prefix!)
  for (const ch of chunks) {
    const normCh = normalizeForMatch(ch.text);
    if (normCh.includes(normP)) {
      return {
        verified: true,
        isVerifiedQuote: true,
        matchType: 'normalized_exact',
        chunk_id: ch.chunk_id,
        section: ch.section_heading || ch.section || 'Main',
        offset_start: ch.offset_start ?? 0,
        offset_end: ch.offset_end ?? (ch.text || '').length
      };
    }
  }

  // Tier 3: Semantic support (paraphrased evidence — NEVER labeled as a verified direct quotation!)
  const pToks = tokenizeQuery(rawPassage);
  if (pToks.length >= 5) {
    for (const ch of chunks) {
      const chSet = new Set(tokenizeQuery(ch.text));
      let hits = 0;
      for (const t of pToks) if (chSet.has(t)) hits++;
      if (hits / pToks.length >= 0.72) {
        return {
          verified: true,
          isVerifiedQuote: false,
          matchType: 'semantic_support',
          chunk_id: ch.chunk_id,
          section: ch.section_heading || ch.section || 'Main',
          offset_start: ch.offset_start ?? 0,
          offset_end: ch.offset_end ?? (ch.text || '').length
        };
      }
    }
  }

  // Tier 4: Unverified
  return { verified: false, isVerifiedQuote: false, matchType: 'unverified', chunk_id: null, section: null, offset_start: null, offset_end: null };
}

export function evaluateClaimStatus(claim, registry) {
  const supporting = Array.isArray(claim?.evidence)
    ? claim.evidence.filter(e => e.relationship !== 'contradicts' && e.matchType !== 'unverified' && e.verified !== false)
    : [];
  const contradicting = Array.isArray(claim?.contradicting_evidence)
    ? claim.contradicting_evidence.filter(e => e.matchType !== 'unverified' && e.verified !== false)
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

export function explainClaimConfidence(claim, registry) {
  const supporting = (claim.evidence || []).filter(e => e.verified !== false && e.matchType !== 'unverified');
  const contradicting = (claim.contradicting_evidence || []).filter(e => e.verified !== false && e.matchType !== 'unverified');
  if (!supporting.length) return { level: 'low', reason: 'No verified supporting passages attached.' };

  const roots = new Set();
  let hasPrimary = false;
  let exactQuotes = 0;
  for (const ev of supporting) {
    const src = registry ? registry.getById(ev.source_id) : null;
    roots.add(src ? src.independentRootId : ev.source_id);
    if (src?.isPrimary) hasPrimary = true;
    if (ev.isVerifiedQuote) exactQuotes++;
  }

  const reasons = [];
  reasons.push(`${roots.size} independent source(s)`);
  if (hasPrimary) reasons.push('includes primary evidence');
  if (exactQuotes > 0) reasons.push(`${exactQuotes} exact verified quote(s)`);
  if (contradicting.length > 0) reasons.push(`${contradicting.length} contradicting passage(s)`);

  const level = contradicting.length > 0 ? 'medium'
    : (roots.size >= 2 && (hasPrimary || exactQuotes > 0)) ? 'high'
    : (hasPrimary || roots.size >= 2) ? 'medium' : 'low';

  return { level, reason: reasons.join(' · ') };
}

function qualifiersConflict(a, b) {
  const fields = ['population', 'geography', 'timeframe', 'unit', 'method'];
  for (const f of fields) {
    const va = String(a?.qualifiers?.[f] ?? a?.[f] ?? '').trim().toLowerCase();
    const vb = String(b?.qualifiers?.[f] ?? b?.[f] ?? '').trim().toLowerCase();
    if (va && vb && va !== vb && !va.includes(vb) && !vb.includes(va)) {
      return true;
    }
  }
  return false;
}

/**
 * Qualifier-Aware Semantic Claim Merging (Oracle 11.0):
 * Merges evidence into existing claims ONLY when proposition AND qualifiers
 * (population, geography, timeframe, unit, method) are compatible!
 * Returns { claims, newPassagesAdded } so the Stopping Controller measures real evidence gain!
 */
export function mergeStructuredClaims(existingClaims = [], incomingClaims = [], registry = null) {
  let newPassagesAdded = 0;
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
        newPassagesAdded++;
      }
    }
  };

  for (const inc of (incomingClaims || [])) {
    const incToks = tokenizeQuery(inc.claim);
    let matchIdx = -1;
    let bestSim = 0;

    for (let i = 0; i < merged.length; i++) {
      // Never merge claims with conflicting population/timeframe/geography/unit/method!
      if (qualifiersConflict(merged[i], inc)) continue;

      if (merged[i].claim.toLowerCase() === inc.claim.toLowerCase()) {
        matchIdx = i;
        bestSim = 1;
        break;
      }
      const sim = jaccardSimilarity(incToks, tokenizeQuery(merged[i].claim));
      if (sim >= 0.65 && sim > bestSim) {
        bestSim = sim;
        matchIdx = i;
      }
    }

    if (matchIdx !== -1) {
      const target = merged[matchIdx];
      appendUniqueEvidence(target.evidence, inc.evidence);
      appendUniqueEvidence(target.contradicting_evidence, inc.contradicting_evidence);
      if (inc.importance === 'high') target.importance = 'high';
      target.source_ids = Array.from(new Set([
        ...target.evidence.map(e => e.source_id),
        ...target.contradicting_evidence.map(e => e.source_id)
      ]));
      target.status = evaluateClaimStatus(target, registry);
      const conf = explainClaimConfidence(target, registry);
      target.confidence = conf.level;
      target.confidence_reason = conf.reason;
    } else {
      const evs = Array.isArray(inc.evidence) ? inc.evidence.map(e => ({ ...e, addedAt: e.addedAt || new Date().toISOString() })) : [];
      const cons = Array.isArray(inc.contradicting_evidence) ? inc.contradicting_evidence.map(e => ({ ...e, addedAt: e.addedAt || new Date().toISOString() })) : [];
      newPassagesAdded += evs.length + cons.length;
      const nextClaim = {
        claim_id: inc.claim_id || '',
        claim: inc.claim,
        subquestion_id: inc.subquestion_id || inc.research_question || 'SQ01',
        research_question: inc.research_question || inc.subquestion_id || 'SQ01',
        subject: inc.subject || '',
        predicate: inc.predicate || '',
        object: inc.object || '',
        population: inc.population || '',
        timeframe: inc.timeframe || '',
        geography: inc.geography || '',
        value: inc.value || '',
        unit: inc.unit || '',
        method: inc.method || '',
        limitations: inc.limitations || '',
        importance: inc.importance || 'medium',
        evidence: evs,
        contradicting_evidence: cons,
        source_ids: Array.from(new Set([...evs.map(e => e.source_id), ...cons.map(e => e.source_id)]))
      };
      nextClaim.status = evaluateClaimStatus(nextClaim, registry);
      const conf = explainClaimConfidence(nextClaim, registry);
      nextClaim.confidence = conf.level;
      nextClaim.confidence_reason = conf.reason;
      merged.push(nextClaim);
    }
  }

  const usedIds = new Set();
  let seq = 1;
  for (const c of merged) {
    if (!c.claim_id || usedIds.has(c.claim_id)) {
      while (usedIds.has(`C${String(seq).padStart(3, '0')}`)) seq++;
      c.claim_id = `C${String(seq++).padStart(3, '0')}`;
    }
    usedIds.add(c.claim_id);
  }

  // Attach non-enumerable telemetry so both array callers and v11 callers work seamlessly
  merged.newPassagesAdded = newPassagesAdded;
  return merged;
}

export function remapClaimSourceIds(claims = [], oldToNewIdMap = {}) {
  if (!oldToNewIdMap || !Object.keys(oldToNewIdMap).length) return claims;
  return claims.map(c => ({
    ...c,
    evidence: (c.evidence || []).map(e => ({ ...e, source_id: oldToNewIdMap[e.source_id] || e.source_id })),
    contradicting_evidence: (c.contradicting_evidence || []).map(e => ({ ...e, source_id: oldToNewIdMap[e.source_id] || e.source_id })),
    source_ids: (c.source_ids || []).map(id => oldToNewIdMap[id] || id)
  }));
}

export function buildEvidenceGraph({ query = '', subquestions = [], sources = [], claims = [], gaps = [], entities = [] }) {
  const nodes = [{ id: 'RQ_ROOT', type: 'research_question', label: extractCoreSearchTopic(query) }];
  const edges = [];

  for (const sq of subquestions) {
    nodes.push({ id: sq.id, type: 'research_question', label: sq.question });
    edges.push({ from: sq.id, to: 'RQ_ROOT', relation: 'subquestion_of' });
  }
  for (const s of sources) {
    nodes.push({ id: s.source_id, type: 'source', label: s.title, domain: s.domain, documentType: s.documentType, extractionStatus: s.extractionStatus });
  }
  let pSeq = 1, confSeq = 1;
  for (const c of claims) {
    nodes.push({ id: c.claim_id, type: 'claim', label: c.claim, status: c.status, confidence: c.confidence });
    if (c.research_question) edges.push({ from: c.claim_id, to: c.research_question, relation: 'addresses' });
    for (const ev of (c.evidence || [])) {
      const pid = ev.chunk_id || `P${String(pSeq++).padStart(3, '0')}`;
      nodes.push({ id: pid, type: 'passage', label: String(ev.passage || '').slice(0, 140), source_id: ev.source_id, matchType: ev.matchType || 'semantic_support', isVerifiedQuote: Boolean(ev.isVerifiedQuote) });
      edges.push({ from: pid, to: c.claim_id, relation: ev.relationship || 'supports' });
      edges.push({ from: pid, to: ev.source_id, relation: 'extracted_from' });
    }
    if ((c.contradicting_evidence || []).length > 0) {
      const cid = `CONF${String(confSeq++).padStart(2, '0')}`;
      nodes.push({ id: cid, type: 'conflict', label: `Competing evidence on ${c.claim_id}` });
      edges.push({ from: cid, to: c.claim_id, relation: 'challenges' });
      for (const ce of c.contradicting_evidence) edges.push({ from: ce.source_id, to: cid, relation: 'contradicts' });
    }
  }
  for (let i = 0; i < (entities || []).length; i++) nodes.push({ id: `ENT${String(i + 1).padStart(2, '0')}`, type: 'entity', label: String(entities[i]) });
  for (let i = 0; i < (gaps || []).length; i++) {
    const gid = `GAP${String(i + 1).padStart(2, '0')}`;
    nodes.push({ id: gid, type: 'research_gap', label: gaps[i].description, gapType: gaps[i].type });
    if (gaps[i].subquestion_id) edges.push({ from: gid, to: gaps[i].subquestion_id, relation: 'missing_for' });
  }
  return { nodeCount: nodes.length, edgeCount: edges.length, nodes, edges };
}

// ============================================================================
// 8. AUTONOMOUS RESEARCH CONTROLLER 4.0 — MARGINAL IMPROVEMENT STOPPING
// ============================================================================
export function buildEvidenceCoverageMatrix({ subquestions = [], claims = [], sources = [] }) {
  const sourceById = new Map(sources.map(s => [s.source_id, s]));
  return subquestions.map(sq => {
    const sqClaims = claims.filter(c => (c.subquestion_id || c.research_question) === sq.id);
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
      nextAction = contestedClaims.length ? 'Investigate competing findings' : 'Adequately covered';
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

export function detectResearchGaps({ claims = [], subquestions = [], sources = [], executedQueries = [], userQuery = '', discoveredEntities = [], discoveredReferences = [] }) {
  const coreTopic = extractCoreSearchTopic(userQuery);
  const gaps = [];
  const executedLower = new Set(executedQueries.map(q => String(q.exact_query || '').toLowerCase()));
  const matrix = buildEvidenceCoverageMatrix({ subquestions, claims, sources });

  const pushGap = (gap) => {
    const qLower = String(gap.suggested_query || '').toLowerCase();
    if (qLower && executedLower.has(qLower)) return;
    gaps.push(gap);
  };

  for (const row of matrix) {
    if (row.condition === 'missing' || row.condition === 'weak') {
      const sqObj = subquestions.find(s => s.id === row.subquestion_id);
      pushGap({
        trigger: 1,
        type: 'uncovered_subquestion',
        subquestion_id: row.subquestion_id,
        description: `${row.condition === 'missing' ? 'Missing' : 'Weak'} evidence for ${row.question}`,
        suggested_query: preserveQuerySyntax(`${coreTopic} ${sqObj?.keywords || row.question.slice(0, 50)} data study`)
      });
    }
  }

  for (const c of claims) {
    if (c.importance === 'high' && (c.status === 'unresolved' || c.status === 'partially_supported')) {
      pushGap({
        trigger: 2,
        type: 'weak_claim',
        claim_id: c.claim_id,
        subquestion_id: c.research_question,
        description: `High-importance finding needs independent corroboration: ${c.claim.slice(0, 95)}`,
        suggested_query: preserveQuerySyntax(`${coreTopic.split(' ').slice(0, 4).join(' ')} ${c.claim.split(' ').slice(0, 7).join(' ')} verification`)
      });
    }
  }

  for (const ent of (discoveredEntities || []).slice(0, 4)) {
    const cleanEnt = String(ent || '').trim();
    if (cleanEnt.length > 3 && !/^(conduct|report|rules|deliverables|strict|my)$/i.test(cleanEnt)) {
      pushGap({
        trigger: 3,
        type: 'discovered_entity',
        description: `Investigate discovered entity: ${cleanEnt}`,
        suggested_query: preserveQuerySyntax(`"${cleanEnt}" ${coreTopic.split(' ').slice(0, 4).join(' ')}`)
      });
    }
  }

  for (const ref of (discoveredReferences || []).slice(0, 6)) {
    pushGap({
      trigger: 4,
      type: 'referenced_study',
      description: `Trace cited ${ref.type} referenced in ${ref.foundInSourceId}: ${ref.label}`,
      suggested_query: ref.searchQuery
    });
  }

  const contested = claims.filter(c => c.status === 'contested');
  for (const c of contested.slice(0, 2)) {
    pushGap({
      trigger: 5,
      type: 'conflicting_evidence',
      claim_id: c.claim_id,
      subquestion_id: c.research_question,
      description: `Resolve competing findings on: ${c.claim.slice(0, 90)}`,
      suggested_query: preserveQuerySyntax(`${coreTopic.split(' ').slice(0, 4).join(' ')} ${c.claim.split(' ').slice(0, 6).join(' ')} analysis`)
    });
  }
  if (!contested.length && !claims.some(c => (c.contradicting_evidence || []).length > 0) && sources.length >= 4) {
    pushGap({
      trigger: 5,
      type: 'missing_counterarguments',
      description: 'No verified counterarguments or contradicting findings captured yet',
      suggested_query: preserveQuerySyntax(`${coreTopic} limitations criticism contradicting evidence`)
    });
  }

  const statClaimsWithoutPrimary = claims.filter(c => /\d+%|\b\d+(?:\.\d+)?\s*(million|billion|thousand)\b/i.test(c.claim) && c.status !== 'primary_supported' && c.status !== 'corroborated');
  for (const sc of statClaimsWithoutPrimary.slice(0, 2)) {
    pushGap({
      trigger: 6,
      type: 'untraced_statistic',
      claim_id: sc.claim_id,
      description: `Trace original statistical source for: ${sc.claim.slice(0, 85)}`,
      suggested_query: preserveQuerySyntax(`${coreTopic.split(' ').slice(0, 4).join(' ')} ${sc.claim.split(' ').slice(0, 6).join(' ')} official dataset`)
    });
  }

  const extracted = sources.filter(s => s.extractionStatus === 'full' || s.extractionStatus === 'partial');
  const primaryExtracted = extracted.filter(s => s.isPrimary);
  if (extracted.length >= 5 && primaryExtracted.length / extracted.length < 0.20) {
    pushGap({
      trigger: 8,
      type: 'secondary_overreliance',
      description: `Primary source share is low (${primaryExtracted.length}/${extracted.length} extracted docs)`,
      suggested_query: preserveQuerySyntax(`${coreTopic} official report dataset original study`)
    });
  }

  return gaps.slice(0, 20);
}

/**
 * Marginal Research Improvement Stopping Controller (Critical v11 Fix!):
 * Never stops just because newClaimsAdded === 0 if existing claims gained
 * new verified passages, corroborations, contradictions, or full extractions!
 */
export function shouldStopResearch({
  round,
  maxRounds,
  gaps = [],
  duplicateRatio = 0,
  remainingMs = 0,
  minTimeForRoundMs = 8000,
  newClaimsAdded = 0,
  newEvidencePassages = 0,
  newFullExtractions = 0,
  newlyAnsweredSubquestions = 0
}) {
  if (round >= maxRounds) return { stop: true, reason: 'max_rounds_reached', unresolvedGapsCount: gaps.length };
  if (remainingMs < minTimeForRoundMs) return { stop: true, reason: 'step_time_budget_reached', unresolvedGapsCount: gaps.length };
  if (gaps.length === 0) return { stop: true, reason: 'all_subquestions_and_claims_covered', unresolvedGapsCount: 0 };

  const marginalGain = (newClaimsAdded || 0) + (newEvidencePassages || 0) + (newFullExtractions || 0) + (newlyAnsweredSubquestions || 0);
  if (round >= 2 && duplicateRatio >= 0.85 && marginalGain === 0) {
    return { stop: true, reason: 'diminishing_returns_no_marginal_improvement', unresolvedGapsCount: gaps.length };
  }
  return { stop: false, reason: 'gaps_require_followup', marginalGain, unresolvedGapsCount: gaps.length };
}

// ============================================================================
// 9. THREE INDEPENDENT AUDITS (AUDIT A, AUDIT B PAYLOAD, AUDIT C RIGOROUS)
// ============================================================================
export function runDeterministicAudit({ report = '', sources = [], claims = [], subquestions = [] }) {
  const text = String(report || '');
  if (!text.trim()) {
    return {
      status: 'FAILED',
      passed: false,
      checks: { citationsFound: 0, validCitations: 0, unregisteredCitations: [], duplicateSourceIds: [], unverifiedQuotes: [], invalidClaimMappings: [], highClaimsWithoutEvidence: [], citedSnippetOnly: [] },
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

  const citedBracketGroups = text.match(/\[S\d{3}(?:\s*[,;]\s*S\d{3})*\]/g) || [];
  const citedMatches = citedBracketGroups.flatMap(g => g.match(/S\d{3}/g) || []);
  const uniqueCited = Array.from(new Set(citedMatches));
  const unregisteredCitations = uniqueCited.filter(id => !sourceById.has(id));
  const validCitations = uniqueCited.length - unregisteredCitations.length;

  // Source-specific STRICT quotation check: direct quotes MUST pass isVerifiedQuote (exact or normalized_exact, NOT semantic_support!)
  const unverifiedQuotes = [];
  const quoteRx = /"([^"\n]{35,240})"(?:\s*[\[(]?(S\d{3})[\])]?)?/g;
  let qm;
  let checkedQuotes = 0;
  while ((qm = quoteRx.exec(text)) !== null && checkedQuotes < 25) {
    checkedQuotes++;
    const quoted = qm[1];
    const trailing = text.slice(qm.index + qm[0].length, qm.index + qm[0].length + 60);
    const nearCid = qm[2] || (trailing.match(/\[(S\d{3})(?:\s*[,;]\s*S\d{3})*\]/) || [])[1] || null;
    if (nearCid && sourceById.has(nearCid)) {
      const check = verifyPassageAgainstSource(quoted, sourceById.get(nearCid));
      if (!check.isVerifiedQuote) {
        unverifiedQuotes.push({ quote: quoted.slice(0, 90), citedSourceId: nearCid, matchType: check.matchType, reason: 'not_exact_quote_in_cited_source' });
      }
    } else {
      const foundAny = sources.some(s => verifyPassageAgainstSource(quoted, s).isVerifiedQuote);
      if (!foundAny) {
        unverifiedQuotes.push({ quote: quoted.slice(0, 90), citedSourceId: null, reason: 'not_exact_quote_in_any_source' });
      }
    }
  }

  const validSqIds = new Set((subquestions || []).map(sq => sq.id));
  const invalidClaimMappings = [];
  for (const c of claims) {
    const sqId = c.subquestion_id || c.research_question;
    if (validSqIds.size > 0 && sqId && !validSqIds.has(sqId)) {
      invalidClaimMappings.push({ claim_id: c.claim_id, reason: `invalid_subquestion_${sqId}` });
    }
    for (const ev of (c.evidence || [])) {
      if (!sourceById.has(ev.source_id)) invalidClaimMappings.push({ claim_id: c.claim_id, reason: `unregistered_source_${ev.source_id}` });
    }
  }

  const highClaimsWithoutEvidence = claims
    .filter(c => c.importance === 'high' && (!Array.isArray(c.evidence) || c.evidence.filter(e => e.verified !== false && e.matchType !== 'unverified').length === 0))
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
  if (unverifiedQuotes.length) notes.push(`${unverifiedQuotes.length} direct quote(s) lacked exact source match`);
  if (highClaimsWithoutEvidence.length) notes.push(`${highClaimsWithoutEvidence.length} high-importance claim(s) lack verified passages`);
  if (citedSnippetOnly.length) notes.push(`${citedSnippetOnly.length} cited source(s) are preview-only`);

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
      citedBreakdown: { full: citedFull.length, partial: citedPartial.length, snippet_only: citedSnippetOnly.length },
      citedSnippetOnly
    },
    summary: notes.length
      ? `Audit A (${status}): ${notes.join('; ')}.`
      : `Audit A (PASSED): ${validCitations} unique source citation(s) verified with exact source-specific matching.`
  };
}

export function buildSemanticAuditPayload({ query, report, claims = [], sources = [], gaps = [] }) {
  const sourceById = new Map(sources.map(s => [s.source_id, s]));
  const detailedClaims = claims.slice(0, 30).map(c => {
    const sup = (c.evidence || []).map(e => {
      const s = sourceById.get(e.source_id);
      return `  + [${e.source_id} | ${e.matchType || 'verified'} | date=${s?.publishedDate || 'n/a'}]: "${String(e.passage || '').slice(0, 220)}"`;
    }).join('\n');
    const con = (c.contradicting_evidence || []).map(e => {
      const s = sourceById.get(e.source_id);
      return `  - [CONTRADICTS ${e.source_id} | date=${s?.publishedDate || 'n/a'}]: "${String(e.passage || '').slice(0, 200)}"`;
    }).join('\n');
    return `${c.claim_id} [${c.status} | importance=${c.importance}]: ${c.claim}\n${sup || '  (no supporting passages)'}${con ? `\n${con}` : ''}`;
  }).join('\n\n');

  const gapsBlock = (gaps || []).map(g => `- [${g.type}] ${g.description}`).join('\n') || 'None recorded.';
  return {
    query: extractCoreSearchTopic(query),
    detailedClaims,
    gapsBlock,
    reportExcerpt: String(report || '').slice(0, 14000)
  };
}

/**
 * Rigorous Audit C — Research Completeness (Oracle 11.0):
 * Explicitly distinguishes: searchExecuted, resultsReturned, documentsRead,
 * relevantEvidenceFound, and counterEvidenceVerified!
 * A completed critical search WITHOUT extracted critical/contradicting passages
 * does NOT count as verified counter-evidence!
 */
export function runCompletenessAudit({ subquestions = [], claims = [], sources = [], queries = [], classification = {}, gaps = [], stoppedReason = '' }) {
  const matrix = buildEvidenceCoverageMatrix({ subquestions, claims, sources });
  const strongOrPartial = matrix.filter(r => r.condition === 'strong' || r.condition === 'partial').length;
  const missingSubquestions = matrix.filter(r => r.condition === 'missing').map(r => r.subquestion_id);

  const extractedDocs = sources.filter(s => s.extractionStatus === 'full' || s.extractionStatus === 'partial');
  const primarySources = extractedDocs.filter(s => s.isPrimary);

  const criticalQueries = queries.filter(q => q.query_class === 'critical' || q.category === 'counter_evidence' || q.category === 'risks');
  const counterSearchExecuted = criticalQueries.some(q => q.status === 'completed' || q.status === 'empty');
  const counterResultsReturned = criticalQueries.some(q => (q.valid_urls || 0) > 0);
  const counterDocsRead = extractedDocs.some(s => (s.discoveredDimensions || []).some(d => d === 'counter_evidence' || d === 'risks'));
  const counterEvidenceVerified = claims.some(c =>
    (c.contradicting_evidence || []).some(e => e.verified !== false && e.matchType !== 'unverified') ||
    c.status === 'contested'
  );

  const activeLenses = (classification?.activeLenses || classification?.activeDimensions || []).map(d => d.key);
  const executedLenses = new Set(queries.filter(q => q.status === 'completed').map(q => q.category));
  const uncoveredDimensions = activeLenses.filter(d => !executedLenses.has(d));

  const failedQueries = queries.filter(q => q.status === 'failed').length;
  const prematureStop = stoppedReason === 'step_time_budget_reached' || stoppedReason === 'deadline_budget_reached';

  const issues = [];
  if (missingSubquestions.length > 0) issues.push(`${missingSubquestions.length}/${subquestions.length} subquestion(s) still lack evidence`);
  if (primarySources.length === 0 && extractedDocs.length > 0) issues.push('No primary original sources were fully extracted');
  if (!counterEvidenceVerified) {
    issues.push(counterSearchExecuted
      ? 'Critical searches ran, but no verified counter-evidence passages were extracted'
      : 'Counterarguments and negative findings were not investigated');
  }
  if (uncoveredDimensions.length > 0) issues.push(`${uncoveredDimensions.length} active research lens(es) had no completed queries`);
  if (prematureStop) issues.push(`Stopped early due to time budget (${stoppedReason})`);

  let status = 'PASSED';
  if (subquestions.length > 0 && strongOrPartial === 0) status = 'FAILED';
  else if (issues.length > 0) status = 'WARNINGS';

  return {
    status,
    passed: status === 'PASSED',
    coverageMatrix: matrix,
    counterEvidenceFunnel: {
      searchExecuted: counterSearchExecuted,
      resultsReturned: counterResultsReturned,
      documentsRead: counterDocsRead,
      relevantEvidenceFound: claims.length > 0,
      counterEvidenceVerified
    },
    metrics: {
      subquestionsCovered: strongOrPartial,
      subquestionsTotal: subquestions.length,
      primarySourcesExtracted: primarySources.length,
      totalDocsExtracted: extractedDocs.length,
      counterEvidenceVerified,
      uncoveredDimensions,
      failedQueries,
      unresolvedGaps: gaps.length,
      prematureStop
    },
    issues,
    summary: issues.length
      ? `Audit C (${status}): ${issues.join('; ')}.`
      : `Audit C (PASSED): All ${subquestions.length} subquestion(s) covered with ${primarySources.length} primary source(s) and verified counter-evidence.`
  };
}
