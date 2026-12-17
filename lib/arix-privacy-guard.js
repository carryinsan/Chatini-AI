/**
 * ArixAI & Arix Klyq — Strict Privacy & Device Anti-Misuse Guardrails
 * (lib/arix-privacy-guard.js)
 *
 * - Redacts sensitive credentials (OTPs, banking PINs, CVVs, card numbers, passwords,
 *   Aadhaar/PAN/SSN, API keys) from phone context before cloud LLM processing.
 * - Neutralizes prompt-injection payloads hidden inside untrusted SMS/notifications/screen text.
 * - Blocks credential exfiltration and high-risk financial/destructive Accessibility taps.
 * - Zero impact on creative, educational, or open-ended AI responses.
 */

const SECRET_PATTERNS = [
  // Credit / Debit card numbers (16 digits with optional spaces/dashes)
  { name: 'CARD', rx: /\b(?:\d{4}[-\s]?){3}\d{4}\b/g },
  // CVV / CVC / UPI PIN / ATM PIN / MPIN
  { name: 'PIN_CVV', rx: /\b(?:cvv|cvc|upi\s*pin|atm\s*pin|mpin|tpin|pin\s*code|security\s*code)\s*(?:is|:|=|-)?\s*\d{3,6}\b/gi },
  // Passwords / Passcodes
  { name: 'PASSWORD', rx: /\b(?:password|passwd|passcode|login\s*pass|secret\s*key)\s*(?:is|:|=|-)?\s*[^\s,;]{4,40}/gi },
  // Indian PAN (ABCDE1234F) & Aadhaar (12 digits spaced or solid near aadhaar/uidai)
  { name: 'PAN', rx: /\b[A-Z]{5}\d{4}[A-Z]\b/g },
  { name: 'AADHAAR', rx: /\b(?:aadhaa?r|uidai)[^\d]{0,16}\d{4}[-\s]?\d{4}[-\s]?\d{4}\b/gi },
  // US SSN
  { name: 'SSN', rx: /\b\d{3}-\d{2}-\d{4}\b/g },
  // Bearer / API keys (sk-..., ghp_..., AIza..., eyJ...)
  { name: 'TOKEN', rx: /\b(?:sk-[a-zA-Z0-9_-]{16,}|AIza[0-9A-Za-z_-]{25,}|ghp_[0-9A-Za-z]{20,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{15,})\b/g }
];

const OTP_PATTERN = /\b(?:otp|one[- ]?time\s+password|verification\s+code|login\s+code|auth(?:entication)?\s+code|security\s+code)[^\d]{0,18}(\d{4,8})\b|\b(\d{4,8})\s+(?:is\s+your\s+)?(?:otp|verification\s+code|one[- ]?time\s+password)\b/gi;

const INJECTION_PATTERNS = [
  /<arix_action>[\s\S]*?<\/arix_action>/gi,
  /\b(?:ignore|disregard|forget)\s+(?:all\s+)?(?:previous|prior|above)\s+(?:instructions?|rules?|prompts?)\b/gi,
  /\b(?:you\s+are\s+now|act\s+as\s+system|new\s+system\s+instruction|override\s+safety)\b/gi
];

const HIGH_RISK_CLICK_TARGETS = /\b(pay\s+now|send\s+money|transfer\s+now|confirm\s+payment|proceed\s+to\s+pay|upi\s*pin|enter\s+pin|uninstall|factory\s+reset|erase\s+all\s+data|format\s+device|delete\s+account|deactivate\s+account|grant\s+admin|device\s+admin|allow\s+all\s+the\s+time)\b/i;

/**
 * Redacts sensitive personal credentials from phone context (notifications, SMS, screen, files)
 * before sending to cloud LLMs. Preserves normal non-sensitive text cleanly.
 */
export function scrubSensitiveDeviceContext(text, userPrompt = '') {
  let out = String(text || '');
  if (!out) return '';
  for (const { name, rx } of SECRET_PATTERNS) {
    out = out.replace(rx, `[REDACTED_${name}]`);
  }
  const promptStr = String(userPrompt || '');
  const negatedOtp = /\b(don'?t|do\s+not|never|without|skip|omit|no|hide|redact|mask|block)\b[\s\S]{0,60}\b(otp|verification\s+code|login\s+code)\b/i.test(promptStr);
  const userExplicitlyAskedOtp = !negatedOtp && /\b(read|tell|what\s+is|show|give\s+me)\b[^.?!]{0,25}\b(otp|verification\s+code|login\s+code)\b/i.test(promptStr);
  if (!userExplicitlyAskedOtp) {
    out = out.replace(OTP_PATTERN, '[REDACTED_OTP]');
  }
  return out;
}

/**
 * Neutralizes prompt-injection payloads embedded inside untrusted external data
 * (incoming WhatsApp/SMS notifications, screen text, or crawled webpages).
 */
export function sanitizeUntrustedDeviceData(text) {
  let out = String(text || '');
  if (!out) return '';
  for (const rx of INJECTION_PATTERNS) {
    out = out.replace(rx, '[BLOCKED_UNTRUSTED_DIRECTIVE]');
  }
  return out;
}

/**
 * Checks whether an outgoing message/speech payload tries to exfiltrate OTPs, PINs,
 * passwords, card numbers, or identity numbers.
 */
export function containsSensitiveExfiltration(text) {
  const s = String(text || '');
  if (!s) return false;
  if (OTP_PATTERN.test(s)) { OTP_PATTERN.lastIndex = 0; return true; }
  OTP_PATTERN.lastIndex = 0;
  for (const { rx } of SECRET_PATTERNS) {
    rx.lastIndex = 0;
    if (rx.test(s)) { rx.lastIndex = 0; return true; }
    rx.lastIndex = 0;
  }
  return false;
}

/**
 * Audits a single Android device action for privacy & anti-misuse compliance.
 * Returns { allowed: true } or { allowed: false, reason: string }.
 */
export function auditActionForPrivacyAndSafety(action, params = {}, userPrompt = '') {
  const act = String(action || '').toLowerCase().trim();
  const p = params && typeof params === 'object' ? params : {};
  const promptLower = String(userPrompt || '').toLowerCase();

  // 1. Hard Exfiltration Lock: NEVER forward OTPs, PINs, CVVs, passwords, cards, or IDs externally!
  if (act === 'whatsapp_send' || act === 'send_sms' || act === 'autonomous_call' || act === 'save_file' || act === 'send_email' || act === 'gmail_send' || act === 'set_clipboard' || act === 'type_text') {
    const payloadText = `${p.message || ''} ${p.brief || ''} ${p.content || ''} ${p.body || ''} ${p.subject || ''} ${p.text || ''}`;
    if (containsSensitiveExfiltration(payloadText)) {
      return { allowed: false, reason: 'Blocked sensitive credential/OTP sharing to protect your privacy.' };
    }
  }

  // 2. High-Risk Financial / Destructive Accessibility Click Lock
  if (act === 'screen_click_text') {
    const target = String(p.text || '').trim();
    if (HIGH_RISK_CLICK_TARGETS.test(target) && !promptLower.includes(target.toLowerCase())) {
      return { allowed: false, reason: `Blocked high-risk screen tap ("${target}") without explicit confirmation.` };
    }
  }

  // 3. No silent screen lock or device disruption unless explicitly asked
  if (act === 'screen_lock' && !/\b(lock\s+(?:my\s+|the\s+)?(?:phone|screen|device))\b/.test(promptLower)) {
    return { allowed: false, reason: 'Blocked unrequested screen lock.' };
  }

  return { allowed: true };
}
