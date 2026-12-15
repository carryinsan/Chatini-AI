// ============================================================================
// ARIXAI RESEARCH — FORMAL EDITORIAL RESEARCH WORKSPACE & REPORT UI
// 100% XSS-Safe DOM construction (uses textContent & createElement ONLY;
// ZERO .innerHTML assignments anywhere in this module).
//
// Features:
//   - Light, calm, magazine-grade editorial design (NO dark terminal, NO code font)
//   - Premium Typography: Plus Jakarta Sans (UI) + Newsreader (Editorial Report)
//   - Plain-English Live Progress Stepper & Activity Feed
//   - "View All Sources" Interactive Modal/Drawer with Real Favicons & Filters
//   - 5-Tab Research Workspace:
//       1. Research Report (Interactive inline citations + passage preview)
//       2. Research Overview (4-Pool Funnel + Subquestion Coverage Matrix)
//       3. Query Explorer (Why generated, class, dimension, hits, failures)
//       4. Source Library (Favicons, full/partial/snippet, primary, independence)
//       5. Evidence & Verification (Verified passages, conflicts + 3 Independent Audits)
//   - Complete Multi-Format Export Suite (Markdown, Printable HTML, Full JSON Dossier, Copy)
//   - Research Continuation Bar preserving originalTopic & stable source IDs
// ============================================================================

const STORAGE_KEY = 'arix_oracle_dossiers_v11';

function el(tag, attrs = {}, text = null) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null) continue;
    if (k === 'class') node.className = String(v);
    else if (k === 'style') node.style.cssText = String(v);
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else node.setAttribute(k, String(v));
  }
  if (text != null) node.textContent = String(text);
  return node;
}

function safeHref(url) {
  try {
    const u = new URL(String(url || '').trim());
    return (u.protocol === 'https:' || u.protocol === 'http:') ? u.toString() : '#';
  } catch {
    return '#';
  }
}

function isValidPublicDomain(domain) {
  const dom = String(domain || '').trim().toLowerCase();
  return Boolean(dom && dom.length <= 180 && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(dom));
}

function faviconFor(source) {
  const dom = String(source?.domain || '').trim().toLowerCase();
  if (isValidPublicDomain(dom)) {
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(dom)}&sz=64`;
  }
  if (source?.favicon && /^https:\/\/www\.google\.com\/s2\/favicons\?/i.test(source.favicon)) {
    return source.favicon;
  }
  return '';
}

function createFaviconEl(source, size = 18) {
  const wrap = el('span', {
    class: 'orc10-fav-wrap',
    style: `width:${size}px;height:${size}px;`
  });
  const srcUrl = faviconFor(source);
  const fallbackLetter = (source?.domain || source?.title || '?').replace(/^www\./, '').charAt(0).toUpperCase() || '?';
  if (srcUrl) {
    const img = el('img', {
      src: srcUrl,
      alt: '',
      width: String(size),
      height: String(size),
      decoding: 'async',
      referrerpolicy: 'no-referrer',
      style: `width:${size}px;height:${size}px;border-radius:4px;object-fit:contain;display:block;`
    });
    img.addEventListener('error', () => {
      wrap.textContent = '';
      wrap.appendChild(el('span', { class: 'orc10-fav-fallback' }, fallbackLetter));
    });
    wrap.appendChild(img);
  } else {
    wrap.appendChild(el('span', { class: 'orc10-fav-fallback' }, fallbackLetter));
  }
  return wrap;
}

function humanExtractionLabel(status) {
  const map = {
    full: 'Full Article Read',
    partial: 'Partial Read',
    snippet_only: 'Preview Only',
    pending: 'Discovered',
    failed: 'Unreachable'
  };
  return map[status] || 'Discovered';
}

function humanDocTypeLabel(docType) {
  const map = {
    original_government_record: 'Official Record',
    official_statistical_dataset: 'Official Dataset',
    original_experimental_study: 'Original Study',
    systematic_review: 'Systematic Review',
    secondary_academic_analysis: 'Academic Analysis',
    official_explanatory_publication: 'Official Guide',
    independent_investigative_reporting: 'Investigative Report',
    opinion_commentary: 'Opinion',
    syndicated_article: 'Syndicated Copy'
  };
  return map[docType] || 'Web Article';
}

function humanClaimStatusLabel(status) {
  const map = {
    corroborated: 'Corroborated',
    primary_supported: 'Primary Source Verified',
    partially_supported: 'Single Source',
    contested: 'Disputed / Mixed',
    unresolved: 'Unresolved',
    unsupported: 'Unsupported'
  };
  return map[status] || 'Unresolved';
}

function humanAuditStatusLabel(status) {
  const map = {
    PASSED: 'Passed',
    WARNINGS: 'Attention Needed',
    FAILED: 'Issues Found',
    NOT_RUN: 'Not Run'
  };
  return map[status] || 'Not Run';
}

function pillTone(status) {
  const s = String(status || '').toUpperCase();
  if (['PASSED', 'CORROBORATED', 'PRIMARY_SUPPORTED', 'FULL', 'STRONG', 'COMPLETED'].includes(s)) {
    return { bg: '#ECFDF5', fg: '#047857', bd: '#A7F3D0' };
  }
  if (['WARNINGS', 'PARTIALLY_SUPPORTED', 'PARTIAL', 'SNIPPET_ONLY', 'EMPTY', 'WEAK'].includes(s)) {
    return { bg: '#FFFBEB', fg: '#B45309', bd: '#FDE68A' };
  }
  if (['FAILED', 'CONTESTED', 'UNSUPPORTED', 'MISSING'].includes(s)) {
    return { bg: '#FEF2F2', fg: '#B91C1C', bd: '#FECACA' };
  }
  return { bg: '#F1F5F9', fg: '#475569', bd: '#CBD5E1' };
}

function injectOracleStyles() {
  if (typeof document === 'undefined') return;
  if (!document.getElementById('arix-oracle10-fonts')) {
    const link = document.createElement('link');
    link.id = 'arix-oracle10-fonts';
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,600;0,6..72,700;1,6..72,400&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap';
    document.head.appendChild(link);
  }
  if (document.getElementById('arix-oracle10-css')) return;
  const st = document.createElement('style');
  st.id = 'arix-oracle10-css';
  st.textContent = `
    .orc10-shell {
      background: #FFFFFF;
      color: #0F172A;
      border: 1px solid #E2E8F0;
      border-radius: 22px;
      padding: 26px 28px;
      margin: 16px 0;
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      box-shadow: 0 14px 40px -12px rgba(15, 23, 42, 0.08), 0 2px 6px rgba(15, 23, 42, 0.04);
      line-height: 1.6;
    }
    .orc10-preset-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .orc10-preset-card {
      background: linear-gradient(180deg, #F8FAFC 0%, #FFFFFF 100%);
      border: 1px solid #E2E8F0;
      border-radius: 14px;
      padding: 14px 16px;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    .orc10-preset-card:hover {
      border-color: #C7D2FE;
      box-shadow: 0 6px 18px -6px rgba(79, 70, 229, 0.12);
    }
    .orc10-preset-chip {
      display: inline-block;
      font-size: 11.5px;
      color: #334155;
      background: #F1F5F9;
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      padding: 4px 9px;
      margin: 4px 6px 0 0;
      font-weight: 500;
    }
    .orc10-kicker {
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.09em;
      text-transform: uppercase;
      color: #3730A3;
      background: #EEF2FF;
      border: 1px solid #C7D2FE;
      padding: 3px 10px;
      border-radius: 999px;
    }
    .orc10-header {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 14px;
      padding-bottom: 16px;
      border-bottom: 1px solid #E2E8F0;
      margin-bottom: 16px;
    }
    .orc10-brand-row {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 4px;
    }
    .orc10-kicker {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #4F46E5;
      background: #EEF2FF;
      border: 1px solid #C7D2FE;
      padding: 3px 10px;
      border-radius: 999px;
    }
    .orc10-topic-title {
      font-family: 'Newsreader', Georgia, serif;
      font-size: 24px;
      font-weight: 700;
      color: #0F172A;
      line-height: 1.25;
      letter-spacing: -0.015em;
    }
    .orc10-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 600;
      border: 1px solid transparent;
      white-space: nowrap;
    }
    .orc10-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 13px;
      border-radius: 10px;
      font-size: 12.5px;
      font-weight: 600;
      font-family: inherit;
      background: #F8FAFC;
      color: #1E293B;
      border: 1px solid #CBD5E1;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .orc10-btn:hover { background: #EEF2FF; border-color: #A5B4FC; color: #3730A3; }
    .orc10-btn-primary { background: #4F46E5; color: #FFFFFF; border-color: #4F46E5; }
    .orc10-btn-primary:hover { background: #4338CA; color: #FFFFFF; border-color: #4338CA; }
    .orc10-progress-box {
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 14px;
      padding: 14px 16px;
      margin-bottom: 16px;
    }
    .orc10-progress-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 10px;
    }
    .orc10-live-dot {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: #4F46E5;
      display: inline-block;
      animation: orc10pulse 1.5s infinite ease-in-out;
    }
    .orc10-live-dot.done { background: #059669; animation: none; }
    @keyframes orc10pulse { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.45; transform: scale(0.85); } }
    .orc10-feed {
      display: flex;
      flex-direction: column;
      gap: 7px;
      max-height: 185px;
      overflow-y: auto;
      padding-right: 4px;
    }
    .orc10-feed-item {
      display: flex;
      align-items: flex-start;
      gap: 9px;
      font-size: 13px;
      color: #334155;
      padding: 4px 0;
    }
    .orc10-step-icon {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      font-weight: 700;
      flex-shrink: 0;
      margin-top: 2px;
    }
    .orc10-kpis {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
      margin: 14px 0;
    }
    .orc10-kpi {
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 12px;
      padding: 12px 14px;
    }
    .orc10-kpi-val { font-size: 21px; font-weight: 800; color: #0F172A; letter-spacing: -0.02em; }
    .orc10-kpi-lbl { font-size: 12px; color: #64748B; margin-top: 2px; font-weight: 500; }
    .orc10-sources-strip {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 12px;
      padding: 10px 14px;
      margin-bottom: 16px;
    }
    .orc10-fav-stack { display: flex; align-items: center; }
    .orc10-fav-stack .orc10-fav-wrap {
      margin-left: -5px;
      border: 2px solid #FFFFFF;
      border-radius: 6px;
      background: #FFFFFF;
    }
    .orc10-fav-stack .orc10-fav-wrap:first-child { margin-left: 0; }
    .orc10-fav-wrap {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      border-radius: 5px;
      overflow: hidden;
      background: #F1F5F9;
    }
    .orc10-fav-fallback {
      font-size: 10px;
      font-weight: 800;
      color: #4F46E5;
    }
    .orc10-tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      border-bottom: 1px solid #E2E8F0;
      padding-bottom: 10px;
      margin-bottom: 18px;
    }
    .orc10-tab {
      padding: 7px 14px;
      border-radius: 10px;
      font-size: 13px;
      font-weight: 600;
      font-family: inherit;
      background: transparent;
      color: #475569;
      border: 1px solid transparent;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .orc10-tab:hover { background: #F1F5F9; color: #0F172A; }
    .orc10-tab.active { background: #EEF2FF; color: #4338CA; border-color: #C7D2FE; }
    .orc10-report-prose {
      font-family: 'Newsreader', Georgia, serif;
      font-size: 16.5px;
      line-height: 1.75;
      color: #1E293B;
      max-width: 78ch;
    }
    .orc10-report-prose h2 {
      font-family: 'Newsreader', Georgia, serif;
      font-size: 21px;
      font-weight: 700;
      color: #0F172A;
      margin: 24px 0 10px;
      padding-bottom: 6px;
      border-bottom: 1px solid #F1F5F9;
    }
    .orc10-report-prose h3 {
      font-family: 'Plus Jakarta Sans', sans-serif;
      font-size: 15.5px;
      font-weight: 700;
      color: #1E293B;
      margin: 18px 0 6px;
    }
    .orc10-report-prose p { margin: 0 0 13px; }
    .orc10-report-prose ul { margin: 0 0 14px; padding-left: 22px; }
    .orc10-report-prose li { margin-bottom: 7px; }
    .orc10-cite-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-family: 'Plus Jakarta Sans', sans-serif;
      font-size: 11px;
      font-weight: 700;
      color: #4338CA;
      background: #EEF2FF;
      border: 1px solid #C7D2FE;
      border-radius: 999px;
      padding: 1px 7px;
      margin: 0 2px;
      cursor: pointer;
      vertical-align: middle;
      text-decoration: none;
    }
    .orc10-cite-pill:hover { background: #4F46E5; color: #FFFFFF; border-color: #4F46E5; }
    .orc10-card {
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 12px;
      padding: 14px 16px;
      font-size: 13.5px;
      transition: border-color 0.15s ease;
    }
    .orc10-card:hover { border-color: #CBD5E1; }
    .orc10-panel { display: flex; flex-direction: column; gap: 10px; }
    .orc10-audit-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-bottom: 14px; }
    .orc10-modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.45);
      backdrop-filter: blur(4px);
      z-index: 99999;
      display: flex;
      justify-content: flex-end;
    }
    .orc10-drawer {
      width: min(640px, 96vw);
      height: 100vh;
      background: #FFFFFF;
      color: #0F172A;
      font-family: 'Plus Jakarta Sans', sans-serif;
      box-shadow: -16px 0 48px rgba(15, 23, 42, 0.16);
      display: flex;
      flex-direction: column;
      padding: 20px 22px;
      box-sizing: border-box;
    }
    .orc10-input {
      width: 100%;
      padding: 8px 12px;
      border: 1px solid #CBD5E1;
      border-radius: 10px;
      font-size: 13px;
      font-family: inherit;
      color: #0F172A;
      background: #F8FAFC;
      box-sizing: border-box;
    }
    .orc10-cont-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin-top: 18px;
      padding-top: 14px;
      border-top: 1px solid #E2E8F0;
    }
    
    .orc10-report-prose h4 {
      font-family: 'Plus Jakarta Sans', sans-serif;
      font-size: 14.5px;
      font-weight: 700;
      color: #1E293B;
      margin: 16px 0 6px;
    }
    .orc10-report-prose ol {
      margin: 8px 0 12px 22px;
      padding: 0;
    }
    .orc10-report-prose ol li {
      margin-bottom: 6px;
    }
    .orc10-report-prose blockquote {
      margin: 14px 0;
      padding: 10px 16px;
      background: #F8FAFC;
      border-left: 3px solid #4F46E5;
      border-radius: 0 10px 10px 0;
      color: #334155;
      font-style: italic;
    }
    .orc10-report-prose hr {
      border: 0;
      border-top: 1px solid #E2E8F0;
      margin: 18px 0;
    }
    .orc10-table-wrap {
      width: 100%;
      overflow-x: auto;
      margin: 14px 0 18px;
      border: 1px solid #E2E8F0;
      border-radius: 12px;
      background: #FFFFFF;
    }
    .orc10-md-table {
      width: 100%;
      border-collapse: collapse;
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
      font-size: 13px;
      line-height: 1.5;
    }
    .orc10-md-table th {
      background: #F8FAFC;
      color: #0F172A;
      font-weight: 700;
      text-align: left;
      padding: 9px 12px;
      border-bottom: 1px solid #CBD5E1;
      white-space: nowrap;
    }
    .orc10-md-table td {
      padding: 8px 12px;
      border-bottom: 1px solid #F1F5F9;
      color: #334155;
      vertical-align: top;
    }
    .orc10-md-table tbody tr:nth-child(even) {
      background: #FAFBFD;
    }
    .orc10-math-block {
      margin: 14px 0;
      padding: 12px 16px;
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 12px;
      overflow-x: auto;
      text-align: center;
    }
    .orc10-math-inline {
      display: inline-block;
      vertical-align: middle;
      padding: 0 2px;
    }
    .orc10-inline-code {
      font-family: 'Plus Jakarta Sans', sans-serif;
      font-weight: 600;
      font-size: 0.9em;
      background: #F1F5F9;
      color: #1E293B;
      padding: 1px 6px;
      border-radius: 6px;
      border: 1px solid #E2E8F0;
    }
    .orc10-code-block {
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 10px;
      padding: 12px 14px;
      overflow-x: auto;
      font-size: 12.5px;
      color: #1E293B;
      margin: 12px 0;
      white-space: pre-wrap;
    }
    .orc10-report-link {
      color: #4338CA;
      text-decoration: underline;
      text-underline-offset: 2px;
      font-weight: 600;
    }

    @media (max-width: 720px) {
      .orc10-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .orc10-audit-grid { grid-template-columns: 1fr; }
      .orc10-shell { padding: 16px; }
    }
  `;
  document.head.appendChild(st);
}

// ============================================================================
// LOCAL RESEARCH MEMORY (PRESERVES FULL EXTRACTED CONTENT FOR CONTINUATION)
// ============================================================================
export function saveOracleDossier(dossier, report = '') {
  if (!dossier || !dossier.jobId || typeof localStorage === 'undefined') return;
  try {
    const list = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    const filtered = (Array.isArray(list) ? list : []).filter(d => d && d.jobId !== dossier.jobId);
    const compact = buildCompactOraclePayload(dossier, report, []);
    const compactEntry = compact?.dossier ? {
      ...compact.dossier,
      savedAt: new Date().toISOString(),
      report: String(compact.report || report || '').slice(0, 35000)
    } : {
      jobId: dossier.jobId,
      originalQuery: String(dossier.originalQuery || dossier.query || '').slice(0, 2000),
      query: String(dossier.coreSearchTopic || dossier.query || '').slice(0, 200),
      mode: dossier.mode || 'standard',
      savedAt: new Date().toISOString(),
      metrics: dossier.metrics || {},
      audit: dossier.audit || {},
      report: String(report || '').slice(0, 35000),
      sources: (dossier.sources || []).slice(0, 40).map(s => ({
        source_id: s.source_id,
        title: String(s.title || '').slice(0, 200),
        originalUrl: s.originalUrl || '',
        domain: s.domain || '',
        documentType: s.documentType || 'web_article',
        extractionStatus: s.extractionStatus || 'pending',
        snippet: String(s.snippet || '').slice(0, 200)
      })),
      claims: (dossier.claims || []).slice(0, 35),
      queries: (dossier.queries || []).slice(0, 40),
      subquestions: (dossier.subquestions || []).slice(0, 16),
      coverageMatrix: (dossier.coverageMatrix || []).slice(0, 16),
      gaps: (dossier.gaps || []).slice(0, 10)
    };
    filtered.unshift(compactEntry);
    // Keep at most 5 compact dossiers with LRU eviction so localStorage never overflows arix_sessions
    for (let keep = Math.min(5, filtered.length); keep >= 1; keep--) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered.slice(0, keep)));
        return;
      } catch {}
    }
  } catch {}
}

export function listSavedOracleDossiers() {
  if (typeof localStorage === 'undefined') return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getSavedOracleDossier(jobId) {
  if (!jobId) return null;
  const list = listSavedOracleDossiers();
  return list.find(d => d && String(d.jobId) === String(jobId)) || null;
}

// ============================================================================
// FAILSAFE PERSISTENCE & ZERO-SCHEMA ENVELOPE CODEC (LOCAL + CLOUD SYNC)
// ============================================================================
const ORACLE_ENVELOPE_PREFIX = '<!--ARIX_ORACLE_DOSSIER_V1:';
const ORACLE_ENVELOPE_SUFFIX = '-->';
const ORACLE_ENVELOPE_REGEX = /\n*<!--ARIX_ORACLE_DOSSIER_V1:([A-Za-z0-9+/=]+)-->\s*$/;

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(String(str || ''));
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUtf8(b64) {
  const binary = atob(String(b64 || ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function utf8ByteLength(str) {
  return new TextEncoder().encode(String(str || '')).byteLength;
}

export function buildCompactOraclePayload(dossier, reportText = '', activityLogs = []) {
  if (!dossier || typeof dossier !== 'object') return null;
  const finalReport = String(reportText || dossier.report || '');
  const citedSet = new Set(Array.isArray(dossier.citedSourceIds) ? dossier.citedSourceIds : []);

  const compactSource = (s, snippetLimit = 280) => ({
    source_id: s.source_id,
    title: String(s.title || '').slice(0, 220),
    originalUrl: s.originalUrl || '',
    domain: s.domain || '',
    favicon: s.favicon || '',
    documentType: s.documentType || 'web_article',
    extractionStatus: s.extractionStatus || 'pending',
    isPrimary: Boolean(s.isPrimary),
    syndicatedFromId: s.syndicatedFromId || null,
    publishedDate: s.publishedDate || null,
    discoveredByQueries: Array.isArray(s.discoveredByQueries) ? s.discoveredByQueries.slice(0, 6) : [],
    snippet: String(s.snippet || '').slice(0, snippetLimit)
  });

  const compactClaim = (c, passageLimit = 320) => ({
    claim_id: c.claim_id,
    claim: String(c.claim || '').slice(0, 420),
    status: c.status || 'unresolved',
    importance: c.importance || 'medium',
    research_question: c.research_question || '',
    qualifiers: c.qualifiers || {},
    evidence: (Array.isArray(c.evidence) ? c.evidence : []).slice(0, 4).map(e => ({
      source_id: e.source_id,
      section: String(e.section || 'Main').slice(0, 90),
      matchType: e.matchType || 'verified',
      relationship: e.relationship || 'supports',
      passage: String(e.passage || '').slice(0, passageLimit)
    })),
    contradicting_evidence: (Array.isArray(c.contradicting_evidence) ? c.contradicting_evidence : []).slice(0, 3).map(e => ({
      source_id: e.source_id,
      section: String(e.section || 'Main').slice(0, 90),
      matchType: e.matchType || 'verified',
      relationship: 'contradicts',
      passage: String(e.passage || '').slice(0, passageLimit)
    }))
  });

  const compactQuery = (q) => ({
    query_id: q.query_id,
    category: q.category || '',
    category_label: q.category_label || '',
    query_class: q.query_class || 'investigative',
    exact_query: String(q.exact_query || q.search_string || '').slice(0, 220),
    objective: String(q.objective || q.research_objective || '').slice(0, 180),
    preset_id: q.preset_id || null,
    preset_label: q.preset_label || null,
    preset_source: q.preset_source || null,
    status: q.status || 'completed',
    sources_discovered: q.sources_discovered ?? 0,
    new_unique_sources: q.new_unique_sources ?? 0,
    yield_score: typeof q.yield_score === 'number' ? q.yield_score : (typeof q.query_yield === 'number' ? q.query_yield : undefined),
    pages_fetched: q.pages_fetched ?? 1,
    reviewer_note: q.reviewer_note ? String(q.reviewer_note).slice(0, 140) : undefined,
    failure_reason: q.failure_reason ? String(q.failure_reason).slice(0, 140) : undefined
  });

  const makePayload = (maxSources, snippetLimit, maxClaims, passageLimit, maxQueries) => {
    const rawSources = Array.isArray(dossier.sources) ? dossier.sources : [];
    // Prioritize cited sources so inline citations always resolve after reload
    const prioritizedSources = [
      ...rawSources.filter(s => citedSet.has(s.source_id)),
      ...rawSources.filter(s => !citedSet.has(s.source_id))
    ].slice(0, maxSources);

    return {
      kind: 'arix_oracle_research',
      schemaVersion: 1,
      savedAt: new Date().toISOString(),
      report: finalReport,
      activityLogs: (Array.isArray(activityLogs) ? activityLogs : []).slice(-40).map(l => ({
        message: String(l?.message || '').slice(0, 220),
        status: String(l?.status || 'info'),
        phaseLabel: String(l?.phaseLabel || '').slice(0, 80)
      })),
      dossier: {
        jobId: dossier.jobId || '',
        originalQuery: String(dossier.originalQuery || dossier.query || '').slice(0, 2000),
        coreSearchTopic: String(dossier.coreSearchTopic || dossier.query || '').slice(0, 200),
        query: String(dossier.query || dossier.coreSearchTopic || '').slice(0, 200),
        mode: dossier.mode || 'standard',
        scope: String(dossier.scope || '').slice(0, 320),
        intentProfile: dossier.intentProfile ? {
          intentType: dossier.intentProfile.intentType || 'exploratory_synthesis',
          intentLabel: dossier.intentProfile.intentLabel || 'Comprehensive Research Synthesis',
          directQuestions: (dossier.intentProfile.directQuestions || []).slice(0, 6),
          comparedEntities: (dossier.intentProfile.comparedEntities || []).slice(0, 4)
        } : null,
        liveQueryPresets: (Array.isArray(dossier.liveQueryPresets) ? dossier.liveQueryPresets : []).slice(0, 8),
        adaptiveReportStructure: (Array.isArray(dossier.adaptiveReportStructure) ? dossier.adaptiveReportStructure : []).slice(0, 8),
        metrics: dossier.metrics || {},
        audit: dossier.audit || {},
        citedSourceIds: Array.from(citedSet),
        subquestions: (Array.isArray(dossier.subquestions) ? dossier.subquestions : []).slice(0, 24),
        coverageMatrix: (Array.isArray(dossier.coverageMatrix) ? dossier.coverageMatrix : []).slice(0, 24),
        gaps: (Array.isArray(dossier.gaps) ? dossier.gaps : []).slice(0, 12),
        sources: prioritizedSources.map(s => compactSource(s, snippetLimit)),
        claims: (Array.isArray(dossier.claims) ? dossier.claims : []).slice(0, maxClaims).map(c => compactClaim(c, passageLimit)),
        queries: (Array.isArray(dossier.queries) ? dossier.queries : []).slice(0, maxQueries).map(compactQuery)
      }
    };
  };

  // Progressive budget guard: keep strictly under 180 KB so BOTH Supabase `extra` (220 KB client cap / 500 KB server cap)
  // AND `content` envelope (base64 ~240 KB, well under 2 MB TEXT column) ALWAYS succeed without stripping `dossier`!
  const tiers = [
    [70, 200, 50, 240, 56],
    [45, 120, 35, 170, 40],
    [30, 70, 22, 110, 26],
    [18, 0, 12, 70, 16],
    [10, 0, 8, 50, 10]
  ];
  let best = null;
  for (const [ms, sl, mc, pl, mq] of tiers) {
    best = makePayload(ms, sl, mc, pl, mq);
    if (utf8ByteLength(JSON.stringify(best)) <= 180_000) return best;
  }
  // Final failsafe if the report text itself is huge: cap report inside envelope at 120 KB while preserving dossier intact
  if (best && utf8ByteLength(JSON.stringify(best)) > 180_000) {
    best.report = String(best.report || '').slice(0, 110_000);
    best.activityLogs = (best.activityLogs || []).slice(-12);
  }
  return best;
}

export function stripOracleContentEnvelope(text) {
  return String(text || '').replace(ORACLE_ENVELOPE_REGEX, '').trimEnd();
}

export function encodeOracleContentEnvelope(plainText, compactPayload) {
  const cleanText = stripOracleContentEnvelope(plainText);
  if (!compactPayload || typeof compactPayload !== 'object') return cleanText;
  try {
    let payloadToEncode = compactPayload;
    let json = JSON.stringify(payloadToEncode);
    if (utf8ByteLength(json) > 260_000 && payloadToEncode.dossier) {
      payloadToEncode = buildCompactOraclePayload(payloadToEncode.dossier, payloadToEncode.report || cleanText, payloadToEncode.activityLogs || []);
      json = JSON.stringify(payloadToEncode);
    }
    if (utf8ByteLength(json) > 320_000) {
      // Minimal guaranteed envelope preserving full report & core dossier metadata
      payloadToEncode = {
        kind: 'arix_oracle_research',
        schemaVersion: 1,
        savedAt: new Date().toISOString(),
        report: String(payloadToEncode.report || cleanText).slice(0, 120_000),
        activityLogs: [],
        dossier: {
          jobId: payloadToEncode.dossier?.jobId || '',
          originalQuery: String(payloadToEncode.dossier?.originalQuery || '').slice(0, 1500),
          coreSearchTopic: String(payloadToEncode.dossier?.coreSearchTopic || '').slice(0, 200),
          query: String(payloadToEncode.dossier?.query || '').slice(0, 200),
          mode: payloadToEncode.dossier?.mode || 'standard',
          metrics: payloadToEncode.dossier?.metrics || {},
          audit: payloadToEncode.dossier?.audit || {},
          citedSourceIds: (payloadToEncode.dossier?.citedSourceIds || []).slice(0, 30),
          sources: (payloadToEncode.dossier?.sources || []).slice(0, 20),
          claims: (payloadToEncode.dossier?.claims || []).slice(0, 12),
          queries: (payloadToEncode.dossier?.queries || []).slice(0, 15)
        }
      };
      json = JSON.stringify(payloadToEncode);
    }
    const b64 = utf8ToBase64(json);
    return `${cleanText}\n\n${ORACLE_ENVELOPE_PREFIX}${b64}${ORACLE_ENVELOPE_SUFFIX}`;
  } catch {
    return cleanText;
  }
}

export function decodeOracleContentEnvelope(text) {
  const str = String(text || '');
  const match = str.match(ORACLE_ENVELOPE_REGEX);
  if (!match || !match[1]) return null;
  try {
    const parsed = JSON.parse(base64ToUtf8(match[1]));
    if (parsed && parsed.kind === 'arix_oracle_research' && parsed.dossier) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

// ============================================================================
// COMPLETE MULTI-FORMAT EXPORT SUITE (MD, PRINTABLE HTML, FULL JSON DOSSIER)
// ============================================================================
function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function buildMarkdownExport(dossier, reportText) {
  const title = dossier?.originalQuery || dossier?.query || 'Research Report';
  const m = dossier?.metrics || {};
  const a = dossier?.audit || {};
  const bib = (dossier?.sources || []).map(s =>
    `- [${s.source_id}] [${s.title}](${s.originalUrl}) — ${s.domain} (${humanDocTypeLabel(s.documentType)}, ${humanExtractionLabel(s.extractionStatus)}${s.publishedDate ? `, ${s.publishedDate}` : ''})`
  ).join('\n');
  const qHist = (dossier?.queries || []).map(q =>
    `- ${q.query_id} (${q.category_label || q.category} / ${q.query_class || 'investigative'}): "${q.exact_query}" — ${q.status} (${q.new_unique_sources || 0} new unique)`
  ).join('\n');

  return `# ${title}

**Generated by ArixAI Research** | Mode: ${dossier?.mode || 'standard'} | Date: ${new Date().toISOString().slice(0, 10)}

## Research Summary & Verification
- **Sources Discovered:** ${m.discoveryPoolCount ?? (dossier?.sources || []).length} unique (${m.extractionPoolCount ?? 0} read in full/partial, ${m.evidencePoolCount ?? 0} contributed verified evidence, ${m.bibliographyCount ?? 0} cited)
- **Citations & Quotes Check (Audit A):** ${a.auditA?.status || 'NOT_RUN'} — ${a.auditA?.summary || ''}
- **Factual Accuracy Check (Audit B):** ${a.auditB?.status || 'NOT_RUN'} — ${a.auditB?.summary || ''}
- **Topic Completeness Check (Audit C):** ${a.auditC?.status || 'NOT_RUN'} — ${a.auditC?.summary || ''}

${reportText || ''}

## Complete Source Bibliography
${bib || 'No sources recorded.'}

## Methodology & Query History
${qHist || 'No queries recorded.'}
`;
}

function escapeHtmlText(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildPrintableHtmlExport(dossier, reportText) {
  const title = escapeHtmlText(dossier?.originalQuery || dossier?.query || 'Research Report');
  const m = dossier?.metrics || {};
  const a = dossier?.audit || {};
  const paragraphs = String(reportText || '').split(/\n{2,}/).map(block => {
    const trimmed = block.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('## ')) return `<h2>${escapeHtmlText(trimmed.slice(3))}</h2>`;
    if (trimmed.startsWith('### ')) return `<h3>${escapeHtmlText(trimmed.slice(4))}</h3>`;
    return `<p>${escapeHtmlText(trimmed).replace(/\n/g, '<br>')}</p>`;
  }).join('\n');

  const sourceRows = (dossier?.sources || []).map(s => `
    <tr>
      <td><strong>${escapeHtmlText(s.source_id)}</strong></td>
      <td><a href="${escapeHtmlText(safeHref(s.originalUrl))}" target="_blank" rel="noopener">${escapeHtmlText(s.title)}</a><br><small>${escapeHtmlText(s.domain)}</small></td>
      <td>${escapeHtmlText(humanDocTypeLabel(s.documentType))}</td>
      <td>${escapeHtmlText(humanExtractionLabel(s.extractionStatus))}</td>
    </tr>`).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title} — ArixAI Research Report</title>
<style>
  body { font-family: Georgia, serif; color: #0F172A; background: #FFFFFF; max-width: 860px; margin: 40px auto; padding: 0 24px; line-height: 1.75; }
  h1 { font-size: 30px; margin-bottom: 8px; line-height: 1.2; }
  h2 { font-size: 21px; margin-top: 28px; border-bottom: 1px solid #E2E8F0; padding-bottom: 6px; }
  .meta { font-family: system-ui, sans-serif; font-size: 13px; color: #475569; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; padding: 12px 16px; margin-bottom: 24px; }
  table { width: 100%; border-collapse: collapse; font-family: system-ui, sans-serif; font-size: 13px; margin-top: 16px; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #E2E8F0; vertical-align: top; }
  th { background: #F8FAFC; }
  a { color: #4338CA; }
</style>
</head>
<body>
  <h1>${title}</h1>
  <div class="meta">
    <strong>ArixAI Research</strong> &bull;
    ${m.discoveryPoolCount ?? (dossier?.sources || []).length} Unique Sources &bull;
    ${m.extractionPoolCount ?? 0} Read &bull;
    ${m.claimsExtracted ?? 0} Verified Findings<br>
    Citations (Audit A): ${escapeHtmlText(a.auditA?.status || 'NOT_RUN')} &bull;
    Factuality (Audit B): ${escapeHtmlText(a.auditB?.status || 'NOT_RUN')} &bull;
    Completeness (Audit C): ${escapeHtmlText(a.auditC?.status || 'NOT_RUN')}
  </div>
  ${paragraphs}
  <h2>Complete Source Library</h2>
  <table>
    <thead><tr><th>ID</th><th>Source</th><th>Type</th><th>Reading Status</th></tr></thead>
    <tbody>${sourceRows}</tbody>
  </table>
</body>
</html>`;
}

// ============================================================================
// XSS-SAFE EDITORIAL MARKDOWN & MATH REPORT RENDERER WITH INTERACTIVE CITATIONS
// Supports: #/##/###/####, Markdown tables, LaTeX math (KaTeX DOM render),
// bullet & numbered lists, blockquotes, fenced code, links, bold/italic,
// inline code, and interactive [S001] favicon citation pills. ZERO .innerHTML!
// ============================================================================
function renderMathNode(expr, displayMode = false) {
  const host = el(displayMode ? 'div' : 'span', {
    class: displayMode ? 'orc10-math-block' : 'orc10-math-inline'
  });
  const cleaned = String(expr || '').trim();
  if (!cleaned) return host;
  try {
    if (typeof window !== 'undefined' && window.katex && typeof window.katex.render === 'function') {
      window.katex.render(cleaned, host, {
        displayMode,
        throwOnError: false,
        strict: false
      });
      return host;
    }
  } catch {}
  host.textContent = cleaned;
  return host;
}

function renderInlineWithCitations(text, sourceById, onSelectSource) {
  const frag = document.createDocumentFragment();
  const str = String(text || '');
  // Matches: [S001], [S102, S162], [label](https://...), $$...$$, $...$, \(...\), **bold**, *italic*, `code`
  const tokenRx = /(\[S\d{3}(?:\s*[,;]\s*S\d{3})*\]|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\$\$[^$]+\$\$|\$(?!\s)[^$\n]+?(?<!\s)\$|\\\([^\n]+?\\\)|\*\*[^*\n]+\*\*|\*(?!\s)[^*\n]+?(?<!\s)\*|`[^`\n]+`)/g;
  let lastIdx = 0;
  let m;
  while ((m = tokenRx.exec(str)) !== null) {
    if (m.index > lastIdx) {
      frag.appendChild(document.createTextNode(str.slice(lastIdx, m.index)));
    }
    const tok = m[0];
    if (tok.startsWith('[S') && tok.endsWith(']') && /^\[S\d{3}(?:\s*[,;]\s*S\d{3})*\]$/.test(tok)) {
      const sids = tok.match(/S\d{3}/g) || [];
      for (const sid of sids) {
        const src = sourceById.get(sid);
        const pill = el('button', {
          type: 'button',
          class: 'orc10-cite-pill',
          title: src ? `${src.title} (${src.domain})` : sid,
          onClick: () => { if (src && typeof onSelectSource === 'function') onSelectSource(src); }
        });
        if (src) pill.appendChild(createFaviconEl(src, 12));
        pill.appendChild(document.createTextNode(src ? `${src.domain.split('.')[0]} · ${sid}` : sid));
        frag.appendChild(pill);
      }
    } else if (tok.startsWith('[') && tok.includes('](') && tok.endsWith(')')) {
      const splitIdx = tok.indexOf('](');
      const label = tok.slice(1, splitIdx);
      const href = safeHref(tok.slice(splitIdx + 2, -1));
      frag.appendChild(el('a', {
        href,
        target: '_blank',
        rel: 'noopener noreferrer',
        class: 'orc10-report-link'
      }, label));
    } else if (tok.startsWith('$$') && tok.endsWith('$$')) {
      frag.appendChild(renderMathNode(tok.slice(2, -2), true));
    } else if (tok.startsWith('$') && tok.endsWith('$')) {
      frag.appendChild(renderMathNode(tok.slice(1, -1), false));
    } else if (tok.startsWith('\\(') && tok.endsWith('\\)')) {
      frag.appendChild(renderMathNode(tok.slice(2, -2), false));
    } else if (tok.startsWith('**') && tok.endsWith('**')) {
      const strong = el('strong');
      strong.appendChild(renderInlineWithCitations(tok.slice(2, -2), sourceById, onSelectSource));
      frag.appendChild(strong);
    } else if (tok.startsWith('*') && tok.endsWith('*')) {
      const em = el('em');
      em.appendChild(renderInlineWithCitations(tok.slice(1, -1), sourceById, onSelectSource));
      frag.appendChild(em);
    } else if (tok.startsWith('`') && tok.endsWith('`')) {
      frag.appendChild(el('span', { class: 'orc10-inline-code' }, tok.slice(1, -1)));
    } else {
      frag.appendChild(document.createTextNode(tok));
    }
    lastIdx = m.index + tok.length;
  }
  if (lastIdx < str.length) {
    frag.appendChild(document.createTextNode(str.slice(lastIdx)));
  }
  return frag;
}

function splitMarkdownTableRow(line) {
  let trimmed = String(line || '').trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map(cell => cell.trim());
}

function isTableSeparatorLine(line) {
  const trimmed = String(line || '').trim();
  if (!trimmed.includes('-')) return false;
  const cells = splitMarkdownTableRow(trimmed);
  return cells.length >= 2 && cells.every(c => /^:?-{2,}:?$/.test(c));
}

function renderEditorialReport(container, reportText, dossier, onSelectSource) {
  const sourceById = new Map((dossier?.sources || []).map(s => [s.source_id, s]));
  const prose = el('div', { class: 'orc10-report-prose' });
  const lines = String(reportText || '').replace(/\r\n/g, '\n').split('\n');
  let currentList = null;
  let currentListType = null;

  const flushList = () => {
    if (currentList) {
      prose.appendChild(currentList);
      currentList = null;
      currentListType = null;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      flushList();
      continue;
    }

    // Fenced code blocks
    if (line.startsWith('```')) {
      flushList();
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      prose.appendChild(el('pre', { class: 'orc10-code-block' }, codeLines.join('\n')));
      continue;
    }

    // Multi-line or single-line display math blocks ($$...$$ or \[...\])
    if (line.startsWith('$$') || line.startsWith('\\[')) {
      flushList();
      const isBracket = line.startsWith('\\[');
      const endTok = isBracket ? '\\]' : '$$';
      let expr = line.slice(2);
      if (expr.endsWith(endTok) && expr.length >= endTok.length) {
        expr = expr.slice(0, -endTok.length);
      } else {
        const mathLines = [expr];
        i++;
        while (i < lines.length) {
          const t = lines[i].trim();
          if (t.endsWith(endTok)) {
            mathLines.push(t.slice(0, -endTok.length));
            break;
          }
          mathLines.push(lines[i]);
          i++;
        }
        expr = mathLines.join('\n');
      }
      prose.appendChild(renderMathNode(expr, true));
      continue;
    }

    // Markdown Tables
    if (line.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1])) {
      flushList();
      const headers = splitMarkdownTableRow(line);
      i += 2; // skip header + separator
      const wrap = el('div', { class: 'orc10-table-wrap' });
      const table = el('table', { class: 'orc10-md-table' });
      const thead = el('thead');
      const hr = el('tr');
      for (const h of headers) {
        const th = el('th');
        th.appendChild(renderInlineWithCitations(h, sourceById, onSelectSource));
        hr.appendChild(th);
      }
      thead.appendChild(hr);
      table.appendChild(thead);

      const tbody = el('tbody');
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim().length > 1) {
        const rowCells = splitMarkdownTableRow(lines[i]);
        const tr = el('tr');
        for (let c = 0; c < Math.max(headers.length, rowCells.length); c++) {
          const td = el('td');
          td.appendChild(renderInlineWithCitations(rowCells[c] || '', sourceById, onSelectSource));
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
        i++;
      }
      i--; // step back one line because for-loop increments
      table.appendChild(tbody);
      wrap.appendChild(table);
      prose.appendChild(wrap);
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flushList();
      prose.appendChild(el('hr'));
      continue;
    }

    // Headings (#, ##, ###, ####)
    const headingMatch = line.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      flushList();
      const level = headingMatch[1].length;
      const tag = level === 1 ? 'h2' : (level === 2 ? 'h2' : (level === 3 ? 'h3' : 'h4'));
      const hEl = el(tag);
      hEl.appendChild(renderInlineWithCitations(headingMatch[2].trim(), sourceById, onSelectSource));
      prose.appendChild(hEl);
      continue;
    }

    // Blockquotes
    if (line.startsWith('>')) {
      flushList();
      const bq = el('blockquote');
      bq.appendChild(renderInlineWithCitations(line.replace(/^>\s*/, ''), sourceById, onSelectSource));
      prose.appendChild(bq);
      continue;
    }

    // Unordered bullet list
    if (/^[-*•]\s+/.test(line)) {
      if (currentListType !== 'ul') {
        flushList();
        currentList = el('ul');
        currentListType = 'ul';
      }
      const li = el('li');
      li.appendChild(renderInlineWithCitations(line.replace(/^[-*•]\s+/, ''), sourceById, onSelectSource));
      currentList.appendChild(li);
      continue;
    }

    // Ordered numbered list
    if (/^\d+[.)]\s+/.test(line)) {
      if (currentListType !== 'ol') {
        flushList();
        currentList = el('ol');
        currentListType = 'ol';
      }
      const li = el('li');
      li.appendChild(renderInlineWithCitations(line.replace(/^\d+[.)]\s+/, ''), sourceById, onSelectSource));
      currentList.appendChild(li);
      continue;
    }

    // Standard editorial paragraph
    flushList();
    const p = el('p');
    p.appendChild(renderInlineWithCitations(line, sourceById, onSelectSource));
    prose.appendChild(p);
  }
  flushList();
  container.appendChild(prose);
}

// ============================================================================
// REAL PDF EXPORT (HTML2PDF.JS WITH CLEAN PRINT-TO-PDF FALLBACK)
// ============================================================================
export function exportReportToPdf(dossier, reportText, safeSlug = 'oracle-report') {
  if (typeof document === 'undefined') return;
  const title = dossier?.coreSearchTopic || dossier?.originalQuery || dossier?.query || 'Research Report';
  const m = dossier?.metrics || {};
  const a = dossier?.audit || {};

  const pdfRoot = el('div', {
    style: 'background:#FFFFFF;color:#0F172A;padding:28px 32px;max-width:780px;font-family:"Plus Jakarta Sans",sans-serif;line-height:1.65;'
  });
  pdfRoot.appendChild(el('div', {
    style: 'font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#4F46E5;margin-bottom:6px;'
  }, 'ArixAI Verified Research Report'));
  pdfRoot.appendChild(el('h1', {
    style: 'font-family:"Newsreader",Georgia,serif;font-size:26px;font-weight:700;color:#0F172A;margin:0 0 12px;line-height:1.25;'
  }, title));

  const metaBox = el('div', {
    style: 'background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:10px 14px;font-size:12px;color:#475569;margin-bottom:18px;'
  }, `Sources: ${m.discoveryPoolCount ?? (dossier?.sources || []).length} unique (${m.extractionPoolCount ?? 0} read, ${m.bibliographyCount ?? 0} cited) · Findings: ${m.claimsExtracted ?? 0} · Citations (A): ${a.auditA?.status || 'NOT_RUN'} · Factuality (B): ${a.auditB?.status || 'NOT_RUN'} · Completeness (C): ${a.auditC?.status || 'NOT_RUN'}`);
  pdfRoot.appendChild(metaBox);

  renderEditorialReport(pdfRoot, reportText, dossier, null);

  if (Array.isArray(dossier?.sources) && dossier.sources.length) {
    pdfRoot.appendChild(el('h2', {
      style: 'font-family:"Newsreader",Georgia,serif;font-size:19px;margin:22px 0 10px;border-bottom:1px solid #E2E8F0;padding-bottom:6px;'
    }, `Source Library (${dossier.sources.length})`));
    const list = el('div', { style: 'font-size:11.5px;color:#334155;display:flex;flex-direction:column;gap:6px;' });
    for (const s of dossier.sources.slice(0, 60)) {
      list.appendChild(el('div', {}, `[${s.source_id}] ${s.title} — ${s.domain} (${humanExtractionLabel(s.extractionStatus)}) ${s.originalUrl}`));
    }
    pdfRoot.appendChild(list);
  }

  if (typeof window !== 'undefined' && typeof window.html2pdf === 'function') {
    const offscreen = el('div', { style: 'position:fixed;left:-9999px;top:0;width:800px;background:#FFFFFF;z-index:-1;' });
    offscreen.appendChild(pdfRoot);
    document.body.appendChild(offscreen);
    window.html2pdf()
      .set({
        margin: [10, 10, 12, 10],
        filename: `${safeSlug}.pdf`,
        image: { type: 'jpeg', quality: 0.96 },
        html2canvas: { scale: 2, useCORS: true, logging: false },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['avoid-all', 'css', 'legacy'] }
      })
      .from(pdfRoot)
      .save()
      .then(() => { offscreen.remove(); })
      .catch(() => {
        offscreen.remove();
        triggerDownload(`${safeSlug}.html`, buildPrintableHtmlExport(dossier, reportText), 'text/html;charset=utf-8');
      });
    return;
  }

  // Print-to-PDF fallback
  const win = typeof window !== 'undefined' ? window.open('', '_blank') : null;
  if (win) {
    win.document.open();
    win.document.write(buildPrintableHtmlExport(dossier, reportText));
    win.document.close();
    setTimeout(() => { try { win.print(); } catch {} }, 350);
  } else {
    triggerDownload(`${safeSlug}.html`, buildPrintableHtmlExport(dossier, reportText), 'text/html;charset=utf-8');
  }
}

// ============================================================================
// INTERACTIVE "VIEW ALL SOURCES" DRAWER WITH FAVICONS, FILTERS & PROVENANCE
// ============================================================================
export function openSourcesDrawer(dossier, initialFocusSourceId = null) {
  if (typeof document === 'undefined' || !dossier) return;
  const backdrop = el('div', {
    class: 'orc10-modal-backdrop',
    onClick: (e) => { if (e.target === backdrop) backdrop.remove(); }
  });
  const drawer = el('div', { class: 'orc10-drawer' });

  const top = el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:12px;padding-bottom:14px;border-bottom:1px solid #E2E8F0;' });
  const titleWrap = el('div');
  titleWrap.appendChild(el('div', { style: 'font-size:17px;font-weight:800;color:#0F172A;' }, `All Research Sources (${(dossier.sources || []).length})`));
  titleWrap.appendChild(el('div', { style: 'font-size:12.5px;color:#64748B;' }, 'Every unique source discovered via Arix Search with reading status and provenance'));
  top.appendChild(titleWrap);
  top.appendChild(el('button', { type: 'button', class: 'orc10-btn', onClick: () => backdrop.remove() }, 'Close'));
  drawer.appendChild(top);

  const controls = el('div', { style: 'display:flex;flex-direction:column;gap:8px;margin:12px 0;' });
  let filterMode = 'all';
  let searchText = '';
  const searchInput = el('input', {
    type: 'search',
    class: 'orc10-input',
    placeholder: 'Search sources by title, domain, or ID (e.g. S001)...'
  });
  searchInput.addEventListener('input', () => { searchText = searchInput.value.trim().toLowerCase(); renderList(); });
  controls.appendChild(searchInput);

  const filterBar = el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;' });
  const citedSet = new Set(dossier.citedSourceIds || []);
  const filterDefs = [
    ['all', 'All Sources'],
    ['cited', `Cited (${citedSet.size})`],
    ['full', 'Full Read'],
    ['primary', 'Primary Only'],
    ['independent', 'Independent Only']
  ];
  controls.appendChild(filterBar);
  drawer.appendChild(controls);

  const listWrap = el('div', { style: 'flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:9px;padding-right:4px;' });
  drawer.appendChild(listWrap);

  function renderList() {
    filterBar.textContent = '';
    for (const [k, lbl] of filterDefs) {
      filterBar.appendChild(el('button', {
        type: 'button',
        class: `orc10-tab ${filterMode === k ? 'active' : ''}`,
        style: 'padding:5px 10px;font-size:12px;',
        onClick: () => { filterMode = k; renderList(); }
      }, lbl));
    }

    listWrap.textContent = '';
    const filtered = (dossier.sources || []).filter(s => {
      if (filterMode === 'cited' && !citedSet.has(s.source_id)) return false;
      if (filterMode === 'full' && s.extractionStatus !== 'full' && s.extractionStatus !== 'partial') return false;
      if (filterMode === 'primary' && !s.isPrimary) return false;
      if (filterMode === 'independent' && s.syndicatedFromId) return false;
      if (searchText) {
        const hay = `${s.source_id} ${s.title} ${s.domain} ${s.documentType}`.toLowerCase();
        if (!hay.includes(searchText)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      listWrap.appendChild(el('div', { class: 'orc10-card', style: 'color:#64748B;text-align:center;' }, 'No sources match this filter.'));
      return;
    }

    for (const s of filtered) {
      const isFocused = initialFocusSourceId && s.source_id === initialFocusSourceId;
      const card = el('div', {
        class: 'orc10-card',
        style: isFocused ? 'border-color:#4F46E5;background:#F5F7FF;' : ''
      });
      const row = el('div', { style: 'display:flex;align-items:flex-start;gap:10px;' });
      row.appendChild(createFaviconEl(s, 22));
      const body = el('div', { style: 'flex:1;min-width:0;' });
      const titleLink = el('a', {
        href: safeHref(s.originalUrl),
        target: '_blank',
        rel: 'noopener noreferrer',
        style: 'font-weight:700;color:#0F172A;text-decoration:none;display:block;line-height:1.35;'
      }, `[${s.source_id}] ${s.title}`);
      body.appendChild(titleLink);
      body.appendChild(el('div', { style: 'font-size:12px;color:#64748B;margin-top:2px;' }, `${s.domain}${s.publishedDate ? ` · ${s.publishedDate}` : ''}`));

      const badges = el('div', { style: 'display:flex;flex-wrap:wrap;gap:5px;margin-top:7px;' });
      const extTone = pillTone(s.extractionStatus);
      badges.appendChild(el('span', { class: 'orc10-pill', style: `background:${extTone.bg};color:${extTone.fg};border-color:${extTone.bd};` }, humanExtractionLabel(s.extractionStatus)));
      badges.appendChild(el('span', { class: 'orc10-pill', style: 'background:#F1F5F9;color:#334155;border-color:#E2E8F0;' }, humanDocTypeLabel(s.documentType)));
      if (s.isPrimary) badges.appendChild(el('span', { class: 'orc10-pill', style: 'background:#EEF2FF;color:#4338CA;border-color:#C7D2FE;' }, 'Primary Source'));
      if (s.syndicatedFromId) badges.appendChild(el('span', { class: 'orc10-pill', style: 'background:#FFFBEB;color:#B45309;border-color:#FDE68A;' }, `Syndicated from ${s.syndicatedFromId}`));
      if (citedSet.has(s.source_id)) badges.appendChild(el('span', { class: 'orc10-pill', style: 'background:#ECFDF5;color:#047857;border-color:#A7F3D0;' }, 'Cited in Report'));
      body.appendChild(badges);

      if (s.snippet) {
        body.appendChild(el('div', { style: 'font-size:12.5px;color:#475569;margin-top:7px;line-height:1.45;' }, s.snippet.slice(0, 220)));
      }
      row.appendChild(body);
      card.appendChild(row);
      listWrap.appendChild(card);
    }
  }

  renderList();
  backdrop.appendChild(drawer);
  document.body.appendChild(backdrop);
}

// ============================================================================
// MAIN COMPONENT: LIVE RESEARCH STEPPER -> LIGHT EDITORIAL 5-TAB WORKSPACE
// ============================================================================
export function createOracleLiveTerminal(container, { query, mode = 'auto', onCancel = null, onContinue = null } = {}) {
  injectOracleStyles();
  const root = el('div', { class: 'orc10-shell' });

  // Header
  const head = el('div', { class: 'orc10-header' });
  const left = el('div', { style: 'flex:1;min-width:220px;' });
  const brandRow = el('div', { class: 'orc10-brand-row' });
  brandRow.appendChild(el('span', { class: 'orc10-kicker' }, 'ArixAI Research'));
  brandRow.appendChild(el('span', { class: 'orc10-pill', style: 'background:#F1F5F9;color:#475569;border-color:#E2E8F0;' }, `${String(mode).charAt(0).toUpperCase() + String(mode).slice(1)} Research`));
  left.appendChild(brandRow);
  const topicHeadingEl = el('div', { class: 'orc10-topic-title' }, String(query || '').split(/\r?\n/)[0].slice(0, 140));
  left.appendChild(topicHeadingEl);
  head.appendChild(left);

  const rightCtrl = el('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;' });
  let activeJobId = null;
  let activeJobToken = null;
  const cancelBtn = el('button', {
    type: 'button',
    class: 'orc10-btn',
    onClick: () => {
      if (activeJobId) fetch('/api/research', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'cancel', jobId: activeJobId, jobToken: activeJobToken || undefined }) }).catch(() => {});
      if (typeof onCancel === 'function') onCancel(activeJobId);
      cancelBtn.disabled = true;
      cancelBtn.textContent = 'Stopping...';
    }
  }, 'Stop Research');
  rightCtrl.appendChild(cancelBtn);
  head.appendChild(rightCtrl);
  root.appendChild(head);

  // Live Plain-English Activity Box
  const progressBox = el('div', { class: 'orc10-progress-box' });
  const progHead = el('div', { class: 'orc10-progress-head' });
  const statusLeft = el('div', { style: 'display:flex;align-items:center;gap:8px;font-size:13.5px;font-weight:700;color:#0F172A;' });
  const liveDot = el('span', { class: 'orc10-live-dot' });
  const statusTitle = el('span', {}, 'Starting your research...');
  statusLeft.appendChild(liveDot);
  statusLeft.appendChild(statusTitle);
  progHead.appendChild(statusLeft);

  const toggleFeedBtn = el('button', {
    type: 'button',
    class: 'orc10-btn',
    style: 'padding:4px 10px;font-size:11.5px;',
    onClick: () => {
      const hidden = feedBox.style.display === 'none';
      feedBox.style.display = hidden ? 'flex' : 'none';
      toggleFeedBtn.textContent = hidden ? 'Hide Steps' : 'Show Steps';
    }
  }, 'Hide Steps');
  progHead.appendChild(toggleFeedBtn);
  progressBox.appendChild(progHead);

  const feedBox = el('div', { class: 'orc10-feed' });
  progressBox.appendChild(feedBox);
  root.appendChild(progressBox);

  const workspaceSlot = el('div');
  root.appendChild(workspaceSlot);

  if (container) container.appendChild(root);

  const activityLogs = [];
  let intentBadgeEl = null;

  function appendLogLine(message, status = 'info', phaseLabel = '') {
    activityLogs.push({ message: String(message || ''), status: String(status || 'info'), phaseLabel: String(phaseLabel || '') });
    if (phaseLabel) statusTitle.textContent = phaseLabel;
    const row = el('div', { class: 'orc10-feed-item' });
    const iconBg = status === 'done' ? '#ECFDF5' : status === 'running' ? '#EEF2FF' : status === 'error' ? '#FEF2F2' : '#F1F5F9';
    const iconFg = status === 'done' ? '#059669' : status === 'running' ? '#4F46E5' : status === 'error' ? '#DC2626' : '#64748B';
    const glyph = status === 'done' ? '✓' : status === 'running' ? '•' : status === 'error' ? '!' : '·';
    row.appendChild(el('span', { class: 'orc10-step-icon', style: `background:${iconBg};color:${iconFg};` }, glyph));
    row.appendChild(el('span', {}, String(message || '')));
    feedBox.appendChild(row);
    feedBox.scrollTop = feedBox.scrollHeight;
  }

  function renderCompletedWorkspace(dossier, reportText = '', { skipLocalSave = false } = {}) {
    cancelBtn.style.display = 'none';
    liveDot.classList.add('done');
    statusTitle.textContent = 'Research complete — verified report ready';
    feedBox.style.display = 'none';
    toggleFeedBtn.textContent = activityLogs.length ? `Show Research Steps (${activityLogs.length})` : 'Show Research Steps';
    if (!activityLogs.length) progressBox.style.display = 'none';

    if (!dossier) return;
    if (dossier.coreSearchTopic) topicHeadingEl.textContent = dossier.coreSearchTopic;
    if (dossier.intentProfile?.intentLabel && !intentBadgeEl) {
      intentBadgeEl = el('span', {
        class: 'orc10-pill',
        style: 'background:#F8FAFC;color:#3730A3;border-color:#C7D2FE;'
      }, dossier.intentProfile.intentLabel);
      brandRow.appendChild(intentBadgeEl);
    }
    const finalReport = String(reportText || dossier.report || '');
    if (!skipLocalSave) saveOracleDossier(dossier, finalReport);
    workspaceSlot.textContent = '';
    rightCtrl.textContent = '';

    // Add Export & View All Sources buttons in header
    const viewSourcesBtn = el('button', {
      type: 'button',
      class: 'orc10-btn',
      onClick: () => openSourcesDrawer(dossier)
    }, `View All Sources (${(dossier.sources || []).length})`);
    rightCtrl.appendChild(viewSourcesBtn);

    const safeSlug = String(dossier.originalQuery || dossier.query || 'oracle-report')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'oracle-report';

    const copyBtn = el('button', {
      type: 'button',
      class: 'orc10-btn',
      onClick: () => {
        if (navigator.clipboard) navigator.clipboard.writeText(buildMarkdownExport(dossier, finalReport)).catch(() => {});
        copyBtn.textContent = 'Copied!';
        setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1600);
      }
    }, 'Copy');
    rightCtrl.appendChild(copyBtn);

    rightCtrl.appendChild(el('button', {
      type: 'button',
      class: 'orc10-btn orc10-btn-primary',
      onClick: () => exportReportToPdf(dossier, finalReport, safeSlug)
    }, 'Export PDF'));

    rightCtrl.appendChild(el('button', {
      type: 'button',
      class: 'orc10-btn',
      onClick: () => triggerDownload(`${safeSlug}.md`, buildMarkdownExport(dossier, finalReport), 'text/markdown;charset=utf-8')
    }, 'Export Markdown'));

    rightCtrl.appendChild(el('button', {
      type: 'button',
      class: 'orc10-btn',
      onClick: () => triggerDownload(`${safeSlug}.html`, buildPrintableHtmlExport(dossier, finalReport), 'text/html;charset=utf-8')
    }, 'Printable Report'));

    rightCtrl.appendChild(el('button', {
      type: 'button',
      class: 'orc10-btn orc10-btn-primary',
      onClick: () => triggerDownload(`${safeSlug}-dossier.json`, JSON.stringify({ ...dossier, report: finalReport }, null, 2), 'application/json;charset=utf-8')
    }, 'Full Dossier JSON'));

    // 4-Pool Metrics Header
    const m = dossier.metrics || {};
    const kpis = el('div', { class: 'orc10-kpis' });
    const kpiItems = [
      ['Sources Discovered', String(m.discoveryPoolCount ?? (dossier.sources || []).length)],
      ['Articles Read', `${m.extractionPoolCount ?? 0} full/partial`],
      ['Verified Findings', String(m.claimsExtracted ?? (dossier.claims || []).length)],
      ['Cited in Report', String(m.bibliographyCount ?? (dossier.citedSourceIds || []).length)]
    ];
    for (const [lbl, val] of kpiItems) {
      const box = el('div', { class: 'orc10-kpi' });
      box.appendChild(el('div', { class: 'orc10-kpi-val' }, val));
      box.appendChild(el('div', { class: 'orc10-kpi-lbl' }, lbl));
      kpis.appendChild(box);
    }
    workspaceSlot.appendChild(kpis);

    // Sources Strip with Favicon Stack + View All Sources trigger
    const strip = el('div', { class: 'orc10-sources-strip' });
    const stripLeft = el('div', { style: 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;' });
    const stack = el('div', { class: 'orc10-fav-stack' });
    for (const s of (dossier.sources || []).slice(0, 7)) {
      stack.appendChild(createFaviconEl(s, 22));
    }
    stripLeft.appendChild(stack);
    stripLeft.appendChild(el('span', { style: 'font-size:13px;font-weight:600;color:#334155;' }, `${(dossier.sources || []).length} unique sources across ${m.queriesCompleted ?? 0} completed searches`));
    strip.appendChild(stripLeft);
    strip.appendChild(el('button', {
      type: 'button',
      class: 'orc10-btn',
      onClick: () => openSourcesDrawer(dossier)
    }, 'Browse All Sources →'));
    workspaceSlot.appendChild(strip);

    // 5-Tab Research Workspace
    let activeTab = 'report';
    const tabBar = el('div', { class: 'orc10-tabs' });
    const panel = el('div', { class: 'orc10-panel' });
    const tabDefs = [
      ['report', 'Research Report'],
      ['overview', 'Research Overview'],
      ['queries', `Query Explorer (${(dossier.queries || []).length})`],
      ['sources', `Source Library (${(dossier.sources || []).length})`],
      ['verification', `Evidence & Verification (${(dossier.claims || []).length})`]
    ];

    function drawTab() {
      tabBar.textContent = '';
      panel.textContent = '';
      for (const [key, label] of tabDefs) {
        tabBar.appendChild(el('button', {
          type: 'button',
          class: `orc10-tab ${activeTab === key ? 'active' : ''}`,
          onClick: () => { activeTab = key; drawTab(); }
        }, label));
      }

      if (activeTab === 'report') {
        // Inline Verification Summary Strip (3 Independent Audits — never merged into one misleading score!)
        const a = dossier.audit || {};
        const auditRow = el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;' });
        const auditBadges = [
          ['Citations & Quotes', a.auditA?.status || 'NOT_RUN'],
          ['Factual Accuracy', a.auditB?.status || 'NOT_RUN'],
          ['Topic Completeness', a.auditC?.status || 'NOT_RUN']
        ];
        for (const [lbl, st] of auditBadges) {
          const t = pillTone(st);
          auditRow.appendChild(el('span', {
            class: 'orc10-pill',
            style: `background:${t.bg};color:${t.fg};border-color:${t.bd};cursor:pointer;`,
            onClick: () => { activeTab = 'verification'; drawTab(); }
          }, `${lbl}: ${humanAuditStatusLabel(st)}`));
        }
        panel.appendChild(auditRow);

        const reportCard = el('div', { class: 'orc10-card', style: 'padding:22px 26px;background:#FFFFFF;' });
        renderEditorialReport(reportCard, finalReport, dossier, (src) => openSourcesDrawer(dossier, src.source_id));
        panel.appendChild(reportCard);

        // Unresolved Gaps Callout (honest reporting)
        if ((dossier.gaps || []).length > 0) {
          const gapCard = el('div', { class: 'orc10-card', style: 'background:#FFFBEB;border-color:#FDE68A;' });
          gapCard.appendChild(el('div', { style: 'font-weight:700;color:#92400E;margin-bottom:6px;font-size:13.5px;' }, `Open Questions & Remaining Evidence Gaps (${dossier.gaps.length})`));
          const ul = el('ul', { style: 'margin:0;padding-left:18px;color:#78350F;font-size:13px;' });
          for (const g of dossier.gaps.slice(0, 6)) {
            ul.appendChild(el('li', { style: 'margin-bottom:4px;' }, g.description));
          }
          gapCard.appendChild(ul);
          panel.appendChild(gapCard);
        }
      } else if (activeTab === 'overview') {
        // Subquestion Evidence Coverage Matrix
        const covCard = el('div', { class: 'orc10-card' });
        covCard.appendChild(el('div', { style: 'font-weight:700;font-size:14.5px;margin-bottom:10px;color:#0F172A;' }, 'Evidence Coverage by Subquestion'));
        for (const row of (dossier.coverageMatrix || [])) {
          const rEl = el('div', { style: 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:9px 0;border-top:1px solid #F1F5F9;' });
          const leftInfo = el('div', { style: 'flex:1;min-width:220px;' });
          leftInfo.appendChild(el('div', { style: 'font-weight:600;color:#0F172A;font-size:13.5px;' }, `${row.subquestion_id}: ${row.question}`));
          leftInfo.appendChild(el('div', { style: 'font-size:12px;color:#64748B;margin-top:2px;' }, `${row.claimsCount} findings · ${row.independentSourcesCount} independent sources · ${row.primarySourcesCount} primary · Next: ${row.nextAction}`));
          rEl.appendChild(leftInfo);
          const tone = pillTone(row.condition);
          rEl.appendChild(el('span', { class: 'orc10-pill', style: `background:${tone.bg};color:${tone.fg};border-color:${tone.bd};` }, row.condition.toUpperCase()));
          covCard.appendChild(rEl);
        }
        panel.appendChild(covCard);

        // 4 Independent Source Pools Breakdown
        const poolCard = el('div', { class: 'orc10-card' });
        poolCard.appendChild(el('div', { style: 'font-weight:700;font-size:14.5px;margin-bottom:8px;color:#0F172A;' }, 'Source Investigation Funnel'));
        const funnelText = `Discovery Pool: ${m.discoveryPoolCount ?? 0} unique URLs → Extraction Pool: ${m.extractionPoolCount ?? 0} read in full/partial → Evidence Pool: ${m.evidencePoolCount ?? 0} contributed verified passages → Report Bibliography: ${m.bibliographyCount ?? 0} cited.`;
        poolCard.appendChild(el('div', { style: 'font-size:13px;color:#334155;' }, funnelText));
        panel.appendChild(poolCard);
      } else if (activeTab === 'queries') {
        const livePresets = Array.isArray(dossier.liveQueryPresets) ? dossier.liveQueryPresets : [];
        if (livePresets.length) {
          const presetSection = el('div', { style: 'margin-bottom:14px;' });
          presetSection.appendChild(el('div', { style: 'font-weight:700;font-size:13.5px;color:#0F172A;margin-bottom:8px;' }, `Live Adaptive Query Presets (${livePresets.length})`));
          const pGrid = el('div', { class: 'orc10-preset-grid' });
          for (const preset of livePresets) {
            const pCard = el('div', { class: 'orc10-preset-card' });
            const pHead = el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;' });
            pHead.appendChild(el('div', { style: 'font-weight:700;font-size:13px;color:#0F172A;' }, preset.label || 'Adaptive Preset'));
            pHead.appendChild(el('span', {
              class: 'orc10-pill',
              style: 'background:#EEF2FF;color:#3730A3;border-color:#C7D2FE;font-size:10.5px;'
            }, preset.source === 'llm_live_preset' ? 'Live AI Preset' : 'Adaptive Preset'));
            pCard.appendChild(pHead);
            if (preset.rationale) {
              pCard.appendChild(el('div', { style: 'font-size:12px;color:#64748B;margin-bottom:6px;' }, preset.rationale));
            }
            const chipRow = el('div');
            for (const pq of (preset.queries || []).slice(0, 4)) {
              chipRow.appendChild(el('span', { class: 'orc10-preset-chip' }, pq));
            }
            pCard.appendChild(chipRow);
            pGrid.appendChild(pCard);
          }
          presetSection.appendChild(pGrid);
          panel.appendChild(presetSection);
        }
        const queries = dossier.queries || [];
        if (!queries.length && !livePresets.length) panel.appendChild(el('div', { class: 'orc10-card' }, 'No search queries recorded.'));
        for (const q of queries) {
          const card = el('div', { class: 'orc10-card' });
          const top = el('div', { style: 'display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:5px;' });
          top.appendChild(el('div', { style: 'font-weight:700;color:#0F172A;font-size:13.5px;' }, `${q.query_id} · ${q.category_label || q.category} (${String(q.query_class || 'investigative').replace(/_/g, ' ')})`));
          const qt = pillTone(q.status);
          top.appendChild(el('span', { class: 'orc10-pill', style: `background:${qt.bg};color:${qt.fg};border-color:${qt.bd};` }, `${q.status} · ${q.new_unique_sources ?? 0} new / ${q.sources_discovered ?? 0} hits`));
          card.appendChild(top);
          card.appendChild(el('div', { style: 'font-size:13.5px;color:#334155;font-weight:500;' }, `"${q.exact_query}"`));
          if (q.objective) card.appendChild(el('div', { style: 'font-size:12px;color:#64748B;margin-top:4px;' }, `Objective: ${q.objective}${typeof q.yield_score === 'number' ? ` · Yield Y(q): ${q.yield_score.toFixed(2)}` : ''}${q.pages_fetched > 1 ? ` · ${q.pages_fetched} pages` : ''}`));
          if (q.reviewer_note) card.appendChild(el('div', { style: 'font-size:11.5px;color:#4338CA;margin-top:2px;' }, `Query Reviewer: ${q.reviewer_note}`));
          if (q.failure_reason) card.appendChild(el('div', { style: 'font-size:12px;color:#B91C1C;margin-top:3px;' }, `Failure reason: ${q.failure_reason}`));
          panel.appendChild(card);
        }
      } else if (activeTab === 'sources') {
        const sources = dossier.sources || [];
        if (!sources.length) panel.appendChild(el('div', { class: 'orc10-card' }, 'No unique sources recorded.'));
        for (const s of sources.slice(0, 40)) {
          const card = el('div', { class: 'orc10-card' });
          const row = el('div', { style: 'display:flex;align-items:flex-start;gap:10px;' });
          row.appendChild(createFaviconEl(s, 20));
          const info = el('div', { style: 'flex:1;min-width:0;' });
          const top = el('div', { style: 'display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;' });
          top.appendChild(el('a', { href: safeHref(s.originalUrl), target: '_blank', rel: 'noopener noreferrer', style: 'font-weight:700;color:#0F172A;text-decoration:none;' }, `[${s.source_id}] ${s.title}`));
          const st = pillTone(s.extractionStatus);
          top.appendChild(el('span', { class: 'orc10-pill', style: `background:${st.bg};color:${st.fg};border-color:${st.bd};` }, humanExtractionLabel(s.extractionStatus)));
          info.appendChild(top);
          info.appendChild(el('div', { style: 'font-size:12px;color:#64748B;margin-top:3px;' }, `${s.domain} · ${humanDocTypeLabel(s.documentType)}${s.isPrimary ? ' · Primary' : ''}${s.syndicatedFromId ? ` · Syndicated from ${s.syndicatedFromId}` : ''} · Found by ${(s.discoveredByQueries || []).join(', ')}`));
          row.appendChild(info);
          card.appendChild(row);
          panel.appendChild(card);
        }
        if (sources.length > 40) {
          panel.appendChild(el('button', {
            type: 'button',
            class: 'orc10-btn',
            style: 'align-self:center;',
            onClick: () => openSourcesDrawer(dossier)
          }, `View all ${sources.length} sources in full drawer →`));
        }
      } else if (activeTab === 'verification') {
        // 3 Independent Audits side-by-side
        const a = dossier.audit || {};
        const auditGrid = el('div', { class: 'orc10-audit-grid' });
        const auditDefs = [
          ['Audit A · Citations & Quotes', a.auditA],
          ['Audit B · Factual Accuracy', a.auditB],
          ['Audit C · Topic Completeness', a.auditC]
        ];
        for (const [title, obj] of auditDefs) {
          const card = el('div', { class: 'orc10-card' });
          const st = obj?.status || 'NOT_RUN';
          const tone = pillTone(st);
          const headRow = el('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;' });
          headRow.appendChild(el('strong', { style: 'font-size:13px;color:#0F172A;' }, title));
          headRow.appendChild(el('span', { class: 'orc10-pill', style: `background:${tone.bg};color:${tone.fg};border-color:${tone.bd};` }, humanAuditStatusLabel(st)));
          card.appendChild(headRow);
          card.appendChild(el('div', { style: 'font-size:12.5px;color:#475569;' }, obj?.summary || 'Did not run.'));
          if (obj?.counterEvidenceFunnel) {
            const f = obj.counterEvidenceFunnel;
            card.appendChild(el('div', { style: 'font-size:11.5px;color:#64748B;margin-top:6px;padding-top:6px;border-top:1px solid #F1F5F9;' }, `Counter-Evidence Funnel: ${f.searchExecuted ? 'Search Ran' : 'No Search'} → ${f.resultsReturned} Hits → ${f.documentsRead} Read → ${f.relevantEvidenceFound} Claims → ${f.counterEvidenceVerified ? 'Verified' : 'Not Verified'}`));
          }
          auditGrid.appendChild(card);
        }
        panel.appendChild(auditGrid);

        // Verified Evidence Claims
        const claims = dossier.claims || [];
        const sourceById = new Map((dossier.sources || []).map(s => [s.source_id, s]));
        for (const c of claims) {
          const card = el('div', { class: 'orc10-card' });
          const top = el('div', { style: 'display:flex;justify-content:space-between;align-items:flex-start;gap:10px;' });
          top.appendChild(el('div', { style: 'font-weight:700;color:#0F172A;flex:1;' }, `${c.claim_id}: ${c.claim}`));
          const ct = pillTone(c.status);
          top.appendChild(el('span', { class: 'orc10-pill', style: `background:${ct.bg};color:${ct.fg};border-color:${ct.bd};flex-shrink:0;` }, humanClaimStatusLabel(c.status)));
          card.appendChild(top);

          const details = el('details', { style: 'margin-top:8px;' });
          details.appendChild(el('summary', { style: 'cursor:pointer;color:#4F46E5;font-size:12.5px;font-weight:600;' }, `View ${(c.evidence || []).length} verified passage(s) & ${(c.contradicting_evidence || []).length} counter-passage(s)`));
          for (const ev of (c.evidence || [])) {
            const s = sourceById.get(ev.source_id);
            const pBox = el('div', { style: 'margin-top:7px;padding:9px 12px;background:#F8FAFC;border-left:3px solid #059669;border-radius:8px;font-size:12.5px;color:#334155;' });
            pBox.appendChild(el('div', { style: 'font-weight:700;color:#0F172A;margin-bottom:3px;' }, `[${ev.source_id}${s ? ` · ${s.domain}` : ''}] ${ev.section || 'Main'} (${ev.matchType || 'verified'})`));
            pBox.appendChild(el('div', {}, `"${ev.passage}"`));
            details.appendChild(pBox);
          }
          for (const ce of (c.contradicting_evidence || [])) {
            const s = sourceById.get(ce.source_id);
            const cBox = el('div', { style: 'margin-top:7px;padding:9px 12px;background:#FEF2F2;border-left:3px solid #DC2626;border-radius:8px;font-size:12.5px;color:#7F1D1D;' });
            cBox.appendChild(el('div', { style: 'font-weight:700;margin-bottom:3px;' }, `Counter-evidence [${ce.source_id}${s ? ` · ${s.domain}` : ''}]`));
            cBox.appendChild(el('div', {}, `"${ce.passage}"`));
            details.appendChild(cBox);
          }
          card.appendChild(details);
          panel.appendChild(card);
        }
      }
    }

    drawTab();
    workspaceSlot.appendChild(tabBar);
    workspaceSlot.appendChild(panel);

    // Research Continuation Action Bar (preserves originalQuery separately from continuationInstruction!)
    if (typeof onContinue === 'function') {
      const contBar = el('div', { class: 'orc10-cont-bar' });
      contBar.appendChild(el('span', { style: 'font-size:12.5px;font-weight:700;color:#475569;margin-right:4px;' }, 'Go Deeper:'));
      const actions = [
        ['investigate_gaps', 'Investigate Missing Evidence'],
        ['challenge_finding', 'Check Counterarguments'],
        ['more_primary_sources', 'Find More Primary Sources'],
        ['update_recent', 'Check Latest Updates']
      ];
      for (const [actKey, actLabel] of actions) {
        contBar.appendChild(el('button', {
          type: 'button',
          class: 'orc10-btn',
          onClick: () => onContinue(dossier, actKey, actLabel)
        }, actLabel));
      }
      workspaceSlot.appendChild(contBar);
    }
  }

  return {
    root,
    setJobId: (id, token) => { activeJobId = id; if (token) activeJobToken = token; },
    setJobToken: (token) => { activeJobToken = token || null; },
    appendLog: appendLogLine,
    getLogs: () => activityLogs.slice(),
    complete: renderCompletedWorkspace
  };
}

/**
 * Hydrates a persisted research message directly into the full interactive
 * light editorial workspace (identical UI on reload, revisit, or cloud sync).
 */
export function renderSavedOracleWorkspace(container, payload, { onContinue = null } = {}) {
  if (!container || !payload || !payload.dossier) return null;
  const dossier = payload.dossier;
  const reportText = String(payload.report || dossier.report || '');
  const term = createOracleLiveTerminal(container, {
    query: dossier.coreSearchTopic || dossier.originalQuery || dossier.query || 'Research Report',
    mode: dossier.mode || 'standard',
    onContinue
  });
  if (dossier.jobId) term.setJobId(dossier.jobId);
  if (Array.isArray(payload.activityLogs) && payload.activityLogs.length) {
    for (const logItem of payload.activityLogs) {
      if (logItem?.message) term.appendLog(logItem.message, logItem.status || 'done', logItem.phaseLabel || '');
    }
  }
  term.complete(dossier, reportText, { skipLocalSave: true });
  return term;
}

export const ArixOracleUI = {
  createOracleLiveTerminal,
  renderSavedOracleWorkspace,
  openSourcesDrawer,
  saveOracleDossier,
  listSavedOracleDossiers,
  getSavedOracleDossier,
  buildCompactOraclePayload,
  encodeOracleContentEnvelope,
  decodeOracleContentEnvelope,
  stripOracleContentEnvelope,
  buildMarkdownExport,
  buildPrintableHtmlExport,
  exportReportToPdf
};

if (typeof window !== 'undefined') {
  window.ArixOracleUI = ArixOracleUI;
  try {
    window.dispatchEvent(new CustomEvent('arix-oracle-ui-ready'));
  } catch {}
}
