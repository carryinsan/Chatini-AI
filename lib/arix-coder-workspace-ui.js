/**
 * Arix Coder Workspace UI — lib/arix-coder-workspace-ui.js
 *
 * Full Split-Screen IDE Experience:
 *  - Collapsible File Tree & Syntax-Highlighted Code Viewer
 *  - Side-by-Side Diff View with per-file Accept / Reject
 *  - Live Preview with Desktop / Tablet / Mobile viewport toggles
 *  - Live Browser Runtime Telemetry Listener (console errors, uncaught exceptions, failed fetch, empty root)
 *  - Visual Click-to-Edit Inspector (hover + click element -> Instant Patch)
 *  - Multimodal Visual QA & Runtime Auto-Heal trigger
 *  - One-Click Checkpoints & Time-Travel Rollback (wired to ArixV5Core Versioned Artifacts & 5-Signal Outcome Learning)
 *  - Instant Live Share (/api/share), ZIP Download, Changed-Files ZIP, Drive Export & Git Patch Copy
 *  - Plan-First Approval Blueprint Card
 */
(function (global) {
  'use strict';

  const OUTCOME_KEY = 'arix_coder_outcome_stats_v1';
  const CHECKPOINT_PREFIX = 'arix_coder_checkpoints_';

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  // ============================================================================
  // 1. PROJECT MEMORY 2.0 & 5-SIGNAL OUTCOME LEARNING BRIDGE (V7 INTEGRATION)
  // ============================================================================
  function getActiveProjectMemory() {
    try {
      if (global.ArixV5Core && typeof global.ArixV5Core.getProjectMemory === 'function') {
        const profile = JSON.parse(localStorage.getItem('arix_v5_profile') || '{}');
        const pid = global.currentProjectId || global.currentChatId || 'default';
        const mem = global.ArixV5Core.getProjectMemory(profile, pid);
        if (mem && typeof mem === 'object' && Object.keys(mem).length) return mem;
      }
    } catch (_) {}
    try {
      const fallback = JSON.parse(localStorage.getItem('arix_coder_project_memory') || 'null');
      if (fallback && typeof fallback === 'object') return fallback;
    } catch (_) {}
    return null;
  }

  function getCoderOutcomeStats() {
    try {
      return JSON.parse(localStorage.getItem(OUTCOME_KEY) || '{}') || {};
    } catch (_) {
      return {};
    }
  }

  function recordCoderOutcome({ taskCategory = 'web_app', provider = 'gemini', accepted = true, msgId = null, note = '' } = {}) {
    try {
      const stats = getCoderOutcomeStats();
      stats[taskCategory] = stats[taskCategory] || {};
      stats[taskCategory][provider] = stats[taskCategory][provider] || { accepted: 0, rolledBack: 0 };
      if (accepted) stats[taskCategory][provider].accepted += 1;
      else stats[taskCategory][provider].rolledBack += 1;
      localStorage.setItem(OUTCOME_KEY, JSON.stringify(stats));
    } catch (_) {}

    // Mirror to ArixV5Core 5-Signal Outcome Learning when available
    try {
      if (global.ArixV5Core && typeof global.ArixV5Core.recordOutcome === 'function') {
        const profile = JSON.parse(localStorage.getItem('arix_v5_profile') || '{}');
        global.ArixV5Core.recordOutcome(profile, {
          messageId: msgId || `coder_${Date.now()}`,
          signal: accepted ? 'accepted' : 'rolled_back',
          category: `coder:${taskCategory}`,
          note: note || `${provider}:${accepted ? 'accepted' : 'rolled_back'}`
        });
        localStorage.setItem('arix_v5_profile', JSON.stringify(profile));
      }
    } catch (_) {}
  }

  // ============================================================================
  // 2. ONE-CLICK CHECKPOINTS & TIME-TRAVEL ROLLBACK
  // ============================================================================
  function getChatCheckpoints(chatId) {
    try {
      const raw = JSON.parse(localStorage.getItem(`${CHECKPOINT_PREFIX}${chatId || 'default'}`) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch (_) {
      return [];
    }
  }

  function saveCoderCheckpoint(chatId, { msgId, label, files, changedPaths = [], gear = 'full_team' }) {
    if (!Array.isArray(files) || !files.length) return null;
    const key = `${CHECKPOINT_PREFIX}${chatId || 'default'}`;
    const list = getChatCheckpoints(chatId);
    const version = list.length + 1;
    const snap = {
      id: `cp_${Date.now()}_${version}`,
      version,
      msgId: String(msgId || ''),
      label: String(label || `Checkpoint v${version}`).slice(0, 120),
      gear,
      changedPaths,
      createdAt: new Date().toISOString(),
      files: files.slice(0, 50).map(f => ({ path: f.path, content: String(f.content ?? '') }))
    };
    list.push(snap);
    // Keep last 8 immutable checkpoints per chat to stay well within localStorage quota
    while (list.length > 8) list.shift();
    try { localStorage.setItem(key, JSON.stringify(list)); } catch (_) {}

    // Also mirror into V7 Versioned Artifacts when ArixV5Core is loaded
    try {
      if (global.ArixV5Core && typeof global.ArixV5Core.saveVersionedArtifact === 'function') {
        const profile = JSON.parse(localStorage.getItem('arix_v5_profile') || '{}');
        global.ArixV5Core.saveVersionedArtifact(profile, {
          id: `coder_proj_${chatId || 'default'}`,
          title: snap.label,
          type: 'code_project',
          content: JSON.stringify(snap.files).slice(0, 120000),
          projectId: chatId || 'default',
          note: `v${version} (${files.length} files)`
        });
        localStorage.setItem('arix_v5_profile', JSON.stringify(profile));
      }
    } catch (_) {}

    return snap;
  }

  // ============================================================================
  // 3. LIVE PREVIEW COMPILER WITH TELEMETRY + VISUAL CLICK-TO-EDIT INSPECTOR
  // ============================================================================
  function buildInstrumentedPreviewHtml(files, sessionToken) {
    const htmlFile = files.find(f => /(?:^|\/)index\.html$/i.test(String(f.path || '')))
      || files.find(f => /\.html$/i.test(String(f.path || '')));
    if (!htmlFile) return null;

    let html = String(htmlFile.content || '');
    for (const f of files) {
      const p = String(f.path || '').replace(/^\.\//, '');
      const escPath = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (/\.css$/i.test(p)) {
        const rx = new RegExp(`<link[^>]+href=["'](?:\\.\\/|\\/)?${escPath}["'][^>]*>`, 'i');
        html = html.replace(rx, `<style data-arix-file="${esc(p)}">\n${f.content}\n</style>`);
      } else if (/\.(?:js|mjs)$/i.test(p) && !/vite\.config|tailwind\.config|postcss\.config/i.test(p)) {
        const rx = new RegExp(`<script[^>]+src=["'](?:\\.\\/|\\/)?${escPath}["'][^>]*>\\s*<\\/script>`, 'i');
        html = html.replace(rx, `<script data-arix-file="${esc(p)}">\n${f.content}\n<\\/script>`);
      }
    }

    const telemetryScript = `
<script>
(function(){
  var TOKEN = ${JSON.stringify(sessionToken)};
  var inspectActive = false;
  var highlightEl = null;
  function send(type, payload){
    try { window.parent.postMessage({ __arixPreview: true, token: TOKEN, type: type, payload: payload }, '*'); } catch(_) {}
  }
  var origErr = console.error;
  console.error = function(){
    send('console_error', Array.from(arguments).map(function(a){ return typeof a === 'object' ? JSON.stringify(a) : String(a); }).join(' '));
    return origErr.apply(console, arguments);
  };
  var origWarn = console.warn;
  console.warn = function(){
    send('console_warn', Array.from(arguments).map(function(a){ return typeof a === 'object' ? JSON.stringify(a) : String(a); }).join(' '));
    return origWarn.apply(console, arguments);
  };
  window.addEventListener('error', function(e){
    send('uncaught_exception', (e.message || 'Script error') + (e.lineno ? ' (line ' + e.lineno + ')' : ''));
  });
  window.addEventListener('unhandledrejection', function(e){
    send('uncaught_exception', 'Unhandled Promise Rejection: ' + String(e.reason || 'unknown'));
  });
  if (window.fetch) {
    var origFetch = window.fetch;
    window.fetch = function(input, init){
      var url = typeof input === 'string' ? input : (input && input.url ? input.url : '');
      return origFetch.apply(this, arguments).then(function(res){
        if (!res.ok) send('failed_request', res.status + ' ' + url);
        return res;
      }).catch(function(err){
        send('failed_request', 'NETWORK_ERR ' + url + ' — ' + (err && err.message ? err.message : 'failed'));
        throw err;
      });
    };
  }
  setTimeout(function(){
    var root = document.getElementById('root') || document.getElementById('app') || document.body;
    var empty = !root || (root.innerText || '').trim().length === 0 && root.querySelectorAll('canvas,svg,img,input,button').length === 0;
    send('render_health', { emptyRoot: empty, title: document.title || '' });
  }, 1100);

  function cssPath(el){
    if (!el || el.nodeType !== 1) return '';
    if (el.id) return '#' + el.id;
    var parts = [];
    while (el && el.nodeType === 1 && parts.length < 4) {
      var seg = el.tagName.toLowerCase();
      if (el.className && typeof el.className === 'string') {
        var cls = el.className.trim().split(/\\s+/).slice(0, 2).join('.');
        if (cls) seg += '.' + cls;
      }
      parts.unshift(seg);
      el = el.parentElement;
    }
    return parts.join(' > ');
  }
  window.addEventListener('message', function(ev){
    if (!ev.data || ev.data.token !== TOKEN) return;
    if (ev.data.cmd === 'toggle_inspect') {
      inspectActive = !!ev.data.enabled;
      document.body.style.cursor = inspectActive ? 'crosshair' : '';
      if (!inspectActive && highlightEl) { highlightEl.style.outline = ''; highlightEl = null; }
    }
  });
  document.addEventListener('mouseover', function(e){
    if (!inspectActive) return;
    if (highlightEl) highlightEl.style.outline = '';
    highlightEl = e.target;
    if (highlightEl && highlightEl.style) highlightEl.style.outline = '2px solid #f97316';
  }, true);
  document.addEventListener('click', function(e){
    if (!inspectActive) return;
    e.preventDefault(); e.stopPropagation();
    var el = e.target;
    if (el && el.style) el.style.outline = '2px solid #10b981';
    send('element_selected', {
      selector: cssPath(el),
      tagName: el ? el.tagName.toLowerCase() : 'div',
      textSnippet: el ? String(el.innerText || el.value || '').trim().slice(0, 140) : ''
    });
  }, true);
})();
<\\/script>`;

    return html.includes('</body>') ? html.replace('</body>', `${telemetryScript}\n</body>`) : `${html}\n${telemetryScript}`;
  }

  // ============================================================================
  // 4. SIMPLE LINE-BY-LINE SIDE-BY-SIDE DIFF RENDERER
  // ============================================================================
  function renderDiffHtml(oldText, newText) {
    const a = String(oldText ?? '').split('\n');
    const b = String(newText ?? '').split('\n');
    const maxLen = Math.min(Math.max(a.length, b.length), 350);
    const rows = [];
    for (let i = 0; i < maxLen; i++) {
      const l = a[i] !== undefined ? a[i] : '';
      const r = b[i] !== undefined ? b[i] : '';
      const changed = l !== r;
      rows.push(`
        <tr class="${changed ? 'bg-amber-500/10' : ''}">
          <td class="w-10 px-2 py-0.5 text-right text-[10px] text-gray-500 select-none border-r border-gray-800">${i + 1}</td>
          <td class="w-1/2 px-2 py-0.5 font-mono text-[11px] whitespace-pre-wrap break-all ${changed && a[i] !== undefined ? 'bg-red-500/15 text-red-200' : 'text-gray-400'} border-r border-gray-800">${esc(l)}</td>
          <td class="w-1/2 px-2 py-0.5 font-mono text-[11px] whitespace-pre-wrap break-all ${changed && b[i] !== undefined ? 'bg-emerald-500/15 text-emerald-200' : 'text-gray-200'}">${esc(r)}</td>
        </tr>`);
    }
    return `<table class="w-full border-collapse">${rows.join('')}</table>`;
  }

  // ============================================================================
  // 5. PLAN-FIRST APPROVAL BLUEPRINT CARD
  // ============================================================================
  function renderPlanApprovalCard(containerEl, { jobId, gear, blueprint, onApprove, onCancel }) {
    const files = Array.isArray(blueprint?.files) ? blueprint.files : [];
    const criteria = Array.isArray(blueprint?.acceptanceCriteria) ? blueprint.acceptanceCriteria : [];
    containerEl.innerHTML = `
      <div class="w-full text-left bg-amber-50/70 border border-amber-200 rounded-2xl p-5">
        <div class="flex items-center justify-between gap-3 mb-3">
          <div class="flex items-center gap-2">
            <span class="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 text-[11px] font-bold uppercase tracking-wider">Plan-First Approval</span>
            ${gear?.label ? `<span class="px-2.5 py-1 rounded-lg bg-gray-900 text-white text-[11px] font-bold">${esc(gear.label)}</span>` : ''}
          </div>
          <span class="text-[11px] font-mono text-gray-500">${files.length} planned file(s)</span>
        </div>
        <h3 class="text-base font-bold text-gray-900 mb-1">${esc(blueprint?.title || 'Project Blueprint')}</h3>
        ${blueprint?.summary ? `<p class="text-xs text-gray-600 mb-3 leading-relaxed">${esc(blueprint.summary)}</p>` : ''}
        ${criteria.length ? `
          <div class="mb-3">
            <div class="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1.5">Acceptance Criteria</div>
            <ul class="space-y-1 text-xs text-gray-700 list-disc pl-4">${criteria.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
          </div>` : ''}
        ${files.length ? `
          <div class="mb-3">
            <div class="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1.5">Planned Files</div>
            <div class="flex flex-wrap gap-1.5">${files.map(f => `<span class="px-2 py-0.5 rounded-md bg-white border border-gray-200 font-mono text-[11px] text-gray-700">${esc(f)}</span>`).join('')}</div>
          </div>` : ''}
        <div class="mb-3">
          <label class="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">Optional Plan Adjustments (before generating code)</label>
          <textarea id="arix-plan-notes-${esc(jobId)}" rows="2" class="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-orange-400" placeholder="e.g., Use dark slate theme, add CSV export button, keep backend in api/tasks.js..."></textarea>
        </div>
        <div class="flex items-center gap-2.5">
          <button type="button" id="arix-plan-approve-${esc(jobId)}" class="bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow-sm">
            <i class="ph-bold ph-play"></i> Approve & Build
          </button>
          <button type="button" id="arix-plan-cancel-${esc(jobId)}" class="bg-white hover:bg-gray-100 text-gray-700 border border-gray-300 text-xs font-bold px-4 py-2.5 rounded-xl">
            Cancel
          </button>
        </div>
      </div>`;
    const approveBtn = document.getElementById(`arix-plan-approve-${jobId}`);
    const cancelBtn = document.getElementById(`arix-plan-cancel-${jobId}`);
    if (approveBtn) approveBtn.onclick = () => {
      const notes = document.getElementById(`arix-plan-notes-${jobId}`)?.value || '';
      if (typeof onApprove === 'function') onApprove(notes);
    };
    if (cancelBtn) cancelBtn.onclick = () => {
      if (typeof onCancel === 'function') onCancel();
    };
  }

  // ============================================================================
  // 6. FULL SPLIT-SCREEN IDE MODAL (FILE TREE, CODE, DIFF, PREVIEW, CONSOLE, INSPECT, ROLLBACK, SHARE)
  // ============================================================================
  function openIDE(msgId) {
    const files = (global[`coder_files_${msgId}`] || []).map(f => ({ ...f }));
    if (!files.length) {
      if (typeof global.showToast === 'function') global.showToast('No project files loaded for IDE.');
      return;
    }
    const chatId = global.currentChatId || 'default';
    const checkpoints = getChatCheckpoints(chatId);
    const prevCheckpoint = checkpoints.length >= 2 ? checkpoints[checkpoints.length - 2] : null;
    const prevMap = new Map((prevCheckpoint?.files || []).map(f => [f.path, f.content]));
    const bundle = global[`coder_bundle_${msgId}`] || {};
    const changedSet = new Set(bundle.changedPaths || []);

    const sessionToken = `ide_${msgId}_${Date.now()}`;
    const telemetry = { consoleErrors: [], consoleWarns: [], uncaughtExceptions: [], failedRequests: [], emptyRoot: false };
    let selectedPath = files[0].path;
    let activeTab = files.some(f => /\.html$/i.test(f.path)) ? 'preview' : 'code';
    let viewport = 'desktop';
    let inspectOn = false;
    let selectedElement = null;

    const existingModal = document.getElementById('arix-coder-ide-modal');
    if (existingModal) existingModal.remove();

    const modal = document.createElement('div');
    modal.id = 'arix-coder-ide-modal';
    modal.className = 'fixed inset-0 z-[120] bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 font-sans';
    modal.innerHTML = `
      <div class="w-full h-full max-w-[1440px] max-h-[94vh] bg-[#0d1117] text-gray-100 rounded-2xl border border-gray-800 shadow-2xl flex flex-col overflow-hidden">
        <!-- Top IDE Toolbar -->
        <div class="px-4 py-2.5 bg-[#161b22] border-b border-gray-800 flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-3 min-w-0">
            <span class="w-8 h-8 rounded-lg bg-orange-500/20 text-orange-400 flex items-center justify-center"><i class="ph-bold ph-code text-lg"></i></span>
            <div class="min-w-0">
              <div class="text-sm font-bold text-white truncate">Arix Coder IDE</div>
              <div class="text-[11px] text-gray-400 truncate">${files.length} files · Split-Screen Workspace</div>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button id="ide-tab-preview" class="px-3 py-1.5 rounded-lg text-xs font-bold bg-orange-600 text-white">Live Preview</button>
            <button id="ide-tab-code" class="px-3 py-1.5 rounded-lg text-xs font-bold bg-gray-800 text-gray-300 hover:bg-gray-700">Code</button>
            <button id="ide-tab-diff" class="px-3 py-1.5 rounded-lg text-xs font-bold bg-gray-800 text-gray-300 hover:bg-gray-700">Diff</button>
            <button id="ide-tab-console" class="px-3 py-1.5 rounded-lg text-xs font-bold bg-gray-800 text-gray-300 hover:bg-gray-700">Console <span id="ide-err-badge" class="ml-1 px-1.5 py-0.5 rounded bg-gray-700 text-[10px]">0</span></button>
            <button id="ide-tab-history" class="px-3 py-1.5 rounded-lg text-xs font-bold bg-gray-800 text-gray-300 hover:bg-gray-700">Checkpoints (${checkpoints.length})</button>
          </div>
          <div class="flex items-center gap-1.5">
            <button id="ide-btn-share" class="px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1"><i class="ph-bold ph-share-network"></i> Live Share</button>
            <button id="ide-btn-zip" class="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1"><i class="ph-bold ph-download-simple"></i> ZIP</button>
            <button id="ide-btn-close" class="p-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300"><i class="ph-bold ph-x text-base"></i></button>
          </div>
        </div>

        <!-- Main Split Body -->
        <div class="flex-1 flex min-h-0 overflow-hidden">
          <!-- Collapsible File Tree -->
          <div id="ide-sidebar" class="w-56 sm:w-64 bg-[#0d1117] border-r border-gray-800 flex flex-col shrink-0">
            <div class="p-2.5 border-b border-gray-800">
              <input id="ide-file-filter" type="text" placeholder="Filter files..." class="w-full bg-[#161b22] border border-gray-700 rounded-lg px-2.5 py-1.5 text-xs text-gray-200 focus:outline-none focus:border-orange-500">
            </div>
            <div id="ide-file-list" class="flex-1 overflow-y-auto p-2 space-y-1"></div>
          </div>

          <!-- Active Pane -->
          <div id="ide-main-pane" class="flex-1 flex flex-col min-w-0 bg-[#0d1117] overflow-hidden"></div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const fileListEl = modal.querySelector('#ide-file-list');
    const filterEl = modal.querySelector('#ide-file-filter');
    const mainPaneEl = modal.querySelector('#ide-main-pane');
    const errBadgeEl = modal.querySelector('#ide-err-badge');

    const updateErrBadge = () => {
      const total = telemetry.consoleErrors.length + telemetry.uncaughtExceptions.length + telemetry.failedRequests.length + (telemetry.emptyRoot ? 1 : 0);
      errBadgeEl.textContent = String(total);
      errBadgeEl.className = total > 0
        ? 'ml-1 px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px]'
        : 'ml-1 px-1.5 py-0.5 rounded bg-emerald-700 text-white text-[10px]';
    };

    const onMessage = (ev) => {
      if (!ev.data || !ev.data.__arixPreview || ev.data.token !== sessionToken) return;
      const { type, payload } = ev.data;
      if (type === 'console_error') telemetry.consoleErrors.push(payload);
      else if (type === 'console_warn') telemetry.consoleWarns.push(payload);
      else if (type === 'uncaught_exception') telemetry.uncaughtExceptions.push(payload);
      else if (type === 'failed_request') telemetry.failedRequests.push(payload);
      else if (type === 'render_health') telemetry.emptyRoot = !!payload?.emptyRoot;
      else if (type === 'element_selected') {
        selectedElement = payload;
        renderMainPane();
      }
      updateErrBadge();
      if (activeTab === 'console') renderMainPane();
    };
    window.addEventListener('message', onMessage);

    const closeIDE = () => {
      window.removeEventListener('message', onMessage);
      modal.remove();
    };
    modal.querySelector('#ide-btn-close').onclick = closeIDE;
    modal.querySelector('#ide-btn-zip').onclick = () => global.downloadArixProject && global.downloadArixProject(msgId);
    modal.querySelector('#ide-btn-share').onclick = async () => {
      const previewHtml = buildInstrumentedPreviewHtml(files, 'share_static') || files[0]?.content || '';
      try {
        if (typeof global.showToast === 'function') global.showToast('Generating live shareable preview link...');
        const res = await fetch('/api/share', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: bundle?.archiveMeta?.filename || 'Arix Coder App', type: 'html', content: previewHtml })
        });
        const data = await res.json();
        const shareUrl = data?.url || (data?.id ? `${location.origin}/share.html?id=${encodeURIComponent(data.id)}` : '');
        if (shareUrl) {
          try { await navigator.clipboard.writeText(shareUrl); } catch (_) {}
          if (typeof global.showToast === 'function') global.showToast('Live Share URL copied to clipboard!');
        } else {
          if (typeof global.showToast === 'function') global.showToast(data?.error || 'Sign in to generate a cloud share link.');
        }
      } catch (_) {
        if (typeof global.showToast === 'function') global.showToast('Share service unavailable right now.');
      }
    };

    const setActiveTab = (tab) => {
      activeTab = tab;
      ['preview', 'code', 'diff', 'console', 'history'].forEach(t => {
        const b = modal.querySelector(`#ide-tab-${t}`);
        if (!b) return;
        b.className = t === tab
          ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-orange-600 text-white'
          : 'px-3 py-1.5 rounded-lg text-xs font-bold bg-gray-800 text-gray-300 hover:bg-gray-700';
      });
      renderMainPane();
    };
    ['preview', 'code', 'diff', 'console', 'history'].forEach(t => {
      modal.querySelector(`#ide-tab-${t}`).onclick = () => setActiveTab(t);
    });

    const renderFileTree = () => {
      const q = (filterEl.value || '').toLowerCase().trim();
      fileListEl.innerHTML = files
        .filter(f => !q || f.path.toLowerCase().includes(q))
        .map(f => {
          const active = f.path === selectedPath;
          const isMod = changedSet.has(f.path);
          return `<button data-path="${esc(f.path)}" class="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-mono flex items-center justify-between gap-1.5 ${active ? 'bg-orange-500/20 text-orange-300 border border-orange-500/40' : 'text-gray-300 hover:bg-gray-800'}">
            <span class="truncate">${esc(f.path)}</span>
            ${isMod ? '<span class="text-[9px] font-sans font-bold px-1 py-0.5 rounded bg-emerald-600/30 text-emerald-300 shrink-0">M</span>' : ''}
          </button>`;
        }).join('');
      fileListEl.querySelectorAll('button[data-path]').forEach(btn => {
        btn.onclick = () => {
          selectedPath = btn.getAttribute('data-path');
          if (activeTab === 'preview') setActiveTab('code');
          else renderMainPane();
          renderFileTree();
        };
      });
    };
    filterEl.oninput = renderFileTree;

    const triggerVisualEdit = async (instruction) => {
      if (!instruction || !selectedElement) return;
      closeIDE();
      if (typeof global.runArixCoderVisualEdit === 'function') {
        global.runArixCoderVisualEdit(msgId, { ...selectedElement, instruction });
      }
    };

    const triggerAutoHeal = () => {
      closeIDE();
      if (typeof global.runArixCoderRuntimeHeal === 'function') {
        global.runArixCoderRuntimeHeal(msgId, telemetry);
      }
    };

    const renderMainPane = () => {
      const activeFile = files.find(f => f.path === selectedPath) || files[0];

      if (activeTab === 'preview') {
        const previewHtml = buildInstrumentedPreviewHtml(files, sessionToken);
        const widthCls = viewport === 'mobile' ? 'w-[390px]' : (viewport === 'tablet' ? 'w-[768px]' : 'w-full');
        mainPaneEl.innerHTML = `
          <div class="px-3 py-2 bg-[#161b22] border-b border-gray-800 flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-1.5">
              <button id="vp-desktop" class="px-2.5 py-1 rounded text-[11px] font-bold ${viewport === 'desktop' ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'}">Desktop</button>
              <button id="vp-tablet" class="px-2.5 py-1 rounded text-[11px] font-bold ${viewport === 'tablet' ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'}">Tablet</button>
              <button id="vp-mobile" class="px-2.5 py-1 rounded text-[11px] font-bold ${viewport === 'mobile' ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'}">Mobile</button>
            </div>
            <div class="flex items-center gap-2">
              <button id="ide-toggle-inspect" class="px-3 py-1 rounded-lg text-xs font-bold ${inspectOn ? 'bg-orange-600 text-white' : 'bg-gray-800 text-gray-200 hover:bg-gray-700'} flex items-center gap-1">
                <i class="ph-bold ph-cursor-click"></i> ${inspectOn ? 'Inspecting (Click Element)' : 'Visual Inspect'}
              </button>
              <button id="ide-auto-heal" class="px-3 py-1 rounded-lg text-xs font-bold bg-emerald-700 hover:bg-emerald-600 text-white flex items-center gap-1">
                <i class="ph-bold ph-sparkle"></i> Auto-Heal Runtime & Visual QA
              </button>
            </div>
          </div>
          ${selectedElement ? `
          <div class="px-3 py-2 bg-orange-950/60 border-b border-orange-500/40 flex flex-wrap items-center gap-2">
            <span class="text-[11px] font-mono text-orange-300">Selected: ${esc(selectedElement.selector)}</span>
            <input id="ide-visual-edit-input" type="text" placeholder="Describe visual edit (e.g., make this card darker and add a chart)..." class="flex-1 min-w-[220px] bg-[#0d1117] border border-orange-500/40 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none">
            <button id="ide-visual-edit-send" class="px-3 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold">Apply Instant Patch</button>
          </div>` : ''}
          <div class="flex-1 bg-[#1f242c] flex items-center justify-center overflow-auto p-3">
            ${previewHtml
              ? `<iframe id="ide-preview-frame" class="${widthCls} h-full bg-white rounded-xl shadow-lg border border-gray-700 transition-all" sandbox="allow-scripts allow-modals allow-forms"></iframe>`
              : `<div class="text-sm text-gray-400">No HTML entrypoint in this project — switch to the Code tab to inspect files.</div>`}
          </div>`;
        const frame = mainPaneEl.querySelector('#ide-preview-frame');
        if (frame && previewHtml) {
          frame.srcdoc = previewHtml;
          frame.onload = () => {
            if (inspectOn) frame.contentWindow?.postMessage({ token: sessionToken, cmd: 'toggle_inspect', enabled: true }, '*');
          };
        }
        mainPaneEl.querySelector('#vp-desktop').onclick = () => { viewport = 'desktop'; renderMainPane(); };
        mainPaneEl.querySelector('#vp-tablet').onclick = () => { viewport = 'tablet'; renderMainPane(); };
        mainPaneEl.querySelector('#vp-mobile').onclick = () => { viewport = 'mobile'; renderMainPane(); };
        mainPaneEl.querySelector('#ide-toggle-inspect').onclick = () => {
          inspectOn = !inspectOn;
          frame?.contentWindow?.postMessage({ token: sessionToken, cmd: 'toggle_inspect', enabled: inspectOn }, '*');
          renderMainPane();
        };
        mainPaneEl.querySelector('#ide-auto-heal').onclick = triggerAutoHeal;
        const sendBtn = mainPaneEl.querySelector('#ide-visual-edit-send');
        if (sendBtn) sendBtn.onclick = () => triggerVisualEdit(mainPaneEl.querySelector('#ide-visual-edit-input')?.value?.trim());
        return;
      }

      if (activeTab === 'code') {
        const lines = String(activeFile?.content || '').split('\n');
        mainPaneEl.innerHTML = `
          <div class="px-4 py-2 bg-[#161b22] border-b border-gray-800 flex items-center justify-between">
            <span class="font-mono text-xs text-orange-300">${esc(activeFile?.path)} (${lines.length} lines)</span>
            <button id="ide-copy-code" class="px-2.5 py-1 rounded bg-gray-800 hover:bg-gray-700 text-xs font-bold text-gray-200">Copy File</button>
          </div>
          <div class="flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed text-gray-200">
            <pre class="m-0"><code>${esc(activeFile?.content || '')}</code></pre>
          </div>`;
        mainPaneEl.querySelector('#ide-copy-code').onclick = () => {
          navigator.clipboard?.writeText(String(activeFile?.content || ''));
          if (typeof global.showToast === 'function') global.showToast(`Copied ${activeFile?.path}`);
        };
        return;
      }

      if (activeTab === 'diff') {
        const oldContent = prevMap.has(activeFile.path) ? prevMap.get(activeFile.path) : '';
        mainPaneEl.innerHTML = `
          <div class="px-4 py-2 bg-[#161b22] border-b border-gray-800 flex items-center justify-between gap-2">
            <span class="font-mono text-xs text-gray-200">Side-by-Side Diff: ${esc(activeFile.path)}</span>
            <div class="flex items-center gap-2">
              <button id="ide-accept-file" class="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold">Accept</button>
              ${prevMap.has(activeFile.path) ? `<button id="ide-reject-file" class="px-2.5 py-1 rounded bg-red-700 hover:bg-red-600 text-white text-xs font-bold">Reject & Revert File</button>` : ''}
            </div>
          </div>
          <div class="flex-1 overflow-auto">${renderDiffHtml(oldContent, activeFile.content)}</div>`;
        mainPaneEl.querySelector('#ide-accept-file').onclick = () => {
          recordCoderOutcome({ accepted: true, msgId, note: `accepted:${activeFile.path}` });
          if (typeof global.showToast === 'function') global.showToast(`Accepted ${activeFile.path} (recorded in Outcome Learning).`);
        };
        const rejBtn = mainPaneEl.querySelector('#ide-reject-file');
        if (rejBtn) rejBtn.onclick = () => {
          activeFile.content = oldContent;
          global[`coder_files_${msgId}`] = files;
          recordCoderOutcome({ accepted: false, msgId, note: `reverted:${activeFile.path}` });
          if (typeof global.showToast === 'function') global.showToast(`Reverted ${activeFile.path} to previous checkpoint.`);
          renderMainPane();
        };
        return;
      }

      if (activeTab === 'console') {
        mainPaneEl.innerHTML = `
          <div class="px-4 py-2 bg-[#161b22] border-b border-gray-800 flex items-center justify-between">
            <span class="text-xs font-bold text-gray-200">Live Browser Runtime Telemetry & Network Inspector</span>
            <button id="ide-console-heal" class="px-3 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold">Send Telemetry to Debug Agent</button>
          </div>
          <div class="flex-1 overflow-auto p-4 font-mono text-xs space-y-2">
            ${telemetry.emptyRoot ? `<div class="p-2.5 rounded-lg bg-red-950/60 border border-red-700 text-red-200">[CRITICAL] Preview root rendered empty (blank screen).</div>` : ''}
            ${telemetry.uncaughtExceptions.map(e => `<div class="p-2 rounded bg-red-950/50 text-red-300">[UNCAUGHT] ${esc(e)}</div>`).join('')}
            ${telemetry.consoleErrors.map(e => `<div class="p-2 rounded bg-red-900/30 text-red-200">[CONSOLE.ERROR] ${esc(e)}</div>`).join('')}
            ${telemetry.failedRequests.map(e => `<div class="p-2 rounded bg-amber-900/30 text-amber-200">[NETWORK] ${esc(e)}</div>`).join('')}
            ${telemetry.consoleWarns.map(e => `<div class="p-2 rounded bg-yellow-900/20 text-yellow-200">[WARN] ${esc(e)}</div>`).join('')}
            ${(!telemetry.emptyRoot && !telemetry.uncaughtExceptions.length && !telemetry.consoleErrors.length && !telemetry.failedRequests.length)
              ? `<div class="p-3 rounded-lg bg-emerald-950/40 border border-emerald-800 text-emerald-300">No runtime errors, uncaught exceptions, or failed network requests captured.</div>` : ''}
          </div>`;
        mainPaneEl.querySelector('#ide-console-heal').onclick = triggerAutoHeal;
        return;
      }

      if (activeTab === 'history') {
        mainPaneEl.innerHTML = `
          <div class="px-4 py-2 bg-[#161b22] border-b border-gray-800 text-xs font-bold text-gray-200">Immutable Checkpoints & Time-Travel Rollback</div>
          <div class="flex-1 overflow-auto p-4 space-y-2.5">
            ${checkpoints.length ? checkpoints.slice().reverse().map(cp => `
              <div class="p-3.5 rounded-xl bg-[#161b22] border border-gray-800 flex items-center justify-between gap-3">
                <div>
                  <div class="text-xs font-bold text-white">v${cp.version} — ${esc(cp.label)}</div>
                  <div class="text-[11px] text-gray-400">${cp.files.length} files · ${esc(cp.gear)} · ${new Date(cp.createdAt).toLocaleString()}</div>
                </div>
                <button data-cp-id="${esc(cp.id)}" class="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold">Rollback to v${cp.version}</button>
              </div>`).join('')
              : `<div class="text-xs text-gray-400">No checkpoints recorded yet for this chat.</div>`}
          </div>`;
        mainPaneEl.querySelectorAll('button[data-cp-id]').forEach(btn => {
          btn.onclick = () => {
            const cp = checkpoints.find(c => c.id === btn.getAttribute('data-cp-id'));
            if (!cp) return;
            global[`coder_files_${msgId}`] = cp.files.map(f => ({ ...f }));
            global[`coder_archive_${msgId}`] = null;
            recordCoderOutcome({ accepted: false, msgId, note: `rollback_to_v${cp.version}` });
            if (typeof global.showToast === 'function') global.showToast(`Rolled back project to Checkpoint v${cp.version}!`);
            closeIDE();
            openIDE(msgId);
          };
        });
      }
    };

    renderFileTree();
    setActiveTab(activeTab);
  }

  global.ArixCoderWorkspace = {
    getActiveProjectMemory,
    getCoderOutcomeStats,
    recordCoderOutcome,
    getChatCheckpoints,
    saveCoderCheckpoint,
    buildInstrumentedPreviewHtml,
    renderPlanApprovalCard,
    openIDE
  };
})(typeof window !== 'undefined' ? window : globalThis);
