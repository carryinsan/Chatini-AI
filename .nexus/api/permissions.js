import crypto from 'node:crypto';
import { kvGetJson, kvSetJson } from '../../lib/jarvis/state-store.js';
/**
 * Vercel Serverless Function: /api/permissions
 * Security Firewall  & Permission Policy Engine
 */

// Permitted authorization decisions
const VALID_DECISIONS = new Set(["ALLOW", "ASK", "BLOCK"]);

// High-risk semantic keywords that automatically escalate actions to ASK or BLOCK
const SENSITIVE_KEYWORDS = [
  "buy",
  "purchase",
  "pay",
  "payment",
  "order",
  "checkout",
  "credit card",
  "cvv",
  "password",
  "secret",
  "token",
  "delete",
  "remove",
  "erase",
  "transfer",
  "submit",
  "send message",
  "send email"
];

// Global baseline policy rules by action category
const DEFAULT_GLOBAL_POLICIES = {
  read_page: "ALLOW",
  extract: "ALLOW",
  scroll: "ALLOW",
  wait: "ALLOW",
  go_back: "ALLOW",
  finish: "ALLOW",
  navigate: "ALLOW",
  click: "ASK",
  type: "ASK",
  select: "ASK",
  request_approval: "ASK"
};

// Domain-specific conservative overrides
const DOMAIN_SPECIFIC_POLICIES = {
  "mail.google.com": {
    read_page: "ALLOW",
    extract: "ALLOW",
    type: "ALLOW",
    click: "ASK",
    send: "ASK",
    delete: "BLOCK"
  },
  "github.com": {
    read_page: "ALLOW",
    extract: "ALLOW",
    click: "ALLOW",
    type: "ALLOW",
    merge: "ASK",
    delete: "BLOCK"
  }
};

// Upstash Redis-backed policy registry with in-memory fallback
const PERMISSIONS_KV_KEY = 'permissions:custom_rules';
const customPolicyStore = new Map();

async function loadCustomPolicies() {
  const stored = await kvGetJson(PERMISSIONS_KV_KEY, null);
  if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
    customPolicyStore.clear();
    for (const [k, v] of Object.entries(stored)) {
      if (VALID_DECISIONS.has(v)) customPolicyStore.set(k, v);
    }
  }
  return customPolicyStore;
}

async function persistCustomPolicy(ruleKey, decision) {
  await loadCustomPolicies();
  customPolicyStore.set(ruleKey, decision);
  await kvSetJson(PERMISSIONS_KV_KEY, Object.fromEntries(customPolicyStore.entries()), 0);
}

function isAdminAuthorized(req) {
  const expectedAdmin = String(process.env.ARIX_ADMIN_PASSWORD || process.env.ADMIN_PASSWORD || '').trim();
  const providedAdmin = String(req?.headers?.['x-admin-password'] || '').trim();
  if (!expectedAdmin || !providedAdmin) return false;
  const a = Buffer.from(providedAdmin, 'utf8');
  const b = Buffer.from(expectedAdmin, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// CORS is enforced centrally by the Arix Shield gateway (api/[...path].js).

// Helper: Strict hostname normalization to prevent spoofing and domain confusion
function normalizeHostname(rawHostname) {
  if (!rawHostname || typeof rawHostname !== "string") return "unknown";
  
  let host = rawHostname.trim().toLowerCase();
  
  // Strip protocol if erroneously passed
  host = host.replace(/^https?:\/\//i, "");
  // Strip path or port
  host = host.split("/")[0].split(":")[0];
  
  // Remove leading www.
  if (host.startsWith("www.")) {
    host = host.slice(4);
  }

  return host || "unknown";
}

// Helper: Safe domain hierarchy matching
function matchDomainPolicy(hostname, policyMap) {
  if (policyMap[hostname]) {
    return policyMap[hostname];
  }

  // Check parent domains (e.g. sub.example.com -> example.com)
  const parts = hostname.split(".");
  for (let i = 1; i < parts.length - 1; i++) {
    const parentDomain = parts.slice(i).join(".");
    if (policyMap[parentDomain]) {
      return policyMap[parentDomain];
    }
  }

  return null;
}

// Helper: Check if action description or target contains high-risk triggers
function containsSensitiveKeywords(actionDetails) {
  if (!actionDetails || typeof actionDetails !== "object") return false;

  const corpus = [
    actionDetails.description || "",
    actionDetails.text || "",
    actionDetails.target?.description || "",
    actionDetails.target?.text || "",
    actionDetails.target?.selector || ""
  ].join(" ").toLowerCase();

  return SENSITIVE_KEYWORDS.some((kw) => corpus.includes(kw));
}

// Central Policy Evaluation Logic
function evaluateActionPolicy(actionType, hostname, actionDetails = {}) {
  const normHost = normalizeHostname(hostname);

  // 1. Mandatory override for explicitly requested approvals
  if (actionType === "request_approval") {
    return { decision: "ASK", reason: "Action explicitly marked for human approval." };
  }

  // 2. High-risk keyword escalation
  if (containsSensitiveKeywords(actionDetails)) {
    if (actionType === "click" || actionType === "type" || actionType === "navigate") {
      return { decision: "ASK", reason: "Action interacts with sensitive or financial operations." };
    }
  }

  // 3. Check dynamic remembered rules first
  const customKey = `${normHost}:${actionType}`;
  if (customPolicyStore.has(customKey)) {
    const customDecision = customPolicyStore.get(customKey);
    return { decision: customDecision, reason: "Evaluated against user-defined policy rule." };
  }

  // 4. Check domain-specific security rules
  const domainPolicy = matchDomainPolicy(normHost, DOMAIN_SPECIFIC_POLICIES);
  if (domainPolicy && domainPolicy[actionType]) {
    return { decision: domainPolicy[actionType], reason: `Evaluated against domain policy for ${normHost}.` };
  }

  // 5. Fallback to global baseline policy
  const defaultDecision = DEFAULT_GLOBAL_POLICIES[actionType] || "ASK";
  return { decision: defaultDecision, reason: "Evaluated against global default policy." };
}

// Vercel Serverless Function Handler
export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  // GET: Return public defaults unauthenticated; require admin auth to expose custom/admin rules
  if (req.method === "GET") {
    const adminAuthed = isAdminAuthorized(req);
    const activeCustomRules = [];
    if (adminAuthed) {
      await loadCustomPolicies();
      customPolicyStore.forEach((decision, key) => {
        const [hostname, actionType] = key.split(":");
        activeCustomRules.push({ hostname, actionType, decision });
      });
    }

    return res.status(200).json({
      ok: true,
      data: {
        globalDefaults: DEFAULT_GLOBAL_POLICIES,
        domainPolicies: DOMAIN_SPECIFIC_POLICIES,
        ...(adminAuthed ? { customRules: activeCustomRules } : {})
      }
    });
  }

  // POST: Evaluate permission or update policy rules
  if (req.method === "POST") {
    try {
      const body = req.body || {};
      const operation = body.operation || "EVALUATE";

      // Case A: Update / Save custom remembered policy rule (requires auth header)
      if (operation === "SET_RULE" || body.action === "SAVE_POLICY") {
        if (!isAdminAuthorized(req)) {
          return res.status(401).json({ ok: false, error: { code: "UNAUTHORIZED", message: "Valid admin authentication required to modify permission rules." } });
        }
        const { hostname, actionType, decision } = body;

        if (!hostname || !actionType || !VALID_DECISIONS.has(decision)) {
          return res.status(400).json({
            ok: false,
            error: { code: "INVALID_RULE_PARAMETERS", message: "hostname, valid actionType, and decision (ALLOW/ASK/BLOCK) are required." }
          });
        }

        const normHost = normalizeHostname(hostname);
        const ruleKey = `${normHost}:${actionType}`;
        await persistCustomPolicy(ruleKey, decision);

        return res.status(200).json({
          ok: true,
          data: {
            saved: true,
            rule: { hostname: normHost, actionType, decision }
          }
        });
      }

      // Case B: Evaluate action permission (default)
      const actionType = body.actionType || body.action?.type;
      const hostname = body.hostname || "unknown";
      const actionDetails = body.actionDetails || body.action || {};

      if (!actionType || typeof actionType !== "string") {
        return res.status(400).json({
          ok: false,
          error: { code: "MISSING_ACTION_TYPE", message: "actionType string is required for evaluation." }
        });
      }

      await loadCustomPolicies();
      const { decision, reason } = evaluateActionPolicy(actionType, hostname, actionDetails);

      return res.status(200).json({
        ok: true,
        decision,
        reason,
        hostname: normalizeHostname(hostname),
        actionType
      });
    } catch {
      // Conservative fail-safe: Default to ASK on unexpected failure without leaking internal error details
      return res.status(500).json({
        ok: false,
        decision: "ASK",
        error: {
          code: "PERMISSION_EVALUATION_ERROR",
          message: "Failed to evaluate permission policy safely. Defaulted to ASK."
        }
      });
    }
  }

  return res.status(405).json({
    ok: false,
    error: { code: "METHOD_NOT_ALLOWED", message: "Only GET, POST, and OPTIONS requests are supported." }
  });
}
