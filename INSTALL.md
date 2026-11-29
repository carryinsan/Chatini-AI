ARIXAI NEXUS — Gemini 3.8 Live token protocol fix

Replace these two files in the existing project root:
  .nexus/api/nexus.js
  nexus-live.js

Then commit/push and redeploy the existing Vercel project.

What changed:
- Token provisioning now calls the Gemini Developer API v1beta auth_tokens endpoint.
- Browser WebSocket now connects to the matching v1beta BidiGenerateContentConstrained endpoint.
- Existing server-side provider key lookup, NEXUS auth, Upstash storage, mission functions, and other integrations are retained.
- No new environment variable is introduced.

Google Cloud Console:
- This particular `Unknown name liveConnectConstraints` error is an API schema/version mismatch, not a Google Cloud Console setting.
- Keep using the existing Gemini Developer API key. If the corrected v1beta request then reports an API-key, permission, quota, or model-access error, check the key's owning Google AI Studio project and Gemini API access; do not create a new key merely to fix the schema error.

Validation performed: JavaScript syntax checks and static protocol consistency checks. A live call to Google's service was not performed because the user's private API key is not available to this build environment.
