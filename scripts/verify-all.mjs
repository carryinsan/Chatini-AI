#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const syntaxOnly = process.argv.includes('--syntax-only');

let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (cond) {
    passed++;
  } else {
    failed++;
    console.error('FAIL:', msg);
  }
}

function walkJs(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkJs(full, out);
    else if (entry.name.endsWith('.js') || entry.name.endsWith('.mjs') || entry.name.endsWith('.cjs')) out.push(full);
  }
  return out;
}

// 1. Syntax check all JS/MJS/CJS files
const jsFiles = walkJs(ROOT);
for (const file of jsFiles) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
    passed++;
  } catch (err) {
    failed++;
    console.error('SYNTAX FAIL:', path.relative(ROOT, file), err.stderr?.toString() || err.message);
  }
}

if (syntaxOnly) {
  console.log(`Syntax check complete: ${passed} passed, ${failed} failed.`);
  process.exit(failed ? 1 : 0);
}

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

// 2. Gateway registry, auth handler export & internal helper documentation
const gateway = read('api/[...path].js');
assert(gateway.includes("'auth':") && gateway.includes(".nexus/api/auth.js"), 'Gateway registers /api/auth');
assert(gateway.includes('safe.js'), 'Gateway documents internal safe.js helper');
assert(gateway.includes('inspectExtensionRequest') && gateway.includes('X-Arix-Extension'), 'Gateway enforces zero-env extension security & allows X-Arix-Extension header');

const authMod = await import('file://' + path.join(ROOT, '.nexus/api/auth.js'));
assert(typeof authMod.default === 'function', '.nexus/api/auth.js exports a default HTTP handler');
const authGetRes = await authMod.default(new Request('https://arix-ai.vercel.app/api/auth', { method: 'GET' }));
assert(authGetRes.status === 200, 'GET /api/auth returns HTTP 200');
const authPutRes = await authMod.default(new Request('https://arix-ai.vercel.app/api/auth', { method: 'PUT' }));
assert(authPutRes.status === 405, 'PUT /api/auth returns HTTP 405');

// 3. Distributed rate limiter & zero-env extension security (no ARIX_ALLOWED_EXTENSION_IDS anywhere)
const guardSrc = read('lib/arix-shield/gateway-guard.js');
const readmeSrc = read('README.md');
assert(!guardSrc.includes('ARIX_ALLOWED_EXTENSION_IDS'), 'ARIX_ALLOWED_EXTENSION_IDS removed from gateway-guard.js');
assert(!readmeSrc.includes('ARIX_ALLOWED_EXTENSION_IDS'), 'ARIX_ALLOWED_EXTENSION_IDS removed from README.md');
assert(guardSrc.includes('UPSTASH_REDIS_REST_URL') && guardSrc.includes('redisIncrWindow'), 'Gateway guard supports Redis distributed rate limiting');
assert(guardSrc.includes("redisCmd('SET', `arix:ban:${ip}`"), 'Scanner strikes persist distributed bans to Redis');

const guardMod = await import('file://' + path.join(ROOT, 'lib/arix-shield/gateway-guard.js'));
const validChromeOrigin = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop';
const validMozOrigin = 'moz-extension://12345678-1234-4123-8123-123456789abc';
const badExtOrigin = 'chrome-extension://evil-id-123';
assert(guardMod.isValidExtensionOrigin(validChromeOrigin) === true, 'Valid 32-char Chrome extension origin accepted without env vars');
assert(guardMod.isValidExtensionOrigin(validMozOrigin) === true, 'Valid Firefox UUID extension origin accepted without env vars');
assert(guardMod.isValidExtensionOrigin(badExtOrigin) === false, 'Malformed extension origin rejected');

// Route scoping + proof verification for extensions
const extBlockedAdmin = guardMod.inspectExtensionRequest({
  origin: validChromeOrigin, method: 'POST', route: 'admin', headers: { 'x-arix-extension': 'arix-gods-eye-v1' }
});
assert(extBlockedAdmin.allowed === false && extBlockedAdmin.status === 403, 'Extension origin blocked from /api/admin');

const extNoProof = guardMod.inspectExtensionRequest({
  origin: validChromeOrigin, method: 'POST', route: 'chat', headers: {}
});
assert(extNoProof.allowed === false && extNoProof.status === 403, 'Extension POST without X-Arix-Extension proof rejected');

const extValidPost = guardMod.inspectExtensionRequest({
  origin: validChromeOrigin, method: 'POST', route: 'chat', headers: { 'x-arix-extension': 'arix-gods-eye-v1' }
});
assert(extValidPost.allowed === true && extValidPost.isExtension === true, 'Extension POST with valid X-Arix-Extension proof allowed on /api/chat');

const extValidOptions = guardMod.inspectExtensionRequest({
  origin: validChromeOrigin, method: 'OPTIONS', route: 'chat', headers: {}
});
assert(extValidOptions.allowed === true, 'Extension OPTIONS preflight allowed on /api/chat');

// Zero-credential CORS isolation test
const mockHeaders = new Map();
const mockRes = {
  headersSent: false,
  setHeader(k, v) { mockHeaders.set(k.toLowerCase(), v); },
  getHeader(k) { return mockHeaders.get(k.toLowerCase()); },
  removeHeader(k) { mockHeaders.delete(k.toLowerCase()); }
};
guardMod.applySecurityHeaders(mockRes, {
  origin: validChromeOrigin,
  reqUrl: new URL('https://arix-ai.vercel.app/api/chat')
});
assert(mockHeaders.get('access-control-allow-origin') === validChromeOrigin, 'Extension origin receives ACAO header');
assert(!mockHeaders.has('access-control-allow-credentials'), 'Extension origin NEVER receives Access-Control-Allow-Credentials');
assert(mockHeaders.get('cross-origin-resource-policy') === 'cross-origin', 'Extension response sets CORP: cross-origin');

// 3b. Secret Vault preserves public Supabase anon JWTs on public-config while scrubbing secrets & service_role JWTs
const vaultMod = await import('file://' + path.join(ROOT, 'lib/arix-shield/secret-vault.js'));
const fakeAnonJwt = [
  Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'),
  Buffer.from(JSON.stringify({ iss: 'supabase', role: 'anon', ref: 'testproj' })).toString('base64url'),
  'signature1234567890'
].join('.');
const fakeServiceJwt = [
  Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'),
  Buffer.from(JSON.stringify({ iss: 'supabase', role: 'service_role', ref: 'testproj' })).toString('base64url'),
  'signature1234567890'
].join('.');
assert(
  vaultMod.scrubSecretsFromText(`{"anonKey":"${fakeAnonJwt}"}`, { allowPublicJwt: true }).includes(fakeAnonJwt),
  'Public Supabase anon JWT preserved when allowPublicJwt=true'
);
assert(
  !vaultMod.scrubSecretsFromText(`{"key":"${fakeServiceJwt}"}`, { allowPublicJwt: true }).includes(fakeServiceJwt),
  'Supabase service_role JWT is ALWAYS redacted even when allowPublicJwt=true'
);

// 4. Storage transactional sync, tenant isolation & OTP origin/config checks
const storage = read('.nexus/api/storage.js');
assert(storage.includes('supabaseScopedDelete') && storage.includes('user_id=eq.'), 'Storage enforces user_id scoping on deletes');
assert(!storage.includes('async function supabaseDirectDelete('), 'Unscoped supabaseDirectDelete removed');
assert(storage.includes('SYNC_RPC_FAILED') && storage.includes('completeChatIds'), 'Storage returns error on RPC failure and scopes stale pruning to completeChatIds');
assert(!storage.includes("'/app.html'"), 'Storage APP_ORIGINS has no invalid path entries');

const otp = read('.nexus/api/otp.js');
assert(!otp.includes('return true; // Bypassed'), 'OTP allowedOrigin enforces isTrustedOtpOrigin');
assert(otp.includes('requireConfig({ requireBrevo: false })'), 'OTP session auth does not fail when BREVO_API_KEY is absent');

// 5. Business Pro error status codes
const bpro = read('.nexus/api/businesspro.js');
assert(bpro.includes('fallbackTriggered: true') && /status\(50[02]\)/.test(bpro), 'Business Pro returns HTTP 5xx on fallback/error');

// 6. Local asset & link integrity
assert(fs.existsSync(path.join(ROOT, 'privacy.html')), 'privacy.html exists');
const reality = read('reality.html');
assert(!reality.includes('href="/favicon.ico"'), 'reality.html does not point to missing /favicon.ico');
const indexHtml = read('index.html');
assert(!indexHtml.includes('href="ArixSchool.apk"'), 'index.html has no dead ArixSchool.apk link');
const nexusHtml = read('arix-nexus.html');
assert(!nexusHtml.includes('href="ArixNexus.apk"'), 'arix-nexus.html has no dead ArixNexus.apk link');

// 6b. Chrome & legacy extension hardening checks
const extPopupJs = read('chrome-extension/popup.js');
const extPopupHtml = read('chrome-extension/popup.html');
const extContentJs = read('chrome-extension/content.js');
assert(extPopupJs.includes("'X-Arix-Extension': ARIX_EXTENSION_PROOF"), 'chrome-extension/popup.js sends X-Arix-Extension proof');
assert(extPopupJs.includes('escapeHtml(String(pageContext.selectedText)'), 'chrome-extension/popup.js escapes selectedText (XSS fix)');
assert(extPopupJs.includes('if (!response.ok)'), 'chrome-extension/popup.js handles non-OK HTTP responses');
assert(!extPopupHtml.includes('border-b border-gray-800'), 'chrome-extension/popup.html uses valid CSS');
assert(extContentJs.includes('escapeHtml(payload.modelId'), 'chrome-extension/content.js escapes modelId (XSS fix)');

// 7. app.html security, UX, sync, KaTeX, v5 bridge, and API key preservation checks
const appHtml = read('app.html');
assert(appHtml.includes('data-arix-key="ARIX_LIVE_mA-MAi0JwUlclNWQdoc0pW_i"'), 'Hardcoded Arix API key preserved in app.html');
assert(!appHtml.includes('Live Custom UI'), 'app.html does not output "Live Custom UI" label in chat');
assert(appHtml.includes('renderMathInElement') && appHtml.includes('auto-render.min.js'), 'KaTeX auto-render injected into <arix_canvas>');
assert(!appHtml.includes('${t.task}'), 'Sentinel task rendering does not interpolate t.task into innerHTML');
assert(appHtml.includes('completeChatIds'), 'Frontend chunked sync passes completeChatIds');
assert(appHtml.includes('lib/arix-v5-engine.js'), 'app.html loads lib/arix-v5-engine.js');
assert(!appHtml.includes('diwali-theme'), 'Diwali theme stays removed');
assert(appHtml.includes("typeof messages !== 'undefined'"), 'ArixV5Bridge checks lexical messages variable properly');
assert(appHtml.includes('window.createNewChat.__arixV5Wrapped'), 'ArixV5Bridge hooks createNewChat');
assert(appHtml.includes('if (!response.ok || !response.body)'), 'app.html handles non-OK /api/chat1 responses cleanly');

// 8. Hardcoded Supabase keys preserved in chat.js / chat1.js
const chat1 = read('.nexus/api/chat1.js');
assert(chat1.includes('vvcpfdofihdmzshdglxr.supabase.co'), 'Hardcoded Supabase URL preserved in chat1.js');
assert(chat1.includes('v5Context'), 'chat1.js consumes v5Context');

// 9. Functional unit tests for lib/arix-v5-engine.js
const v5ModPath = path.join(ROOT, 'lib/arix-v5-engine.js');
assert(fs.existsSync(v5ModPath), 'lib/arix-v5-engine.js exists');
if (fs.existsSync(v5ModPath)) {
  const { ArixV5Core } = await import('file://' + v5ModPath);
  assert(typeof ArixV5Core === 'object', 'ArixV5Core exported for Node testing');
  const profile = ArixV5Core.ensureV5State({});
  // Domain detection
  assert(ArixV5Core.detectDomain('Debug my React TypeScript API error') === 'programming', 'Domain detection identifies programming');
  assert(ArixV5Core.detectDomain('Prepare Q3 revenue forecast and GTM pricing') === 'business', 'Domain detection identifies business');
  // Knowledge & 90-day expiry
  const oldTs = Date.now() - 95 * 24 * 60 * 60 * 1000;
  profile.v5_intelligence.knowledge.push(
    { id: 'old1', subject: 'jQuery', level: 'basic', confidence: 0.6, provenance: 'inferred', updatedAt: oldTs },
    { id: 'conf1', subject: 'Rust', level: 'expert', confidence: 1.0, provenance: 'user_confirmed', updatedAt: oldTs }
  );
  const pruned = ArixV5Core.pruneExpiredInferred(profile);
  assert(pruned === 1 && profile.v5_intelligence.knowledge.length === 1 && profile.v5_intelligence.knowledge[0].id === 'conf1', '90-day expiry prunes stale inferred items but keeps user_confirmed');
  // Context Graph CRUD & search
  const node = ArixV5Core.addGraphNode(profile, { type: 'decision', title: 'Use Redis for rate limiting', summary: 'Upstash REST for Vercel', tags: ['security', 'api'] });
  assert(node && node.id && ArixV5Core.searchGraph(profile, 'redis').length === 1, 'Context Graph add & search works');
  // Outcome learning
  ArixV5Core.recordOutcome(profile, { domain: 'programming', status: 'solved', approach: 'concise code with explanation', query: 'fix async race' });
  ArixV5Core.recordOutcome(profile, { domain: 'programming', status: 'not_solved', approach: 'long theory first', query: 'fix async race' });
  const ctx = ArixV5Core.buildPromptContext(profile, 'fix async race in redis rate limiter', { activeProjectName: 'Arix v5' });
  assert(ctx.activeDomain === 'programming', 'buildPromptContext detects domain');
  assert(ctx.graphNodes.some(n => n.includes('Use Redis for rate limiting')), 'buildPromptContext injects matching Context Graph nodes');
  assert(ctx.outcomeGuidance.length >= 1, 'buildPromptContext injects outcome learning guidance');
  assert(Array.isArray(ctx.adaptationReasons) && ctx.adaptationReasons.length >= 1, 'buildPromptContext returns visible adaptation reasons');
  // Adaptation disabled toggle
  profile.v5_intelligence.adaptation_enabled = false;
  const pausedCtx = ArixV5Core.buildPromptContext(profile, 'fix async race', {});
  assert(pausedCtx.graphNodes.length === 0 && pausedCtx.outcomeGuidance.length === 0, 'buildPromptContext respects adaptation_enabled=false');
  profile.v5_intelligence.adaptation_enabled = true;
  // Privacy gate on Adaptive Dock
  ArixV5Core.trackToolUsage(profile, 'code_canvas', false);
  assert(!profile.v5_intelligence.tool_usage.code_canvas, 'Adaptive Dock respects Save Data = false');
  ArixV5Core.trackToolUsage(profile, 'code_canvas', true);
  assert(profile.v5_intelligence.tool_usage.code_canvas === 1, 'Adaptive Dock tracks usage when Save Data = true');
}

console.log(`Verification complete: ${passed} passed, ${failed} failed.`);
process.exit(failed ? 1 : 0);
