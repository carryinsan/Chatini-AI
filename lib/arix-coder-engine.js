/**
 * Arix Coder Core Engine — lib/arix-coder-engine.js
 *
 * Modular server-side intelligence, routing, symbol mapping, precision unified diff
 * patching, ReAct repo inspection, Upstash Redis stateful checkpointing (breaking the
 * 60s serverless wall), Arix Shield secret scanning, and native media/3D asset grounding.
 */

import { scrubSecretsFromText, registerSecret } from './arix-shield/secret-vault.js';

const ENV = typeof process !== 'undefined' && process.env ? process.env : {};

// ============================================================================
// 1. MULTI-TIER & CROSS-FAMILY MODEL ROUTING MATRIX
// ============================================================================
export const CODER_MODEL_TIERS = {
  fast: {
    groq: ENV.ARIX_GROQ_CHEAP_MODEL || 'openai/gpt-oss-20b',
    groqFallback: 'llama-3.1-8b-instant',
    gemini: ENV.ARIX_GEMINI_FAST_MODEL || 'gemini-2.5-flash',
    geminiFallback: 'gemini-2.0-flash',
    mistral: ENV.ARIX_MISTRAL_FAST_MODEL || 'mistral-small-latest'
  },
  code: {
    groq: ENV.ARIX_GROQ_CODE_MODEL || 'qwen/qwen3-32b',
    groqFallback: 'openai/gpt-oss-120b',
    gemini: ENV.ARIX_GEMINI_CODE_MODEL || 'gemini-3.8-flash',
    geminiFallback: 'gemini-2.5-flash',
    mistral: ENV.ARIX_MISTRAL_STRONG_MODEL || 'mistral-large-latest'
  },
  strong: {
    groq: ENV.ARIX_GROQ_STRONG_MODEL || 'openai/gpt-oss-120b',
    groqFallback: 'deepseek-r1-distill-llama-70b',
    gemini: ENV.ARIX_GEMINI_STRONG_MODEL || 'gemini-3.8-flash',
    geminiFallback: 'gemini-2.5-flash',
    mistral: ENV.ARIX_MISTRAL_STRONG_MODEL || 'mistral-large-latest'
  },
  reasoning: {
    groq: ENV.ARIX_GROQ_REASONING_MODEL || 'deepseek-r1-distill-llama-70b',
    groqFallback: 'openai/gpt-oss-120b',
    gemini: ENV.ARIX_GEMINI_STRONG_MODEL || 'gemini-3.8-flash',
    geminiFallback: 'gemini-2.5-flash',
    mistral: ENV.ARIX_MISTRAL_STRONG_MODEL || 'mistral-large-latest'
  }
};

export const ROLE_MODEL_POLICY = {
  'FAST-PATH-CHECK':   { tier: 'fast',      preferred: 'groq' },
  'MICRO-SPEC':        { tier: 'fast',      preferred: 'groq' },
  'INSTANT-PATCHER':   { tier: 'code',      preferred: 'groq' },
  'MASTER':            { tier: 'reasoning', preferred: 'gemini' },
  'ARCHITECT-A':       { tier: 'reasoning', preferred: 'gemini' },
  'ARCHITECT-B':       { tier: 'reasoning', preferred: 'groq' }, // Cross-family disagreement (DeepSeek/Qwen vs Gemini)
  'ARCHITECT-JUDGE':   { tier: 'strong',    preferred: 'mistral' },
  'TASK-DECOMPOSER':   { tier: 'strong',    preferred: 'gemini' },
  'FILE-WRITER':       { tier: 'code',      preferred: 'gemini' },
  'SURGICAL-PATCHER':  { tier: 'code',      preferred: 'groq' },
  'INTEGRATOR-AGENT':  { tier: 'code',      preferred: 'gemini' },
  'TEST-AGENT':        { tier: 'code',      preferred: 'groq' },
  'SECURITY-AGENT':    { tier: 'reasoning', preferred: 'gemini' },
  'REVIEW-AGENT':      { tier: 'reasoning', preferred: 'groq' }, // Cross-family review
  'DEBUG-AGENT':       { tier: 'reasoning', preferred: 'gemini' },
  'VISUAL-QA-AGENT':   { tier: 'strong',    preferred: 'gemini' }
};

export function classifyTaskCategory(task = '') {
  const t = String(task || '').toLowerCase();
  if (/\b(3d|three\.?js|webgl|canvas game|arcade|shooter|chess|tetris|snake|platformer|game)\b/.test(t)) return 'game';
  if (/\b(dashboard|erp|crm|saas|analytics|admin panel|enterprise|kanban|table|charts?)\b/.test(t)) return 'react_dashboard';
  if (/\b(api|backend|express|rest|graphql|microservice|webhook|database|postgres|crud server)\b/.test(t)) return 'api';
  if (/\b(landing page|portfolio|agency|marketing|hero section|pricing page|waitlist)\b/.test(t)) return 'landing_page';
  if (/\b(full[- ]?stack|auth|login|signup|store|ecommerce|checkout)\b/.test(t)) return 'fullstack';
  return 'web_app';
}

/**
 * Connects V7 5-Signal Outcome Learning stats to model routing selection.
 * Picks the highest-performing provider/tier override when historical outcome
 * data shows a clear winning provider for this task category.
 */
export function pickModelForRole(roleName, { outcomeStats = null, taskCategory = 'web_app', explicitTier = null, explicitPreferred = null } = {}) {
  const base = ROLE_MODEL_POLICY[roleName] || { tier: explicitTier || 'strong', preferred: explicitPreferred || 'gemini' };
  const tier = explicitTier || base.tier;
  let preferred = explicitPreferred || base.preferred;

  if (outcomeStats && typeof outcomeStats === 'object' && !explicitPreferred) {
    const catStats = outcomeStats[taskCategory] || outcomeStats.global || null;
    if (catStats && typeof catStats === 'object') {
      let bestProvider = null;
      let bestScore = -Infinity;
      for (const [prov, metrics] of Object.entries(catStats)) {
        if (!['gemini', 'groq', 'mistral'].includes(prov)) continue;
        const accepted = Number(metrics?.accepted || 0);
        const rolledBack = Number(metrics?.rolledBack || 0);
        const total = accepted + rolledBack;
        if (total < 2) continue;
        const winRate = (accepted + 1) / (total + 2);
        if (winRate > bestScore && winRate >= 0.6) {
          bestScore = winRate;
          bestProvider = prov;
        }
      }
      // Keep Architect-B cross-family even if outcome learning favors Gemini
      if (bestProvider && roleName !== 'ARCHITECT-B' && roleName !== 'REVIEW-AGENT') {
        preferred = bestProvider;
      }
    }
  }

  return {
    tier,
    preferred,
    models: CODER_MODEL_TIERS[tier] || CODER_MODEL_TIERS.strong
  };
}

// ============================================================================
// 2. AUTOMATIC 3-GEAR COMPLEXITY ROUTER
// ============================================================================
export function classifyComplexityGear({ task = '', files = [], isFollowUp = false, visualEdit = null, isGreenfield = false } = {}) {
  const realFiles = (Array.isArray(files) ? files : []).filter(
    f => f && f.path && !(f.path === 'app.js' && String(f.content || '').trim() === '// Request entrypoint')
  );
  const t = String(task || '').toLowerCase();

  // Gear 1: Instant Patch (visual click-to-edit OR tiny 1-2 file surgical change on existing project)
  if (visualEdit && visualEdit.selector) {
    return {
      gear: 'instant_patch',
      label: 'Gear 1 — Instant Patch',
      targetLatencySec: 5,
      enableDisagreement: false,
      enableResearch: false,
      maxFilesToEdit: 2,
      reason: 'Visual click-to-edit element patch routed directly to Instant Patch.'
    };
  }

  const smallEditSignal = /\b(fix|rename|tweak|change color|change text|update copy|typo|align|padding|margin|darker|lighter|font size|button label|bug in|patch|swap)\b/.test(t);
  const majorBuildSignal = /\b(enterprise|full[- ]?stack|multi[- ]?module|platform|saas|erp|crm|build a complete|from scratch|architecture|refactor entire|rebuild|redesign everything)\b/.test(t);

  if (!isGreenfield && realFiles.length > 0 && smallEditSignal && !majorBuildSignal && t.length < 360) {
    return {
      gear: 'instant_patch',
      label: 'Gear 1 — Instant Patch',
      targetLatencySec: 5,
      enableDisagreement: false,
      enableResearch: false,
      maxFilesToEdit: 2,
      reason: 'Targeted 1–2 file surgical edit on an existing repository.'
    };
  }

  // Gear 2: Focused Fast Build (Least Work, Best Work — simple/compact greenfield apps & focused features)
  const focusedSignal = /\b(simple|basic|minimal|mini|quick|small|lightweight|video\s*player|audio\s*player|music\s*player|media\s*player|add a |add feature|new component|new endpoint|new page|dark mode|export csv|search filter|modal|chart|sidebar|calculator|todo|to-do|weather|timer|stopwatch|clock|converter|notes|quiz|counter|gallery|form|landing\s*page|portfolio|game|dashboard|viewer|editor)\b/.test(t);
  const isCompactPrompt = t.length < 220 && !majorBuildSignal;
  if ((!isGreenfield && realFiles.length > 0 && !majorBuildSignal) || ((focusedSignal || isCompactPrompt) && !majorBuildSignal && t.length < 650)) {
    return {
      gear: 'focused_feature',
      label: 'Gear 2 — Focused Fast Build',
      targetLatencySec: 16,
      enableDisagreement: false,
      enableResearch: /\b(stripe|supabase|firebase|three\.?js|babylon|oauth|graphql|websocket)\b/.test(t),
      maxFilesToEdit: 6,
      reason: 'Least-work, best-work focused build — direct code generation without redundant research or multi-model debate.'
    };
  }

  // Gear 3: Full Engineering Team (greenfield apps, enterprise builds, major refactors)
  return {
    gear: 'full_team',
    label: 'Gear 3 — Full Engineering Team',
    targetLatencySec: 45,
    enableDisagreement: true,
    enableResearch: true,
    maxFilesToEdit: 30,
    reason: 'Complex greenfield or multi-module architecture requiring cross-family debate, parallel writers, and deep QA.'
  };
}

// ============================================================================
// 3. SYMBOL-INDEXED REPOSITORY MAP
// ============================================================================
export function buildSymbolRepositoryMap(filesMap) {
  const entries = filesMap instanceof Map
    ? Array.from(filesMap.entries())
    : (Array.isArray(filesMap) ? filesMap.map(f => [f.path, f.content]) : Object.entries(filesMap || {}));

  const map = {
    fileCount: entries.length,
    files: {},
    apiEndpoints: [],
    dbSchemas: [],
    importGraph: {},
    domIds: []
  };

  const domIdSet = new Set();

  for (const [rawPath, rawContent] of entries) {
    const filePath = String(rawPath || '').replace(/^\/+/, '');
    const content = String(rawContent || '');
    const lower = filePath.toLowerCase();

    const exportsList = [];
    const componentProps = [];
    const importsList = [];
    const routes = [];
    const tables = [];

    // JS / TS / JSX / TSX symbol extraction
    if (/\.(?:js|mjs|cjs|jsx|ts|tsx)$/.test(lower)) {
      const expRe = /export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let|var|interface|type)\s+([A-Za-z_$][A-Za-z0-9_$]*)/g;
      let m;
      while ((m = expRe.exec(content)) !== null) {
        if (!exportsList.includes(m[1])) exportsList.push(m[1]);
      }
      const cjsExpRe = /module\.exports\s*=\s*\{([^}]+)\}/g;
      while ((m = cjsExpRe.exec(content)) !== null) {
        for (const sym of m[1].split(',').map(s => s.split(':')[0].trim()).filter(Boolean)) {
          if (!exportsList.includes(sym)) exportsList.push(sym);
        }
      }
      // React component props: function Card({ title, onSave })
      const propRe = /(?:export\s+(?:default\s+)?)?(?:function|const)\s+([A-Z][A-Za-z0-9_]*)\s*(?:=\s*)?\(\s*\{\s*([^)]{1,140})\s*\}/g;
      while ((m = propRe.exec(content)) !== null) {
        const props = m[2].split(',').map(p => p.split('=')[0].split(':')[0].trim()).filter(Boolean).slice(0, 10);
        if (props.length) componentProps.push(`${m[1]}({ ${props.join(', ')} })`);
      }
      // Imports
      const impRe = /(?:import\s+[^'"]*?from\s+|require\s*\(\s*)['"]([^'"]+)['"]/g;
      while ((m = impRe.exec(content)) !== null) {
        if (!importsList.includes(m[1])) importsList.push(m[1]);
      }
      // Express / HTTP routes
      const routeRe = /\b(?:app|router)\.(get|post|put|patch|delete)\s*\(\s*['"]([^'"]+)['"]/gi;
      while ((m = routeRe.exec(content)) !== null) {
        const ep = `${m[1].toUpperCase()} ${m[2]}`;
        routes.push(ep);
        map.apiEndpoints.push({ endpoint: ep, file: filePath });
      }
      // Vercel / Next serverless api/ file routes
      if (/^api\/.+\.(?:js|mjs|ts)$/i.test(filePath)) {
        const routePath = '/' + filePath.replace(/\.(?:js|mjs|ts)$/i, '').replace(/\/index$/i, '');
        routes.push(`HANDLER ${routePath}`);
        map.apiEndpoints.push({ endpoint: `HANDLER ${routePath}`, file: filePath });
      }
    }

    // Python symbol extraction
    if (lower.endsWith('.py')) {
      const pyRe = /^(?:async\s+)?(?:def|class)\s+([A-Za-z_][A-Za-z0-9_]*)/gm;
      let m;
      while ((m = pyRe.exec(content)) !== null) exportsList.push(m[1]);
      const pyRouteRe = /@(?:app|router)\.(get|post|put|patch|delete|route)\s*\(\s*['"]([^'"]+)['"]/gi;
      while ((m = pyRouteRe.exec(content)) !== null) {
        const ep = `${m[1].toUpperCase()} ${m[2]}`;
        routes.push(ep);
        map.apiEndpoints.push({ endpoint: ep, file: filePath });
      }
    }

    // HTML DOM IDs & script/link dependencies
    if (/\.(?:html|htm)$/.test(lower)) {
      const idRe = /\bid\s*=\s*["']([^"']+)["']/gi;
      let m;
      while ((m = idRe.exec(content)) !== null) domIdSet.add(m[1]);
      const assetRe = /<(?:script|link)[^>]+(?:src|href)\s*=\s*["']([^"']+)["']/gi;
      while ((m = assetRe.exec(content)) !== null) {
        if (!importsList.includes(m[1])) importsList.push(m[1]);
      }
    }

    // SQL / Prisma schema extraction
    if (lower.endsWith('.sql') || lower.endsWith('.prisma')) {
      const sqlRe = /CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+[`"']?([A-Za-z0-9_.]+)[`"']?/gi;
      let m;
      while ((m = sqlRe.exec(content)) !== null) {
        tables.push(m[1]);
        map.dbSchemas.push({ table: m[1], file: filePath });
      }
      const prismaRe = /^model\s+([A-Za-z0-9_]+)\s*\{/gm;
      while ((m = prismaRe.exec(content)) !== null) {
        tables.push(m[1]);
        map.dbSchemas.push({ table: m[1], file: filePath });
      }
    }

    map.files[filePath] = {
      lines: content.split('\n').length,
      bytes: content.length,
      exports: exportsList.slice(0, 24),
      componentProps: componentProps.slice(0, 10),
      imports: importsList.slice(0, 20),
      routes: routes.slice(0, 12),
      tables: tables.slice(0, 12)
    };
    if (importsList.length) map.importGraph[filePath] = importsList.slice(0, 20);
  }

  map.domIds = Array.from(domIdSet).slice(0, 80);
  return map;
}

export function formatSymbolMapForPrompt(symbolMap, maxChars = 6500) {
  if (!symbolMap || !symbolMap.files) return '(empty repository)';
  const lines = [`REPOSITORY SYMBOL MAP (${symbolMap.fileCount} files):`];
  for (const [fp, info] of Object.entries(symbolMap.files)) {
    const parts = [`- ${fp} (${info.lines}L)`];
    if (info.exports.length) parts.push(`exports=[${info.exports.join(', ')}]`);
    if (info.componentProps.length) parts.push(`props=[${info.componentProps.join('; ')}]`);
    if (info.routes.length) parts.push(`routes=[${info.routes.join(', ')}]`);
    if (info.tables.length) parts.push(`tables=[${info.tables.join(', ')}]`);
    if (info.imports.length) parts.push(`imports=[${info.imports.slice(0, 8).join(', ')}]`);
    lines.push(parts.join(' | '));
  }
  if (symbolMap.domIds.length) {
    lines.push(`HTML DOM IDs: ${symbolMap.domIds.slice(0, 50).join(', ')}`);
  }
  const joined = lines.join('\n');
  return joined.length > maxChars ? joined.slice(0, maxChars) + '\n... (map truncated)' : joined;
}

// ============================================================================
// 4. PRECISION LINE-ANCHORED UNIFIED DIFF PATCHER
// ============================================================================
export function applyUnifiedDiff(originalText, unifiedDiff) {
  const orig = String(originalText ?? '').replace(/\r\n/g, '\n');
  const diff = String(unifiedDiff ?? '').replace(/\r\n/g, '\n');
  const hunkHeaderRe = /^@@\s+-(\d+)(?:,(\d+))?\s+\+(\d+)(?:,(\d+))?\s+@@/;

  const diffLines = diff.split('\n');
  const hunks = [];
  let current = null;

  for (const line of diffLines) {
    if (line.startsWith('--- ') || line.startsWith('+++ ') || line.startsWith('diff --git')) continue;
    const hm = line.match(hunkHeaderRe);
    if (hm) {
      if (current) hunks.push(current);
      current = {
        oldStart: Math.max(1, parseInt(hm[1], 10)),
        oldCount: hm[2] !== undefined ? parseInt(hm[2], 10) : 1,
        newStart: Math.max(1, parseInt(hm[3], 10)),
        newCount: hm[4] !== undefined ? parseInt(hm[4], 10) : 1,
        lines: []
      };
      continue;
    }
    if (!current) continue;
    if (line.startsWith(' ') || line.startsWith('+') || line.startsWith('-')) {
      current.lines.push(line);
    } else if (line === '\\ No newline at end of file') {
      continue;
    } else if (line === '') {
      // Blank context line in unified diff
      current.lines.push(' ');
    }
  }
  if (current) hunks.push(current);
  if (!hunks.length) {
    return { ok: false, content: orig, hunksApplied: 0, error: 'NO_VALID_HUNKS' };
  }

  let docLines = orig.split('\n');
  let offset = 0;
  let applied = 0;

  for (const hunk of hunks) {
    const expectedOld = hunk.lines
      .filter(l => l.startsWith(' ') || l.startsWith('-'))
      .map(l => l.slice(1));
    const replacement = hunk.lines
      .filter(l => l.startsWith(' ') || l.startsWith('+'))
      .map(l => l.slice(1));

    const targetIdx = Math.max(0, Math.min(docLines.length, (hunk.oldStart - 1) + offset));

    const matchesAt = (idx, strict = true) => {
      if (idx < 0 || idx + expectedOld.length > docLines.length) return false;
      for (let i = 0; i < expectedOld.length; i++) {
        if (strict) {
          if (docLines[idx + i] !== expectedOld[i]) return false;
        } else {
          if (docLines[idx + i].trim() !== expectedOld[i].trim()) return false;
        }
      }
      return true;
    };

    let foundIdx = -1;
    // Try exact anchor first, then ±5 line drift, then trimmed anchor within ±8 lines
    for (const drift of [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5]) {
      if (matchesAt(targetIdx + drift, true)) {
        foundIdx = targetIdx + drift;
        break;
      }
    }
    if (foundIdx === -1 && expectedOld.length > 0) {
      for (const drift of [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6, -8, 8]) {
        if (matchesAt(targetIdx + drift, false)) {
          foundIdx = targetIdx + drift;
          break;
        }
      }
    }
    if (foundIdx === -1) {
      return { ok: false, content: orig, hunksApplied: applied, error: `HUNK_ANCHOR_MISMATCH_AT_LINE_${hunk.oldStart}` };
    }

    docLines.splice(foundIdx, expectedOld.length, ...replacement);
    offset += replacement.length - expectedOld.length;
    applied++;
  }

  return { ok: true, content: docLines.join('\n'), hunksApplied: applied, error: null };
}

// ============================================================================
// 5. REACT REPOSITORY INSPECTOR TOOL EXECUTOR
// ============================================================================
export function executeRepoToolCall(toolCall, filesMap, symbolMap = null) {
  const name = String(toolCall?.tool || toolCall?.name || '').toLowerCase();
  const args = toolCall?.args || toolCall || {};

  if (name === 'read_file') {
    const p = String(args.path || '').replace(/^\/+/, '');
    if (!filesMap.has(p)) return { ok: false, error: `File not found: ${p}` };
    const text = String(filesMap.get(p) || '');
    const start = Math.max(1, Number(args.startLine || 1));
    const end = Math.min(text.split('\n').length, Number(args.endLine || start + 180));
    const slice = text.split('\n').slice(start - 1, end).map((l, i) => `${start + i}: ${l}`).join('\n');
    return { ok: true, path: p, startLine: start, endLine: end, content: slice };
  }

  if (name === 'search_symbols') {
    const q = String(args.query || '').toLowerCase().trim();
    if (!q) return { ok: false, error: 'Missing query' };
    const matches = [];
    for (const [fp, content] of filesMap.entries()) {
      const lines = String(content || '').split('\n');
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].toLowerCase().includes(q)) {
          matches.push({ path: fp, line: i + 1, text: lines[i].trim().slice(0, 140) });
          if (matches.length >= 25) break;
        }
      }
      if (matches.length >= 25) break;
    }
    return { ok: true, query: q, matches };
  }

  if (name === 'inspect_api_routes') {
    const map = symbolMap || buildSymbolRepositoryMap(filesMap);
    return { ok: true, apiEndpoints: map.apiEndpoints, dbSchemas: map.dbSchemas };
  }

  return { ok: false, error: `Unknown repo tool: ${name}` };
}

// ============================================================================
// 6. STATEFUL CHECKPOINT STORE (BREAKS 60-SECOND SERVERLESS WALL)
// ============================================================================
const MEMORY_CHECKPOINTS = new Map();
const CHECKPOINT_TTL_SEC = 1800; // 30 minutes

function getUpstashConfig() {
  const url = String(ENV.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
  const token = String(ENV.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (url && token) {
    registerSecret(token);
    return { url, token };
  }
  return null;
}

export async function saveCoderJobCheckpoint(jobId, state) {
  const key = `arix:coder:job:${String(jobId).replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const payload = JSON.stringify({ ...state, updatedAt: Date.now() });
  MEMORY_CHECKPOINTS.set(key, payload);

  const upstash = getUpstashConfig();
  if (upstash) {
    try {
      await fetch(`${upstash.url}/set/${encodeURIComponent(key)}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${upstash.token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ value: payload, ex: CHECKPOINT_TTL_SEC }),
        signal: AbortSignal.timeout(4500)
      });
      // Upstash REST standard SETEX fallback command pipeline
      await fetch(`${upstash.url}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${upstash.token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify([['SET', key, payload, 'EX', String(CHECKPOINT_TTL_SEC)]]),
        signal: AbortSignal.timeout(4500)
      });
      return { ok: true, backend: 'upstash-redis', jobId };
    } catch {
      return { ok: true, backend: 'memory-fallback', jobId };
    }
  }
  return { ok: true, backend: 'memory', jobId };
}

export async function loadCoderJobCheckpoint(jobId) {
  const key = `arix:coder:job:${String(jobId).replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const upstash = getUpstashConfig();
  if (upstash) {
    try {
      const res = await fetch(`${upstash.url}/get/${encodeURIComponent(key)}`, {
        headers: { Authorization: `Bearer ${upstash.token}` },
        signal: AbortSignal.timeout(4500)
      });
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data.result === 'string' && data.result) {
          return JSON.parse(data.result);
        }
      }
    } catch { /* fall through to memory */ }
  }
  const mem = MEMORY_CHECKPOINTS.get(key);
  return mem ? JSON.parse(mem) : null;
}

export async function deleteCoderJobCheckpoint(jobId) {
  const key = `arix:coder:job:${String(jobId).replace(/[^a-zA-Z0-9_-]/g, '')}`;
  MEMORY_CHECKPOINTS.delete(key);
  const upstash = getUpstashConfig();
  if (upstash) {
    try {
      await fetch(`${upstash.url}/del/${encodeURIComponent(key)}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${upstash.token}` },
        signal: AbortSignal.timeout(3000)
      });
    } catch { /* ignore */ }
  }
}

// ============================================================================
// 7. ARIX SHIELD AUTOMATIC SECRET SCANNING BEFORE SAVE / PACKAGING
// ============================================================================
export function scanGeneratedFilesForSecrets(filesMap) {
  const findings = [];
  let redactedCount = 0;

  for (const [filePath, rawContent] of filesMap.entries()) {
    const original = String(rawContent ?? '');
    if (!original) continue;
    const scrubbed = scrubSecretsFromText(original, { allowPublicJwt: false });
    if (scrubbed !== original) {
      filesMap.set(filePath, scrubbed);
      redactedCount++;
      findings.push({
        severity: 'high',
        code: 'SECRET_LEAK_REDACTED',
        file: filePath,
        message: `Arix Shield detected and automatically redacted a hardcoded credential/token in ${filePath} before packaging.`
      });
    }
  }

  return {
    ok: findings.length === 0,
    redactedCount,
    findings
  };
}

// ============================================================================
// 8. AUTOMATED API DOC SCRAPING + NATIVE MEDIA & 3D ASSET GROUNDING
// ============================================================================
export async function fetchGroundedDocSnippets(urls = [], maxPages = 2) {
  const snippets = [];
  const safeUrls = (Array.isArray(urls) ? urls : [])
    .filter(u => typeof u === 'string' && /^https:\/\//i.test(u) && !/(localhost|127\.0\.0\.1|169\.254|10\.|192\.168\.)/i.test(u))
    .slice(0, maxPages);

  for (const url of safeUrls) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'ArixCoder-DocGrounder/1.0', Accept: 'text/html,text/plain' },
        signal: AbortSignal.timeout(4500)
      });
      if (!res.ok) continue;
      const html = await res.text();
      const text = html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 1800);
      if (text.length > 80) snippets.push({ url, excerpt: text });
    } catch { /* ignore individual doc timeout */ }
  }
  return snippets;
}

const CURATED_3D_MODELS = [
  { id: 'astronaut', keywords: ['space', 'astronaut', 'sci-fi', 'planet', 'rocket'], url: '/api/3d-assets?url=https%3A%2F%2Fmodelviewer.dev%2Fshared-assets%2Fmodels%2FAstronaut.glb', label: 'Astronaut GLB' },
  { id: 'robot', keywords: ['robot', 'ai', 'bot', 'tech', 'cyber', 'game'], url: '/api/3d-assets?url=https%3A%2F%2Fmodelviewer.dev%2Fshared-assets%2Fmodels%2FRobotExpressive.glb', label: 'Expressive Robot GLB' },
  { id: 'helmet', keywords: ['helmet', 'armor', '3d', 'showcase', 'product', 'ecommerce'], url: '/api/3d-assets?url=https%3A%2F%2Fraw.githubusercontent.com%2FKhronosGroup%2FglTF-Sample-Models%2Fmaster%2F2.0%2FDamagedHelmet%2FglTF-Binary%2FDamagedHelmet.glb', label: 'PBR Helmet GLB' },
  { id: 'chair', keywords: ['furniture', 'interior', 'chair', 'shop', 'store', 'design'], url: '/api/3d-assets?url=https%3A%2F%2Fraw.githubusercontent.com%2FKhronosGroup%2FglTF-Sample-Models%2Fmaster%2F2.0%2FSheenChair%2FglTF-Binary%2FSheenChair.glb', label: 'Sheen Chair GLB' }
];

export async function resolveNativeMediaAnd3DAssets(task = '') {
  const t = String(task || '').toLowerCase();
  const wantsVisuals = /\b(landing|portfolio|ecommerce|store|shop|gallery|blog|dashboard|travel|restaurant|hotel|real estate|hero|3d|three\.?js|showcase|game|agency)\b/.test(t);
  const wants3D = /\b(3d|three\.?js|webgl|glb|gltf|model-viewer|vr|ar)\b/.test(t);
  if (!wantsVisuals && !wants3D) return { images: [], models3d: [] };

  const models3d = wants3D
    ? CURATED_3D_MODELS.filter(m => m.keywords.some(k => t.includes(k))).slice(0, 2)
    : [];
  if (wants3D && !models3d.length) models3d.push(CURATED_3D_MODELS[2]);

  const images = [];
  if (wantsVisuals) {
    try {
      const q = String(task).replace(/[^a-zA-Z0-9\s]/g, ' ').trim().split(/\s+/).slice(0, 5).join(' ');
      const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrnamespace=6&gsrlimit=4&prop=imageinfo&iiprop=url&iiurlwidth=1200&format=json&origin=*`;
      const res = await fetch(apiUrl, { signal: AbortSignal.timeout(3500) });
      if (res.ok) {
        const data = await res.json();
        const pages = Object.values(data?.query?.pages || {});
        for (const p of pages) {
          const info = p?.imageinfo?.[0];
          const url = info?.thumburl || info?.url;
          if (url && /\.(?:jpg|jpeg|png|webp)$/i.test(url)) {
            images.push({ title: String(p.title || '').replace(/^File:/i, ''), url });
          }
          if (images.length >= 3) break;
        }
      }
    } catch { /* non-blocking */ }
  }

  return { images, models3d };
}
