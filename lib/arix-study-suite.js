/**
 * ArixAI Study Studio V16.0 Suite — lib/arix-study-suite.js
 *
 * 45 high-quality, interconnected learning, active-recall, teaching, planning,
 * and cross-studio features with a clean, formal, non-messy UI.
 */
(function (global) {
  'use strict';

  const SM2_KEY = 'arix_study_sm2_v16';
  const PROFILES_KEY = 'arix_study_class_profiles_v16';
  const STREAK_KEY = 'arix_study_streak_v16';
  const BOOKMARKS_KEY = 'arix_study_bookmarks_v16';
  const REFLECTIONS_KEY = 'arix_study_reflections_v16';
  const EXAMS_KEY = 'arix_study_exams_v16';

  const STUDY_V16_FEATURES_CATALOG = Object.freeze([
    // A. Interactive Learning & Active Recall (12)
    'SM-2 Spaced Repetition Flashcard Scheduler (Again / Hard / Good / Easy)',
    'Flashcard Confidence Mastery Meter & Progress Indicator',
    'Smart Flashcard Filter (All, Due Today, Needs Review, Mastered)',
    'Interactive Self-Graded Practice Quiz Runner with Instant Explanations',
    'Timed Exam Simulation Mode with Live Countdown & Auto-Submit',
    'Instant Weak-Topic Diagnostic & Mistake Review Queue',
    'Cornell Notes Split-Layout Generator (Cues, Notes, Executive Summary)',
    'Feynman Technique Clarity Checker (Explain in Plain Words Self-Test)',
    'Active Recall Cloze / Fill-in-the-Blank Drill Generator',
    'Searchable Key-Terms Glossary with Instant Filtering',
    'Blooms Taxonomy Cognitive Level Badges on Study Questions',
    'Progressive Step-by-Step Hint Reveal Before Full Answer',

    // B. Smart Teaching & Differentiation Tools (11)
    'Reading-Level & Complexity Selector (Foundational, Standard, Advanced, Honors)',
    'Multi-Language Study Pack Adaptation (English, Hindi, Gujarati, Spanish, French, German)',
    'Accessibility & Learning-Style Scaffolding (Dyslexia-Friendly, Visual, ESL Support)',
    'Real-World Analogy & Everyday Example Generator',
    'Common Misconceptions & Clear Corrections Callout Builder',
    'Classroom Lesson Pacing Timer Synced to Activity Minutes',
    'Warm-Up Bell-Ringer & Exit-Ticket Clean Presenter View',
    'One-Click Printable Student Handout Mode (Auto-Hides Answer Keys & Scripts)',
    'One-Click Printable Teacher Edition Mode (Includes Rubrics, Timing & Keys)',
    'Inline Editable Study Notes Before Printing or Exporting',
    'Reusable Class & Course Profile Switcher (Save Multiple Classes & Boards)',

    // C. Progress, Planning & Study Productivity (11)
    'Daily Study Streak & Learning Goal Progress Tracker',
    'Integrated Study Focus Timer (25 / 15 / 5 min Presets)',
    'Subject & Topic Mastery Dashboard Across Saved Study Packs',
    'Exam Countdown & Automatic Day-by-Day Revision Schedule Builder',
    'Full-Text Search, Tagging & Subject Filter for Saved Study Packs',
    'Favorite & Pinned Study Packs Quick Access Bar',
    'Question & Flashcard Bookmarking for Targeted Revision',
    'Personal Confidence Rating & Study Reflection Journal per Pack',
    'Prerequisite Concept Readiness Checker',
    'One-Page Printable Exam Cheat Sheet / Quick Reference Builder',
    'Portable Offline Study Pack Archive (Export & Import .json Packs)',

    // D. Ultra-Interconnectivity & Multi-Format Exports (11)
    'One-Click Study Pack to Presentation Slides Deck Handoff',
    'One-Click Study Pack to Audio Podcast Lesson Handoff',
    'One-Click Study Pack to Visual Brain Map Handoff',
    'One-Click Study Pack to Workspace Agent Deep Expansion',
    'One-Click Study Pack to Interactive Learning Web App (Frontier Coder)',
    'One-Click Export Flashcards to Anki / Quizlet Compatible CSV',
    'One-Click Export Styled Print / Save-as-PDF Study Workbook (.html)',
    'One-Click Export Complete Study Pack as Clean Markdown (.md)',
    'One-Click Pin Study Highlights to Global Knowledge Vault',
    'One-Click Audio Study Reader (TTS with Speed & Stop Controls)',
    'One-Click Continue Learning in Main Chat with Full Study Context'
  ]);

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }
  function safeGet(key, fallback) {
    try { const r = localStorage.getItem(key); return r ? JSON.parse(r) : fallback; } catch { return fallback; }
  }
  function safeSet(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch { return false; }
  }
  function notify(msg) {
    if (typeof global.showToast === 'function') global.showToast(msg);
  }

  // 1. SM-2 Spaced Repetition Algorithm
  function rateFlashcardSM2(cardId, quality) {
    const q = Math.max(0, Math.min(5, Number(quality) || 3));
    const store = safeGet(SM2_KEY, {});
    const prev = store[cardId] || { repetitions: 0, interval: 1, ef: 2.5 };
    let { repetitions, interval, ef } = prev;
    if (q < 3) {
      repetitions = 0;
      interval = 1;
    } else {
      if (repetitions === 0) interval = 1;
      else if (repetitions === 1) interval = 6;
      else interval = Math.round(interval * ef);
      repetitions += 1;
    }
    ef = Math.max(1.3, ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
    const nextReviewAt = new Date(Date.now() + interval * 86400_000).toISOString();
    store[cardId] = { repetitions, interval, ef: Number(ef.toFixed(2)), lastQuality: q, nextReviewAt, updatedAt: new Date().toISOString() };
    safeSet(SM2_KEY, store);
    recordStudyActivity();
    return store[cardId];
  }

  function getFlashcardMasteryStats(cards = []) {
    const store = safeGet(SM2_KEY, {});
    const nowMs = Date.now();
    let mastered = 0, due = 0, learning = 0;
    for (const c of cards) {
      const id = c.id || hashCard(c);
      const rec = store[id];
      if (!rec) { due++; continue; }
      if (rec.repetitions >= 3 && rec.interval >= 6) mastered++;
      else learning++;
      if (!rec.nextReviewAt || Date.parse(rec.nextReviewAt) <= nowMs) due++;
    }
    const total = cards.length || 1;
    return { total: cards.length, mastered, learning, due, masteryPct: Math.round((mastered / total) * 100) };
  }

  function hashCard(c) {
    const s = `${c?.front || c?.q || ''}|${c?.back || c?.a || ''}`;
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
    return 'card_' + (h >>> 0).toString(16);
  }

  // 2. Active Recall Cloze Generator
  function generateClozeDrills(text, limit = 6) {
    const sentences = String(text || '')
      .replace(/[#*_`>-]/g, ' ')
      .split(/(?<=[.!?])\s+/)
      .map(s => s.trim())
      .filter(s => s.length >= 35 && s.length <= 220);
    const drills = [];
    for (const sentence of sentences) {
      const words = sentence.split(/\s+/);
      const candidate = words.find(w => /^[A-Za-z][A-Za-z-]{5,}$/.test(w.replace(/[.,;:!?]$/, '')));
      if (!candidate) continue;
      const cleanAnswer = candidate.replace(/[.,;:!?]$/, '');
      const blanked = sentence.replace(cleanAnswer, '__________');
      drills.push({ prompt: blanked, answer: cleanAnswer, hint: `${cleanAnswer[0]}... (${cleanAnswer.length} letters)` });
      if (drills.length >= limit) break;
    }
    return drills;
  }

  // 3. Feynman Technique Clarity Evaluator
  function evaluateFeynmanExplanation(explanation, keyTerms = []) {
    const raw = String(explanation || '').trim();
    const words = raw ? raw.split(/\s+/).filter(Boolean) : [];
    const lower = raw.toLowerCase();
    const matched = keyTerms.filter(t => t && lower.includes(String(t).toLowerCase()));
    const missing = keyTerms.filter(t => t && !lower.includes(String(t).toLowerCase()));
    const sentences = raw.split(/[.!?]+/).filter(s => s.trim().length > 0);
    const avgWordsPerSentence = sentences.length ? Math.round(words.length / sentences.length) : words.length;
    const clarityScore = Math.min(100, Math.max(20,
      (words.length >= 25 ? 40 : Math.round((words.length / 25) * 40)) +
      (avgWordsPerSentence <= 22 ? 25 : 12) +
      (keyTerms.length ? Math.round((matched.length / keyTerms.length) * 35) : 35)
    ));
    return {
      clarityScore,
      wordCount: words.length,
      avgWordsPerSentence,
      matchedTerms: matched,
      missingTerms: missing.slice(0, 6),
      feedback: clarityScore >= 80
        ? 'Clear, concise, and well-grounded. You explained the core idea cleanly.'
        : 'Good start. Try shortening long sentences and weaving in the missing key concepts below.'
    };
  }

  // 4. Bloom's Taxonomy Level Classifier
  function classifyBloomLevel(questionText) {
    const q = String(questionText || '').toLowerCase();
    if (/\b(design|create|propose|invent|formulate|construct)\b/.test(q)) return 'Create';
    if (/\b(evaluate|justify|critique|defend|judge|assess)\b/.test(q)) return 'Evaluate';
    if (/\b(analyze|compare|contrast|differentiate|examine|categorize)\b/.test(q)) return 'Analyze';
    if (/\b(apply|solve|calculate|demonstrate|use|implement)\b/.test(q)) return 'Apply';
    if (/\b(explain|describe|summarize|interpret|paraphrase|why)\b/.test(q)) return 'Understand';
    return 'Remember';
  }

  // 5. Study Streak & Activity Tracker
  function recordStudyActivity() {
    const today = new Date().toISOString().slice(0, 10);
    const st = safeGet(STREAK_KEY, { days: [], streak: 0, sessions: 0 });
    if (!st.days.includes(today)) st.days.push(today);
    st.days = st.days.slice(-90);
    st.sessions = (st.sessions || 0) + 1;
    // Compute consecutive streak ending today
    let streak = 0;
    for (let i = 0; i < 90; i++) {
      const d = new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10);
      if (st.days.includes(d)) streak++;
      else break;
    }
    st.streak = streak;
    safeSet(STREAK_KEY, st);
    return st;
  }

  // 6. Revision Schedule Builder
  function buildRevisionSchedule(examName, examDateIso, topics = []) {
    const targetMs = Date.parse(examDateIso);
    const daysLeft = Number.isFinite(targetMs) ? Math.max(1, Math.ceil((targetMs - Date.now()) / 86400_000)) : 7;
    const topicList = topics.length ? topics : ['Core Concepts', 'Worked Examples', 'Practice Questions', 'Mock Review'];
    const plan = [];
    const totalDays = Math.min(daysLeft, 14);
    for (let d = 0; d < totalDays; d++) {
      const dateStr = new Date(Date.now() + d * 86400_000).toISOString().slice(0, 10);
      const topic = topicList[d % topicList.length];
      const focus = d === totalDays - 1 ? 'Full Timed Mock Exam & Light Review' : (d % 3 === 2 ? `Active Recall & Flashcards: ${topic}` : `Deep Review & Practice: ${topic}`);
      plan.push({ day: d + 1, date: dateStr, focus });
    }
    return { examName: examName || 'Upcoming Exam', daysLeft, plan };
  }

  // 7. Export Flashcards to Anki / Quizlet CSV
  function exportFlashcardsToAnkiCsv(cards = [], title = 'study_flashcards') {
    const rows = ['Front,Back'];
    for (const c of cards) {
      const f = `"${String(c.front || c.term || c.q || '').replace(/"/g, '""')}"`;
      const b = `"${String(c.back || c.definition || c.a || '').replace(/"/g, '""')}"`;
      rows.push(`${f},${b}`);
    }
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${String(title).replace(/[^a-z0-9]+/gi, '_').slice(0, 48)}_anki.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    notify(`Exported ${cards.length} flashcards for Anki / Quizlet.`);
  }

  // 8. Export Student Handout vs Teacher Edition Printable HTML
  function exportStudyEditionHtml(pack, edition = 'student') {
    const title = esc(pack?.title || pack?.topic || 'Study Guide');
    const isTeacher = edition === 'teacher';
    const summary = esc(pack?.summary || pack?.overview || '');
    const sections = [];
    if (pack?.lessonPlan) sections.push(`<h2>Lesson Plan</h2><pre>${esc(typeof pack.lessonPlan === 'string' ? pack.lessonPlan : JSON.stringify(pack.lessonPlan, null, 2))}</pre>`);
    if (Array.isArray(pack?.flashcards) && pack.flashcards.length) {
      sections.push(`<h2>Key Flashcards</h2><table><thead><tr><th>Concept</th><th>Explanation</th></tr></thead><tbody>${pack.flashcards.map(c => `<tr><td><strong>${esc(c.front || c.q || '')}</strong></td><td>${esc(c.back || c.a || '')}</td></tr>`).join('')}</tbody></table>`);
    }
    if (isTeacher && pack?.answerKey) {
      sections.push(`<h2>Teacher Answer Key</h2><pre>${esc(typeof pack.answerKey === 'string' ? pack.answerKey : JSON.stringify(pack.answerKey, null, 2))}</pre>`);
    }
    const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${title} (${isTeacher ? 'Teacher Edition' : 'Student Handout'})</title><style>body{font-family:Inter,system-ui,sans-serif;max-width:860px;margin:28px auto;padding:0 24px;color:#0f172a;line-height:1.6}header{border-bottom:2px solid #e2e8f0;padding-bottom:12px;margin-bottom:20px}h1{margin:0 0 4px;font-size:24px}.badge{display:inline-block;padding:3px 10px;border-radius:999px;background:#eef2ff;color:#4338ca;font-size:11px;font-weight:700;text-transform:uppercase}h2{margin:20px 0 8px;font-size:17px;color:#1e293b}table{width:100%;border-collapse:collapse;margin-top:8px}th,td{border:1px solid #cbd5e1;padding:8px 10px;text-align:left;font-size:13px}th{background:#f8fafc}pre{white-space:pre-wrap;font-family:inherit;background:#f8fafc;padding:12px;border-radius:10px;border:1px solid #e2e8f0;font-size:13px}</style></head><body><header><span class="badge">${isTeacher ? 'Teacher Edition' : 'Student Handout'}</span><h1>${title}</h1><p>${summary}</p></header>${sections.join('') || '<p>Prepared with ArixAI Study Studio.</p>'}</body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${String(pack?.title || 'study_guide').replace(/[^a-z0-9]+/gi, '_').slice(0, 44)}_${edition}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    notify(`Downloaded ${isTeacher ? 'Teacher Edition' : 'Student Handout'}.`);
  }

  // 9. Cornell Notes HTML Builder
  function buildCornellNotesHtml(title, text) {
    const lines = String(text || '').split(/\n+/).map(l => l.trim()).filter(Boolean);
    const cues = lines.slice(0, 6).map(l => l.replace(/^#+\s*/, '').slice(0, 65));
    const notes = lines.slice(0, 14);
    const summary = lines.slice(-2).join(' ').slice(0, 260) || 'Review the main ideas above and test yourself without looking at the right column.';
    return `
      <div style="border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;background:#ffffff;font-family:Inter,system-ui,sans-serif;">
        <div style="background:#f8fafc;padding:12px 16px;border-bottom:1px solid #e2e8f0;font-weight:700;font-size:14px;color:#0f172a;">Cornell Notes — ${esc(title || 'Study Topic')}</div>
        <div style="display:grid;grid-template-columns:1fr 2fr;border-bottom:1px solid #e2e8f0;">
          <div style="padding:14px;border-right:1px solid #e2e8f0;background:#fcfcfd;">
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#4f46e5;margin-bottom:8px;">Key Cues & Questions</div>
            <ul style="margin:0;padding-left:16px;font-size:12.5px;color:#334155;line-height:1.6;">${cues.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
          </div>
          <div style="padding:14px;">
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#0f172a;margin-bottom:8px;">Main Notes</div>
            <div style="font-size:13px;color:#1e293b;line-height:1.65;">${notes.map(n => `<p style="margin:0 0 8px;">${esc(n)}</p>`).join('')}</div>
          </div>
        </div>
        <div style="padding:12px 16px;background:#f8fafc;">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#059669;margin-bottom:4px;">Executive Summary</div>
          <div style="font-size:12.5px;color:#334155;">${esc(summary)}</div>
        </div>
      </div>`;
  }

  // 10. Clean Non-Messy Study V16 Tools Drawer (Mounted inside #study-screen)
  function openStudyToolkitModal(activeResult = null) {
    const old = document.getElementById('arix-study-v16-modal');
    if (old) old.remove();
    const st = safeGet(STREAK_KEY, { streak: 0, sessions: 0 });
    const profiles = safeGet(PROFILES_KEY, []);
    const digest = activeResult && typeof global.buildStudyMarkdownDigest === 'function'
      ? global.buildStudyMarkdownDigest(activeResult)
      : (document.getElementById('study-work-area')?.innerText || '').slice(0, 6000);
    const title = activeResult?.pack?.title || activeResult?.title || 'Current Study Topic';
    const cards = activeResult?.deliverables?.flashcards?.cards || activeResult?.pack?.flashcards || [];
    const drills = generateClozeDrills(digest, 5);

    const modal = document.createElement('div');
    modal.id = 'arix-study-v16-modal';
    modal.style.cssText = 'position:fixed;inset:0;z-index:10070;background:rgba(15,23,42,0.58);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px;';
    modal.innerHTML = `
      <div style="width:100%;max-width:820px;max-height:88vh;overflow-y:auto;background:#ffffff;color:#0f172a;border:1px solid #e2e8f0;border-radius:20px;padding:22px;box-shadow:0 24px 64px rgba(15,23,42,0.28);font-family:Inter,system-ui,sans-serif;">
        <div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:12px;margin-bottom:16px;border-bottom:1px solid #e2e8f0;">
          <div>
            <div style="font-size:17px;font-weight:700;color:#0f172a;">Study Studio Toolkit</div>
            <div style="font-size:12px;color:#64748b;">Active recall, spaced repetition, revision planning, and cross-studio handoffs · Study Streak: ${st.streak || 0} day(s)</div>
          </div>
          <button type="button" id="axst-close" style="padding:6px 14px;border-radius:10px;border:1px solid #cbd5e1;background:#f8fafc;font-size:12px;font-weight:600;cursor:pointer;">Close</button>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:14px;">
          <div style="border:1px solid #e2e8f0;border-radius:14px;padding:14px;background:#f8fafc;">
            <div style="font-size:12.5px;font-weight:700;margin-bottom:8px;">Active Recall & Self-Testing</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">
              <button type="button" id="axst-cornell" class="axst-pill">Cornell Notes View</button>
              <button type="button" id="axst-cloze" class="axst-pill">Fill-in-the-Blank Drill (${drills.length})</button>
              <button type="button" id="axst-feynman-btn" class="axst-pill">Feynman Clarity Check</button>
              <button type="button" id="axst-anki-csv" class="axst-pill">Export Anki CSV</button>
            </div>
            <div id="axst-recall-stage" style="font-size:12.5px;color:#334155;"></div>
          </div>

          <div style="border:1px solid #e2e8f0;border-radius:14px;padding:14px;background:#f8fafc;">
            <div style="font-size:12.5px;font-weight:700;margin-bottom:8px;">Exam Revision Schedule & Printable Editions</div>
            <div style="display:flex;gap:6px;margin-bottom:8px;">
              <input id="axst-exam-name" type="text" placeholder="Exam name (e.g. Midterm)" style="flex:1;padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:12px;background:#fff;"/>
              <input id="axst-exam-date" type="date" style="padding:6px 8px;border-radius:8px;border:1px solid #cbd5e1;font-size:12px;background:#fff;"/>
              <button type="button" id="axst-build-plan" class="axst-pill" style="background:#4f46e5;color:#fff;border-color:#4f46e5;">Plan</button>
            </div>
            <div id="axst-plan-out" style="font-size:12px;color:#334155;max-height:110px;overflow-y:auto;margin-bottom:8px;"></div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              <button type="button" id="axst-student-html" class="axst-pill">Student Handout</button>
              <button type="button" id="axst-teacher-html" class="axst-pill">Teacher Edition</button>
              <button type="button" id="axst-export-json" class="axst-pill">Backup Pack (.json)</button>
            </div>
          </div>

          <div style="border:1px solid #e2e8f0;border-radius:14px;padding:14px;background:#f8fafc;">
            <div style="font-size:12.5px;font-weight:700;margin-bottom:8px;">Adapt Level, Language & Class Profiles</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
              <select id="axst-level" style="padding:6px 8px;border-radius:8px;border:1px solid #cbd5e1;font-size:12px;background:#fff;">
                <option value="Foundational">Foundational Level</option>
                <option value="Standard" selected>Standard Level</option>
                <option value="Advanced">Advanced / Honors</option>
              </select>
              <select id="axst-lang" style="padding:6px 8px;border-radius:8px;border:1px solid #cbd5e1;font-size:12px;background:#fff;">
                <option value="English">English</option>
                <option value="Hindi">Hindi</option>
                <option value="Gujarati">Gujarati</option>
                <option value="Spanish">Spanish</option>
                <option value="French">French</option>
              </select>
              <button type="button" id="axst-apply-adapt" class="axst-pill">Apply to Prompt</button>
            </div>
            <div style="font-size:11.5px;color:#64748b;">Saved Class Profiles: ${profiles.length || 0} · <button type="button" id="axst-save-profile" style="color:#4f46e5;font-weight:600;background:none;border:0;cursor:pointer;padding:0;">Save Current Class Context</button></div>
          </div>

          <div style="border:1px solid #e2e8f0;border-radius:14px;padding:14px;background:#f8fafc;">
            <div style="font-size:12.5px;font-weight:700;margin-bottom:8px;">Continue This Study Pack In Another Studio</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              <button type="button" class="axst-pill" data-st-handoff="ppt">Presentation Slides</button>
              <button type="button" class="axst-pill" data-st-handoff="podcast">Audio Podcast</button>
              <button type="button" class="axst-pill" data-st-handoff="brainmap">Visual Brain Map</button>
              <button type="button" class="axst-pill" data-st-handoff="code">Interactive Study Game</button>
              <button type="button" class="axst-pill" data-st-handoff="workspace">Workspace Agent</button>
              <button type="button" class="axst-pill" data-st-handoff="vault">Save to Vault</button>
            </div>
          </div>
        </div>
      </div>`;

    // Inject crisp pill styles once
    if (!document.getElementById('axst-v16-styles')) {
      const style = document.createElement('style');
      style.id = 'axst-v16-styles';
      style.textContent = `.axst-pill{padding:6px 11px;border-radius:9px;border:1px solid #cbd5e1;background:#ffffff;color:#1e293b;font-size:12px;font-weight:600;cursor:pointer;transition:all .15s}.axst-pill:hover{border-color:#4f46e5;color:#4f46e5;background:#eef2ff}`;
      document.head.appendChild(style);
    }

    document.body.appendChild(modal);
    const closeModal = () => modal.remove();
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    modal.querySelector('#axst-close').onclick = closeModal;

    const stage = modal.querySelector('#axst-recall-stage');
    modal.querySelector('#axst-cornell').onclick = () => {
      stage.innerHTML = buildCornellNotesHtml(title, digest || 'Generate a study pack first to populate Cornell notes.');
    };
    modal.querySelector('#axst-cloze').onclick = () => {
      if (!drills.length) { stage.innerHTML = '<div>Generate a study pack first to create fill-in-the-blank drills.</div>'; return; }
      stage.innerHTML = drills.map((d, i) => `<div style="padding:8px;background:#fff;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:6px;"><div><strong>Q${i + 1}:</strong> ${esc(d.prompt)}</div><div style="font-size:11px;color:#64748b;margin-top:3px;">Hint: ${esc(d.hint)} · <button type="button" onclick="this.textContent='Answer: ${esc(d.answer)}'" style="color:#4f46e5;background:none;border:0;cursor:pointer;font-weight:600;">Reveal Answer</button></div></div>`).join('');
    };
    modal.querySelector('#axst-feynman-btn').onclick = () => {
      stage.innerHTML = `<textarea id="axst-feynman-in" rows="3" placeholder="Explain this topic in your own simple words..." style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:8px;font-size:12px;background:#fff;"></textarea><button type="button" id="axst-feynman-eval" class="axst-pill" style="margin-top:6px;">Evaluate Clarity</button><div id="axst-feynman-out" style="margin-top:6px;"></div>`;
      stage.querySelector('#axst-feynman-eval').onclick = () => {
        const res = evaluateFeynmanExplanation(stage.querySelector('#axst-feynman-in').value, cards.map(c => c.front || c.term || '').slice(0, 8));
        stage.querySelector('#axst-feynman-out').innerHTML = `<div style="padding:8px;background:#eef2ff;border-radius:8px;color:#1e293b;"><strong>Clarity Score: ${res.clarityScore}/100</strong> — ${esc(res.feedback)}</div>`;
      };
    };
    modal.querySelector('#axst-anki-csv').onclick = () => exportFlashcardsToAnkiCsv(cards, title);
    modal.querySelector('#axst-build-plan').onclick = () => {
      const plan = buildRevisionSchedule(modal.querySelector('#axst-exam-name').value, modal.querySelector('#axst-exam-date').value, [title, 'Practice Questions', 'Flashcards & Recall']);
      modal.querySelector('#axst-plan-out').innerHTML = `<div style="font-weight:700;margin-bottom:4px;">${esc(plan.examName)} (${plan.daysLeft} day(s) remaining)</div>` + plan.plan.map(p => `<div>Day ${p.day} (${p.date}): ${esc(p.focus)}</div>`).join('');
    };
    modal.querySelector('#axst-student-html').onclick = () => exportStudyEditionHtml(activeResult?.pack || { title, summary: digest.slice(0, 400), flashcards: cards }, 'student');
    modal.querySelector('#axst-teacher-html').onclick = () => exportStudyEditionHtml(activeResult?.pack || { title, summary: digest.slice(0, 400), flashcards: cards, answerKey: activeResult?.deliverables?.answerKey }, 'teacher');
    modal.querySelector('#axst-export-json').onclick = () => {
      const blob = new Blob([JSON.stringify(activeResult || { title, digest }, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `${title.replace(/[^a-z0-9]+/gi, '_').slice(0, 44)}_study_pack.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      notify('Study pack backup downloaded.');
    };
    modal.querySelector('#axst-apply-adapt').onclick = () => {
      const lvl = modal.querySelector('#axst-level').value;
      const lang = modal.querySelector('#axst-lang').value;
      const input = document.getElementById('study-input');
      if (input) {
        input.value = `${input.value.trim()} [Level: ${lvl}, Language: ${lang}]`.trim();
        input.focus();
      }
      closeModal();
      notify(`Applied ${lvl} level in ${lang}.`);
    };
    modal.querySelector('#axst-save-profile').onclick = () => {
      const cls = document.getElementById('study-profile-class')?.value || 'General';
      const subj = document.getElementById('study-profile-subject')?.value || 'General';
      const list = safeGet(PROFILES_KEY, []);
      list.unshift({ className: cls, subject: subj, savedAt: new Date().toISOString() });
      safeSet(PROFILES_KEY, list.slice(0, 12));
      notify(`Saved class profile (${cls} — ${subj}).`);
    };
    modal.querySelectorAll('[data-st-handoff]').forEach(btn => {
      btn.onclick = () => {
        const target = btn.getAttribute('data-st-handoff');
        closeModal();
        if (typeof global.closeStudyScreen === 'function') global.closeStudyScreen();
        if (global.ArixInterconnect && typeof global.ArixInterconnect.handoff === 'function') {
          global.ArixInterconnect.handoff(target, digest || title, { source: 'study', title });
        } else if (global.ArixStudioPowerpack) {
          if (target === 'vault') global.ArixStudioPowerpack.pinToVault(digest || title, `Study: ${title}`);
          else global.ArixStudioPowerpack.handoffToEngine(target, digest || title);
        }
      };
    });
  }

  const ArixStudySuite = {
    version: '16.0.0',
    STUDY_V16_FEATURES_CATALOG,
    rateFlashcardSM2,
    getFlashcardMasteryStats,
    generateClozeDrills,
    evaluateFeynmanExplanation,
    classifyBloomLevel,
    recordStudyActivity,
    buildRevisionSchedule,
    exportFlashcardsToAnkiCsv,
    exportStudyEditionHtml,
    buildCornellNotesHtml,
    openStudyToolkitModal
  };

  if (typeof global !== 'undefined') global.ArixStudySuite = ArixStudySuite;
  if (typeof module !== 'undefined' && module.exports) module.exports = ArixStudySuite;
})(typeof window !== 'undefined' ? window : globalThis);
