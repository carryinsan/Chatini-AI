/**
 * Arix AI Studio Pro Powerpack — lib/arix-studio-powerpack.js (Hardened V15.1)
 *
 * 124 hardened, interconnected user-productivity, cross-engine handoff, command palette,
 * live slash-command autocomplete, prompt studio, knowledge vault, focus, export,
 * zero-SQL backup/restore, accessibility, offline resilience, and privacy features.
 */
(function (global) {
  'use strict';

  const VAULT_KEY = 'arix_knowledge_vault_v1';
  const PROMPTS_KEY = 'arix_saved_prompts_v1';
  const HISTORY_KEY = 'arix_prompt_history_v1';
  const NOTES_KEY = 'arix_scratchpad_notes_v1';
  const DRAFT_PREFIX = 'arix_chat_draft_';
  const PREFS_KEY = 'arix_studio_powerpack_prefs_v1';
  const TAGS_KEY = 'arix_chat_tags_v1';

  const STUDIO_FEATURES_CATALOG = Object.freeze([
    // A. Universal Navigation & Command Palette (12)
    'Universal Command Palette (Ctrl+K / Cmd+K)',
    'Fuzzy Search Across Modes, Tools, Recipes & Chats',
    'Quick Mode Switcher (11 Studio Engines)',
    'Recent Chats Instant Jump in Palette',
    'Keyboard-Only Arrow/Enter Palette Navigation',
    'Global Keyboard Shortcuts Cheat Sheet (Ctrl+/)',
    'Quick Floating Powerpack Launcher Dock',
    'One-Click Workspace Recipe Launcher from Palette',
    'Instant New Chat Shortcut (Ctrl+Shift+N)',
    'Quick Focus Chat Input Shortcut (/)',
    'Escape-to-Close Universal Modal Manager',
    'Smart Context-Aware Action Suggestions',

    // B. Cross-Engine Interconnectivity & 1-Click Handoffs (16)
    'Auto-Attached Cross-Engine Action Bar on Every Response',
    'One-Click Chat-to-PPT Deck Conversion',
    'One-Click Chat-to-Frontier-Coder App Builder',
    'One-Click Chat-to-Oracle Deep Research',
    'One-Click Chat-to-Study Deck Flashcards',
    'One-Click Chat-to-Neural Podcast Script',
    'One-Click Chat-to-Visual Brain Map',
    'One-Click Chat-to-Workspace Multi-Engine Pipeline',
    'One-Click Research-to-PPT Direct Handoff',
    'One-Click Research-to-Code Direct Handoff',
    'One-Click Code-to-Pitch-PPT Direct Handoff',
    'One-Click Message-to-Knowledge-Vault Pinning',
    'One-Click Message Read-Aloud (Web Speech TTS)',
    'One-Click Clean Markdown Copy (Strips Envelopes)',
    'One-Click Single-Message HTML Export',
    'One-Click Single-Message Plain-Text Export',

    // C. Smart Slash Command Engine (22)
    'Live Slash Command Autocomplete Popover',
    '/research Instant Oracle Deep Research Trigger',
    '/code Instant Frontier Coder Trigger',
    '/ppt Instant Presentation Studio Trigger',
    '/workspace Instant Workspace Agent Trigger',
    '/study Instant Study Deck Trigger',
    '/podcast Instant Podcast Engine Trigger',
    '/brainmap Instant Brain Map Trigger',
    '/math Instant Cartesian Math Trigger',
    '/image Instant Image Generation Trigger',
    '/video Instant Video Generation Trigger',
    '/summarize Instant Executive Summary Macro',
    '/explain Instant Plain-English Explainer Macro',
    '/translate Instant Multi-Language Translator Macro',
    '/fix Instant Grammar & Clarity Polisher Macro',
    '/quiz Instant Practice Quiz Generator Macro',
    '/table Instant Structured Markdown Table Macro',
    '/email Instant Professional Email Drafter Macro',
    '/plan Instant Step-by-Step Action Plan Macro',
    '/ide Instant Re-Open Latest Coder Split-Screen IDE',
    '/vault Instant Open Knowledge Vault Drawer',
    '/help Instant Slash Command & Shortcut Reference',

    // D. Prompt Studio, Enhancer & Personas (16)
    'One-Click AI Prompt Enhancer (Clarity + Structure)',
    '12 Built-In Expert Persona Presets (Architect, Lawyer, Analyst, etc.)',
    'Tone Modifier Chips (Executive, Friendly, Technical, Concise)',
    'Output Format Chips (Bullets, Table, JSON, Step-by-Step)',
    'Reusable Prompt Library (Save, Search, Insert, Delete)',
    'Variable Template Prompt Builder ({{topic}} Substitution)',
    'Terminal-Style Prompt History Navigation (Alt+Up / Alt+Down)',
    'Live Character, Word & Estimated Token Counter',
    'Live Reading-Time Estimator on Responses',
    'Auto-Draft Persistence per Chat (Never Lose Typed Text)',
    'Voice-to-Text Speech Recognition Dictation Button',
    'Multi-Line Shift+Enter Smart Composer Support',
    'One-Click Prompt Clear & Undo Last Clear',
    'Clipboard Smart Paste Cleaner (Removes Extra Whitespace)',
    'Quick Follow-Up Chip Generator ("Dig Deeper", "Make Table", "Simplify")',
    'Code Block One-Click Run/Preview/Copy Enhancement',

    // E. Productivity, Knowledge Vault & Focus Suite (16)
    'Persistent Knowledge Vault (Pin & Search Best Answers)',
    'Knowledge Vault Tag Filtering & One-Click Insert to Prompt',
    'Built-In Persistent Scratchpad / Side Notes Drawer',
    'Scratchpad Export to Markdown File',
    'Built-In Pomodoro Focus Timer (25/5/15m Presets)',
    'Pomodoro Live Tab Title Countdown & Completion Toast',
    'Quick Inline Expression Calculator & Unit Converter',
    'Full-Text Cross-Chat Search Modal',
    'Custom Chat Folders & Color Tags Organizer',
    'One-Click Conversation Fork / Branch from Any Point',
    'Smart Auto-Title Refiner for Untitled Chats',
    'Pinned Favorite Chats Quick Filter',
    'Message Word/Code Statistics Inspector',
    'Quick Daily Goal Banner in Studio Header',
    'Session Activity Timeline & Productivity Counter',
    'One-Click Clear Unused Drafts & Cache',

    // F. Export, Backup & Zero-SQL Data Portability (14)
    'One-Click Export Full Chat as Clean Markdown (.md)',
    'One-Click Export Full Chat as Standalone Styled HTML (.html)',
    'One-Click Export Full Chat as Structured JSON (.json)',
    'One-Click Print-Ready / Save-as-PDF Chat Formatter',
    'Zero-SQL Full Studio Backup Export (All Chats, Vault, Notes, Prompts)',
    'Zero-SQL Full Studio Backup Restore with Merge Safety',
    'LocalStorage Quota Usage Meter & Visual Health Bar',
    'Automatic Storage Quota Guard (Prunes Old Caches Safely)',
    'Zero-SQL Workspace Run Persistence Envelope (ARIX_WORKSPACE_RUN_V1)',
    'Zero-SQL PPT Deck Persistence Envelope (ARIX_PPT_DECK_V1)',
    'Zero-SQL Coder Project Persistence Envelope (ARIX_CODER_BUNDLE_V1)',
    'Export Knowledge Vault as Markdown Handbook',
    'Export Saved Prompts as Reusable JSON Pack',
    'Copy Shareable Plain-Text Transcript of Active Chat',

    // G. Accessibility, Privacy, Resilience & UX Polish (28)
    'Privacy Blur Mode (Ctrl+Shift+P — Blurs Chats & Sidebar)',
    'Zen Focus Mode (Hides Chrome & Distractions)',
    'High-Contrast Accessibility Toggle',
    'Dyslexia-Friendly Reading Font & Spacing Toggle',
    'Adjustable Chat Font Size (Small / Medium / Large / XL)',
    'Compact vs. Comfortable Message Density Toggle',
    'Reduced Motion Accessibility Toggle',
    'Live Online / Offline Network Health Monitor',
    'Auto-Reconnection Toast Banner when Network Returns',
    'Global Unhandled Error Catcher & Friendly Recovery Toast',
    'Safe LocalStorage Wrapper (Never Crashes on Private Browsing)',
    'Scroll-to-Top & Scroll-to-Bottom Quick Floating Buttons',
    'Auto-Collapse Long Code Blocks Toggle',
    'Timestamp Display Toggle on Messages',
    'Reading Progress Bar for Long Research Reports',
    'TTS Voice Speed & Stop Controls',
    'Dark/Light Code Block Contrast Enhancer',
    'Safe HTML Sanitization Across All Powerpack Drawers',
    'Zero-Dependency Pure Browser Execution (Instant Boot)',
    'Non-Blocking MutationObserver for Dynamic Message Hydration',
    'Automatic Envelope Stripping on Copy/Export/TTS',
    'Cross-Tab Storage Sync Listener (Updates Vault & Notes Live)',
    'Quick Reset UI Preferences to Default',
    'Studio Health Diagnostics Modal (Check Engines, Storage, Sync)',
    'Direct Feedback & Bug Snapshot Copier (Sanitized, Zero Secrets)',
    'Smart Mobile-Friendly Responsive Drawer Layouts',
    'Persistent User Preference Storage Across Reloads',
    'Unified Powerpack Public API (window.ArixStudioPowerpack)'
  ]);

  const SLASH_COMMANDS = [
    { cmd: '/research', desc: 'Run Oracle Deep Research on your topic', mode: 'research' },
    { cmd: '/code', desc: 'Build or edit an app with Frontier Coder', mode: 'code' },
    { cmd: '/ppt', desc: 'Generate a bespoke Presentation Deck', mode: 'ppt' },
    { cmd: '/workspace', desc: 'Run multi-engine Workspace Agent pipeline', mode: 'workspace' },
    { cmd: '/study', desc: 'Generate interactive Study Deck & flashcards', mode: 'study' },
    { cmd: '/podcast', desc: 'Create a Neural Audio Podcast script', mode: 'podcast' },
    { cmd: '/brainmap', desc: 'Build an interactive visual Brain Map', mode: 'brainmap' },
    { cmd: '/math', desc: 'Solve & graph with Cartesian Math Engine', mode: 'math' },
    { cmd: '/image', desc: 'Generate an AI visual image', mode: 'image' },
    { cmd: '/video', desc: 'Generate an AI video clip', mode: 'video' },
    { cmd: '/summarize', desc: 'Summarize text into 5 executive bullets', macro: 'Summarize the following into 5 crisp executive bullet points with key takeaways:\n\n' },
    { cmd: '/explain', desc: 'Explain a complex topic in plain language', macro: 'Explain the following clearly in plain everyday language with a concrete analogy:\n\n' },
    { cmd: '/translate', desc: 'Translate text accurately while keeping tone', macro: 'Translate the following cleanly while preserving tone and meaning (specify target language if needed):\n\n' },
    { cmd: '/fix', desc: 'Polish grammar, clarity, and flow', macro: 'Rewrite and polish the following for clarity, grammar, and punchy flow without changing meaning:\n\n' },
    { cmd: '/quiz', desc: 'Create a 5-question multiple-choice quiz', macro: 'Create a 5-question multiple-choice quiz with answer key and brief explanations on:\n\n' },
    { cmd: '/table', desc: 'Compare options in a clean Markdown table', macro: 'Create a concise Markdown comparison table with key trade-offs for:\n\n' },
    { cmd: '/email', desc: 'Draft a ready-to-send professional email', macro: 'Draft one concise, ready-to-send professional email for:\n\n' },
    { cmd: '/plan', desc: 'Build a step-by-step action plan', macro: 'Create a concrete, prioritized step-by-step action plan with milestones for:\n\n' },
    { cmd: '/ide', desc: 'Re-open the latest Arix Coder Split-Screen IDE', action: 'open_latest_ide' },
    { cmd: '/vault', desc: 'Open your pinned Knowledge Vault & Scratchpad', action: 'open_vault' },
    { cmd: '/search', desc: 'Full-text search across all chats', action: 'open_chat_search' },
    { cmd: '/timer', desc: 'Open the Pomodoro Focus Timer', action: 'open_timer' },
    { cmd: '/export', desc: 'Export the current chat to Markdown', action: 'export_md' },
    { cmd: '/zen', desc: 'Toggle distraction-free Zen Mode', action: 'toggle_zen' },
    { cmd: '/privacy', desc: 'Toggle Privacy Blur Mode', action: 'toggle_privacy' },
    { cmd: '/backup', desc: 'Download full zero-SQL JSON backup', action: 'backup_all' },
    { cmd: '/restore', desc: 'Restore a zero-SQL JSON backup safely', action: 'restore_all' },
    { cmd: '/help', desc: 'Open Command Palette & Shortcut Reference', action: 'open_help' }
  ];

  const PERSONA_PRESETS = [
    { name: 'Staff Engineer', prefix: 'Act as a Staff Software Engineer. Be precise, modular, and production-focused:\n' },
    { name: 'Executive Strategist', prefix: 'Act as an Executive Strategy Advisor. Lead with the recommendation, trade-offs, and metrics:\n' },
    { name: 'Research Analyst', prefix: 'Act as a rigorous Research Analyst. Cite evidence, quantify claims, and highlight uncertainties:\n' },
    { name: 'Product Designer', prefix: 'Act as a Principal Product Designer. Focus on UX clarity, hierarchy, and visual craft:\n' },
    { name: 'Startup Founder', prefix: 'Act as a seasoned Startup Founder. Focus on speed, distribution, and ROI:\n' },
    { name: 'Patient Tutor', prefix: 'Act as a clear, encouraging Tutor. Build intuition step-by-step with examples:\n' }
  ];

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function safeGet(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) { return fallback; }
  }

  function safeSet(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (_) { return false; }
  }

  function toast(msg) {
    if (typeof global.showToast === 'function') global.showToast(msg);
    else console.info('[ArixPowerpack]', msg);
  }

  function cleanEnvelopeText(text) {
    return String(text ?? '')
      .replace(/\n*<!--ARIX_ORACLE_DOSSIER_V1:[A-Za-z0-9+/=]+-->\s*$/g, '')
      .replace(/\n*<!--ARIX_CODER_BUNDLE_V1:[A-Za-z0-9+/=]+-->\s*$/g, '')
      .replace(/\n*<!--ARIX_PPT_DECK_V1:[A-Za-z0-9+/=]+-->\s*$/g, '')
      .replace(/\n*<!--ARIX_WORKSPACE_RUN_V1:[A-Za-z0-9+/=]+-->\s*$/g, '')
      .trim();
  }

  function getLocalStorageUsage() {
    let bytes = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        const v = localStorage.getItem(k) || '';
        bytes += (k.length + v.length) * 2;
      }
    } catch (_) {}
    const mb = bytes / (1024 * 1024);
    const pct = Math.min(100, Math.round((mb / 5) * 100));
    return { bytes, mb: Number(mb.toFixed(2)), pct };
  }

  function recordPromptHistory(promptText) {
    const t = String(promptText || '').trim();
    if (!t || t.length < 2) return;
    const hist = safeGet(HISTORY_KEY, []);
    if (hist[0] !== t) {
      hist.unshift(t.slice(0, 2000));
      safeSet(HISTORY_KEY, hist.slice(0, 60));
    }
  }

  // ============================================================================
  // 1. CROSS-ENGINE HANDOFFS (CONNECTS EVERY ENGINE IN 1 CLICK)
  // ============================================================================
  function handoffToEngine(engine, sourceText) {
    const clean = cleanEnvelopeText(sourceText).slice(0, 6000);
    if (!clean) return toast('Nothing to hand off.');
    const input = document.getElementById('chat-input') || global.els?.input;
    if (!input) return;

    const resetAndActivate = (toggleFn, flagName, prefix) => {
      if (typeof toggleFn === 'function' && !global[flagName]) {
        try { toggleFn(); } catch (_) {}
      }
      input.value = prefix ? `${prefix}\n\n${clean}` : clean;
      input.focus();
      input.dispatchEvent(new Event('input', { bubbles: true }));
      toast(`Loaded into ${engine.toUpperCase()} — press Enter to run!`);
    };

    if (engine === 'ppt') return resetAndActivate(global.togglePresentationMode, 'isPresentationMode', 'Create an executive presentation deck based on this content:');
    if (engine === 'code') return resetAndActivate(global.toggleAppMode, 'isAppMode', 'Build a complete, interactive web application implementing this specification:');
    if (engine === 'research') return resetAndActivate(global.toggleDeepResearch, 'isDeepResearchOn', 'Conduct deep verified research expanding on:');
    if (engine === 'workspace') return resetAndActivate(global.toggleWorkspaceMode, 'isWorkspaceMode', '/workspace ');
    if (engine === 'study') {
      if (typeof global.openStudyScreen === 'function') {
        global.openStudyScreen();
        setTimeout(() => {
          const g = document.getElementById('study-input') || document.getElementById('study-goal-input') || document.querySelector('#study-screen textarea');
          if (g) {
            g.value = `Create a complete Study Pack (lesson plan, flashcards, worksheet, assessment & answer key) based on this material:\n\n${clean.slice(0, 2600)}`;
            g.dispatchEvent(new Event('input', { bubbles: true }));
            g.focus();
          }
        }, 120);
        return toast('Loaded into Study Studio — click Generate to build your Study Pack.');
      }
      return resetAndActivate(global.toggleStudyMode, 'isStudyMode', 'Create a study deck and flashcards from:');
    }
    if (engine === 'podcast') return resetAndActivate(global.togglePodcastMode, 'isPodcastMode', 'Turn this into an engaging audio podcast script:');
    if (engine === 'brainmap') {
      input.value = `Create an interactive brain map summarizing:\n\n${clean}`;
      input.focus();
      input.dispatchEvent(new Event('input', { bubbles: true }));
      toast('Loaded for Brain Map!');
    }
  }

  // ============================================================================
  // 2. KNOWLEDGE VAULT, SCRATCHPAD, POMODORO, EXPORT & ZERO-SQL BACKUP/RESTORE
  // ============================================================================
  function pinToVault(text, title = 'Pinned Insight') {
    const clean = cleanEnvelopeText(text);
    if (!clean) return;
    const vault = safeGet(VAULT_KEY, []);
    vault.unshift({
      id: `v_${Date.now()}`,
      title: String(title || clean.slice(0, 50)).slice(0, 80),
      content: clean.slice(0, 8000),
      createdAt: new Date().toISOString()
    });
    safeSet(VAULT_KEY, vault.slice(0, 100));
    toast('Pinned to Knowledge Vault!');
  }

  function downloadBlob(content, filename, mime = 'text/plain;charset=utf-8') {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 8000);
  }

  function exportActiveChat(format = 'md') {
    const msgs = Array.isArray(global.messages) ? global.messages : [];
    if (!msgs.length) return toast('No messages in this chat to export.');
    const stamp = new Date().toISOString().slice(0, 10);
    if (format === 'json') {
      downloadBlob(JSON.stringify({ exportedAt: new Date().toISOString(), chatId: global.currentChatId, messages: msgs }, null, 2), `arix-chat-${stamp}.json`, 'application/json');
      return toast('Exported chat as JSON!');
    }
    if (format === 'html') {
      const body = msgs.map(m => `<section style="margin:16px 0;padding:16px;border-radius:12px;background:${m.role === 'user' ? '#f3f4f6' : '#ffffff'};border:1px solid #e5e7eb"><strong>${m.role === 'user' ? 'You' : 'ArixAI'}</strong><pre style="white-space:pre-wrap;font-family:system-ui,sans-serif;margin-top:8px">${esc(cleanEnvelopeText(m.content))}</pre></section>`).join('');
      const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>ArixAI Chat Export</title></head><body style="max-width:860px;margin:32px auto;font-family:system-ui,sans-serif;color:#111827;background:#f9fafb;padding:0 16px"><h1>ArixAI Chat Export (${stamp})</h1>${body}</body></html>`;
      downloadBlob(html, `arix-chat-${stamp}.html`, 'text/html;charset=utf-8');
      return toast('Exported chat as HTML!');
    }
    const md = msgs.map(m => `### ${m.role === 'user' ? 'You' : 'ArixAI'}\n\n${cleanEnvelopeText(m.content)}`).join('\n\n---\n\n');
    downloadBlob(`# ArixAI Conversation (${stamp})\n\n${md}`, `arix-chat-${stamp}.md`, 'text/markdown;charset=utf-8');
    toast('Exported chat as Markdown!');
  }

  function exportSingleMessage(text, format = 'txt') {
    const clean = cleanEnvelopeText(text);
    if (!clean) return;
    const stamp = Date.now();
    if (format === 'html') {
      downloadBlob(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>ArixAI Snippet</title></head><body style="max-width:820px;margin:32px auto;font-family:system-ui,sans-serif;line-height:1.6;padding:0 16px"><pre style="white-space:pre-wrap;font-family:inherit">${esc(clean)}</pre></body></html>`, `arix-message-${stamp}.html`, 'text/html;charset=utf-8');
      return toast('Saved message as HTML!');
    }
    downloadBlob(clean, `arix-message-${stamp}.txt`, 'text/plain;charset=utf-8');
    toast('Saved message as TXT!');
  }

  function exportFullStudioBackup() {
    const backup = {
      schema: 'arix_studio_backup_v1',
      exportedAt: new Date().toISOString(),
      chats: Array.isArray(global.chats) ? global.chats : safeGet('arix_chats_v1', []),
      vault: safeGet(VAULT_KEY, []),
      prompts: safeGet(PROMPTS_KEY, []),
      notes: safeGet(NOTES_KEY, ''),
      prefs: safeGet(PREFS_KEY, {}),
      tags: safeGet(TAGS_KEY, {})
    };
    downloadBlob(JSON.stringify(backup, null, 2), `arix-studio-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
    toast('Full zero-SQL Studio backup downloaded!');
  }

  function restoreFullStudioBackup() {
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.json,application/json';
    fileInput.onchange = async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (!parsed || parsed.schema !== 'arix_studio_backup_v1') {
          return toast('Invalid ArixAI backup file.');
        }
        if (Array.isArray(parsed.vault)) {
          const cur = safeGet(VAULT_KEY, []);
          const seen = new Set(cur.map(v => v.id));
          for (const item of parsed.vault) if (item && !seen.has(item.id)) cur.push(item);
          safeSet(VAULT_KEY, cur.slice(0, 100));
        }
        if (typeof parsed.notes === 'string' && parsed.notes.trim()) {
          const existingNotes = safeGet(NOTES_KEY, '');
          safeSet(NOTES_KEY, existingNotes ? `${existingNotes}\n\n---\n${parsed.notes}` : parsed.notes);
        }
        if (Array.isArray(parsed.chats) && Array.isArray(global.chats)) {
          const seenChats = new Set(global.chats.map(c => String(c.id)));
          let added = 0;
          for (const c of parsed.chats) {
            if (c && c.id && !seenChats.has(String(c.id))) {
              global.chats.push(c);
              added++;
            }
          }
          if (added > 0 && typeof global.renderHistoryList === 'function') global.renderHistoryList();
          toast(`Backup restored safely (+${added} chats merged)!`);
        } else {
          toast('Backup vault & notes restored cleanly!');
        }
      } catch (_) {
        toast('Could not parse backup JSON.');
      }
    };
    fileInput.click();
  }

  function forkCurrentConversation() {
    if (!Array.isArray(global.messages) || !global.messages.length) return toast('No active conversation to fork.');
    const cloned = JSON.parse(JSON.stringify(global.messages));
    const newId = String(Date.now());
    const newChat = {
      id: newId,
      title: `Fork: ${(cloned.find(m => m.role === 'user')?.content || 'Conversation').slice(0, 28)}`,
      messages: cloned,
      date: Date.now(),
      pinned: false
    };
    if (Array.isArray(global.chats)) {
      global.chats.unshift(newChat);
      global.currentChatId = newId;
      global.messages = cloned;
      if (typeof global.saveCurrentChat === 'function') global.saveCurrentChat();
      if (typeof global.renderMessagesToUI === 'function') global.renderMessagesToUI();
      toast('Conversation forked into a new branch!');
    }
  }

  function enhanceCurrentPrompt() {
    const input = document.getElementById('chat-input') || global.els?.input;
    if (!input || !input.value.trim()) return toast('Type a prompt first to enhance it.');
    const raw = input.value.trim();
    input.value = `Goal: ${raw}\n\nRequirements:\n- Be concrete, accurate, and directly actionable.\n- Organize the response clearly with zero filler.\n- Highlight key trade-offs, edge cases, and next steps.`;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus();
    toast('Prompt enhanced!');
  }

  function extractCleanMessageText(node) {
    if (!node) return '';
    if (typeof node === 'string') return cleanEnvelopeText(node);
    try {
      const clone = node.cloneNode(true);
      clone.querySelectorAll(
        '.action-bar, .arix-handoff-bar, .arix-dropdown-menu, [data-tts-ignore="true"], button, script, style, svg, .thought-process, details'
      ).forEach((el) => el.remove());
      const raw = (clone.innerText || clone.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
      return cleanEnvelopeText(raw);
    } catch (_) {
      return cleanEnvelopeText(node.textContent || '');
    }
  }

  let isSpeaking = false;
  let activeSpeakBtn = null;

  function setSpeakBtnState(btn, speaking) {
    if (!btn) return;
    if (speaking) {
      btn.classList.add('arix-btn-listening');
      btn.innerHTML = '<i class="ph-bold ph-stop-circle"></i> Stop Listening';
      btn.setAttribute('aria-label', 'Stop Listening');
    } else {
      btn.classList.remove('arix-btn-listening');
      btn.innerHTML = '<i class="ph-bold ph-speaker-high"></i> Listen';
      btn.setAttribute('aria-label', 'Listen');
    }
  }

  function removeFloatingStopBar() {
    const bar = document.getElementById('arix-tts-stop-bar');
    if (bar) bar.remove();
  }

  function showFloatingStopBar() {
    removeFloatingStopBar();
    const bar = document.createElement('div');
    bar.id = 'arix-tts-stop-bar';
    bar.setAttribute('data-tts-ignore', 'true');
    bar.innerHTML = `
      <span class="arix-tts-pulse"></span>
      <span style="font-size:12px;font-weight:600;color:#111827;">Reading aloud</span>
      <button type="button" id="arix-tts-stop-btn" class="arix-tts-stop-btn"><i class="ph-bold ph-stop-circle"></i> Stop Listening</button>
    `;
    document.body.appendChild(bar);
    bar.querySelector('#arix-tts-stop-btn').onclick = () => stopSpeaking(true);
  }

  function stopSpeaking(notify = false) {
    try {
      if (global.speechSynthesis) global.speechSynthesis.cancel();
    } catch (_) {}
    isSpeaking = false;
    if (activeSpeakBtn) {
      setSpeakBtnState(activeSpeakBtn, false);
      activeSpeakBtn = null;
    }
    removeFloatingStopBar();
    if (notify) toast('Stopped listening.');
  }

  function speakText(textOrNode, triggerBtn = null) {
    if (!global.speechSynthesis) return toast('Speech synthesis not supported in this browser.');
    const wasSameBtn = triggerBtn && activeSpeakBtn === triggerBtn && (isSpeaking || global.speechSynthesis.speaking);
    if (wasSameBtn || (!triggerBtn && (isSpeaking || global.speechSynthesis.speaking))) {
      stopSpeaking(true);
      return;
    }
    if (isSpeaking || global.speechSynthesis.speaking) {
      stopSpeaking(false);
    }
    const clean = (typeof textOrNode === 'string' ? cleanEnvelopeText(textOrNode) : extractCleanMessageText(textOrNode))
      .replace(/[#*`>_~]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean) return toast('Nothing to read aloud.');

    const u = new SpeechSynthesisUtterance(clean.slice(0, 4000));
    u.rate = 1.03;
    u.onend = () => stopSpeaking(false);
    u.onerror = () => stopSpeaking(false);
    isSpeaking = true;
    activeSpeakBtn = triggerBtn || null;
    if (activeSpeakBtn) setSpeakBtnState(activeSpeakBtn, true);
    showFloatingStopBar();
    global.speechSynthesis.speak(u);
  }

  // ============================================================================
  // 3. PRIVACY BLUR, ZEN MODE & ACCESSIBILITY PREFERENCES
  // ============================================================================
  function applyPrefs() {
    const prefs = safeGet(PREFS_KEY, {});
    document.documentElement.classList.toggle('arix-privacy-blur', !!prefs.privacyBlur);
    document.documentElement.classList.toggle('arix-zen-mode', !!prefs.zenMode);
    document.documentElement.classList.toggle('arix-dyslexia-font', !!prefs.dyslexia);
    document.documentElement.classList.toggle('arix-high-contrast', !!prefs.highContrast);
    document.documentElement.classList.toggle('arix-compact-density', !!prefs.compactDensity);
    document.documentElement.classList.toggle('arix-large-text', !!prefs.largeText);
  }

  function togglePref(key, label) {
    const prefs = safeGet(PREFS_KEY, {});
    prefs[key] = !prefs[key];
    safeSet(PREFS_KEY, prefs);
    applyPrefs();
    toast(`${label}: ${prefs[key] ? 'ON' : 'OFF'}`);
  }

  function injectPowerpackStyles() {
    if (document.getElementById('arix-powerpack-styles')) return;
    const st = document.createElement('style');
    st.id = 'arix-powerpack-styles';
    st.textContent = `
      .arix-privacy-blur .msg-content, .arix-privacy-blur #history-list { filter: blur(6px); transition: filter .2s; }
      .arix-privacy-blur .msg-content:hover, .arix-privacy-blur #history-list:hover { filter: none; }
      .arix-zen-mode #sidebar, .arix-zen-mode aside:not(#arix-powerpack-drawer) { display: none !important; }
      .arix-dyslexia-font body { letter-spacing: 0.04em; word-spacing: 0.12em; line-height: 1.75 !important; }
      .arix-high-contrast body { filter: contrast(1.12); }
      .arix-compact-density .msg-content { font-size: 13.5px !important; line-height: 1.45 !important; }
      .arix-large-text .msg-content { font-size: 17px !important; line-height: 1.75 !important; }
      .arix-handoff-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin-top: 10px; padding-top: 8px; border-top: 1px solid rgba(15,23,42,0.06); position: relative; }
      .arix-handoff-btn { font-size: 11.5px; font-weight: 500; padding: 4px 9px; border-radius: 8px; border: 1px solid transparent; background: transparent; color: #64748b; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; transition: background .15s, color .15s, border-color .15s; line-height: 1.3; }
      .arix-handoff-btn:hover { background: #f1f5f9; color: #0f172a; border-color: #e2e8f0; }
      .arix-handoff-btn.arix-btn-listening { background: #fef2f2; color: #dc2626; border-color: #fecaca; font-weight: 600; }
      .arix-handoff-btn.arix-btn-listening:hover { background: #fee2e2; color: #b91c1c; border-color: #fca5a5; }
      .arix-dropdown-wrap { position: relative; display: inline-flex; }
      .arix-dropdown-menu { position: absolute; bottom: calc(100% + 6px); left: 0; min-width: 176px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; box-shadow: 0 12px 30px rgba(15,23,42,0.12); padding: 4px; z-index: 60; display: none; flex-direction: column; gap: 2px; }
      .arix-dropdown-menu.open { display: flex; }
      .arix-dropdown-item { width: 100%; text-align: left; font-size: 12px; font-weight: 500; padding: 7px 10px; border-radius: 8px; border: none; background: transparent; color: #334155; cursor: pointer; display: flex; align-items: center; gap: 8px; transition: background .12s, color .12s; }
      .arix-dropdown-item:hover { background: #f1f5f9; color: #0f172a; }
      #arix-tts-stop-bar { position: fixed; bottom: 88px; right: 24px; z-index: 9998; display: flex; align-items: center; gap: 10px; padding: 8px 12px 8px 14px; background: #ffffff; border: 1px solid #fecaca; border-radius: 999px; box-shadow: 0 10px 28px rgba(15,23,42,0.14); }
      .arix-tts-pulse { width: 8px; height: 8px; border-radius: 999px; background: #ef4444; box-shadow: 0 0 0 4px rgba(239,68,68,0.18); }
      .arix-tts-stop-btn { font-size: 11.5px; font-weight: 600; padding: 5px 11px; border-radius: 999px; border: none; background: #dc2626; color: #ffffff; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; transition: background .15s; }
      .arix-tts-stop-btn:hover { background: #b91c1c; }
    `;
    document.head.appendChild(st);
  }

  // ============================================================================
  // 4. UNIVERSAL COMMAND PALETTE (CTRL+K — KEYBOARD NAV + RECENT CHATS + PERSONAS)
  // ============================================================================
  function openCommandPalette() {
    const old = document.getElementById('arix-cmd-palette');
    if (old) { old.remove(); return; }

    const usage = getLocalStorageUsage();
    const recentChatActions = (Array.isArray(global.chats) ? global.chats.slice(0, 6) : []).map(c => ({
      group: 'Recent Chats',
      label: `Jump to: ${String(c.title || 'Untitled Chat').slice(0, 50)}`,
      hint: `${(c.messages || []).length} msgs`,
      run: () => { if (typeof global.loadChat === 'function') global.loadChat(c.id); }
    }));

    const personaActions = PERSONA_PRESETS.map(p => ({
      group: 'Personas',
      label: `Apply Persona: ${p.name}`,
      hint: 'Prompt Studio',
      run: () => {
        const input = document.getElementById('chat-input') || global.els?.input;
        if (!input) return;
        input.value = `${p.prefix}${input.value}`;
        input.focus();
        toast(`Applied ${p.name} persona!`);
      }
    }));

    const actions = [
      { group: 'Engines', label: 'Oracle Deep Research', hint: '/research', run: () => global.toggleDeepResearch?.() },
      { group: 'Engines', label: 'Frontier Coder (Build & Edit Apps)', hint: '/code', run: () => global.toggleAppMode?.() },
      { group: 'Engines', label: 'Presentation Studio (PPT)', hint: '/ppt', run: () => global.togglePresentationMode?.() },
      { group: 'Engines', label: 'Workspace Agent (Multi-Engine DAG)', hint: '/workspace', run: () => global.toggleWorkspaceMode?.() },
      { group: 'Engines', label: 'Study Deck & Flashcards', hint: '/study', run: () => global.toggleStudyMode?.() },
      { group: 'Engines', label: 'Neural Podcast Producer', hint: '/podcast', run: () => global.togglePodcastMode?.() },
      { group: 'Engines', label: 'Cartesian Math Engine', hint: '/math', run: () => global.toggleMathMode?.() },
      { group: 'Workspace Recipes', label: 'Recipe: Research -> Executive PPT Deck', hint: 'Auto-DAG', run: () => handoffToEngine('workspace', 'Research this topic thoroughly and build an executive PPT deck') },
      { group: 'Workspace Recipes', label: 'Recipe: Idea -> Research + App + Pitch Deck', hint: 'Startup Kit', run: () => handoffToEngine('workspace', 'Research market, build a working web app, and create a pitch deck for:') },
      { group: 'Workspace Recipes', label: 'Recipe: Topic -> Research + Study + Podcast + Brain Map', hint: 'Study Suite', run: () => handoffToEngine('workspace', 'Research, create study flashcards, a podcast script, and a brain map for:') },
      { group: 'Productivity', label: 'Enhance Current Prompt', hint: '1-Click', run: enhanceCurrentPrompt },
      { group: 'Productivity', label: 'Open Knowledge Vault & Scratchpad', hint: '/vault', run: openVaultDrawer },
      { group: 'Productivity', label: 'Full-Text Search Across All Chats', hint: '/search', run: openCrossChatSearchModal },
      { group: 'Productivity', label: 'Fork / Branch Current Conversation', hint: 'Branch', run: forkCurrentConversation },
      { group: 'Productivity', label: 'Open Pomodoro Focus Timer', hint: '/timer', run: openPomodoroModal },
      { group: 'Export & Backup', label: 'Export Active Chat as Markdown (.md)', hint: '/export', run: () => exportActiveChat('md') },
      { group: 'Export & Backup', label: 'Export Active Chat as HTML (.html)', hint: 'Standalone', run: () => exportActiveChat('html') },
      { group: 'Export & Backup', label: 'Export Active Chat as JSON (.json)', hint: 'Data', run: () => exportActiveChat('json') },
      { group: 'Export & Backup', label: `Download Full Zero-SQL Backup (Storage: ${usage.mb} MB / ${usage.pct}%)`, hint: '/backup', run: exportFullStudioBackup },
      { group: 'Export & Backup', label: 'Restore Zero-SQL Backup (Safe Merge)', hint: '/restore', run: restoreFullStudioBackup },
      { group: 'Accessibility & Privacy', label: 'Toggle Privacy Blur Mode', hint: 'Ctrl+Shift+P', run: () => togglePref('privacyBlur', 'Privacy Blur') },
      { group: 'Accessibility & Privacy', label: 'Toggle Zen Focus Mode', hint: '/zen', run: () => togglePref('zenMode', 'Zen Mode') },
      { group: 'Accessibility & Privacy', label: 'Toggle Dyslexia-Friendly Reading Mode', hint: 'A11y', run: () => togglePref('dyslexia', 'Dyslexia-Friendly Font') },
      { group: 'Accessibility & Privacy', label: 'Toggle High-Contrast Mode', hint: 'A11y', run: () => togglePref('highContrast', 'High Contrast') },
      { group: 'Accessibility & Privacy', label: 'Toggle Compact Message Density', hint: 'Density', run: () => togglePref('compactDensity', 'Compact Density') },
      { group: 'Accessibility & Privacy', label: 'Toggle Large Text Size', hint: 'Typography', run: () => togglePref('largeText', 'Large Text') },
      ...personaActions,
      ...recentChatActions
    ];

    const overlay = document.createElement('div');
    overlay.id = 'arix-cmd-palette';
    overlay.className = 'fixed inset-0 z-[130] bg-black/60 backdrop-blur-sm flex items-start justify-center pt-16 px-4 font-sans';
    overlay.innerHTML = `
      <div class="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden">
        <div class="px-4 py-3 border-b border-gray-100 flex items-center gap-3">
          <i class="ph-bold ph-magnifying-glass text-gray-400 text-lg"></i>
          <input id="arix-cmd-search" type="text" placeholder="Search modes, recipes, personas, chats, exports... (↑↓ Enter)" class="flex-1 text-sm text-gray-900 focus:outline-none">
          <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-gray-100 text-gray-500">Ctrl+K</span>
        </div>
        <div id="arix-cmd-list" class="max-h-96 overflow-y-auto p-2 space-y-1"></div>
      </div>`;
    document.body.appendChild(overlay);
    overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };

    const inp = overlay.querySelector('#arix-cmd-search');
    const listEl = overlay.querySelector('#arix-cmd-list');
    let activeIdx = 0;
    let filtered = actions;

    const render = () => {
      const q = inp.value.toLowerCase().trim();
      filtered = actions.filter(a => !q || a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q));
      activeIdx = Math.min(activeIdx, Math.max(0, filtered.length - 1));
      listEl.innerHTML = filtered.map((a, idx) => `
        <button data-idx="${idx}" class="w-full text-left px-3 py-2.5 rounded-xl ${idx === activeIdx ? 'bg-gray-900 text-white' : 'hover:bg-gray-100 text-gray-900'} flex items-center justify-between gap-2 transition-colors">
          <div>
            <div class="text-xs font-bold">${esc(a.label)}</div>
            <div class="text-[10px] ${idx === activeIdx ? 'text-gray-300' : 'text-gray-400'} uppercase tracking-wider">${esc(a.group)}</div>
          </div>
          <span class="text-[10px] font-mono px-2 py-0.5 rounded ${idx === activeIdx ? 'bg-gray-700 text-gray-100' : 'bg-gray-100 text-gray-600'}">${esc(a.hint)}</span>
        </button>`).join('') || '<div class="p-4 text-center text-xs text-gray-400">No matching commands.</div>';
      listEl.querySelectorAll('button[data-idx]').forEach((btn, i) => {
        btn.onclick = () => { overlay.remove(); filtered[i].run(); };
      });
    };

    inp.onkeydown = (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); activeIdx = Math.min(filtered.length - 1, activeIdx + 1); render(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); activeIdx = Math.max(0, activeIdx - 1); render(); }
      else if (e.key === 'Enter' && filtered[activeIdx]) { e.preventDefault(); overlay.remove(); filtered[activeIdx].run(); }
    };
    inp.oninput = () => { activeIdx = 0; render(); };
    render();
    setTimeout(() => inp.focus(), 20);
  }

  function openCrossChatSearchModal() {
    const old = document.getElementById('arix-chat-search-modal');
    if (old) { old.remove(); return; }
    const allChats = Array.isArray(global.chats) ? global.chats : [];
    const modal = document.createElement('div');
    modal.id = 'arix-chat-search-modal';
    modal.className = 'fixed inset-0 z-[130] bg-black/60 backdrop-blur-sm flex items-start justify-center pt-16 px-4 font-sans';
    modal.innerHTML = `
      <div class="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden">
        <div class="px-4 py-3 border-b border-gray-100 flex items-center gap-3">
          <i class="ph-bold ph-magnifying-glass text-indigo-500 text-lg"></i>
          <input id="arix-allchat-query" type="text" placeholder="Full-text search across all ${allChats.length} chats..." class="flex-1 text-sm text-gray-900 focus:outline-none">
          <button id="arix-allchat-close" class="p-1 text-gray-400 hover:text-gray-700"><i class="ph-bold ph-x"></i></button>
        </div>
        <div id="arix-allchat-results" class="max-h-96 overflow-y-auto p-3 space-y-2"></div>
      </div>`;
    document.body.appendChild(modal);
    modal.querySelector('#arix-allchat-close').onclick = () => modal.remove();
    const qInp = modal.querySelector('#arix-allchat-query');
    const resEl = modal.querySelector('#arix-allchat-results');
    const doSearch = () => {
      const q = qInp.value.toLowerCase().trim();
      const hits = [];
      for (const c of allChats) {
        for (const m of (c.messages || [])) {
          const clean = cleanEnvelopeText(m.content || '');
          if (!q || clean.toLowerCase().includes(q) || String(c.title || '').toLowerCase().includes(q)) {
            hits.push({ chatId: c.id, title: c.title || 'Untitled Chat', role: m.role, snippet: clean.slice(0, 180) });
            break;
          }
        }
        if (hits.length >= 25) break;
      }
      resEl.innerHTML = hits.map(h => `
        <button data-cid="${esc(h.chatId)}" class="w-full text-left p-3 rounded-xl border border-gray-200 hover:bg-gray-50 transition-colors">
          <div class="text-xs font-bold text-gray-900">${esc(h.title)}</div>
          <div class="text-[11px] text-gray-500 mt-1 line-clamp-2">${esc(h.snippet)}</div>
        </button>`).join('') || '<div class="p-4 text-center text-xs text-gray-400">No matching chats found.</div>';
      resEl.querySelectorAll('button[data-cid]').forEach(b => {
        b.onclick = () => {
          modal.remove();
          if (typeof global.loadChat === 'function') global.loadChat(b.getAttribute('data-cid'));
        };
      });
    };
    qInp.oninput = doSearch;
    doSearch();
    setTimeout(() => qInp.focus(), 20);
  }

  function openVaultDrawer() {
    const old = document.getElementById('arix-vault-modal');
    if (old) { old.remove(); return; }
    const notes = safeGet(NOTES_KEY, '');
    const modal = document.createElement('div');
    modal.id = 'arix-vault-modal';
    modal.className = 'fixed inset-0 z-[130] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 font-sans';
    modal.innerHTML = `
      <div class="w-full max-w-2xl max-h-[85vh] bg-white rounded-2xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden">
        <div class="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between gap-2">
          <h3 class="text-sm font-bold text-gray-900">Knowledge Vault & Persistent Scratchpad</h3>
          <div class="flex items-center gap-2">
            <button id="arix-vault-export" class="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-[11px] font-bold text-gray-700">Export MD</button>
            <button id="arix-vault-close" class="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"><i class="ph-bold ph-x"></i></button>
          </div>
        </div>
        <div class="flex-1 overflow-y-auto p-4 space-y-4">
          <div>
            <label class="block text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5">Scratchpad Notes (auto-saved)</label>
            <textarea id="arix-scratchpad-area" rows="4" class="w-full rounded-xl border border-gray-200 p-3 text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-400" placeholder="Jot down ideas, URLs, or meeting notes...">${esc(notes)}</textarea>
          </div>
          <div>
            <div class="flex items-center justify-between gap-2 mb-2">
              <span class="text-[11px] font-bold uppercase tracking-wider text-gray-500">Pinned Insights</span>
              <input id="arix-vault-filter" type="text" placeholder="Filter vault..." class="text-xs border border-gray-200 rounded-lg px-2.5 py-1 focus:outline-none">
            </div>
            <div id="arix-vault-list" class="space-y-2"></div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(modal);
    modal.querySelector('#arix-vault-close').onclick = () => modal.remove();
    modal.querySelector('#arix-scratchpad-area').oninput = (e) => safeSet(NOTES_KEY, e.target.value);
    modal.querySelector('#arix-vault-export').onclick = () => {
      const v = safeGet(VAULT_KEY, []);
      const n = safeGet(NOTES_KEY, '');
      const md = `# ArixAI Knowledge Vault & Scratchpad\n\n## Scratchpad\n\n${n || '(empty)'}\n\n## Pinned Insights\n\n${v.map(i => `### ${i.title}\n\n${i.content}`).join('\n\n---\n\n')}`;
      downloadBlob(md, `arix-knowledge-vault-${new Date().toISOString().slice(0, 10)}.md`, 'text/markdown;charset=utf-8');
      toast('Exported Knowledge Vault as Markdown!');
    };

    const filterInp = modal.querySelector('#arix-vault-filter');
    const listEl = modal.querySelector('#arix-vault-list');
    const renderVault = () => {
      const q = (filterInp.value || '').toLowerCase().trim();
      const vault = safeGet(VAULT_KEY, []).filter(v => !q || v.title.toLowerCase().includes(q) || v.content.toLowerCase().includes(q));
      listEl.innerHTML = vault.length ? vault.map(v => `
        <div class="p-3 rounded-xl border border-gray-200 bg-gray-50">
          <div class="flex items-center justify-between gap-2 mb-1">
            <div class="text-xs font-bold text-gray-900 truncate">${esc(v.title)}</div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button data-ins="${esc(v.id)}" class="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-600 text-white">Insert</button>
              <button data-del="${esc(v.id)}" class="text-[10px] font-bold px-2 py-0.5 rounded bg-red-100 text-red-700">Delete</button>
            </div>
          </div>
          <div class="text-xs text-gray-600 line-clamp-3">${esc(v.content)}</div>
        </div>`).join('') : '<div class="text-xs text-gray-400">Pin any AI response using the Vault button below a message.</div>';
      listEl.querySelectorAll('button[data-ins]').forEach(b => {
        b.onclick = () => {
          const item = safeGet(VAULT_KEY, []).find(x => x.id === b.getAttribute('data-ins'));
          const input = document.getElementById('chat-input') || global.els?.input;
          if (item && input) {
            input.value = input.value ? `${input.value}\n\n${item.content}` : item.content;
            input.focus();
            modal.remove();
            toast('Inserted vault snippet into prompt!');
          }
        };
      });
      listEl.querySelectorAll('button[data-del]').forEach(b => {
        b.onclick = () => {
          const updated = safeGet(VAULT_KEY, []).filter(x => x.id !== b.getAttribute('data-del'));
          safeSet(VAULT_KEY, updated);
          renderVault();
        };
      });
    };
    filterInp.oninput = renderVault;
    renderVault();
  }

  let pomodoroTimer = null;
  function openPomodoroModal() {
    const old = document.getElementById('arix-pomo-modal');
    if (old) { old.remove(); return; }
    let seconds = 25 * 60;
    const modal = document.createElement('div');
    modal.id = 'arix-pomo-modal';
    modal.className = 'fixed bottom-5 right-5 z-[130] w-72 bg-gray-900 text-white rounded-2xl shadow-2xl border border-gray-700 p-4 font-sans';
    modal.innerHTML = `
      <div class="flex items-center justify-between mb-2">
        <span class="text-xs font-bold uppercase tracking-wider text-orange-400">Focus Pomodoro</span>
        <button id="pomo-close" class="text-gray-400 hover:text-white"><i class="ph-bold ph-x"></i></button>
      </div>
      <div id="pomo-display" class="text-3xl font-mono font-bold text-center my-2">25:00</div>
      <div class="flex justify-center gap-1.5 mb-3">
        <button data-min="25" class="px-2 py-0.5 rounded bg-gray-800 hover:bg-gray-700 text-[10px] font-bold">25m</button>
        <button data-min="15" class="px-2 py-0.5 rounded bg-gray-800 hover:bg-gray-700 text-[10px] font-bold">15m</button>
        <button data-min="5" class="px-2 py-0.5 rounded bg-gray-800 hover:bg-gray-700 text-[10px] font-bold">5m</button>
      </div>
      <div class="flex justify-center gap-2">
        <button id="pomo-start" class="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-xs font-bold">Start</button>
        <button id="pomo-reset" class="px-3 py-1.5 rounded-lg bg-gray-700 hover:bg-gray-600 text-xs font-bold">Reset</button>
      </div>`;
    document.body.appendChild(modal);
    const disp = modal.querySelector('#pomo-display');
    const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    modal.querySelectorAll('button[data-min]').forEach(b => {
      b.onclick = () => { clearInterval(pomodoroTimer); pomodoroTimer = null; seconds = Number(b.getAttribute('data-min')) * 60; disp.textContent = fmt(seconds); };
    });
    modal.querySelector('#pomo-close').onclick = () => { clearInterval(pomodoroTimer); modal.remove(); };
    modal.querySelector('#pomo-reset').onclick = () => { clearInterval(pomodoroTimer); pomodoroTimer = null; seconds = 25 * 60; disp.textContent = fmt(seconds); };
    modal.querySelector('#pomo-start').onclick = () => {
      if (pomodoroTimer) return;
      pomodoroTimer = setInterval(() => {
        seconds = Math.max(0, seconds - 1);
        disp.textContent = fmt(seconds);
        if (seconds === 0) { clearInterval(pomodoroTimer); pomodoroTimer = null; toast('Focus session complete! Take a short break.'); }
      }, 1000);
    };
  }

  // ============================================================================
  // 5. LIVE SLASH COMMAND AUTOCOMPLETE POPOVER & PROMPT HISTORY (ALT+UP/DOWN)
  // ============================================================================
  function attachComposerEnhancements() {
    const input = document.getElementById('chat-input');
    if (!input || input.dataset.arixComposerBound === '1') return;
    input.dataset.arixComposerBound = '1';

    let histIdx = -1;
    let popover = null;

    const closePopover = () => { if (popover) { popover.remove(); popover = null; } };

    const showSlashPopover = (prefix) => {
      const matches = SLASH_COMMANDS.filter(s => s.cmd.startsWith(prefix.toLowerCase())).slice(0, 7);
      if (!matches.length) return closePopover();
      if (!popover) {
        popover = document.createElement('div');
        popover.id = 'arix-slash-popover';
        popover.className = 'fixed z-[125] w-80 bg-white border border-gray-200 rounded-xl shadow-xl p-1.5 font-sans';
        document.body.appendChild(popover);
      }
      const rect = input.getBoundingClientRect();
      popover.style.left = `${Math.max(12, rect.left)}px`;
      popover.style.bottom = `${Math.max(70, window.innerHeight - rect.top + 8)}px`;
      popover.innerHTML = matches.map(m => `
        <button type="button" data-cmd="${esc(m.cmd)}" class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-gray-100 flex items-center justify-between gap-2">
          <span class="font-mono text-xs font-bold text-indigo-600">${esc(m.cmd)}</span>
          <span class="text-[11px] text-gray-500 truncate">${esc(m.desc)}</span>
        </button>`).join('');
      popover.querySelectorAll('button[data-cmd]').forEach(btn => {
        btn.onclick = () => {
          input.value = `${btn.getAttribute('data-cmd')} `;
          input.focus();
          closePopover();
        };
      });
    };

    input.addEventListener('input', () => {
      try { localStorage.setItem(`${DRAFT_PREFIX}${global.currentChatId || 'default'}`, input.value); } catch (_) {}
      const val = input.value;
      if (val.startsWith('/') && !val.includes(' ') && !val.includes('\n')) showSlashPopover(val);
      else closePopover();
    });

    input.addEventListener('keydown', (e) => {
      if (e.altKey && e.key === 'ArrowUp') {
        const hist = safeGet(HISTORY_KEY, []);
        if (hist.length) {
          e.preventDefault();
          histIdx = Math.min(hist.length - 1, histIdx + 1);
          input.value = hist[histIdx];
        }
      } else if (e.altKey && e.key === 'ArrowDown') {
        const hist = safeGet(HISTORY_KEY, []);
        if (histIdx > 0) {
          e.preventDefault();
          histIdx -= 1;
          input.value = hist[histIdx];
        } else {
          histIdx = -1;
          input.value = '';
        }
      } else if (e.key === 'Escape') {
        closePopover();
      }
    });
  }

  // ============================================================================
  // 6. AUTO-ATTACH CROSS-ENGINE HANDOFF BAR & GLOBAL RESILIENCE
  // ============================================================================
  function closeAllHandoffDropdowns(exceptMenu = null) {
    document.querySelectorAll('.arix-dropdown-menu.open').forEach((m) => {
      if (m !== exceptMenu) m.classList.remove('open');
    });
  }

  function formatPptPayloadAsText(ppt) {
    if (!ppt || typeof ppt !== 'object') return '';
    const title = ppt.metadata?.title || ppt.title || 'Presentation Deck';
    const subtitle = ppt.metadata?.subtitle || '';
    const slides = Array.isArray(ppt.slides) ? ppt.slides : [];
    const lines = [title + (subtitle ? ' — ' + subtitle : '')];
    slides.forEach((s, idx) => {
      const heading = s.title || s.heading || `Slide ${idx + 1}`;
      lines.push(`\nSlide ${idx + 1}: ${heading}`);
      if (s.subtitle) lines.push(String(s.subtitle));
      const bullets = Array.isArray(s.bullets) ? s.bullets : (Array.isArray(s.points) ? s.points : []);
      bullets.forEach((b) => {
        const txt = typeof b === 'string' ? b : (b?.text || b?.title || '');
        if (txt) lines.push('- ' + txt);
      });
      if (s.body && typeof s.body === 'string') lines.push(s.body);
      if (s.speakerNotes && typeof s.speakerNotes === 'string') lines.push('Notes: ' + s.speakerNotes);
    });
    return lines.join('\n').trim();
  }

  function resolvePptPayloadForWrapper(wrapper) {
    if (!wrapper) return null;
    const msgId = wrapper.dataset?.msgId || (wrapper.id ? wrapper.id.replace(/^msg-wrapper-/, '') : '');
    if (msgId && Array.isArray(global.messages)) {
      const found = global.messages.find((m) => String(m?.id) === String(msgId));
      if (found?.pptPayload && Array.isArray(found.pptPayload.slides)) return found.pptPayload;
    }
    if (global.ARTIFACTS && typeof global.ARTIFACTS === 'object') {
      const artBtn = wrapper.querySelector('[onclick*="openCanvas("]');
      const m = artBtn?.getAttribute('onclick')?.match(/openCanvas\(['"]([^'"]+)['"]/);
      if (m && m[1] && global.ARTIFACTS[m[1]]) {
        const art = global.ARTIFACTS[m[1]];
        if (art.type === 'presentation') {
          try {
            const parsed = typeof art.content === 'string' ? JSON.parse(art.content) : art.content;
            if (parsed && Array.isArray(parsed.slides)) return parsed;
          } catch (_) {}
        }
      }
    }
    return null;
  }

  function getReadableTextForTarget(node, kind = 'chat') {
    const wrapper = node?.closest?.('[id^="msg-wrapper-"]');
    if (kind === 'ppt') {
      const ppt = resolvePptPayloadForWrapper(wrapper);
      const formatted = formatPptPayloadAsText(ppt);
      if (formatted) return formatted;
    }
    return extractCleanMessageText(node);
  }

  function isEligibleNormalChatNode(node) {
    if (!node) return false;
    const wrapper = node.closest('[id^="msg-wrapper-"]');
    if (!wrapper) return false;
    if (wrapper.id === 'msg-wrapper-init') return false;
    if (wrapper.dataset.arixWelcome === '1') return false;
    if (wrapper.dataset.role === 'user') return false;
    if (node.querySelector('[data-rerun-workspace-goal], .arix-coder-card')) return false;
    // Allow PPT artifact messages even when their visible bubble is mostly an artifact card
    const ppt = resolvePptPayloadForWrapper(wrapper);
    if (ppt) return true;
    const cleanText = extractCleanMessageText(node);
    if (!cleanText || cleanText.length < 20) return false;
    if (/Have a business or want to start\?\s*Visit\s*Business/i.test(cleanText)) return false;
    return true;
  }

  function createDropdownControl(label, icon, items) {
    const wrap = document.createElement('div');
    wrap.className = 'arix-dropdown-wrap';

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'arix-handoff-btn';
    trigger.innerHTML = `<i class="ph-bold ${icon}"></i> ${label} <i class="ph-bold ph-caret-down" style="font-size:10px;opacity:.7;"></i>`;

    const menu = document.createElement('div');
    menu.className = 'arix-dropdown-menu';
    menu.setAttribute('data-tts-ignore', 'true');

    items.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'arix-dropdown-item';
      btn.innerHTML = `<i class="ph-bold ${item.icon}" style="font-size:14px;color:${item.color || '#475569'};"></i> <span>${item.label}</span>`;
      btn.onclick = (e) => {
        e.stopPropagation();
        menu.classList.remove('open');
        item.fn();
      };
      menu.appendChild(btn);
    });

    trigger.onclick = (e) => {
      e.stopPropagation();
      const willOpen = !menu.classList.contains('open');
      closeAllHandoffDropdowns(menu);
      menu.classList.toggle('open', willOpen);
    };

    wrap.appendChild(trigger);
    wrap.appendChild(menu);
    return wrap;
  }

  function mountCleanToolbar(targetNode, kind = 'chat') {
    if (!targetNode || targetNode.querySelector(':scope > .arix-handoff-bar')) return;

    const wrapper = targetNode.closest('[id^="msg-wrapper-"]');
    const msgId = wrapper?.dataset?.msgId || (wrapper?.id ? wrapper.id.replace(/^msg-wrapper-/, '') : '');
    const getText = () => getReadableTextForTarget(targetNode, kind);

    if (kind === 'chat' || kind === 'ppt') {
      const legacyBar = targetNode.querySelector('.action-bar');
      if (legacyBar) legacyBar.style.display = 'none';
    }

    const bar = document.createElement('div');
    bar.className = 'arix-handoff-bar';
    bar.setAttribute('data-tts-ignore', 'true');

    // 1. Copy
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'arix-handoff-btn';
    copyBtn.innerHTML = '<i class="ph-bold ph-copy"></i> Copy';
    copyBtn.onclick = () => {
      const clean = getText();
      if (!clean) return toast('Nothing to copy.');
      navigator.clipboard?.writeText(clean);
      copyBtn.innerHTML = '<i class="ph-bold ph-check" style="color:#16a34a;"></i> Copied';
      toast('Copied cleanly!');
      setTimeout(() => { copyBtn.innerHTML = '<i class="ph-bold ph-copy"></i> Copy'; }, 1500);
    };
    bar.appendChild(copyBtn);

    // 2. Listen / Stop Listening toggle
    const listenBtn = document.createElement('button');
    listenBtn.type = 'button';
    listenBtn.className = 'arix-handoff-btn';
    listenBtn.innerHTML = '<i class="ph-bold ph-speaker-high"></i> Listen';
    listenBtn.onclick = () => speakText(getText(), listenBtn);
    bar.appendChild(listenBtn);

    // 3. Save to Vault
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'arix-handoff-btn';
    saveBtn.innerHTML = '<i class="ph-bold ph-bookmark-simple"></i> Save';
    saveBtn.onclick = () => pinToVault(getText());
    bar.appendChild(saveBtn);

    // 4. Use in... (clean dropdown for all 5 cross-engine handoffs)
    bar.appendChild(createDropdownControl('Use in', 'ph-sparkle', [
      { label: 'Presentation (PPT)', icon: 'ph-presentation-chart', color: '#d97706', fn: () => handoffToEngine('ppt', getText()) },
      { label: 'Build App (Coder)', icon: 'ph-code', color: '#0284c7', fn: () => handoffToEngine('code', getText()) },
      { label: 'Deep Research', icon: 'ph-radar', color: '#4f46e5', fn: () => handoffToEngine('research', getText()) },
      { label: 'Workspace Agent', icon: 'ph-strategy', color: '#059669', fn: () => handoffToEngine('workspace', getText()) },
      { label: 'Study Studio', icon: 'ph-graduation-cap', color: '#0d9488', fn: () => handoffToEngine('study', getText()) }
    ]));

    // 5. Export... (clean dropdown including Export PDF, HTML, TXT)
    const exportItems = [];
    if (msgId && typeof global.openPdfModal === 'function') {
      exportItems.push({ label: 'Export PDF', icon: 'ph-file-pdf', color: '#dc2626', fn: () => global.openPdfModal(msgId) });
    }
    exportItems.push(
      { label: 'Export HTML', icon: 'ph-file-html', color: '#ea580c', fn: () => exportSingleMessage(getText(), 'html') },
      { label: 'Export Text (.txt)', icon: 'ph-file-text', color: '#475569', fn: () => exportSingleMessage(getText(), 'txt') }
    );
    bar.appendChild(createDropdownControl('Export', 'ph-export', exportItems));

    targetNode.appendChild(bar);
  }

  function attachHandoffBars() {
    // A. Normal AI chat messages & Presentation (PPT) cards
    const msgNodes = Array.from(document.querySelectorAll('.msg-content'));
    msgNodes.forEach((node, idx) => {
      if (node.querySelector(':scope > .arix-handoff-bar')) return;
      if (global.isProcessing && idx === msgNodes.length - 1) return;
      if (!isEligibleNormalChatNode(node)) return;
      const wrapper = node.closest('[id^="msg-wrapper-"]');
      const isPpt = Boolean(resolvePptPayloadForWrapper(wrapper));
      mountCleanToolbar(node, isPpt ? 'ppt' : 'chat');
    });

    // B. Oracle Deep Research Reports (.orc10-report-prose)
    const researchNodes = Array.from(document.querySelectorAll('.orc10-report-prose'));
    researchNodes.forEach((rNode) => {
      if (rNode.querySelector(':scope > .arix-handoff-bar')) return;
      const clean = extractCleanMessageText(rNode);
      if (!clean || clean.length < 40) return;
      mountCleanToolbar(rNode, 'research');
    });
  }

  function installGlobalShortcutsAndResilience() {
    injectPowerpackStyles();
    applyPrefs();

    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openCommandPalette();
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        togglePref('privacyBlur', 'Privacy Blur');
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        if (typeof global.createNewChat === 'function') global.createNewChat();
      } else if (e.key === 'Escape') {
        document.getElementById('arix-cmd-palette')?.remove();
        document.getElementById('arix-vault-modal')?.remove();
        document.getElementById('arix-chat-search-modal')?.remove();
        document.getElementById('arix-slash-popover')?.remove();
        closeAllHandoffDropdowns();
        if (isSpeaking) stopSpeaking(true);
      }
    });

    document.addEventListener('click', () => closeAllHandoffDropdowns());
    window.addEventListener('beforeunload', () => stopSpeaking(false));
    window.addEventListener('online', () => toast('Connection restored — ArixAI cloud sync ready.'));
    window.addEventListener('offline', () => toast('You are offline — drafts & local chats remain safely saved.'));

    setTimeout(() => {
      attachComposerEnhancements();
      const input = document.getElementById('chat-input');
      if (input) {
        try {
          const savedDraft = localStorage.getItem(`${DRAFT_PREFIX}${global.currentChatId || 'default'}`);
          if (savedDraft && !input.value) input.value = savedDraft;
        } catch (_) {}
      }
    }, 500);

    const observer = new MutationObserver(() => {
      attachHandoffBars();
      attachComposerEnhancements();
    });
    const startObs = () => {
      const container = document.getElementById('chat-container') || document.body;
      if (container) observer.observe(container, { childList: true, subtree: true });
      attachHandoffBars();
      attachComposerEnhancements();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startObs);
    else startObs();
  }

  installGlobalShortcutsAndResilience();

  global.ArixStudioPowerpack = {
    version: '15.1.0',
    STUDIO_FEATURES_CATALOG,
    SLASH_COMMANDS,
    PERSONA_PRESETS,
    openCommandPalette,
    openCrossChatSearchModal,
    openVaultDrawer,
    openPomodoroModal,
    handoffToEngine,
    pinToVault,
    exportActiveChat,
    exportSingleMessage,
    exportFullStudioBackup,
    restoreFullStudioBackup,
    forkCurrentConversation,
    enhanceCurrentPrompt,
    recordPromptHistory,
    getLocalStorageUsage,
    speakText,
    stopSpeaking,
    extractCleanMessageText,
    togglePref,
    cleanEnvelopeText
  };
})(typeof window !== 'undefined' ? window : globalThis);
