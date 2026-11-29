# ARIXAI NEXUS — website patch

This patch adds the NEXUS web control plane to the existing ArixAI project without replacing the existing chat, Spark/Flux/Oracle gateway, OTP account system, or working page structure.

## What is included

- **NEXUS CORE / Intent Compiler:** converts a natural-language objective into a structured, reviewable plan using the project's configured Gemini or Groq server-side key. It does not execute model-generated instructions directly.
- **NEXUS AMBIENT (website surface):** adds user-initiated tap-to-speak input through browser speech recognition where supported. It does not run a wake word, listen continuously or record in the background.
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

## Required deployment environment variables

Set values from `.env.example` in Vercel before deployment. At minimum, the current sign-in system requires:

- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`
- `ARIX_AUTH_SECRET` (at least 32 characters)
- `BREVO_API_KEY`

NEXUS also needs one server-side model key (`GEMINI_API_KEY` or one of the numbered Gemini keys, or a configured Groq key). Existing chat/Supabase modules use `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` server-side. Admin-only routes use `ARIX_ADMIN_PASSWORD`. The separate ArixLegal browser modules use `SUPABASE_URL` plus `SUPABASE_ANON_KEY`; `/api/public-config` exposes only that public anon key and rejects a value identical to the service-role key.

Do not put a Supabase service-role key, Upstash token, Brevo key or model API key into `window`, HTML, or client JavaScript. The public anon key is designed for browser use but must still be protected by correct Supabase Row Level Security policies.

## Security / migration notes

The supplied source archive contained real-looking provider/database credentials inside API and browser files. This patch removes the embedded values from the updated/migrated paths and reads the required server-side secrets from environment variables. **Rotate any credentials that were present in the uploaded source** before deploying; deleting a key from the new code does not invalidate a previously exposed key.

The old `api/server.js` sample contained simulated authentication and a simulated database authorization success. It is intentionally not shipped as an active route. The old `/api/v1/*` demo gateway returns placeholder-style content and is retired with HTTP 410 rather than continuing to claim that its operations completed.

## Apply

1. Make a backup or commit of the existing project.
2. Extract this ZIP into the project root, preserving the `.nexus` hidden folder.
3. Run `APPLY-NEXUS.ps1` (PowerShell) or `APPLY-NEXUS.sh` (bash) from the project root.
4. Configure the Vercel environment variables listed above.
5. Deploy and test sign-in, `/api/nexus?health=1`, mission creation, mission approval, task status updates and update-feed behaviour.
6. Only after the website is verified, implement the separate native Android companion using the permission registry as a design reference.

The ZIP is a patch, not a full project archive. No Vercel deployment or live-device test is performed by this source-editing operation.
