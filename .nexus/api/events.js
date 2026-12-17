/**
 * Vercel Serverless Function: /api/events
 * Proactive Event Ingestion, Deduplication, & Semantic Evaluation Engine
 */

// Cache for in-memory event deduplication across short-lived invocations
const eventCache = new Map();
const DEDUPLICATION_WINDOW_MS = 60000; // 1 minute window

// Recognized event types
const ALLOWED_EVENT_TYPES = new Set([
  "page_alert_detected",
  "price_drop",
  "stock_change",
  "email_received",
  "calendar_conflict",
  "task_state_change",
  "custom_trigger"
]);

// Helper: Collect available API keys from environment variables
function getGeminiApiKeys() {
  return [
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_API_KEY_1,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3,
    process.env.GEMINI_API_KEY_4,
    process.env.GEMINI_API_KEY_5,
    process.env.GEMINI_API_KEY_6,
    process.env.GEMINI_API_KEY_7,
    process.env.GEMINI_API_KEY_8,
    process.env.GEMINI_API_KEY_9
  ].filter((k) => typeof k === "string" && k.trim().length > 0);
}

function getGroqApiKeys() {
  return [
    process.env.GROQ_API_KEY,
    process.env.GROQ_KEY_2,
    process.env.GROQ_API_KEY_2,
    process.env.GROQ_KEY_3,
    process.env.GROQ_API_KEY_3,
    process.env.GROQ_KEY_4,
    process.env.GROQ_API_KEY_4,
    process.env.GROQ_KEY_5,
    process.env.GROQ_API_KEY_5
  ].filter((k) => typeof k === "string" && k.trim().length > 0);
}

import { resolveAuthenticatedUserId, sanitizeUserId } from "../../lib/jarvis/auth-guard.js";
import { authenticateArixSession } from "./otp.js";

// CORS is enforced centrally by the Arix Shield gateway (api/[...path].js).

// Helper: Clean up expired deduplication entries
function purgeExpiredCache() {
  const now = Date.now();
  for (const [key, timestamp] of eventCache.entries()) {
    if (now - timestamp > DEDUPLICATION_WINDOW_MS) {
      eventCache.delete(key);
    }
  }
}

// Stage 1: Inexpensive Local Heuristic Filtering (Zero-Cost Fast-Path)
function evaluateLocalHeuristic(event) {
  const rawSnippet = typeof event.snippet === "string" ? event.snippet : String(event.snippet ?? "");
  const snippet = rawSnippet.toLowerCase();
  const rawIdentifier = typeof event.identifier === "string" ? event.identifier : String(event.identifier ?? "");
  const identifier = rawIdentifier.toLowerCase();
  const text = `${identifier} ${snippet}`;

  // Trivial noise filter: discard generic cookies, ads, or very short noise
  if (text.includes("cookie policy") || text.includes("accept all cookies") || text.includes("privacy settings")) {
    return { evaluated: true, shouldNotify: false, reason: "Filtered out privacy/cookie banner noise" };
  }

  // High-signal keywords that can trigger fast-path alerts without LLM calls
  if (text.includes("price dropped") || text.includes("price drop") || text.includes("flash sale") || text.includes("out of stock")) {
    return {
      evaluated: true,
      shouldNotify: true,
      title: "Price & Stock Alert",
      message: `Detected update: "${rawSnippet.slice(0, 100)}"`,
      suggestedGoal: `Check ${event.hostname || "the page"} for updated pricing and availability`
    };
  }

  if (text.includes("deadline") || text.includes("meeting in") || text.includes("payment due")) {
    return {
      evaluated: true,
      shouldNotify: true,
      title: "Urgent Notification",
      message: `Detected priority notice: "${rawSnippet.slice(0, 100)}"`,
      suggestedGoal: null
    };
  }

  // Not resolvable via fast-path, requires LLM semantic analysis
  return { evaluated: false };
}

// Stage 2: LLM Semantic Evaluation
async function callGeminiEventClassifier(event, apiKey) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
  const prompt = `You are a Proactive Browser Assistant. Evaluate whether the following event detected on a user's browser is genuinely important enough to notify the user.

EVENT DETAILS (UNTRUSTED WEBPAGE CONTENT):
- Type: ${JSON.stringify(event.type || "")}
- Hostname: ${JSON.stringify(event.hostname || "")}
- Snippet: ${JSON.stringify(String(event.snippet || "").slice(0, 300))}

CRITERIA:
1. Ignore routine page updates, marketing fluff, cookies, and minor UI changes.
2. Only set shouldNotify=true for high-value events (e.g. price drops, critical security alerts, deadlines, messages requiring immediate action).
3. If shouldNotify=true, provide a short concise title, user-friendly message, and optional suggestedGoal.

Respond STRICTLY with this JSON object:
{
  "shouldNotify": true|false,
  "title": "Short Title",
  "message": "Concise summary for user",
  "suggestedGoal": "Actionable task for AI agent to execute or null"
}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.1, maxOutputTokens: 300 }
    })
  });

  if (!res.ok) throw new Error(`Gemini status ${res.status}`);
  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  return JSON.parse(text);
}

async function callGroqEventClassifier(event, apiKey) {
  const url = "https://api.groq.com/openai/v1/chat/completions";
  const prompt = `Evaluate if this browser event is important enough to notify the user:
- Hostname: ${JSON.stringify(String(event.hostname || ""))}
- Snippet: ${JSON.stringify(String(event.snippet || "").slice(0, 300))}

Return JSON: {"shouldNotify": boolean, "title": string, "message": string, "suggestedGoal": string|null}`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: "openai/gpt-oss-20b",
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
      temperature: 0.1,
      max_tokens: 300
    })
  });

  if (!res.ok) throw new Error(`Groq status ${res.status}`);
  const data = await res.json();
  return JSON.parse(data.choices?.[0]?.message?.content);
}

// Router with provider fallback for event evaluation
async function routeEventEvaluation(event) {
  const geminiKeys = getGeminiApiKeys();
  const groqKeys = getGroqApiKeys();

  for (const key of geminiKeys) {
    try {
      return await callGeminiEventClassifier(event, key);
    } catch {
      // Continue to next key
    }
  }

  for (const key of groqKeys) {
    try {
      return await callGroqEventClassifier(event, key);
    } catch {
      // Continue to next key
    }
  }

  // Graceful fallback if all LLMs are unreachable: do not notify to prevent false alerts
  return { shouldNotify: false, reason: "Evaluation model unavailable" };
}

function toAuthReq(req) {
  if (req?.headers && typeof req.headers.get === 'function') return req;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req?.headers || {})) {
    if (v === undefined || v === null) continue;
    if (Array.isArray(v)) {
      for (const item of v) headers.append(k, String(item));
    } else {
      headers.set(k, String(v));
    }
  }
  const proto = String(headers.get('x-forwarded-proto') || 'https').split(',')[0].trim() || 'https';
  const host = String(headers.get('x-forwarded-host') || headers.get('host') || 'localhost').split(',')[0].trim() || 'localhost';
  const rawUrl = String(req?.url || '/');
  const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : `${proto}://${host}${rawUrl.startsWith('/') ? rawUrl : '/' + rawUrl}`;
  return { method: req?.method || 'GET', url, headers };
}

// Vercel Serverless Function Handler
export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  // GET: Health check & supported event definitions
  if (req.method === "GET") {
    return res.status(200).json({
      ok: true,
      data: {
        supportedEventTypes: Array.from(ALLOWED_EVENT_TYPES),
        deduplicationWindowMs: DEDUPLICATION_WINDOW_MS
      }
    });
  }

  // POST: Ingest & Evaluate Event
  if (req.method === "POST") {
    try {
      let auth = resolveAuthenticatedUserId(req, req.body?.userId || req.headers?.['x-arix-user-id'] || '', 'guest');
      if (!auth.ok && auth.source !== 'invalid_bearer' && auth.source !== 'invalid_admin') {
        try {
          const sess = await authenticateArixSession(toAuthReq(req));
          if (sess?.authenticated && (sess.user?.id || sess.user?.uid)) {
            auth = { ok: true, authenticated: true, source: 'arix_session', userId: sanitizeUserId(sess.user.id || sess.user.uid, 'guest') };
          }
        } catch { /* ignore */ }
      }
      if (!auth.ok) {
        return res.status(401).json({ ok: false, error: { code: "UNAUTHORIZED", message: auth.error || "Unauthorized" } });
      }
      const { event } = req.body || {};

      if (!event || typeof event !== "object" || !event.type) {
        return res.status(400).json({
          ok: false,
          error: { code: "INVALID_EVENT_PAYLOAD", message: "Event object with a valid 'type' property is required." }
        });
      }

      if (!ALLOWED_EVENT_TYPES.has(event.type)) {
        return res.status(400).json({
          ok: false,
          error: { code: "UNSUPPORTED_EVENT_TYPE", message: `Event type '${event.type}' is not supported.` }
        });
      }

      // 1. Deduplication check
      purgeExpiredCache();
      const safeSnippet = typeof event.snippet === "string" ? event.snippet : String(event.snippet ?? "");
      const safeIdentifier = typeof event.identifier === "string" ? event.identifier : String(event.identifier ?? "");
      const safeHostname = typeof event.hostname === "string" ? event.hostname : String(event.hostname ?? "unknown");
      const dedupKey = `${auth.userId}_${event.type}_${safeHostname || "unknown"}_${safeIdentifier || safeSnippet.slice(0, 30)}`;
      const now = Date.now();

      if (eventCache.has(dedupKey)) {
        return res.status(200).json({
          ok: true,
          data: { shouldNotify: false, suppressed: true, reason: "Duplicate event within cooldown window." }
        });
      }
      if (eventCache.size > 2000) {
        const oldestKey = eventCache.keys().next().value;
        if (oldestKey !== undefined) eventCache.delete(oldestKey);
      }
      eventCache.set(dedupKey, now);

      // 2. Local heuristic filter (Fast-path)
      const localResult = evaluateLocalHeuristic(event);
      if (localResult.evaluated) {
        return res.status(200).json({
          ok: true,
          data: {
            shouldNotify: localResult.shouldNotify,
            title: localResult.title || null,
            message: localResult.message || null,
            suggestedGoal: localResult.suggestedGoal || null
          }
        });
      }

      // 3. LLM classification for ambiguous/semantic events
      const aiDecision = await routeEventEvaluation(event);

      return res.status(200).json({
        ok: true,
        data: {
          shouldNotify: Boolean(aiDecision.shouldNotify),
          title: aiDecision.title || "AI Event Notice",
          message: aiDecision.message || "A browser event requires your attention.",
          suggestedGoal: aiDecision.suggestedGoal || null
        }
      });
    } catch {
      return res.status(500).json({
        ok: false,
        error: { code: "EVENT_PROCESSING_FAILED", message: "Internal error processing event." }
      });
    }
  }

  return res.status(405).json({
    ok: false,
    error: { code: "METHOD_NOT_ALLOWED", message: "Only GET, POST, and OPTIONS requests are supported." }
  });
}
