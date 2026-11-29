# ARIXAI NEXUS — Provider and Gemini Live protocol fix

Apply this incremental patch over the existing NEXUS project root. It changes only:

- `.nexus/api/nexus.js`
- `nexus-live.js`

No new Vercel serverless function is added.

## What changed

1. Gemini ephemeral Live-token creation now uses the Gemini Developer API `v1alpha` endpoint. Google documents ephemeral auth tokens as `v1alpha`-only.
2. The browser connects using `BidiGenerateContentConstrained` on `v1alpha`, which is the required constrained Live API path for ephemeral tokens.
3. Live-token errors now include Google's non-secret error message and HTTP status, instead of hiding the provider response.
4. NEXUS recognizes the Gemini server-side environment aliases already commonly used by the Google Gen AI SDK (`GEMINI_API_KEY*`, `GOOGLE_API_KEY`, `GOOGLE_GENAI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`). No browser key exposure is introduced.
5. The intent compiler now reuses the four existing Groq credentials migrated from the original server-side `api/app-builder.js` module. Their values are preserved and remain only in the server-side `.nexus/api/nexus.js` module; they are not copied into browser files.
6. The compiler uses `gemini-3.8-flash` as its default text-generation model. The Live voice path continues to use `gemini-3.8-live`.

## Apply

Extract the ZIP directly into the same project root used for the previous NEXUS patches and overwrite the two matching files. Then redeploy to Vercel.

No new environment variable is required by this patch. Gemini Live still requires the existing valid server-side Gemini API key already used by the project. If Google rejects it, the API response message is now returned without exposing the key.

## Verification performed

- `node --check .nexus/api/nexus.js`
- `node --check nexus-live.js`
- Confirmed the four migrated Groq key values match the original app-builder set (values deliberately not printed in the test output).
- Confirmed the token endpoint is `v1alpha/auth_tokens`.
- Confirmed the browser WebSocket uses `v1alpha.GenerativeService.BidiGenerateContentConstrained`.
- Confirmed the client JavaScript contains no migrated Groq credential literals.
- ZIP integrity test passed.

Live Google API calls and Vercel deployment were not performed in this environment. The patch corrects the protocol and provider-discovery defects, but cannot validate whether a remote credential has been revoked or whether its Google project has Live API access.
