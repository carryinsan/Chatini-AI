#!/usr/bin/env node
import path from 'node:path';
import { pathToFileURL } from 'node:url';
// ============================================================================
// ARIXAI ORACLE 11.0 — 100-QUESTION RESEARCH QUALITY BENCHMARK SUITE
// 10 Categories x 10 Diverse Research Questions = 100 Benchmark Questions.
// Evaluates Query Intelligence 4.0 coverage, diversity, priority scheduling,
// dynamic timeframe accuracy, and acceptance targets across all 100 topics.
// ============================================================================

import {
  ORACLE_VERSION,
  classifyResearchTopic,
  buildAdaptiveSubquestions,
  buildDeterministicQueryBank,
  getResearchBudget,
  isRelevantCleanResult,
  extractCoreSearchTopic
} from '../lib/oracle-engine.js';

export const BENCHMARK_QUESTIONS_100 = [
  // 1. Technology (10)
  { id: 'T01', category: 'Technology', query: 'Autonomous AI agents in enterprise software engineering: architecture, reliability, and failure modes' },
  { id: 'T02', category: 'Technology', query: 'Rust vs C++ memory safety guarantees and real-world migration costs in systems infrastructure' },
  { id: 'T03', category: 'Technology', query: 'Small language models on edge devices: quantization trade-offs and latency benchmarks' },
  { id: 'T04', category: 'Technology', query: 'WebAssembly beyond the browser: serverless isolation vs container performance' },
  { id: 'T05', category: 'Technology', query: 'Solid-state lithium battery manufacturing bottlenecks and commercial readiness' },
  { id: 'T06', category: 'Technology', query: 'Post-quantum cryptography migration: NIST standards and TLS performance impact' },
  { id: 'T07', category: 'Technology', query: 'Open-weight foundation models vs proprietary frontier models in enterprise adoption' },
  { id: 'T08', category: 'Technology', query: 'RISC-V server processor ecosystem readiness compared to ARM and x86' },
  { id: 'T09', category: 'Technology', query: 'Vector databases vs hybrid BM25 retrieval accuracy at billion-scale' },
  { id: 'T10', category: 'Technology', query: 'Satellite direct-to-device cellular connectivity: technical limits and spectrum rules' },

  // 2. Science (10)
  { id: 'S01', category: 'Science', query: 'CRISPR base editing clinical trial outcomes and off-target mutation risks' },
  { id: 'S02', category: 'Science', query: 'Magnetic confinement nuclear fusion net energy gain milestones and tritium breeding' },
  { id: 'S03', category: 'Science', query: 'Microplastics in human blood and brain tissue: measurement reliability and health evidence' },
  { id: 'S04', category: 'Science', query: 'GLP-1 receptor agonists long-term cardiovascular and muscle-mass clinical evidence' },
  { id: 'S05', category: 'Science', query: 'Fault-tolerant quantum error correction threshold demonstrations in superconducting qubits' },
  { id: 'S06', category: 'Science', query: 'Antarctic ice sheet basal melting models and sea-level rise uncertainty ranges' },
  { id: 'S07', category: 'Science', query: 'mRNA cancer vaccines Phase 3 melanoma and pancreatic trial results' },
  { id: 'S08', category: 'Science', query: 'Deep-sea hydrothermal vent ecosystems and polymetallic nodule mining ecological impact' },
  { id: 'S09', category: 'Science', query: 'Gut-brain microbiome causal evidence in depression vs correlational studies' },
  { id: 'S10', category: 'Science', query: 'Room-temperature superconductor replication failures and experimental standards' },

  // 3. Business (10)
  { id: 'B01', category: 'Business', query: 'Usage-based SaaS pricing vs seat-based pricing impact on net dollar retention' },
  { id: 'B02', category: 'Business', query: 'Quick commerce unit economics in India: dark store profitability and delivery costs' },
  { id: 'B03', category: 'Business', query: 'Semiconductor supply chain diversification outside Taiwan: fab economics and yields' },
  { id: 'B04', category: 'Business', query: 'Remote and hybrid work empirical impact on software team productivity and attrition' },
  { id: 'B05', category: 'Business', query: 'Electric vehicle price war impact on legacy automaker gross margins' },
  { id: 'B06', category: 'Business', query: 'Enterprise AI pilot-to-production conversion rates and measurable ROI studies' },
  { id: 'B07', category: 'Business', query: 'Retail media networks margin contribution and advertiser incrementality evidence' },
  { id: 'B08', category: 'Business', query: 'Private credit market growth and systemic default risk compared to bank lending' },
  { id: 'B09', category: 'Business', query: 'Direct-to-consumer brand customer acquisition cost inflation and omnichannel shift' },
  { id: 'B10', category: 'Business', query: 'Commercial aviation narrowbody supply backlog and airline lease rate dynamics' },

  // 4. History (10)
  { id: 'H01', category: 'History', query: 'Collapse of the Late Bronze Age civilizations: systems collapse vs single-cause theories' },
  { id: 'H02', category: 'History', query: 'Economic and administrative structure of the Mauryan Empire under Ashoka' },
  { id: 'H03', category: 'History', query: 'Printing press diffusion in 15th-century Europe and literacy rate transformation' },
  { id: 'H04', category: 'History', query: 'Indian Ocean maritime trade networks between Gujarat, Arabia, and East Africa before 1500' },
  { id: 'H05', category: 'History', query: 'Causes and monetary lessons of the 1929 Great Depression gold standard transmission' },
  { id: 'H06', category: 'History', query: 'Origins and scientific impact of the House of Wisdom in Abbasid Baghdad' },
  { id: 'H07', category: 'History', query: 'Meiji Restoration industrial policy and rapid modernization of Japan' },
  { id: 'H08', category: 'History', query: 'Bretton Woods monetary system design, Triffin dilemma, and 1971 collapse' },
  { id: 'H09', category: 'History', query: 'Green Revolution in India: crop yield gains, groundwater depletion, and regional inequality' },
  { id: 'H10', category: 'History', query: 'Role of Bletchley Park cryptanalysis in shortening the Battle of the Atlantic' },

  // 5. Legal and Regulatory (10)
  { id: 'L01', category: 'Legal and Regulatory', query: 'EU AI Act high-risk system compliance obligations, timelines, and enforcement penalties' },
  { id: 'L02', category: 'Legal and Regulatory', query: 'India Digital Personal Data Protection Act consent architecture and fiduciary duties' },
  { id: 'L03', category: 'Legal and Regulatory', query: 'Copyright fair use and text-and-data-mining litigation over generative AI training data' },
  { id: 'L04', category: 'Legal and Regulatory', query: 'Antitrust remedies in digital platform search and app store monopoly cases' },
  { id: 'L05', category: 'Legal and Regulatory', query: 'GDPR cross-border data transfer mechanisms and Standard Contractual Clauses rulings' },
  { id: 'L06', category: 'Legal and Regulatory', query: 'Arbitration enforceability and public policy exceptions under the New York Convention' },
  { id: 'L07', category: 'Legal and Regulatory', query: 'Pharmaceutical evergreening patents and Section 3(d) jurisprudence in Indian patent law' },
  { id: 'L08', category: 'Legal and Regulatory', query: 'Autonomous vehicle civil liability frameworks across US, EU, and UK law' },
  { id: 'L09', category: 'Legal and Regulatory', query: 'ESG climate disclosure mandates: CSRD vs SEC legal challenges and compliance scope' },
  { id: 'L10', category: 'Legal and Regulatory', query: 'Open-source software license compliance risks under AGPLv3 and Apache 2.0' },

  // 6. Economics (10)
  { id: 'E01', category: 'Economics', query: 'Central bank interest rate transmission lags and inflation persistence empirical evidence' },
  { id: 'E02', category: 'Economics', query: 'Minimum wage increases empirical effects on youth employment and restaurant prices' },
  { id: 'E03', category: 'Economics', query: 'Unified Payments Interface (UPI) impact on financial inclusion and formalization in India' },
  { id: 'E04', category: 'Economics', query: 'Demographic aging impact on pension solvency and long-run GDP growth in East Asia' },
  { id: 'E05', category: 'Economics', query: 'Carbon border adjustment mechanisms impact on developing-country steel and cement exports' },
  { id: 'E06', category: 'Economics', query: 'Housing supply zoning deregulation empirical effects on urban rent affordability' },
  { id: 'E07', category: 'Economics', query: 'Universal basic income randomized controlled trial findings on labor supply and wellbeing' },
  { id: 'E08', category: 'Economics', query: 'Sovereign debt sustainability thresholds in emerging market economies' },
  { id: 'E09', category: 'Economics', query: 'Generative AI labor market task displacement vs productivity augmentation evidence' },
  { id: 'E10', category: 'Economics', query: 'Industrial policy subsidies empirical effectiveness in renewable energy manufacturing' },

  // 7. Current Affairs (10)
  { id: 'C01', category: 'Current Affairs', query: 'The loneliness epidemic: why are we more connected yet more alone?' },
  { id: 'C02', category: 'Current Affairs', query: 'Global data center electricity demand growth and grid interconnection bottlenecks' },
  { id: 'C03', category: 'Current Affairs', query: 'Urban extreme heatwaves in South Asia: mortality statistics and municipal cooling plans' },
  { id: 'C04', category: 'Current Affairs', query: 'Youth smartphone bans in schools: longitudinal evidence on attention and mental health' },
  { id: 'C05', category: 'Current Affairs', query: 'Red Sea maritime shipping disruptions impact on global container freight rates' },
  { id: 'C06', category: 'Current Affairs', query: 'Declining global fertility rates: policy incentives effectiveness in South Korea and Europe' },
  { id: 'C07', category: 'Current Affairs', query: 'Synthetic media deepfakes impact on election integrity and verification tooling' },
  { id: 'C08', category: 'Current Affairs', query: 'Global critical minerals supply concentration for lithium, cobalt, and rare earths' },
  { id: 'C09', category: 'Current Affairs', query: 'Antimicrobial resistance global mortality burden and new antibiotic pipeline incentives' },
  { id: 'C10', category: 'Current Affairs', query: 'Water scarcity in major metropolitan basins: desalination vs reuse cost evidence' },

  // 8. Government and Policy (10)
  { id: 'G01', category: 'Government and Policy', query: 'Digital public infrastructure (Aadhaar, UPI, ONDC) governance and privacy trade-offs' },
  { id: 'G02', category: 'Government and Policy', query: 'Congestion pricing empirical results in London, Stockholm, Singapore, and New York' },
  { id: 'G03', category: 'Government and Policy', query: 'National sovereign AI compute initiatives: public-private funding models and outcomes' },
  { id: 'G04', category: 'Government and Policy', query: 'Public transit bus rapid transit vs metro rail cost per passenger-kilometer' },
  { id: 'G05', category: 'Government and Policy', query: 'Primary healthcare preventive investment return on public health expenditure' },
  { id: 'G06', category: 'Government and Policy', query: 'Vocational apprenticeship policy outcomes in Germany and Switzerland vs India' },
  { id: 'G07', category: 'Government and Policy', query: 'Open-data government portals measurable impact on civic accountability' },
  { id: 'G08', category: 'Government and Policy', query: 'Agricultural minimum support price reforms and farmer income stability evidence' },
  { id: 'G09', category: 'Government and Policy', query: 'Municipal waste-to-energy plants vs source segregation lifecycle emissions' },
  { id: 'G10', category: 'Government and Policy', query: 'Disaster early warning systems economic benefit-to-cost ratios in coastal states' },

  // 9. Security (10)
  { id: 'SEC01', category: 'Security', query: 'Software supply chain attacks via npm and PyPI: detection methods and SBOM adoption' },
  { id: 'SEC02', category: 'Security', query: 'Prompt injection and indirect data exfiltration defenses in LLM tool-calling agents' },
  { id: 'SEC03', category: 'Security', query: 'Ransomware attacks on hospital infrastructure: downtime impact and recovery controls' },
  { id: 'SEC04', category: 'Security', query: 'Zero-trust network architecture implementation failures and identity governance gaps' },
  { id: 'SEC05', category: 'Security', query: 'Passkeys and FIDO2 phishing-resistant authentication enterprise adoption barriers' },
  { id: 'SEC06', category: 'Security', query: 'Memory corruption zero-day trends in mobile operating systems and browser engines' },
  { id: 'SEC07', category: 'Security', query: 'Subsea internet cable physical vulnerabilities and redundancy protocols' },
  { id: 'SEC08', category: 'Security', query: 'Cloud IAM misconfiguration root causes in large-scale data breaches' },
  { id: 'SEC09', category: 'Security', query: 'Industrial OT/ICS cybersecurity incidents in electric power grids' },
  { id: 'SEC10', category: 'Security', query: 'AI-assisted vulnerability discovery vs automated patch verification benchmarks' },

  // 10. Comparative Research (10)
  { id: 'CMP01', category: 'Comparative Research', query: 'Nuclear fission vs solar-plus-battery storage levelized full-system electricity cost' },
  { id: 'CMP02', category: 'Comparative Research', query: 'High-speed rail vs short-haul aviation emissions, travel time, and subsidy economics' },
  { id: 'CMP03', category: 'Comparative Research', query: 'Single-payer vs multi-payer universal healthcare systems: outcomes, wait times, and cost' },
  { id: 'CMP04', category: 'Comparative Research', query: 'PostgreSQL vs distributed NewSQL databases for high-throughput transactional workloads' },
  { id: 'CMP05', category: 'Comparative Research', query: 'India vs China vs Vietnam electronics assembly competitiveness and tariff resilience' },
  { id: 'CMP06', category: 'Comparative Research', query: 'Phonics vs balanced literacy reading instruction randomized controlled trial outcomes' },
  { id: 'CMP07', category: 'Comparative Research', query: 'Heat pumps vs hydrogen boilers for residential heating efficiency and lifecycle cost' },
  { id: 'CMP08', category: 'Comparative Research', query: 'Monolithic vs microservices architecture engineering velocity and operational overhead' },
  { id: 'CMP09', category: 'Comparative Research', query: 'Organic vs conventional agriculture yield gap, soil carbon, and biodiversity trade-offs' },
  { id: 'CMP10', category: 'Comparative Research', query: 'Sovereign wealth fund governance models: Norway GPFG vs Singapore GIC vs Temasek' }
];

export function runBenchmarkSuite() {
  const summary = {
    version: ORACLE_VERSION,
    totalQuestions: BENCHMARK_QUESTIONS_100.length,
    categories: {},
    passedDimensionCoverage: 0,
    passedExhaustiveQuota: 0,
    passedCounterEvidenceProtection: 0,
    passedAdaptiveSubquestions: 0,
    passedClassQuotas: 0,
    avgQueriesDeep: 0,
    avgQueriesExhaustive: 0
  };

  let deepSum = 0;
  let exhSum = 0;

  for (const item of BENCHMARK_QUESTIONS_100) {
    summary.categories[item.category] = (summary.categories[item.category] || 0) + 1;
    const cls = classifyResearchTopic(item.query);
    const deepBudget = getResearchBudget('deep', item.query);
    const exhBudget = getResearchBudget('exhaustive', item.query);

    const deepSq = buildAdaptiveSubquestions(item.query, cls, deepBudget);
    const exhSq = buildAdaptiveSubquestions(item.query, cls, exhBudget);

    const deepBank = buildDeterministicQueryBank(item.query, cls, deepBudget.initialQueries, { subquestions: deepSq.subquestions, lensToSqMap: deepSq.lensToSqMap });
    const exhBank = buildDeterministicQueryBank(item.query, cls, exhBudget.initialQueries, { subquestions: exhSq.subquestions, lensToSqMap: exhSq.lensToSqMap });

    deepSum += deepBank.queries.length;
    exhSum += exhBank.queries.length;

    if (deepBank.missingDimensions.length === 0 && exhBank.missingDimensions.length === 0) {
      summary.passedDimensionCoverage++;
    }
    if (exhBank.queries.length >= 48) {
      summary.passedExhaustiveQuota++;
    }
    if (deepBank.queries.some(q => q.category === 'counter_evidence') && deepBank.queries.some(q => q.query_class === 'critical')) {
      summary.passedCounterEvidenceProtection++;
    }
    if (deepSq.subquestions.length >= 8 && exhSq.subquestions.length <= 20) {
      summary.passedAdaptiveSubquestions++;
    }
    const dist = exhBank.classDistribution || {};
    if (Object.values(dist).filter(v => v > 0).length >= 5) {
      summary.passedClassQuotas++;
    }
  }

  summary.avgQueriesDeep = Number((deepSum / BENCHMARK_QUESTIONS_100.length).toFixed(1));
  summary.avgQueriesExhaustive = Number((exhSum / BENCHMARK_QUESTIONS_100.length).toFixed(1));
  return summary;
}

/**
 * Live Arix Search Benchmark Mode (--live [--sample=N])
 * Runs real HTTP queries against Arix Search ONLY (web-crawler-pink.vercel.app/api/crawler)
 * to measure live clean-result yield, junk filtering, and unique-source discovery.
 */
export async function runLiveArixBenchmark(sampleCount = 5) {
  const endpoint = 'https://web-crawler-pink.vercel.app/api/crawler';
  const picked = BENCHMARK_QUESTIONS_100.slice(0, Math.max(1, Math.min(100, sampleCount)));
  const rows = [];
  for (const item of picked) {
    const core = extractCoreSearchTopic(item.query);
    const url = `${endpoint}?q=${encodeURIComponent(core)}&limit=10`;
    const t0 = Date.now();
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
      const data = res.ok ? await res.json() : [];
      const list = Array.isArray(data) ? data : (data?.results || data?.items || data?.data || []);
      const clean = list.filter(r => isRelevantCleanResult(r, core));
      rows.push({
        id: item.id,
        category: item.category,
        coreTopic: core,
        httpOk: res.ok,
        rawHits: list.length,
        cleanHits: clean.length,
        filteredJunk: Math.max(0, list.length - clean.length),
        latencyMs: Date.now() - t0
      });
    } catch (e) {
      rows.push({ id: item.id, category: item.category, coreTopic: core, httpOk: false, error: e?.message || 'network_error', latencyMs: Date.now() - t0 });
    }
  }
  return { version: ORACLE_VERSION, mode: 'live_arix_search', evaluated: rows.length, rows };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (args.includes('--live')) {
    const sampleArg = args.find(a => a.startsWith('--sample='));
    const sampleN = sampleArg ? Number(sampleArg.split('=')[1]) || 5 : 5;
    runLiveArixBenchmark(sampleN).then(r => console.log(JSON.stringify(r, null, 2)));
  } else {
    const res = runBenchmarkSuite();
    console.log(JSON.stringify(res, null, 2));
    if (res.totalQuestions !== 100 || res.passedDimensionCoverage !== 100 || res.passedCounterEvidenceProtection !== 100 || res.passedAdaptiveSubquestions !== 100) {
      process.exit(1);
    }
  }
}
