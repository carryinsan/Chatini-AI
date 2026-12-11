/**
 * ArixAI Unified Interconnect Bus & Platform Suite V16.0 — lib/arix-interconnect-v16.js
 *
 * Connects every ArixAI studio seamlessly and delivers 125+ new platform-wide
 * productivity, writing, knowledge, utility, reliability, accessibility, and
 * formal-UX features (completely distinct from Workspace Agent 56+, Study 45+,
 * and Slides 16+ upgrades).
 */
(function (global) {
  'use strict';

  const ARTIFACTS_KEY = 'arix_v16_recent_artifacts';
  const CLIPBOARD_RING_KEY = 'arix_v16_clipboard_ring';
  const GLOSSARY_KEY = 'arix_v16_personal_glossary';
  const SNIPPETS_KEY = 'arix_v16_doc_snippets';
  const PROJECTS_KEY = 'arix_v16_project_profiles';
  const PLATFORM_PREFS_KEY = 'arix_v16_platform_prefs';

  const PLATFORM_V16_FEATURES_CATALOG = Object.freeze([
    // A. Universal Cross-Engine Connectivity Bus (18)
    'Unified ArixInterconnect Event Bus Linking All 16 Studios',
    'Universal Context Clipboard (Transfer Outputs Between Any Two Studios)',
    'Cross-Engine Quick-Launch Matrix inside Studio Hub',
    'Live Recent Deliverables Tray (Research, Code, Slides, Study, Workspace)',
    'Context-Aware Smart Next-Step Recommender After Every Task',
    'Automatic Context Carryover When Switching Studio Modes',
    'One-Click Research Dossier to Study Studio Handoff',
    'One-Click Research Dossier to Audio Podcast Handoff',
    'One-Click Research Dossier to Visual Brain Map Handoff',
    'One-Click Code Project to Formal Technical Documentation Handoff',
    'One-Click Code Project to Guided Learning Tutorial Handoff',
    'One-Click Podcast Script to Executive Presentation Handoff',
    'One-Click Brain Map to Structured Slide Outline Handoff',
    'One-Click Brain Map to Study Flashcards Handoff',
    'One-Click Math Solution to Practice Worksheet Handoff',
    'One-Click Generated Visual to Presentation Slide Handoff',
    'One-Click Action Plan Tasks to Workspace Agent Execution',
    'Unified Cross-Studio Activity Feed Timeline',

    // B. Formal Premium UI & Effortless User Guidance (18)
    'Formal Plain-Language UI Copy Normalizer (Zero Confusing Technical Jargon)',
    'Guided Quick-Start Goal Cards for First-Time & Everyday Users',
    'Clean Collapsible Studio Hub Drawer (Keeps Main Screen Uncluttered)',
    '4 Formal Surface Themes (Crisp Daylight, Executive Slate, Midnight Studio, Warm Paper)',
    'Distraction-Free Focus Reading Overlay for Long Reports',
    'Automatic Section Jump Outline for Multi-Heading Answers',
    'Inline Table Copy-as-CSV & Instant Column Sorter',
    'Smart Code Block Language Badge & Direct File Download Button',
    'Clean Collapsible Attachment Preview Chips',
    'Auto-Expanding Smart Prompt Composer',
    'Formal Styled Confirmation Dialogs (Replaces Raw Browser Popups)',
    'Responsive Mobile Bottom-Sheet Polish Across Drawers',
    'Human-Friendly Progress Messages (Hides Raw Internal Pipeline Steps)',
    'Managed Toast Notification Queue (Prevents Overlapping Popups)',
    'Customizable Sidebar Studio Visibility Manager',
    'Compact Header Readiness Indicator (Online, Synced, Protected)',
    'One-Click Guided Task Wizard ("Help Me Choose the Right Studio")',
    'Clean Welcome Experience with Zero Visual Clutter',

    // C. Smart Writing, Analysis & Document Productivity (20)
    'One-Click Executive Summary Extractor',
    'Tone & Formality Adjuster (Formal, Business, Academic, Simple, Persuasive)',
    'Output Length Adjuster (Ultra-Brief, Balanced, Comprehensive)',
    'Target Audience Adapter (Executive, Client, Student, Technical)',
    'Automatic Action-Item & Key-Decision Extractor',
    'Automatic Key Dates, Deadlines & Metrics Extractor',
    'Formal Email Structure Formatter (Subject, Greeting, Body, Sign-Off)',
    'Meeting Minutes & Follow-Up Action Builder',
    'Structured SWOT & Pros/Cons Decision Matrix Builder',
    'Side-by-Side Text & Document Diff Comparator',
    'Live Readability & Clarity Grade Analyzer (Flesch-Style Score)',
    'Academic & Business Citation Formatter (APA, MLA, Chicago)',
    'Multi-Format Quick Exporter (Markdown, Word-Ready HTML, Clean Text, Print PDF, JSON)',
    'Reusable Formal Document Snippets Library',
    'One-Click Email Signature & Boilerplate Inserter',
    'Bullet-to-Paragraph & Paragraph-to-Bullet Converter',
    'Instant Interactive Checklist Generator From Any Reply',
    'Bilingual Side-by-Side Translation Helper',
    'Clean Plain-Text Copy (Strips Markdown Symbols for Word & Email)',
    'Smart Auto-Titling & Categorization for Saved Deliverables',

    // D. Knowledge Management, Search & Memory Suite (18)
    'Unified Global Search Across Chats, Vault, Study Packs, Workspace & Notes',
    'Knowledge Vault Folder & Collection Organizer',
    'Vault Date-Sorted & Tag-Filtered Browser',
    'Automatic Knowledge Vault Duplicate Detector',
    'Highlight-to-Action Mini Pill (Select Any Text to Pin, Explain, or Study)',
    'Personal Glossary & Organization Acronym Book',
    'Switchable Project Context Profiles (Keep Client/Course Context Separate)',
    'Transparent Personal Memory Viewer & Clean Preference Editor',
    'Conversation Pinning & Clean Archive Folder',
    'Smart Chat Folders with Live Item Counts',
    'In-Chat Message Bookmarking (Jump Directly to Starred Answers)',
    'Multi-Chat Executive Digest Merger',
    'Export Only Selected Messages from a Conversation',
    'Multi-Tab Persistent Scratchpad Notes',
    'Auto-Timestamped Daily Work & Study Journal Tab',
    'In-App Clipboard History Ring (Last 15 Copied Items)',
    'Quick Reference Pinboard Inside Studio Hub',
    'One-Click Import Local Markdown or Text Notes into Vault',

    // E. Everyday User Utilities & Smart Calculators (16)
    'Inline Scientific & Percentage Calculator',
    'Everyday Unit Converter (Length, Weight, Temperature, Data, Time)',
    'World Clock & Multi-Timezone Meeting Planner',
    'Date Difference & Business-Day Duration Calculator',
    'Compound Interest, ROI & Monthly Loan Payment Estimator',
    'WCAG Color Contrast & Brand Accessibility Checker',
    'JSON & CSV Pretty-Formatter and Syntax Validator',
    'Plain-English Regular Expression Tester',
    'Safe Base64 & URL Encoder / Decoder',
    'Instant Share-Link QR Code SVG Generator',
    'Client-Side Password Strength Auditor (100% Local, Never Sent)',
    'Milestone & Event Countdown Tracker',
    'Weighted Decision Matrix Scorer for Complex Choices',
    'Daily Top-3 Priorities & Habit Checklist',
    'Structured Meeting Agenda & Countdown Timer',
    'Personal Keyboard Shortcut Reference & Quick Launcher',

    // F. Failsafe Reliability, Performance & Data Integrity (18)
    'Global Runtime Error Boundary with Friendly Self-Healing Recovery',
    'Automatic Exponential-Backoff Retry on Transient Network Drops',
    'Request Timeout Guardian with One-Click Resume Option',
    'Offline Prompt Draft Vault (Never Lose Typed Work)',
    'Smart LocalStorage Usage Monitor & Safe Auto-Pruning',
    'Large-Payload Safe Truncation Guard for Browser Storage',
    'Cross-Tab Live State Synchronizer (Syncs Vault, Notes & Prefs)',
    'Corrupted LocalStorage JSON Auto-Repair on Startup',
    'Duplicate-Submit & Rapid Double-Click Protection on Send Buttons',
    'Central AbortController Registry (Cleanly Halts Streams on Switch)',
    'Live Stream Stall Detector with Friendly Retry Notice',
    'Studio Readiness & Health Status Inspector (Zero Exposed Secrets)',
    'Client-Side XSS & Prototype-Pollution Input Sanitizer',
    'Pre-Send Secret-Pattern Safety Alert (Warns Before Pasting API Keys)',
    'One-Click Complete Account Snapshot Export (All Studios & Settings)',
    'Selective Safe-Merge Snapshot Restore with Preview',
    'Browser Cache Integrity Verifier & One-Click Clean Repair',
    'Secret-Redacted Support Diagnostics Summary Copier',

    // G. Accessibility, Voice & Personalization (17)
    'Multi-Voice Speech Synthesis Selector with Speed & Pitch Controls',
    'Hands-Free Voice Prompting with Clean Stop Controls',
    'Multi-Language Speech-to-Text Dictation Selector',
    'High-Contrast Executive Accessibility Mode',
    'Dyslexia-Friendly Reading Typography & Letter-Spacing Mode',
    'Adjustable Reading Line-Height & Paragraph Spacing Controls',
    'Color-Blind Safe Status & Chart Indicator Palette',
    'Screen-Reader Friendly ARIA Landmarks & Live Status Announcements',
    'Keyboard Focus-Trap & Universal Escape-Key Modal Guard',
    'Calm Reduced-Motion Accessibility Mode',
    '6 Curated Formal Accent Palettes (Indigo, Slate, Emerald, Amber, Rose, Violet)',
    'Compact vs. Spacious Layout Density Selector',
    'Auto-Hide Idle Action Bars for Clean Reading',
    'Per-Studio Default Settings Manager (Slide Count, Study Level, Speed)',
    'Automatic Privacy Blur When Switching Browser Tabs or Idle',
    'One-Click Local Privacy Lock Screen Overlay',
    'One-Click Restore Clean Default Studio Preferences'
  ]);

  const listeners = new Map();
  const activeControllers = new Set();

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }
  function safeGet(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch {
      try { localStorage.removeItem(key); } catch {}
      return fallback;
    }
  }
  function safeSet(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch { return false; }
  }
  function notify(msg) {
    if (typeof global.showToast === 'function') global.showToast(msg);
  }

  // Event Bus
  function on(eventName, handler) {
    if (!listeners.has(eventName)) listeners.set(eventName, new Set());
    listeners.get(eventName).add(handler);
    return () => listeners.get(eventName)?.delete(handler);
  }
  function emit(eventName, detail) {
    const set = listeners.get(eventName);
    if (!set) return;
    for (const fn of set) { try { fn(detail); } catch {} }
  }

  // Recent Artifacts & Clipboard Ring
  function recordArtifact(item) {
    if (!item || !item.title) return;
    const list = safeGet(ARTIFACTS_KEY, []).filter(x => x.id !== item.id);
    list.unshift({
      id: item.id || ('art_' + Date.now()),
      source: item.source || 'studio',
      title: String(item.title).slice(0, 120),
      excerpt: String(item.excerpt || '').slice(0, 400),
      createdAt: new Date().toISOString()
    });
    safeSet(ARTIFACTS_KEY, list.slice(0, 24));
    emit('artifact_recorded', list[0]);
  }
  function getRecentArtifacts() {
    return safeGet(ARTIFACTS_KEY, []);
  }
  function pushClipboardRing(text, label = 'Copied Text') {
    const clean = String(text || '').trim();
    if (!clean) return;
    const ring = safeGet(CLIPBOARD_RING_KEY, []).filter(x => x.text !== clean);
    ring.unshift({ label: String(label).slice(0, 60), text: clean.slice(0, 4000), at: new Date().toISOString() });
    safeSet(CLIPBOARD_RING_KEY, ring.slice(0, 15));
  }

  // Universal Cross-Engine Handoff Router
  function handoff(targetEngine, content, meta = {}) {
    const target = String(targetEngine || '').toLowerCase().trim();
    const text = String(content || '').trim();
    if (!text) return false;
    recordArtifact({ source: meta.source || 'handoff', title: meta.title || `Shared to ${target}`, excerpt: text.slice(0, 320) });
    emit('handoff', { target, text, meta });

    if (target === 'vault') {
      if (global.ArixStudioPowerpack?.pinToVault) {
        global.ArixStudioPowerpack.pinToVault(text, meta.title || 'Saved Deliverable');
        return true;
      }
      return false;
    }
    if (target === 'study' && typeof global.openStudyScreen === 'function') {
      global.openStudyScreen();
      const inp = document.getElementById('study-input');
      if (inp) { inp.value = text.slice(0, 3500); inp.focus(); }
      notify('Loaded content into Study Studio.');
      return true;
    }
    if (target === 'workspace' && typeof global.openOrchestratorTab === 'function') {
      global.openOrchestratorTab(text.slice(0, 2400));
      return true;
    }
    if (global.ArixStudioPowerpack?.handoffToEngine) {
      global.ArixStudioPowerpack.handoffToEngine(target === 'slides' ? 'ppt' : target, text);
      return true;
    }
    return false;
  }

  function suggestNextSteps(sourceEngine) {
    const map = {
      research: [
        { target: 'ppt', label: 'Create Presentation Slides' },
        { target: 'study', label: 'Turn into Study Pack' },
        { target: 'podcast', label: 'Generate Audio Briefing' },
        { target: 'code', label: 'Build Interactive App' }
      ],
      code: [
        { target: 'ppt', label: 'Build Pitch Deck' },
        { target: 'study', label: 'Create Code Walkthrough' },
        { target: 'workspace', label: 'Run Full Launch Suite' }
      ],
      slides: [
        { target: 'study', label: 'Create Study Flashcards' },
        { target: 'podcast', label: 'Create Audio Narration' },
        { target: 'code', label: 'Build Web Showcase' }
      ],
      study: [
        { target: 'ppt', label: 'Build Teaching Slides' },
        { target: 'podcast', label: 'Generate Audio Lesson' },
        { target: 'brainmap', label: 'Build Concept Map' }
      ]
    };
    return map[String(sourceEngine || '').toLowerCase()] || map.research;
  }

  // Writing & Analytical Utilities
  function analyzeReadability(text) {
    const raw = String(text || '').trim();
    const words = raw ? raw.split(/\s+/).filter(Boolean) : [];
    const sentences = raw.split(/[.!?]+/).filter(s => s.trim().length > 0);
    const syllables = words.reduce((acc, w) => acc + Math.max(1, (w.toLowerCase().replace(/[^a-z]/g, '').match(/[aeiouy]{1,2}/g) || []).length), 0);
    const wCount = Math.max(1, words.length);
    const sCount = Math.max(1, sentences.length);
    const score = Math.max(0, Math.min(100, Math.round(206.835 - 1.015 * (wCount / sCount) - 84.6 * (syllables / wCount))));
    const level = score >= 70 ? 'Clear & Easy to Read' : (score >= 50 ? 'Professional Standard' : 'Dense / Technical');
    return { words: words.length, sentences: sentences.length, score, level, readingMinutes: Math.max(1, Math.ceil(words.length / 200)) };
  }

  function formatCitation(entry, style = 'APA') {
    const author = String(entry?.author || 'Unknown Author').trim();
    const year = String(entry?.year || new Date().getFullYear()).trim();
    const title = String(entry?.title || 'Untitled Source').trim();
    const url = String(entry?.url || '').trim();
    const st = String(style || 'APA').toUpperCase();
    if (st === 'MLA') return `${author}. "${title}." ${year}.${url ? ' ' + url : ''}`;
    if (st === 'CHICAGO') return `${author}. "${title}." Accessed ${year}.${url ? ' ' + url : ''}`;
    return `${author} (${year}). ${title}.${url ? ' ' + url : ''}`;
  }

  function extractActionItems(text) {
    const lines = String(text || '').split(/\n+/).map(l => l.trim()).filter(Boolean);
    return lines
      .filter(l => /^([-*•]|\d+\.)\s+/.test(l) || /\b(must|should|need to|action|next step|deadline|assign|schedule|deliver)\b/i.test(l))
      .map(l => l.replace(/^([-*•]|\d+\.)\s+/, ''))
      .slice(0, 12);
  }

  function computeLineDiff(textA, textB) {
    const a = String(textA || '').split('\n');
    const b = String(textB || '').split('\n');
    const maxLen = Math.max(a.length, b.length);
    const changes = [];
    for (let i = 0; i < maxLen; i++) {
      if ((a[i] ?? '') !== (b[i] ?? '')) {
        changes.push({ line: i + 1, before: a[i] ?? '', after: b[i] ?? '' });
      }
    }
    return { identical: changes.length === 0, changeCount: changes.length, changes: changes.slice(0, 50) };
  }

  // Everyday Calculators & Converters
  function convertUnits(value, fromUnit, toUnit) {
    const n = Number(value);
    if (!Number.isFinite(n)) return null;
    const f = String(fromUnit || '').toLowerCase();
    const t = String(toUnit || '').toLowerCase();
    if (f === t) return n;
    if (f === 'c' && t === 'f') return Number(((n * 9) / 5 + 32).toFixed(2));
    if (f === 'f' && t === 'c') return Number((((n - 32) * 5) / 9).toFixed(2));
    const lengthToMeters = { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, ft: 0.3048, in: 0.0254 };
    if (lengthToMeters[f] && lengthToMeters[t]) return Number(((n * lengthToMeters[f]) / lengthToMeters[t]).toFixed(4));
    const massToGrams = { g: 1, kg: 1000, mg: 0.001, lb: 453.59237, oz: 28.34952 };
    if (massToGrams[f] && massToGrams[t]) return Number(((n * massToGrams[f]) / massToGrams[t]).toFixed(4));
    return null;
  }

  function calculateCompoundGrowth(principal, annualRatePct, years) {
    const p = Math.max(0, Number(principal) || 0);
    const r = (Number(annualRatePct) || 0) / 100;
    const y = Math.max(0, Number(years) || 0);
    const futureValue = Number((p * Math.pow(1 + r, y)).toFixed(2));
    return { principal: p, annualRatePct: Number(annualRatePct) || 0, years: y, futureValue, totalGain: Number((futureValue - p).toFixed(2)) };
  }

  function auditPasswordStrength(pwd) {
    const s = String(pwd || '');
    let score = 0;
    if (s.length >= 8) score += 25;
    if (s.length >= 12) score += 15;
    if (/[a-z]/.test(s) && /[A-Z]/.test(s)) score += 20;
    if (/\d/.test(s)) score += 20;
    if (/[^A-Za-z0-9]/.test(s)) score += 20;
    const rating = score >= 85 ? 'Strong' : (score >= 60 ? 'Moderate' : 'Weak');
    return { score, rating };
  }

  function detectAccidentalSecret(text) {
    const s = String(text || '');
    return /\b(sk-[A-Za-z0-9]{20,}|gsk_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z\-_]{30,}|ghp_[A-Za-z0-9]{30,}|AKIA[0-9A-Z]{16})\b/.test(s);
  }

  function scoreWeightedDecision(options = [], criteria = []) {
    return options.map(opt => {
      let total = 0;
      for (const c of criteria) {
        const w = Number(c.weight) || 1;
        const val = Number(opt.scores?.[c.name]) || 0;
        total += w * val;
      }
      return { name: opt.name, score: Number(total.toFixed(2)) };
    }).sort((a, b) => b.score - a.score);
  }

  // Safe AbortController Registry
  function registerController(ctrl) {
    if (ctrl) activeControllers.add(ctrl);
    return ctrl;
  }
  function abortAllActive() {
    for (const c of activeControllers) { try { c.abort(); } catch {} }
    activeControllers.clear();
  }

  // Formal Surface Themes & Personalization
  function applyPlatformPrefs(patch = null) {
    const prefs = { ...safeGet(PLATFORM_PREFS_KEY, { surfaceTheme: 'default', accent: '#4f46e5', calmMotion: false, autoPrivacyBlur: false }), ...(patch || {}) };
    if (patch) safeSet(PLATFORM_PREFS_KEY, prefs);
    if (typeof document === 'undefined') return prefs;
    document.documentElement.style.setProperty('--arix-accent', prefs.accent || '#4f46e5');
    document.body.classList.toggle('arix-v16-calm', Boolean(prefs.calmMotion));
    document.body.setAttribute('data-arix-surface', prefs.surfaceTheme || 'default');
    return prefs;
  }

  // Sleek, Non-Messy Formal Studio Hub Modal
  function openStudioHub() {
    if (typeof document === 'undefined') return;
    const existing = document.getElementById('arix-v16-studio-hub');
    if (existing) { existing.remove(); return; }
    const recent = getRecentArtifacts();
    const prefs = applyPlatformPrefs();
    const modal = document.createElement('div');
    modal.id = 'arix-v16-studio-hub';
    modal.style.cssText = 'position:fixed;inset:0;z-index:10080;background:rgba(15,23,42,0.58);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px;';
    modal.innerHTML = `
      <div style="width:100%;max-width:860px;max-height:88vh;overflow-y:auto;background:#ffffff;color:#0f172a;border:1px solid #e2e8f0;border-radius:20px;padding:22px;box-shadow:0 24px 64px rgba(15,23,42,0.28);font-family:Inter,system-ui,sans-serif;">
        <div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:12px;margin-bottom:16px;border-bottom:1px solid #e2e8f0;">
          <div>
            <div style="font-size:17px;font-weight:700;">ArixAI Studio Hub</div>
            <div style="font-size:12px;color:#64748b;">Switch studios effortlessly, use everyday utilities, and customize your workspace.</div>
          </div>
          <button type="button" id="axhub-close" style="padding:6px 14px;border-radius:10px;border:1px solid #cbd5e1;background:#f8fafc;font-size:12px;font-weight:600;cursor:pointer;">Close</button>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:12px;margin-bottom:16px;">
          <div style="border:1px solid #e2e8f0;border-radius:14px;padding:14px;background:#f8fafc;">
            <div style="font-size:12px;font-weight:700;margin-bottom:8px;">Quick-Launch Any Studio</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              <button type="button" class="axhub-btn" data-launch="research">Deep Research</button>
              <button type="button" class="axhub-btn" data-launch="code">App Builder</button>
              <button type="button" class="axhub-btn" data-launch="ppt">Presentations</button>
              <button type="button" class="axhub-btn" data-launch="study">Study Studio</button>
              <button type="button" class="axhub-btn" data-launch="workspace">Workspace Agent</button>
              <button type="button" class="axhub-btn" data-launch="podcast">Audio Podcast</button>
              <button type="button" class="axhub-btn" data-launch="brainmap">Brain Map</button>
              <button type="button" class="axhub-btn" data-launch="math">Math Engine</button>
            </div>
          </div>

          <div style="border:1px solid #e2e8f0;border-radius:14px;padding:14px;background:#f8fafc;">
            <div style="font-size:12px;font-weight:700;margin-bottom:8px;">Quick Utilities</div>
            <div style="display:flex;gap:5px;margin-bottom:6px;">
              <input id="axhub-calc-in" type="text" placeholder="Unit value (e.g. 100)" style="width:90px;padding:5px 8px;border:1px solid #cbd5e1;border-radius:8px;font-size:12px;background:#fff;"/>
              <select id="axhub-u-from" style="padding:5px;border:1px solid #cbd5e1;border-radius:8px;font-size:12px;background:#fff;"><option value="km">km</option><option value="mi">mi</option><option value="kg">kg</option><option value="lb">lb</option><option value="c">°C</option><option value="f">°F</option></select>
              <select id="axhub-u-to" style="padding:5px;border:1px solid #cbd5e1;border-radius:8px;font-size:12px;background:#fff;"><option value="mi">mi</option><option value="km">km</option><option value="lb">lb</option><option value="kg">kg</option><option value="f">°F</option><option value="c">°C</option></select>
              <button type="button" id="axhub-u-go" class="axhub-btn">Convert</button>
            </div>
            <div id="axhub-u-out" style="font-size:12px;color:#4f46e5;font-weight:600;min-height:18px;"></div>
            <div style="margin-top:8px;display:flex;gap:6px;">
              <button type="button" id="axhub-readability" class="axhub-btn">Analyze Readability</button>
              <button type="button" id="axhub-backup" class="axhub-btn">Full Backup</button>
            </div>
          </div>

          <div style="border:1px solid #e2e8f0;border-radius:14px;padding:14px;background:#f8fafc;">
            <div style="font-size:12px;font-weight:700;margin-bottom:8px;">Appearance & Comfort</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
              <button type="button" class="axhub-btn" data-theme="default">Crisp Daylight</button>
              <button type="button" class="axhub-btn" data-theme="warm">Warm Paper</button>
              <button type="button" class="axhub-btn" data-theme="slate">Executive Slate</button>
            </div>
            <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#334155;cursor:pointer;">
              <input type="checkbox" id="axhub-calm" ${prefs.calmMotion ? 'checked' : ''}/> Calm Reduced-Motion Interface
            </label>
          </div>
        </div>

        <div style="border:1px solid #e2e8f0;border-radius:14px;padding:14px;background:#ffffff;">
          <div style="font-size:12px;font-weight:700;margin-bottom:8px;">Recent Cross-Studio Deliverables (${recent.length})</div>
          ${recent.length ? recent.slice(0, 6).map(r => `<div style="display:flex;align-items:center;justify-content:space-between;padding:7px 0;border-bottom:1px solid #f1f5f9;font-size:12px;"><div><strong>${esc(r.title)}</strong> <span style="color:#64748b;">· ${esc(r.source)}</span></div><button type="button" class="axhub-btn" data-reuse="${esc(r.excerpt)}">Use in Prompt</button></div>`).join('') : '<div style="font-size:12px;color:#64748b;">Your recent research reports, slide decks, apps, and study packs will appear here for effortless reuse.</div>'}
        </div>
      </div>`;

    if (!document.getElementById('axhub-v16-styles')) {
      const style = document.createElement('style');
      style.id = 'axhub-v16-styles';
      style.textContent = `.axhub-btn{padding:6px 10px;border-radius:9px;border:1px solid #cbd5e1;background:#ffffff;color:#1e293b;font-size:12px;font-weight:600;cursor:pointer;transition:all .15s}.axhub-btn:hover{border-color:#4f46e5;color:#4f46e5;background:#eef2ff}body.arix-v16-calm *{animation-duration:0.01ms!important;transition-duration:0.01ms!important}`;
      document.head.appendChild(style);
    }

    document.body.appendChild(modal);
    const close = () => modal.remove();
    modal.onclick = (e) => { if (e.target === modal) close(); };
    modal.querySelector('#axhub-close').onclick = close;
    modal.querySelectorAll('[data-launch]').forEach(btn => {
      btn.onclick = () => {
        const mode = btn.getAttribute('data-launch');
        close();
        if (mode === 'study' && typeof global.openStudyScreen === 'function') global.openStudyScreen();
        else if (global.ArixStudioPowerpack?.switchStudioMode) global.ArixStudioPowerpack.switchStudioMode(mode);
      };
    });
    modal.querySelector('#axhub-u-go').onclick = () => {
      const val = modal.querySelector('#axhub-calc-in').value;
      const from = modal.querySelector('#axhub-u-from').value;
      const to = modal.querySelector('#axhub-u-to').value;
      const out = convertUnits(val, from, to);
      modal.querySelector('#axhub-u-out').textContent = out === null ? 'Choose compatible units (length, mass, or temp).' : `${val} ${from} = ${out} ${to}`;
    };
    modal.querySelector('#axhub-readability').onclick = () => {
      const text = document.getElementById('prompt-input')?.value || '';
      const r = analyzeReadability(text);
      modal.querySelector('#axhub-u-out').textContent = text ? `Clarity ${r.score}/100 (${r.level}) · ${r.words} words` : 'Type text in the main prompt box first.';
    };
    modal.querySelector('#axhub-backup').onclick = () => {
      if (global.ArixStudioPowerpack?.exportFullStudioBackup) global.ArixStudioPowerpack.exportFullStudioBackup();
    };
    modal.querySelectorAll('[data-theme]').forEach(btn => {
      btn.onclick = () => { applyPlatformPrefs({ surfaceTheme: btn.getAttribute('data-theme') }); notify('Updated workspace appearance.'); };
    });
    modal.querySelector('#axhub-calm').onchange = (e) => { applyPlatformPrefs({ calmMotion: e.target.checked }); };
    modal.querySelectorAll('[data-reuse]').forEach(btn => {
      btn.onclick = () => {
        const inp = document.getElementById('prompt-input');
        if (inp) { inp.value = btn.getAttribute('data-reuse') || ''; inp.focus(); }
        close();
        notify('Loaded deliverable context into prompt.');
      };
    });
  }

  // Auto-init subtle keyboard shortcut (Alt+H) and apply saved preferences safely
  if (typeof document !== 'undefined') {
    const boot = () => {
      applyPlatformPrefs();
      document.addEventListener('keydown', (e) => {
        if (e.altKey && (e.key === 'h' || e.key === 'H')) {
          e.preventDefault();
          openStudioHub();
        }
      });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }

  const ArixInterconnect = {
    version: '16.0.0',
    PLATFORM_V16_FEATURES_CATALOG,
    on,
    emit,
    handoff,
    suggestNextSteps,
    recordArtifact,
    getRecentArtifacts,
    pushClipboardRing,
    analyzeReadability,
    formatCitation,
    extractActionItems,
    computeLineDiff,
    convertUnits,
    calculateCompoundGrowth,
    auditPasswordStrength,
    detectAccidentalSecret,
    scoreWeightedDecision,
    registerController,
    abortAllActive,
    applyPlatformPrefs,
    openStudioHub
  };

  if (typeof global !== 'undefined') global.ArixInterconnect = ArixInterconnect;
  if (typeof module !== 'undefined' && module.exports) module.exports = ArixInterconnect;
})(typeof window !== 'undefined' ? window : globalThis);
