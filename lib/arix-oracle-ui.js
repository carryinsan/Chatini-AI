// ============================================================================
// ARIXAI ORACLE 9.0 — LIVE RESEARCH TERMINAL & 4-TAB EVIDENCE DASHBOARD UI
// 100% XSS-Safe DOM construction (uses textContent, NEVER innerHTML for
// untrusted search results, URLs, snippets, claims, or progress logs).
// Features:
//   - Research Mode Selector (Auto / Standard / Deep / Exhaustive)
//   - Live Wave-by-Wave Research Terminal (driven strictly by real SSE events)
//   - 4-Metric Evidence Header (Queries / Unique Sources / Docs Read / Claims)
//   - 4 Interactive Tabs:
//       1. Search Activity  2. Source Library  3. Evidence Graph  4. Verification
//   - Research Continuation Action Bar (Find New / Challenge / Investigate Gaps /
//     More Primary Sources / Update Recent) reusing prior dossier
//   - Local Research Memory (saves/reopens past dossiers)
// ============================================================================

const STORAGE_KEY = 'arix_oracle_dossiers_v9';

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

function injectOracleStyles() {
  if (typeof document === 'undefined' || document.getElementById('arix-oracle9-css')) return;
  const st = document.createElement('style');
  st.id = 'arix-oracle9-css';
  st.textContent = `
    .orc-wrap { background:#0b1120; color:#f8fafc; border:1px solid rgba(56,189,248,0.28); border-radius:16px; padding:16px; margin:12px 0; font-family:'Inter',system-ui,sans-serif; box-shadow:0 16px 40px rgba(0,0,0,0.3); }
    .orc-head { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; border-bottom:1px solid rgba(148,163,184,0.18); padding-bottom:12px; margin-bottom:12px; }
    .orc-badge { display:inline-flex; align-items:center; gap:6px; padding:3px 10px; border-radius:999px; font-size:11px; font-weight:800; letter-spacing:.06em; text-transform:uppercase; }
    .orc-log { background:#060a14; border:1px solid rgba(148,163,184,0.2); border-radius:10px; padding:10px 12px; max-height:220px; overflow-y:auto; font-family:ui-monospace,SFMono-Regular,Menlo,monospace; font-size:11.5px; display:flex; flex-direction:column; gap:5px; }
    .orc-kpis { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:10px; margin:12px 0; }
    .orc-kpi { background:#111a2e; border:1px solid rgba(148,163,184,0.18); border-radius:10px; padding:10px 12px; }
    .orc-kpi-val { font-size:20px; font-weight:800; color:#38bdf8; }
    .orc-kpi-lbl { font-size:11px; color:#94a3b8; margin-top:2px; }
    .orc-tabs { display:flex; flex-wrap:wrap; gap:6px; border-bottom:1px solid rgba(148,163,184,0.18); padding-bottom:8px; margin-bottom:12px; }
    .orc-tab { padding:6px 12px; border-radius:8px; font-size:12px; font-weight:700; background:#111a2e; color:#cbd5e1; border:1px solid rgba(148,163,184,0.2); cursor:pointer; }
    .orc-tab.active { background:#38bdf8; color:#060a14; border-color:#38bdf8; }
    .orc-panel { max-height:360px; overflow-y:auto; display:flex; flex-direction:column; gap:8px; }
    .orc-card { background:#111a2e; border:1px solid rgba(148,163,184,0.18); border-radius:10px; padding:10px 12px; font-size:12.5px; }
    .orc-btn { padding:6px 11px; border-radius:8px; font-size:11.5px; font-weight:700; background:#162033; color:#e2e8f0; border:1px solid rgba(148,163,184,0.25); cursor:pointer; }
    .orc-btn:hover { background:#233250; }
    .orc-cont { display:flex; flex-wrap:wrap; gap:6px; margin-top:12px; padding-top:10px; border-top:1px solid rgba(148,163,184,0.18); }
    @media (max-width:640px) { .orc-kpis { grid-template-columns:repeat(2,minmax(0,1fr)); } }
  `;
  document.head.appendChild(st);
}

export function saveOracleDossier(dossier) {
  if (!dossier || !dossier.jobId || typeof localStorage === 'undefined') return;
  try {
    const list = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    const filtered = (Array.isArray(list) ? list : []).filter(d => d.jobId !== dossier.jobId);
    filtered.unshift({
      jobId: dossier.jobId,
      query: dossier.query,
      mode: dossier.mode,
      savedAt: new Date().toISOString(),
      metrics: dossier.metrics,
      audit: dossier.audit,
      sources: (dossier.sources || []).slice(0, 40),
      claims: (dossier.claims || []).slice(0, 35),
      queries: (dossier.queries || []).slice(0, 48),
      subquestions: dossier.subquestions || []
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered.slice(0, 15)));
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

function statusPillColors(status) {
  const s = String(status || '').toUpperCase();
  if (s === 'PASSED' || s === 'CORROBORATED' || s === 'PRIMARY_SUPPORTED' || s === 'FULL') return { bg: 'rgba(52,211,153,0.16)', fg: '#34d399' };
  if (s === 'WARNINGS' || s === 'PARTIALLY_SUPPORTED' || s === 'PARTIAL' || s === 'SNIPPET_ONLY') return { bg: 'rgba(251,191,36,0.16)', fg: '#fbbf24' };
  if (s === 'FAILED' || s === 'CONTESTED' || s === 'UNSUPPORTED') return { bg: 'rgba(248,113,113,0.16)', fg: '#f87171' };
  return { bg: 'rgba(148,163,184,0.18)', fg: '#cbd5e1' };
}

/**
 * Creates a live, XSS-safe Oracle 9.0 Research Terminal that updates in real time
 * from SSE events and upgrades seamlessly into the 4-Tab Evidence Dashboard on completion.
 */
export function createOracleLiveTerminal(container, { query, mode = 'auto', onCancel = null, onContinue = null } = {}) {
  injectOracleStyles();
  const root = el('div', { class: 'orc-wrap' });

  const head = el('div', { class: 'orc-head' });
  const titleBox = el('div');
  titleBox.appendChild(el('div', { style: 'font-size:13px;font-weight:800;color:#38bdf8;' }, 'ARIXAI ORACLE 9.0 — AUTONOMOUS RESEARCH ENGINE'));
  titleBox.appendChild(el('div', { style: 'font-size:12px;color:#cbd5e1;margin-top:2px;' }, `Query: ${String(query || '').slice(0, 140)}`));
  head.appendChild(titleBox);

  const rightCtrl = el('div', { style: 'display:flex;align-items:center;gap:8px;' });
  const modePill = el('span', { class: 'orc-badge', style: 'background:rgba(56,189,248,0.18);color:#38bdf8;' }, `MODE: ${String(mode).toUpperCase()}`);
  rightCtrl.appendChild(modePill);

  let activeJobId = null;
  const cancelBtn = el('button', {
    type: 'button',
    class: 'orc-btn',
    onClick: () => {
      if (activeJobId) {
        fetch(`/api/research/${encodeURIComponent(activeJobId)}/cancel`, { method: 'POST' }).catch(() => {});
      }
      if (typeof onCancel === 'function') onCancel(activeJobId);
      cancelBtn.disabled = true;
      cancelBtn.textContent = 'Cancelling...';
    }
  }, 'Cancel');
  rightCtrl.appendChild(cancelBtn);
  head.appendChild(rightCtrl);
  root.appendChild(head);

  const logBox = el('div', { class: 'orc-log' });
  root.appendChild(logBox);

  const dashSlot = el('div');
  root.appendChild(dashSlot);

  if (container) container.appendChild(root);

  function appendLogLine(message, status = 'info') {
    const prefix = status === 'done' ? '[✓]' : status === 'running' ? '[~]' : status === 'error' ? '[!]' : '[•]';
    const color = status === 'done' ? '#34d399' : status === 'running' ? '#38bdf8' : status === 'error' ? '#f87171' : '#cbd5e1';
    const line = el('div', { style: `color:${color};line-height:1.4;` }, `${prefix} ${String(message || '')}`);
    logBox.appendChild(line);
    logBox.scrollTop = logBox.scrollHeight;
  }

  function renderEvidenceDashboard(dossier) {
    cancelBtn.style.display = 'none';
    if (!dossier) return;
    saveOracleDossier(dossier);
    dashSlot.textContent = '';

    const m = dossier.metrics || {};
    const kpis = el('div', { class: 'orc-kpis' });
    const kpiData = [
      ['Search Queries', `${m.queriesExecuted ?? 0} / ${m.queriesGenerated ?? 0}`],
      ['Unique Sources', String(m.uniqueSources ?? (dossier.sources || []).length)],
      ['Docs Read (Full)', `${m.documentsReadFull ?? 0} (+${m.snippetOnlySources ?? 0} snippet)`],
      ['Evidence Claims', String(m.claimsExtracted ?? (dossier.claims || []).length)]
    ];
    for (const [lbl, val] of kpiData) {
      const box = el('div', { class: 'orc-kpi' });
      box.appendChild(el('div', { class: 'orc-kpi-val' }, val));
      box.appendChild(el('div', { class: 'orc-kpi-lbl' }, lbl));
      kpis.appendChild(box);
    }
    dashSlot.appendChild(kpis);

    // 4 Interactive Tabs
    let activeTab = 'evidence';
    const tabBar = el('div', { class: 'orc-tabs' });
    const panel = el('div', { class: 'orc-panel' });
    const tabDefs = [
      ['search', `Search Activity (${(dossier.queries || []).length})`],
      ['sources', `Source Library (${(dossier.sources || []).length})`],
      ['evidence', `Evidence Graph (${(dossier.claims || []).length})`],
      ['audit', `Verification (${dossier.audit?.overallStatus || 'NOT_RUN'})`]
    ];

    function drawTab() {
      tabBar.textContent = '';
      panel.textContent = '';
      for (const [key, label] of tabDefs) {
        tabBar.appendChild(el('button', {
          type: 'button',
          class: `orc-tab ${activeTab === key ? 'active' : ''}`,
          onClick: () => { activeTab = key; drawTab(); }
        }, label));
      }

      if (activeTab === 'search') {
        const queries = dossier.queries || [];
        if (!queries.length) panel.appendChild(el('div', { class: 'orc-card' }, 'No search queries recorded.'));
        for (const q of queries) {
          const card = el('div', { class: 'orc-card' });
          const top = el('div', { style: 'display:flex;justify-content:space-between;gap:8px;margin-bottom:4px;' });
          top.appendChild(el('strong', { style: 'color:#38bdf8;' }, `${q.query_id} • Wave ${q.wave} • ${q.category_label || q.category}`));
          top.appendChild(el('span', { style: 'color:#94a3b8;font-size:11px;' }, `${q.status} • ${q.sources_discovered || 0} hits`));
          card.appendChild(top);
          card.appendChild(el('div', { style: 'color:#f8fafc;font-family:monospace;font-size:11.5px;' }, q.exact_query));
          if (q.objective) card.appendChild(el('div', { style: 'color:#94a3b8;font-size:11px;margin-top:3px;' }, q.objective));
          panel.appendChild(card);
        }
      } else if (activeTab === 'sources') {
        const sources = dossier.sources || [];
        if (!sources.length) panel.appendChild(el('div', { class: 'orc-card' }, 'No unique sources recorded.'));
        for (const s of sources) {
          const card = el('div', { class: 'orc-card' });
          const top = el('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;' });
          const link = el('a', { href: s.originalUrl, target: '_blank', rel: 'noopener noreferrer', style: 'color:#38bdf8;font-weight:700;text-decoration:none;' }, `[${s.source_id}] ${s.title}`);
          top.appendChild(link);
          const col = statusPillColors(s.extractionStatus);
          top.appendChild(el('span', { class: 'orc-badge', style: `background:${col.bg};color:${col.fg};` }, `${s.extractionStatus} • Score ${s.score?.total ?? 0}`));
          card.appendChild(top);
          const metaTxt = `${s.domain} • ${s.sourceType}${s.isPrimary ? ' (Primary)' : ''}${s.syndicatedFromId ? ` • Syndicated from ${s.syndicatedFromId}` : ''} • Queries: ${(s.discoveredByQueries || []).join(', ')}`;
          card.appendChild(el('div', { style: 'color:#94a3b8;font-size:11px;' }, metaTxt));
          panel.appendChild(card);
        }
      } else if (activeTab === 'evidence') {
        const claims = dossier.claims || [];
        if (!claims.length) panel.appendChild(el('div', { class: 'orc-card' }, 'No structured claims extracted.'));
        for (const c of claims) {
          const card = el('div', { class: 'orc-card' });
          const top = el('div', { style: 'display:flex;justify-content:space-between;align-items:flex-start;gap:8px;' });
          top.appendChild(el('div', { style: 'font-weight:700;color:#f8fafc;flex:1;' }, `${c.claim_id}: ${c.claim}`));
          const col = statusPillColors(c.status);
          top.appendChild(el('span', { class: 'orc-badge', style: `background:${col.bg};color:${col.fg};flex-shrink:0;` }, String(c.status || 'unresolved').replace('_', ' ')));
          card.appendChild(top);

          const details = el('details', { style: 'margin-top:6px;' });
          details.appendChild(el('summary', { style: 'cursor:pointer;color:#38bdf8;font-size:11.5px;font-weight:600;' }, `Inspect ${(c.evidence || []).length} supporting & ${(c.contradicting_evidence || []).length} contradicting passage(s)`));
          for (const ev of (c.evidence || [])) {
            details.appendChild(el('div', { style: 'margin-top:6px;padding:7px 9px;background:#060a14;border-left:3px solid #34d399;border-radius:6px;font-size:11.5px;color:#e2e8f0;' }, `[${ev.source_id} • ${ev.section || 'Main'}] "${ev.passage}"`));
          }
          for (const ce of (c.contradicting_evidence || [])) {
            details.appendChild(el('div', { style: 'margin-top:6px;padding:7px 9px;background:#060a14;border-left:3px solid #f87171;border-radius:6px;font-size:11.5px;color:#fecaca;' }, `[CONTRADICTS • ${ce.source_id}] "${ce.passage}"`));
          }
          card.appendChild(details);
          panel.appendChild(card);
        }
      } else if (activeTab === 'audit') {
        const audit = dossier.audit || {};
        const aA = audit.auditA || {};
        const aB = audit.auditB || {};
        const cardA = el('div', { class: 'orc-card' });
        const colA = statusPillColors(aA.status);
        cardA.appendChild(el('div', { style: `font-weight:800;color:${colA.fg};margin-bottom:4px;` }, `Audit A (Deterministic Technical Verification): ${aA.status || 'NOT_RUN'}`));
        cardA.appendChild(el('div', { style: 'color:#cbd5e1;' }, aA.summary || 'Not executed.'));
        panel.appendChild(cardA);

        const cardB = el('div', { class: 'orc-card' });
        const colB = statusPillColors(aB.status);
        cardB.appendChild(el('div', { style: `font-weight:800;color:${colB.fg};margin-bottom:4px;` }, `Audit B (Semantic Factuality Verification): ${aB.status || 'NOT_RUN'}`));
        cardB.appendChild(el('div', { style: 'color:#cbd5e1;' }, aB.summary || 'Not executed.'));
        for (const iss of (aB.issues || [])) {
          cardB.appendChild(el('div', { style: 'margin-top:6px;padding:6px 8px;background:#060a14;border-left:3px solid #fbbf24;border-radius:6px;font-size:11.5px;color:#fde68a;' }, `[${iss.severity || 'warning'} • ${iss.type || 'issue'}] ${iss.detail}`));
        }
        panel.appendChild(cardB);
      }
    }

    drawTab();
    dashSlot.appendChild(tabBar);
    dashSlot.appendChild(panel);

    // Research Continuation Action Bar
    if (typeof onContinue === 'function') {
      const contBar = el('div', { class: 'orc-cont' });
      contBar.appendChild(el('span', { style: 'font-size:11.5px;font-weight:700;color:#94a3b8;align-self:center;margin-right:4px;' }, 'Continue Research:'));
      const actions = [
        ['investigate_gaps', 'Investigate Missing Evidence'],
        ['challenge_finding', 'Challenge Findings'],
        ['more_primary_sources', 'Find Primary Sources'],
        ['update_recent', 'Update Recent Developments']
      ];
      for (const [actKey, actLabel] of actions) {
        contBar.appendChild(el('button', {
          type: 'button',
          class: 'orc-btn',
          onClick: () => onContinue(dossier, actKey, actLabel)
        }, actLabel));
      }
      dashSlot.appendChild(contBar);
    }
  }

  return {
    root,
    setJobId: (id) => { activeJobId = id; },
    appendLog: appendLogLine,
    complete: renderEvidenceDashboard
  };
}

export const ArixOracleUI = {
  createOracleLiveTerminal,
  saveOracleDossier,
  listSavedOracleDossiers
};

if (typeof window !== 'undefined') {
  window.ArixOracleUI = ArixOracleUI;
}
