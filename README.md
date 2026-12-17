# Arix JARVIS V46.2 — Personal AI Exoskeleton & Klyq Android v15.5 Platform

Production-grade web platform, voice runtime, and serverless API gateway for **Arix JARVIS V46.2** (paired with **Arix Klyq Android v15.5**, `versionCode: 155`, `versionName: "15.5-V46.2"`), enforcing Android Keystore-backed ECDSA P-256 Proof-of-Possession v2 (bound to sorted query parameters and canonical SHA-256 body hash), fail-closed key rotation, strict production durability with an opt-in offline test store double, device-token mesh privacy, Personal World Model truth/provenance labels, and explicit separation of live web research retrieval from factual claim verification.

## What's New in Arix JARVIS V46.2 + Klyq Android v15.5

### 1. PoP v2 Bound to Sorted Query + Canonical SHA-256 Body Hash (`lib/jarvis/auth-guard.js`, `.nexus/api/jarvis-mesh.js`)
- Exported **`canonicalizeJson(value)`**, **`computeCanonicalBodySha256(body, method)`**, **`canonicalizePathAndQuery(rawUrl)`**, and **`buildPopCanonicalPayload({ method, url, timestamp, nonce, deviceId, body })`**.
- Canonical PoP v2 signing payload:
  `${METHOD}|${canonicalPathAndSortedQuery}|${timestamp}|${nonce}|${deviceId}|${canonicalBodySha256}`
- **`verifyDeviceProofOfPossession(request, auth, bodyOverride)`** verifies ECDSA P-256 SHA-256 signatures (ASN.1 DER or IEEE-P1363 64-byte) against the v2 payload, validates `X-Device-Body-Sha256` when provided (`401 POP_BODY_HASH_MISMATCH`), checks the ±5 minute timestamp window, and enforces one-time nonce replay protection (`pop_nonce:<deviceId>:<nonce>`).
- **`.nexus/api/jarvis-mesh.js`** enforces PoP v2 on both **`GET /api/jarvis-mesh`** and **`POST /api/jarvis-mesh`** (`ws_ticket`, `register_device` key rotation, `handoff`/`dispatch`/`dispatch_and_wait`, `ack`, `iot_bridge`) for key-bound device tokens.

### 2. Fail-Closed Key Rotation & Strict Production Durability (`lib/jarvis/state-store.js`, `lib/jarvis/auth-guard.js`, `lib/jarvis/durable-workflows.js`, `.nexus/api/jarvis-mesh.js`)
- **`register_device`** key rotation no longer swallows store lookup errors: if `getDevicePublicKey(userId, deviceId)` fails due to a store outage, `.nexus/api/jarvis-mesh.js` fails closed with HTTP `503` `{ ok: false, error: 'POP_KEY_STORE_UNAVAILABLE' }`.
- Exported **`isProductionRuntime()`** (`VERCEL === '1' || NODE_ENV === 'production'`) and enforced `durable === true` on critical writes across `registerDevicePublicKey`, `createWorkflow` / workflow state transitions, `create_pairing_code`, `saveUserMesh`, and `register_device` key persistence (returning `503 DURABLE_STORE_UNAVAILABLE` if durability cannot be guaranteed in production).
- Added an explicit, opt-in offline test-only store double (`NODE_ENV === 'test' && ARIX_TEST_IN_MEMORY_STORE === '1' && VERCEL !== '1' && NODE_ENV !== 'production'`) with TTL support, structured `{ ok: true, durable: true, backend: 'test-memory' }` responses, and **`resetTestInMemoryStore()`** for deterministic offline `npm test` runs without weakening production durability.

### 3. Device-Token Mesh Privacy (`.nexus/api/jarvis-mesh.js`)
- Full account device inventory (`Object.values(mesh.devices)`) on `GET /api/jarvis-mesh` (default `GET`, `action=list_devices`, `action=poll`) is strictly restricted to account-level authentication (`arix_session`, `admin_secret`, `internal_worker`).
- Device-token callers receive only their own bound `device` and its own `pendingCommands`, preventing cross-device inventory enumeration.

### 4. Personal World Model Truth/Provenance Labels (`lib/jarvis/memory-graph.js`)
- **`buildPersonalWorldModel(userId)`** attaches explicit truth/provenance labels (`[verified | source=<source> | conf=<0.xx>]` or `[unverified | source=<source> | conf=<0.xx>]`) to every fact, commitment, visual observation, and contradiction in `summaryText`, and exposes `verified`, `source`, and `confidence` on all structured items.

### 5. Honest Research Retrieval vs. Factual Verification (`lib/jarvis/mcp-registry.js`)
- **`run3TierWebResearch()`** and the `web_research` MCP tool never mark results `verified: true` merely because live search returned URLs.
- Every response returns explicit honesty fields: `liveSearchUsed`, `sourcesFound`, `claimsChecked: false`, `crossChecked: false`, `verified: false`, and `verificationNote`.

### 6. Version Sync
- **`package.json`**: `46.2.0`
- **`.nexus/api/updates.js`**: `serverVersion: "V46.2"`, Android OTA manifest `versionCode: 155`, `versionName: "15.5-V46.2"`.
- **`.nexus/api/jarvis-brain.js`**: `arix-jarvis-brain-v46.2`.

## Verification & Testing

```bash
npm run lint:syntax
NODE_ENV=test ARIX_TEST_IN_MEMORY_STORE=1 npm test
```
