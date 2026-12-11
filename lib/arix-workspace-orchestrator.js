/**
 * ArixAI Workspace Agent Orchestrator Core — lib/arix-workspace-orchestrator.js (V16.0)
 *
 * Powers 56+ new V16.0 interconnected, failsafe Workspace Agent capabilities across
 * Oracle Deep Research, Frontier V14 Coder, Bespoke Presentation Studio (PPT),
 * Full Study Studio, Neural Podcast, Brain Map, Cartesian Math, Task Planner,
 * SSRF-Safe Scrape, Live Media, Image, Video, Quality Review, and Unified Bundles.
 */

export const WORKSPACE_AGENT_VERSION = 'arix-workspace-v16.0.0';

export const WORKSPACE_CAPABILITIES = Object.freeze([
  'research',
  'code',
  'slides',
  'chat',
  'reasoning',
  'image',
  'video',
  'study',
  'podcast',
  'brainmap',
  'math',
  'tasks',
  'scrape',
  'media',
  'review',
  'bundle'
]);

/**
 * Formal, plain-language labels for everyday users (hides internal engine jargon).
 */
export const WORKSPACE_STAGE_LABELS = Object.freeze({
  research: { label: 'Research & Verification', verb: 'Gathering verified information', icon: 'ph-magnifying-glass', estimatedSec: 28 },
  code: { label: 'Application Builder', verb: 'Building and verifying your project files', icon: 'ph-code', estimatedSec: 32 },
  slides: { label: 'Presentation Designer', verb: 'Designing your slide presentation', icon: 'ph-presentation-chart', estimatedSec: 26 },
  study: { label: 'Study Pack Creator', verb: 'Preparing study guides and practice materials', icon: 'ph-graduation-cap', estimatedSec: 22 },
  podcast: { label: 'Audio Briefing Script', verb: 'Writing your audio briefing script', icon: 'ph-headphones', estimatedSec: 16 },
  brainmap: { label: 'Visual Concept Map', verb: 'Organizing key concepts visually', icon: 'ph-graph', estimatedSec: 15 },
  math: { label: 'Quantitative Analysis', verb: 'Solving and plotting calculations', icon: 'ph-function', estimatedSec: 16 },
  tasks: { label: 'Action Plan & Milestones', verb: 'Building your step-by-step schedule', icon: 'ph-list-checks', estimatedSec: 14 },
  scrape: { label: 'Webpage Reader', verb: 'Extracting key details from the webpage', icon: 'ph-globe', estimatedSec: 10 },
  media: { label: 'Visual Asset Finder', verb: 'Selecting relevant photography and visuals', icon: 'ph-images', estimatedSec: 10 },
  chat: { label: 'Executive Summary', verb: 'Drafting a clear written brief', icon: 'ph-article', estimatedSec: 12 },
  reasoning: { label: 'Strategic Analysis', verb: 'Synthesizing insights and recommendations', icon: 'ph-lightbulb', estimatedSec: 16 },
  image: { label: 'Custom Visual Creation', verb: 'Creating custom visual artwork', icon: 'ph-sparkle', estimatedSec: 22 },
  video: { label: 'Video Production', verb: 'Generating video sequence', icon: 'ph-film-strip', estimatedSec: 45 },
  review: { label: 'Quality Assurance Review', verb: 'Reviewing completeness and clarity', icon: 'ph-shield-check', estimatedSec: 10 },
  bundle: { label: 'Final Deliverable Package', verb: 'Assembling your complete package', icon: 'ph-package', estimatedSec: 3 }
});

export const WORKSPACE_EXECUTION_PROFILES = Object.freeze({
  express: { id: 'express', label: 'Express', description: 'Fast turnaround with streamlined steps', budgetMs: 120_000, maxParallel: 3, researchMode: 'fast', maxRepairLoops: 1 },
  balanced: { id: 'balanced', label: 'Balanced', description: 'Recommended balance of depth and speed', budgetMs: 240_000, maxParallel: 3, researchMode: 'deep', maxRepairLoops: 2 },
  thorough: { id: 'thorough', label: 'Thorough', description: 'Maximum verification, citations, and polish', budgetMs: 285_000, maxParallel: 2, researchMode: 'deep', maxRepairLoops: 3 }
});

export const WORKSPACE_ROLE_TEMPLATES = Object.freeze([
  { role: 'Executive', title: 'Boardroom Strategy Brief', recipeId: 'research_to_ppt', prompt: 'Prepare a verified market analysis and executive presentation on ' },
  { role: 'Founder', title: 'Complete Product Launch Kit', recipeId: 'full_product_launch', prompt: 'Create a market research report, working web prototype, and investor pitch deck for ' },
  { role: 'Engineer', title: 'Application + Architecture Brief', recipeId: 'code_and_docs', prompt: 'Build a complete, verified web application with architecture documentation for ' },
  { role: 'Educator', title: 'Complete Classroom Curriculum Kit', recipeId: 'curriculum_kit', prompt: 'Prepare a verified lesson plan, student worksheet, practice quiz, and teaching slides for ' },
  { role: 'Student', title: 'Deep Study & Exam Mastery Pack', recipeId: 'deep_study_suite', prompt: 'Create a complete study guide, flashcards, audio review script, and concept map for ' },
  { role: 'Analyst', title: 'Competitive Intelligence War Room', recipeId: 'competitor_war_room', prompt: 'Analyze top competitors, build a strategic slide deck, and draft an execution plan for ' }
]);

export const WORKSPACE_RECIPES = Object.freeze([
  {
    id: 'research_to_ppt',
    name: 'Research to Executive Presentation',
    category: 'Executive',
    icon: 'ph-presentation-chart',
    description: 'Gathers verified evidence, then compiles a polished, boardroom-ready slide presentation.',
    steps: ['research', 'slides', 'bundle']
  },
  {
    id: 'research_to_code',
    name: 'Research to Verified Web Application',
    category: 'Engineering',
    icon: 'ph-code',
    description: 'Researches domain requirements and best practices, then builds and packages a verified web application.',
    steps: ['research', 'code', 'bundle']
  },
  {
    id: 'full_product_launch',
    name: 'Complete Product Launch Suite',
    category: 'Founder',
    icon: 'ph-rocket-launch',
    description: 'Delivers a verified market report, working interactive web application, and investor presentation.',
    steps: ['research', 'code', 'slides', 'bundle']
  },
  {
    id: 'deep_study_suite',
    name: 'Complete Study & Mastery Suite',
    category: 'Education',
    icon: 'ph-graduation-cap',
    description: 'Transforms any subject into verified notes, interactive flashcards, an audio briefing, and a concept map.',
    steps: ['research', 'study', 'podcast', 'brainmap', 'bundle']
  },
  {
    id: 'url_to_slides',
    name: 'Webpage to Executive Slides',
    category: 'Executive',
    icon: 'ph-globe',
    description: 'Reads any webpage cleanly, distills key insights, and builds a structured presentation.',
    steps: ['scrape', 'reasoning', 'slides', 'bundle']
  },
  {
    id: 'code_and_docs',
    name: 'Application & Architecture Guide',
    category: 'Engineering',
    icon: 'ph-stack',
    description: 'Builds a verified application package alongside a formal technical architecture and deployment guide.',
    steps: ['code', 'reasoning', 'bundle']
  },
  {
    id: 'competitor_war_room',
    name: 'Competitive Intelligence & Action Plan',
    category: 'Strategy',
    icon: 'ph-chart-line-up',
    description: 'Produces a competitive benchmark dossier, executive strategy slides, and a prioritized roadmap.',
    steps: ['research', 'slides', 'tasks', 'bundle']
  },
  {
    id: 'stem_solver_kit',
    name: 'Quantitative Problem & Practice Kit',
    category: 'Education',
    icon: 'ph-function',
    description: 'Solves mathematical and scientific problems with visual graphs, clear explanations, and practice quizzes.',
    steps: ['math', 'reasoning', 'study', 'bundle']
  },
  {
    id: 'creative_campaign',
    name: 'Campaign Strategy & Pitch Deck',
    category: 'Marketing',
    icon: 'ph-sparkle',
    description: 'Develops campaign messaging, curated visual photography, and a client-ready pitch presentation.',
    steps: ['reasoning', 'media', 'slides', 'bundle']
  },
  {
    id: 'executive_briefing',
    name: 'Research Report & Audio Briefing',
    category: 'Executive',
    icon: 'ph-headphones',
    description: 'Creates a verified research dossier, concise executive memo, and listenable audio briefing script.',
    steps: ['research', 'chat', 'podcast', 'bundle']
  },
  {
    id: 'academic_study_slides',
    name: 'Academic Research, Study Pack & Slides',
    category: 'Education',
    icon: 'ph-book-open-text',
    description: 'Combines evidence-backed research with a structured study pack and classroom-ready slide deck.',
    steps: ['research', 'study', 'slides', 'bundle']
  },
  {
    id: 'policy_risk_brief',
    name: 'Policy Brief, Risk Matrix & Presentation',
    category: 'Strategy',
    icon: 'ph-scales',
    description: 'Conducts deep regulatory or policy research, synthesizes key risks, and prepares a leadership deck.',
    steps: ['research', 'reasoning', 'slides', 'review', 'bundle']
  },
  {
    id: 'saas_prototype_kit',
    name: 'SaaS Blueprint, Prototype & Launch Plan',
    category: 'Engineering',
    icon: 'ph-browsers',
    description: 'Designs a working interactive prototype paired with a formal milestone and launch roadmap.',
    steps: ['reasoning', 'code', 'tasks', 'bundle']
  },
  {
    id: 'content_studio_suite',
    name: 'Multi-Channel Content Studio',
    category: 'Marketing',
    icon: 'ph-megaphone',
    description: 'Produces verified research, an audio podcast script, curated visual assets, and a presentation deck.',
    steps: ['research', 'podcast', 'media', 'slides', 'bundle']
  },
  {
    id: 'data_story_deck',
    name: 'Quantitative Research & Executive Deck',
    category: 'Strategy',
    icon: 'ph-chart-bar',
    description: 'Combines live evidence with quantitative modeling and compiles an executive data story.',
    steps: ['research', 'math', 'slides', 'bundle']
  },
  {
    id: 'prd_prototype_qa',
    name: 'Product Spec, Interactive Prototype & QA',
    category: 'Engineering',
    icon: 'ph-check-square-offset',
    description: 'Writes a structured product specification, builds a verified prototype, and outputs a QA task plan.',
    steps: ['reasoning', 'code', 'review', 'tasks', 'bundle']
  },
  {
    id: 'curriculum_kit',
    name: 'Complete Educator Curriculum Kit',
    category: 'Education',
    icon: 'ph-chalkboard-teacher',
    description: 'Prepares a verified topic brief, structured lesson plan with rubric and quiz, and teaching slides.',
    steps: ['research', 'study', 'slides', 'tasks', 'bundle']
  },
  {
    id: 'rapid_web_audit',
    name: 'Webpage Audit, Analysis & Action Plan',
    category: 'Strategy',
    icon: 'ph-magnifying-glass-plus',
    description: 'Inspects a live webpage, evaluates strengths and gaps, and produces a prioritized improvement plan.',
    steps: ['scrape', 'reasoning', 'tasks', 'review', 'bundle']
  }
]);

export const WORKSPACE_AGENT_FEATURES_CATALOG = Object.freeze([
  // 1. Upgraded Research, Coding & PPT Engine Reliability (14)
  'Native Oracle Research Dossier Extractor (Full Citations, Claims & Audit)',
  'Frontier V14 Coder True Greenfield & Auto-Approve Pipeline',
  'Frontier V14 Coder Multi-Step Checkpoint Auto-Resume Loop',
  'Bespoke Presentation Studio Context-Enriched Slide Synthesizer',
  'Full Study Studio Multi-Deliverable Pack Adapter with Deck Fallback',
  'Chunk-Safe SSE Stream Reassembler (Zero Dropped Large Payloads)',
  'Fixed Terminal Workflow State Machine (Clean Completed-with-Warnings Status)',
  'Deep Recursive Secret Scrubbing Across All Artifacts, Data & Errors',
  'Single-Step Retry Endpoint (Re-Run Only Failed Steps Without Restarting)',
  'Smart Per-Step Circuit Breaker with Cross-Engine Graceful Fallback',
  'Pre-Flight Execution Time & Step Budget Estimator',
  'Automatic Upstream Citation & Source Provenance Threading',
  'Adaptive Concurrency & Wave Dependency Scheduler',
  'Non-Destructive Partial-Success Deliverable Preservation',

  // 2. Intelligent Planning, Recipes & Task Automation (14)
  '16-Capability Unified AI DAG Planner (All Engines Enabled Automatically)',
  '18 Formal One-Click Cross-Engine Executive Recipes',
  'Interactive Visual Step Editor (Add, Remove, Reorder Steps Pre-Run)',
  'One-Click Goal Clarity Enhancer (Turns Brief Ideas into Structured Briefs)',
  '3 Execution Speed Profiles (Express, Balanced, Thorough)',
  'Custom Workflow Recipe Save, Reuse & Delete Manager',
  '6 Role-Based Quick-Start Templates (Executive, Founder, Engineer, Educator, Student, Analyst)',
  'Automatic Multi-URL Detection & Live Webpage Extraction',
  'Active Chat & File Context Auto-Attachment into Workspace Runs',
  'Dry-Run Plan Preview with Estimated Duration per Step',
  'Safe Pause, Cancel & AbortController Lifecycle Guard',
  'Quality Assurance Review Stage (Completeness & Consistency Check)',
  'Smart Follow-Up Continuation ("Build Further on This Result")',
  'One-Click Clone & Modify Any Previous Workspace Goal',

  // 3. Seamless Cross-Engine Interconnectivity & Exports (14)
  'One-Click Open Generated Code Artifact in Split-Screen Coder IDE',
  'One-Click Open Generated Slides Artifact in Presentation Studio',
  'One-Click Open Research Artifact in Full Oracle Dossier Viewer',
  'One-Click Open Study Artifact Directly in Study Studio',
  'One-Click Open Brain Map, Podcast & Math Deliverables Inline',
  'One-Click Download Master Workspace ZIP (Report, Code, Slides, Study & Manifest)',
  'One-Click Export Formal Executive Brief as Printable HTML / PDF',
  'One-Click Export Complete Workspace Report as Clean Markdown (.md)',
  'One-Click Pin Any Individual Deliverable to Knowledge Vault',
  'One-Click Send Executive Summary Back to Main Chat',
  'One-Click Share Clean Read-Only Workspace Report Link',
  'One-Click Save Workspace Deliverables to Google Drive',
  'Cross-Workspace Artifact Reuse Library (Feed Prior Outputs into New Runs)',
  'Live Cross-Engine Context Bus Integration (window.ArixInterconnect)',

  // 4. Premium Formal UX & Effortless User Controls (14)
  'Clean 3-Zone Immersive Workspace Layout (Goal, Progress Rail, Deliverable View)',
  'Plain-Language Formal Status Labels (Hides Internal Technical Jargon)',
  'Executive Summary First View with Instant Deliverable Switching',
  'Deliverable Category Filter Tabs (All, Research, Code, Slides, Study, Media)',
  'Searchable Workspace Run History Drawer with Instant Re-Open',
  'Pinned Favorite Workspace Runs Quick Bar',
  'Deliverable Quality & Verification Confidence Badges',
  'Friendly One-Click Error Recovery Cards for Any Step',
  'One-Click Clean Text Copy per Deliverable',
  'Built-In Audio Executive Briefing Reader (TTS with Stop Control)',
  'Keyboard-First Workspace Navigation & Escape Controls',
  'Zero-SQL Chat & LocalStorage Auto-Persistence with Deduplicated IDs',
  'Live Filterable Activity Log (Collapsed by Default for Clean UX)',
  'Built-In Formal Quick-Start Guide for First-Time Users'
]);

/**
 * Estimates total duration and step count before running a plan.
 */
export function estimateWorkspacePlan(tasks = [], profileId = 'balanced') {
  const list = Array.isArray(tasks) ? tasks : [];
  const profile = WORKSPACE_EXECUTION_PROFILES[profileId] || WORKSPACE_EXECUTION_PROFILES.balanced;
  const speedMultiplier = profile.id === 'express' ? 0.75 : (profile.id === 'thorough' ? 1.25 : 1.0);
  const perTask = list.map(t => {
    const meta = WORKSPACE_STAGE_LABELS[t.type] || { label: t.type, verb: 'Processing', icon: 'ph-sparkle', estimatedSec: 15 };
    const estSec = Math.max(3, Math.round(meta.estimatedSec * speedMultiplier));
    return {
      id: t.id,
      type: t.type,
      friendlyLabel: meta.label,
      friendlyStatus: meta.verb,
      icon: meta.icon,
      estimatedSec: estSec
    };
  });
  const totalEstimatedSec = perTask.reduce((acc, item) => acc + item.estimatedSec, 0);
  return {
    profile: profile.id,
    taskCount: list.length,
    totalEstimatedSec,
    friendlyEta: totalEstimatedSec >= 60
      ? `~${Math.ceil(totalEstimatedSec / 60)} min`
      : `~${Math.max(5, totalEstimatedSec)} sec`,
    steps: perTask
  };
}

/**
 * Recursively scrubs secrets from nested objects/arrays safely without mutating caller input.
 */
export function deepScrubValue(value, scrubFn, depth = 0) {
  if (typeof scrubFn !== 'function' || depth > 8 || value == null) return value;
  if (typeof value === 'string') return scrubFn(value);
  if (Array.isArray(value)) return value.map(item => deepScrubValue(item, scrubFn, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (k === 'base64' && typeof v === 'string' && v.length > 200) {
        out[k] = v; // Preserve binary ZIP/image base64 intact
      } else {
        out[k] = deepScrubValue(v, scrubFn, depth + 1);
      }
    }
    return out;
  }
  return value;
}

/**
 * Automatically classifies a natural-language user goal into an optimal
 * multi-engine DAG plan across all 16 capabilities.
 */
export function buildSmartFallbackPlan(goal = '', recipeId = null) {
  const g = String(goal || '').trim();
  const lower = g.toLowerCase();

  if (recipeId) {
    const recipe = WORKSPACE_RECIPES.find(r => r.id === recipeId);
    if (recipe) {
      const tasks = [];
      let prevId = null;
      recipe.steps.forEach((stepType, idx) => {
        const id = `t${idx + 1}_${stepType}`;
        const meta = WORKSPACE_STAGE_LABELS[stepType] || { label: stepType };
        tasks.push({
          id,
          type: stepType,
          title: `${meta.label} — ${recipe.name}`,
          instructions: stepType === 'bundle'
            ? `Package all completed deliverables for: ${g}`
            : stepType === 'review'
              ? `Review all completed deliverables for completeness, factual alignment, and executive readiness for: ${g}`
              : `${g} (Stage ${idx + 1}: execute ${stepType} using all verified upstream context)`,
          dependsOn: prevId ? [prevId] : []
        });
        prevId = id;
      });
      return {
        goal: g,
        recipeId: recipe.id,
        summary: `Running ${recipe.name}`,
        tasks
      };
    }
  }

  const tasks = [];
  const hasUrl = /https?:\/\/[^\s]+/i.test(g);
  const wantsResearch = /\b(research|investigate|analyze|analysis|market|competitor|report|dossier|compare|latest|facts|data|evidence|policy|trend|benchmark)\b/.test(lower);
  const wantsCode = /\b(code|build|app|website|web app|dashboard|api|script|software|zip|react|html|game|tool|saas|platform|prototype)\b/.test(lower);
  const wantsSlides = /\b(ppt|pptx|slide|slides|presentation|deck|pitch|keynote)\b/.test(lower);
  const wantsStudy = /\b(study|flashcard|study deck|study pack|quiz|revision|exam prep|lesson plan|worksheet|curriculum|rubric)\b/.test(lower);
  const wantsPodcast = /\b(podcast|audio script|audio briefing|narration)\b/.test(lower);
  const wantsBrainmap = /\b(brain map|mind map|concept map|visual map)\b/.test(lower);
  const wantsMath = /\b(graph|equation|plot|calculus|algebra|integral|derivative|cartesian|calculate|formula|statistics)\b/.test(lower);
  const wantsTasks = /\b(action plan|roadmap|checklist|sprint|milestones|task plan|schedule|timeline)\b/.test(lower);
  const wantsMedia = /\b(photos|images|visuals|gallery|photography)\b/.test(lower);
  const wantsReview = /\b(audit|review|verify|qa|quality check|critique)\b/.test(lower);

  const upstreamIds = [];

  if (hasUrl) {
    const urlMatch = g.match(/https?:\/\/[^\s"'<>]+/i);
    tasks.push({
      id: 't_scrape',
      type: 'scrape',
      title: WORKSPACE_STAGE_LABELS.scrape.label,
      instructions: urlMatch ? urlMatch[0] : g,
      dependsOn: []
    });
    upstreamIds.push('t_scrape');
  }

  if (wantsResearch || (!wantsCode && !wantsSlides && !wantsMath && !wantsStudy && !hasUrl)) {
    tasks.push({
      id: 't_research',
      type: 'research',
      title: WORKSPACE_STAGE_LABELS.research.label,
      instructions: g,
      dependsOn: [...upstreamIds]
    });
    upstreamIds.push('t_research');
  }

  if (wantsMath) {
    tasks.push({
      id: 't_math',
      type: 'math',
      title: WORKSPACE_STAGE_LABELS.math.label,
      instructions: g,
      dependsOn: []
    });
    upstreamIds.push('t_math');
  }

  if (wantsMedia) {
    tasks.push({
      id: 't_media',
      type: 'media',
      title: WORKSPACE_STAGE_LABELS.media.label,
      instructions: g,
      dependsOn: []
    });
    upstreamIds.push('t_media');
  }

  if (wantsCode) {
    tasks.push({
      id: 't_code',
      type: 'code',
      title: WORKSPACE_STAGE_LABELS.code.label,
      instructions: g,
      dependsOn: upstreamIds.filter(id => id === 't_research' || id === 't_scrape' || id === 't_media')
    });
  }

  if (wantsSlides) {
    tasks.push({
      id: 't_slides',
      type: 'slides',
      title: WORKSPACE_STAGE_LABELS.slides.label,
      instructions: g,
      dependsOn: upstreamIds.filter(id => id === 't_research' || id === 't_scrape' || id === 't_media' || id === 't_math')
    });
  }

  if (wantsStudy) {
    tasks.push({
      id: 't_study',
      type: 'study',
      title: WORKSPACE_STAGE_LABELS.study.label,
      instructions: g,
      dependsOn: upstreamIds.filter(id => id === 't_research' || id === 't_scrape')
    });
  }

  if (wantsPodcast) {
    tasks.push({
      id: 't_podcast',
      type: 'podcast',
      title: WORKSPACE_STAGE_LABELS.podcast.label,
      instructions: g,
      dependsOn: upstreamIds.filter(id => id === 't_research' || id === 't_scrape')
    });
  }

  if (wantsBrainmap) {
    tasks.push({
      id: 't_brainmap',
      type: 'brainmap',
      title: WORKSPACE_STAGE_LABELS.brainmap.label,
      instructions: g,
      dependsOn: upstreamIds.filter(id => id === 't_research' || id === 't_scrape')
    });
  }

  if (wantsTasks) {
    tasks.push({
      id: 't_tasks',
      type: 'tasks',
      title: WORKSPACE_STAGE_LABELS.tasks.label,
      instructions: g,
      dependsOn: upstreamIds.filter(id => id === 't_research' || id === 't_scrape')
    });
  }

  if (tasks.length === 0) {
    tasks.push({
      id: 't_reasoning',
      type: 'reasoning',
      title: WORKSPACE_STAGE_LABELS.reasoning.label,
      instructions: g,
      dependsOn: []
    });
  }

  if (wantsReview && tasks.length >= 1) {
    tasks.push({
      id: 't_review',
      type: 'review',
      title: WORKSPACE_STAGE_LABELS.review.label,
      instructions: `Perform a concise executive quality check of all completed deliverables for: ${g}`,
      dependsOn: tasks.map(t => t.id)
    });
  }

  const allPrior = tasks.map(t => t.id);
  tasks.push({
    id: 't_bundle',
    type: 'bundle',
    title: WORKSPACE_STAGE_LABELS.bundle.label,
    instructions: `Assemble verified deliverable package for: ${g}`,
    dependsOn: allPrior
  });

  return {
    goal: g,
    recipeId: null,
    summary: `Coordinating ${tasks.length - 1} specialized stage(s) into a unified deliverable package.`,
    tasks
  };
}

/**
 * Formats a compact, zero-SQL persistent workspace snapshot for chat history.
 */
export function buildCompactWorkspaceRunSnapshot(workflow) {
  if (!workflow || typeof workflow !== 'object') return null;
  const wsId = workflow.workspaceId || `ws_${Date.now()}`;
  const artifacts = Object.values(workflow.artifacts || {}).map(a => ({
    id: a.id,
    taskId: a.taskId,
    type: a.type,
    title: String(a.title || WORKSPACE_STAGE_LABELS[a.type]?.label || a.type || 'Deliverable').slice(0, 140),
    summary: String(a.text || '').slice(0, 1200),
    hasData: Boolean(a.data),
    url: a.url || null,
    fileCount: Array.isArray(a.data?.files) ? a.data.files.length : undefined,
    slideCount: Array.isArray(a.data?.slides) ? a.data.slides.length : undefined,
    sourceCount: Array.isArray(a.sources) ? a.sources.length : (Array.isArray(a.data?.sources) ? a.data.sources.length : undefined),
    verified: Boolean(a.verification || a.data?.ok || a.data?.complete)
  }));
  return {
    kind: 'arix_workspace_run',
    schemaVersion: 2,
    version: WORKSPACE_AGENT_VERSION,
    workspaceId: wsId,
    workflowId: wsId, // Backwards-compatible alias so UI deduplication never mismatches
    goal: String(workflow.goal || '').slice(0, 600),
    status: workflow.status || 'completed',
    profile: workflow.profile || 'balanced',
    completedAt: new Date().toISOString(),
    taskCount: Array.isArray(workflow.tasks) ? workflow.tasks.length : artifacts.length,
    tasks: (Array.isArray(workflow.tasks) ? workflow.tasks : []).map(t => ({
      id: t.id,
      type: t.type,
      title: String(t.title || WORKSPACE_STAGE_LABELS[t.type]?.label || t.type).slice(0, 120),
      status: t.status || 'completed',
      durationMs: t.durationMs || undefined
    })),
    artifacts
  };
}
