/**
 * Arix AI Studio Pro v5 — Adaptive Personal Intelligence Engine
 * Modular runtime for:
 *  1. Contextual Adaptive Intelligence (domain styles, subject knowledge, provenance, 90-day expiry, 3 scopes)
 *  2. Structured Context Graph (searchable, editable, linked personal/project knowledge entities)
 *  3. Adaptive Quick-Dock Interface (privacy-gated tool usage learning + manual workflow override)
 *  4. Outcome-Based Learning (Solved / Partially / Not Solved / Different Approach feedback loop)
 *  5. Cross-Session Continuity Briefing (optional, dismissible "Pick Up Where You Left Off" card)
 */

const EXPIRY_MS = 90 * 24 * 60 * 60 * 1000; // 90 days for stale inferred items

const DOMAINS = ['programming', 'research', 'writing', 'business', 'study', 'general'];

const GRAPH_TYPES = [
  'project',
  'goal',
  'decision',
  'task',
  'document',
  'research',
  'preference',
  'conversation'
];

const DEFAULT_DOMAIN_STYLES = {
  programming: 'Code-first, production-ready, concise explanations with edge cases highlighted.',
  research: 'Evidence-led, structured synthesis with clear caveats and source separation.',
  writing: 'Clean, natural cadence tailored to audience and tone without filler.',
  business: 'Executive-ready, decision-oriented, concrete numbers and trade-offs.',
  study: 'Intuitive step-by-step mental models, examples, and active recall checks.',
  general: 'Direct, clear, practical, and tailored to immediate intent.'
};

const WORKFLOW_PRESETS = {
  auto: { label: 'Auto-Adapt (Learns Usage)', tools: [] },
  engineering: { label: 'Engineering & Code', tools: ['code_debug', 'arch_design', 'context_graph', 'deep_research'] },
  research: { label: 'Deep Research & Analysis', tools: ['deep_research', 'context_graph', 'compare_matrix', 'summarize_doc'] },
  writing: { label: 'Writing & Editorial', tools: ['draft_polish', 'tone_adapt', 'summarize_doc', 'context_graph'] },
  business: { label: 'Business & Strategy', tools: ['biz_strategy', 'compare_matrix', 'context_graph', 'deep_research'] },
  study: { label: 'Study & Mastery', tools: ['study_coach', 'visual_explainer', 'context_graph', 'deep_research'] }
};

const TOOL_CATALOG = [
  { id: 'code_debug', label: 'Code & Debug', icon: '⌘', prompt: 'Help me architect or debug this code with production-grade precision: ' },
  { id: 'deep_research', label: 'Deep Analysis', icon: '◎', prompt: 'Conduct a structured, evidence-led analysis on: ' },
  { id: 'arch_design', label: 'System Design', icon: '⬡', prompt: 'Design a scalable architecture and trade-off comparison for: ' },
  { id: 'draft_polish', label: 'Draft & Polish', icon: '✎', prompt: 'Write and refine a crisp, high-impact piece for: ' },
  { id: 'biz_strategy', label: 'Strategy Brief', icon: '◈', prompt: 'Create an executive strategy brief with concrete numbers and risks for: ' },
  { id: 'study_coach', label: 'Study & Drill', icon: '△', prompt: 'Teach me step-by-step with intuition, formulas, and a quick quiz on: ' },
  { id: 'compare_matrix', label: 'Compare Options', icon: '⊞', prompt: 'Compare these options across key criteria and recommend the best choice: ' },
  { id: 'visual_explainer', label: 'Visual Explainer', icon: '✦', prompt: 'Explain this interactively with clear visual structure: ' },
  { id: 'summarize_doc', label: 'Synthesize', icon: '▤', prompt: 'Distill the key decisions, risks, and action items from: ' },
  { id: 'tone_adapt', label: 'Rewrite Tone', icon: '⇄', prompt: 'Rewrite this to match my preferred communication style: ' },
  { id: 'context_graph', label: 'Context Graph', icon: '◉', action: 'open_graph' }
];

function makeId(prefix = 'v5') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function cleanStr(val, max = 300) {
  return String(val ?? '').trim().slice(0, max);
}

export const ArixV5Core = {
  DOMAINS,
  GRAPH_TYPES,
  DEFAULT_DOMAIN_STYLES,
  WORKFLOW_PRESETS,
  TOOL_CATALOG,
  EXPIRY_MS,

  ensureV5State(profile) {
    const p = (profile && typeof profile === 'object') ? profile : {};
    if (!p.v5_intelligence || typeof p.v5_intelligence !== 'object') {
      p.v5_intelligence = {};
    }
    const intel = p.v5_intelligence;
    if (!intel.domain_preferences || typeof intel.domain_preferences !== 'object') {
      intel.domain_preferences = {};
    }
    if (!Array.isArray(intel.knowledge)) intel.knowledge = [];
    if (!intel.scopes || typeof intel.scopes !== 'object') {
      intel.scopes = { personal: '', project: '', session: '' };
    }
    if (!intel.tool_usage || typeof intel.tool_usage !== 'object') {
      intel.tool_usage = {};
    }
    if (typeof intel.workflow_override !== 'string') {
      intel.workflow_override = 'auto';
    }
    if (typeof intel.adaptation_enabled !== 'boolean') {
      intel.adaptation_enabled = true;
    }

    if (!p.v5_context_graph || typeof p.v5_context_graph !== 'object') {
      p.v5_context_graph = { nodes: [], edges: [] };
    }
    if (!Array.isArray(p.v5_context_graph.nodes)) p.v5_context_graph.nodes = [];
    if (!Array.isArray(p.v5_context_graph.edges)) p.v5_context_graph.edges = [];

    if (!p.v5_outcomes || typeof p.v5_outcomes !== 'object') {
      p.v5_outcomes = { records: [] };
    }
    if (!Array.isArray(p.v5_outcomes.records)) p.v5_outcomes.records = [];

    return p;
  },

  detectDomain(text) {
    const q = String(text || '').toLowerCase();
    if (!q) return 'general';
    const scores = {
      programming: 0,
      research: 0,
      writing: 0,
      business: 0,
      study: 0
    };
    const rules = {
      programming: /\b(code|bug|debug|error|api|sql|react|node|python|javascript|typescript|css|html|regex|docker|git|deploy|vercel|supabase|redis|function|async|schema|database|refactor|endpoint|cors|jwt|auth)\b/g,
      research: /\b(research|paper|study|evidence|citation|compare|benchmark|literature|methodology|hypothesis|analysis|meta-analysis|dataset|statistics|findings|source)\b/g,
      writing: /\b(write|draft|essay|email|blog|article|rewrite|proofread|copywriting|tone|headline|story|speech|letter|script|polish|summarize)\b/g,
      business: /\b(revenue|pricing|gtm|marketing|pitch|investor|kpi|okr|strategy|roadmap|budget|roi|churn|cac|ltv|sales|contract|proposal|forecast|quarter|q[1-4]|startup)\b/g,
      study: /\b(explain|teach|quiz|exam|homework|formula|theorem|calculus|physics|chemistry|biology|history|flashcard|learn|derive|proof|intuition|concept|chapter)\b/g
    };
    for (const [domain, re] of Object.entries(rules)) {
      const m = q.match(re);
      if (m) scores[domain] = m.length;
    }
    let best = 'general';
    let max = 0;
    for (const [domain, score] of Object.entries(scores)) {
      if (score > max) {
        max = score;
        best = domain;
      }
    }
    return best;
  },

  pruneExpiredInferred(profile, now = Date.now()) {
    const p = this.ensureV5State(profile);
    let pruned = 0;
    const beforeK = p.v5_intelligence.knowledge.length;
    p.v5_intelligence.knowledge = p.v5_intelligence.knowledge.filter((item) => {
      if (!item || typeof item !== 'object') return false;
      if (item.provenance === 'user_confirmed') return true;
      const ts = Number(item.updatedAt || item.createdAt || 0);
      if (!ts) return true;
      return (now - ts) <= EXPIRY_MS;
    });
    pruned += beforeK - p.v5_intelligence.knowledge.length;

    for (const domain of Object.keys(p.v5_intelligence.domain_preferences)) {
      const pref = p.v5_intelligence.domain_preferences[domain];
      if (pref && typeof pref === 'object' && pref.provenance !== 'user_confirmed') {
        const ts = Number(pref.updatedAt || 0);
        if (ts && (now - ts) > EXPIRY_MS) {
          delete p.v5_intelligence.domain_preferences[domain];
          pruned++;
        }
      }
    }
    return pruned;
  },

  setDomainPreference(profile, domain, style, provenance = 'user_confirmed') {
    const p = this.ensureV5State(profile);
    const d = DOMAINS.includes(domain) ? domain : 'general';
    const text = cleanStr(style, 260);
    if (!text) {
      delete p.v5_intelligence.domain_preferences[d];
      return null;
    }
    p.v5_intelligence.domain_preferences[d] = {
      style: text,
      provenance: provenance === 'user_confirmed' ? 'user_confirmed' : 'inferred',
      updatedAt: Date.now()
    };
    return p.v5_intelligence.domain_preferences[d];
  },

  upsertKnowledge(profile, { subject, level = 'intermediate', confidence = 0.75, provenance = 'inferred' }) {
    const p = this.ensureV5State(profile);
    const cleanSubj = cleanStr(subject, 80);
    if (!cleanSubj) return null;
    const validLevels = ['beginner', 'intermediate', 'advanced', 'expert'];
    const normLevel = validLevels.includes(level) ? level : 'intermediate';
    const normConf = Math.max(0.1, Math.min(1, Number(confidence) || 0.75));
    const normProv = provenance === 'user_confirmed' ? 'user_confirmed' : 'inferred';

    const existing = p.v5_intelligence.knowledge.find(
      (k) => k.subject.toLowerCase() === cleanSubj.toLowerCase()
    );
    if (existing) {
      if (existing.provenance === 'user_confirmed' && normProv === 'inferred') {
        // Never silently overwrite user-confirmed calibration with an inference
        return existing;
      }
      existing.level = normLevel;
      existing.confidence = normProv === 'user_confirmed' ? 1.0 : normConf;
      existing.provenance = normProv;
      existing.updatedAt = Date.now();
      return existing;
    }
    const entry = {
      id: makeId('kn'),
      subject: cleanSubj,
      level: normLevel,
      confidence: normProv === 'user_confirmed' ? 1.0 : normConf,
      provenance: normProv,
      updatedAt: Date.now()
    };
    p.v5_intelligence.knowledge.unshift(entry);
    if (p.v5_intelligence.knowledge.length > 40) {
      p.v5_intelligence.knowledge = p.v5_intelligence.knowledge.slice(0, 40);
    }
    return entry;
  },

  removeKnowledge(profile, id) {
    const p = this.ensureV5State(profile);
    p.v5_intelligence.knowledge = p.v5_intelligence.knowledge.filter((k) => k.id !== id);
  },

  setScopeNote(profile, scope, text) {
    const p = this.ensureV5State(profile);
    if (!['personal', 'project', 'session'].includes(scope)) return;
    p.v5_intelligence.scopes[scope] = cleanStr(text, 400);
  },

  addGraphNode(profile, { type = 'decision', title, summary = '', tags = [], linkedChatId = null, linkedProjectId = null, provenance = 'user_confirmed' }) {
    const p = this.ensureV5State(profile);
    const cleanTitle = cleanStr(title, 120);
    if (!cleanTitle) return null;
    const normType = GRAPH_TYPES.includes(type) ? type : 'decision';
    const normTags = (Array.isArray(tags) ? tags : String(tags || '').split(','))
      .map((t) => cleanStr(t, 32).toLowerCase())
      .filter(Boolean)
      .slice(0, 8);

    const existing = p.v5_context_graph.nodes.find(
      (n) => n.type === normType && n.title.toLowerCase() === cleanTitle.toLowerCase()
    );
    if (existing) {
      existing.summary = cleanStr(summary || existing.summary, 360);
      existing.tags = Array.from(new Set([...(existing.tags || []), ...normTags])).slice(0, 8);
      if (linkedChatId) existing.linkedChatId = linkedChatId;
      if (linkedProjectId) existing.linkedProjectId = linkedProjectId;
      existing.updatedAt = Date.now();
      return existing;
    }

    const node = {
      id: makeId('cg'),
      type: normType,
      title: cleanTitle,
      summary: cleanStr(summary, 360),
      tags: normTags,
      linkedChatId: linkedChatId || null,
      linkedProjectId: linkedProjectId || null,
      provenance: provenance === 'user_confirmed' ? 'user_confirmed' : 'inferred',
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    p.v5_context_graph.nodes.unshift(node);

    // Auto-create edges to existing nodes sharing tags or project
    for (const other of p.v5_context_graph.nodes) {
      if (other.id === node.id) continue;
      const sharedTag = normTags.some((t) => (other.tags || []).includes(t));
      const sharedProj = linkedProjectId && other.linkedProjectId === linkedProjectId;
      if (sharedTag || sharedProj) {
        p.v5_context_graph.edges.unshift({
          from: node.id,
          to: other.id,
          relation: sharedProj ? 'same_project' : 'related_topic',
          createdAt: Date.now()
        });
      }
    }
    if (p.v5_context_graph.nodes.length > 150) {
      p.v5_context_graph.nodes = p.v5_context_graph.nodes.slice(0, 150);
      const validIds = new Set(p.v5_context_graph.nodes.map((n) => n.id));
      p.v5_context_graph.edges = p.v5_context_graph.edges.filter((e) => validIds.has(e.from) && validIds.has(e.to));
    }
    if (p.v5_context_graph.edges.length > 300) {
      p.v5_context_graph.edges = p.v5_context_graph.edges.slice(0, 300);
    }
    return node;
  },

  updateGraphNode(profile, id, patch) {
    const p = this.ensureV5State(profile);
    const node = p.v5_context_graph.nodes.find((n) => n.id === id);
    if (!node) return null;
    if (patch.title !== undefined) node.title = cleanStr(patch.title, 120) || node.title;
    if (patch.summary !== undefined) node.summary = cleanStr(patch.summary, 360);
    if (patch.type && GRAPH_TYPES.includes(patch.type)) node.type = patch.type;
    if (patch.tags !== undefined) {
      node.tags = (Array.isArray(patch.tags) ? patch.tags : String(patch.tags).split(','))
        .map((t) => cleanStr(t, 32).toLowerCase())
        .filter(Boolean)
        .slice(0, 8);
    }
    node.updatedAt = Date.now();
    return node;
  },

  removeGraphNode(profile, id) {
    const p = this.ensureV5State(profile);
    p.v5_context_graph.nodes = p.v5_context_graph.nodes.filter((n) => n.id !== id);
    p.v5_context_graph.edges = p.v5_context_graph.edges.filter((e) => e.from !== id && e.to !== id);
  },

  searchGraph(profile, query = '', typeFilter = 'all') {
    const p = this.ensureV5State(profile);
    const q = String(query || '').trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter((t) => t.length > 1) : [];
    return p.v5_context_graph.nodes
      .filter((n) => (typeFilter === 'all' || !typeFilter) ? true : n.type === typeFilter)
      .map((n) => {
        if (!tokens.length) return { node: n, score: 1 };
        const hay = `${n.title} ${n.summary} ${(n.tags || []).join(' ')} ${n.type}`.toLowerCase();
        let score = 0;
        for (const tok of tokens) {
          if (n.title.toLowerCase().includes(tok)) score += 3;
          else if ((n.tags || []).some((t) => t.includes(tok))) score += 2;
          else if (hay.includes(tok)) score += 1;
        }
        return { node: n, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => (b.score - a.score) || ((b.node.updatedAt || 0) - (a.node.updatedAt || 0)))
      .map((item) => item.node);
  },

  recordOutcome(profile, { domain = 'general', status, approach = '', query = '', messageId = null }) {
    const p = this.ensureV5State(profile);
    const valid = ['solved', 'partial', 'not_solved', 'different_approach'];
    if (!valid.includes(status)) return null;
    const rec = {
      id: makeId('out'),
      domain: DOMAINS.includes(domain) ? domain : 'general',
      status,
      approach: cleanStr(approach, 180),
      query: cleanStr(query, 140),
      messageId: messageId || null,
      ts: Date.now()
    };
    p.v5_outcomes.records.unshift(rec);
    if (p.v5_outcomes.records.length > 80) {
      p.v5_outcomes.records = p.v5_outcomes.records.slice(0, 80);
    }
    return rec;
  },

  trackToolUsage(profile, toolId, saveDataEnabled = true) {
    const p = this.ensureV5State(profile);
    if (!saveDataEnabled) return false;
    if (!toolId) return false;
    p.v5_intelligence.tool_usage[toolId] = (Number(p.v5_intelligence.tool_usage[toolId]) || 0) + 1;
    return true;
  },

  getTopTools(profile, limit = 5) {
    const p = this.ensureV5State(profile);
    const override = p.v5_intelligence.workflow_override || 'auto';
    if (override !== 'auto' && WORKFLOW_PRESETS[override]) {
      const presetIds = WORKFLOW_PRESETS[override].tools;
      const ordered = presetIds
        .map((id) => TOOL_CATALOG.find((t) => t.id === id))
        .filter(Boolean);
      return ordered.slice(0, limit);
    }
    const usage = p.v5_intelligence.tool_usage || {};
    const ranked = [...TOOL_CATALOG].sort((a, b) => {
      const ua = Number(usage[a.id]) || 0;
      const ub = Number(usage[b.id]) || 0;
      if (ub !== ua) return ub - ua;
      return 0;
    });
    const top = ranked.slice(0, limit - 1);
    const cg = TOOL_CATALOG.find((t) => t.id === 'context_graph');
    if (cg && !top.some((t) => t.id === 'context_graph')) top.push(cg);
    return top.slice(0, limit);
  },

  buildPromptContext(profile, query, opts = {}) {
    const p = this.ensureV5State(profile);
    this.pruneExpiredInferred(p);
    const activeDomain = this.detectDomain(query);
    if (p.v5_intelligence.adaptation_enabled === false) {
      return {
        activeDomain,
        domainStyle: DEFAULT_DOMAIN_STYLES.general,
        knowledgeLevels: [],
        scopeSummary: '',
        graphNodes: [],
        outcomeGuidance: [],
        adaptationReasons: ['Adaptation paused in Settings']
      };
    }
    const prefObj = p.v5_intelligence.domain_preferences[activeDomain];
    const domainStyle = prefObj?.style || DEFAULT_DOMAIN_STYLES[activeDomain] || DEFAULT_DOMAIN_STYLES.general;

    const knowledgeLevels = p.v5_intelligence.knowledge
      .slice(0, 6)
      .map((k) => `${k.subject}: ${k.level} (${k.provenance === 'user_confirmed' ? 'confirmed' : `${Math.round((k.confidence || 0.7) * 100)}% inferred`})`);

    const scopeParts = [];
    if (p.v5_intelligence.scopes.personal) scopeParts.push(`Personal: ${p.v5_intelligence.scopes.personal}`);
    if (opts.activeProjectName || p.v5_intelligence.scopes.project) {
      scopeParts.push(`Project: ${[opts.activeProjectName, p.v5_intelligence.scopes.project].filter(Boolean).join(' — ')}`);
    }
    if (p.v5_intelligence.scopes.session) scopeParts.push(`Session: ${p.v5_intelligence.scopes.session}`);

    const matchedNodes = this.searchGraph(p, query).slice(0, 5);
    const recentPinnedNodes = p.v5_context_graph.nodes
      .filter((n) => (n.type === 'goal' || n.type === 'decision') && !matchedNodes.some((m) => m.id === n.id))
      .slice(0, 3);
    const combinedNodes = [...matchedNodes, ...recentPinnedNodes].slice(0, 6);
    const graphNodes = combinedNodes.map(
      (n) => `[${n.type.toUpperCase()}] ${n.title}${n.summary ? ': ' + n.summary : ''}`
    );

    const domainOutcomes = p.v5_outcomes.records
      .filter((r) => r.domain === activeDomain || r.domain === 'general')
      .slice(0, 6);
    const outcomeGuidance = domainOutcomes.map((r) => {
      if (r.status === 'solved') return `WORKED (${r.domain}): ${r.approach || r.query}`;
      if (r.status === 'partial') return `PARTIAL (${r.domain}): deepen beyond "${r.approach || r.query}"`;
      return `AVOID (${r.domain}): user marked "${r.status}" on "${r.approach || r.query}" — try a different strategy`;
    });

    const adaptationReasons = [];
    adaptationReasons.push(`Domain: ${activeDomain}${prefObj ? (prefObj.provenance === 'user_confirmed' ? ' (your rule)' : ' (learned)') : ' (auto-detected)'}`);
    if (knowledgeLevels.length) adaptationReasons.push(`Calibrated to ${p.v5_intelligence.knowledge.length} knowledge profile item(s)`);
    if (scopeParts.length) adaptationReasons.push(`Active scopes: ${scopeParts.length}`);
    if (combinedNodes.length) adaptationReasons.push(`Context Graph: ${combinedNodes.map((n) => n.title).slice(0, 3).join(', ')}`);
    if (outcomeGuidance.length) adaptationReasons.push(`Guided by ${outcomeGuidance.length} past outcome signal(s)`);

    return {
      activeDomain,
      domainStyle,
      knowledgeLevels,
      scopeSummary: scopeParts.join(' | '),
      graphNodes,
      outcomeGuidance,
      adaptationReasons
    };
  },

  buildContinuityBrief(profile, chats = [], projects = [], tasks = []) {
    const p = this.ensureV5State(profile);
    const sortedChats = [...(Array.isArray(chats) ? chats : [])]
      .filter((c) => c && c.id && Array.isArray(c.messages) && c.messages.length > 0)
      .sort((a, b) => (b.updatedAt || b.timestamp || 0) - (a.updatedAt || a.timestamp || 0));
    const lastChat = sortedChats[0] || null;
    const activeProjects = (Array.isArray(projects) ? projects : []).slice(0, 3);
    const pendingTasks = (Array.isArray(tasks) ? tasks : []).filter((t) => t && !t.completed).slice(0, 3);
    const recentDecisions = p.v5_context_graph.nodes
      .filter((n) => n.type === 'decision' || n.type === 'goal')
      .slice(0, 3);

    const hasContent = Boolean(lastChat || activeProjects.length || pendingTasks.length || recentDecisions.length);
    return {
      hasContent,
      lastChat,
      activeProjects,
      pendingTasks,
      recentDecisions
    };
  }
};

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'style') node.setAttribute('style', v);
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  if (text) node.textContent = text;
  return node;
}

let stylesInjected = false;
function injectV5Styles() {
  if (stylesInjected || typeof document === 'undefined') return;
  stylesInjected = true;
  const style = document.createElement('style');
  style.id = 'arix-v5-styles';
  style.textContent = `
    .axv5-dock { display:flex; flex-wrap:wrap; gap:8px; justify-content:center; margin:14px auto 6px; max-width:740px; }
    .axv5-dock-btn { display:inline-flex; align-items:center; gap:6px; padding:7px 13px; border-radius:999px; border:1px solid rgba(255,255,255,0.11); background:rgba(255,255,255,0.04); color:inherit; font-size:12.5px; font-weight:500; cursor:pointer; transition:all .18s ease; }
    .axv5-dock-btn:hover { background:rgba(56,189,248,0.14); border-color:rgba(56,189,248,0.45); transform:translateY(-1px); }
    .axv5-continuity { max-width:740px; margin:12px auto 10px; padding:14px 16px; border-radius:16px; border:1px solid rgba(56,189,248,0.22); background:linear-gradient(135deg, rgba(15,23,42,0.78), rgba(15,23,42,0.52)); backdrop-filter:blur(12px); text-align:left; }
    .axv5-continuity-hd { display:flex; align-items:center; justify-content:space-between; margin-bottom:10px; }
    .axv5-continuity-title { font-size:12.5px; font-weight:700; letter-spacing:0.04em; text-transform:uppercase; color:#7dd3fc; }
    .axv5-continuity-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:10px; }
    .axv5-continuity-card { padding:10px 12px; border-radius:11px; background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); font-size:12.5px; }
    .axv5-continuity-label { font-size:11px; opacity:0.65; margin-bottom:4px; text-transform:uppercase; letter-spacing:0.03em; }
    .axv5-link-btn { background:none; border:none; color:#38bdf8; cursor:pointer; padding:0; font-size:12.5px; font-weight:600; text-align:left; }
    .axv5-link-btn:hover { text-decoration:underline; }
    .axv5-msg-bar { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; margin-top:10px; padding-top:8px; border-top:1px solid rgba(255,255,255,0.07); font-size:11.5px; }
    .axv5-why-chip { display:inline-flex; align-items:center; gap:5px; padding:3px 9px; border-radius:999px; background:rgba(56,189,248,0.10); border:1px solid rgba(56,189,248,0.28); color:#7dd3fc; cursor:pointer; font-size:11px; font-weight:500; }
    .axv5-why-panel { margin-top:8px; padding:10px 12px; border-radius:10px; background:rgba(15,23,42,0.85); border:1px solid rgba(56,189,248,0.22); font-size:12px; line-height:1.45; }
    .axv5-outcome-group { display:inline-flex; flex-wrap:wrap; align-items:center; gap:5px; }
    .axv5-outcome-btn { padding:3px 8px; border-radius:999px; border:1px solid rgba(255,255,255,0.12); background:rgba(255,255,255,0.03); color:inherit; font-size:11px; cursor:pointer; opacity:0.82; transition:all .15s; }
    .axv5-outcome-btn:hover { opacity:1; border-color:rgba(56,189,248,0.45); background:rgba(56,189,248,0.12); }
    .axv5-outcome-btn.active { opacity:1; background:rgba(16,185,129,0.18); border-color:rgba(16,185,129,0.55); color:#6ee7b7; }
    .axv5-modal-backdrop { position:fixed; inset:0; z-index:99999; background:rgba(2,6,23,0.72); backdrop-filter:blur(8px); display:flex; align-items:center; justify-content:center; padding:16px; }
    .axv5-modal { width:min(880px, 96vw); max-height:88vh; overflow:hidden; display:flex; flex-direction:column; border-radius:18px; background:#0b1120; color:#e2e8f0; border:1px solid rgba(148,163,184,0.2); box-shadow:0 24px 64px rgba(0,0,0,0.6); }
    .axv5-modal-hd { display:flex; align-items:center; justify-content:space-between; padding:16px 20px; border-bottom:1px solid rgba(148,163,184,0.14); }
    .axv5-modal-tabs { display:flex; gap:8px; padding:10px 20px; border-bottom:1px solid rgba(148,163,184,0.12); background:rgba(15,23,42,0.6); }
    .axv5-tab { padding:6px 12px; border-radius:8px; border:1px solid transparent; background:transparent; color:#94a3b8; font-size:12.5px; font-weight:600; cursor:pointer; }
    .axv5-tab.active { background:rgba(56,189,248,0.16); border-color:rgba(56,189,248,0.4); color:#e0f2fe; }
    .axv5-modal-body { padding:16px 20px; overflow-y:auto; flex:1; }
    .axv5-input, .axv5-select { background:#111827; color:#f1f5f9; border:1px solid rgba(148,163,184,0.25); border-radius:9px; padding:7px 10px; font-size:12.5px; }
    .axv5-btn { padding:7px 12px; border-radius:9px; border:1px solid rgba(56,189,248,0.4); background:rgba(56,189,248,0.16); color:#e0f2fe; font-size:12.5px; font-weight:600; cursor:pointer; }
    .axv5-btn-ghost { padding:5px 9px; border-radius:8px; border:1px solid rgba(148,163,184,0.22); background:transparent; color:#cbd5e1; font-size:11.5px; cursor:pointer; }
    .axv5-card { padding:12px 14px; border-radius:12px; background:rgba(30,41,59,0.55); border:1px solid rgba(148,163,184,0.14); margin-bottom:10px; }
    .axv5-pill { display:inline-block; padding:2px 7px; border-radius:999px; font-size:10.5px; font-weight:600; background:rgba(56,189,248,0.15); color:#7dd3fc; margin-right:6px; }
    .axv5-pill-warn { background:rgba(245,158,11,0.15); color:#fcd34d; }
    .axv5-pill-ok { background:rgba(16,185,129,0.16); color:#6ee7b7; }
    .axv5-settings-box { margin-top:14px; padding:12px; border-radius:12px; border:1px solid rgba(56,189,248,0.22); background:rgba(15,23,42,0.35); }
  `;
  document.head.appendChild(style);
}

export const ArixV5UI = {
  injectStyles: injectV5Styles,

  renderAdaptiveDock(container, getProfile, onSelectTool, onOpenGraph) {
    if (!container) return;
    injectV5Styles();
    container.textContent = '';
    const profile = ArixV5Core.ensureV5State(getProfile());
    const tools = ArixV5Core.getTopTools(profile, 5);
    const wrap = el('div', { class: 'axv5-dock', 'aria-label': 'Adaptive Quick Tools' });
    for (const tool of tools) {
      const btn = el('button', {
        type: 'button',
        class: 'axv5-dock-btn',
        onClick: () => {
          if (tool.action === 'open_graph') {
            if (onOpenGraph) onOpenGraph();
          } else if (onSelectTool) {
            onSelectTool(tool);
          }
        }
      });
      btn.appendChild(el('span', {}, tool.icon));
      btn.appendChild(el('span', {}, tool.label));
      wrap.appendChild(btn);
    }
    container.appendChild(wrap);
  },

  renderContinuityCard(container, getProfile, getState, callbacks = {}) {
    if (!container) return;
    injectV5Styles();
    container.textContent = '';
    if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('arix_v5_continuity_dismissed') === '1') {
      return;
    }
    const profile = ArixV5Core.ensureV5State(getProfile());
    const state = getState ? getState() : {};
    const brief = ArixV5Core.buildContinuityBrief(profile, state.chats, state.projects, state.tasks);
    if (!brief.hasContent) return;

    const card = el('div', { class: 'axv5-continuity' });
    const hd = el('div', { class: 'axv5-continuity-hd' });
    hd.appendChild(el('div', { class: 'axv5-continuity-title' }, 'Pick Up Where You Left Off'));
    const actions = el('div', { style: 'display:flex;gap:8px;align-items:center;' });
    actions.appendChild(el('button', {
      type: 'button',
      class: 'axv5-btn-ghost',
      onClick: () => callbacks.onOpenGraph && callbacks.onOpenGraph()
    }, 'Context Graph'));
    actions.appendChild(el('button', {
      type: 'button',
      class: 'axv5-btn-ghost',
      onClick: () => {
        if (typeof sessionStorage !== 'undefined') sessionStorage.setItem('arix_v5_continuity_dismissed', '1');
        container.textContent = '';
      }
    }, 'Dismiss'));
    hd.appendChild(actions);
    card.appendChild(hd);

    const grid = el('div', { class: 'axv5-continuity-grid' });

    if (brief.lastChat) {
      const box = el('div', { class: 'axv5-continuity-card' });
      box.appendChild(el('div', { class: 'axv5-continuity-label' }, 'Last Session'));
      box.appendChild(el('button', {
        type: 'button',
        class: 'axv5-link-btn',
        onClick: () => callbacks.onResumeChat && callbacks.onResumeChat(brief.lastChat.id)
      }, brief.lastChat.title || 'Untitled Conversation'));
      grid.appendChild(box);
    }

    if (brief.activeProjects.length) {
      const box = el('div', { class: 'axv5-continuity-card' });
      box.appendChild(el('div', { class: 'axv5-continuity-label' }, 'Active Projects'));
      for (const pr of brief.activeProjects) {
        const row = el('div', { style: 'margin-bottom:3px;' }, `• ${pr.name || pr.title || 'Project'}`);
        box.appendChild(row);
      }
      grid.appendChild(box);
    }

    if (brief.pendingTasks.length) {
      const box = el('div', { class: 'axv5-continuity-card' });
      box.appendChild(el('div', { class: 'axv5-continuity-label' }, 'Unfinished Tasks'));
      for (const t of brief.pendingTasks) {
        box.appendChild(el('div', { style: 'margin-bottom:3px;' }, `□ ${t.task || t.title || 'Reminder'}`));
      }
      grid.appendChild(box);
    }

    if (brief.recentDecisions.length) {
      const box = el('div', { class: 'axv5-continuity-card' });
      box.appendChild(el('div', { class: 'axv5-continuity-label' }, 'Recent Decisions & Goals'));
      for (const d of brief.recentDecisions) {
        box.appendChild(el('div', { style: 'margin-bottom:3px;' }, `◈ ${d.title}`));
      }
      grid.appendChild(box);
    }

    card.appendChild(grid);
    container.appendChild(card);
  },

  attachMessageV5Bar(msgEl, meta, getProfile, saveProfile, callbacks = {}) {
    if (!msgEl || msgEl.querySelector('.axv5-msg-bar')) return;
    injectV5Styles();

    const bar = el('div', { class: 'axv5-msg-bar' });
    let whyPanel = null;

    // Left: "Adapted for you" chip
    const reasons = Array.isArray(meta?.adaptationReasons) ? meta.adaptationReasons : [];
    const whyChip = el('button', {
      type: 'button',
      class: 'axv5-why-chip',
      onClick: () => {
        if (whyPanel) {
          whyPanel.remove();
          whyPanel = null;
          return;
        }
        whyPanel = el('div', { class: 'axv5-why-panel' });
        whyPanel.appendChild(el('div', { style: 'font-weight:700;margin-bottom:6px;color:#7dd3fc;' }, 'Why Arix adapted this response'));
        if (reasons.length) {
          for (const r of reasons) {
            whyPanel.appendChild(el('div', { style: 'margin-bottom:3px;' }, `• ${r}`));
          }
        } else {
          whyPanel.appendChild(el('div', {}, 'Adapted using your active domain and session preferences.'));
        }
        const editRow = el('div', { style: 'margin-top:8px;display:flex;gap:8px;' });
        editRow.appendChild(el('button', {
          type: 'button',
          class: 'axv5-btn-ghost',
          onClick: () => callbacks.onOpenGraph && callbacks.onOpenGraph('intelligence')
        }, 'Edit Preferences & Context Graph'));
        whyPanel.appendChild(editRow);
        bar.insertAdjacentElement('afterend', whyPanel);
      }
    }, `✦ Adapted (${meta?.activeDomain || 'general'})`);
    bar.appendChild(whyChip);

    // Right: Outcome Feedback Loop
    const outcomes = el('div', { class: 'axv5-outcome-group' });
    outcomes.appendChild(el('span', { style: 'opacity:0.65;margin-right:2px;' }, 'Outcome:'));
    const options = [
      { key: 'solved', label: 'Solved' },
      { key: 'partial', label: 'Partially' },
      { key: 'not_solved', label: 'Not Solved' },
      { key: 'different_approach', label: 'Different Approach' }
    ];
    for (const opt of options) {
      const btn = el('button', {
        type: 'button',
        class: 'axv5-outcome-btn',
        onClick: () => {
          outcomes.querySelectorAll('.axv5-outcome-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          const p = ArixV5Core.ensureV5State(getProfile());
          ArixV5Core.recordOutcome(p, {
            domain: meta?.activeDomain || 'general',
            status: opt.key,
            approach: meta?.domainStyle || '',
            query: meta?.query || '',
            messageId: meta?.messageId || null
          });
          if (saveProfile) saveProfile(p);
          if ((opt.key === 'different_approach' || opt.key === 'not_solved') && callbacks.onRetryApproach) {
            callbacks.onRetryApproach(meta?.query || '', opt.key);
          }
        }
      }, opt.label);
      outcomes.appendChild(btn);
    }
    bar.appendChild(outcomes);
    msgEl.appendChild(bar);
  },

  openContextGraphModal(getProfile, saveProfile, initialTab = 'graph') {
    injectV5Styles();
    const existing = document.getElementById('axv5-modal-backdrop');
    if (existing) existing.remove();

    let activeTab = initialTab || 'graph';
    let searchQuery = '';
    let typeFilter = 'all';

    const backdrop = el('div', { id: 'axv5-modal-backdrop', class: 'axv5-modal-backdrop' });
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });

    const modal = el('div', { class: 'axv5-modal' });
    const hd = el('div', { class: 'axv5-modal-hd' });
    hd.appendChild(el('div', { style: 'font-size:15px;font-weight:700;' }, 'Arix v5 — Context Graph & Adaptive Intelligence'));
    hd.appendChild(el('button', { type: 'button', class: 'axv5-btn-ghost', onClick: () => backdrop.remove() }, 'Close'));
    modal.appendChild(hd);

    const tabsBar = el('div', { class: 'axv5-modal-tabs' });
    const body = el('div', { class: 'axv5-modal-body' });

    const render = () => {
      const profile = ArixV5Core.ensureV5State(getProfile());
      ArixV5Core.pruneExpiredInferred(profile);

      tabsBar.textContent = '';
      const tabDefs = [
        { id: 'graph', label: `Context Graph (${profile.v5_context_graph.nodes.length})` },
        { id: 'intelligence', label: 'Adaptive Intelligence & Scopes' },
        { id: 'outcomes', label: `Outcome History (${profile.v5_outcomes.records.length})` }
      ];
      for (const t of tabDefs) {
        tabsBar.appendChild(el('button', {
          type: 'button',
          class: `axv5-tab${activeTab === t.id ? ' active' : ''}`,
          onClick: () => { activeTab = t.id; render(); }
        }, t.label));
      }

      body.textContent = '';

      if (activeTab === 'graph') {
        const controls = el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;' });
        const searchIn = el('input', {
          class: 'axv5-input',
          style: 'flex:1;min-width:180px;',
          placeholder: 'Search projects, goals, decisions, documents, tasks...',
          value: searchQuery
        });
        searchIn.addEventListener('input', (e) => { searchQuery = e.target.value; renderList(); });
        const typeSel = el('select', { class: 'axv5-select' });
        typeSel.appendChild(el('option', { value: 'all' }, 'All Types'));
        for (const gt of GRAPH_TYPES) {
          const o = el('option', { value: gt }, gt.charAt(0).toUpperCase() + gt.slice(1));
          if (gt === typeFilter) o.selected = true;
          typeSel.appendChild(o);
        }
        typeSel.addEventListener('change', (e) => { typeFilter = e.target.value; renderList(); });
        controls.appendChild(searchIn);
        controls.appendChild(typeSel);
        body.appendChild(controls);

        // Add entity form
        const form = el('div', { class: 'axv5-card', style: 'display:grid;grid-template-columns:130px 1fr;gap:8px;' });
        const fType = el('select', { class: 'axv5-select' });
        for (const gt of GRAPH_TYPES) fType.appendChild(el('option', { value: gt }, gt));
        const fTitle = el('input', { class: 'axv5-input', placeholder: 'Entity title (e.g., Migrate auth to OAuth2)' });
        const fSummary = el('input', { class: 'axv5-input', style: 'grid-column:1/-1;', placeholder: 'Details, decision rationale, or reference note...' });
        const fTags = el('input', { class: 'axv5-input', placeholder: 'Tags (comma-separated)' });
        const fAdd = el('button', {
          type: 'button',
          class: 'axv5-btn',
          onClick: () => {
            if (!fTitle.value.trim()) return;
            ArixV5Core.addGraphNode(profile, {
              type: fType.value,
              title: fTitle.value,
              summary: fSummary.value,
              tags: fTags.value
            });
            saveProfile(profile);
            render();
          }
        }, '+ Add to Context Graph');
        form.appendChild(fType);
        form.appendChild(fTitle);
        form.appendChild(fSummary);
        form.appendChild(fTags);
        form.appendChild(fAdd);
        body.appendChild(form);

        const listWrap = el('div');
        body.appendChild(listWrap);

        const renderList = () => {
          listWrap.textContent = '';
          const nodes = ArixV5Core.searchGraph(profile, searchQuery, typeFilter);
          if (!nodes.length) {
            listWrap.appendChild(el('div', { style: 'opacity:0.65;font-size:13px;padding:12px 0;' }, 'No matching entities yet. Add projects, goals, decisions, or notes above.'));
            return;
          }
          for (const n of nodes) {
            const card = el('div', { class: 'axv5-card' });
            const top = el('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:8px;' });
            const left = el('div');
            left.appendChild(el('span', { class: 'axv5-pill' }, n.type.toUpperCase()));
            left.appendChild(el('strong', { style: 'font-size:13.5px;' }, n.title));
            top.appendChild(left);
            top.appendChild(el('button', {
              type: 'button',
              class: 'axv5-btn-ghost',
              onClick: () => { ArixV5Core.removeGraphNode(profile, n.id); saveProfile(profile); render(); }
            }, 'Remove'));
            card.appendChild(top);
            if (n.summary) card.appendChild(el('div', { style: 'margin-top:6px;font-size:12.5px;opacity:0.88;' }, n.summary));
            if (Array.isArray(n.tags) && n.tags.length) {
              const tagsRow = el('div', { style: 'margin-top:6px;font-size:11px;opacity:0.7;' }, `Tags: ${n.tags.join(', ')}`);
              card.appendChild(tagsRow);
            }
            listWrap.appendChild(card);
          }
        };
        renderList();
      } else if (activeTab === 'intelligence') {
        // 3 Scoped Context Layers
        body.appendChild(el('h4', { style: 'margin:0 0 8px;font-size:13px;color:#7dd3fc;' }, 'Scoped Context Layers (Personal / Project / Session)'));
        const scopesWrap = el('div', { class: 'axv5-card', style: 'display:grid;gap:8px;' });
        for (const sc of ['personal', 'project', 'session']) {
          const row = el('div', { style: 'display:flex;gap:8px;align-items:center;' });
          row.appendChild(el('span', { style: 'width:76px;font-size:12px;font-weight:600;text-transform:capitalize;' }, sc));
          const inp = el('input', {
            class: 'axv5-input',
            style: 'flex:1;',
            value: profile.v5_intelligence.scopes[sc] || '',
            placeholder: `Active ${sc} context rule...`
          });
          inp.addEventListener('change', () => {
            ArixV5Core.setScopeNote(profile, sc, inp.value);
            saveProfile(profile);
          });
          row.appendChild(inp);
          scopesWrap.appendChild(row);
        }
        body.appendChild(scopesWrap);

        // Domain Preferences
        body.appendChild(el('h4', { style: 'margin:14px 0 8px;font-size:13px;color:#7dd3fc;' }, 'Contextual Domain Preferences'));
        const domWrap = el('div', { class: 'axv5-card', style: 'display:grid;gap:8px;' });
        for (const d of DOMAINS) {
          const row = el('div', { style: 'display:flex;gap:8px;align-items:center;' });
          row.appendChild(el('span', { style: 'width:98px;font-size:12px;font-weight:600;text-transform:capitalize;' }, d));
          const cur = profile.v5_intelligence.domain_preferences[d]?.style || '';
          const inp = el('input', {
            class: 'axv5-input',
            style: 'flex:1;',
            value: cur,
            placeholder: DEFAULT_DOMAIN_STYLES[d]
          });
          inp.addEventListener('change', () => {
            ArixV5Core.setDomainPreference(profile, d, inp.value, 'user_confirmed');
            saveProfile(profile);
          });
          row.appendChild(inp);
          domWrap.appendChild(row);
        }
        body.appendChild(domWrap);

        // Subject Knowledge Levels
        body.appendChild(el('h4', { style: 'margin:14px 0 8px;font-size:13px;color:#7dd3fc;' }, 'Subject Knowledge Calibration (Inferred items auto-expire after 90 days)'));
        const kForm = el('div', { style: 'display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap;' });
        const kSubj = el('input', { class: 'axv5-input', style: 'flex:1;', placeholder: 'Subject (e.g., Distributed Systems, Organic Chemistry)' });
        const kLvl = el('select', { class: 'axv5-select' });
        for (const lv of ['beginner', 'intermediate', 'advanced', 'expert']) kLvl.appendChild(el('option', { value: lv }, lv));
        const kBtn = el('button', {
          type: 'button',
          class: 'axv5-btn',
          onClick: () => {
            if (!kSubj.value.trim()) return;
            ArixV5Core.upsertKnowledge(profile, { subject: kSubj.value, level: kLvl.value, provenance: 'user_confirmed' });
            saveProfile(profile);
            render();
          }
        }, '+ Add Subject');
        kForm.appendChild(kSubj);
        kForm.appendChild(kLvl);
        kForm.appendChild(kBtn);
        body.appendChild(kForm);

        for (const k of profile.v5_intelligence.knowledge) {
          const row = el('div', { class: 'axv5-card', style: 'display:flex;justify-content:space-between;align-items:center;gap:8px;' });
          const left = el('div');
          left.appendChild(el('strong', {}, k.subject));
          left.appendChild(el('span', { class: 'axv5-pill', style: 'margin-left:8px;' }, k.level));
          left.appendChild(el('span', {
            class: `axv5-pill ${k.provenance === 'user_confirmed' ? 'axv5-pill-ok' : 'axv5-pill-warn'}`
          }, k.provenance === 'user_confirmed' ? 'User Confirmed' : `Inferred (${Math.round((k.confidence || 0.7) * 100)}%)`));
          row.appendChild(left);
          const right = el('div', { style: 'display:flex;gap:6px;' });
          if (k.provenance !== 'user_confirmed') {
            right.appendChild(el('button', {
              type: 'button',
              class: 'axv5-btn-ghost',
              onClick: () => { k.provenance = 'user_confirmed'; k.confidence = 1.0; k.updatedAt = Date.now(); saveProfile(profile); render(); }
            }, 'Confirm'));
          }
          right.appendChild(el('button', {
            type: 'button',
            class: 'axv5-btn-ghost',
            onClick: () => { ArixV5Core.removeKnowledge(profile, k.id); saveProfile(profile); render(); }
          }, 'Remove'));
          row.appendChild(right);
          body.appendChild(row);
        }
      } else if (activeTab === 'outcomes') {
        if (!profile.v5_outcomes.records.length) {
          body.appendChild(el('div', { style: 'opacity:0.7;font-size:13px;' }, 'No outcome signals recorded yet. Rate answers using Solved / Partially / Not Solved / Different Approach below any AI response.'));
        } else {
          for (const rec of profile.v5_outcomes.records) {
            const card = el('div', { class: 'axv5-card', style: 'display:flex;justify-content:space-between;align-items:center;gap:8px;' });
            const left = el('div');
            left.appendChild(el('span', {
              class: `axv5-pill ${rec.status === 'solved' ? 'axv5-pill-ok' : 'axv5-pill-warn'}`
            }, rec.status.replace('_', ' ').toUpperCase()));
            left.appendChild(el('span', { class: 'axv5-pill' }, rec.domain));
            left.appendChild(el('span', { style: 'font-size:12.5px;' }, rec.query || rec.approach || 'Session feedback'));
            card.appendChild(left);
            card.appendChild(el('button', {
              type: 'button',
              class: 'axv5-btn-ghost',
              onClick: () => {
                profile.v5_outcomes.records = profile.v5_outcomes.records.filter((r) => r.id !== rec.id);
                saveProfile(profile);
                render();
              }
            }, 'Delete'));
            body.appendChild(card);
          }
        }
      }
    };

    modal.appendChild(tabsBar);
    modal.appendChild(body);
    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);
    render();
  },

  mountSettingsControls(container, getProfile, saveProfile, onRefreshDock, onOpenGraph) {
    if (!container || container.querySelector('#axv5-settings-box')) return;
    injectV5Styles();
    const profile = ArixV5Core.ensureV5State(getProfile());
    const box = el('div', { id: 'axv5-settings-box', class: 'axv5-settings-box' });
    box.appendChild(el('div', { style: 'font-size:13px;font-weight:700;color:#7dd3fc;margin-bottom:8px;' }, 'Adaptive Intelligence & Workspace (v5)'));

    const row = el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:10px;' });
    row.appendChild(el('label', { style: 'font-size:12.5px;' }, 'Adaptive Quick-Dock Workflow:'));
    const sel = el('select', { class: 'axv5-select' });
    for (const [key, preset] of Object.entries(WORKFLOW_PRESETS)) {
      const opt = el('option', { value: key }, preset.label);
      if (profile.v5_intelligence.workflow_override === key) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.addEventListener('change', () => {
      const p = ArixV5Core.ensureV5State(getProfile());
      p.v5_intelligence.workflow_override = sel.value;
      saveProfile(p);
      if (onRefreshDock) onRefreshDock();
    });
    row.appendChild(sel);
    box.appendChild(row);

    const btnRow = el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;' });
    btnRow.appendChild(el('button', {
      type: 'button',
      class: 'axv5-btn',
      onClick: () => onOpenGraph && onOpenGraph('graph')
    }, 'Open Context Graph & Intelligence'));
    btnRow.appendChild(el('button', {
      type: 'button',
      class: 'axv5-btn-ghost',
      onClick: () => {
        const p = ArixV5Core.ensureV5State(getProfile());
        p.v5_intelligence.tool_usage = {};
        p.v5_intelligence.workflow_override = 'auto';
        sel.value = 'auto';
        saveProfile(p);
        if (onRefreshDock) onRefreshDock();
      }
    }, 'Reset Adaptive Layout'));
    box.appendChild(btnRow);
    container.appendChild(box);
  }
};

if (typeof window !== 'undefined') {
  window.ArixV5Core = ArixV5Core;
  window.ArixV5UI = ArixV5UI;
}
