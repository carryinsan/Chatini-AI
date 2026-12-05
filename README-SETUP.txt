ARIXCHAT — NO-ACCOUNT / GUEST BUILD
==================================

FILES
-----
arixchat.html         -> place at the project root
api/multiplayer.js    -> place at /api/multiplayer.js

WHAT CHANGED
------------
- The page opens directly; it no longer redirects users to the ArixAI app or
  displays a sign-in/account gate.
- The API no longer calls the ArixAI OTP/session validator.
- A new browser receives a signed, Secure, HttpOnly guest cookie lasting
  90 days. The same browser reuses the same pseudonymous guest identity.
- Room creation, invite joining, messages, attachments, reactions, edits,
  deletes, and call signaling continue using server-side identity checks.
- No SQL migration is included; the existing room RPCs/schema are reused.

IMPORTANT IMPLEMENTATION DETAIL
-------------------------------
Users do not register or sign in, and no real email/password is collected.
To preserve the existing Supabase user-ID foreign keys and message ownership
checks, the server automatically creates a pseudonymous internal Supabase Auth
record for each guest identity. This record is not a user-managed account.
Clearing browser cookies or using another browser/device creates a new guest
identity. A room invite can still be used to join a room from that new identity.

REQUIRED SERVER ENVIRONMENT
---------------------------
Set these in Vercel Project Settings -> Environment Variables:

SUPABASE_URL=https://<your-project>.supabase.co
SUPABASE_SECRET_KEY=<NEW server-side Supabase secret/service-role key>

SUPABASE_SERVICE_ROLE_KEY is also accepted as the server-side key variable.
Never use a NEXT_PUBLIC_ variable for this key. Never put it in HTML or client
JavaScript. The server key must have Supabase Auth Admin permissions because
the API provisions pseudonymous guest identities.

HARDCODED SERVER-SIDE FALLBACK
------------------------------
The original Supabase service-role key fallback from the uploaded backend has
been restored in api/multiplayer.js as requested. SUPABASE_SECRET_KEY or
SUPABASE_SERVICE_ROLE_KEY environment variables override that fallback.

The key is used only by the server API file; it is not embedded in the HTML
client. Keep this repository private and do not copy the key into browser-side
JavaScript or a NEXT_PUBLIC_ variable. Anyone who can read a public copy of
the backend source can recover the embedded key; rotate it if it has been
exposed outside your trusted environment.

OPTIONAL: ARIXCALL
------------------
ArixCall signaling requires both server-side variables:
UPSTASH_REDIS_REST_URL
UPSTASH_REDIS_REST_TOKEN
Without them, ordinary room chat can still operate, but call signaling and
ArixID registration will not be available.

USER-FACING SECURITY NOTES
--------------------------
- Anyone who has a valid room invite link can join without an account. Treat
  invite links as private bearer credentials and share them only with people
  who should have access.
- Messages and attachments are stored in the configured Supabase project.
- This build does not provide end-to-end encryption.
- Guest cookies are device/browser-specific and expire after 90 days.

CHECKS RUN
----------
- Backend JavaScript syntax check: passed.
- Frontend inline JavaScript syntax check: passed.
- Guest-session smoke test: passed; first request creates a signed HttpOnly /
  Secure cookie, and a second request with that cookie reuses the same guest
  identity without provisioning a second user.
- Live deployment/Supabase integration was not tested because deployment
  credentials were not provided in this task.
