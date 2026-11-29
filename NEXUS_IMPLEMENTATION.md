# ARIXAI NEXUS — website patch

This Gemini Live update is an incremental overlay for the previously supplied ARIXAI NEXUS website patch. Apply it on top of that NEXUS version; it contains only the changed and new files, not a replacement project.

This patch adds the NEXUS web control plane to the existing ArixAI project without replacing the existing chat, Spark/Flux/Oracle gateway, OTP account system, or working page structure.

## What is included

- **NEXUS CORE / Intent Compiler:** converts a natural-language objective into a structured, reviewable plan using the project's configured Gemini or Groq server-side key. It does not execute model-generated instructions directly.
- **NEXUS AMBIENT (Gemini Live website surface):** connects to Google Gemini 3.8 Live over a persistent WebSocket using a short-lived, single-use ephemeral token provisioned by the authenticated NEXUS backend. Live microphone audio is converted to 16 kHz PCM and streamed directly to Google; model audio is decoded and played aloud in the browser. Input/output transcription is shown in the session transcript. The user must press Start Live voice and grant microphone access; there is no always-on wake word or locked-screen microphone in this web patch.
- **Live multimodal input:** allows a user to explicitly share a still image or start the camera. Camera frames are sent as JPEG images at approximately 1 frame per second. The camera session is closed before the provider's shorter audio-plus-video session limit. Standard Gemini 3.8 Live returns native audio (plus transcription), not a generated video avatar.
- **Live tool calling:** Google Search grounding is declared in the Live session. Two real function tools are available: `create_nexus_mission` compiles and saves a real account-owned mission proposal awaiting the user's review; `get_nexus_status` reports real stored mission/task counts. Tool calls are handled manually by the client and their actual results are returned to Gemini. The model cannot directly dispatch unsupported Android or external actions.
- **Spoken task updates:** when the user enables Speak task updates, completed/saved/status changes are announced through an active Gemini Live voice session; when Live is disconnected, supported foreground browsers use their built-in speech synthesis. Browser speech is not a background or locked-screen notification service.
- **Mission Control:** saves plans against the signed-in ArixAI account, requires an explicit approval action, records per-action status, and records what was actually completed.
- **NEXUS FLOW:** saves reusable WHEN / IF / UNLESS workflows, supports natural-language revisions, keeps a short revision history, and can undo the last revision.
- **Tasks & reminders:** locally stored tasks can be completed, reopened, or dismissed. Due times are recorded when the compiler returns a valid date.
- **MINDGUARD:** stores app/category goals, time limits, focus windows and exceptions as personal policies. The web app does not claim to measure device usage or enforce app blocking.
- **15 capability domains:** communication, schedule, wellbeing, knowledge, learning, files, environment, finance, travel, media, device, shopping, business, automation and personal intelligence.
- **NEXUS TRUST:** per-domain autonomy settings, approval boundaries, audit records and account-level NEXUS deletion.
- **Universal Permission Centre:** the requested Android runtime permissions, special app access, user-enabled services, default-app roles, user-mediated document/photo pickers, AppFunctions compatibility, normal/foreground-service declarations, Health Connect access and system-restricted examples are catalogued with their grant mechanism.
- **Connector Fabric:** Gmail, Calendar, Android companion, Health Connect and smart-home connectors are represented as unavailable until a real authorised integration is configured.
- **Server-side update feed:** app announcements are retrieved through `/api/updates`; Redis bearer credentials are no longer placed in browser code.

## What this website release does not claim to do

This is the website-first delivery. It is not an Android APK and it cannot directly:

- inspect app usage, block Instagram/YouTube or toggle native focus settings;
- read other apps' notifications, capture the screen, keep a wake-word microphone open, or act as the default Android assistant;
- execute Gmail, Calendar, WhatsApp, payment, shopping, Health Connect or smart-home actions without their real provider/device integration;
- run recurring flows while the browser is closed or the phone is off.

Android device-dependent actions are recorded with a `waiting_for_android` status; external actions are recorded with `waiting_for_connector`. Flow definitions are persisted, but they remain definitions until a real persistent scheduler and native trigger adapter are deployed. Reports use NEXUS database records only and explicitly exclude unknown device usage.

This boundary is intentional. `UsageStatsManager` requires the `PACKAGE_USAGE_STATS` declaration and user approval through Android Settings. Android AppFunctions are available from API 36, but cross-app execution requires privileged permission for the caller. Google Play policy also prohibits Accessibility API from being used to power autonomous decision-making agents. See Android's current documentation and Google Play's policy before implementing the native companion.

## Vercel function consolidation

The supplied archive contained 40+ top-level `api/*.js` files. The patch moves the existing handlers and helper modules under `.nexus/api/` and exposes one Vercel entrypoint: `api/[...path].js`. The original URL pattern `/api/<route>` is dispatched to the corresponding original handler. This is a normal consolidation of function entrypoints, not an attempt to evade Vercel's limits.

`vercel.json` includes `.nexus/api/**` in the catch-all function bundle. `NEXUS` and the server-side update feed use that same entrypoint. After extracting the ZIP at the project root, run `APPLY-NEXUS.ps1` on Windows or `APPLY-NEXUS.sh` on macOS/Linux. The script removes the original root-level API function files while retaining `api/[...path].js`; this removal is required because ZIP extraction does not delete obsolete files.

## Deployment configuration

The original project’s hardcoded server-side credentials have been restored as compatibility fallbacks in the migrated API modules. Therefore, the following are **not required as Vercel environment variables** for the original setup: `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `BREVO_API_KEY`, `ARIX_AUTH_SECRET`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`. Matching environment variables, when present, override the original fallback values. These credentials remain inside server-side API modules and are not copied into browser JavaScript or HTML.

Gemini Live still needs one valid server-side Gemini API key from the existing environment configuration (`GEMINI_API_KEY` or one of `GEMINI_API_KEY_1` through `GEMINI_API_KEY_9`). The Live model defaults to `gemini-3.8-live`; `ARIX_NEXUS_LIVE_MODEL` is an optional override. Do not put long-lived provider keys in browser code. Provider quotas, rate limits and availability still apply.

`SUPABASE_ANON_KEY` remains optional and is only for browser-side Supabase clients such as ArixLegal; it must be the public anon/publishable key, never a service-role key. Admin environment overrides are optional because the original server-side fallback is retained.

## Security / migration notes

The supplied source archive contained real-looking provider/database credentials inside API and browser files. This patch removes the embedded values from the updated/migrated paths and reads the required server-side secrets from environment variables. **Rotate any credentials that were present in the uploaded source** before deploying; deleting a key from the new code does not invalidate a previously exposed key.

The old `api/server.js` sample contained simulated authentication and a simulated database authorization success. It is intentionally not shipped as an active route. The old `/api/v1/*` demo gateway returns placeholder-style content and is retired with HTTP 410 rather than continuing to claim that its operations completed.

## Apply

1. Make a backup or commit of the project.
2. Extract this incremental ZIP into the existing NEXUS project root, preserving the `.nexus` hidden folder and allowing the seven included files to overwrite their matching versions.
3. Do **not** rerun the initial `APPLY-NEXUS` migration script when the base NEXUS patch is already installed; this update adds no new API entrypoint.
4. Confirm `ARIX_NEXUS_LIVE_MODEL=gemini-3.8-live` and one existing server-side `GEMINI_API_KEY` variable are set in Vercel.
5. Deploy and test sign-in, `/api/nexus?health=1`, then press Start Live voice and verify microphone consent, model audio response, transcripts, mission creation and the spoken task-update setting.
6. Only after the website is verified, implement the separate native Android companion using the permission registry as a design reference.

## Gemini Live implementation notes and limits

The website uses the Gemini Live API's documented client-to-server WebSocket pattern with a backend-minted ephemeral token. The server sends the long-lived Gemini API key only to Google's token-provisioning endpoint; the browser receives only the short-lived token. Token issuance is rate-limited per signed-in account and uses the existing Upstash Redis store. The browser handles Live function responses itself, as required by the Live API.

The browser's Live integration uses the Gemini API Developer API endpoint and supports voice input/output, typed messages within an active Live session, explicit image sharing, low-rate camera-frame sharing, Google Search grounding and the two NEXUS mission/status functions. On this endpoint the configured response modality is `AUDIO`; output transcription supplies text for the transcript and accessibility.

**Live Avatar clarification:** Google documents a genuine 24 FPS synchronized video-avatar output for Gemini 3.8 Live on the separate Gemini Enterprise Agent Platform / Vertex AI path, configured with `response_modalities: ["VIDEO"]` and `avatar_config`. That endpoint uses a regional Google Cloud WebSocket and OAuth 2.0 bearer authentication, unlike the Developer API key + ephemeral-token route used above. The uploaded project contains no Google Cloud project/location, service-account OAuth configuration, or long-lived WebSocket relay. Therefore this patch does not claim to enable Live Avatar, and it deliberately does not substitute a simulated avatar. The existing spoken Live session and user-shared camera input work on the Developer API route; an enterprise Live Avatar relay is a separate deployment requirement.

The Gemini API Live documentation currently lists 128K context for native-audio sessions, a 15-minute audio-only session limit, and a 2-minute audio-plus-video session limit. This patch conservatively disconnects before those session windows and asks the user to start another session rather than silently claiming indefinite sessions. Gemini API quotas and pricing vary by account and model; the application does not bypass provider rate limits. The separate Vertex AI model catalogue lists a 128K input / 64K output budget for its Cloud Live Avatar model path; those limits should not be assumed for the Developer API endpoint used by this patch.

The uploaded archive contains only the website patch, not an Android Studio project. Therefore this update does not implement Android `VoiceInteractionService`, lock-screen wake word, WorkManager/AlarmManager scheduled execution, call placement, WhatsApp send, system app blocking, notification listener, background spoken alerts, or access to arbitrary phone storage. The `ArixNative` bridge can report whether a companion exists, but no native companion source was supplied to extend. These operations remain unavailable until the separately built Android companion and corresponding approved integrations exist. Likewise, Gmail, Calendar and WhatsApp operations are not executed by Gemini Live unless real authenticated connectors are implemented.

The ZIP is a patch, not a full project archive. No Vercel deployment, real provider handshake, or live-device test is performed by this source-editing operation.


## Authentication and Live microphone fix (2026-11-29)

This corrective patch restores the original server-side credential fallbacks that were present in the supplied Chatini-AI source for OTP, the Upstash quota gateway, account-key registry, Drive token store, telemetry, admin dashboard, and subscription handlers. Existing Vercel environment variables still override those fallback values; they are no longer mandatory for the original hardcoded configuration. The NEXUS storage and Live mission API also use the same existing server-side fallback values. Provider/storage credentials remain in server API modules and are not added to browser JavaScript or HTML.

The Live voice client now reports the actual browser media failure rather than displaying the raw `Permission denied` string. NEXUS responses explicitly allow same-origin microphone and camera use. Start Live voice still requires the user to grant microphone access in the browser and operating system. This patch cannot override a previously denied browser/OS permission. In Chrome, open the site controls beside the address bar, set Microphone to Allow, reload, and retry.
