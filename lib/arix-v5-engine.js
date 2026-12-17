/**
 * Arix AI Studio Pro v6 — Personal Intelligence & Adaptive Workspace Engine
 * (100% backward-compatible with v5 API: exports ArixV5Core, ArixV5UI, ArixV6Core, ArixV6UI)
 *
 * Full-fledged runtime implementing:
 *  1. Personal Intelligence Profile 360 (8 preference dimensions, provenance, confidence, outlier guard)
 *  2. Project-Specific Long-Term Memory & Strict Project-ID Scoping (with cross-project isolation)
 *  3. Adaptive Learning Engine 2.0 (per-response replaceable feedback, actual strategy tracking, time decay)
 *  4. Context-Aware Adaptive Dock 2.0 (recency decay, intent/stage relevance, outcome success, pin/hide/lock)
 *  5. Predictive Workflow Assistant (3 autonomy levels: suggest / approve / controlled_auto, audit & undo)
 *  6. Cross-Session Continuity 2.0 (project, unfinished task, decisions, artifacts, next step, session delta)
 *  7. Subject-Wise Expertise Calibration & Spaced Revision (mastery score, due reviews, calibration drill)
 *  8. Memory Control Centre (provenance inspection, edit/delete, project wipe, 4-switch privacy, JSON export)
 *  9. Intelligent Reminders (recurring, timezone, quiet hours, snooze, missed recovery, user vs AI badge)
 * 10. Personal Workflow Automation (reusable multi-step workflows, edit/run/history)
 * 11. Editable Context Graph (edit-in-place, change history, undo, delete confirmation, integrity validation)
 */

const EXPIRY_MS = 90 * 24 * 60 * 60 * 1000; // 90 days for stale inferred items
const DAY_MS = 24 * 60 * 60 * 1000;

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

const PROFILE_360_SCHEMA = Object.freeze({
  communication_tone: { label: 'Communication Style', options: ['direct', 'formal', 'conversational', 'technical', 'collaborative'], default: 'collaborative' },
  answer_depth: { label: 'Answer Depth', options: ['concise', 'balanced', 'deep_dive'], default: 'balanced' },
  technical_complexity: { label: 'Technical Complexity', options: ['plain', 'practical', 'expert'], default: 'practical' },
  working_style: { label: 'Working Style', options: ['independent', 'guided', 'collaborative'], default: 'collaborative' },
  preferred_deliverables: { label: 'Output Preference', options: ['code', 'tables', 'documents', 'diagrams', 'presentations', 'interactive_tools'], default: 'code' },
  decision_style: { label: 'Decision Style', options: ['fast_decisions', 'detailed_comparisons', 'evidence_first'], default: 'evidence_first' },
  initiative_level: { label: 'Initiative & Autonomy', options: ['wait_for_instructions', 'suggest_next_steps', 'request_approval'], default: 'suggest_next_steps' },
  priority_balance: { label: 'Priorities', options: ['speed', 'quality', 'cost_efficient', 'accuracy', 'balanced'], default: 'balanced' },
  learning_style: { label: 'Learning Style', options: ['examples_first', 'first_principles', 'step_by_step', 'active_recall'], default: 'step_by_step' },
  tool_preference: { label: 'Tool Preference', options: ['code_first', 'research_first', 'visual_first', 'balanced'], default: 'balanced' }
});

const WORKFLOW_PRESETS = {
  auto: { label: 'Auto-Adapt (Context-Aware v6)', tools: [] },
  engineering: { label: 'Engineering & Code', tools: ['code_debug', 'arch_design', 'context_graph', 'deep_research'] },
  research: { label: 'Deep Research & Analysis', tools: ['deep_research', 'context_graph', 'compare_matrix', 'summarize_doc'] },
  writing: { label: 'Writing & Editorial', tools: ['draft_polish', 'tone_adapt', 'summarize_doc', 'context_graph'] },
  business: { label: 'Business & Strategy', tools: ['biz_strategy', 'compare_matrix', 'context_graph', 'deep_research'] },
  study: { label: 'Study & Mastery', tools: ['study_coach', 'visual_explainer', 'context_graph', 'deep_research'] }
};

const TOOL_CATALOG = [
  { id: 'code_debug', label: 'Code & Debug', icon: '⌘', domains: ['programming'], stages: ['debug', 'fix', 'build'], prompt: 'Help me architect or debug this code with production-grade precision: ' },
  { id: 'deep_research', label: 'Deep Analysis', icon: '◎', domains: ['research', 'business'], stages: ['research', 'plan'], prompt: 'Conduct a structured, evidence-led analysis on: ' },
  { id: 'arch_design', label: 'System Design', icon: '⬡', domains: ['programming'], stages: ['plan', 'architecture'], prompt: 'Design a scalable architecture and trade-off comparison for: ' },
  { id: 'draft_polish', label: 'Draft & Polish', icon: '✎', domains: ['writing', 'business'], stages: ['write', 'polish'], prompt: 'Write and refine a crisp, high-impact piece for: ' },
  { id: 'biz_strategy', label: 'Strategy Brief', icon: '◈', domains: ['business'], stages: ['plan', 'strategy'], prompt: 'Create an executive strategy brief with concrete numbers and risks for: ' },
  { id: 'study_coach', label: 'Study & Drill', icon: '△', domains: ['study'], stages: ['study', 'review'], prompt: 'Teach me step-by-step with intuition, formulas, and a quick quiz on: ' },
  { id: 'compare_matrix', label: 'Compare Options', icon: '⊞', domains: ['research', 'business', 'programming'], stages: ['decide', 'research'], prompt: 'Compare these options across key criteria and recommend the best choice: ' },
  { id: 'visual_explainer', label: 'Visual Explainer', icon: '✦', domains: ['study', 'research', 'general'], stages: ['study', 'explain'], prompt: 'Explain this interactively with clear visual structure: ' },
  { id: 'summarize_doc', label: 'Synthesize', icon: '▤', domains: ['writing', 'research', 'business'], stages: ['review', 'summarize'], prompt: 'Distill the key decisions, risks, and action items from: ' },
  { id: 'tone_adapt', label: 'Rewrite Tone', icon: '⇄', domains: ['writing'], stages: ['polish', 'write'], prompt: 'Rewrite this to match my preferred communication style: ' },
  { id: 'context_graph', label: 'Control Centre', icon: '◉', domains: ['general'], stages: ['all'], action: 'open_graph' }
];

const DEFAULT_WORKFLOWS = [
  {
    id: 'wf_research_report',
    name: 'Research, Compare & Report',
    description: 'Research a topic, compare key sources, and draft an executive report.',
    steps: ['Gather evidence & key sources', 'Build side-by-side comparison matrix', 'Synthesize actionable report with caveats'],
    promptTemplate: 'Run my Research, Compare & Report workflow on: {{topic}}. 1) Gather verified evidence, 2) Compare options in a concise matrix, 3) Produce a structured report with recommendations and caveats.',
    autonomy: 'approve',
    runCount: 0,
    lastRunAt: null
  },
  {
    id: 'wf_code_review_test',
    name: 'Code Review, Defects & Test Plan',
    description: 'Audit code for bugs, security flaws, and generate a verification test plan.',
    steps: ['Inspect logic & edge cases', 'Flag security & performance risks', 'Generate concrete fixes and unit test plan'],
    promptTemplate: 'Run my Code Review & Test Plan workflow on: {{topic}}. 1) Identify every bug, security risk, and edge case, 2) Provide exact fixes, 3) Write a runnable verification test plan.',
    autonomy: 'approve',
    runCount: 0,
    lastRunAt: null
  },
  {
    id: 'wf_meeting_notes',
    name: 'Meeting Notes to Decisions & Tasks',
    description: 'Convert raw notes into structured decisions, owners, risks, and follow-up tasks.',
    steps: ['Extract key decisions', 'List action items with owners & due dates', 'Flag open questions & risks'],
    promptTemplate: 'Run my Meeting Notes workflow on: {{topic}}. Extract: 1) Final decisions, 2) Action items with owners and dates, 3) Open risks and next follow-up step.',
    autonomy: 'controlled_auto',
    runCount: 0,
    lastRunAt: null
  },
  {
    id: 'wf_study_organizer',
    name: 'Study Material to Revision Pack',
    description: 'Turn notes or chapters into concise summaries, active-recall flashcards, and a quiz.',
    steps: ['Distill core mental models', 'Create spaced-revision flashcards', 'Generate 5 diagnostic mastery questions'],
    promptTemplate: 'Run my Study Revision Pack workflow on: {{topic}}. Provide: 1) Core mental model summary, 2) High-yield Q&A flashcards, 3) 5 adaptive diagnostic questions.',
    autonomy: 'controlled_auto',
    runCount: 0,
    lastRunAt: null
  },
  {
    id: 'wf_project_summary',
    name: 'Project Progress & Next Step Brief',
    description: 'Review active project decisions, open tasks, and prepare a status summary.',
    steps: ['Review completed milestones', 'Identify blockers & open tasks', 'Recommend the highest-leverage next step'],
    promptTemplate: 'Run my Project Progress Brief workflow for: {{topic}}. Summarize completed milestones, active blockers, open decisions, and the single best next action.',
    autonomy: 'suggest',
    runCount: 0,
    lastRunAt: null
  }
];

function makeId(prefix = 'v6') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function cleanStr(val, max = 300) {
  return String(val ?? '').trim().slice(0, max);
}

function cloneSafe(obj) {
  try { return JSON.parse(JSON.stringify(obj)); } catch { return obj; }
}

function detectCrossProjectRequest(query) {
  const q = String(query || '').toLowerCase();
  return /\b(all projects|other projects|across projects|previous project|compare projects|cross-project)\b/.test(q);
}

function inferWorkflowStage(query) {
  const q = String(query || '').toLowerCase();
  if (/\b(debug|bug|error|fix|failing|crash|trace|exception)\b/.test(q)) return 'debug';
  if (/\b(test|verify|deploy|release|ci|audit)\b/.test(q)) return 'verify';
  if (/\b(architect|design|schema|plan|roadmap|spec)\b/.test(q)) return 'plan';
  if (/\b(study|exam|quiz|flashcard|learn|revise|formula)\b/.test(q)) return 'study';
  if (/\b(compare|benchmark|research|evidence|sources)\b/.test(q)) return 'research';
  if (/\b(draft|rewrite|polish|email|essay|tone|blog)\b/.test(q)) return 'write';
  return 'general';
}

function computeNextRecurrence(timestamp, recurrence, customDays = null) {
  const base = Number(timestamp);
  if (!Number.isFinite(base)) return null;
  const d = new Date(base);
  if (Number.isNaN(d.getTime())) return null;
  if (recurrence === 'daily') { d.setDate(d.getDate() + 1); return d.getTime(); }
  if (recurrence === 'weekly') { d.setDate(d.getDate() + 7); return d.getTime(); }
  if (recurrence === 'monthly') { d.setMonth(d.getMonth() + 1); return d.getTime(); }
  if (recurrence === 'weekdays') {
    d.setDate(d.getDate() + 1);
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
    return d.getTime();
  }
  if (recurrence === 'custom' && Number(customDays) > 0) {
    d.setDate(d.getDate() + Math.min(365, Math.max(1, Math.round(Number(customDays)))));
    return d.getTime();
  }
  return null;
}

function isInQuietHours(ts, quietStart = '22:00', quietEnd = '07:00') {
  if (!quietStart || !quietEnd) return false;
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return false;
  const [sh, sm] = String(quietStart).split(':').map(Number);
  const [eh, em] = String(quietEnd).split(':').map(Number);
  if (!Number.isFinite(sh) || !Number.isFinite(eh)) return false;
  const curMin = d.getHours() * 60 + d.getMinutes();
  const startMin = sh * 60 + (sm || 0);
  const endMin = eh * 60 + (em || 0);
  if (startMin > endMin) return curMin >= startMin || curMin < endMin;
  return curMin >= startMin && curMin < endMin;
}

export const ArixV5Core = {
  DOMAINS,
  GRAPH_TYPES,
  DEFAULT_DOMAIN_STYLES,
  PROFILE_360_SCHEMA,
  WORKFLOW_PRESETS,
  TOOL_CATALOG,
  DEFAULT_WORKFLOWS,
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
    if (!intel.tool_usage_meta || typeof intel.tool_usage_meta !== 'object') {
      intel.tool_usage_meta = {};
    }
    if (!Array.isArray(intel.pinned_tools)) intel.pinned_tools = [];
    if (!Array.isArray(intel.hidden_tools)) intel.hidden_tools = [];
    if (typeof intel.dock_locked !== 'boolean') intel.dock_locked = false;
    if (typeof intel.workflow_override !== 'string') intel.workflow_override = 'auto';
    if (typeof intel.adaptation_enabled !== 'boolean') intel.adaptation_enabled = true;

    // Context Graph + Change History
    if (!p.v5_context_graph || typeof p.v5_context_graph !== 'object') {
      p.v5_context_graph = { nodes: [], edges: [], history: [] };
    }
    if (!Array.isArray(p.v5_context_graph.nodes)) p.v5_context_graph.nodes = [];
    if (!Array.isArray(p.v5_context_graph.edges)) p.v5_context_graph.edges = [];
    if (!Array.isArray(p.v5_context_graph.history)) p.v5_context_graph.history = [];

    // Legacy v5 outcomes mirror (kept synced with v6_feedback)
    if (!p.v5_outcomes || typeof p.v5_outcomes !== 'object' || Array.isArray(p.v5_outcomes)) {
      const legacyArr = Array.isArray(p.v5_outcomes) ? p.v5_outcomes : [];
      p.v5_outcomes = { records: legacyArr };
    }
    if (!Array.isArray(p.v5_outcomes.records)) p.v5_outcomes.records = [];

    // V6 Pillar 1: Personal Intelligence Profile 360
    if (!p.v6_profile360 || typeof p.v6_profile360 !== 'object') {
      p.v6_profile360 = {};
    }
    for (const [key, def] of Object.entries(PROFILE_360_SCHEMA)) {
      if (!p.v6_profile360[key] || typeof p.v6_profile360[key] !== 'object') {
        p.v6_profile360[key] = {
          value: def.default,
          provenance: 'default',
          confidence: 0.5,
          observations: 0,
          pendingValue: null,
          pendingCount: 0,
          updatedAt: Date.now()
        };
      }
    }

    // V6 Pillar 2: Project-Specific Long-Term Memory (keyed by stable projectId)
    if (!p.v6_project_memories || typeof p.v6_project_memories !== 'object') {
      p.v6_project_memories = {};
    }

    // V6 Pillar 3: Response-Level Replaceable Feedback Store
    if (!p.v6_feedback || typeof p.v6_feedback !== 'object') {
      p.v6_feedback = { byMessageId: {} };
    }
    if (!p.v6_feedback.byMessageId || typeof p.v6_feedback.byMessageId !== 'object') {
      p.v6_feedback.byMessageId = {};
    }

    // V6 Pillar 8: Granular Privacy Control Centre
    if (!p.v6_privacy || typeof p.v6_privacy !== 'object') {
      p.v6_privacy = {
        conversational_memory: true,
        adaptive_learning: intel.adaptation_enabled !== false,
        local_persistence: true,
        cloud_sync: true,
        cross_project_isolation: true
      };
    } else {
      if (typeof p.v6_privacy.conversational_memory !== 'boolean') p.v6_privacy.conversational_memory = true;
      if (typeof p.v6_privacy.adaptive_learning !== 'boolean') p.v6_privacy.adaptive_learning = intel.adaptation_enabled !== false;
      if (typeof p.v6_privacy.local_persistence !== 'boolean') p.v6_privacy.local_persistence = true;
      if (typeof p.v6_privacy.cloud_sync !== 'boolean') p.v6_privacy.cloud_sync = true;
      if (typeof p.v6_privacy.cross_project_isolation !== 'boolean') p.v6_privacy.cross_project_isolation = true;
    }
    // Keep master switch synchronized both ways
    if (intel.adaptation_enabled === false || p.v6_privacy.adaptive_learning === false) {
      intel.adaptation_enabled = p.v6_privacy.adaptive_learning && intel.adaptation_enabled;
      p.v6_privacy.adaptive_learning = intel.adaptation_enabled;
    }

    // V7 Adaptive Dock 3.0 custom order & domain overrides
    if (!Array.isArray(intel.dock_order)) intel.dock_order = [];
    if (!p.v6_profile360.byDomain || typeof p.v6_profile360.byDomain !== 'object') p.v6_profile360.byDomain = {};

    // V6/V7 Multi-Step Workflow Automation (Bug #18 fix: initialized flag prevents re-seeding after intentional delete)
    if (!p.v6_workflows || typeof p.v6_workflows !== 'object') {
      p.v6_workflows = {
        initialized: true,
        autonomyLevel: 'approve',
        allowlistedActions: ['summarize_progress', 'draft_checklist', 'save_decision'],
        saved: cloneSafe(DEFAULT_WORKFLOWS)
      };
    }
    if (!['suggest', 'approve', 'controlled_auto'].includes(p.v6_workflows.autonomyLevel)) {
      p.v6_workflows.autonomyLevel = 'approve';
    }
    if (!Array.isArray(p.v6_workflows.allowlistedActions)) {
      p.v6_workflows.allowlistedActions = ['summarize_progress', 'draft_checklist', 'save_decision'];
    }
    if (!Array.isArray(p.v6_workflows.saved)) {
      p.v6_workflows.saved = p.v6_workflows.initialized ? [] : cloneSafe(DEFAULT_WORKFLOWS);
      p.v6_workflows.initialized = true;
    } else if (!p.v6_workflows.initialized && p.v6_workflows.saved.length === 0) {
      p.v6_workflows.saved = cloneSafe(DEFAULT_WORKFLOWS);
      p.v6_workflows.initialized = true;
    } else {
      p.v6_workflows.initialized = true;
    }
    if (!Array.isArray(p.v6_workflow_audit)) p.v6_workflow_audit = [];

    if (!Array.isArray(p.v7_workflow_runs)) p.v7_workflow_runs = [];
    if (!Array.isArray(p.v7_artifacts)) p.v7_artifacts = [];

    if (!p.v7_memory_layers || typeof p.v7_memory_layers !== 'object') {
      p.v7_memory_layers = { personal: [], session: [], task: [], pendingConfirmations: [] };
    }
    if (!Array.isArray(p.v7_memory_layers.personal)) p.v7_memory_layers.personal = [];
    if (!Array.isArray(p.v7_memory_layers.session)) p.v7_memory_layers.session = [];
    if (!Array.isArray(p.v7_memory_layers.task)) p.v7_memory_layers.task = [];
    if (!Array.isArray(p.v7_memory_layers.pendingConfirmations)) p.v7_memory_layers.pendingConfirmations = [];

    if (!p.v8_personal_vault || typeof p.v8_personal_vault !== 'object') {
    p.v8_personal_vault = {
      identity: { name: p.name || '', preferredName: '', location: p.location || '', role: p.profession || '' },
      deadlines: [],
      people: [],
      goals: [],
      constraints: [],
      personalFacts: [],
      history: []
    };
  }
  if (!p.v8_personal_vault.identity) p.v8_personal_vault.identity = { name: '', preferredName: '', location: '', role: '' };
  for (const k of ['deadlines', 'people', 'goals', 'constraints', 'personalFacts', 'history']) {
    if (!Array.isArray(p.v8_personal_vault[k])) p.v8_personal_vault[k] = [];
  }
  if (!p.v7_onboarding || typeof p.v7_onboarding !== 'object') {
      p.v7_onboarding = { completed: false, dismissed: false, completedAt: null };
    }

    if (!p.v6_reminders || typeof p.v6_reminders !== 'object') {
      p.v6_reminders = {
        quietHoursEnabled: false,
        quietStart: '22:00',
        quietEnd: '07:00',
        timeZone: (typeof Intl !== 'undefined' && Intl.DateTimeFormat)
          ? (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
          : 'UTC',
        lastSessionAt: Date.now(),
        previousSessionAt: Date.now()
      };
    }

    return p;
  },

  setAdaptationEnabled(profile, enabled) {
    const p = this.ensureV5State(profile);
    const val = Boolean(enabled);
    p.v5_intelligence.adaptation_enabled = val;
    p.v6_privacy.adaptive_learning = val;
    return val;
  },

  isAdaptationEnabled(profile) {
    const p = this.ensureV5State(profile);
    return p.v5_intelligence.adaptation_enabled !== false && p.v6_privacy.adaptive_learning !== false;
  },

  setPrivacySetting(profile, key, value) {
    const p = this.ensureV5State(profile);
    const allowed = ['conversational_memory', 'adaptive_learning', 'local_persistence', 'cloud_sync', 'cross_project_isolation'];
    if (!allowed.includes(key)) return null;
    const boolVal = Boolean(value);
    p.v6_privacy[key] = boolVal;
    if (key === 'adaptive_learning') {
      p.v5_intelligence.adaptation_enabled = boolVal;
    }
    return p.v6_privacy[key];
  },

  // --- Profile 360 Management (Pillar 1) ---
  setProfile360Preference(profile, key, value, provenance = 'user_confirmed', confidence = 0.75) {
    const p = this.ensureV5State(profile);
    const def = PROFILE_360_SCHEMA[key];
    if (!def || !def.options.includes(value)) return null;
    const slot = p.v6_profile360[key];
    if (provenance === 'user_confirmed') {
      slot.value = value;
      slot.provenance = 'user_confirmed';
      slot.confidence = 1.0;
      slot.observations = (slot.observations || 0) + 1;
      slot.pendingValue = null;
      slot.pendingCount = 0;
      slot.updatedAt = Date.now();
      return slot;
    }
    // Never overwrite user-confirmed preference with an inference
    if (slot.provenance === 'user_confirmed') return slot;
    // Outlier guard: require >= 2 consistent observations before shifting an inferred preference
    if (slot.value === value) {
      slot.observations = (slot.observations || 0) + 1;
      slot.confidence = Math.min(0.95, Math.max(slot.confidence || 0.5, Number(confidence) || 0.75) + 0.05);
      slot.updatedAt = Date.now();
      return slot;
    }
    if (slot.pendingValue === value) {
      slot.pendingCount = (slot.pendingCount || 0) + 1;
      if (slot.pendingCount >= 2) {
        slot.value = value;
        slot.provenance = 'inferred';
        slot.confidence = Math.max(0.55, Math.min(0.9, Number(confidence) || 0.7));
        slot.observations = slot.pendingCount;
        slot.pendingValue = null;
        slot.pendingCount = 0;
        slot.updatedAt = Date.now();
      }
    } else {
      slot.pendingValue = value;
      slot.pendingCount = 1;
    }
    return slot;
  },

  // --- Project-Specific Long-Term Memory (Pillar 2 & Defect #17) ---
  getProjectMemory(profile, projectId) {
    const p = this.ensureV5State(profile);
    const pid = cleanStr(projectId, 120);
    if (!pid) return null;
    if (!p.v6_project_memories[pid]) {
      p.v6_project_memories[pid] = {
        projectId: pid,
        architecture: '',
        constraints: '',
        bugs_fixes: '',
        decisions: '',
        docs: '',
        updatedAt: Date.now()
      };
    }
    return p.v6_project_memories[pid];
  },

  updateProjectMemory(profile, projectId, patch = {}) {
    const mem = this.getProjectMemory(profile, projectId);
    if (!mem) return null;
    for (const field of ['architecture', 'constraints', 'bugs_fixes', 'decisions', 'docs']) {
      if (patch[field] !== undefined) {
        mem[field] = cleanStr(patch[field], 600);
      }
    }
    mem.updatedAt = Date.now();
    return mem;
  },

  deleteProjectMemory(profile, projectId) {
    const p = this.ensureV5State(profile);
    const pid = cleanStr(projectId, 120);
    if (!pid) return false;
    delete p.v6_project_memories[pid];
    // Also remove project-scoped graph nodes & re-validate edges
    p.v5_context_graph.nodes = p.v5_context_graph.nodes.filter((n) => String(n.linkedProjectId || '') !== pid);
    this.validateGraphIntegrity(p);
    return true;
  },

  detectDomain(text) {
    const q = String(text || '').toLowerCase();
    if (!q) return 'general';
    const scores = { programming: 0, research: 0, writing: 0, business: 0, study: 0 };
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
      if (score > max) { max = score; best = domain; }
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

  // --- Subject-Wise Expertise Calibration & Spaced Revision (Pillar 7) ---
  upsertKnowledge(profile, { subject, level = 'intermediate', confidence = 0.75, provenance = 'inferred' }) {
    const p = this.ensureV5State(profile);
    const cleanSubj = cleanStr(subject, 80);
    if (!cleanSubj) return null;
    const validLevels = ['beginner', 'intermediate', 'advanced', 'expert'];
    const normLevel = validLevels.includes(level) ? level : 'intermediate';
    const normConf = Math.max(0.1, Math.min(1, Number(confidence) || 0.75));
    const normProv = provenance === 'user_confirmed' ? 'user_confirmed' : 'inferred';
    const now = Date.now();
    const initialIntervalDays = normLevel === 'beginner' ? 2 : normLevel === 'intermediate' ? 5 : 10;

    const existing = p.v5_intelligence.knowledge.find(
      (k) => k.subject.toLowerCase() === cleanSubj.toLowerCase()
    );
    if (existing) {
      if (existing.provenance === 'user_confirmed' && normProv === 'inferred') {
        return existing;
      }
      existing.level = normLevel;
      existing.confidence = normProv === 'user_confirmed' ? 1.0 : normConf;
      existing.provenance = normProv;
      existing.updatedAt = now;
      if (!existing.nextReviewAt) existing.nextReviewAt = now + initialIntervalDays * DAY_MS;
      return existing;
    }
    const entry = {
      id: makeId('kn'),
      subject: cleanSubj,
      level: normLevel,
      confidence: normProv === 'user_confirmed' ? 1.0 : normConf,
      provenance: normProv,
      reviewCount: 0,
      masteryScore: normLevel === 'expert' ? 0.95 : normLevel === 'advanced' ? 0.8 : normLevel === 'intermediate' ? 0.6 : 0.35,
      nextReviewAt: now + initialIntervalDays * DAY_MS,
      updatedAt: now
    };
    p.v5_intelligence.knowledge.unshift(entry);
    if (p.v5_intelligence.knowledge.length > 50) {
      p.v5_intelligence.knowledge = p.v5_intelligence.knowledge.slice(0, 50);
    }
    return entry;
  },

  recordSubjectReview(profile, id, passed = true) {
    const p = this.ensureV5State(profile);
    const item = p.v5_intelligence.knowledge.find((k) => k.id === id);
    if (!item) return null;
    item.reviewCount = (Number(item.reviewCount) || 0) + 1;
    const prevMastery = Number(item.masteryScore) || 0.5;
    item.masteryScore = passed
      ? Math.min(1, Number((prevMastery + 0.12).toFixed(2)))
      : Math.max(0.15, Number((prevMastery - 0.15).toFixed(2)));
    const nextDays = passed ? Math.min(45, Math.round(Math.pow(2, Math.min(5, item.reviewCount)) * 1.5)) : 1;
    item.nextReviewAt = Date.now() + nextDays * DAY_MS;
    item.updatedAt = Date.now();
    return item;
  },

  getDueSubjectReviews(profile, now = Date.now()) {
    const p = this.ensureV5State(profile);
    return p.v5_intelligence.knowledge.filter((k) => k.nextReviewAt && Number(k.nextReviewAt) <= now);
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

  // --- Context Graph: Integrity, History, Undo & Full CRUD (Defects #3, #4, #17) ---
  _pushGraphHistory(profile, actionLabel) {
    const p = this.ensureV5State(profile);
    p.v5_context_graph.history.unshift({
      id: makeId('gh'),
      action: actionLabel,
      ts: Date.now(),
      nodes: cloneSafe(p.v5_context_graph.nodes),
      edges: cloneSafe(p.v5_context_graph.edges)
    });
    if (p.v5_context_graph.history.length > 25) {
      p.v5_context_graph.history = p.v5_context_graph.history.slice(0, 25);
    }
  },

  validateGraphIntegrity(profile) {
    const p = this.ensureV5State(profile);
    const validIds = new Set(p.v5_context_graph.nodes.map((n) => n && n.id).filter(Boolean));
    const seenEdges = new Set();
    const beforeEdges = p.v5_context_graph.edges.length;
    p.v5_context_graph.edges = p.v5_context_graph.edges.filter((e) => {
      if (!e || !validIds.has(e.from) || !validIds.has(e.to) || e.from === e.to) return false;
      const key = `${e.from}|${e.to}|${e.relation || ''}`;
      if (seenEdges.has(key)) return false;
      seenEdges.add(key);
      return true;
    });
    if (p.v5_context_graph.edges.length > 300) {
      p.v5_context_graph.edges = p.v5_context_graph.edges.slice(0, 300);
    }
    return { valid: true, prunedEdges: beforeEdges - p.v5_context_graph.edges.length };
  },

  undoGraphChange(profile) {
    const p = this.ensureV5State(profile);
    if (!p.v5_context_graph.history.length) return null;
    const prev = p.v5_context_graph.history.shift();
    p.v5_context_graph.nodes = Array.isArray(prev.nodes) ? prev.nodes : [];
    p.v5_context_graph.edges = Array.isArray(prev.edges) ? prev.edges : [];
    this.validateGraphIntegrity(p);
    return prev;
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

    this._pushGraphHistory(p, `add:${cleanTitle}`);

    const existing = p.v5_context_graph.nodes.find(
      (n) => n.type === normType && n.title.toLowerCase() === cleanTitle.toLowerCase()
    );
    if (existing) {
      existing.summary = cleanStr(summary || existing.summary, 360);
      existing.tags = Array.from(new Set([...(existing.tags || []), ...normTags])).slice(0, 8);
      if (linkedChatId) existing.linkedChatId = linkedChatId;
      if (linkedProjectId) existing.linkedProjectId = String(linkedProjectId);
      existing.updatedAt = Date.now();
      this.validateGraphIntegrity(p);
      return existing;
    }

    const node = {
      id: makeId('cg'),
      type: normType,
      title: cleanTitle,
      summary: cleanStr(summary, 360),
      tags: normTags,
      linkedChatId: linkedChatId || null,
      linkedProjectId: linkedProjectId ? String(linkedProjectId) : null,
      provenance: provenance === 'user_confirmed' ? 'user_confirmed' : 'inferred',
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    p.v5_context_graph.nodes.unshift(node);

    // Auto-create edges to existing nodes sharing tags or project
    for (const other of p.v5_context_graph.nodes) {
      if (other.id === node.id) continue;
      const sharedTag = normTags.some((t) => (other.tags || []).includes(t));
      const sharedProj = node.linkedProjectId && other.linkedProjectId === node.linkedProjectId;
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
    }
    this.validateGraphIntegrity(p);
    return node;
  },

  updateGraphNode(profile, id, patch) {
    const p = this.ensureV5State(profile);
    const node = p.v5_context_graph.nodes.find((n) => n.id === id);
    if (!node) return null;
    this._pushGraphHistory(p, `edit:${node.title}`);
    if (patch.title !== undefined) node.title = cleanStr(patch.title, 120) || node.title;
    if (patch.summary !== undefined) node.summary = cleanStr(patch.summary, 360);
    if (patch.type && GRAPH_TYPES.includes(patch.type)) node.type = patch.type;
    if (patch.linkedProjectId !== undefined) {
      node.linkedProjectId = patch.linkedProjectId ? String(patch.linkedProjectId) : null;
    }
    if (patch.tags !== undefined) {
      node.tags = (Array.isArray(patch.tags) ? patch.tags : String(patch.tags).split(','))
        .map((t) => cleanStr(t, 32).toLowerCase())
        .filter(Boolean)
        .slice(0, 8);
    }
    node.provenance = 'user_confirmed';
    node.updatedAt = Date.now();
    this.validateGraphIntegrity(p);
    return node;
  },

  removeGraphNode(profile, id) {
    const p = this.ensureV5State(profile);
    const target = p.v5_context_graph.nodes.find((n) => n.id === id);
    if (!target) return false;
    this._pushGraphHistory(p, `remove:${target.title}`);
    p.v5_context_graph.nodes = p.v5_context_graph.nodes.filter((n) => n.id !== id);
    this.validateGraphIntegrity(p);
    return true;
  },

  searchGraph(profile, query = '', typeFilter = 'all', opts = {}) {
    const p = this.ensureV5State(profile);
    const q = String(query || '').trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter((t) => t.length > 1) : [];
    const activeProjectId = opts.activeProjectId ? String(opts.activeProjectId) : null;
    const isolateProjects = opts.allowCrossProject === true
      ? false
      : (opts.isolateProjects !== undefined ? Boolean(opts.isolateProjects) : Boolean(p.v6_privacy?.cross_project_isolation));

    return p.v5_context_graph.nodes
      .filter((n) => (typeFilter === 'all' || !typeFilter) ? true : n.type === typeFilter)
      .filter((n) => {
        if (!isolateProjects) return true;
        // Personal/global nodes (no linkedProjectId) are always visible; project-linked nodes require matching activeProjectId
        if (!n.linkedProjectId) return true;
        return Boolean(activeProjectId && String(n.linkedProjectId) === activeProjectId);
      })
      .map((n) => {
        if (!tokens.length) return { node: n, score: 1 };
        const hay = `${n.title} ${n.summary} ${(n.tags || []).join(' ')} ${n.type}`.toLowerCase();
        let score = 0;
        for (const tok of tokens) {
          if (n.title.toLowerCase().includes(tok)) score += 3;
          else if ((n.tags || []).some((t) => t.includes(tok))) score += 2;
          else if (hay.includes(tok)) score += 1;
        }
        if (activeProjectId && String(n.linkedProjectId || '') === activeProjectId) score += 2;
        return { node: n, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => (b.score - a.score) || ((b.node.updatedAt || 0) - (a.node.updatedAt || 0)))
      .map((item) => item.node);
  },

  // --- Adaptive Learning Engine 2.0: Per-Response Replaceable Feedback (Defects #6, #10 & Pillar 3) ---
  recordOutcome(profile, {
    domain = 'general',
    status,
    correctness = null,
    taskCompleted = null,
    explanationLevel = null,
    formatUseful = null,
    lengthFit = null,
    neededFollowup = false,
    strategyUsed = '',
    approach = '',
    toolUsed = '',
    modelId = '',
    query = '',
    messageId = null
  }) {
    const p = this.ensureV5State(profile);
    const validStatus = ['solved', 'partial', 'not_solved', 'different_approach'];
    const effectiveStatus = validStatus.includes(status) ? status : (validStatus.includes(taskCompleted) ? taskCompleted : null);
    if (!effectiveStatus) return null;

    const key = messageId ? String(messageId) : makeId('msg');
    const prev = p.v6_feedback.byMessageId[key] || {};
    const validCorrectness = ['correct', 'partial', 'incorrect'];
    const resolvedCorrectness = validCorrectness.includes(correctness)
      ? correctness
      : (prev.correctness || (effectiveStatus === 'solved' ? 'correct' : effectiveStatus === 'partial' ? 'partial' : 'incorrect'));
    const resolvedTaskCompleted = validStatus.includes(taskCompleted) ? taskCompleted : effectiveStatus;
    const validExp = ['too_basic', 'right_level', 'too_advanced'];
    const resolvedExp = validExp.includes(explanationLevel) ? explanationLevel : (prev.explanationLevel || 'right_level');
    const resolvedFormatUseful = typeof formatUseful === 'boolean' ? formatUseful : (typeof prev.formatUseful === 'boolean' ? prev.formatUseful : true);
    const effectiveStrategy = cleanStr(strategyUsed || approach || prev.strategyUsed || 'direct_reasoning', 180);

    const record = {
      id: prev.id || makeId('fb'),
      messageId: key,
      domain: DOMAINS.includes(domain) ? domain : (prev.domain || 'general'),
      status: effectiveStatus,
      taskCompleted: resolvedTaskCompleted,
      correctness: resolvedCorrectness,
      explanationLevel: resolvedExp,
      formatUseful: resolvedFormatUseful,
      lengthFit: ['too_short', 'just_right', 'too_long'].includes(lengthFit) ? lengthFit : (prev.lengthFit || 'just_right'),
      neededFollowup: Boolean(neededFollowup || effectiveStatus === 'not_solved' || effectiveStatus === 'different_approach'),
      strategyUsed: effectiveStrategy,
      approach: effectiveStrategy,
      toolUsed: cleanStr(toolUsed || prev.toolUsed || '', 64),
      modelId: cleanStr(modelId || prev.modelId || '', 64),
      query: cleanStr(query || prev.query || '', 140),
      ts: Date.now(),
      updatedAt: Date.now()
    };

    p.v6_feedback.byMessageId[key] = record;

    const allEntries = Object.values(p.v6_feedback.byMessageId)
      .sort((a, b) => (b.updatedAt || b.ts || 0) - (a.updatedAt || a.ts || 0))
      .slice(0, 120);
    p.v6_feedback.byMessageId = {};
    for (const item of allEntries) p.v6_feedback.byMessageId[item.messageId] = item;
    p.v5_outcomes.records = allEntries.slice(0, 80);

    if (record.lengthFit === 'too_short') {
      this.setProfile360Preference(p, 'answer_depth', 'deep_dive', 'inferred', 0.72);
    } else if (record.lengthFit === 'too_long') {
      this.setProfile360Preference(p, 'answer_depth', 'concise', 'inferred', 0.72);
    }
    if (record.explanationLevel === 'too_basic') {
      this.setProfile360Preference(p, 'technical_complexity', 'expert', 'inferred', 0.75);
    } else if (record.explanationLevel === 'too_advanced') {
      this.setProfile360Preference(p, 'technical_complexity', 'plain', 'inferred', 0.75);
    }

    if (record.toolUsed) {
      const meta = p.v5_intelligence.tool_usage_meta[record.toolUsed] || { count: 0, lastUsedAt: Date.now(), successes: 0, failures: 0 };
      if (effectiveStatus === 'solved' && resolvedCorrectness !== 'incorrect') meta.successes = (meta.successes || 0) + 1;
      else if (effectiveStatus === 'not_solved' || effectiveStatus === 'different_approach' || resolvedCorrectness === 'incorrect') meta.failures = (meta.failures || 0) + 1;
      p.v5_intelligence.tool_usage_meta[record.toolUsed] = meta;
    }

    return record;
  },

  // --- Context-Aware Adaptive Dock 2.0 (Defect #5 & Pillar 4) ---
  trackToolUsage(profile, toolId, saveDataEnabled = true) {
    const p = this.ensureV5State(profile);
    if (!saveDataEnabled || !this.isAdaptationEnabled(p)) return false;
    if (!toolId) return false;
    p.v5_intelligence.tool_usage[toolId] = (Number(p.v5_intelligence.tool_usage[toolId]) || 0) + 1;
    const meta = p.v5_intelligence.tool_usage_meta[toolId] || { count: 0, lastUsedAt: 0, successes: 0, failures: 0 };
    meta.count = (Number(meta.count) || 0) + 1;
    meta.lastUsedAt = Date.now();
    p.v5_intelligence.tool_usage_meta[toolId] = meta;
    return true;
  },

  togglePinTool(profile, toolId) {
    const p = this.ensureV5State(profile);
    const idx = p.v5_intelligence.pinned_tools.indexOf(toolId);
    if (idx >= 0) p.v5_intelligence.pinned_tools.splice(idx, 1);
    else p.v5_intelligence.pinned_tools.push(toolId);
    p.v5_intelligence.hidden_tools = p.v5_intelligence.hidden_tools.filter((id) => id !== toolId);
    return p.v5_intelligence.pinned_tools;
  },

  toggleHideTool(profile, toolId) {
    const p = this.ensureV5State(profile);
    if (toolId === 'context_graph') return p.v5_intelligence.hidden_tools;
    const idx = p.v5_intelligence.hidden_tools.indexOf(toolId);
    if (idx >= 0) p.v5_intelligence.hidden_tools.splice(idx, 1);
    else p.v5_intelligence.hidden_tools.push(toolId);
    p.v5_intelligence.pinned_tools = p.v5_intelligence.pinned_tools.filter((id) => id !== toolId);
    return p.v5_intelligence.hidden_tools;
  },

  getTopTools(profile, limit = 5, context = {}) {
    const p = this.ensureV5State(profile);
    const hidden = new Set(p.v5_intelligence.hidden_tools || []);
    const pinned = (p.v5_intelligence.pinned_tools || []).filter((id) => !hidden.has(id));
    const override = p.v5_intelligence.workflow_override || 'auto';

    if (override !== 'auto' && WORKFLOW_PRESETS[override]) {
      const presetIds = [...pinned, ...WORKFLOW_PRESETS[override].tools];
      const unique = Array.from(new Set(presetIds)).filter((id) => !hidden.has(id));
      return unique.map((id) => TOOL_CATALOG.find((t) => t.id === id)).filter(Boolean).slice(0, limit);
    }

    const now = Number(context.now) || Date.now();
    const activeDomain = context.domain || (context.query ? this.detectDomain(context.query) : 'general');
    const stage = context.workflowStage || (context.query ? inferWorkflowStage(context.query) : 'general');
    const usage = p.v5_intelligence.tool_usage || {};
    const usageMeta = p.v5_intelligence.tool_usage_meta || {};

    const customOrder = Array.isArray(p.v5_intelligence.dock_order) ? p.v5_intelligence.dock_order : [];
    const scored = TOOL_CATALOG
      .filter((t) => !hidden.has(t.id))
      .map((tool, catalogIdx) => {
        if (pinned.includes(tool.id)) return { tool, score: 10000 - pinned.indexOf(tool.id) };
        if (p.v5_intelligence.dock_locked) {
          const orderIdx = customOrder.indexOf(tool.id);
          return { tool, score: orderIdx >= 0 ? (5000 - orderIdx) : (1000 - catalogIdx) };
        }
        const customBoost = customOrder.includes(tool.id) ? Math.max(0, 2 - customOrder.indexOf(tool.id) * 0.25) : 0;

        const meta = usageMeta[tool.id] || {};
        const rawCount = Number(meta.count ?? usage[tool.id] ?? 0);
        const lastUsed = Number(meta.lastUsedAt || 0);
        const ageDays = lastUsed ? Math.max(0, (now - lastUsed) / DAY_MS) : 30;
        // Exponential recency decay (14-day half-life so old tools fade naturally)
        const recencyWeight = Math.exp(-ageDays / 14);
        const usageScore = Math.log1p(rawCount) * 3.5 * recencyWeight;

        // Outcome success rate boost
        const succ = Number(meta.successes || 0);
        const fail = Number(meta.failures || 0);
        const successBoost = (succ + fail) > 0 ? ((succ - fail * 0.5) / (succ + fail)) * 4 : 0;

        // Current domain & workflow stage relevance
        const domainBoost = (tool.domains || []).includes(activeDomain) ? 5 : 0;
        const stageBoost = (tool.stages || []).includes(stage) ? 4 : 0;

        return { tool, score: usageScore + successBoost + domainBoost + stageBoost + customBoost };
      })
      .sort((a, b) => b.score - a.score);

    const top = scored.slice(0, Math.max(1, limit - 1)).map((x) => x.tool);
    const cg = TOOL_CATALOG.find((t) => t.id === 'context_graph');
    if (cg && !hidden.has('context_graph') && !top.some((t) => t.id === 'context_graph')) {
      top.push(cg);
    }
    return top.slice(0, limit);
  },

  // --- Predictive Workflow Assistant (Pillar 5) ---
  predictNextWorkflowStep(profile, { query = '', messages = [], tasks = [], activeProjectId = null } = {}) {
    const p = this.ensureV5State(profile);
    const recentText = [
      query,
      ...(Array.isArray(messages) ? messages.slice(-4).map((m) => String(m?.content || '')) : [])
    ].join(' ').toLowerCase();
    const pendingTasks = (Array.isArray(tasks) ? tasks : []).filter((t) => t && !t.completed);
    const projNodes = this.searchGraph(p, '', 'all', { activeProjectId, isolateProjects: true });
    const hasDecision = projNodes.some((n) => n.type === 'decision');
    const autonomy = p.v6_workflows.autonomyLevel || 'approve';

    let suggestion = null;
    if (/\b(fail|failing|error|exception|stack trace|bug|broken)\b/.test(recentText)) {
      suggestion = {
        id: 'step_fix_and_verify',
        stage: 'Debugging & Verification',
        title: 'Generate targeted fix + regression test plan',
        actionType: 'draft_checklist',
        prompt: 'Based on the error above, produce a minimal root-cause fix and a concrete regression test checklist to verify deployment readiness.',
        reason: 'Detected test failure or runtime error in recent context.'
      };
    } else if (/\b(fixed|implemented|patched|completed|done|built)\b/.test(recentText)) {
      suggestion = {
        id: 'step_verify_deploy',
        stage: 'Verification & Release',
        title: 'Run security & deployment verification checklist',
        actionType: 'summarize_progress',
        prompt: 'Review what was just implemented for security gaps, edge cases, and produce a concise deployment verification checklist.',
        reason: 'Recent work indicates implementation completed; verification is the next logical step.'
      };
    } else if (hasDecision && pendingTasks.length > 0) {
      suggestion = {
        id: 'step_execute_task',
        stage: 'Execution',
        title: `Tackle next open task: ${cleanStr(pendingTasks[0].task || pendingTasks[0].title, 60)}`,
        actionType: 'summarize_progress',
        prompt: `Help me execute this next task step-by-step: ${pendingTasks[0].task || pendingTasks[0].title}`,
        reason: 'Active decisions are recorded and an open task is queued.'
      };
    } else if (/\b(architecture|design|plan|spec|roadmap)\b/.test(recentText)) {
      suggestion = {
        id: 'step_record_decision',
        stage: 'Architecture -> Implementation',
        title: 'Lock architecture decision into Context Graph & scaffold tasks',
        actionType: 'save_decision',
        prompt: 'Summarize the agreed architecture decision concisely and break it into ordered implementation milestones.',
        reason: 'Planning discussion detected; capturing decisions prevents context drift.'
      };
    } else if (pendingTasks.length > 0) {
      suggestion = {
        id: 'step_review_tasks',
        stage: 'Follow-Up',
        title: `Review ${pendingTasks.length} open task(s) & prioritize next action`,
        actionType: 'summarize_progress',
        prompt: 'Prioritize my open tasks by impact and urgency and suggest the first 20-minute action.',
        reason: 'Unfinished tasks detected in your workspace.'
      };
    } else {
      return null;
    }

    const canAutoRun = autonomy === 'controlled_auto' && (p.v6_workflows.allowlistedActions || []).includes(suggestion.actionType);
    return {
      ...suggestion,
      autonomyLevel: autonomy,
      canAutoRun,
      status: canAutoRun ? 'ready_auto' : (autonomy === 'approve' ? 'awaiting_approval' : 'suggested')
    };
  },

  recordWorkflowAudit(profile, entry) {
    const p = this.ensureV5State(profile);
    const rec = {
      id: makeId('wa'),
      actionType: cleanStr(entry.actionType || 'workflow', 64),
      title: cleanStr(entry.title || 'Workflow Action', 140),
      autonomyLevel: entry.autonomyLevel || p.v6_workflows.autonomyLevel,
      status: entry.status || 'executed',
      undoable: Boolean(entry.undoable),
      ts: Date.now()
    };
    p.v6_workflow_audit.unshift(rec);
    if (p.v6_workflow_audit.length > 80) p.v6_workflow_audit = p.v6_workflow_audit.slice(0, 80);
    return rec;
  },

  // --- Intelligent Reminders Engine (Defects #8, #9 & Pillar 9) ---
  createReminderRecord({ id, task, timestamp, recurrence = 'none', origin = 'user_requested', timeZone = null }) {
    const validRec = ['none', 'daily', 'weekly', 'weekdays'];
    return {
      id: id || makeId('rem'),
      task: cleanStr(task, 300),
      timestamp: Number(timestamp),
      recurrence: validRec.includes(recurrence) ? recurrence : 'none',
      origin: origin === 'ai_suggested' ? 'ai_suggested' : 'user_requested',
      timeZone: timeZone || (typeof Intl !== 'undefined' && Intl.DateTimeFormat ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC'),
      completed: false,
      snoozeCount: 0,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
  },

  snoozeReminder(taskObj, minutes = 15) {
    if (!taskObj || typeof taskObj !== 'object') return null;
    taskObj.timestamp = Date.now() + Math.max(1, Number(minutes)) * 60 * 1000;
    taskObj.snoozeCount = (Number(taskObj.snoozeCount) || 0) + 1;
    taskObj.missed = false;
    taskObj.updatedAt = Date.now();
    return taskObj;
  },

  recoverMissedReminders(tasks = [], profile = {}, now = Date.now()) {
    const p = this.ensureV5State(profile);
    const quiet = p.v6_reminders || {};
    const missed = [];
    const rescheduled = [];
    for (const t of (Array.isArray(tasks) ? tasks : [])) {
      if (!t || t.completed) continue;
      const ts = Number(t.timestamp);
      if (!Number.isFinite(ts)) continue;
      if (ts <= now) {
        t.missed = true;
        missed.push(t);
        if (t.recurrence && t.recurrence !== 'none') {
          let nextTs = computeNextRecurrence(ts, t.recurrence, t.customDays);
          let guard = 0;
          while (nextTs && nextTs <= now && guard < 400) {
            nextTs = computeNextRecurrence(nextTs, t.recurrence, t.customDays);
            guard++;
          }
          if (nextTs) {
            t.lastMissedTimestamp = ts;
            t.nextOccurrence = nextTs;
            t.timestamp = nextTs;
            t.missed = false;
            t.updatedAt = now;
            rescheduled.push(t);
          }
        }
      } else if (quiet.quietHoursEnabled && isInQuietHours(ts, quiet.quietStart, quiet.quietEnd)) {
        t.inQuietHours = true;
      }
    }
    return { missed, rescheduled, updatedTasks: Array.isArray(tasks) ? tasks : [] };
  },

  // --- Prompt Context Assembly (Master Switch + Profile 360 + Project Memory + Time-Decayed Feedback) ---
  buildPromptContext(profile, query, opts = {}) {
    const p = this.ensureV5State(profile);
    this.pruneExpiredInferred(p);
    const activeDomain = this.detectDomain(query);

    // Master Adaptation Switch (Defect #2): when disabled, emit ZERO personalization signals
    if (!this.isAdaptationEnabled(p)) {
      return {
        adaptationEnabled: false,
        activeDomain,
        domainStyle: DEFAULT_DOMAIN_STYLES.general,
        profile360Summary: [],
        projectMemorySummary: '',
        knowledgeLevels: [],
        scopeSummary: '',
        graphNodes: [],
        outcomeGuidance: [],
        predictedNextStep: null,
        adaptationReasons: ['Adaptive Intelligence is disabled in Settings']
      };
    }

    const activeProjectId = opts.activeProjectId ? String(opts.activeProjectId) : null;
    const allowCrossProject = Boolean(opts.allowCrossProject || detectCrossProjectRequest(query) || !p.v6_privacy.cross_project_isolation);
    const prefObj = p.v5_intelligence.domain_preferences[activeDomain];
    const domainStyle = prefObj?.style || DEFAULT_DOMAIN_STYLES[activeDomain] || DEFAULT_DOMAIN_STYLES.general;

    // 1. Profile 360 summary
    const profile360Summary = [];
    for (const [k, def] of Object.entries(PROFILE_360_SCHEMA)) {
      const slot = p.v6_profile360[k];
      if (slot && (slot.provenance === 'user_confirmed' || (slot.provenance === 'inferred' && slot.confidence >= 0.65))) {
        profile360Summary.push(`${def.label}: ${slot.value.replace(/_/g, ' ')} (${slot.provenance === 'user_confirmed' ? 'confirmed' : `${Math.round(slot.confidence * 100)}% inferred`})`);
      }
    }

    // 2. Project-Specific Long-Term Memory (strictly scoped by stable activeProjectId)
    let projectMemorySummary = '';
    if (activeProjectId && p.v6_project_memories[activeProjectId]) {
      const pm = p.v6_project_memories[activeProjectId];
      const parts = [];
      if (pm.architecture) parts.push(`Architecture: ${pm.architecture}`);
      if (pm.constraints) parts.push(`Constraints: ${pm.constraints}`);
      if (pm.bugs_fixes) parts.push(`Known Bugs/Fixes: ${pm.bugs_fixes}`);
      if (pm.decisions) parts.push(`Decisions: ${pm.decisions}`);
      if (pm.docs) parts.push(`Docs: ${pm.docs}`);
      projectMemorySummary = parts.join(' | ');
    }

    // 3. Subject-Wise Knowledge Levels
    const knowledgeLevels = p.v5_intelligence.knowledge
      .slice(0, 8)
      .map((k) => `${k.subject}: ${k.level} (${k.provenance === 'user_confirmed' ? 'confirmed' : `${Math.round((k.confidence || 0.7) * 100)}% inferred`})`);

    // 4. Scopes
    const scopeParts = [];
    if (p.v5_intelligence.scopes.personal) scopeParts.push(`Personal: ${p.v5_intelligence.scopes.personal}`);
    if (opts.activeProjectName || p.v5_intelligence.scopes.project) {
      scopeParts.push(`Project: ${[opts.activeProjectName, p.v5_intelligence.scopes.project].filter(Boolean).join(' — ')}`);
    }
    if (p.v5_intelligence.scopes.session) scopeParts.push(`Session: ${p.v5_intelligence.scopes.session}`);

    // 5. Project-Scoped Context Graph Retrieval (Defect #17)
    const matchedNodes = this.searchGraph(p, query, 'all', { activeProjectId, allowCrossProject }).slice(0, 5);
    const recentPinnedNodes = this.searchGraph(p, '', 'all', { activeProjectId, allowCrossProject })
      .filter((n) => (n.type === 'goal' || n.type === 'decision') && !matchedNodes.some((m) => m.id === n.id))
      .slice(0, 3);
    const combinedNodes = [...matchedNodes, ...recentPinnedNodes].slice(0, 6);
    const graphNodes = combinedNodes.map(
      (n) => `[${n.type.toUpperCase()}] ${n.title}${n.summary ? ': ' + n.summary : ''}`
    );

    // 6. Time-Decayed Response-Level Outcome Guidance (Defects #6, #10 & Pillar 3)
    const now = Date.now();
    const feedbackList = Object.values(p.v6_feedback.byMessageId || {});
    const sourceRecords = feedbackList.length ? feedbackList : (p.v5_outcomes.records || []);
    const weightedOutcomes = sourceRecords
      .filter((r) => r && (r.domain === activeDomain || r.domain === 'general'))
      .map((r) => {
        const ageDays = Math.max(0, (now - Number(r.updatedAt || r.ts || now)) / DAY_MS);
        const weight = Math.exp(-ageDays / 30);
        return { r, weight };
      })
      .filter((x) => x.weight >= 0.15)
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 6);

    const outcomeGuidance = weightedOutcomes.map(({ r }) => {
      const strat = r.strategyUsed || r.approach || r.query || 'previous strategy';
      const lenHint = r.lengthFit === 'too_short' ? ' (prefer deeper detail)' : r.lengthFit === 'too_long' ? ' (keep more concise)' : '';
      if (r.status === 'solved') return `WORKED (${r.domain}): ${strat}${lenHint}`;
      if (r.status === 'partial') return `PARTIAL (${r.domain}): expand beyond "${strat}"${lenHint}`;
      return `AVOID (${r.domain}): marked "${r.status}" on "${strat}"${lenHint} — use a different strategy`;
    });

    const predictedNextStep = this.predictNextWorkflowStep(p, {
      query,
      activeProjectId,
      tasks: opts.tasks || []
    });

    const adaptationReasons = [];
    adaptationReasons.push(`Domain: ${activeDomain}${prefObj ? (prefObj.provenance === 'user_confirmed' ? ' (your rule)' : ' (learned)') : ' (auto-detected)'}`);
    if (profile360Summary.length) adaptationReasons.push(`Profile 360: ${profile360Summary.slice(0, 2).join(', ')}`);
    if (projectMemorySummary) adaptationReasons.push(`Project Memory loaded (isolated: ${!allowCrossProject ? 'yes' : 'cross-project allowed'})`);
    if (knowledgeLevels.length) adaptationReasons.push(`Calibrated to ${p.v5_intelligence.knowledge.length} subject(s)`);
    if (scopeParts.length) adaptationReasons.push(`Active scopes: ${scopeParts.length}`);
    if (combinedNodes.length) adaptationReasons.push(`Context Graph: ${combinedNodes.map((n) => n.title).slice(0, 3).join(', ')}`);
    if (outcomeGuidance.length) adaptationReasons.push(`Guided by ${outcomeGuidance.length} time-weighted outcome(s)`);

    const retrievedMemories = this.retrieveRelevantMemories(p, query, { activeProjectId, limit: 6 });
    const taskMemorySummary = (p.v7_memory_layers?.task || []).slice(0, 3).map((t) => t.text).join(' | ');
    const contradictions = this.detectMemoryContradictions(p);
    if (retrievedMemories.length) adaptationReasons.push(`Memory 2.0: retrieved ${retrievedMemories.length} relevant item(s)`);

    return {
      adaptationEnabled: true,
      activeDomain,
      domainStyle,
      profile360Summary,
      projectMemorySummary,
      taskMemorySummary,
      retrievedMemories,
      contradictions,
      projectIsolated: !allowCrossProject,
      knowledgeLevels,
      scopeSummary: scopeParts.join(' | '),
      graphNodes,
      outcomeGuidance,
      predictedNextStep,
      adaptationReasons
    };
  },

  markSessionStart(profile) {
    const p = this.ensureV5State(profile);
    const now = Date.now();
    p.v6_reminders.previousSessionAt = Number(p.v6_reminders.lastSessionAt || now);
    p.v6_reminders.lastSessionAt = now;
    return p.v6_reminders;
  },

  reorderDockTools(profile, orderedIds = []) {
    const p = this.ensureV5State(profile);
    const validIds = new Set(TOOL_CATALOG.map((t) => t.id));
    p.v5_intelligence.dock_order = Array.from(new Set(
      (Array.isArray(orderedIds) ? orderedIds : []).filter((id) => validIds.has(id))
    ));
    return p.v5_intelligence.dock_order;
  },

  setDockLocked(profile, locked, currentVisibleIds = []) {
    const p = this.ensureV5State(profile);
    p.v5_intelligence.dock_locked = Boolean(locked);
    if (locked && Array.isArray(currentVisibleIds) && currentVisibleIds.length > 0) {
      this.reorderDockTools(p, currentVisibleIds);
    } else if (locked && (!p.v5_intelligence.dock_order || p.v5_intelligence.dock_order.length === 0)) {
      const current = this.getTopTools(p, TOOL_CATALOG.length, {});
      this.reorderDockTools(p, current.map((t) => t.id));
    }
    return p.v5_intelligence.dock_locked;
  },

  resetDockToDefault(profile) {
    const p = this.ensureV5State(profile);
    p.v5_intelligence.pinned_tools = [];
    p.v5_intelligence.hidden_tools = [];
    p.v5_intelligence.dock_order = [];
    p.v5_intelligence.dock_locked = false;
    p.v5_intelligence.workflow_override = 'auto';
    return true;
  },

  addMemoryEntry(profile, layer, text, opts = {}) {
    const p = this.ensureV5State(profile);
    const targetLayer = ['personal', 'session', 'task'].includes(layer) ? layer : 'personal';
    const cleanText = cleanStr(text, 280);
    if (!cleanText) return null;
    const confidence = Math.min(1, Math.max(0.1, Number(opts.confidence ?? 0.85)));
    const provenance = opts.provenance || 'user_confirmed';

    if (targetLayer === 'personal' && provenance === 'inferred' && confidence < 0.75) {
      const pending = { id: makeId('pmem'), layer: targetLayer, text: cleanText, confidence, provenance, createdAt: Date.now() };
      p.v7_memory_layers.pendingConfirmations.unshift(pending);
      p.v7_memory_layers.pendingConfirmations = p.v7_memory_layers.pendingConfirmations.slice(0, 20);
      return { queuedForConfirmation: true, item: pending };
    }

    const entry = {
      id: makeId('mem'),
      layer: targetLayer,
      text: cleanText,
      pinned: Boolean(opts.pinned),
      confidence,
      provenance,
      projectId: opts.projectId ? String(opts.projectId) : null,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    p.v7_memory_layers[targetLayer].unshift(entry);
    p.v7_memory_layers[targetLayer] = p.v7_memory_layers[targetLayer].slice(0, 80);
    return entry;
  },

  confirmPendingMemory(profile, pendingId, accept = true) {
    const p = this.ensureV5State(profile);
    const idx = p.v7_memory_layers.pendingConfirmations.findIndex((x) => x.id === pendingId);
    if (idx === -1) return false;
    const [item] = p.v7_memory_layers.pendingConfirmations.splice(idx, 1);
    if (accept && item) {
      this.addMemoryEntry(p, item.layer || 'personal', item.text, { confidence: 1.0, provenance: 'user_confirmed' });
    }
    return true;
  },

  retrieveRelevantMemories(profile, query, opts = {}) {
    const p = this.ensureV5State(profile);
    const tokens = String(query || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 3);
    const activeProjectId = opts.activeProjectId ? String(opts.activeProjectId) : null;
    const now = Date.now();
    const candidates = [];

    for (const m of p.v7_memory_layers.personal) candidates.push({ ...m, layer: 'personal' });
    if (activeProjectId && p.v6_project_memories[activeProjectId]) {
      const pm = p.v6_project_memories[activeProjectId];
      for (const field of ['objective', 'architecture', 'constraints', 'decisions', 'bugs_fixes']) {
        if (pm[field]) {
          const val = Array.isArray(pm[field]) ? pm[field].join('; ') : String(pm[field]);
          if (val.trim()) candidates.push({ id: `pm_${activeProjectId}_${field}`, layer: 'project', text: `${field}: ${val}`, confidence: 0.95, pinned: field === 'objective', updatedAt: pm.updatedAt || now });
        }
      }
    }
    for (const m of p.v7_memory_layers.session) candidates.push({ ...m, layer: 'session' });
    for (const m of p.v7_memory_layers.task) candidates.push({ ...m, layer: 'task' });

    return candidates
      .map((c) => {
        const lower = String(c.text || '').toLowerCase();
        let matchScore = 0;
        for (const tok of tokens) { if (lower.includes(tok)) matchScore += 2.2; }
        const ageDays = Math.max(0, (now - Number(c.updatedAt || c.createdAt || now)) / DAY_MS);
        const recency = Math.exp(-ageDays / 45);
        const score = matchScore + (c.pinned ? 3.5 : 0) + (Number(c.confidence || 0.7) * 1.5) + recency;
        return { ...c, relevanceScore: Number(score.toFixed(2)) };
      })
      .filter((c) => tokens.length === 0 || c.relevanceScore >= 2.0 || c.pinned)
      .sort((a, b) => b.relevanceScore - a.relevanceScore)
      .slice(0, Number(opts.limit || 8));
  },

  detectMemoryContradictions(profile) {
    const p = this.ensureV5State(profile);
    const warnings = [];
    const now = Date.now();
    for (const [pid, pm] of Object.entries(p.v6_project_memories || {})) {
      if (pm && pm.updatedAt && (now - Number(pm.updatedAt)) > 45 * DAY_MS) {
        warnings.push({ type: 'outdated_project_memory', projectId: pid, message: `Project memory for "${pm.name || pid}" has not been verified in over 45 days.` });
      }
    }
    const allTexts = [
      ...(Array.isArray(p.preferences) ? p.preferences : []),
      ...(p.v7_memory_layers.personal || []).map((m) => m.text)
    ].map((s) => String(s || '').toLowerCase());
    if (allTexts.some((t) => /\b(concise|short|brief)\b/.test(t)) && allTexts.some((t) => /\b(detailed|deep dive|comprehensive|long)\b/.test(t))) {
      warnings.push({ type: 'contradiction', message: 'Conflicting answer-length preferences detected (both concise and detailed saved).' });
    }
    return warnings;
  },

  createWorkflowRun(profile, workflowId, topic, opts = {}) {
    const p = this.ensureV5State(profile);
    const wf = (p.v6_workflows.saved || []).find((w) => w.id === workflowId);
    if (!wf) return null;
    const rawSteps = Array.isArray(wf.steps) && wf.steps.length ? wf.steps : ['Analyze objective', 'Produce structured deliverable'];
    const steps = rawSteps.map((s, idx) => {
      const isObj = s && typeof s === 'object';
      const title = isObj ? cleanStr(s.title, 120) : cleanStr(s, 120);
      const isFinal = idx === rawSteps.length - 1;
      return {
        id: `step_${idx + 1}`,
        index: idx,
        title,
        promptTemplate: isObj && s.promptTemplate
          ? String(s.promptTemplate)
          : `Step ${idx + 1}/${rawSteps.length} (${title}) for "${cleanStr(topic, 180)}". Previous context: {{prev.output}}`,
        dependsOn: idx > 0 ? [`step_${idx}`] : [],
        requiresApproval: isObj ? Boolean(s.requiresApproval) : (wf.autonomy !== 'controlled_auto' && isFinal),
        status: 'pending',
        output: '',
        error: null,
        startedAt: null,
        completedAt: null
      };
    });
    const run = {
      id: makeId('wfrun'),
      workflowId: wf.id,
      workflowName: wf.name,
      topic: cleanStr(topic, 220),
      projectId: opts.projectId ? String(opts.projectId) : null,
      status: 'running',
      currentStepIndex: 0,
      steps,
      preRunSnapshot: { graphNodesCount: p.v5_context_graph.nodes.length, artifactsCount: p.v7_artifacts.length },
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    p.v7_workflow_runs.unshift(run);
    p.v7_workflow_runs = p.v7_workflow_runs.slice(0, 40);
    return run;
  },

  async executeNextWorkflowStep(profile, runId, stepExecutor) {
    const p = this.ensureV5State(profile);
    const run = p.v7_workflow_runs.find((r) => r.id === runId);
    if (!run || ['completed', 'cancelled', 'rolled_back', 'paused'].includes(run.status)) return run;
    const step = run.steps[run.currentStepIndex];
    if (!step) { run.status = 'completed'; run.updatedAt = Date.now(); return run; }

    if (step.requiresApproval && step.status === 'pending') {
      step.status = 'awaiting_approval';
      run.status = 'awaiting_approval';
      run.updatedAt = Date.now();
      return run;
    }

    const prevOutput = run.currentStepIndex > 0 ? (run.steps[run.currentStepIndex - 1]?.output || '') : '';
    const prompt = String(step.promptTemplate || '')
      .replace(/\{\{topic\}\}/g, run.topic)
      .replace(/\{\{prev\.output\}\}/g, prevOutput.slice(0, 1800));

    step.status = 'running';
    step.startedAt = Date.now();
    step.error = null;
    run.status = 'running';
    run.updatedAt = Date.now();

    try {
      const output = typeof stepExecutor === 'function'
        ? await stepExecutor(prompt, step, run)
        : `Completed step "${step.title}" for "${run.topic}".`;
      step.output = String(output || '').slice(0, 6000);
      step.status = 'completed';
      step.completedAt = Date.now();
      run.currentStepIndex++;
      if (run.currentStepIndex >= run.steps.length) {
        run.status = 'completed';
        const wf = (p.v6_workflows.saved || []).find((w) => w.id === run.workflowId);
        if (wf) { wf.runCount = (Number(wf.runCount) || 0) + 1; wf.lastRunAt = Date.now(); }
        this.recordWorkflowAudit(p, { actionType: run.workflowId, title: `Completed: ${run.workflowName} (${run.topic})`, autonomyLevel: wf?.autonomy || 'approve', status: 'completed', runId: run.id });
      }
    } catch (err) {
      step.status = 'failed';
      step.error = String(err?.message || err || 'Step execution failed');
      run.status = 'failed';
    }
    run.updatedAt = Date.now();
    return run;
  },

  approveWorkflowStep(profile, runId, approved = true) {
    const p = this.ensureV5State(profile);
    const run = p.v7_workflow_runs.find((r) => r.id === runId);
    if (!run) return null;
    const step = run.steps[run.currentStepIndex];
    if (!step) return run;
    if (approved) {
      step.requiresApproval = false;
      step.status = 'pending';
      run.status = 'running';
    } else {
      step.status = 'skipped';
      run.status = 'cancelled';
      this.recordWorkflowAudit(p, { actionType: run.workflowId, title: `Rejected checkpoint: ${step.title}`, status: 'cancelled', runId: run.id });
    }
    run.updatedAt = Date.now();
    return run;
  },

  pauseWorkflowRun(profile, runId) {
    const p = this.ensureV5State(profile);
    const run = p.v7_workflow_runs.find((r) => r.id === runId);
    if (!run || run.status === 'completed') return null;
    run.status = 'paused';
    run.updatedAt = Date.now();
    return run;
  },

  rollbackWorkflowRun(profile, runId) {
    const p = this.ensureV5State(profile);
    const run = p.v7_workflow_runs.find((r) => r.id === runId);
    if (!run) return null;
    for (const s of run.steps) {
      if (s.status === 'completed' || s.status === 'running') s.status = 'rolled_back';
    }
    run.status = 'rolled_back';
    run.updatedAt = Date.now();
    this.recordWorkflowAudit(p, { actionType: run.workflowId, title: `Rolled back: ${run.workflowName}`, status: 'rolled_back', runId: run.id });
    return run;
  },

  generateCalibrationQuestions(subject, level = 'intermediate') {
    const s = cleanStr(subject || 'General Topic', 80);
    const lvl = cleanStr(level || 'intermediate', 24);
    return [
      {
        id: 'q1',
        prompt: `[${lvl}] Core Concept Check — In ${s}, which principle best separates foundational understanding from surface memorization?`,
        options: [
          'Explaining causal mechanisms, constraints, and failure modes',
          'Repeating definitions verbatim without applying trade-offs',
          'Ignoring edge cases and relying on a single example'
        ],
        correctIndex: 0,
        weakArea: 'Conceptual foundations'
      },
      {
        id: 'q2',
        prompt: `[${lvl}] Practical Diagnosis — When an approach in ${s} fails in practice, what is the strongest first diagnostic step?`,
        options: [
          'Rewrite everything from scratch without measuring',
          'Isolate the failing assumption with a minimal reproducible test',
          'Assume the environment is broken and stop investigating'
        ],
        correctIndex: 1,
        weakArea: 'Applied troubleshooting'
      },
      {
        id: 'q3',
        prompt: `[${lvl}] Synthesis & Trade-offs — How should you choose between two competing strategies in ${s}?`,
        options: [
          'Pick whichever has the newest buzzword',
          'Always optimize for shortest initial setup regardless of constraints',
          'Evaluate explicit criteria (accuracy, latency, maintainability, risk) against the goal'
        ],
        correctIndex: 2,
        weakArea: 'Decision trade-offs'
      }
    ];
  },

  evaluateCalibrationQuiz(profile, knowledgeId, questions = [], selectedIndices = []) {
    const p = this.ensureV5State(profile);
    const item = p.v5_intelligence.knowledge.find((k) => k.id === knowledgeId);
    if (!item || !Array.isArray(questions) || questions.length === 0) return null;
    let correct = 0;
    const weakAreas = [];
    questions.forEach((q, idx) => {
      if (Number(selectedIndices[idx]) === Number(q.correctIndex)) correct++;
      else if (q.weakArea) weakAreas.push(q.weakArea);
    });
    const accuracy = correct / questions.length;
    const passed = accuracy >= 0.66;
    this.recordSubjectReview(p, knowledgeId, passed);
    item.lastQuizScore = Math.round(accuracy * 100);
    item.weakAreas = Array.from(new Set(weakAreas)).slice(0, 6);
    if (!Array.isArray(item.quizHistory)) item.quizHistory = [];
    item.quizHistory.unshift({ ts: Date.now(), correct, total: questions.length, accuracy: item.lastQuizScore, passed, weakAreas: item.weakAreas });
    item.quizHistory = item.quizHistory.slice(0, 20);
    if (passed && item.masteryScore >= 0.85 && item.level === 'basic') item.level = 'intermediate';
    else if (passed && item.masteryScore >= 0.92 && item.level === 'intermediate') item.level = 'expert';
    return { passed, correct, total: questions.length, accuracy: item.lastQuizScore, masteryScore: item.masteryScore, weakAreas: item.weakAreas, nextReviewAt: item.nextReviewAt };
  },

  saveVersionedArtifact(profile, { id = null, title, type = 'document', content = '', projectId = null, note = 'Initial version' }) {
    const p = this.ensureV5State(profile);
    const cleanTitle = cleanStr(title || 'Untitled Artifact', 120);
    const cleanContent = String(content || '').slice(0, 60000);
    const now = Date.now();
    if (id) {
      const existing = p.v7_artifacts.find((a) => a.id === id);
      if (existing) {
        existing.versions.unshift({ version: existing.versions.length + 1, content: existing.content, note: 'Auto-saved prior version', ts: existing.updatedAt || now });
        existing.versions = existing.versions.slice(0, 15);
        existing.title = cleanTitle;
        existing.type = cleanStr(type || existing.type, 32);
        existing.content = cleanContent;
        existing.projectId = projectId !== undefined ? (projectId ? String(projectId) : null) : existing.projectId;
        existing.updatedAt = now;
        return existing;
      }
    }
    const art = {
      id: makeId('artv7'),
      title: cleanTitle,
      type: cleanStr(type, 32),
      content: cleanContent,
      projectId: projectId ? String(projectId) : null,
      versions: [{ version: 1, content: cleanContent, note: cleanStr(note, 100), ts: now }],
      createdAt: now,
      updatedAt: now
    };
    p.v7_artifacts.unshift(art);
    p.v7_artifacts = p.v7_artifacts.slice(0, 60);
    return art;
  },

  rollbackArtifactVersion(profile, artifactId, versionNumber) {
    const p = this.ensureV5State(profile);
    const art = p.v7_artifacts.find((a) => a.id === artifactId);
    if (!art || !Array.isArray(art.versions)) return null;
    const target = art.versions.find((v) => Number(v.version) === Number(versionNumber));
    if (!target) return null;
    art.content = target.content;
    art.updatedAt = Date.now();
    return art;
  },

  deleteVersionedArtifact(profile, artifactId) {
    const p = this.ensureV5State(profile);
    p.v7_artifacts = p.v7_artifacts.filter((a) => a.id !== artifactId);
    return true;
  },

  buildContinuityBrief(profile, chats = [], projects = [], tasks = [], opts = {}) {
    const p = this.ensureV5State(profile);
    const sortedChats = [...(Array.isArray(chats) ? chats : [])]
      .filter((c) => c && c.id && Array.isArray(c.messages) && c.messages.length > 0)
      .sort((a, b) => (b.updatedAt || b.timestamp || 0) - (a.updatedAt || a.timestamp || 0));
    const lastChat = sortedChats[0] || null;
    const allProjects = Array.isArray(projects) ? projects : [];
    const activeProjectId = opts.activeProjectId ? String(opts.activeProjectId) : null;
    const activeProject = activeProjectId ? allProjects.find((pr) => String(pr.id) === activeProjectId) : null;
    const activeProjects = activeProject
      ? [activeProject, ...allProjects.filter((pr) => String(pr.id) !== activeProjectId)].slice(0, 3)
      : allProjects.slice(0, 3);
    const pendingTasks = (Array.isArray(tasks) ? tasks : []).filter((t) => t && !t.completed).slice(0, 4);

    // Bug #12 fix: NEVER set allowCrossProject: true when activeProjectId is null
    const recentDecisions = activeProjectId
      ? this.searchGraph(p, '', 'all', { activeProjectId, allowCrossProject: false })
          .filter((n) => n.type === 'decision' || n.type === 'goal')
          .slice(0, 3)
      : this.searchGraph(p, '', 'all', { activeProjectId: null, allowCrossProject: false })
          .filter((n) => !n.linkedProjectId && (n.type === 'decision' || n.type === 'goal'))
          .slice(0, 3);

    const savedArtifacts = (Array.isArray(opts.artifacts) && opts.artifacts.length ? opts.artifacts : (p.v7_artifacts || []))
      .filter((a) => !activeProjectId || !a.projectId || String(a.projectId) === activeProjectId)
      .slice(0, 3);
    const pendingApprovals = (p.v7_workflow_runs || []).filter((r) => r.status === 'awaiting_approval').slice(0, 3);
    const dueReviews = this.getDueSubjectReviews(p).slice(0, 2);
    const predictedNextStep = this.predictNextWorkflowStep(p, {
      messages: lastChat?.messages || [],
      tasks: pendingTasks,
      activeProjectId
    });
    const prevSessionAt = Number(p.v6_reminders?.previousSessionAt || p.v6_reminders?.lastSessionAt || 0);
    const recentChanges = p.v5_context_graph.history
      .filter((h) => h.ts > prevSessionAt - DAY_MS)
      .slice(0, 3)
      .map((h) => h.action);

    const hasContent = Boolean(
      lastChat || activeProjects.length || pendingTasks.length || recentDecisions.length || savedArtifacts.length || dueReviews.length || pendingApprovals.length
    );
    return {
      hasContent,
      activeProject,
      activeProjectId,
      lastChat,
      activeProjects,
      pendingTasks,
      recentDecisions,
      savedArtifacts,
      pendingApprovals,
      dueReviews,
      predictedNextStep,
      recentChanges
    };
  },

  exportPersonalData(profile, workspaceExtras = {}) {
    const p = this.ensureV5State(profile);
    return JSON.stringify({
      exportedAt: new Date().toISOString(),
      schemaVersion: 'arix-v7.0',
      legacy_profile: {
        name: p.name || null,
        profession: p.profession || null,
        location: p.location || null,
        expertise_level: p.expertise_level || null,
        communication_style: p.communication_style || null,
        working_style: p.working_style || null,
        current_focus: p.current_focus || null,
        tech_stack: p.tech_stack || [],
        active_projects: p.active_projects || [],
        goals: p.goals || [],
        interests: p.interests || [],
        preferences: p.preferences || [],
        dislikes: p.dislikes || [],
        facts: p.facts || [],
        pinned_memories: p.pinned_memories || []
      },
      workspace: {
        chats: Array.isArray(workspaceExtras.chats) ? workspaceExtras.chats : [],
        projects: Array.isArray(workspaceExtras.projects) ? workspaceExtras.projects : [],
        sentinelTasks: Array.isArray(workspaceExtras.sentinelTasks) ? workspaceExtras.sentinelTasks : []
      },
      v7_memory_layers: p.v7_memory_layers,
      v7_artifacts: p.v7_artifacts,
      v7_workflow_runs: p.v7_workflow_runs,
      v7_onboarding: p.v7_onboarding,
      v6_privacy: p.v6_privacy,
      v6_profile360: p.v6_profile360,
      v6_project_memories: p.v6_project_memories,
      v6_feedback: p.v6_feedback,
      v6_workflows: p.v6_workflows,
      v6_workflow_audit: p.v6_workflow_audit,
      v6_reminders: p.v6_reminders,
      v5_intelligence: p.v5_intelligence,
      v5_context_graph: {
        nodes: p.v5_context_graph.nodes,
        edges: p.v5_context_graph.edges
      }
    }, null, 2);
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
  if (text !== undefined && text !== null && text !== '') node.textContent = String(text);
  return node;
}

let stylesInjected = false;
function injectV5Styles() {
  if (stylesInjected || typeof document === 'undefined') return;
  stylesInjected = true;
  const style = document.createElement('style');
  style.id = 'arix-v5-styles';
  style.textContent = `
    .axv5-dock { display:flex; flex-wrap:wrap; gap:8px; justify-content:center; margin:14px auto 6px; max-width:780px; }
    .axv5-dock-btn { display:inline-flex; align-items:center; gap:6px; padding:7px 13px; border-radius:999px; border:1px solid rgba(255,255,255,0.11); background:rgba(255,255,255,0.04); color:inherit; font-size:12.5px; font-weight:500; cursor:pointer; transition:all .18s ease; }
    .axv5-dock-btn:hover { background:rgba(56,189,248,0.14); border-color:rgba(56,189,248,0.45); transform:translateY(-1px); }
    .axv5-continuity { max-width:780px; margin:12px auto 10px; padding:14px 16px; border-radius:16px; border:1px solid rgba(56,189,248,0.22); background:linear-gradient(135deg, rgba(15,23,42,0.82), rgba(15,23,42,0.58)); backdrop-filter:blur(12px); text-align:left; color:#e2e8f0; }
    .axv5-continuity-hd { display:flex; align-items:center; justify-content:space-between; margin-bottom:10px; gap:8px; flex-wrap:wrap; }
    .axv5-continuity-title { font-size:12.5px; font-weight:700; letter-spacing:0.04em; text-transform:uppercase; color:#7dd3fc; }
    .axv5-continuity-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(195px, 1fr)); gap:10px; }
    .axv5-continuity-card { padding:10px 12px; border-radius:11px; background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.09); font-size:12.5px; }
    .axv5-continuity-label { font-size:10.5px; opacity:0.7; margin-bottom:4px; text-transform:uppercase; letter-spacing:0.03em; }
    .axv5-link-btn { background:none; border:none; color:#38bdf8; cursor:pointer; padding:0; font-size:12.5px; font-weight:600; text-align:left; }
    .axv5-link-btn:hover { text-decoration:underline; }
    .axv5-msg-bar { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; margin-top:10px; padding-top:8px; border-top:1px solid rgba(148,163,184,0.16); font-size:11.5px; }
    .axv5-why-chip { display:inline-flex; align-items:center; gap:5px; padding:3px 9px; border-radius:999px; background:rgba(56,189,248,0.12); border:1px solid rgba(56,189,248,0.3); color:#0284c7; cursor:pointer; font-size:11px; font-weight:600; }
    .axv5-why-panel { margin-top:8px; padding:10px 12px; border-radius:10px; background:#0f172a; color:#e2e8f0; border:1px solid rgba(56,189,248,0.28); font-size:12px; line-height:1.45; }
    .axv5-outcome-group { display:inline-flex; flex-wrap:wrap; align-items:center; gap:5px; }
    .axv5-outcome-btn { padding:3px 8px; border-radius:999px; border:1px solid rgba(148,163,184,0.3); background:transparent; color:inherit; font-size:11px; cursor:pointer; opacity:0.85; transition:all .15s; }
    .axv5-outcome-btn:hover { opacity:1; border-color:rgba(56,189,248,0.6); background:rgba(56,189,248,0.12); }
    .axv5-outcome-btn.active { opacity:1; background:rgba(16,185,129,0.2); border-color:rgba(16,185,129,0.6); color:#059669; font-weight:600; }
    .axv5-modal-backdrop { position:fixed; inset:0; z-index:99999; background:rgba(2,6,23,0.75); backdrop-filter:blur(8px); display:flex; align-items:center; justify-content:center; padding:16px; }
    .axv5-modal { width:min(960px, 96vw); max-height:90vh; overflow:hidden; display:flex; flex-direction:column; border-radius:18px; background:#0b1120; color:#e2e8f0; border:1px solid rgba(148,163,184,0.22); box-shadow:0 24px 64px rgba(0,0,0,0.65); }
    .axv5-modal-hd { display:flex; align-items:center; justify-content:space-between; padding:14px 20px; border-bottom:1px solid rgba(148,163,184,0.14); }
    .axv5-modal-tabs { display:flex; flex-wrap:wrap; gap:6px; padding:10px 20px; border-bottom:1px solid rgba(148,163,184,0.12); background:rgba(15,23,42,0.65); }
    .axv5-tab { padding:6px 11px; border-radius:8px; border:1px solid transparent; background:transparent; color:#94a3b8; font-size:12px; font-weight:600; cursor:pointer; }
    .axv5-tab.active { background:rgba(56,189,248,0.18); border-color:rgba(56,189,248,0.45); color:#e0f2fe; }
    .axv5-modal-body { padding:16px 20px; overflow-y:auto; flex:1; }
    .axv5-input, .axv5-select, .axv5-textarea { background:#111827; color:#f1f5f9; border:1px solid rgba(148,163,184,0.25); border-radius:9px; padding:7px 10px; font-size:12.5px; }
    .axv5-btn { padding:7px 12px; border-radius:9px; border:1px solid rgba(56,189,248,0.45); background:rgba(56,189,248,0.18); color:#e0f2fe; font-size:12px; font-weight:600; cursor:pointer; }
    .axv5-btn-danger { padding:5px 9px; border-radius:8px; border:1px solid rgba(239,68,68,0.45); background:rgba(239,68,68,0.14); color:#fca5a5; font-size:11.5px; cursor:pointer; }
    .axv5-btn-ghost { padding:5px 9px; border-radius:8px; border:1px solid rgba(148,163,184,0.25); background:transparent; color:#cbd5e1; font-size:11.5px; cursor:pointer; }
    .axv5-card { padding:12px 14px; border-radius:12px; background:rgba(30,41,59,0.58); border:1px solid rgba(148,163,184,0.16); margin-bottom:10px; }
    .axv5-pill { display:inline-block; padding:2px 7px; border-radius:999px; font-size:10.5px; font-weight:600; background:rgba(56,189,248,0.16); color:#7dd3fc; margin-right:6px; }
    .axv5-pill-warn { background:rgba(245,158,11,0.18); color:#fcd34d; }
    .axv5-pill-ok { background:rgba(16,185,129,0.18); color:#6ee7b7; }
    .axv5-settings-box { margin-top:14px; padding:12px; border-radius:12px; border:1px solid rgba(56,189,248,0.28); background:rgba(15,23,42,0.06); }
    .axv5-toggle-row { display:flex; align-items:center; justify-content:space-between; gap:10px; padding:7px 0; border-bottom:1px solid rgba(148,163,184,0.12); font-size:12.5px; }
  `;
  document.head.appendChild(style);
}

export const ArixV5UI = {
  injectStyles: injectV5Styles,

  renderAdaptiveDock(container, getProfile, onSelectTool, onOpenGraph, context = {}, saveProfile = null) {
    if (!container) return;
    injectV5Styles();
    container.textContent = '';
    const profile = ArixV5Core.ensureV5State(getProfile());
    const tools = ArixV5Core.getTopTools(profile, 6, context);
    const wrap = el('div', { class: 'axv5-dock', 'aria-label': 'Adaptive Dock 3.0 Quick Tools' });
    let draggedId = null;

    for (const tool of tools) {
      const chip = el('div', {
        class: 'axv5-dock-btn',
        draggable: 'true',
        style: 'display:inline-flex;align-items:center;gap:6px;user-select:none;'
      });
      chip.dataset.toolId = tool.id;
      chip.addEventListener('dragstart', () => { draggedId = tool.id; chip.style.opacity = '0.5'; });
      chip.addEventListener('dragend', () => { chip.style.opacity = '1'; draggedId = null; });
      chip.addEventListener('dragover', (ev) => { ev.preventDefault(); });
      chip.addEventListener('drop', (ev) => {
        ev.preventDefault();
        if (!draggedId || draggedId === tool.id) return;
        const ids = tools.map((t) => t.id);
        const fromIdx = ids.indexOf(draggedId);
        const toIdx = ids.indexOf(tool.id);
        if (fromIdx >= 0 && toIdx >= 0) {
          ids.splice(fromIdx, 1);
          ids.splice(toIdx, 0, draggedId);
          const p = ArixV5Core.ensureV5State(getProfile());
          ArixV5Core.reorderDockTools(p, ids);
          if (saveProfile) saveProfile(p);
          this.renderAdaptiveDock(container, getProfile, onSelectTool, onOpenGraph, context, saveProfile);
        }
      });

      const mainBtn = el('button', {
        type: 'button',
        style: 'background:none;border:none;color:inherit;cursor:pointer;display:inline-flex;align-items:center;gap:5px;padding:0;font:inherit;',
        onClick: () => {
          if (tool.action === 'open_graph') {
            if (onOpenGraph) onOpenGraph();
          } else if (onSelectTool) {
            onSelectTool(tool);
          }
        }
      });
      mainBtn.appendChild(el('span', {}, tool.icon));
      mainBtn.appendChild(el('span', {}, tool.label));
      chip.appendChild(mainBtn);

      if (tool.id !== 'context_graph') {
        const hideBtn = el('button', {
          type: 'button',
          title: `Hide ${tool.label}`,
          style: 'background:none;border:none;color:inherit;opacity:0.55;cursor:pointer;font-size:11px;padding:0 2px;line-height:1;',
          onClick: (ev) => {
            ev.stopPropagation();
            const p = ArixV5Core.ensureV5State(getProfile());
            ArixV5Core.toggleHideTool(p, tool.id);
            if (saveProfile) saveProfile(p);
            this.renderAdaptiveDock(container, getProfile, onSelectTool, onOpenGraph, context, saveProfile);
          }
        }, '×');
        chip.appendChild(hideBtn);
      }

      wrap.appendChild(chip);
    }

    const lockBtn = el('button', {
      type: 'button',
      class: 'axv5-dock-btn',
      title: profile.v5_intelligence.dock_locked ? 'Unlock Dock Order' : 'Lock Current Dock Order',
      onClick: () => {
        const p = ArixV5Core.ensureV5State(getProfile());
        ArixV5Core.setDockLocked(p, !p.v5_intelligence.dock_locked, tools.map((t) => t.id));
        if (saveProfile) saveProfile(p);
        this.renderAdaptiveDock(container, getProfile, onSelectTool, onOpenGraph, context, saveProfile);
      }
    }, profile.v5_intelligence.dock_locked ? '🔒 Locked' : '🔓 Lock Order');
    wrap.appendChild(lockBtn);

    if ((profile.v5_intelligence.hidden_tools || []).length > 0) {
      wrap.appendChild(el('button', {
        type: 'button',
        class: 'axv5-dock-btn',
        onClick: () => {
          const p = ArixV5Core.ensureV5State(getProfile());
          ArixV5Core.resetDockToDefault(p);
          if (saveProfile) saveProfile(p);
          this.renderAdaptiveDock(container, getProfile, onSelectTool, onOpenGraph, context, saveProfile);
        }
      }, `↺ Unhide (${profile.v5_intelligence.hidden_tools.length})`));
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
    const brief = ArixV5Core.buildContinuityBrief(profile, state.chats, state.projects, state.tasks, {
      activeProjectId: state.activeProjectId,
      artifacts: state.artifacts
    });
    if (!brief.hasContent) return;

    const card = el('div', { class: 'axv5-continuity' });
    const hd = el('div', { class: 'axv5-continuity-hd' });
    hd.appendChild(el('div', { class: 'axv5-continuity-title' }, 'Arix v6 Continuity — Pick Up Where You Left Off'));
    const actions = el('div', { style: 'display:flex;gap:8px;align-items:center;' });
    actions.appendChild(el('button', {
      type: 'button',
      class: 'axv5-btn-ghost',
      onClick: () => callbacks.onOpenGraph && callbacks.onOpenGraph('workflows')
    }, 'Workflows'));
    actions.appendChild(el('button', {
      type: 'button',
      class: 'axv5-btn-ghost',
      onClick: () => callbacks.onOpenGraph && callbacks.onOpenGraph('privacy')
    }, 'Control Centre'));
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

    if (brief.predictedNextStep) {
      const box = el('div', { class: 'axv5-continuity-card' });
      box.appendChild(el('div', { class: 'axv5-continuity-label' }, `Next Step (${brief.predictedNextStep.autonomyLevel})`));
      box.appendChild(el('button', {
        type: 'button',
        class: 'axv5-link-btn',
        onClick: () => callbacks.onRunPrompt && callbacks.onRunPrompt(brief.predictedNextStep.prompt, brief.predictedNextStep)
      }, `→ ${brief.predictedNextStep.title}`));
      grid.appendChild(box);
    }

    if (brief.activeProjects.length) {
      const box = el('div', { class: 'axv5-continuity-card' });
      box.appendChild(el('div', { class: 'axv5-continuity-label' }, 'Active Projects'));
      for (const pr of brief.activeProjects) {
        box.appendChild(el('div', { style: 'margin-bottom:3px;' }, `• ${pr.name || pr.title || 'Project'}`));
      }
      grid.appendChild(box);
    }

    if (brief.pendingTasks.length) {
      const box = el('div', { class: 'axv5-continuity-card' });
      box.appendChild(el('div', { class: 'axv5-continuity-label' }, 'Unfinished Tasks'));
      for (const t of brief.pendingTasks) {
        const badge = t.origin === 'ai_suggested' ? '[AI] ' : '';
        box.appendChild(el('div', { style: 'margin-bottom:3px;' }, `□ ${badge}${t.task || t.title || 'Reminder'}`));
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

    if (brief.dueReviews.length) {
      const box = el('div', { class: 'axv5-continuity-card' });
      box.appendChild(el('div', { class: 'axv5-continuity-label' }, 'Due for Spaced Review'));
      for (const rev of brief.dueReviews) {
        box.appendChild(el('button', {
          type: 'button',
          class: 'axv5-link-btn',
          onClick: () => callbacks.onRunPrompt && callbacks.onRunPrompt(`Give me a quick 3-question spaced-revision calibration drill on ${rev.subject} at ${rev.level} level.`)
        }, `↻ Review ${rev.subject}`));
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

    const reasons = Array.isArray(meta?.adaptationReasons) ? meta.adaptationReasons : [];
    const chipLabel = meta?.adaptationEnabled === false
      ? '✦ Adaptation Off'
      : `✦ Adapted (${meta?.activeDomain || 'general'})`;

    const whyChip = el('button', {
      type: 'button',
      class: 'axv5-why-chip',
      onClick: () => {
        if (whyPanel) { whyPanel.remove(); whyPanel = null; return; }
        whyPanel = el('div', { class: 'axv5-why-panel' });
        whyPanel.appendChild(el('div', { style: 'font-weight:700;margin-bottom:6px;color:#7dd3fc;' }, 'Why Arix personalized this response'));
        if (reasons.length) {
          for (const r of reasons) whyPanel.appendChild(el('div', { style: 'margin-bottom:3px;' }, `• ${r}`));
        } else {
          whyPanel.appendChild(el('div', {}, 'Standard response with active session settings.'));
        }
        const editRow = el('div', { style: 'margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;' });
        editRow.appendChild(el('button', {
          type: 'button',
          class: 'axv5-btn-ghost',
          onClick: () => callbacks.onOpenGraph && callbacks.onOpenGraph('profile360')
        }, 'Edit Profile 360'));
        editRow.appendChild(el('button', {
          type: 'button',
          class: 'axv5-btn-ghost',
          onClick: () => callbacks.onOpenGraph && callbacks.onOpenGraph('privacy')
        }, 'Memory Control Centre'));
        whyPanel.appendChild(editRow);
        bar.insertAdjacentElement('afterend', whyPanel);
      }
    }, chipLabel);
    bar.appendChild(whyChip);

    const outcomes = el('div', { class: 'axv5-outcome-group' });
    const profileNow = ArixV5Core.ensureV5State(getProfile());
    const existingFb = meta?.messageId ? profileNow.v6_feedback.byMessageId[String(meta.messageId)] : null;
    // Bug #16 fix: initialize from saved feedback rather than resetting to 'just_right'
    let currentLengthFit = existingFb?.lengthFit || 'just_right';
    let currentCorrectness = existingFb?.correctness || 'correct';
    let currentExpLevel = existingFb?.explanationLevel || 'right_level';
    let currentStatus = existingFb?.status || 'partial';

    const strategyDesc = meta?.strategyUsed
      || `${meta?.modelId || 'arix'} (${meta?.activeDomain || 'general'} reasoning${meta?.toolUsed ? ' via ' + meta.toolUsed : ''})`;

    const persistFb = (patch = {}) => {
      const p = ArixV5Core.ensureV5State(getProfile());
      if (!ArixV5Core.isAdaptationEnabled(p)) return;
      ArixV5Core.recordOutcome(p, {
        domain: meta?.activeDomain || 'general',
        status: patch.status || currentStatus,
        taskCompleted: patch.status || currentStatus,
        correctness: patch.correctness || currentCorrectness,
        explanationLevel: patch.explanationLevel || currentExpLevel,
        lengthFit: patch.lengthFit || currentLengthFit,
        strategyUsed: strategyDesc,
        toolUsed: meta?.toolUsed || '',
        modelId: meta?.modelId || '',
        query: meta?.query || '',
        messageId: meta?.messageId || null
      });
      if (saveProfile) saveProfile(p);
    };

    outcomes.appendChild(el('span', { style: 'opacity:0.65;margin-right:2px;' }, 'Task:'));
    for (const opt of [
      { key: 'solved', label: 'Solved' },
      { key: 'partial', label: 'Partial' },
      { key: 'not_solved', label: 'Not Solved' }
    ]) {
      const btn = el('button', {
        type: 'button',
        class: `axv5-outcome-btn${existingFb?.status === opt.key ? ' active' : ''}`,
        onClick: () => {
          currentStatus = opt.key;
          outcomes.querySelectorAll('.axv5-outcome-btn[data-kind="status"]').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          persistFb({ status: opt.key });
          if (opt.key === 'not_solved' && callbacks.onRetryApproach) callbacks.onRetryApproach(meta?.query || '', opt.key);
        }
      }, opt.label);
      btn.setAttribute('data-kind', 'status');
      outcomes.appendChild(btn);
    }

    outcomes.appendChild(el('span', { style: 'opacity:0.65;margin-left:4px;' }, 'Quality:'));
    for (const qopt of [{ key: 'correct', label: 'Accurate' }, { key: 'incorrect', label: 'Inaccurate' }]) {
      const qbtn = el('button', {
        type: 'button',
        class: `axv5-outcome-btn${existingFb?.correctness === qopt.key ? ' active' : ''}`,
        onClick: () => {
          currentCorrectness = qopt.key;
          outcomes.querySelectorAll('.axv5-outcome-btn[data-kind="quality"]').forEach((b) => b.classList.remove('active'));
          qbtn.classList.add('active');
          persistFb({ correctness: qopt.key });
        }
      }, qopt.label);
      qbtn.setAttribute('data-kind', 'quality');
      outcomes.appendChild(qbtn);
    }

    for (const lf of [{ key: 'too_short', label: 'Too Short' }, { key: 'too_long', label: 'Too Long' }]) {
      const lbtn = el('button', {
        type: 'button',
        class: `axv5-outcome-btn${existingFb?.lengthFit === lf.key ? ' active' : ''}`,
        onClick: () => {
          currentLengthFit = currentLengthFit === lf.key ? 'just_right' : lf.key;
          outcomes.querySelectorAll('.axv5-outcome-btn[data-kind="length"]').forEach((b) => b.classList.remove('active'));
          if (currentLengthFit === lf.key) lbtn.classList.add('active');
          persistFb({ lengthFit: currentLengthFit });
        }
      }, lf.label);
      lbtn.setAttribute('data-kind', 'length');
      outcomes.appendChild(lbtn);
    }

    if (callbacks.onSaveArtifact) {
      outcomes.appendChild(el('button', {
        type: 'button',
        class: 'axv5-outcome-btn',
        onClick: () => callbacks.onSaveArtifact(meta)
      }, 'Save Artifact'));
    }

    bar.appendChild(outcomes);
    msgEl.appendChild(bar);
  },

  openContextGraphModal(getProfile, saveProfile, initialTab = 'graph', extraCallbacks = {}) {
    injectV5Styles();
    const existing = document.getElementById('axv5-modal-backdrop');
    if (existing) existing.remove();

    let activeTab = initialTab || 'graph';
    let searchQuery = '';
    let typeFilter = 'all';
    let editingNodeId = null;

    const backdrop = el('div', { id: 'axv5-modal-backdrop', class: 'axv5-modal-backdrop' });
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });

    const modal = el('div', { class: 'axv5-modal' });
    const hd = el('div', { class: 'axv5-modal-hd' });
    hd.appendChild(el('div', { style: 'font-size:15px;font-weight:700;' }, 'Arix v6 — Personal Intelligence & Control Centre'));
    hd.appendChild(el('button', { type: 'button', class: 'axv5-btn-ghost', onClick: () => backdrop.remove() }, 'Close'));
    modal.appendChild(hd);

    const tabsBar = el('div', { class: 'axv5-modal-tabs' });
    const body = el('div', { class: 'axv5-modal-body' });

    const render = () => {
      const profile = ArixV5Core.ensureV5State(getProfile());
      ArixV5Core.pruneExpiredInferred(profile);
      const projectsList = extraCallbacks.getProjects ? extraCallbacks.getProjects() : [];
      const activeProjectId = extraCallbacks.getActiveProjectId ? extraCallbacks.getActiveProjectId() : null;

      tabsBar.textContent = '';
      const tabDefs = [
        { id: 'graph', label: `Context Graph (${profile.v5_context_graph.nodes.length})` },
        { id: 'profile360', label: 'Profile 360 & Projects' },
        { id: 'intelligence', label: 'Expertise & Scopes' },
        { id: 'workflows', label: `Workflows (${profile.v6_workflows.saved.length})` },
        { id: 'outcomes', label: `Outcomes (${Object.keys(profile.v6_feedback.byMessageId).length})` },
        { id: 'privacy', label: 'Memory Control Centre' }
      ];
      for (const t of tabDefs) {
        tabsBar.appendChild(el('button', {
          type: 'button',
          class: `axv5-tab${activeTab === t.id ? ' active' : ''}`,
          onClick: () => { activeTab = t.id; editingNodeId = null; render(); }
        }, t.label));
      }

      body.textContent = '';

      if (activeTab === 'graph') {
        const controls = el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;align-items:center;' });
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
        const undoBtn = el('button', {
          type: 'button',
          class: 'axv5-btn-ghost',
          onClick: () => {
            if (!profile.v5_context_graph.history.length) return;
            ArixV5Core.undoGraphChange(profile);
            saveProfile(profile);
            render();
          }
        }, `↶ Undo (${profile.v5_context_graph.history.length})`);
        controls.appendChild(searchIn);
        controls.appendChild(typeSel);
        controls.appendChild(undoBtn);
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
              tags: fTags.value,
              linkedProjectId: activeProjectId || null
            });
            saveProfile(profile);
            render();
          }
        }, '+ Add to Context Graph');
        form.appendChild(fType); form.appendChild(fTitle); form.appendChild(fSummary); form.appendChild(fTags); form.appendChild(fAdd);
        body.appendChild(form);

        const listWrap = el('div');
        body.appendChild(listWrap);

        const renderList = () => {
          listWrap.textContent = '';
          const nodes = ArixV5Core.searchGraph(profile, searchQuery, typeFilter, { isolateProjects: false });
          if (!nodes.length) {
            listWrap.appendChild(el('div', { style: 'opacity:0.65;font-size:13px;padding:12px 0;' }, 'No matching entities yet.'));
            return;
          }
          for (const n of nodes) {
            const card = el('div', { class: 'axv5-card' });
            if (editingNodeId === n.id) {
              // Full Edit-In-Place UI (Defect #3)
              const eGrid = el('div', { style: 'display:grid;grid-template-columns:130px 1fr;gap:8px;' });
              const eType = el('select', { class: 'axv5-select' });
              for (const gt of GRAPH_TYPES) {
                const o = el('option', { value: gt }, gt);
                if (gt === n.type) o.selected = true;
                eType.appendChild(o);
              }
              const eTitle = el('input', { class: 'axv5-input', value: n.title });
              const eSummary = el('input', { class: 'axv5-input', style: 'grid-column:1/-1;', value: n.summary || '' });
              const eTags = el('input', { class: 'axv5-input', value: (n.tags || []).join(', ') });
              const eActions = el('div', { style: 'display:flex;gap:6px;justify-content:flex-end;' });
              eActions.appendChild(el('button', {
                type: 'button',
                class: 'axv5-btn',
                onClick: () => {
                  ArixV5Core.updateGraphNode(profile, n.id, {
                    type: eType.value,
                    title: eTitle.value,
                    summary: eSummary.value,
                    tags: eTags.value
                  });
                  editingNodeId = null;
                  saveProfile(profile);
                  render();
                }
              }, 'Save Changes'));
              eActions.appendChild(el('button', {
                type: 'button',
                class: 'axv5-btn-ghost',
                onClick: () => { editingNodeId = null; render(); }
              }, 'Cancel'));
              eGrid.appendChild(eType); eGrid.appendChild(eTitle); eGrid.appendChild(eSummary); eGrid.appendChild(eTags); eGrid.appendChild(eActions);
              card.appendChild(eGrid);
            } else {
              const top = el('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:8px;' });
              const left = el('div');
              left.appendChild(el('span', { class: 'axv5-pill' }, n.type.toUpperCase()));
              if (n.linkedProjectId) left.appendChild(el('span', { class: 'axv5-pill axv5-pill-ok' }, `Project #${String(n.linkedProjectId).slice(0, 8)}`));
              left.appendChild(el('strong', { style: 'font-size:13.5px;' }, n.title));
              top.appendChild(left);
              const btns = el('div', { style: 'display:flex;gap:6px;' });
              btns.appendChild(el('button', {
                type: 'button',
                class: 'axv5-btn-ghost',
                onClick: () => { editingNodeId = n.id; render(); }
              }, 'Edit'));
              btns.appendChild(el('button', {
                type: 'button',
                class: 'axv5-btn-danger',
                onClick: () => {
                  if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm(`Delete "${n.title}" from Context Graph? (You can Undo afterward.)`)) return;
                  ArixV5Core.removeGraphNode(profile, n.id);
                  saveProfile(profile);
                  render();
                }
              }, 'Delete'));
              top.appendChild(btns);
              card.appendChild(top);
              if (n.summary) card.appendChild(el('div', { style: 'margin-top:6px;font-size:12.5px;opacity:0.88;' }, n.summary));
              if (Array.isArray(n.tags) && n.tags.length) {
                card.appendChild(el('div', { style: 'margin-top:6px;font-size:11px;opacity:0.7;' }, `Tags: ${n.tags.join(', ')} • Origin: ${n.provenance || 'user_confirmed'}`));
              }
            }
            listWrap.appendChild(card);
          }
        };
        renderList();
      } else if (activeTab === 'profile360') {
        body.appendChild(el('h4', { style: 'margin:0 0 8px;font-size:13px;color:#7dd3fc;' }, 'Personal Intelligence Profile 360 (Explicit vs Inferred)'));
        const p360Wrap = el('div', { class: 'axv5-card', style: 'display:grid;gap:8px;' });
        for (const [key, def] of Object.entries(PROFILE_360_SCHEMA)) {
          const slot = profile.v6_profile360[key];
          const row = el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;' });
          const lbl = el('div', { style: 'font-size:12.5px;' });
          lbl.appendChild(el('strong', {}, def.label));
          lbl.appendChild(el('span', {
            class: `axv5-pill ${slot.provenance === 'user_confirmed' ? 'axv5-pill-ok' : 'axv5-pill-warn'}`,
            style: 'margin-left:8px;'
          }, slot.provenance === 'user_confirmed' ? 'Confirmed' : `${slot.provenance} (${Math.round((slot.confidence || 0.5) * 100)}%)`));
          const sel = el('select', { class: 'axv5-select' });
          for (const opt of def.options) {
            const o = el('option', { value: opt }, opt.replace(/_/g, ' '));
            if (slot.value === opt) o.selected = true;
            sel.appendChild(o);
          }
          sel.addEventListener('change', () => {
            ArixV5Core.setProfile360Preference(profile, key, sel.value, 'user_confirmed');
            saveProfile(profile);
            render();
          });
          row.appendChild(lbl);
          row.appendChild(sel);
          p360Wrap.appendChild(row);
        }
        body.appendChild(p360Wrap);

        // Project-Specific Long-Term Memory Editor (Pillar 2)
        body.appendChild(el('h4', { style: 'margin:14px 0 8px;font-size:13px;color:#7dd3fc;' }, 'Project-Specific Long-Term Memory (Strict Isolation)'));
        const projCard = el('div', { class: 'axv5-card', style: 'display:grid;gap:8px;' });
        const pidSel = el('select', { class: 'axv5-select' });
        const knownIds = Array.from(new Set([
          ...(activeProjectId ? [String(activeProjectId)] : []),
          ...projectsList.map((pr) => String(pr.id)),
          ...Object.keys(profile.v6_project_memories || {})
        ]));
        if (!knownIds.length) knownIds.push('default_workspace');
        for (const pid of knownIds) {
          const match = projectsList.find((pr) => String(pr.id) === pid);
          pidSel.appendChild(el('option', { value: pid }, match ? `${match.name} (${pid})` : pid));
        }
        const fieldsWrap = el('div', { style: 'display:grid;gap:8px;' });
        const renderProjFields = () => {
          fieldsWrap.textContent = '';
          const pid = pidSel.value;
          const mem = ArixV5Core.getProjectMemory(profile, pid);
          for (const [fk, flabel] of [['architecture', 'Architecture'], ['constraints', 'Project Constraints'], ['bugs_fixes', 'Bugs & Fixes'], ['decisions', 'Key Decisions'], ['docs', 'Project Docs / Notes']]) {
            const inp = el('input', { class: 'axv5-input', value: mem[fk] || '', placeholder: `${flabel} for this project...` });
            inp.addEventListener('change', () => {
              ArixV5Core.updateProjectMemory(profile, pid, { [fk]: inp.value });
              saveProfile(profile);
            });
            fieldsWrap.appendChild(el('div', { style: 'font-size:11px;opacity:0.75;' }, flabel));
            fieldsWrap.appendChild(inp);
          }
          fieldsWrap.appendChild(el('button', {
            type: 'button',
            class: 'axv5-btn-danger',
            style: 'justify-self:start;',
            onClick: () => {
              if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm(`Delete ALL memory for project "${pid}"?`)) return;
              ArixV5Core.deleteProjectMemory(profile, pid);
              saveProfile(profile);
              render();
            }
          }, 'Delete This Project Memory'));
        };
        pidSel.addEventListener('change', renderProjFields);
        projCard.appendChild(pidSel);
        projCard.appendChild(fieldsWrap);
        renderProjFields();
        body.appendChild(projCard);
      } else if (activeTab === 'intelligence') {
        body.appendChild(el('h4', { style: 'margin:0 0 8px;font-size:13px;color:#7dd3fc;' }, 'Scoped Context Layers (Personal / Project / Session)'));
        const scopesWrap = el('div', { class: 'axv5-card', style: 'display:grid;gap:8px;' });
        for (const sc of ['personal', 'project', 'session']) {
          const row = el('div', { style: 'display:flex;gap:8px;align-items:center;' });
          row.appendChild(el('span', { style: 'width:76px;font-size:12px;font-weight:600;text-transform:capitalize;' }, sc));
          const inp = el('input', { class: 'axv5-input', style: 'flex:1;', value: profile.v5_intelligence.scopes[sc] || '', placeholder: `Active ${sc} context rule...` });
          inp.addEventListener('change', () => { ArixV5Core.setScopeNote(profile, sc, inp.value); saveProfile(profile); });
          row.appendChild(inp);
          scopesWrap.appendChild(row);
        }
        body.appendChild(scopesWrap);

        body.appendChild(el('h4', { style: 'margin:14px 0 8px;font-size:13px;color:#7dd3fc;' }, 'Contextual Domain Preferences'));
        const domWrap = el('div', { class: 'axv5-card', style: 'display:grid;gap:8px;' });
        for (const d of DOMAINS) {
          const row = el('div', { style: 'display:flex;gap:8px;align-items:center;' });
          row.appendChild(el('span', { style: 'width:98px;font-size:12px;font-weight:600;text-transform:capitalize;' }, d));
          const inp = el('input', { class: 'axv5-input', style: 'flex:1;', value: profile.v5_intelligence.domain_preferences[d]?.style || '', placeholder: DEFAULT_DOMAIN_STYLES[d] });
          inp.addEventListener('change', () => { ArixV5Core.setDomainPreference(profile, d, inp.value, 'user_confirmed'); saveProfile(profile); });
          row.appendChild(inp);
          domWrap.appendChild(row);
        }
        body.appendChild(domWrap);

        body.appendChild(el('h4', { style: 'margin:14px 0 8px;font-size:13px;color:#7dd3fc;' }, 'Subject-Wise Expertise Calibration & Spaced Revision'));
        const kForm = el('div', { style: 'display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap;' });
        const kSubj = el('input', { class: 'axv5-input', style: 'flex:1;', placeholder: 'Subject (e.g., Cryptography, Networking, Calculus)' });
        const kLvl = el('select', { class: 'axv5-select' });
        for (const lv of ['beginner', 'intermediate', 'advanced', 'expert']) kLvl.appendChild(el('option', { value: lv }, lv));
        kForm.appendChild(kSubj); kForm.appendChild(kLvl);
        kForm.appendChild(el('button', {
          type: 'button',
          class: 'axv5-btn',
          onClick: () => {
            if (!kSubj.value.trim()) return;
            ArixV5Core.upsertKnowledge(profile, { subject: kSubj.value, level: kLvl.value, provenance: 'user_confirmed' });
            saveProfile(profile);
            render();
          }
        }, '+ Add Subject'));
        body.appendChild(kForm);

        for (const k of profile.v5_intelligence.knowledge) {
          const row = el('div', { class: 'axv5-card', style: 'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;' });
          const left = el('div');
          left.appendChild(el('strong', {}, k.subject));
          left.appendChild(el('span', { class: 'axv5-pill', style: 'margin-left:8px;' }, k.level));
          left.appendChild(el('span', { class: `axv5-pill ${k.provenance === 'user_confirmed' ? 'axv5-pill-ok' : 'axv5-pill-warn'}` },
            k.provenance === 'user_confirmed' ? 'Confirmed' : `Inferred (${Math.round((k.confidence || 0.7) * 100)}%)`));
          if (k.nextReviewAt) {
            const due = Number(k.nextReviewAt) <= Date.now();
            left.appendChild(el('span', { class: `axv5-pill ${due ? 'axv5-pill-warn' : ''}` }, due ? 'Due for Review' : `Mastery ${Math.round((k.masteryScore || 0.5) * 100)}%`));
          }
          row.appendChild(left);
          const right = el('div', { style: 'display:flex;gap:6px;' });
          right.appendChild(el('button', {
            type: 'button',
            class: 'axv5-btn-ghost',
            onClick: () => {
              ArixV5UI.openCalibrationQuizModal(k, () => profile, (updatedP) => {
                saveProfile(updatedP);
                render();
              });
            }
          }, 'Take Calibration Quiz'));
          right.appendChild(el('button', {
            type: 'button',
            class: 'axv5-btn-danger',
            onClick: () => { ArixV5Core.removeKnowledge(profile, k.id); saveProfile(profile); render(); }
          }, 'Remove'));
          row.appendChild(right);
          body.appendChild(row);
        }
      } else if (activeTab === 'workflows') {
        // Predictive Autonomy Level + Personal Workflow Automation (Pillars 5 & 10)
        const autoCard = el('div', { class: 'axv5-card', style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;' });
        autoCard.appendChild(el('div', { style: 'font-size:12.5px;font-weight:600;' }, 'Predictive Assistant Autonomy Level:'));
        const autoSel = el('select', { class: 'axv5-select' });
        for (const [val, lbl] of [['suggest', 'Suggest Only'], ['approve', 'Prepare & Ask Approval'], ['controlled_auto', 'Controlled Auto (Allow-listed)']]) {
          const o = el('option', { value: val }, lbl);
          if (profile.v6_workflows.autonomyLevel === val) o.selected = true;
          autoSel.appendChild(o);
        }
        autoSel.addEventListener('change', () => { profile.v6_workflows.autonomyLevel = autoSel.value; saveProfile(profile); render(); });
        autoCard.appendChild(autoSel);
        body.appendChild(autoCard);

        // Create New Workflow
        const wfForm = el('div', { class: 'axv5-card', style: 'display:grid;gap:8px;' });
        const wfName = el('input', { class: 'axv5-input', placeholder: 'New personal workflow name (e.g., Weekly Architecture Review)' });
        const wfTpl = el('input', { class: 'axv5-input', placeholder: 'Prompt template (use {{topic}} as placeholder)...' });
        wfForm.appendChild(wfName); wfForm.appendChild(wfTpl);
        wfForm.appendChild(el('button', {
          type: 'button',
          class: 'axv5-btn',
          style: 'justify-self:start;',
          onClick: () => {
            if (!wfName.value.trim() || !wfTpl.value.trim()) return;
            profile.v6_workflows.saved.unshift({
              id: makeId('wf'),
              name: cleanStr(wfName.value, 90),
              description: 'Custom recurring workflow',
              steps: ['Execute personalized workflow'],
              promptTemplate: cleanStr(wfTpl.value, 600),
              autonomy: profile.v6_workflows.autonomyLevel,
              runCount: 0,
              lastRunAt: null
            });
            saveProfile(profile);
            render();
          }
        }, '+ Save Recurring Workflow'));
        body.appendChild(wfForm);

        for (const wf of profile.v6_workflows.saved) {
          const card = el('div', { class: 'axv5-card', style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;' });
          const left = el('div', { style: 'flex:1;min-width:220px;' });
          left.appendChild(el('strong', { style: 'font-size:13px;' }, wf.name));
          left.appendChild(el('span', { class: 'axv5-pill', style: 'margin-left:8px;' }, `Runs: ${wf.runCount || 0}`));
          left.appendChild(el('div', { style: 'font-size:11.5px;opacity:0.78;margin-top:4px;' }, wf.description || wf.promptTemplate));
          card.appendChild(left);
          const right = el('div', { style: 'display:flex;gap:6px;' });
          right.appendChild(el('button', {
            type: 'button',
            class: 'axv5-btn',
            onClick: () => {
              const topic = (typeof window !== 'undefined' && typeof window.prompt === 'function')
                ? (window.prompt(`Topic / target for "${wf.name}":`, '') ?? '')
                : '';
              if (!topic.trim()) return;
              const run = ArixV5Core.createWorkflowRun(profile, wf.id, topic.trim(), {
                projectId: extraCallbacks.getActiveProjectId ? extraCallbacks.getActiveProjectId() : null
              });
              saveProfile(profile);
              if (run && extraCallbacks.onRunWorkflowStep) {
                ArixV5Core.executeNextWorkflowStep(profile, run.id, extraCallbacks.onRunWorkflowStep).then(() => {
                  saveProfile(profile);
                  render();
                });
              } else {
                render();
              }
            }
          }, 'Run'));
          right.appendChild(el('button', {
            type: 'button',
            class: 'axv5-btn-danger',
            onClick: () => {
              profile.v6_workflows.saved = profile.v6_workflows.saved.filter((x) => x.id !== wf.id);
              saveProfile(profile);
              render();
            }
          }, 'Delete'));
          card.appendChild(right);
          body.appendChild(card);
        }
        if (profile.v6_workflows.saved.length === 0) {
          const restoreRow = el('div', { class: 'axv5-card', style: 'display:flex;justify-content:space-between;align-items:center;' });
          restoreRow.appendChild(el('span', { style: 'font-size:12px;opacity:0.8;' }, 'All saved workflows deleted.'));
          restoreRow.appendChild(el('button', {
            type: 'button',
            class: 'axv5-btn-ghost',
            onClick: () => { profile.v6_workflows.saved = cloneSafe(DEFAULT_WORKFLOWS); saveProfile(profile); render(); }
          }, 'Restore Default Workflows'));
          body.appendChild(restoreRow);
        }
        if ((profile.v7_workflow_runs || []).length > 0) {
          body.appendChild(el('div', { style: 'font-size:12px;font-weight:700;margin-top:8px;color:#7dd3fc;' }, 'Multi-Step Workflow Runs & History'));
          for (const run of profile.v7_workflow_runs.slice(0, 6)) {
            const rCard = el('div', { class: 'axv5-card', style: 'display:grid;gap:6px;' });
            const rHead = el('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;' });
            rHead.appendChild(el('strong', { style: 'font-size:12.5px;' }, `${run.workflowName}: ${run.topic}`));
            rHead.appendChild(el('span', { class: `axv5-pill ${run.status === 'completed' ? 'axv5-pill-ok' : run.status === 'awaiting_approval' ? 'axv5-pill-warn' : ''}` }, run.status));
            rCard.appendChild(rHead);
            for (const st of run.steps) {
              rCard.appendChild(el('div', { style: 'font-size:11.5px;opacity:0.85;' }, `${st.index + 1}. [${st.status}] ${st.title}${st.output ? ' — ' + st.output.slice(0, 90) : ''}`));
            }
            const rBtns = el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;' });
            if (run.status === 'awaiting_approval') {
              rBtns.appendChild(el('button', {
                type: 'button', class: 'axv5-btn',
                onClick: () => {
                  ArixV5Core.approveWorkflowStep(profile, run.id, true);
                  saveProfile(profile);
                  if (extraCallbacks.onRunWorkflowStep) {
                    ArixV5Core.executeNextWorkflowStep(profile, run.id, extraCallbacks.onRunWorkflowStep).then(() => { saveProfile(profile); render(); });
                  } else { render(); }
                }
              }, 'Approve & Continue'));
              rBtns.appendChild(el('button', {
                type: 'button', class: 'axv5-btn-danger',
                onClick: () => { ArixV5Core.approveWorkflowStep(profile, run.id, false); saveProfile(profile); render(); }
              }, 'Reject'));
            } else if (run.status === 'running' || run.status === 'paused' || run.status === 'failed') {
              rBtns.appendChild(el('button', {
                type: 'button', class: 'axv5-btn',
                onClick: () => {
                  run.status = 'running';
                  ArixV5Core.executeNextWorkflowStep(profile, run.id, extraCallbacks.onRunWorkflowStep).then(() => { saveProfile(profile); render(); });
                }
              }, run.status === 'failed' ? 'Retry Step' : 'Run Next Step'));
              if (run.status === 'running') {
                rBtns.appendChild(el('button', { type: 'button', class: 'axv5-btn-ghost', onClick: () => { ArixV5Core.pauseWorkflowRun(profile, run.id); saveProfile(profile); render(); } }, 'Pause'));
              }
            }
            if (run.status !== 'rolled_back') {
              rBtns.appendChild(el('button', {
                type: 'button', class: 'axv5-btn-danger',
                onClick: () => { ArixV5Core.rollbackWorkflowRun(profile, run.id); saveProfile(profile); render(); }
              }, 'Rollback'));
            }
            rCard.appendChild(rBtns);
            body.appendChild(rCard);
          }
        }
      } else if (activeTab === 'outcomes') {
        const list = Object.values(profile.v6_feedback.byMessageId || {});
        if (!list.length) {
          body.appendChild(el('div', { style: 'opacity:0.7;font-size:13px;' }, 'No response-level outcome signals yet. Rate any AI response below its bubble (editable in-place).'));
        } else {
          for (const rec of list) {
            const card = el('div', { class: 'axv5-card', style: 'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;' });
            const left = el('div');
            left.appendChild(el('span', { class: `axv5-pill ${rec.status === 'solved' ? 'axv5-pill-ok' : 'axv5-pill-warn'}` }, rec.status.replace('_', ' ').toUpperCase()));
            left.appendChild(el('span', { class: 'axv5-pill' }, rec.domain));
            if (rec.lengthFit && rec.lengthFit !== 'just_right') left.appendChild(el('span', { class: 'axv5-pill axv5-pill-warn' }, rec.lengthFit.replace('_', ' ')));
            left.appendChild(el('span', { style: 'font-size:12px;' }, `${rec.query || 'Response'} — Strategy: ${rec.strategyUsed || rec.approach}`));
            card.appendChild(left);
            card.appendChild(el('button', {
              type: 'button',
              class: 'axv5-btn-danger',
              onClick: () => {
                delete profile.v6_feedback.byMessageId[rec.messageId];
                profile.v5_outcomes.records = Object.values(profile.v6_feedback.byMessageId).slice(0, 80);
                saveProfile(profile);
                render();
              }
            }, 'Delete'));
            body.appendChild(card);
          }
        }
      } else if (activeTab === 'privacy') {
        // Memory Control Centre (Defect #2, #11 & Pillar 8)
        body.appendChild(el('h4', { style: 'margin:0 0 8px;font-size:13px;color:#7dd3fc;' }, 'Memory Control Centre — Granular Privacy Boundaries'));
        const privCard = el('div', { class: 'axv5-card' });
        const toggles = [
          ['adaptive_learning', 'Master Adaptive Intelligence Switch (domain styles, Profile 360, knowledge, outcomes, dock)'],
          ['conversational_memory', 'Conversational Memory Extraction (auto-learn facts from chats)'],
          ['cross_project_isolation', 'Strict Project Isolation ("Do not use anything from my other projects")'],
          ['local_persistence', 'Local Browser Persistence (save profile to this device)'],
          ['cloud_sync', 'Cloud Synchronization (sync profile to your signed-in Supabase account)']
        ];
        for (const [key, label] of toggles) {
          const row = el('div', { class: 'axv5-toggle-row' });
          row.appendChild(el('span', {}, label));
          const cb = el('input', { type: 'checkbox' });
          cb.checked = Boolean(profile.v6_privacy[key]);
          cb.addEventListener('change', () => {
            ArixV5Core.setPrivacySetting(profile, key, cb.checked);
            saveProfile(profile);
            render();
          });
          row.appendChild(cb);
          privCard.appendChild(row);
        }
        body.appendChild(privCard);

        // Adaptive Dock Pin/Lock Controls (Pillar 4)
        body.appendChild(el('h4', { style: 'margin:14px 0 8px;font-size:13px;color:#7dd3fc;' }, 'Adaptive Dock Controls (Pin / Lock)'));
        const dockCard = el('div', { class: 'axv5-card', style: 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;' });
        const lockBtn = el('button', {
          type: 'button',
          class: profile.v5_intelligence.dock_locked ? 'axv5-btn' : 'axv5-btn-ghost',
          onClick: () => { ArixV5Core.setDockLocked(profile, !profile.v5_intelligence.dock_locked); saveProfile(profile); render(); }
        }, profile.v5_intelligence.dock_locked ? '🔒 Dock Locked' : '🔓 Lock Dock Order');
        dockCard.appendChild(lockBtn);
        for (const t of TOOL_CATALOG.filter((x) => x.id !== 'context_graph')) {
          const isPinned = (profile.v5_intelligence.pinned_tools || []).includes(t.id);
          dockCard.appendChild(el('button', {
            type: 'button',
            class: isPinned ? 'axv5-btn' : 'axv5-btn-ghost',
            onClick: () => { ArixV5Core.togglePinTool(profile, t.id); saveProfile(profile); render(); }
          }, `${isPinned ? '★ ' : ''}${t.label}`));
        }
        body.appendChild(dockCard);

        // Export & Clear Controls
        const expRow = el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;' });
        expRow.appendChild(el('button', {
          type: 'button',
          class: 'axv5-btn',
          onClick: () => {
            const blob = new Blob([ArixV5Core.exportPersonalData(profile, extraCallbacks.getWorkspaceExport ? extraCallbacks.getWorkspaceExport() : {})], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `arix-v6-memory-export-${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }
        }, 'Export All Personal Data (JSON)'));
        body.appendChild(expRow);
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
    box.appendChild(el('div', { style: 'font-size:13px;font-weight:700;color:#0284c7;margin-bottom:8px;' }, 'Adaptive Intelligence & Workspace (v6)'));

    // Real Master Adaptation Switch in Settings UI (Defect #2)
    const masterRow = el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;' });
    masterRow.appendChild(el('label', { style: 'font-size:12.5px;font-weight:600;' }, 'Enable Adaptive Personal Intelligence:'));
    const masterCb = el('input', { type: 'checkbox', id: 'axv6-master-adaptation-toggle' });
    masterCb.checked = ArixV5Core.isAdaptationEnabled(profile);
    masterCb.addEventListener('change', () => {
      const p = ArixV5Core.ensureV5State(getProfile());
      ArixV5Core.setAdaptationEnabled(p, masterCb.checked);
      saveProfile(p);
      if (onRefreshDock) onRefreshDock();
    });
    masterRow.appendChild(masterCb);
    box.appendChild(masterRow);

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
      onClick: () => onOpenGraph && onOpenGraph('privacy')
    }, 'Open Memory Control Centre'));
    btnRow.appendChild(el('button', {
      type: 'button',
      class: 'axv5-btn-ghost',
      onClick: () => onOpenGraph && onOpenGraph('workflows')
    }, 'Workflows'));
    btnRow.appendChild(el('button', {
      type: 'button',
      class: 'axv5-btn-ghost',
      onClick: () => {
        const p = ArixV5Core.ensureV5State(getProfile());
        p.v5_intelligence.tool_usage = {};
        p.v5_intelligence.tool_usage_meta = {};
        p.v5_intelligence.pinned_tools = [];
        p.v5_intelligence.hidden_tools = [];
        p.v5_intelligence.dock_locked = false;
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

ArixV5UI.openCalibrationQuizModal = function openCalibrationQuizModal(knowledgeItem, getProfile, saveProfile) {
  injectV5Styles();
  const questions = ArixV5Core.generateCalibrationQuestions(knowledgeItem.subject, knowledgeItem.level);
  const selected = new Array(questions.length).fill(-1);
  const backdrop = el('div', { class: 'axv5-modal-backdrop' });
  const modal = el('div', { class: 'axv5-modal', style: 'max-width:560px;' });
  const hd = el('div', { class: 'axv5-modal-hd' });
  hd.appendChild(el('div', { style: 'font-weight:700;font-size:14px;' }, `Calibration Quiz: ${knowledgeItem.subject} (${knowledgeItem.level})`));
  hd.appendChild(el('button', { type: 'button', class: 'axv5-btn-ghost', onClick: () => backdrop.remove() }, 'Close'));
  modal.appendChild(hd);

  const body = el('div', { class: 'axv5-modal-body' });
  const resultBox = el('div', { style: 'font-size:12.5px;margin-top:8px;' });

  questions.forEach((q, qi) => {
    const qCard = el('div', { class: 'axv5-card', style: 'display:grid;gap:6px;' });
    qCard.appendChild(el('div', { style: 'font-weight:600;font-size:12.5px;' }, `Q${qi + 1}. ${q.prompt}`));
    q.options.forEach((optText, oi) => {
      const lbl = el('label', { style: 'display:flex;align-items:center;gap:8px;font-size:12px;cursor:pointer;' });
      const radio = el('input', { type: 'radio', name: `axv7_quiz_${q.id}`, value: String(oi) });
      radio.addEventListener('change', () => { selected[qi] = oi; });
      lbl.appendChild(radio);
      lbl.appendChild(el('span', {}, optText));
      qCard.appendChild(lbl);
    });
    body.appendChild(qCard);
  });

  const submitBtn = el('button', {
    type: 'button',
    class: 'axv5-btn',
    onClick: () => {
      if (selected.some((v) => v < 0)) {
        resultBox.textContent = 'Please answer all 3 questions before submitting.';
        return;
      }
      const p = ArixV5Core.ensureV5State(getProfile());
      const res = ArixV5Core.evaluateCalibrationQuiz(p, knowledgeItem.id, questions, selected);
      if (saveProfile) saveProfile(p);
      resultBox.textContent = res.passed
        ? `Passed (${res.correct}/${res.total} — ${res.accuracy}%). Mastery updated to ${Math.round(res.masteryScore * 100)}%.`
        : `Needs review (${res.correct}/${res.total} — ${res.accuracy}%). Mastery adjusted to ${Math.round(res.masteryScore * 100)}%. Focus areas: ${res.weakAreas.join(', ') || 'core review'}.`;
      submitBtn.disabled = true;
    }
  }, 'Submit & Score Quiz');
  body.appendChild(submitBtn);
  body.appendChild(resultBox);
  modal.appendChild(body);
  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);
};

ArixV5UI.renderOnboardingCard = function renderOnboardingCard(container, getProfile, saveProfile, onDone) {
  if (!container) return;
  const p = ArixV5Core.ensureV5State(getProfile());
  if (p.v7_onboarding.completed || p.v7_onboarding.dismissed) return;
  injectV5Styles();
  const card = el('div', { class: 'axv5-continuity', style: 'margin-bottom:10px;' });
  const hd = el('div', { class: 'axv5-continuity-hd' });
  hd.appendChild(el('div', { class: 'axv5-continuity-title' }, 'Quick Adaptive Setup (2 Preferences — Optional)'));
  hd.appendChild(el('button', {
    type: 'button', class: 'axv5-btn-ghost',
    onClick: () => { p.v7_onboarding.dismissed = true; if (saveProfile) saveProfile(p); card.remove(); if (onDone) onDone(); }
  }, 'Skip'));
  card.appendChild(hd);
  const row = el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;align-items:center;' });
  const depthSel = el('select', { class: 'axv5-select' });
  for (const opt of ['concise', 'balanced', 'deep_dive']) depthSel.appendChild(el('option', { value: opt }, `Depth: ${opt.replace('_', ' ')}`));
  const toneSel = el('select', { class: 'axv5-select' });
  for (const opt of ['direct', 'collaborative', 'technical', 'conversational']) toneSel.appendChild(el('option', { value: opt }, `Tone: ${opt}`));
  row.appendChild(depthSel);
  row.appendChild(toneSel);
  row.appendChild(el('button', {
    type: 'button', class: 'axv5-btn',
    onClick: () => {
      ArixV5Core.setProfile360Preference(p, 'answer_depth', depthSel.value, { provenance: 'user_confirmed' });
      ArixV5Core.setProfile360Preference(p, 'communication_tone', toneSel.value, { provenance: 'user_confirmed' });
      p.v7_onboarding.completed = true;
      p.v7_onboarding.completedAt = Date.now();
      if (saveProfile) saveProfile(p);
      card.remove();
      if (onDone) onDone();
    }
  }, 'Save & Start'));
  card.appendChild(row);
  container.prepend(card);
};


// ============================================================================
// V8 TWO-SPEED PERSONAL INFORMATION MEMORY VAULT
// Instant turn-level personal fact extraction + contradiction replacement
// ============================================================================
ArixV5Core.extractInstantPersonalFacts = function extractInstantPersonalFacts(profile, userText) {
  const p = ArixV5Core.ensureV5State(profile);
  if (p.v5_intelligence && p.v5_intelligence.adaptation_enabled === false) return { profile: p, captured: [] };
  if (p.v6_privacy && p.v6_privacy.adaptive_learning === false) return { profile: p, captured: [] };

  const text = String(userText || '').trim();
  if (!text || text.length < 4 || text.length > 2000) return { profile: p, captured: [] };

  const vault = p.v8_personal_vault;
  const captured = [];
  const now = Date.now();

  const pushUniqueItem = (bucketName, rawText, category) => {
    const clean = String(rawText || '').replace(/\s+/g, ' ').replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '').trim().slice(0, 180);
    if (!clean || clean.length < 3) return;
    const list = vault[bucketName];
    const norm = clean.toLowerCase();
    const exists = list.find(item => String(item.text || item).toLowerCase() === norm);
    if (exists) return;
    const entry = { id: 'pv_' + now + '_' + Math.random().toString(36).slice(2, 6), text: clean, category, updatedAt: now };
    list.unshift(entry);
    if (list.length > 40) list.length = 40;
    captured.push({ bucket: bucketName, ...entry });
  };

  const setSingleton = (field, rawVal, legacyField, label) => {
    const clean = String(rawVal || '').replace(/\s+/g, ' ').replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '').trim().slice(0, 80);
    if (!clean || clean.length < 2) return;
    const prev = vault.identity[field];
    if (prev && prev.toLowerCase() === clean.toLowerCase()) return;
    if (prev) {
      vault.history.unshift({ field, previous: prev, replacedWith: clean, at: now });
      if (vault.history.length > 30) vault.history.length = 30;
    }
    vault.identity[field] = clean;
    if (legacyField) p[legacyField] = clean;
    captured.push({ bucket: 'identity', id: 'pv_id_' + field, field, text: `${label}: ${clean}`, category: 'identity', updatedAt: now });
  };

  // 1. Name / Preferred Name
  const nameMatch = text.match(/\b(?:my name is|call me|i go by)\s+([A-Za-z][a-zA-Z'-]{1,28}(?:\s+(?!and\b|but\b|from\b|in\b|at\b|who\b|i\b|my\b|is\b|was\b|for\b|to\b|with\b)[A-Za-z][a-zA-Z'-]{1,28})?)/i);
  if (nameMatch) {
    const val = nameMatch[1].trim();
    if (!/^(a|an|the|not|here|good|fine|ready|sure|back|trying)$/i.test(val)) {
      setSingleton('name', val, 'name', 'Name');
    }
  }

  // 2. Location
  const locMatch = text.match(/\b(?:i live in|i am from|i'm from|i am based in|i'm based in|my city is)\s+([A-Za-z][A-Za-z\s,.-]{1,50}?)(?=[.!?\n]|\s+(?:and|but|so|where|which|now|currently)\b|$)/i);
  if (locMatch) {
    setSingleton('location', locMatch[1].trim(), 'location', 'Location');
  }

  // 3. Profession / Study Role
  const roleMatch = text.match(/\b(?:i work as an?|i am an?|i'm an?|my profession is|i study|i am studying)\s+([A-Za-z0-9][A-Za-z0-9\s&/+-]{2,55}?)(?=[.!?\n]|\s+(?:and|at|in|for|who|with)\b|$)/i);
  if (roleMatch) {
    const roleVal = roleMatch[1].trim();
    if (!/^(looking|trying|asking|wondering|happy|sad|tired|ready|sure|going|getting|not|just|also|here)$/i.test(roleVal.split(' ')[0])) {
      setSingleton('role', roleVal, 'profession', 'Role');
    }
  }

  // 4. Exams / Deadlines / Important Dates
  const deadlineMatch = text.match(/\b(?:my\s+(?:exam|test|interview|deadline|birthday|result|submission|launch)\s+(?:is|will be)\s+(?:on|in)\s+[^.!?\n]{3,90}|preparing for\s+[^.!?\n]{3,90})/i);
  if (deadlineMatch) {
    pushUniqueItem('deadlines', deadlineMatch[0], 'deadline');
    if (!Array.isArray(p.goals)) p.goals = [];
    if (!p.goals.includes(deadlineMatch[0].trim())) p.goals.unshift(deadlineMatch[0].trim());
  }

  // 5. People / Relationships explicitly shared
  const peopleMatch = text.match(/\bmy\s+(?:brother|sister|mother|mom|father|dad|wife|husband|partner|co-?founder|friend|mentor|teacher|boss|teammate)\s+(?:is|named|'s name is)?\s*[A-Za-z][^.!?\n]{2,80}/i);
  if (peopleMatch) {
    pushUniqueItem('people', peopleMatch[0], 'person');
  }

  // 6. Goals & Active Projects
  const goalMatch = text.match(/\b(?:my goal is to|i am building|i'm building|i want to build|i am working on|i'm working on)\s+[^.!?\n]{4,120}/i);
  if (goalMatch) {
    pushUniqueItem('goals', goalMatch[0], 'goal');
    if (!Array.isArray(p.goals)) p.goals = [];
    if (!p.goals.includes(goalMatch[0].trim())) p.goals.unshift(goalMatch[0].trim());
  }

  // 7. Explicit "Remember that..." / Constraints / Dislikes
  const rememberMatch = text.match(/(?:remember that|always remember|don't forget that|note that i)\s+([^.!?\n]{4,160})/i);
  if (rememberMatch) {
    pushUniqueItem('personalFacts', rememberMatch[1], 'explicit_memory');
    if (!Array.isArray(p.facts)) p.facts = [];
    if (!p.facts.includes(rememberMatch[1].trim())) p.facts.unshift(rememberMatch[1].trim());
  }

  const ruleMatch = text.match(/\b(?:i prefer|always give me|never give me|please don't use|i hate when)\s+[^.!?\n]{4,130}/i);
  if (ruleMatch) {
    pushUniqueItem('constraints', ruleMatch[0], 'preference_rule');
    if (!Array.isArray(p.preferences)) p.preferences = [];
    if (!p.preferences.includes(ruleMatch[0].trim())) p.preferences.unshift(ruleMatch[0].trim());
  }

  // Also sync captured personal facts into v7_memory_layers.personal for unified retrieval
  if (captured.length && typeof ArixV5Core.addMemoryEntry === 'function') {
    for (const c of captured) {
      ArixV5Core.addMemoryEntry(p, 'personal', c.text, { confidence: 0.96, source: 'instant_personal_extractor' });
    }
  }

  return { profile: p, captured };
};

ArixV5Core.removePersonalVaultItem = function removePersonalVaultItem(profile, bucket, idOrField) {
  const p = ArixV5Core.ensureV5State(profile);
  const vault = p.v8_personal_vault;
  if (bucket === 'identity' && vault.identity && Object.prototype.hasOwnProperty.call(vault.identity, idOrField)) {
    vault.identity[idOrField] = '';
    if (idOrField === 'name') p.name = '';
    if (idOrField === 'location') p.location = '';
    if (idOrField === 'role') p.profession = '';
    return p;
  }
  if (Array.isArray(vault[bucket])) {
    vault[bucket] = vault[bucket].filter(item => item.id !== idOrField && item.text !== idOrField);
  }
  return p;
};

ArixV5Core.getPersonalVaultSummary = function getPersonalVaultSummary(profile) {
  const p = ArixV5Core.ensureV5State(profile);
  const v = p.v8_personal_vault;
  return {
    identity: { ...v.identity },
    totalItems:
      (v.identity.name ? 1 : 0) +
      (v.identity.location ? 1 : 0) +
      (v.identity.role ? 1 : 0) +
      v.deadlines.length +
      v.people.length +
      v.goals.length +
      v.constraints.length +
      v.personalFacts.length,
    deadlines: v.deadlines,
    people: v.people,
    goals: v.goals,
    constraints: v.constraints,
    personalFacts: v.personalFacts,
    history: v.history
  };
};

export const ArixV6Core = ArixV5Core;
export const ArixV6UI = ArixV5UI;
export const ArixV7Core = ArixV5Core;
export const ArixV7UI = ArixV5UI;
export const ArixV8Core = ArixV5Core;
export const ArixV8UI = ArixV5UI;

if (typeof window !== 'undefined') {
  window.ArixV5Core = ArixV5Core;
  window.ArixV5UI = ArixV5UI;
  window.ArixV6Core = ArixV6Core;
  window.ArixV6UI = ArixV6UI;
  window.ArixV7Core = ArixV7Core;
  window.ArixV7UI = ArixV7UI;
  window.ArixV8Core = ArixV8Core;
  window.ArixV8UI = ArixV8UI;
}
