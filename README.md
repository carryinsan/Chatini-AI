# Arix AI Studio Pro v5 — Adaptive Personal Intelligence Platform

Production-grade web platform and serverless API gateway for Arix AI Studio Pro, featuring contextual personal intelligence, a structured Context Graph, adaptive workspace tools, outcome-based learning, cross-device cloud continuity, and a self-healing interactive UI renderer.

## Architecture Overview

### Canonical Entry Points
- **`app.html`** *(Canonical Studio Application)*: Primary full-featured Arix AI Studio Pro v5 web app.
- **`app123.html`** *(Legacy Archive)*: Retained solely for historical comparison; all active development, security fixes, and v5 features target `app.html`.
- **`index.html`**: Marketing landing page.
- **`privacy.html`** & **`testerterms.html`**: Legal and privacy documentation.
- **`sw.js`**: Service worker for caching and deduplicated Sentinel reminder scheduling (with `SCHEDULE_TASK` and `CANCEL_TASK` support).

### Core Modules
- **`lib/arix-v5-engine.js`**: Modular v5 Adaptive Personal Intelligence runtime:
  1. **Adaptive Intelligence Engine**: Contextual per-domain preferences (`programming`, `research`, `writing`, `business`, `study`, `general`), subject knowledge levels with confidence scores, `user_confirmed` vs `inferred` provenance, 90-day auto-expiry of stale inferred items, 3 scoped layers (`Personal`, `Project`, `Session`), and visible *"Adapted for you"* explanations.
  2. **Context Graph**: Searchable, editable, cloud-synced entity graph connecting conversations, projects, documents, goals, decisions, tasks, preferences, and research.
  3. **Adaptive Interface**: Privacy-gated (`Save Data`) tool-usage tracker powering a non-jarring Adaptive Quick-Dock with manual workflow override and reset in Settings.
  4. **Outcome Learning**: Post-answer feedback loop (`Solved`, `Partially`, `Not Solved`, `Different Approach`) persisted and fed into subsequent prompts so Arix repeats what worked and avoids rejected strategies.
  5. **Cross-Session Continuity**: Optional, dismissible *"Pick Up Where You Left Off"* briefing card built on transactional cloud sync.
- **`api/[...path].js`**: Central Vercel serverless gateway routing `/api/*` to `.nexus/api/*` modules (including `/api/auth`, `/api/chat1`, `/api/chat`, `/api/storage`, `/api/memory`, `/api/businesspro`, etc.).
- **`.nexus/api/safe.js`** *(Internal Helper)*: Deliberately unmapped in the public gateway registry; used strictly as an internal safety/utility module and never exposed as an HTTP route.
- **`lib/arix-shield/gateway-guard.js`**: Distributed rate-limiting, scanner auto-ban, and auth-lockout guard backed by Upstash/Vercel KV Redis REST (with bounded in-memory fallback for local dev) plus **zero-env Browser Extension Security**:
  - Validates strict extension origin formats (`chrome-extension://<32-char a-p ID>`, `moz-extension://<UUID>`, `safari-web-extension://<UUID>`) without requiring any environment variable allowlist.
  - Enforces **zero-credential CORS isolation** (`Access-Control-Allow-Credentials` is never emitted to browser extension origins, preventing cross-origin cookie/session exposure).
  - Restricts extension origins to non-sensitive API routes (`EXTENSION_ALLOWED_ROUTES`), permanently blocking admin, storage, OTP, keys, subscription, and analytics routes from extensions.
  - Requires a constant-time verified `X-Arix-Extension` client proof header (or `Authorization: Bearer Arix-...` API key) on non-`OPTIONS` extension requests.

### Browser Extensions
- **`chrome-extension/`** *(Canonical Extension)*: Active Manifest V3 Chrome extension target (sends `X-Arix-Extension: arix-gods-eye-v1` automatically).
- **`extension/`** *(Legacy Prototype)*: Preserved for reference (sends `X-Arix-Extension: arix-browser-agent-v1` automatically); release builds should package `chrome-extension/`.

### NEXUS Module Status
- **`arix-nexus.html`** & **`.nexus/api/*`**: Provides workflow definitions, policy storage, and connector configuration UI. Persistent background workflow execution and third-party OAuth connector runtimes require external worker infrastructure and are clearly surfaced as preview/configuration capabilities.

## Environment Variables (Production Hardening)
- `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` (or `UPSTASH_URL` & `UPSTASH_TOKEN`, or `KV_REST_API_URL` & `KV_REST_API_TOKEN`): Enables distributed serverless rate limiting, scanner bans, and auth-failure lockouts across instances.
- Browser extension CORS works **out of the box with zero environment variables** via origin-format validation, zero-credential CORS isolation, route scoping, and the `X-Arix-Extension` client proof header.

## Verification & Testing
Run the full automated verification suite (JS/CJS syntax checks across all modules, zero-env extension security tests, secret-vault public-key checks, transactional sync checks, asset link checks, and v5 engine unit tests):

```bash
npm test
```

Run syntax-only checks:

```bash
npm run lint:syntax
```
