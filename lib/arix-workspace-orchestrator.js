/**
 * ArixAI Workspace Agent Orchestrator Core — lib/arix-workspace-orchestrator.js
 *
 * Powers 56 interconnected, failsafe Workspace Agent capabilities across
 * Research (Oracle), Frontier Coder (V14), Presentation Studio (PPT), Study,
 * Podcast, Brain Map, Math, Media, Scrape, Chat, Share, and Drive.
 */

export const WORKSPACE_AGENT_VERSION = 'arix-workspace-v15.0.0';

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
  'bundle'
]);

export const WORKSPACE_RECIPES = Object.freeze([
  {
    id: 'research_to_ppt',
    name: 'Research -> Executive PPT Deck',
    icon: 'ph-presentation-chart',
    description: 'Runs live evidence-first Oracle Research, then compiles a boardroom-ready slide deck from the verified dossier.',
    steps: ['research', 'slides', 'bundle']
  },
  {
    id: 'research_to_code',
    name: 'Research -> Verified Web App (ZIP)',
    icon: 'ph-code',
    description: 'Researches domain best practices and APIs, then builds and verifies a complete downloadable app via Frontier Coder.',
    steps: ['research', 'code', 'bundle']
  },
  {
    id: 'full_product_launch',
    name: 'Idea -> Research + App + Pitch Deck',
    icon: 'ph-rocket-launch',
    description: 'End-to-end startup launch kit: market research dossier, working web app ZIP, and investor pitch deck.',
    steps: ['research', 'code', 'slides', 'bundle']
  },
  {
    id: 'deep_study_suite',
    name: 'Topic -> Research + Study Deck + Podcast + Brain Map',
    icon: 'ph-graduation-cap',
    description: 'Turns any complex subject into verified notes, interactive flashcards, an audio podcast script, and a visual mind map.',
    steps: ['research', 'study', 'podcast', 'brainmap', 'bundle']
  },
  {
    id: 'url_to_slides',
    name: 'Webpage -> Scrape + Summary + Slide Deck',
    icon: 'ph-globe',
    description: 'Extracts clean content from any URL, synthesizes key insights, and builds a structured presentation.',
    steps: ['scrape', 'reasoning', 'slides', 'bundle']
  },
  {
    id: 'code_and_docs',
    name: 'Spec -> Full-Stack App + Architecture Brief',
    icon: 'ph-stack',
    description: 'Builds a multi-file frontend + api/ application and generates an executive architecture & deployment guide.',
    steps: ['code', 'reasoning', 'bundle']
  },
  {
    id: 'competitor_war_room',
    name: 'Competitor Intel -> Dossier + Strategy Deck + Action Plan',
    icon: 'ph-chart-line-up',
    description: 'Deep competitive benchmarking, strategic presentation slides, and a prioritized execution task plan.',
    steps: ['research', 'slides', 'tasks', 'bundle']
  },
  {
    id: 'stem_solver_kit',
    name: 'STEM Problem -> Math Visual + Explanation + Quiz',
    icon: 'ph-function',
    description: 'Solves mathematical/STEM queries with interactive Cartesian visuals, step-by-step reasoning, and practice cards.',
    steps: ['math', 'reasoning', 'study', 'bundle']
  },
  {
    id: 'creative_campaign',
    name: 'Campaign -> Strategy + Visuals + Pitch Slides',
    icon: 'ph-sparkle',
    description: 'Creates campaign messaging, live photography/visual assets, and a client-ready pitch presentation.',
    steps: ['reasoning', 'media', 'slides', 'bundle']
  },
  {
    id: 'executive_briefing',
    name: 'Topic -> Verified Research + Memo + Audio Briefing',
    icon: 'ph-headphones',
    description: 'Produces a verified research report, concise executive memo, and listenable audio briefing script.',
    steps: ['research', 'chat', 'podcast', 'bundle']
  }
]);

export const WORKSPACE_AGENT_FEATURES_CATALOG = Object.freeze([
  'Cross-Engine Research-to-Code Pipeline',
  'Cross-Engine Research-to-PPT Pipeline',
  'Cross-Engine Code-to-PPT Pitch Pipeline',
  'End-to-End Startup Launch Recipe (Research + Code + PPT)',
  'Unified 15-Capability Engine Registry',
  'Oracle Deep Research Adapter with Citations',
  'Frontier V14 Coder Adapter (Multi-Tier + ZIP)',
  'Bespoke Presentation Studio Adapter',
  'Study Deck & Flashcards Adapter',
  'Neural Podcast Script Adapter',
  'Interactive Brain Map Adapter',
  'Cartesian Math Engine Adapter',
  'Smart Task Planner Adapter',
  'SSRF-Safe Live Webpage Scraper Adapter',
  'Keyless Live Media & Image Search Adapter',
  'Automatic Goal-to-DAG Smart Classifier',
  '10 One-Click Prebuilt Cross-Engine Recipes',
  'Dependency-Aware Parallel Wave Scheduler',
  'Upstream-to-Downstream Artifact Context Chaining',
  'Per-Task Circuit Breaker & Graceful Fallback',
  'Transient Error Auto-Retry with Backoff',
  'Hard & Soft Time Budget Protection',
  'Step-Level Progress Streaming (SSE)',
  'Dry-Run Plan Preview Mode',
  'Human-in-the-Loop Approval Gate Support',
  'Inter-Agent Shared Context Bus',
  'Arix Shield Secret Scrubbing on All Artifacts',
  'Prompt-Injection Isolation Rules on Artifacts',
  'Unified Cross-Engine Bundle Manifest',
  'Zero-SQL Chat Persistence Envelope (ARIX_WORKSPACE_RUN_V1)',
  'Full Interactive Workspace Hydration on Chat Reload',
  'One-Click Send Artifact to Frontier Coder IDE',
  'One-Click Send Artifact to Presentation Studio',
  'One-Click Send Artifact to Oracle Research',
  'One-Click Send Artifact to Study / Podcast / Brain Map',
  'One-Click Export Complete Workspace as ZIP',
  'One-Click Export Workspace Report as Markdown',
  'One-Click Export Workspace Report as Clean HTML',
  'One-Click Live Cloud Share of Workspace Bundle',
  'One-Click Save Workspace Bundle to Google Drive',
  'Per-Task Live Status Badges & Latency Timers',
  'Per-Task Retry / Re-Run Single Failed Step',
  'Artifact Preview Drawer with JSON/Markdown/Code/Slide Views',
  'Workspace Run History & Instant Re-Open',
  'Pinned Workspace Templates & Favorites',
  'Custom Multi-Step Workflow Recipe Builder',
  'Workspace Project Memory 2.0 Injection',
  'Outcome Learning Signal Tracking per Workflow',
  'Automatic URL Detection & Auto-Scrape Injection',
  'Automatic Codebase Context Attachment from Active Chat',
  'Multi-Format Artifact Deduplication & Size Capping',
  'Live Workspace Terminal with Filterable Event Levels',
  'Workspace Pause / Cancel / Safe Abort Controller',
  'Cross-Artifact Citation & Provenance Lineage Tracker',
  'One-Click Clone & Modify Previous Workspace Goal',
  'Health Check & Capability Discovery Endpoint'
]);

/**
 * Automatically classifies a natural-language user goal into an optimal
 * multi-engine DAG plan when the LLM planner is skipped or unavailable.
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
        tasks.push({
          id,
          type: stepType,
          title: `${stepType.toUpperCase()} — ${recipe.name}`,
          instructions: stepType === 'bundle'
            ? `Package all completed artifacts for: ${g}`
            : `${g} (Stage ${idx + 1}: execute ${stepType} using all upstream context)`,
          dependsOn: prevId ? [prevId] : []
        });
        prevId = id;
      });
      return {
        goal: g,
        recipeId: recipe.id,
        summary: `Executing recipe: ${recipe.name}`,
        tasks
      };
    }
  }

  const tasks = [];
  const hasUrl = /https?:\/\/[^\s]+/i.test(g);
  const wantsResearch = /\b(research|investigate|analyze|analysis|market|competitor|report|dossier|compare|study|latest|facts|data)\b/.test(lower);
  const wantsCode = /\b(code|build|app|website|web app|dashboard|api|script|software|zip|react|html|game|tool|saas|platform)\b/.test(lower);
  const wantsSlides = /\b(ppt|pptx|slide|slides|presentation|deck|pitch)\b/.test(lower);
  const wantsStudy = /\b(flashcard|study deck|quiz|revision|exam prep)\b/.test(lower);
  const wantsPodcast = /\b(podcast|audio script|audio briefing)\b/.test(lower);
  const wantsBrainmap = /\b(brain map|mind map|concept map|visual map)\b/.test(lower);
  const wantsMath = /\b(graph|equation|plot|calculus|algebra|integral|derivative|cartesian)\b/.test(lower);
  const wantsTasks = /\b(action plan|roadmap|checklist|sprint|milestones|task plan)\b/.test(lower);
  const wantsMedia = /\b(photos|images|visuals|gallery|photography)\b/.test(lower);

  const upstreamIds = [];

  if (hasUrl) {
    const urlMatch = g.match(/https?:\/\/[^\s"'<>]+/i);
    tasks.push({
      id: 't_scrape',
      type: 'scrape',
      title: 'Extract Live Webpage Content',
      instructions: urlMatch ? urlMatch[0] : g,
      dependsOn: []
    });
    upstreamIds.push('t_scrape');
  }

  if (wantsResearch || (!wantsCode && !wantsSlides && !wantsMath && !hasUrl)) {
    tasks.push({
      id: 't_research',
      type: 'research',
      title: 'Deep Evidence-First Research',
      instructions: g,
      dependsOn: [...upstreamIds]
    });
    upstreamIds.push('t_research');
  }

  if (wantsMath) {
    tasks.push({
      id: 't_math',
      type: 'math',
      title: 'Interactive Math & Visual Computation',
      instructions: g,
      dependsOn: []
    });
    upstreamIds.push('t_math');
  }

  if (wantsMedia) {
    tasks.push({
      id: 't_media',
      type: 'media',
      title: 'Live Verified Photography & Media Search',
      instructions: g,
      dependsOn: []
    });
    upstreamIds.push('t_media');
  }

  if (wantsCode) {
    tasks.push({
      id: 't_code',
      type: 'code',
      title: 'Frontier Coder Build & Verification',
      instructions: g,
      dependsOn: upstreamIds.filter(id => id === 't_research' || id === 't_scrape' || id === 't_media')
    });
  }

  if (wantsSlides) {
    tasks.push({
      id: 't_slides',
      type: 'slides',
      title: 'Bespoke Presentation Deck Synthesis',
      instructions: g,
      dependsOn: upstreamIds.filter(id => id === 't_research' || id === 't_scrape' || id === 't_media')
    });
  }

  if (wantsStudy) {
    tasks.push({
      id: 't_study',
      type: 'study',
      title: 'Interactive Study Deck & Flashcards',
      instructions: g,
      dependsOn: upstreamIds.filter(id => id === 't_research' || id === 't_scrape')
    });
  }

  if (wantsPodcast) {
    tasks.push({
      id: 't_podcast',
      type: 'podcast',
      title: 'Neural Audio Podcast Script',
      instructions: g,
      dependsOn: upstreamIds.filter(id => id === 't_research' || id === 't_scrape')
    });
  }

  if (wantsBrainmap) {
    tasks.push({
      id: 't_brainmap',
      type: 'brainmap',
      title: 'Interactive Visual Brain Map',
      instructions: g,
      dependsOn: upstreamIds.filter(id => id === 't_research' || id === 't_scrape')
    });
  }

  if (wantsTasks) {
    tasks.push({
      id: 't_tasks',
      type: 'tasks',
      title: 'Structured Execution Roadmap & Tasks',
      instructions: g,
      dependsOn: upstreamIds.filter(id => id === 't_research' || id === 't_scrape')
    });
  }

  if (tasks.length === 0) {
    tasks.push({
      id: 't_reasoning',
      type: 'reasoning',
      title: 'Deep Strategic Synthesis',
      instructions: g,
      dependsOn: []
    });
  }

  const allPrior = tasks.map(t => t.id);
  tasks.push({
    id: 't_bundle',
    type: 'bundle',
    title: 'Unified Cross-Engine Deliverable Bundle',
    instructions: `Assemble verified cross-engine manifest for: ${g}`,
    dependsOn: allPrior
  });

  return {
    goal: g,
    recipeId: null,
    summary: `Coordinating ${tasks.length - 1} specialist engine(s) into a unified workspace bundle.`,
    tasks
  };
}

/**
 * Formats a compact, zero-SQL persistent workspace snapshot for chat history.
 */
export function buildCompactWorkspaceRunSnapshot(workflow) {
  if (!workflow || typeof workflow !== 'object') return null;
  const artifacts = Object.values(workflow.artifacts || {}).map(a => ({
    id: a.id,
    taskId: a.taskId,
    type: a.type,
    title: String(a.title || a.type || 'Artifact').slice(0, 140),
    summary: String(a.text || '').slice(0, 1200),
    hasData: Boolean(a.data),
    url: a.url || null,
    fileCount: Array.isArray(a.data?.files) ? a.data.files.length : undefined,
    slideCount: Array.isArray(a.data?.slides) ? a.data.slides.length : undefined,
    sourceCount: Array.isArray(a.sources) ? a.sources.length : undefined
  }));
  return {
    kind: 'arix_workspace_run',
    schemaVersion: 1,
    version: WORKSPACE_AGENT_VERSION,
    workspaceId: workflow.workspaceId || `ws_${Date.now()}`,
    goal: String(workflow.goal || '').slice(0, 600),
    status: workflow.status || 'completed',
    completedAt: new Date().toISOString(),
    taskCount: Array.isArray(workflow.tasks) ? workflow.tasks.length : artifacts.length,
    tasks: (Array.isArray(workflow.tasks) ? workflow.tasks : []).map(t => ({
      id: t.id,
      type: t.type,
      title: String(t.title || t.type).slice(0, 120),
      status: t.status || 'completed'
    })),
    artifacts
  };
}
