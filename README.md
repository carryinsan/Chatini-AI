# Arix AI Studio Pro v7 — Adaptive Personal AI Workspace

Production-grade web platform and serverless API gateway for **Arix AI Studio Pro v7**, combining a unified 10-dimension personal intelligence engine, 4-layer semantic memory with strict project isolation, 5-signal outcome learning, a multi-step workflow execution engine with approval checkpoints and rollback, persistent server-backed reminders, Adaptive Dock 3.0, interactive expertise calibration quizzes, versioned deliverables, hardened multi-layer security, and zero-env browser extension support.

## Architecture Overview

### Canonical Entry Points
- **`app.html`** *(Canonical Studio Application)*: Full-featured Arix AI Studio Pro v7 web app with:
  - Strict origin-isolated HTML artifact sandboxing (`srcdoc` without `allow-same-origin`).
  - Hardened `<arix_canvas>` visual studio featuring overflow-safe card containment (no text bleeding), prose-aware KaTeX math guarding (prevents English sentences from collapsing into math italics), and an automatic WCAG contrast normalizer (eliminates white-on-white or dark-on-dark camouflage).
  - Consistent privacy enforcement across both legacy (`persistProfile`) and v7 (`saveProfileSafe`, `cloudEnabled`) paths, including immediate `localStorage.removeItem('Arix_user_profile')` when Local Persistence is disabled.
  - DOM-safe Google Drive rendering, schema-validated structured artifacts with recoverable error UI, and cancellable Sentinel reminders.
- **`sw.js`**: Service worker for caching, `CANCEL_TASK` cancellation, and automatic recurring reminder rescheduling (`daily`, `weekly`, `monthly`, `weekdays`, `custom`) with `REMINDER_FIRED` client sync.
- **`package.json`**: Version `7.0.0`.

### Core Modules
- **`lib/arix-v5-engine.js`** *(Exports `ArixV5Core`/`ArixV5UI`, `ArixV6Core`/`ArixV6UI`, `ArixV7Core`/`ArixV7UI`)*:
  1. **Unified Personal Intelligence Engine (10 Dimensions)**: `communication_tone`, `answer_depth`, `technical_complexity`, `working_style`, `preferred_deliverables`, `decision_style`, `initiative_level`, `priority_balance`, `learning_style`, and `tool_preference` with per-domain overrides, provenance, confidence, and a 2-observation outlier guard.
  2. **Intelligent Memory 2.0 (4 Layers)**: `Personal`, `Project` (strictly isolated by `activeProjectId`), `Session`, and `Task` layers with token-relevance + time/confidence decay retrieval, contradiction & outdated-decision detection, and uncertain-fact confirmation queue.
  3. **Real Outcome-Learning Engine**: Captures independent Task Completion, Answer Quality (`Accurate`/`Inaccurate`), Explanation Level, and Length Fit (preserving prior saved selections), linked with `modelId`, `toolUsed`, `domain`, and `strategyUsed`.
  4. **Multi-Step Workflow Execution Engine**: Real step-by-step runner (`createWorkflowRun`, `executeNextWorkflowStep`, `approveWorkflowStep`, `pauseWorkflowRun`, `rollbackWorkflowRun`) with `{{prev.output}}` chaining, human approval checkpoints, pause/resume, retry, rollback, and execution history.
  5. **Adaptive Dock 3.0**: HTML5 drag-and-drop custom ordering, working Hide (`×`), Unhide, Pin, Lock Current Order (preserving exact visible layout), Reset to Default, and outcome-aware tool success ranking wired from `toolUsed`.
  6. **Genuine Expertise & Learning Engine**: Interactive 3-question Calibration Quiz modal (`openCalibrationQuizModal` / `evaluateCalibrationQuiz`) that computes actual accuracy, records passed and failed attempts, tracks weak areas, and only increases mastery when passed (`>= 66%`).
  7. **Deliverable-First Versioned Artifacts**: Persistent `v7_artifacts` store with version history, rollback, project association, and one-click save from chat responses.
  8. **Adaptive Home & Cross-Session Continuity 2.0**: Tracks `lastSessionAt` / `previousSessionAt`, respects strict `activeProjectId` scoping (never mixing unrelated project decisions when no project is active), and surfaces active project, pending workflow approvals, unfinished tasks, versioned artifacts, due reviews, and recent decisions.
  9. **Adaptive Onboarding**: Dismissible 2-preference quick-start card for new users with full override control.
  10. **Complete Personal Data Export**: Exports legacy profile, chats, projects, Sentinel reminders, and all v5/v6/v7 intelligence, graph, artifact, and workflow data as JSON.
- **`.nexus/api/chat1.js`**: Respects the master Adaptive Intelligence switch by suppressing **both** legacy `userProfile` and v5/v6/v7 adaptive signals when disabled, and injects v7 Memory 2.0 layers when enabled.
- **`.nexus/api/task.js`**: Parses natural-language reminders and provides persistent Upstash Redis server-side storage (`list`, `upsert`, `snooze`, `complete`, `delete`, duplicate prevention, and DST-safe recurrence) paired with honest best-effort browser notification delivery when ArixAI or its service worker is active.
- **`.nexus/api/auth.js`, `.nexus/api/memory.js`, `.nexus/api/drive.js`, `.nexus/api/share.js`, `lib/arix-shield/gateway-guard.js`**: Atomic Redis Lua quotas, account-bound Drive OAuth tokens, cryptographic create-only (`NX`) revocable shares, strict CSP headers, and **zero-env Browser Extension Security** (no environment-variable allowlist required).

## Verification & Testing
Run the full automated verification suite (JS/MJS/CJS syntax, inline HTML classic & module `<script>` syntax, all 19 v7 bug regressions, all 3 UI rendering fixes, all 11 v7 flagship unit tests, all 22 v6 security fixes, and zero-env extension security):

```bash
npm test
```
