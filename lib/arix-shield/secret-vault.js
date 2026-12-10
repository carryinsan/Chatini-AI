/**
 * Arix Shield — Zero-Leak Runtime Secret Vault & Universal Output Scrubber
 *
 * Defense-in-depth layer that ensures hardcoded or environment API keys,
 * database tokens, and admin secrets can NEVER leak out through:
 *  - Error messages, stack traces, or upstream provider echo errors
 *  - JSON/text API responses or proxy responses
 *  - Enumerable global objects or accidental serialization
 */
import crypto from 'node:crypto';

// Non-enumerable private vault storage (unreachable via Object.keys / JSON.stringify)
const SEALED_VAULT = new Map();
const REGISTERED_SECRETS = new Set();
const SESSION_MASK = crypto.randomBytes(32);

const SECRET_ENV_NAME_RE = /(?:KEY|TOKEN|SECRET|PASSWORD|PASS|AUTH|CREDENTIAL|WEBHOOK|PRIVATE|SUPABASE|UPSTASH|GROQ|GEMINI|OPENAI|BREVO|STRIPE|RAZORPAY)/i;
const PUBLIC_ENV_NAME_RE = /^(?:NEXT_PUBLIC_|PUBLIC_|ARIX_PUBLIC_|SUPABASE_ANON_KEY$)/i;

// Comprehensive secret token patterns (covers all providers used in ArixAI + common cloud providers)
const UNIVERSAL_SECRET_PATTERNS = [
  { label: 'GROQ_KEY', regex: /\bgsk_[A-Za-z0-9]{16,}\b/g },
  { label: 'GOOGLE_KEY', regex: /\bAIza[0-9A-Za-z\-_]{30,}\b/g },
  { label: 'BREVO_KEY', regex: /\bxkeysib-[0-9A-Za-z\-]{20,}\b/g },
  { label: 'UPSTASH_TOKEN', regex: /\bAY1L[0-9A-Za-z\-_=]{20,}\b/g },
  { label: 'STRIPE_KEY', regex: /\b(?:sk|rk)_(?:live|test)_[0-9A-Za-z]{16,}\b/g },
  { label: 'WEBHOOK_SECRET', regex: /\bwhsec_[0-9A-Za-z]{16,}\b/g },
  { label: 'RAZORPAY_KEY', regex: /\brzp_(?:live|test)_[0-9A-Za-z]{12,}\b/g },
  { label: 'OPENAI_KEY', regex: /\bsk-(?:proj-|svcacct-)?[0-9A-Za-z\-_]{20,}\b/g },
  { label: 'XAI_KEY', regex: /\bxai-[0-9A-Za-z]{20,}\b/g },
  { label: 'AWS_KEY', regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { label: 'HF_TOKEN', regex: /\bhf_[0-9A-Za-z]{20,}\b/g },
  { label: 'RESEND_KEY', regex: /\bre_[0-9A-Za-z]{20,}\b/g },
  { label: 'TAVILY_KEY', regex: /\btvly-[0-9A-Za-z\-_]{16,}\b/g },
  { label: 'PPLX_KEY', regex: /\bpplx-[0-9A-Za-z]{20,}\b/g },
  { label: 'PRIVATE_KEY', regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g },
  { label: 'JWT_SECRET', regex: /\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\b/g },
  { label: 'AUTH_HEADER', regex: /\b(Bearer|Basic)\s+[A-Za-z0-9\-._~+/]{16,}=*/gi },
  { label: 'URL_CREDENTIAL', regex: /([?&](?:api_?key|key|token|secret|password|access_token|auth)=)([^&\s"'<>]{6,})/gi }
];

function isPublicSupabaseAnonJwt(token) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return false;
    const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
    const payload = JSON.parse(payloadJson);
    return payload && payload.role === 'anon' && payload.iss === 'supabase';
  } catch {
    return false;
  }
}

function xorMask(buf) {
  const out = Buffer.allocUnsafe(buf.length);
  for (let i = 0; i < buf.length; i++) {
    out[i] = buf[i] ^ SESSION_MASK[i % SESSION_MASK.length];
  }
  return out;
}

/**
 * Registers a secret string into the scrubber (including URL-encoded & Base64 forms)
 * so it can never be emitted in any response or error message.
 */
export function registerSecret(value) {
  if (typeof value !== 'string') return;
  const trimmed = value.trim();
  if (trimmed.length < 8) return;
  REGISTERED_SECRETS.add(trimmed);
  try {
    const urlEnc = encodeURIComponent(trimmed);
    if (urlEnc !== trimmed && urlEnc.length >= 8) REGISTERED_SECRETS.add(urlEnc);
  } catch { /* ignore */ }
  try {
    const b64 = Buffer.from(trimmed, 'utf8').toString('base64');
    if (b64.length >= 12) REGISTERED_SECRETS.add(b64);
  } catch { /* ignore */ }
}

/**
 * Seals a secret into the in-memory XOR-masked vault and registers it for scrubbing.
 */
export function sealSecret(name, value) {
  if (typeof name !== 'string' || typeof value !== 'string' || !value) return;
  registerSecret(value);
  SEALED_VAULT.set(name, xorMask(Buffer.from(value, 'utf8')));
}

/**
 * Retrieves a sealed secret from the in-memory vault.
 */
export function unsealSecret(name, fallback = '') {
  const masked = SEALED_VAULT.get(name);
  if (!masked) return fallback;
  return xorMask(masked).toString('utf8');
}

// Auto-register any secret-like process.env values at module load time (excluding explicitly public browser keys)
try {
  const env = globalThis.process?.env || {};
  for (const [k, v] of Object.entries(env)) {
    if (PUBLIC_ENV_NAME_RE.test(k)) continue;
    if (typeof v === 'string' && v.trim().length >= 8 && SECRET_ENV_NAME_RE.test(k)) {
      registerSecret(v);
    }
  }
} catch { /* ignore */ }

/**
 * Scrubs all known secret patterns AND registered exact runtime secrets from text.
 * When `allowPublicJwt` is true (used exclusively by /api/public-config), valid Supabase
 * `role: "anon"` JWTs are preserved while `service_role` JWTs and all other secrets are still redacted.
 */
export function scrubSecretsFromText(input, { allowPublicJwt = false } = {}) {
  if (typeof input !== 'string' || !input) return '';
  let out = input;

  for (const { label, regex } of UNIVERSAL_SECRET_PATTERNS) {
    if (label === 'URL_CREDENTIAL') {
      out = out.replace(regex, '$1[REDACTED]');
    } else if (label === 'AUTH_HEADER') {
      out = out.replace(regex, '$1 [REDACTED]');
    } else if (label === 'JWT_SECRET' && allowPublicJwt) {
      out = out.replace(regex, (match) => (isPublicSupabaseAnonJwt(match) ? match : `[REDACTED_${label}]`));
    } else {
      out = out.replace(regex, `[REDACTED_${label}]`);
    }
  }

  for (const secret of REGISTERED_SECRETS) {
    if (out.includes(secret)) {
      out = out.split(secret).join('[REDACTED_SECRET]');
    }
  }

  return out;
}

/**
 * Deeply scrubs secrets from a JSON-serializable object without mutating the original.
 */
export function scrubSecretsFromPayload(payload, depth = 0) {
  if (depth > 24 || payload === null || payload === undefined) return payload;
  if (typeof payload === 'string') return scrubSecretsFromText(payload);
  if (typeof payload !== 'object') return payload;
  if (Array.isArray(payload)) {
    return payload.map(item => scrubSecretsFromPayload(item, depth + 1));
  }
  const clean = {};
  for (const [k, v] of Object.entries(payload)) {
    clean[k] = scrubSecretsFromPayload(v, depth + 1);
  }
  return clean;
}
