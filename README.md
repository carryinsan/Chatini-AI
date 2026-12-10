# Arix AI Studio Pro v6 — Personal Intelligence & Adaptive Workspace

Production-grade web platform and serverless API gateway for **Arix AI Studio Pro v6**, delivering deep personal intelligence, strict project-scoped long-term memory, adaptive learning with replaceable per-response feedback, context-aware workspace tooling, predictive workflows, spaced revision, hardened multi-layer security, and zero-env browser extension support.

## Architecture Overview

### Canonical Entry Points
- **`app.html`** *(Canonical Studio Application)*: Full-featured Arix AI Studio Pro v6 web app with strict origin-isolated HTML artifact sandboxing (`srcdoc` without `allow-same-origin`), DOM-safe Google Drive rendering, schema-validated structured artifacts with recoverable error UI, cancellable Sentinel reminders with browser-lifecycle reliability notice, and full v6 Intelligence Hub wiring.
- **`app123.html`** *(Legacy Archive)*: Retained solely for historical comparison; all active development, security fixes, and v6 features target `app.html`.
- **`index.html`**: Marketing landing page.
- **`privacy.html`** & **`testerterms.html`**: Legal and privacy documentation.
- **`sw.js`**: Service worker for caching and cancellable Sentinel reminder scheduling (`SCHEDULE_TASK` and `CANCEL_TASK`).

### Core Modules
- **`lib/arix-v5-engine.js`** *(Exports `ArixV5Core`/`ArixV5UI` + `ArixV6Core`/`ArixV6UI`)*: Complete v6 Personal Intelligence & Adaptive Workspace runtime:
  1. **Personal Intelligence Profile 360**: Structured 8-dimension user model (cognitive style, response length, tone, visual preference, pace, domain strengths, learning style, working hours) with provenance, confidence, and a 2-observation outlier guard.
  2. **Project-Specific Long-Term Memory**: Dedicated per-project memory stores (`v6_project_memories[projectId]`) with strict `projectId` isolation and cross-project separation unless explicitly requested.
  3. **Adaptive Learning Engine 2.0**: Replaceable per-response feedback (`byMessageId`) distinguishing answer quality from task completion, tracking actual reasoning/tool strategy (`strategyUsed`) with 30-day exponential decay.
  4. **Context-Aware Adaptive Dock 2.0**: 14-day recency-weighted tool ranking combining workflow-stage relevance and tool outcome success rate, plus user pin, hide, and lock controls.
  5. **Predictive Workflow Assistant**: Next-step workflow recommendations with 3 autonomy levels (`suggest`, `approve`, `controlled_auto`), allowlist, and full audit trail.
  6. **Cross-Session Continuity 2.0**: Enhanced briefing card surfacing last session, predicted next step, active projects, unfinished tasks (`AI` vs user badges), due spaced reviews, and recent decisions.
  7. **Subject-Wise Expertise Calibration & Spaced Revision**: Per-subject mastery score, review count, spaced next-review scheduling, and one-click Calibration Drill.
  8. **Memory Control Centre**: 5 independent privacy switches (Conversational Memory, Adaptive Learning master switch, Project Memory, Local Persistence, Cloud Sync) plus full JSON data export.
  9. **Intelligent Reminders Engine**: Recurrence (`daily`, `weekly`, `weekdays`), snooze, missed-reminder recovery on boot, quiet hours, timezone tracking, and cancellable SW + page timer registry.
  10. **Personal Workflow Automation**: 5 built-in workflow templates plus custom reusable workflow creation and execution tracking.
  11. **Editable Context Graph with Integrity & Undo**: Inline entity editing, delete confirmation, undo history stack, and atomic node/edge pruning via `validateGraphIntegrity()`.
- **`api/[...path].js`**: Central Vercel serverless gateway routing `/api/*` to `.nexus/api/*` modules with explicit `Content-Security-Policy` headers, `X-Share-Revoke-Token` support, and zero-env extension security.
- **`.nexus/api/auth.js`**: Atomic Redis Lua (`EVAL`) quota enforcement with atomic `INCR`/`DECR` rollback fallback (eliminating check-then-increment race conditions) and shared `enforceAiEndpointAccess()` account/guest quota guard used across AI endpoints (`memory`, `brain-map`, `study-deck`, `task`, `taskplanner`).
- **`.nexus/api/drive.js`**: Binds Google Drive OAuth tokens strictly to authenticated ArixAI accounts (`drive_token:user:<userId>`); `deviceId` is audit metadata only.
- **`.nexus/api/share.js`**: Cryptographic 128-bit share IDs (`sh_<32 hex>`), create-only `NX` storage (`409 Conflict` on collision), owner/revoke-token binding, and `DELETE /api/share` revocation.
- **`.nexus/api/safe.js`** *(Internal Helper)*: Deliberately unmapped in the public gateway registry; never exposed as an HTTP route.
- **`lib/arix-shield/gateway-guard.js`**: Distributed rate-limiting (with dedicated per-route quotas for expensive AI/Drive/Share endpoints), scanner auto-ban, CSP headers, and **zero-env Browser Extension Security**:
  - Strict extension origin format validation (`chrome-extension://<32-char a-p ID>`, `moz-extension://<UUID>`, `safari-web-extension://<UUID>`) with zero environment variables required.
  - **Zero-credential CORS isolation** (`Access-Control-Allow-Credentials` is never emitted to extension origins).
  - Route scoping (`EXTENSION_ALLOWED_ROUTES`) and constant-time `X-Arix-Extension` client proof verification.

### Browser Extensions
- **`chrome-extension/`** *(Canonical Extension)*: Active Manifest V3 Chrome extension target (sends `X-Arix-Extension: arix-gods-eye-v1` automatically).
- **`extension/`** *(Legacy Prototype)*: Preserved for reference (sends `X-Arix-Extension: arix-browser-agent-v1` automatically); release builds should package `chrome-extension/`.

## Environment Variables (Production Hardening)
- `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` (or `UPSTASH_URL` & `UPSTASH_TOKEN`, or `KV_REST_API_URL` & `KV_REST_API_TOKEN`): Enables distributed serverless rate limiting, atomic developer/AI quotas, scanner bans, and auth-failure lockouts across instances.
- Browser extension CORS works **out of the box with zero environment variables** via origin-format validation, zero-credential CORS isolation, route scoping, and the `X-Arix-Extension` client proof header.

## Verification & Testing
Run the full automated verification suite (JS/MJS/CJS syntax checks, inline HTML `<script>` syntax checks, all 22 security/defect regression assertions, and all 10 v6 personal intelligence unit tests):

```bash
npm test
```

Run syntax-only checks:

```bash
npm run lint:syntax
```
