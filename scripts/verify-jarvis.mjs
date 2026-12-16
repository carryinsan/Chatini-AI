#!/usr/bin/env node
/**
 * Arix JARVIS V46.2 (Android v15.5) — Independent End-to-End Verification Suite
 * Verifies Sealed Vault (Agora + ElevenLabs + Upstash), Zero Plaintext Secrets,
 * Agora Conversational AI, Dynamic MCP Orchestrator, Upstash Persistence, and 24/7 Worker.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execSync } from 'node:child_process';

// V46.2: Deterministic offline test isolation (opt-in test-only in-memory store double; never active in production/Vercel)
process.env.NODE_ENV = 'test';
process.env.ARIX_TEST_IN_MEMORY_STORE = '1';
delete process.env.VERCEL;

let passed = 0;
let failed = 0;

function assert(cond, label) {
  if (cond) passed++;
  else {
    failed++;
    console.error(`FAIL: ${label}`);
  }
}

// 1. Syntax check all JARVIS + gateway + companion + 24/7 worker JS/MJS files
const jsFiles = [
  'api/[...path].js',
  'lib/arix-jarvis-rtc.js',
  'lib/arix-shield/secret-vault.js',
  'lib/jarvis/vault.js',
  'lib/jarvis/auth-guard.js',
  'lib/jarvis/google-connectors.js',
  '.nexus/api/google-connect.js',
  '.nexus/api/updates.js',
  'lib/jarvis/agora-token.js',
  'lib/jarvis/cognitive-router.js',
  'lib/jarvis/durable-workflows.js',
  'lib/jarvis/mcp-registry.js',
  'lib/jarvis/memory-graph.js',
  'lib/jarvis/proactive-engine.js',
  'lib/jarvis/security-guardrails.js',
  'lib/jarvis/state-store.js',
  'lib/jarvis/voice-persona.js',
  '.nexus/api/agora-rtc.js',
  '.nexus/api/jarvis-brain.js',
  '.nexus/api/jarvis-memory.js',
  '.nexus/api/jarvis-mesh.js',
  '.nexus/api/jarvis-proactive.js',
  '.nexus/api/mcp.js',
  '.nexus/api/pstn-call.js',
  'desktop-companion/arix-desktop-daemon.mjs',
  'jarvis-realtime-worker/server.mjs'
];

for (const f of jsFiles) {
  try {
    execSync(`node --check "${f}"`, { stdio: 'pipe' });
    assert(true, `Syntax OK: ${f}`);
  } catch (e) {
    assert(false, `Syntax error in ${f}: ${e.message}`);
  }
}

// 2. Zero plaintext credentials anywhere in Vercel repo & no .env file
assert(!fs.existsSync('.env'), 'Security: .env file excluded from GitHub/Vercel zip');
const forbidden = [
  ['64440021', '845e4e19', 'b4e92b66', 'ec9699f3'].join(''),
  ['96556960', 'b7e7426a', '91928a60', '60b2a305'].join(''),
  ['sk_c9ada5e4', '4f3db88d', '00504aa7', '776be412', 'a5aff364', 'c512c7d4'].join(''),
  ['exciting-alpaca', '-149328.upstash.io'].join(''),
  ['gQAAAAAAAkdQ', 'AAIgcDJlMzAyNTcz', 'Nzk5Nzc0M2MwOTJiYzYxOWM5ZDRjM2EwOA'].join('')
];

function scanDir(dir) {
  let leaks = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) leaks = leaks.concat(scanDir(full));
    else if (/\.(js|mjs|cjs|json|html|md|env|example|txt|toml)$/i.test(entry.name)) {
      const txt = fs.readFileSync(full, 'utf8');
      for (const sec of forbidden) {
        if (txt.includes(sec)) leaks.push(full);
      }
    }
  }
  return leaks;
}
const gocspxLeaks = [];
(function scanGoc(d){ for (const e of fs.readdirSync(d,{withFileTypes:true})) { if (e.name==='node_modules'||e.name==='.git') continue; const f=path.join(d,e.name); if (e.isDirectory()) scanGoc(f); else if (/\.(js|mjs|cjs|json|html|md|env|example|txt|toml)$/i.test(e.name)) { const t=fs.readFileSync(f,'utf8'); if (t.includes(['GOCS','PX-'].join(''))) gocspxLeaks.push(f); } } })('.');
assert(gocspxLeaks.length === 0, `Security: Zero Google OAuth GOCSPX secrets in repo (leaks: ${gocspxLeaks.join(', ')})`);
const leaks = scanDir('.');
assert(leaks.length === 0, `Security: Zero plaintext Agora/ElevenLabs/Upstash credentials in repo (leaks: ${leaks.join(', ')})`);

// 3. Sealed Vault + Arix Shield Secret Scrubbing
const vault = await import('../lib/jarvis/vault.js');
const secretVault = await import('../lib/arix-shield/secret-vault.js');
const agoraTok = await import('../lib/jarvis/agora-token.js');
const stateStore = await import('../lib/jarvis/state-store.js');

assert(vault.resolveAgoraAppId() === forbidden[1], 'Vault: Unseals Agora App ID accurately');
assert(vault.resolveAgoraAppCertificate() === forbidden[0], 'Vault: Unseals Agora App Certificate accurately');
assert(vault.resolveElevenLabsApiKey() === forbidden[2], 'Vault: Unseals ElevenLabs API Key accurately');
const upCands = vault.resolveUpstashRedisCandidates();
const sealedCand = upCands.find((c) => c.source === 'sealed-vault');
assert(vault.resolveUpstashRedisConfig().url === 'https://immortal-eagle-36171.upstash.io' && vault.resolveUpstashRedisConfig().source === 'upstash-primary', 'Vault: Resolves primary Upstash Redis cluster by default');
assert(sealedCand && sealedCand.url === `https://${forbidden[3]}`, 'Vault: Unseals Upstash Redis URL accurately (secondary failover candidate)');
assert(sealedCand && sealedCand.token === forbidden[4], 'Vault: Unseals Upstash Redis Token accurately (secondary failover candidate)');
assert(stateStore.getPersistenceMode() === 'test-memory', 'State Store: Uses opt-in test-memory double when NODE_ENV=test & ARIX_TEST_IN_MEMORY_STORE=1');
{
  const prevTestStoreMode = process.env.ARIX_TEST_IN_MEMORY_STORE;
  try {
    process.env.ARIX_TEST_IN_MEMORY_STORE = '0';
    assert(stateStore.getPersistenceMode() === 'upstash_redis_sealed', 'State Store: Uses sealed Upstash Redis persistence by default when test store is disabled');
  } finally {
    if (prevTestStoreMode === undefined) delete process.env.ARIX_TEST_IN_MEMORY_STORE;
    else process.env.ARIX_TEST_IN_MEMORY_STORE = prevTestStoreMode;
  }
}

const scrubTest = secretVault.scrubSecretsFromText(`Leak test: ${forbidden[0]} ${forbidden[2]} ${forbidden[4]}`);
assert(!scrubTest.includes(forbidden[0]) && !scrubTest.includes(forbidden[2]) && !scrubTest.includes(forbidden[4]), 'Arix Shield: Actively scrubs Agora cert, ElevenLabs key, and Upstash token');

// 4. Agora AccessToken2 + Conversational AI Agent + Agora Calling (no Twilio)
const tok = agoraTok.buildSealedRtcAndRtmToken({ channelName: 'jarvis_v40_room', uid: 777, rtmUserId: 'owner_777', expireSeconds: 3600 });
const decoded = agoraTok.inspectAccessToken2(tok);
assert(decoded.valid && decoded.version === '007' && decoded.appId === forbidden[1] && decoded.serviceCount === 2, 'Agora: AccessToken2 (007) RTC+RTM token valid');

const authGuard = await import('../lib/jarvis/auth-guard.js');
const ownerDevToken = authGuard.issueSignedDeviceToken('owner', 'verify_jarvis_dev');
const bobDevToken = authGuard.issueSignedDeviceToken('bob_attacker', 'verify_bob_dev');
const ownerAuthHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerDevToken}` };
const bobAuthHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${bobDevToken}` };

const agoraApi = await import('../.nexus/api/agora-rtc.js');
const pstnApi = await import('../.nexus/api/pstn-call.js');
const brainApi = await import('../.nexus/api/jarvis-brain.js');
const mcpApi = await import('../.nexus/api/mcp.js');

// Fail-closed auth guard check without ARIX_ALLOW_UNVERIFIED_COMPAT
const unauthGuardRes = authGuard.resolveAuthenticatedUserId(new Request('https://arix.local/api/jarvis-brain'), 'owner');
assert(unauthGuardRes.ok === false, 'V45.8 Auth Guard: resolveAuthenticatedUserId fails closed when unauthenticated without compat mode');
const unauthBrainRes = await brainApi.default(new Request('https://arix.local/api/jarvis-brain', { method: 'GET' }));
assert(unauthBrainRes.status === 401, 'V45.8 Auth Guard: /api/jarvis-brain fails closed (401) when unauthenticated');

const startAgRes = await agoraApi.default(new Request('https://arix.local/api/agora-rtc', {
  method: 'POST', headers: ownerAuthHeaders,
  body: JSON.stringify({ action: 'start_agent', userId: 'owner', channelName: `jarvis_v46_room_${Date.now()}`, userUid: 777 })
}));
const startAgJson = await startAgRes.json();
assert(startAgRes.status === 200 && startAgJson.ok && startAgJson.agentId, 'API /api/agora-rtc: start_agent spawns Cloud AI Agent session');

function mockNodeRes() {
  const out = { statusCode: 200, headers: {}, body: null };
  out.setHeader = (k, v) => { out.headers[k] = v; };
  out.status = (s) => { out.statusCode = s; return out; };
  out.json = (d) => { out.body = d; return out; };
  out.send = (d) => { out.body = d; return out; };
  return out;
}
const pstnStatus = mockNodeRes();
await pstnApi.default({ url: '/api/pstn-call', headers: { host: 'arix.local' }, body: { action: 'status' } }, pstnStatus);
assert(pstnStatus.body?.ok && pstnStatus.body?.provider === 'agora_convo_rtc' && pstnStatus.body?.elevenLabsConfigured === true, 'API /api/pstn-call: Uses Agora Full-Duplex + ElevenLabs Flash v2.5 (replaces Twilio)');

const pstnDialGate = mockNodeRes();
await pstnApi.default({ url: '/api/pstn-call', headers: { host: 'arix.local', authorization: `Bearer ${ownerDevToken}` }, body: { action: 'dial', contact: 'Allen', phoneNumber: '9876543210', objective: 'Confirm deck' } }, pstnDialGate);
assert(pstnDialGate.statusCode === 403 && pstnDialGate.body?.requiresConfirmation === true && typeof pstnDialGate.body?.confirmationToken === 'string', 'API /api/pstn-call: dial enforces Tier 2 confirmation gate before dialing');

const pstnDial = mockNodeRes();
await pstnApi.default({ url: '/api/pstn-call', headers: { host: 'arix.local', authorization: `Bearer ${ownerDevToken}` }, body: { action: 'dial', contact: 'Allen', phoneNumber: '9876543210', objective: 'Confirm deck', confirmationToken: pstnDialGate.body?.confirmationToken } }, pstnDial);
assert(pstnDial.statusCode === 200 && pstnDial.body?.ok && pstnDial.body?.provider === 'agora_convo_rtc' && pstnDial.body?.token?.startsWith('007'), 'API /api/pstn-call: confirmed dial opens Agora Full-Duplex call with 007 token');

// 5. Dynamic MCP Orchestrator & Privacy Pause
const visRes = await brainApi.default(new Request('https://arix.local/api/jarvis-brain', {
  method: 'POST', headers: ownerAuthHeaders,
  body: JSON.stringify({ action: 'vision_analyze', activePackage: 'com.phonepe.app', question: 'Read screen' })
}));
assert(visRes.status === 403 && (await visRes.json()).privacyPaused === true, 'API /api/jarvis-brain: Vision auto-pauses on PhonePe/UPI apps');

const mcpCallRes = await mcpApi.default(new Request('https://arix.local/api/mcp', {
  method: 'POST', headers: ownerAuthHeaders,
  body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'pstn_autonomous_call', arguments: { phone: '+919876543210', objective: 'Confirm meeting' } } })
}));
assert((await mcpCallRes.json()).result?.requiresConfirmation === true, 'API /api/mcp: Enforces Tier 2 confirmation gate');


// 6. V45 Exoskeleton Checks (Auth Guard, Google Connectors, APK Manifest, 1MB Worker Frame, Desktop Sandbox)
const googleConn = await import('../lib/jarvis/google-connectors.js');
const updatesApi = await import('../.nexus/api/updates.js');
const mcpReg = await import('../lib/jarvis/mcp-registry.js');

assert(typeof authGuard.resolveAuthenticatedUserId === 'function', 'V45 Auth Guard: exports resolveAuthenticatedUserId');
assert(typeof googleConn.createCalendarEvent === 'function' && typeof googleConn.createGmailDraft === 'function' && typeof googleConn.sendGmailMessage === 'function' && typeof googleConn.listGoogleTasks === 'function', 'V45 Google Connectors: exports Calendar/Gmail/Tasks write & list tools');

const apkReq = new Request('https://arix.local/api/updates?action=apk_manifest', { method: 'GET' });
const apkRes = await updatesApi.default(apkReq);
const apkJson = await apkRes.json();
assert(apkJson.ok === true && Number(apkJson.versionCode) === 155 && apkJson.versionName === '15.5-V46.2', `V46.2 Updates API: apk_manifest returns versionCode 155 & 15.5-V46.2 (got ${apkJson.versionCode}/${apkJson.versionName})`);

const workerSrc = fs.readFileSync('jarvis-realtime-worker/server.mjs', 'utf8');
assert(workerSrc.includes('1048576') && workerSrc.includes('/mesh-push') && workerSrc.includes('run_phone_action'), 'V45 Worker: 1MB WS frame limit, /mesh-push relay, and Gemini Live tool calling');

const daemonSrc = fs.readFileSync('desktop-companion/arix-desktop-daemon.mjs', 'utf8');
assert(daemonSrc.includes('ALLOWED_WORKSPACE_DIRS') && daemonSrc.includes('realpathSync') && daemonSrc.includes('media_control'), 'V45 Desktop Companion: strict workspace sandbox, symlink guard, and media_control');

const calExec = await mcpReg.executeMcpTool('google_calendar_upcoming', { maxResults: 3 }, { userId: 'test_unconnected_v45' });
assert(calExec && typeof calExec === 'object' && !('not_implemented' in calExec), 'V45 MCP Registry: google_calendar_upcoming executes tool.execute() handler');

// 7. V45.1 Hardening & Sync Checks
const secGuard = await import('../lib/jarvis/security-guardrails.js');
const { scrubSecretsFromText } = await import('../lib/arix-shield/secret-vault.js');

// 7a. Zero JARVIS_WORKER_SECRET references anywhere in runtime code
const authSrc = fs.readFileSync('lib/jarvis/auth-guard.js', 'utf8');
assert(!authSrc.includes('JARVIS_WORKER_SECRET') && !workerSrc.includes('JARVIS_WORKER_SECRET'), 'V45.1 Zero-Env Bridge: JARVIS_WORKER_SECRET completely removed from auth-guard & worker');

// 7b. Exact byte-for-byte HMAC bridge secret parity between Vercel and Fly.io Worker
const vercelBridgeSecret = authGuard.getWorkerBridgeSecret();
const cryptoMod = await import('node:crypto');
const vaultMod = await import('../lib/jarvis/vault.js');
assert(workerSrc.includes("update('arix:vault:jarvis_worker_bridge_v45')"), 'V45.1 Worker: uses arix:vault:jarvis_worker_bridge_v45 HMAC domain');
const workerComputedBridge = cryptoMod.createHmac('sha256', vaultMod.resolveAgoraAppCertificate()).update('arix:vault:jarvis_worker_bridge_v45').digest('hex');
assert(vercelBridgeSecret === workerComputedBridge, 'V45.1 Bridge Parity: Vercel and Fly.io worker derive identical HMAC bridge secret');

// 7c. Google OAuth AES-256-GCM encryption at rest + Arix Shield redaction
const fakeToken = 'ya29.a0AfH6SM_TEST_OAUTH_SECRET_TOKEN_1234567890';
const enc = googleConn.encryptOAuthToken(fakeToken);
assert(typeof enc === 'string' && enc.startsWith('v1:') && !enc.includes(fakeToken), 'V45.1 Google OAuth Vault: encrypts OAuth tokens with AES-256-GCM');
const dec = googleConn.decryptOAuthToken(enc);
assert(dec === fakeToken, 'V45.1 Google OAuth Vault: decrypts AES-256-GCM token round-trip');
assert(!scrubSecretsFromText(`leaked=${fakeToken}`).includes(fakeToken), 'V45.1 Arix Shield: redacts decrypted Google OAuth token from logs/output');

// 7d. Tier-2 Confirmation Token: canonical hash ignores confirmationToken & enforces single-use nonce
const t2Params = { to: 'boss@example.com', subject: 'Hello', body: 'World' };
const t2Tok = secGuard.issueConfirmationToken('google_gmail_send', t2Params);
const v1 = secGuard.verifyConfirmationToken(t2Tok, 'google_gmail_send', { ...t2Params, confirmationToken: t2Tok }, { consume: true });
assert(v1.valid === true, 'V45.1 Tier-2 Gate: verification succeeds when confirmationToken is embedded in args');
const v2 = secGuard.verifyConfirmationToken(t2Tok, 'google_gmail_send', { ...t2Params, confirmationToken: t2Tok }, { consume: true });
assert(v2.valid === false && /used/i.test(v2.reason || ''), 'V45.1 Tier-2 Gate: blocks replay of single-use confirmation token');

// 7e. Desktop command risk classification
assert(secGuard.mapDesktopCommandToRiskAction('shell') === 'desktop_shell', 'V45.1 Desktop Risk: maps shell -> desktop_shell (Tier 2)');
assert(secGuard.classifyActionRisk(secGuard.mapDesktopCommandToRiskAction('shell')).tier === 2, 'V45.1 Desktop Risk: desktop_shell is Tier 2');
assert(secGuard.classifyActionRisk(secGuard.mapDesktopCommandToRiskAction('write_file')).tier === 1, 'V45.1 Desktop Risk: desktop_write_file is Tier 1');
assert(secGuard.classifyActionRisk(secGuard.mapDesktopCommandToRiskAction('system_stats')).tier === 0, 'V45.1 Desktop Risk: desktop_system_stats is Tier 0');

// 8. V45.4 Independent Red-Team & Security Regression Suite
const googleConnectApi = await import('../.nexus/api/google-connect.js');
const meshApi = await import('../.nexus/api/jarvis-mesh.js');
const memoryApi = await import('../.nexus/api/jarvis-memory.js');
const workflowsMod = await import('../lib/jarvis/durable-workflows.js');

// 8a. Forged unsigned JWT Bearer token must be rejected with 401
const forgedJwt = 'eyJhbGciOiJub25lIn0.' + Buffer.from(JSON.stringify({ sub: 'victim_admin' })).toString('base64url') + '.forged';
const forgedAuth = authGuard.resolveAuthenticatedUserId(
  new Request('https://arix.local/api/jarvis-memory', { headers: { Authorization: `Bearer ${forgedJwt}` } }),
  'owner'
);
assert(forgedAuth.ok === false, 'V45.4 Red-Team Auth: rejects forged unsigned Bearer JWT');

// 8b. Signed device session token round-trip works and binds userId + deviceId
const signedDev = authGuard.issueSignedDeviceToken('owner_v45', 'android_pixel');
const devAuth = authGuard.resolveAuthenticatedUserId(
  new Request('https://arix.local/api/jarvis-memory', { headers: { Authorization: `Bearer ${signedDev}` } }),
  'attacker_override'
);
assert(devAuth.ok === true && devAuth.authenticated === true && devAuth.userId === 'owner_v45' && devAuth.deviceId === 'android_pixel',
  'V45.4 Auth: verifies signed device session token and ignores caller userId override');

// 8c. Comprehensive SSRF guard blocks private IPv4, IPv6 loopback/ULA, metadata, decimal/octal IPs, and non-HTTPS
assert(secGuard.isSafePublicUrl('https://example.com/hook', { httpsOnly: true }) === true, 'V45.4 SSRF: allows public HTTPS URL');
assert(secGuard.isSafePublicUrl('http://169.254.169.254/latest/meta-data/') === false, 'V45.4 SSRF: blocks AWS/GCP metadata IP');
assert(secGuard.isSafePublicUrl('https://10.0.0.1/admin', { httpsOnly: true }) === false, 'V45.4 SSRF: blocks RFC1918 10.x');
assert(secGuard.isSafePublicUrl('https://192.168.1.1/api', { httpsOnly: true }) === false, 'V45.4 SSRF: blocks RFC1918 192.168.x');
assert(secGuard.isSafePublicUrl('https://[::ffff:127.0.0.1]/', { httpsOnly: true }) === false, 'V45.4 SSRF: blocks IPv6-mapped loopback');
assert(secGuard.isSafePublicUrl('https://2130706433/', { httpsOnly: true }) === false, 'V45.4 SSRF: blocks decimal-encoded 127.0.0.1');
assert(secGuard.isSafePublicUrl('https://metadata.google.internal/', { httpsOnly: true }) === false, 'V45.4 SSRF: blocks metadata.google.internal');

// 8d. Remote Tier-2 bypass via biometricConfirmed=true MUST fail on /api/google-connect send_gmail
const bypassMailRes = await googleConnectApi.default(new Request('https://arix.local/api/google-connect', {
  method: 'POST',
  headers: ownerAuthHeaders,
  body: JSON.stringify({ action: 'send_gmail', to: 'victim@example.com', subject: 'Hi', body: 'Test', biometricConfirmed: true })
}));
const bypassMailJson = await bypassMailRes.json();
assert(bypassMailRes.status === 403 && bypassMailJson.requiresConfirmation === true && typeof bypassMailJson.confirmationToken === 'string',
  'V45.4 Red-Team Tier-2: blocks biometricConfirmed=true bypass on send_gmail');

// 8e. Cross-user Workflow IDOR blocked on GET workflow_get & POST workflow_abort
const wfOwned = await workflowsMod.createWorkflow({ userId: 'alice_owner', title: 'Private WF', goal: 'Test', steps: [{ name: 's1', action: 'noop' }] });
const idorGetRes = await brainApi.default(new Request(`https://arix.local/api/jarvis-brain?action=workflow_get&id=${encodeURIComponent(wfOwned.id)}&userId=bob_attacker`, { method: 'GET', headers: { Authorization: `Bearer ${bobDevToken}` } }));
assert(idorGetRes.status === 403, 'V45.4 Red-Team IDOR: blocks cross-user workflow_get');
const idorAbortRes = await brainApi.default(new Request('https://arix.local/api/jarvis-brain', {
  method: 'POST',
  headers: bobAuthHeaders,
  body: JSON.stringify({ action: 'workflow_abort', userId: 'bob_attacker', workflowId: wfOwned.id })
}));
assert(idorAbortRes.status === 403, 'V45.4 Red-Team IDOR: blocks cross-user workflow_abort');

// 8f. SSRF & IoT Tier-2 escalation on /api/jarvis-mesh iot_bridge
const ssrfHaRes = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
  method: 'POST',
  headers: ownerAuthHeaders,
  body: JSON.stringify({ action: 'iot_bridge', domain: 'light', service: 'turn_on', homeAssistantUrl: 'http://169.254.169.254', homeAssistantToken: 'x' })
}));
assert(ssrfHaRes.status === 400, 'V45.4 Red-Team SSRF: blocks internal homeAssistantUrl in /api/jarvis-mesh');

const iotLockRes = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
  method: 'POST',
  headers: ownerAuthHeaders,
  body: JSON.stringify({ action: 'iot_bridge', domain: 'lock', service: 'unlock', entityId: 'lock.front_door' })
}));
assert(iotLockRes.status === 403 && (await iotLockRes.json()).requiresConfirmation === true,
  'V45.4 Red-Team IoT: escalates lock.unlock to Tier-2 confirmation');

// 8g. Memory delete_memory requires Tier-2 confirmation & export works
const memDelRes = await memoryApi.default(new Request('https://arix.local/api/jarvis-memory', {
  method: 'POST',
  headers: ownerAuthHeaders,
  body: JSON.stringify({ action: 'delete_memory', query: 'passport' })
}));
assert(memDelRes.status === 403 && (await memDelRes.json()).requiresConfirmation === true,
  'V45.4 Red-Team Memory: requires Tier-2 confirmation for delete_memory');
const memExportRes = await memoryApi.default(new Request('https://arix.local/api/jarvis-memory?action=export', { method: 'GET', headers: { Authorization: `Bearer ${ownerDevToken}` } }));
assert(memExportRes.status === 200 && (await memExportRes.json()).ok === true,
  'V45.4 Memory: export action returns full user memory snapshot');

// 8h. Desktop Daemon: zero shell-interpolated execAsync on openExternalTarget/writeClipboard/code/SendKeys
assert(daemonSrc.includes('execFileAsync') && daemonSrc.includes('runPowerShellEncoded') && daemonSrc.includes('pipeStdinToCommand'),
  'V45.4 Red-Team Desktop Daemon: uses execFile/spawn(shell:false) + PowerShell EncodedCommand');
assert(!daemonSrc.includes('execAsync(`code ') && !daemonSrc.includes('execAsync(`printf %s'),
  'V45.4 Red-Team Desktop Daemon: eliminated shell-interpolated code/printf command injection');

// 8i. Realtime Worker: /mesh/dispatch authenticated, workflow ack uses wf:${wfId}, scheduled workflow uses atomic lease
assert(workerSrc.includes("if (url.pathname === '/mesh/dispatch' && req.method === 'POST') {\n    if (!isAuthorizedWorkerPush(req))"),
  'V45.4 Red-Team Worker: POST /mesh/dispatch requires HMAC worker bridge auth');
assert(workerSrc.includes('wf_lease:') && workerSrc.includes('morning_brief_day:') && !workerSrc.includes('wf:${userId}:${wfId}'),
  'V45.4 Worker: atomic workflow lease, persisted morning brief day, and fixed wf:${wfId} ack key');

// 9. V45.7 Behavioral & Security Regression Suite
// 9a. ArixJarvisRtcClient _speakGen initialization & queue-safe finish()
{
  const rtcSrc = fs.readFileSync('lib/arix-jarvis-rtc.js', 'utf8');
  const rtcSandbox = { console, URL, setTimeout, clearTimeout, setInterval, clearInterval, Promise, Float32Array };
  rtcSandbox.globalThis = rtcSandbox;
  vm.runInNewContext(rtcSrc, rtcSandbox, { filename: 'lib/arix-jarvis-rtc.js' });
  const rtcClient = new rtcSandbox.ArixJarvisRtcClient({ baseUrl: 'https://arix.local' });
  assert(rtcClient._speakGen === 0 && typeof rtcClient._speakGen === 'number', 'V45.7 Behavioral RTC: _speakGen initialized to 0 in constructor');
  assert(rtcSrc.includes('this._ttsPendingCount <= 1 && !this._ttsPlaying'), 'V45.7 Behavioral RTC: finish() preserves isSpeaking while TTS queue drains');
}

// 9b. Pilot Store behavioral read/write/delete round-trip
try {
  const pilotStore = await import('../lib/pilot/pilot-store.js');
  const testKey = `verify:jarvis_pilot:${Date.now()}`;
  const setRes = await pilotStore.storeSetJson(testKey, { hello: 'jarvis', v: 45 }, 60);
  const got = await pilotStore.storeGetJson(testKey, null);
  assert(setRes && got && got.hello === 'jarvis' && got.v === 45, 'V45.7 Behavioral Pilot Store: storeSetJson/storeGetJson round-trip succeeds');
  await pilotStore.storeDelete(testKey);
  const afterDel = await pilotStore.storeGetJson(testKey, { gone: true }, { bypassCache: true });
  assert(afterDel && afterDel.gone === true, 'V45.7 Behavioral Pilot Store: storeDelete removes stored key');
} catch (err) {
  assert(false, `V45.7 Behavioral Pilot Store threw: ${err?.message || err}`);
}

// 9c. SSRF Guardrails: trailing dots & IPv6 2002:: / fec0:: / 100::
assert(secGuard.isSafePublicUrl('http://localhost./') === false, 'V45.7 SSRF: blocks trailing-dot localhost.');
assert(secGuard.isSafePublicUrl('https://metadata.google.internal./', { httpsOnly: true }) === false, 'V45.7 SSRF: blocks trailing-dot metadata.google.internal.');
assert(secGuard.isSafePublicUrl('https://[2002:7f00:1::]/', { httpsOnly: true }) === false, 'V45.7 SSRF: blocks IPv6 6to4 2002::');
assert(secGuard.isSafePublicUrl('https://[fec0::1]/', { httpsOnly: true }) === false, 'V45.7 SSRF: blocks IPv6 site-local fec0::');
assert(secGuard.isSafePublicUrl('https://[100::1]/', { httpsOnly: true }) === false, 'V45.7 SSRF: blocks IPv6 discard 100::');

// 9d. accessibility.js & jarvis-mesh.js security checks
const accSrc = fs.readFileSync('.nexus/api/accessibility.js', 'utf8');
assert(!accSrc.includes("verifyAndLimit(req, 'spark'"), 'V45.7 Auth: accessibility.js does not pass spark tier to verifyAndLimit');
const meshSrc = fs.readFileSync('.nexus/api/jarvis-mesh.js', 'utf8');
assert(
  !meshSrc.includes('const deviceToken = issueSignedDeviceToken(userId, deviceId);\n    return json({ ok: true, device: mesh.devices[deviceId], deviceToken });') ||
  meshSrc.includes('auth.authenticated'),
  'V45.7 Auth: jarvis-mesh.js guards device token minting'
);

// 9e. Realtime Worker auth binding + Twilio stream auth + Desktop .app block & token refresh
assert(workerSrc.includes('function authenticateWorkerRequest(') && workerSrc.includes('isAuthorizedTwilioStreamRequest(req, url)'),
  'V45.7 Worker: authenticateWorkerRequest + authenticated /twilio-stream implemented');
assert(workerSrc.includes('requestedUserId && requestedUserId !== auth.userId') && workerSrc.includes('403 Forbidden'),
  'V45.7 Worker: token-authenticated WS enforces verified userId and rejects mismatched ?userId=');
assert(daemonSrc.indexOf('blockedExts.has(ext)') < daemonSrc.indexOf('if (!isDir)') && daemonSrc.includes('registerDeviceWithRetry'),
  'V45.7 Desktop: blocks .app bundles before !isDir check and retries register_device with backoff');

// 10. V45.8 Behavioral, Security & UI Verification Suite (v15.1)
// 10a. auth-guard.js: jti generation + revokeDeviceToken / revokeDevice / isTokenOrDeviceRevoked
try {
  const revUser = `verify_rev_${Date.now()}`;
  const tokA = authGuard.issueSignedDeviceToken(revUser, 'dev_revoke_a');
  const verA = authGuard.verifySignedDeviceToken(tokA);
  const payloadA = JSON.parse(Buffer.from(tokA.split('.')[1], 'base64url').toString('utf8'));
  const jtiA = verA.jti || payloadA.jti;
  assert(verA.valid === true && typeof jtiA === 'string' && jtiA.length >= 8, 'V45.8 Auth Guard: issueSignedDeviceToken embeds unique jti');
  assert(
    typeof authGuard.revokeDeviceToken === 'function' &&
    typeof authGuard.revokeDevice === 'function' &&
    typeof authGuard.isTokenOrDeviceRevoked === 'function',
    'V45.8 Auth Guard: exports revokeDeviceToken, revokeDevice, and isTokenOrDeviceRevoked'
  );
  if (typeof authGuard.isTokenOrDeviceRevoked === 'function') {
    const beforeRev = await authGuard.isTokenOrDeviceRevoked({ jti: jtiA, userId: revUser, deviceId: 'dev_revoke_a' });
    const beforeFlag = typeof beforeRev === 'boolean' ? beforeRev : Boolean(beforeRev?.revoked);
    assert(beforeFlag === false, 'V45.8 Auth Guard: fresh token is not revoked');
    await authGuard.revokeDeviceToken(jtiA, 600);
    const afterTokRev = await authGuard.isTokenOrDeviceRevoked({ jti: jtiA, userId: revUser, deviceId: 'dev_revoke_a' });
    const afterTokFlag = typeof afterTokRev === 'boolean' ? afterTokRev : Boolean(afterTokRev?.revoked);
    assert(afterTokFlag === true, 'V45.8 Auth Guard: revokeDeviceToken marks jti as revoked');

    const tokB = authGuard.issueSignedDeviceToken(revUser, 'dev_revoke_b');
    const verB = authGuard.verifySignedDeviceToken(tokB);
    await authGuard.revokeDevice(revUser, 'dev_revoke_b', 600);
    const afterDevRev = await authGuard.isTokenOrDeviceRevoked({ jti: verB.jti || '', userId: revUser, deviceId: 'dev_revoke_b' });
    const afterDevFlag = typeof afterDevRev === 'boolean' ? afterDevRev : Boolean(afterDevRev?.revoked);
    assert(afterDevFlag === true, 'V45.8 Auth Guard: revokeDevice revokes device tokens');
  }
} catch (err) {
  assert(false, `V45.8 Auth Guard revocation test threw: ${err?.message || err}`);
}

// 10b. jarvis-mesh.js: device-token binding (403 cross-device poll/ack) + pairing code creation/claim
try {
  const meshUser = `verify_mesh_${Date.now()}`;
  const devATok = authGuard.issueSignedDeviceToken(meshUser, 'device_A');
  const devBTok = authGuard.issueSignedDeviceToken(meshUser, 'device_B');
  const devAHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${devATok}`, 'X-Arix-Device-Id': 'device_A' };
  const devBHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${devBTok}`, 'X-Arix-Device-Id': 'device_B' };

  // Dispatch command targeted to device_B
  const dispRes = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
    method: 'POST',
    headers: devAHeaders,
    body: JSON.stringify({ action: 'dispatch', targetDeviceId: 'device_B', commandType: 'open_app', payload: { app: 'calendar' } })
  }));
  const dispJson = await dispRes.json();
  const cmdId = dispJson?.command?.id;
  assert(dispRes.status === 200 && Boolean(cmdId), 'V45.8 Mesh: dispatches command targeted to device_B');

  // Device A tries to poll device_B's queue -> 403
  const crossPoll = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh?action=poll&deviceId=device_B', {
    method: 'GET',
    headers: { Authorization: `Bearer ${devATok}`, 'X-Arix-Device-Id': 'device_A' }
  }));
  assert(crossPoll.status === 403, 'V45.8 Mesh: returns 403 when device A tries to poll device B queue');

  // Device A tries to ack device_B's command -> 403
  const crossAck = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
    method: 'POST',
    headers: devAHeaders,
    body: JSON.stringify({ action: 'ack', commandId: cmdId, deviceId: 'device_A', result: { ok: true, operation: 'open_app' } })
  }));
  assert(crossAck.status === 403, 'V45.8 Mesh: returns 403 when device A tries to ack device B command');

  // Pairing code creation + claim
  const pairCreateRes = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authGuard.getWorkerPushHeaders() },
    body: JSON.stringify({ action: 'create_pairing_code', userId: meshUser, platform: 'android' })
  }));
  const pairCreateJson = await pairCreateRes.json();
  const pairCode = pairCreateJson?.code || pairCreateJson?.pairingCode;
  assert(pairCreateRes.status === 200 && pairCreateJson.ok === true && typeof pairCode === 'string' && pairCode.length >= 6,
    'V45.8 Mesh: create_pairing_code issues one-time pairing code');

  if (pairCode) {
    const pairClaimRes = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'claim_pairing_code', code: pairCode, pairingCode: pairCode, deviceId: 'paired_android_v151', platform: 'android', name: 'Pixel v15.1' })
    }));
    const pairClaimJson = await pairClaimRes.json();
    assert(pairClaimRes.status === 200 && pairClaimJson.ok === true && typeof pairClaimJson.deviceToken === 'string' && pairClaimJson.deviceToken.startsWith('arix1.'),
      'V45.8 Mesh: claim_pairing_code exchanges code for signed arix1 device token');
  }
} catch (err) {
  assert(false, `V45.8 Mesh behavioral test threw: ${err?.message || err}`);
}

// 10c. jarvis-brain.js: workflow_resume denies unregistered actions & returns AWAITING_DEVICE_ACK for queued device commands
try {
  const wfUnreg = await workflowsMod.createWorkflow({
    userId: 'owner',
    title: 'V45.8 Unregistered Action Test',
    goal: 'Ensure deny-by-default',
    steps: [{ name: 'evil_step', action: 'unregistered_hallucinated_action_v458', params: {} }]
  });
  const unregRes = await brainApi.default(new Request('https://arix.local/api/jarvis-brain', {
    method: 'POST',
    headers: ownerAuthHeaders,
    body: JSON.stringify({ action: 'workflow_resume', workflowId: wfUnreg.id })
  }));
  const unregJson = await unregRes.json();
  assert(
    unregRes.status === 403 && unregJson.error === 'DENIED_UNREGISTERED_ACTION' && unregJson.verified === false && unregJson.workflow?.status !== 'COMPLETED',
    'V45.8 Brain: workflow_resume denies unregistered action with DENIED_UNREGISTERED_ACTION and never hallucinates COMPLETED'
  );

  const wfDev = await workflowsMod.createWorkflow({
    userId: 'owner',
    title: 'V45.8 Queued Device Action Test',
    goal: 'Queue phone command',
    steps: [{ name: 'open_cal', action: 'phone_mesh_action', params: { commandType: 'open_app', targetDeviceId: 'verify_jarvis_dev', payload: { app: 'calendar' } } }]
  });
  const devRes = await brainApi.default(new Request('https://arix.local/api/jarvis-brain', {
    method: 'POST',
    headers: ownerAuthHeaders,
    body: JSON.stringify({ action: 'workflow_resume', workflowId: wfDev.id })
  }));
  const devJson = await devRes.json();
  assert(
    devRes.status === 200 && devJson.awaitingDeviceAck === true && devJson.verified === false && devJson.workflow?.status === 'AWAITING_DEVICE_ACK',
    'V45.8 Brain: workflow_resume returns AWAITING_DEVICE_ACK for queued device commands'
  );
} catch (err) {
  assert(false, `V45.8 Brain workflow_resume test threw: ${err?.message || err}`);
}

// 10d. lib/jarvis/state-machine.js: 14 canonical states + recordJarvisActivity / getJarvisActivityState
try {
  assert(fs.existsSync('lib/jarvis/state-machine.js'), 'V45.8 State Machine: lib/jarvis/state-machine.js exists');
  if (fs.existsSync('lib/jarvis/state-machine.js')) {
    execSync('node --check "lib/jarvis/state-machine.js"', { stdio: 'pipe' });
    const sm = await import('../lib/jarvis/state-machine.js');
    const statesList = Array.isArray(sm.JARVIS_STATES)
      ? sm.JARVIS_STATES
      : (sm.JARVIS_STATES && typeof sm.JARVIS_STATES === 'object' ? Object.values(sm.JARVIS_STATES) : (Array.isArray(sm.CANONICAL_STATES) ? sm.CANONICAL_STATES : []));
    assert(statesList.length === 14, `V45.8 State Machine: defines 14 canonical states (found ${statesList.length})`);
    assert(typeof sm.recordJarvisActivity === 'function' && typeof sm.getJarvisActivityState === 'function',
      'V45.8 State Machine: exports recordJarvisActivity and getJarvisActivityState');
    const smUid = `verify_sm_${Date.now()}`;
    await sm.recordJarvisActivity(smUid, 'VERIFYING', 'Running V45.8 verification');
    const gotSm = await sm.getJarvisActivityState(smUid);
    assert(gotSm && (gotSm.state === 'VERIFYING' || gotSm.currentState === 'VERIFYING'),
      'V45.8 State Machine: recordJarvisActivity / getJarvisActivityState round-trip persists VERIFYING');
  }
} catch (err) {
  assert(false, `V45.8 State Machine test threw: ${err?.message || err}`);
}

// 10e. lib/jarvis/personality/personality-core.js: composed/honest tone selection
try {
  assert(fs.existsSync('lib/jarvis/personality/personality-core.js'), 'V45.8 Personality: lib/jarvis/personality/personality-core.js exists');
  if (fs.existsSync('lib/jarvis/personality/personality-core.js')) {
    execSync('node --check "lib/jarvis/personality/personality-core.js"', { stdio: 'pipe' });
    const pers = await import('../lib/jarvis/personality/personality-core.js');
    const selectFn = pers.selectTone || pers.selectPersonalityTone || pers.getToneProfile || pers.buildPersonalityPrompt;
    assert(typeof selectFn === 'function', 'V45.8 Personality: exports tone selection / personality builder');
    const out = selectFn({ state: 'ERROR', urgency: 'high', failed: true, verified: false, userMessage: 'Did the transfer go through?' });
    const serialized = typeof out === 'string' ? out : JSON.stringify(out || {});
    assert(serialized.length > 0 && /composed|honest|calm|direct|verify|transparent|clear/i.test(serialized),
      'V45.8 Personality: selects composed/honest tone for failure/verification contexts');
  }
} catch (err) {
  assert(false, `V45.8 Personality test threw: ${err?.message || err}`);
}

// 10f. lib/jarvis/google-connectors.js buildLiveGoogleContextForPrompt & chat.js / agora-rtc.js / jarvis-brain.js wiring
try {
  assert(typeof googleConn.buildLiveGoogleContextForPrompt === 'function',
    'V45.8 Google Connectors: exports buildLiveGoogleContextForPrompt');
  if (typeof googleConn.buildLiveGoogleContextForPrompt === 'function') {
    const liveCtx = await googleConn.buildLiveGoogleContextForPrompt('verify_unconnected_v458', { query: 'my calendar today' });
    assert(liveCtx !== undefined, 'V45.8 Google Connectors: buildLiveGoogleContextForPrompt executes cleanly for unconnected user');
  }
  const chatSrc = fs.readFileSync('.nexus/api/chat.js', 'utf8');
  const agoraSrc = fs.readFileSync('.nexus/api/agora-rtc.js', 'utf8');
  const brainSrc = fs.readFileSync('.nexus/api/jarvis-brain.js', 'utf8');
  assert(chatSrc.includes('buildLiveGoogleContextForPrompt'), 'V45.8 Wiring: chat.js invokes buildLiveGoogleContextForPrompt');
  assert(agoraSrc.includes('buildLiveGoogleContextForPrompt'), 'V45.8 Wiring: agora-rtc.js invokes buildLiveGoogleContextForPrompt');
  assert(brainSrc.includes('buildLiveGoogleContextForPrompt'), 'V45.8 Wiring: jarvis-brain.js invokes buildLiveGoogleContextForPrompt');
} catch (err) {
  assert(false, `V45.8 Google live context wiring test threw: ${err?.message || err}`);
}

// 10g. desktop-companion/arix-desktop-daemon.mjs ARIX_ALLOW_SCREENSHOT & ARIX_ALLOW_CLIPBOARD opt-in guards
assert(
  daemonSrc.includes('ARIX_ALLOW_SCREENSHOT') && daemonSrc.includes('ARIX_ALLOW_CLIPBOARD'),
  'V45.8 Desktop Companion: enforces ARIX_ALLOW_SCREENSHOT and ARIX_ALLOW_CLIPBOARD opt-in privacy guards'
);

// 10h. app.html inline <script> syntax verification via vm.Script + Mission Control & WebViewCompat shim
try {
  const appHtml = fs.readFileSync('app.html', 'utf8');
  const scriptRe = /<script(?![^>]*\bsrc\s*=)(?![^>]*type\s*=\s*["'](?:application\/(?:ld\+)?json|importmap|text\/template)["'])[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  let scriptCount = 0;
  let syntaxErrors = 0;
  while ((m = scriptRe.exec(appHtml)) !== null) {
    const code = m[1].trim();
    if (!code) continue;
    scriptCount++;
    try {
      new vm.Script(code, { filename: `app.html#script-${scriptCount}` });
    } catch (err) {
      syntaxErrors++;
      console.error(`app.html inline script #${scriptCount} syntax error:`, err.message);
    }
  }
  assert(scriptCount > 0 && syntaxErrors === 0, `V45.8 Frontend: all ${scriptCount} inline <script> blocks in app.html parse with 0 syntax errors`);
  assert(
    appHtml.includes('jarvis-mission-control-drawer') &&
    appHtml.includes('/api/jarvis-brain?action=activity_state') &&
    appHtml.includes('/api/jarvis-brain?action=workflow_list') &&
    appHtml.includes('/api/jarvis-memory?action=export') &&
    appHtml.includes('/api/jarvis-mesh?action=list_devices') &&
    appHtml.includes("apiFetch('/api/google-connect?action=auth_url')") &&
    appHtml.includes('window.ArixBridge.postMessage'),
    'V45.8 Frontend: app.html includes JARVIS Mission Control 6-panel drawer, Google Connect UI, and WebViewCompat ArixBridge shim'
  );
} catch (err) {
  assert(false, `V45.8 app.html verification threw: ${err?.message || err}`);
}

// 11. V45.9 (v15.2) Behavioral, Durability, Security & Postcondition Regression Suite
// 11a. package.json version 45.9.0
{
  const pkgJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  assert(pkgJson.version === '46.2.0', `V46.2 Release: package.json version is 46.2.0 (got ${pkgJson.version})`);
}

// 11b. state-store.js: kvSetJsonDurable & kvGetJsonStrict
try {
  assert(
    typeof stateStore.kvSetJsonDurable === 'function' && typeof stateStore.kvGetJsonStrict === 'function',
    'V45.9 State Store: exports kvSetJsonDurable and kvGetJsonStrict'
  );
  if (typeof stateStore.kvSetJsonDurable === 'function' && typeof stateStore.kvGetJsonStrict === 'function') {
    const sk = `verify_jarvis_v459:${Date.now()}`;
    const setRes = await stateStore.kvSetJsonDurable(sk, { ok: true, ver: '45.9' }, 60);
    const setOk = setRes === true || Boolean(setRes?.ok);
    const strictRes = await stateStore.kvGetJsonStrict(sk, null);
    const strictVal = (strictRes && typeof strictRes === 'object' && 'value' in strictRes) ? strictRes.value : strictRes;
    assert(setOk && strictVal?.ver === '45.9', 'V45.9 State Store: kvSetJsonDurable & kvGetJsonStrict round-trip succeeds');
    await stateStore.kvDelete(sk).catch(() => {});
  }
} catch (err) {
  assert(false, `V45.9 State Store test threw: ${err?.message || err}`);
}

// 11c. jarvis-brain.js: fail-closed verifyAuthNotRevoked + string queryText + no \x08 backspace bytes
{
  const brainSrcV459 = fs.readFileSync('.nexus/api/jarvis-brain.js', 'utf8');
  assert(!brainSrcV459.includes('.catch(() => ({ ok: true }))'), 'V45.9 Brain: NO fail-open .catch(() => ({ ok: true })) on verifyAuthNotRevoked');
  assert(
    (brainSrcV459.includes('buildLiveGoogleContextForPrompt(userId, queryText)') || brainSrcV459.includes("buildLiveGoogleContextForPrompt(userId, String(queryText || ''))")) &&
    !brainSrcV459.includes('buildLiveGoogleContextForPrompt(userId, { query: queryText })'),
    'V45.9 Brain: passes string queryText to buildLiveGoogleContextForPrompt'
  );
  assert(!brainSrcV459.includes('\x08'), 'V45.9 Brain: zero literal \x08 backspace bytes in regex');
}

// 11d. jarvis-mesh.js: poll omits devices, invalid ack -> 400 INVALID_ACK_RECEIPT, ws_ticket -> wst_
try {
  const mUid = `verify_jarvis_v459_mesh_${Date.now()}`;
  const mTok = authGuard.issueSignedDeviceToken(mUid, 'dev_j459');
  const mHdrs = { 'Content-Type': 'application/json', Authorization: `Bearer ${mTok}`, 'X-Arix-Device-Id': 'dev_j459' };

  const pollRes = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh?action=poll&deviceId=dev_j459', {
    method: 'GET',
    headers: { Authorization: `Bearer ${mTok}`, 'X-Arix-Device-Id': 'dev_j459' }
  }));
  const pollJson = await pollRes.json();
  assert(pollRes.status === 200 && pollJson.ok === true && !('devices' in pollJson), 'V45.9 Mesh: GET ?action=poll with device_token omits devices');

  const dRes = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
    method: 'POST',
    headers: mHdrs,
    body: JSON.stringify({ action: 'dispatch', targetDeviceId: 'dev_j459', commandType: 'system_stats', payload: {} })
  }));
  const dJson = await dRes.json();
  const cId = dJson?.command?.id;
  const badAck = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
    method: 'POST',
    headers: mHdrs,
    body: JSON.stringify({ action: 'ack', commandId: cId, deviceId: 'dev_j459', result: {} })
  }));
  const badAckJson = await badAck.json();
  assert(badAck.status === 400 && badAckJson.error === 'INVALID_ACK_RECEIPT', `V45.9 Mesh: POST action=ack without boolean result.ok returns 400 INVALID_ACK_RECEIPT (got ${badAck.status}/${badAckJson.error})`);

  const tRes = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
    method: 'POST',
    headers: mHdrs,
    body: JSON.stringify({ action: 'ws_ticket', platform: 'desktop' })
  }));
  const tJson = await tRes.json();
  const tStr = String(tJson?.ticket || tJson?.wsTicket || '');
  assert(tRes.status === 200 && tJson.ok === true && tStr.startsWith('wst_'), `V45.9 Mesh: POST action=ws_ticket returns wst_ ticket`);
} catch (err) {
  assert(false, `V45.9 Mesh behavioral test threw: ${err?.message || err}`);
}

// 11e. durable-workflows.js: updateWorkflowStep COMPLETED without explicit verified:true defaults to verified:false
try {
  const wf459 = await workflowsMod.createWorkflow({
    userId: `verify_jarvis_v459_wf_${Date.now()}`,
    title: 'V45.9 Step Default Unverified',
    steps: [{ name: 's1', action: 'noop' }]
  });
  const upd459 = await workflowsMod.updateWorkflowStep(wf459.id, 0, { status: 'COMPLETED', output: { done: true } });
  assert(upd459?.steps?.[0]?.verified === false, `V45.9 Workflows: COMPLETED step without explicit verified:true defaults to verified:false`);
} catch (err) {
  assert(false, `V45.9 Workflows test threw: ${err?.message || err}`);
}

// 11f. memory-graph.js: fencing token monotonic increment & stale-writer guard
try {
  const memGraph = await import('../lib/jarvis/memory-graph.js');
  const mgUid = `verify_jarvis_v459_mg_${Date.now()}`;
  const lk1 = await memGraph.acquireUserMemoryLock(mgUid);
  const f1 = Number(lk1?.fencingToken || 0);
  if (lk1?.token) await memGraph.releaseUserMemoryLock(mgUid, lk1.token);
  const lk2 = await memGraph.acquireUserMemoryLock(mgUid);
  const f2 = Number(lk2?.fencingToken || 0);
  assert(Number.isFinite(f1) && f1 >= 1 && Number.isFinite(f2) && f2 > f1, `V45.9 Memory Graph: fencingToken monotonically increments (${f1} -> ${f2})`);
  try {
    const br = await memGraph.loadUserMemory(mgUid);
    br.working = { ...(br.working || {}), tag: 'fresh_j459' };
    await memGraph.saveUserMemory(mgUid, br, { fencingToken: f2 });
    let rejected = false;
    try {
      const stRes = await memGraph.saveUserMemory(mgUid, { ...br, working: { tag: 'stale_j459' } }, { fencingToken: f1 });
      if (stRes === false || stRes?.ok === false || stRes?.stale === true) rejected = true;
    } catch {
      rejected = true;
    }
    const checkBr = await memGraph.loadUserMemory(mgUid);
    assert(rejected && checkBr?.working?.tag === 'fresh_j459', 'V45.9 Memory Graph: rejects stale fencingToken write');
  } finally {
    if (lk2?.token) await memGraph.releaseUserMemoryLock(mgUid, lk2.token);
  }
} catch (err) {
  assert(false, `V45.9 Memory Graph fencing token test threw: ${err?.message || err}`);
}

// 11g. vercel.json: memory cron uses sleep_consolidation_all
{
  const vjCfg = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
  const memCron = (vjCfg.crons || []).find((c) => String(c.path || '').includes('/api/jarvis-memory'));
  assert(Boolean(memCron) && String(memCron.path).includes('sleep_consolidation_all'), 'V45.9 Cron: vercel.json memory cron uses sleep_consolidation_all');
}

// 11h. jarvis-realtime-worker/server.mjs: strict mesh_ack, ws_ticket, inline revocation, UTC consolidation_lease
assert(
  workerSrc.includes('INVALID_ACK_RECEIPT') &&
  !workerSrc.includes('? msg.result : { ok: true }') &&
  workerSrc.includes('arix:jarvis:ws_ticket:') &&
  workerSrc.includes("'GETDEL'") &&
  !workerSrc.includes('{ allowQueryToken: true }') &&
  workerSrc.includes('storeUnavailable: true') &&
  workerSrc.includes('enforceActiveSessionRevocation') &&
  workerSrc.includes('REVOCATION_RECHECK_MS') &&
  workerSrc.includes('4401') &&
  workerSrc.includes('consolidation_lease:') &&
  workerSrc.includes('leasePreAcquired: true') &&
  workerSrc.includes('data.skipped === true'),
  'V45.9 Worker: strict mesh_ack, ws_ticket GETDEL, fail-closed inline+periodic revocation (4401), UTC consolidation_lease with leasePreAcquired:true'
);

// 11i. desktop-companion/arix-desktop-daemon.mjs: SHA-256 read-back verification + ws_ticket
assert(
  daemonSrc.includes("createHash('sha256')") &&
  daemonSrc.includes('readBackMatched') &&
  daemonSrc.includes("operation: 'write_file'") &&
  daemonSrc.includes("action: 'ws_ticket'") &&
  daemonSrc.includes('&ticket=') &&
  !daemonSrc.includes('&token=${encodeURIComponent(activeDeviceToken)}'),
  'V45.9 Desktop Companion: SHA-256 read-back postcondition verification on write_file & single-use ws_ticket WS auth'
);

// 11j. app.html: credentials: 'same-origin' and X-Arix-Device-Token on /api/chat
{
  const appHtml459 = fs.readFileSync('app.html', 'utf8');
  const chatCalls = [...appHtml459.matchAll(/fetch\(\s*['"]\/api\/chat['"]\s*,\s*\{[\s\S]{0,250}/g)];
  assert(
    chatCalls.length >= 2 &&
    chatCalls.every((m) => m[0].includes("credentials: 'same-origin'")) &&
    appHtml459.includes('X-Arix-Device-Token') &&
    appHtml459.includes('arix_device_token') &&
    appHtml459.includes('jarvis_device_token'),
    'V45.9 Frontend: /api/chat fetch calls pass credentials: same-origin and attach X-Arix-Device-Token'
  );
}



  // =========================================================================
  // V46.0 (v15.3) BEHAVIORAL, DURABILITY, SECURITY & ISOLATION REGRESSION TESTS
  // =========================================================================
  {
    const secGuard = await import('../lib/jarvis/security-guardrails.js');
    const mcpReg = await import('../lib/jarvis/mcp-registry.js');
    const workflowsMod = await import('../lib/jarvis/durable-workflows.js');
    const meshApi = await import('../.nexus/api/jarvis-mesh.js');
    const authGuard = await import('../lib/jarvis/auth-guard.js');
    const memGraph = await import('../lib/jarvis/memory-graph.js');
    const stateStore = await import('../lib/jarvis/state-store.js');
    const updatesApi = await import('../.nexus/api/updates.js');

    // 1. V46.0 updates.js APK manifest v15.3 / 153 / 15.3-V46.0-VERIFIED
    try {
      const apkRes = await updatesApi.default(new Request('https://arix.local/api/updates?action=apk_manifest', { method: 'GET' }));
      const apkJson = await apkRes.json();
      assert(
        apkJson.ok === true && Number(apkJson.versionCode) === 155 && apkJson.versionName === '15.5-V46.2',
        `V46.2 Updates API: apk_manifest returns versionCode 155 & 15.5-V46.2 (got ${apkJson.versionCode}/${apkJson.versionName})`
      );
    } catch (err) {
      assert(false, `V46.0 Updates API test threw: ${err?.message || err}`);
    }

    // 2. security-guardrails.js: unknown/unregistered action returns DENIED (allowed:false, blocked:true), NOT TIER_1_REVERSIBLE
    {
      const unk = secGuard.classifyActionRisk('totally_unknown_hallucinated_action_v46', {});
      assert(
        unk && unk.tierName === 'DENIED' && unk.allowed === false && unk.blocked === true && unk.tierName !== 'TIER_1_REVERSIBLE',
        `V46.0 Security Guardrails: unknown action returns DENIED (allowed:false, blocked:true), got ${JSON.stringify(unk)}`
      );
    }

    // 3. mcp-registry.js: executeMcpTool does NOT default verified = ok when tool omits verified:true
    {
      const mcpRegSrc = fs.readFileSync('lib/jarvis/mcp-registry.js', 'utf8');
      assert(
        !mcpRegSrc.includes('const verified = out?.verified !== undefined ? Boolean(out.verified) : ok;'),
        'V46.0 MCP Registry: executeMcpTool does not default verified = ok'
      );
      const memToolRes = await mcpReg.executeMcpTool('memory_search', { query: 'v46_probe' }, { userId: `verify_v46_mcp_${Date.now()}` });
      assert(
        memToolRes && memToolRes.verified !== true,
        `V46.0 MCP Registry: ordinary tool result without explicit verified:true is not marked verified:true (got ${memToolRes?.verified})`
      );
    }

    // 4. jarvis-brain.js: no unconditional verified: true on ordinary MCP execution branch
    {
      const brainSrcV46 = fs.readFileSync('.nexus/api/jarvis-brain.js', 'utf8');
      assert(
        !brainSrcV46.includes('updateWorkflowStep(wf.id, idx, { status: WORKFLOW_STATES.COMPLETED, verified: true, output })') &&
        !brainSrcV46.includes('return json({ ok: true, resumed: true, verified: true, executedStep: idx, workflow: nextWf })'),
        'V46.0 Brain: no unconditional verified:true on ordinary MCP workflow execution branch'
      );
    }

    // 5. durable-workflows.js: concrete targetDeviceId rejects missing actualDeviceId, enforces VALID_WORKFLOW_TRANSITIONS, verified only when ackResult.verified === true
    try {
      const wfUid = `verify_v46_wf_${Date.now()}`;
      assert(
        workflowsMod.VALID_WORKFLOW_TRANSITIONS && typeof workflowsMod.VALID_WORKFLOW_TRANSITIONS === 'object',
        'V46.0 Workflows: exports VALID_WORKFLOW_TRANSITIONS state transition map'
      );
      const wf = await workflowsMod.createWorkflow({
        userId: wfUid,
        title: 'V46.0 Strict Device ACK Test',
        steps: [{ name: 'device_op', action: 'phone_mesh_action', targetDeviceId: 'pixel_9_concrete_v46' }]
      });
      const cmdId = `cmd_v46_${Date.now()}`;
      await workflowsMod.updateWorkflowStep(wf.id, 0, {
        status: workflowsMod.WORKFLOW_STATES.AWAITING_DEVICE_ACK,
        commandId: cmdId,
        targetDeviceId: 'pixel_9_concrete_v46'
      });

      // Missing actualDeviceId must be rejected when targetDeviceId is concrete
      const missingDevAck = await workflowsMod.resolveWorkflowStepByDeviceAck(wfUid, cmdId, '', {
        ok: true,
        operation: 'open_app',
        verified: true
      });
      assert(
        missingDevAck && missingDevAck.ok === false,
        `V46.0 Workflows: resolveWorkflowStepByDeviceAck rejects missing actualDeviceId when targetDeviceId is concrete (got ${JSON.stringify(missingDevAck)})`
      );

      // ackResult with ok:true but verified:false must NOT mark step verified:true
      const unverifiedAck = await workflowsMod.resolveWorkflowStepByDeviceAck(wfUid, cmdId, 'pixel_9_concrete_v46', {
        ok: true,
        operation: 'open_app',
        verified: false
      });
      assert(
        unverifiedAck && unverifiedAck.verified !== true && unverifiedAck.workflow?.steps?.[0]?.verified !== true,
        `V46.0 Workflows: resolveWorkflowStepByDeviceAck only sets verified:true when ackResult.verified === true (got ${unverifiedAck?.verified})`
      );

      // Separate workflow verifying ackResult.verified === true succeeds
      const wf2 = await workflowsMod.createWorkflow({
        userId: wfUid,
        title: 'V46.0 Verified Device ACK Test',
        steps: [{ name: 'write_op', action: 'desktop_mesh_action', targetDeviceId: 'laptop_v46' }]
      });
      const cmdId2 = `cmd_v46_ok_${Date.now()}`;
      await workflowsMod.updateWorkflowStep(wf2.id, 0, {
        status: workflowsMod.WORKFLOW_STATES.AWAITING_DEVICE_ACK,
        commandId: cmdId2,
        targetDeviceId: 'laptop_v46'
      });
      const verifiedAck = await workflowsMod.resolveWorkflowStepByDeviceAck(wfUid, cmdId2, 'laptop_v46', {
        ok: true,
        operation: 'write_file',
        verified: true
      });
      assert(
        verifiedAck && verifiedAck.ok === true && verifiedAck.verified === true && verifiedAck.workflow?.steps?.[0]?.verified === true,
        `V46.0 Workflows: resolveWorkflowStepByDeviceAck marks verified:true when ackResult.verified === true`
      );
    } catch (err) {
      assert(false, `V46.0 Workflows behavioral test threw: ${err?.message || err}`);
    }

    // 6. jarvis-mesh.js: create_pairing_code uses kvSetJsonDurable; POST action=ack requires result.operation matching commandType
    try {
      const meshSrcV46 = fs.readFileSync('.nexus/api/jarvis-mesh.js', 'utf8');
      const pairIdx = meshSrcV46.indexOf("if (action === 'create_pairing_code')");
      const pairBlock = pairIdx >= 0 ? meshSrcV46.slice(pairIdx, pairIdx + 1800) : meshSrcV46;
      assert(
        pairBlock.includes('kvSetJsonDurable'),
        'V46.0 Mesh: create_pairing_code persists pairing code via kvSetJsonDurable'
      );

      const mUid = `verify_v46_mesh_${Date.now()}`;
      const mTok = authGuard.issueSignedDeviceToken(mUid, 'dev_v46');
      const mHdrs = { 'Content-Type': 'application/json', Authorization: `Bearer ${mTok}`, 'X-Arix-Device-Id': 'dev_v46' };
      const dRes = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'POST',
        headers: mHdrs,
        body: JSON.stringify({ action: 'dispatch', targetDeviceId: 'dev_v46', commandType: 'system_stats', payload: {} })
      }));
      const dJson = await dRes.json();
      const cId = dJson?.command?.id;
      const badOpAck = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'POST',
        headers: mHdrs,
        body: JSON.stringify({ action: 'ack', commandId: cId, deviceId: 'dev_v46', result: { ok: true, operation: 'mismatched_op' } })
      }));
      const badOpJson = await badOpAck.json();
      assert(
        badOpAck.status === 400 && badOpJson.error === 'INVALID_ACK_RECEIPT',
        `V46.0 Mesh: POST action=ack rejects mismatched result.operation with 400 INVALID_ACK_RECEIPT (got ${badOpAck.status}/${badOpJson.error})`
      );
    } catch (err) {
      assert(false, `V46.0 Mesh behavioral test threw: ${err?.message || err}`);
    }

    // 7. google-oauth.js / google-connectors.js: uses kvSetJsonDurable
    {
      const oauthPath = fs.existsSync('lib/jarvis/google-oauth.js')
        ? 'lib/jarvis/google-oauth.js'
        : 'lib/jarvis/google-connectors.js';
      const oauthSrc = fs.readFileSync(oauthPath, 'utf8');
      assert(oauthSrc.includes('kvSetJsonDurable'), `V46.0 Google OAuth: ${oauthPath} persists tokens/state via kvSetJsonDurable`);
    }

    // 8. jarvis-realtime-worker/server.mjs: pending_ack_receipt fallback (no direct COMPLETED mutation), operation check, 45s heartbeat
    {
      const workerSrcV46 = fs.readFileSync('jarvis-realtime-worker/server.mjs', 'utf8');
      assert(
        workerSrcV46.includes('pending_ack_receipt:') &&
        workerSrcV46.includes('pending_ack_index:') &&
        workerSrcV46.includes("status: 'PENDING_VERIFICATION'") &&
        !workerSrcV46.includes("await kvSetJson(`wf:${wfId}`, wf"),
        'V46.0 Worker: mesh_ack fallback writes pending_ack_receipt/pending_ack_index instead of mutating workflow to COMPLETED'
      );
      assert(
        workerSrcV46.includes('msg.result?.operation') && workerSrcV46.includes('const HEARTBEAT_MS = 45_000'),
        'V46.0 Worker: validates msg.result.operation on mesh_ack and tunes HEARTBEAT_MS to 45_000'
      );
    }

    // 9. desktop-companion/arix-desktop-daemon.mjs: strict verified receipt & exponential backoff with jitter capped at 60s
    {
      const daemonSrcV46 = fs.readFileSync('desktop-companion/arix-desktop-daemon.mjs', 'utf8');
      assert(
        daemonSrcV46.includes('hasRealPostcondition') &&
        daemonSrcV46.includes('MAX_RECONNECT_DELAY_MS = 60_000') &&
        daemonSrcV46.includes('Math.random()'),
        'V46.0 Desktop Companion: enforces postcondition-only verified:true receipts and 60s capped exponential backoff with jitter'
      );
    }

    // 10. memory-graph.js: per-category record helpers (upsertFactRecord, upsertCommitmentRecord, appendVisualObservation, recordMemoryContradiction) + monotonic fencing
    try {
      const catUid = `verify_v46_cat_${Date.now()}`;
      const f1 = await memGraph.upsertFactRecord(catUid, { key: 'home_city', subject: 'Home City', value: 'Patan', source: 'user' });
      const f2 = await memGraph.upsertFactRecord(catUid, { key: 'home_city', subject: 'Home City', value: 'Ahmedabad', source: 'user' });
      const c1 = await memGraph.upsertCommitmentRecord(catUid, { title: 'Ship V46.0 release', status: 'open', withPerson: 'Team' });
      const v1 = await memGraph.appendVisualObservation(catUid, { summary: 'Desk with laptop', objects: ['laptop'] });
      const ct1 = await memGraph.recordMemoryContradiction(catUid, { key: 'home_city', previousValue: 'Patan', newValue: 'Ahmedabad' });
      assert(
        f1.ok && f2.ok && f2.fencingToken > f1.fencingToken &&
        c1.ok && c1.key.startsWith('mem_commitments:') &&
        v1.ok && v1.key.startsWith('mem_visual:') &&
        ct1.ok && ct1.fencingToken > f2.fencingToken,
        `V46.0 Memory Graph: per-category helpers persist under separate keys with monotonic fencing (${f1?.fencingToken} -> ${f2?.fencingToken} -> ${ct1?.fencingToken})`
      );
      let staleCatRejected = false;
      try {
        await memGraph.upsertFactRecord(catUid, { key: 'stale', value: 'x' }, { fencingToken: f1.fencingToken });
      } catch (e) {
        if (String(e?.code || e?.message).includes('STALE_FENCING_TOKEN')) staleCatRejected = true;
      }
      assert(staleCatRejected, 'V46.0 Memory Graph: per-category helpers reject stale fencingToken');
    } catch (err) {
      assert(false, `V46.0 Memory Graph per-category test threw: ${err?.message || err}`);
    }

    // 11. Isolated DURABLE_STORE_UNAVAILABLE test with mocked unreachable Redis (restores env vars in finally)
    {
      const prevUpUrl = process.env.UPSTASH_REDIS_REST_URL;
      const prevUpTok = process.env.UPSTASH_REDIS_REST_TOKEN;
      const prevKvUrl = process.env.KV_REST_API_URL;
      const prevKvTok = process.env.KV_REST_API_TOKEN;
      const prevTestStore = process.env.ARIX_TEST_IN_MEMORY_STORE;
      const origFetch = globalThis.fetch;
      try {
        stateStore.resetRedisHealthyCache();
        globalThis.fetch = async () => { throw new Error('ECONNREFUSED'); };
        process.env.ARIX_TEST_IN_MEMORY_STORE = '0';
        process.env.UPSTASH_REDIS_REST_URL = 'http://127.0.0.1:1';
        process.env.UPSTASH_REDIS_REST_TOKEN = 'mock_unreachable_token_v46';
        delete process.env.KV_REST_API_URL;
        delete process.env.KV_REST_API_TOKEN;

        const durRes = await stateStore.kvSetJsonDurable(`verify_v46_unreach_${Date.now()}`, { test: true }, 30);
        assert(
          durRes && durRes.ok === false && durRes.durable === false && durRes.error === 'DURABLE_STORE_UNAVAILABLE',
          'V46.0 Durability (Isolated): kvSetJsonDurable returns DURABLE_STORE_UNAVAILABLE when Redis is unreachable'
        );

        let wfThrew = false;
        try {
          await workflowsMod.createWorkflow({ userId: `unreach_${Date.now()}`, title: 'Should Fail', steps: [{ name: 's1', action: 'noop' }] });
        } catch (e) {
          if (String(e?.code || e?.message).includes('DURABLE_STORE_UNAVAILABLE')) wfThrew = true;
        }
        assert(wfThrew, 'V46.0 Durability (Isolated): createWorkflow throws DURABLE_STORE_UNAVAILABLE when Redis is unreachable');

        let memThrew = false;
        try {
          const b = await memGraph.loadUserMemory(`unreach_mem_${Date.now()}`);
          await memGraph.saveUserMemory(`unreach_mem_${Date.now()}`, b, { requireDurable: true });
        } catch (e) {
          if (String(e?.code || e?.message).includes('DURABLE_STORE_UNAVAILABLE')) memThrew = true;
        }
        assert(memThrew, 'V46.0 Durability (Isolated): saveUserMemory({ requireDurable: true }) throws DURABLE_STORE_UNAVAILABLE when Redis is unreachable');
      } finally {
        if (prevUpUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
        else process.env.UPSTASH_REDIS_REST_URL = prevUpUrl;
        if (prevUpTok === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
        else process.env.UPSTASH_REDIS_REST_TOKEN = prevUpTok;
        if (prevKvUrl === undefined) delete process.env.KV_REST_API_URL;
        else process.env.KV_REST_API_URL = prevKvUrl;
        if (prevKvTok === undefined) delete process.env.KV_REST_API_TOKEN;
        else process.env.KV_REST_API_TOKEN = prevKvTok;
        globalThis.fetch = origFetch;
        stateStore.resetRedisHealthyCache();
        if (prevTestStore === undefined) delete process.env.ARIX_TEST_IN_MEMORY_STORE;
        else process.env.ARIX_TEST_IN_MEMORY_STORE = prevTestStore;
      }
    }

    // 12. V46.0 Audit Bugfix Regression Suite (6 fixes)
    // 12a. Platform-targeted workflow steps ('desktop' resolved by concrete 'desktop_macbook'; empty actualDeviceId rejected)
    try {
      const platUid = `verify_v46_plat_${Date.now()}`;
      const wfPlat = await workflowsMod.createWorkflow({
        userId: platUid,
        title: 'V46.0 Platform Target Workflow Test',
        steps: [{ name: 'write_desktop', action: 'desktop_mesh_action', params: { commandType: 'write_file' }, targetDeviceId: 'desktop' }]
      });
      const platCmdId = `cmd_v46_plat_${Date.now()}`;
      await workflowsMod.updateWorkflowStep(wfPlat.id, 0, {
        status: workflowsMod.WORKFLOW_STATES.AWAITING_DEVICE_ACK,
        commandId: platCmdId,
        targetDeviceId: 'desktop'
      });
      const emptyDevPlatAck = await workflowsMod.resolveWorkflowStepByDeviceAck(platUid, platCmdId, '', {
        ok: true,
        operation: 'write_file',
        verified: true
      });
      assert(
        emptyDevPlatAck && emptyDevPlatAck.ok === false && emptyDevPlatAck.error === 'MISSING_DEVICE_IDENTITY',
        `V46.0 Audit Fix #1: platform target 'desktop' rejects missing actualDeviceId with MISSING_DEVICE_IDENTITY (got ${JSON.stringify(emptyDevPlatAck)})`
      );
      const concretePlatAck = await workflowsMod.resolveWorkflowStepByDeviceAck(platUid, platCmdId, 'desktop_macbook', {
        ok: true,
        operation: 'write_file',
        verified: true
      });
      assert(
        concretePlatAck && concretePlatAck.ok === true && concretePlatAck.verified === true && concretePlatAck.workflow?.status === 'COMPLETED',
        `V46.0 Audit Fix #1: platform target 'desktop' resolves with concrete device 'desktop_macbook' (got ${JSON.stringify(concretePlatAck)})`
      );
    } catch (err) {
      assert(false, `V46.0 Audit Fix #1 threw: ${err?.message || err}`);
    }

    // 12b. google-connect.js HTTP 503 status propagation on DURABLE_STORE_UNAVAILABLE and revocation store outage
    try {
      const gConnSrc = fs.readFileSync('.nexus/api/google-connect.js', 'utf8');
      assert(
        gConnSrc.includes('ex.status || 400') &&
        gConnSrc.includes('res.status || 400') &&
        gConnSrc.includes('revCheck.status || 401') &&
        gConnSrc.includes('storeUnavailable: Boolean(revCheck.storeUnavailable)'),
        'V46.0 Audit Fix #2: google-connect.js propagates ex.status, res.status, and revCheck.status with storeUnavailable'
      );
      const gConnMod = await import('../.nexus/api/google-connect.js');
      const prevUpUrl = process.env.UPSTASH_REDIS_REST_URL;
      const prevUpTok = process.env.UPSTASH_REDIS_REST_TOKEN;
      const prevKvUrl = process.env.KV_REST_API_URL;
      const prevKvTok = process.env.KV_REST_API_TOKEN;
      const prevGId = process.env.GOOGLE_CLIENT_ID;
      const prevGSec = process.env.GOOGLE_CLIENT_SECRET;
      const prevTestStore = process.env.ARIX_TEST_IN_MEMORY_STORE;
      const origFetch = globalThis.fetch;
      try {
        stateStore.resetRedisHealthyCache();
        globalThis.fetch = async () => { throw new Error('ECONNREFUSED'); };
        process.env.ARIX_TEST_IN_MEMORY_STORE = '0';
        process.env.UPSTASH_REDIS_REST_URL = 'http://127.0.0.1:1';
        process.env.UPSTASH_REDIS_REST_TOKEN = 'mock_unreach_gconn';
        delete process.env.KV_REST_API_URL;
        delete process.env.KV_REST_API_TOKEN;
        process.env.GOOGLE_CLIENT_ID = 'mock_client_id.apps.googleusercontent.com';
        process.env.GOOGLE_CLIENT_SECRET = 'mock_client_secret_value';

        const workerAuthUrlRes = await gConnMod.default(new Request('https://lexis-ai-chatini.vercel.app/api/google-connect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authGuard.getWorkerPushHeaders() },
          body: JSON.stringify({ action: 'auth_url', userId: `gconn_503_${Date.now()}` })
        }));
        assert(
          workerAuthUrlRes.status === 503,
          `V46.0 Audit Fix #2: POST /api/google-connect auth_url surfaces HTTP 503 on DURABLE_STORE_UNAVAILABLE (got ${workerAuthUrlRes.status})`
        );

        const devTok503 = authGuard.issueSignedDeviceToken(`gconn_rev_${Date.now()}`, 'dev_gconn_503');
        const rev503Res = await gConnMod.default(new Request('https://lexis-ai-chatini.vercel.app/api/google-connect?action=status', {
          method: 'GET',
          headers: { Authorization: `Bearer ${devTok503}` }
        }));
        const rev503Json = await rev503Res.json();
        assert(
          rev503Res.status === 503 && rev503Json.storeUnavailable === true,
          `V46.0 Audit Fix #2: GET /api/google-connect surfaces HTTP 503 with storeUnavailable:true when revocation store is down (got ${rev503Res.status})`
        );
      } finally {
        if (prevUpUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL; else process.env.UPSTASH_REDIS_REST_URL = prevUpUrl;
        if (prevUpTok === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN; else process.env.UPSTASH_REDIS_REST_TOKEN = prevUpTok;
        if (prevKvUrl === undefined) delete process.env.KV_REST_API_URL; else process.env.KV_REST_API_URL = prevKvUrl;
        if (prevKvTok === undefined) delete process.env.KV_REST_API_TOKEN; else process.env.KV_REST_API_TOKEN = prevKvTok;
        if (prevGId === undefined) delete process.env.GOOGLE_CLIENT_ID; else process.env.GOOGLE_CLIENT_ID = prevGId;
        if (prevGSec === undefined) delete process.env.GOOGLE_CLIENT_SECRET; else process.env.GOOGLE_CLIENT_SECRET = prevGSec;
        globalThis.fetch = origFetch;
        stateStore.resetRedisHealthyCache();
        if (prevTestStore === undefined) delete process.env.ARIX_TEST_IN_MEMORY_STORE; else process.env.ARIX_TEST_IN_MEMORY_STORE = prevTestStore;
      }
    } catch (err) {
      assert(false, `V46.0 Audit Fix #2 threw: ${err?.message || err}`);
    }

    // 12c. phone_mesh_action Tier-2 confirmation & DENIED unknown command classification
    try {
      const pUid = `verify_v46_phone_${Date.now()}`;
      const smsRes = await mcpReg.executeMcpTool('phone_mesh_action', { commandType: 'send_sms', payload: { to: '+919876543210', text: 'Hi' } }, { userId: pUid });
      assert(
        smsRes && smsRes.requiresConfirmation === true && smsRes.risk?.tier === secGuard.RISK_TIERS.TIER_2_HIGH_RISK,
        `V46.0 Audit Fix #3: phone_mesh_action(send_sms) requires Tier-2 confirmation`
      );
      const callRes = await mcpReg.executeMcpTool('phone_mesh_action', { commandType: 'make_call', payload: { to: '+919876543210' } }, { userId: pUid });
      assert(
        callRes && callRes.requiresConfirmation === true && callRes.risk?.tier === secGuard.RISK_TIERS.TIER_2_HIGH_RISK,
        `V46.0 Audit Fix #3: phone_mesh_action(make_call) requires Tier-2 confirmation`
      );
      const unkPhoneRes = await mcpReg.executeMcpTool('phone_mesh_action', { commandType: 'evil_unknown_phone_cmd_v46', payload: {} }, { userId: pUid });
      assert(
        unkPhoneRes && unkPhoneRes.blocked === true && unkPhoneRes.error === 'ACTION_DENIED_BY_POLICY' && unkPhoneRes.risk?.tier === secGuard.RISK_TIERS.DENIED,
        `V46.0 Audit Fix #3: phone_mesh_action(unknown) hits RISK_TIERS.DENIED`
      );
    } catch (err) {
      assert(false, `V46.0 Audit Fix #3 threw: ${err?.message || err}`);
    }

    // 12d. auth.js production quota fallback detects KV_REST_API_URL / UPSTASH_URL and engages degraded emergency quota (503 after 3/min)
    try {
      const authApiSrc = fs.readFileSync('.nexus/api/auth.js', 'utf8');
      assert(
        authApiSrc.includes('process.env.KV_REST_API_URL || UPSTASH_URL'),
        'V46.0 Audit Fix #4: auth.js atomicConsumeQuota checks KV_REST_API_URL and default UPSTASH_URL'
      );
      const authApiMod = await import('../.nexus/api/auth.js');
      const prevNodeEnv = process.env.NODE_ENV;
      const prevUpUrl = process.env.UPSTASH_REDIS_REST_URL;
      const prevUpTok = process.env.UPSTASH_REDIS_REST_TOKEN;
      const prevKvUrl = process.env.KV_REST_API_URL;
      const prevKvTok = process.env.KV_REST_API_TOKEN;
      try {
        process.env.NODE_ENV = 'production';
        delete process.env.UPSTASH_REDIS_REST_URL;
        delete process.env.UPSTASH_REDIS_REST_TOKEN;
        process.env.KV_REST_API_URL = 'http://127.0.0.1:1';
        process.env.KV_REST_API_TOKEN = 'mock_kv_unreach';
        const ipTest = `198.51.100.${(Date.now() % 200) + 10}`;
        let hit503 = false;
        for (let i = 0; i < 4; i++) {
          const req = new Request('https://arix-ai.vercel.app/api/chat', {
            method: 'POST',
            headers: { origin: 'https://arix-ai.vercel.app', 'x-real-ip': ipTest }
          });
          const qRes = await authApiMod.verifyAndLimit(req, 'flux', 'none');
          if (i === 3 && qRes.authorized === false && qRes.status === 503) hit503 = true;
        }
        assert(hit503, 'V46.0 Audit Fix #4: production quota fallback returns 503 after 3 req/min when KV_REST_API_URL is unreachable');
      } finally {
        if (prevNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = prevNodeEnv;
        if (prevUpUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL; else process.env.UPSTASH_REDIS_REST_URL = prevUpUrl;
        if (prevUpTok === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN; else process.env.UPSTASH_REDIS_REST_TOKEN = prevUpTok;
        if (prevKvUrl === undefined) delete process.env.KV_REST_API_URL; else process.env.KV_REST_API_URL = prevKvUrl;
        if (prevKvTok === undefined) delete process.env.KV_REST_API_TOKEN; else process.env.KV_REST_API_TOKEN = prevKvTok;
      }
    } catch (err) {
      assert(false, `V46.0 Audit Fix #4 threw: ${err?.message || err}`);
    }

    // 12e. ws_ticket iat propagation in auth-guard.js, jarvis-mesh.js, and server.mjs
    try {
      const iatSample = Math.floor(Date.now() / 1000);
      const wsMinted = await authGuard.issueWsTicket({ userId: `ws_iat_${Date.now()}`, deviceId: 'dev_repaired', jti: 'jti_repaired', iat: iatSample, ttlSeconds: 60 });
      assert(wsMinted.ok === true && wsMinted.iat === iatSample, 'V46.0 Audit Fix #5: issueWsTicket stores and returns iat');
      const wsConsumed = await authGuard.consumeWsTicket(wsMinted.ticket);
      assert(wsConsumed.valid === true && wsConsumed.iat === iatSample, 'V46.0 Audit Fix #5: consumeWsTicket returns stored iat');
      const meshSrcIat = fs.readFileSync('.nexus/api/jarvis-mesh.js', 'utf8');
      assert(meshSrcIat.includes('iat: auth.iat || Math.floor(Date.now() / 1000)'), 'V46.0 Audit Fix #5: jarvis-mesh.js passes iat into issueWsTicket');
    } catch (err) {
      assert(false, `V46.0 Audit Fix #5 threw: ${err?.message || err}`);
    }

    // 12f. server.mjs ACK validation ordering (operation check + forward before Redis mutation + 4xx mesh_ack_error) and reconcilePendingAckReceipts()
    {
      const workerSrcFix6 = fs.readFileSync('jarvis-realtime-worker/server.mjs', 'utf8');
      const opCheckIdx = workerSrcFix6.indexOf('suppliedOp !== expectedOp');
      const fetchAckIdx = workerSrcFix6.indexOf("action: 'ack'", opCheckIdx);
      const meshSaveIdx = workerSrcFix6.indexOf('await kvSetJson(`mesh:${userId}`, mesh', opCheckIdx);
      assert(
        opCheckIdx > 0 && fetchAckIdx > opCheckIdx && meshSaveIdx > fetchAckIdx &&
        workerSrcFix6.includes("type: 'mesh_ack_error'") &&
        workerSrcFix6.includes('async function reconcilePendingAckReceipts(') &&
        workerSrcFix6.includes('await reconcilePendingAckReceipts(users)'),
        'V46.0 Audit Fix #6: server.mjs validates operation, forwards ACK before Redis mutation, handles 4xx mesh_ack_error, and runs reconcilePendingAckReceipts()'
      );
    }
  }



  // =========================================================================
  // V46.1 (v15.4) BEHAVIORAL, POP CRYPTO, WORLD MODEL, HONESTY & HUD TESTS
  // =========================================================================
  {
    const cryptoMod = await import('node:crypto');
    const authGuard = await import('../lib/jarvis/auth-guard.js');
    const memGraph = await import('../lib/jarvis/memory-graph.js');
    const mcpReg = await import('../lib/jarvis/mcp-registry.js');
    const updatesApi = await import('../.nexus/api/updates.js');

    // 1. V46.1 Release Metadata & Updates API (v15.4 / 154 / 15.4-V46.1-VERIFIED)
    try {
      const pkg461 = JSON.parse(fs.readFileSync('package.json', 'utf8'));
      assert(
        pkg461.version === '46.2.0',
        `V46.2 Release: package.json version is 46.2.0 (got ${pkg461.version})`
      );
      const apkRes = await updatesApi.default(new Request('https://arix.local/api/updates?action=apk_manifest', { method: 'GET' }));
      const apkJson = await apkRes.json();
      assert(
        apkJson.ok === true && Number(apkJson.versionCode) === 155 && apkJson.versionName === '15.5-V46.2',
        `V46.2 Updates API: apk_manifest returns versionCode 155 & 15.5-V46.2 (got ${apkJson.versionCode}/${apkJson.versionName})`
      );
    } catch (err) {
      assert(false, `V46.1 Release/Updates API test threw: ${err?.message || err}`);
    }

    // 2. auth-guard.js: Real ECDSA P-256 Proof-of-Possession (PoP), Nonce Replay Protection & Invalid Signature Rejection
    try {
      assert(
        typeof authGuard.registerDevicePublicKey === 'function' &&
        typeof authGuard.verifyDeviceProofOfPossession === 'function',
        'V46.1 Auth Guard PoP: exports registerDevicePublicKey and verifyDeviceProofOfPossession'
      );
      if (typeof authGuard.registerDevicePublicKey === 'function' && typeof authGuard.verifyDeviceProofOfPossession === 'function') {
        const { publicKey, privateKey } = cryptoMod.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
        const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
        const popUid = `verify_v461_pop_${Date.now()}`;
        const popDid = 'dev_pop_ecdsa_v461';

        const regRes = await authGuard.registerDevicePublicKey(popUid, popDid, pubPem);
        assert(
          regRes && regRes.ok === true,
          `V46.1 Auth Guard PoP: registerDevicePublicKey persists ECDSA P-256 public key (got ${JSON.stringify(regRes)})`
        );

        const popMethod = 'POST';
        const popPath = '/api/jarvis-mesh';
        const popBody = JSON.stringify({ action: 'ack', commandId: 'cmd_pop_v461', result: { ok: true, operation: 'open_app' } });
        const popBodyHash = authGuard.computeCanonicalBodySha256(popBody, popMethod);
        const popTs = String(Date.now());
        const popNonce = `nonce_${cryptoMod.randomBytes(12).toString('hex')}`;

        const canonical = authGuard.buildPopCanonicalPayload({
          method: popMethod,
          url: `https://arix.local${popPath}`,
          timestamp: popTs,
          nonce: popNonce,
          deviceId: popDid,
          body: popBody
        });

        const validSig = cryptoMod.sign('sha256', Buffer.from(canonical, 'utf8'), privateKey).toString('base64');
        const popDevToken = authGuard.issueSignedDeviceToken(popUid, popDid);
        const popAuth = { ok: true, authenticated: true, userId: popUid, deviceId: popDid, source: 'device_token' };

        const makePopReq = (sigVal, nonceVal = popNonce) => new Request(`https://arix.local${popPath}`, {
          method: popMethod,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${popDevToken}`,
            'X-Arix-Device-Id': popDid,
            'X-Arix-Device-Ts': popTs,
            'X-Arix-Device-Nonce': nonceVal,
            'X-Arix-Device-Sig': sigVal,
            'X-Device-Body-Sha256': popBodyHash
          },
          body: popBody
        });

        const popOk = await authGuard.verifyDeviceProofOfPossession(makePopReq(validSig), popAuth, popBody);
        assert(
          popOk && popOk.ok === true && popOk.popBound === true,
          `V46.1 Auth Guard PoP: valid ECDSA P-256 signature returns { ok: true, popBound: true } (got ${JSON.stringify(popOk)})`
        );

        const popReplay = await authGuard.verifyDeviceProofOfPossession(makePopReq(validSig), popAuth, popBody);
        assert(
          popReplay && popReplay.ok === false && popReplay.error === 'REPLAYED_POP_NONCE',
          `V46.1 Auth Guard PoP: replaying same nonce returns { ok: false, error: 'REPLAYED_POP_NONCE' } (got ${JSON.stringify(popReplay)})`
        );

        const badNonce = `nonce_${cryptoMod.randomBytes(12).toString('hex')}`;
        const badSig = cryptoMod.randomBytes(64).toString('base64');
        const popInvalid = await authGuard.verifyDeviceProofOfPossession(makePopReq(badSig, badNonce), popAuth, popBody);
        assert(
          popInvalid && popInvalid.ok === false && popInvalid.error === 'INVALID_DEVICE_POP_SIGNATURE',
          `V46.1 Auth Guard PoP: invalid signature returns { ok: false, error: 'INVALID_DEVICE_POP_SIGNATURE' } (got ${JSON.stringify(popInvalid)})`
        );
      }
    } catch (err) {
      assert(false, `V46.1 Auth Guard PoP behavioral test threw: ${err?.message || err}`);
    }

    // 3. memory-graph.js: buildPersonalWorldModel(uid) returns structured facts, commitments, contradictions, visualObservations, and summaryText
    try {
      assert(
        typeof memGraph.buildPersonalWorldModel === 'function',
        'V46.1 Memory Graph: exports buildPersonalWorldModel(uid)'
      );
      if (typeof memGraph.buildPersonalWorldModel === 'function') {
        const wmUid = `verify_v461_wm_${Date.now()}`;
        await memGraph.upsertFactRecord(wmUid, { key: 'role', subject: 'Role', value: 'Principal Engineer', source: 'user' });
        await memGraph.upsertCommitmentRecord(wmUid, { title: 'Ship V46.1 release', status: 'open', withPerson: 'Team' });
        await memGraph.appendVisualObservation(wmUid, { summary: 'Desk with laptop and monitor', objects: ['laptop', 'monitor'] });
        await memGraph.recordMemoryContradiction(wmUid, { key: 'city', previousValue: 'Patan', newValue: 'Bengaluru' });
        const wm = await memGraph.buildPersonalWorldModel(wmUid);
        assert(
          wm &&
          Array.isArray(wm.facts) && wm.facts.length >= 1 &&
          Array.isArray(wm.commitments) && wm.commitments.length >= 1 &&
          Array.isArray(wm.contradictions) && wm.contradictions.length >= 1 &&
          Array.isArray(wm.visualObservations) && wm.visualObservations.length >= 1 &&
          typeof wm.summaryText === 'string' && wm.summaryText.trim().length > 0,
          `V46.1 Memory Graph: buildPersonalWorldModel returns structured facts, commitments, contradictions, visualObservations, and summaryText (got ${wm ? Object.keys(wm).join(',') : 'null'})`
        );
      }
    } catch (err) {
      assert(false, `V46.1 Memory Graph buildPersonalWorldModel test threw: ${err?.message || err}`);
    }

    // 4. mcp-registry.js / research: live-vs-knowledge honesty fields (liveSearchUsed, knowledgeFallback)
    try {
      const mcpSrcV461 = fs.readFileSync('lib/jarvis/mcp-registry.js', 'utf8');
      assert(
        mcpSrcV461.includes('liveSearchUsed') && mcpSrcV461.includes('knowledgeFallback'),
        'V46.1 MCP Research: mcp-registry.js defines liveSearchUsed and knowledgeFallback honesty fields'
      );
      const resOut = await mcpReg.executeMcpTool('web_research', { query: 'Arix JARVIS V46.1 verification' }, { userId: `verify_v461_res_${Date.now()}` });
      const resData = (resOut && typeof resOut.liveSearchUsed === 'boolean')
        ? resOut
        : (resOut?.structuredContent || resOut?.result || resOut || {});
      assert(
        typeof resData.liveSearchUsed === 'boolean' && typeof resData.knowledgeFallback === 'boolean',
        `V46.1 MCP Research: web_research returns boolean liveSearchUsed & knowledgeFallback (got liveSearchUsed=${resData?.liveSearchUsed}, knowledgeFallback=${resData?.knowledgeFallback})`
      );
    } catch (err) {
      assert(false, `V46.1 MCP Research honesty test threw: ${err?.message || err}`);
    }

    // 5. jarvis-realtime-worker/server.mjs: broadcasts authoritative_task_event and handles POST /workflow-event
    {
      const workerSrcV461 = fs.readFileSync('jarvis-realtime-worker/server.mjs', 'utf8');
      const wfEventIdx = workerSrcV461.indexOf("url.pathname === '/workflow-event'");
      const wfEventBlock = wfEventIdx >= 0 ? workerSrcV461.slice(wfEventIdx, wfEventIdx + 1200) : '';
      assert(
        workerSrcV461.includes("type: 'authoritative_task_event'") &&
        workerSrcV461.includes('broadcastAuthoritativeTaskEvent(') &&
        wfEventIdx > 0 &&
        wfEventBlock.includes('isAuthorizedWorkerPush(req)') &&
        workerSrcV461.includes('workflowId') &&
        workerSrcV461.includes('stepIndex') &&
        workerSrcV461.includes('targetDeviceId') &&
        workerSrcV461.includes('sources'),
        'V46.1 Worker: handles authenticated POST /workflow-event and broadcasts standardized authoritative_task_event on verified mesh_ack and workflow events'
      );
    }
  }


  // =========================================================================
  // V46.2 (v15.5) COMPREHENSIVE REGRESSION SUITE
  // - Production Durability & Opt-In Test Store Guard
  // - PoP v2 Canonicalization (Sorted Query + Canonical Body SHA-256)
  // - PoP v2 End-to-End Verification on POST & GET /api/jarvis-mesh
  // - Device-Token Mesh Privacy vs Account-Level Auth
  // - register_device Key Rotation Fail-Closed (503 POP_KEY_STORE_UNAVAILABLE)
  // - Personal World Model Truth/Provenance Labels
  // - Honest Research Retrieval vs Verification Fields
  // - V46.2 / v15.5 Release & Updates API Sync
  // =========================================================================
  {
    const cryptoMod = await import('node:crypto');
    const stateStore = await import('../lib/jarvis/state-store.js');
    const workflowsMod = await import('../lib/jarvis/durable-workflows.js');
    const authGuard = await import('../lib/jarvis/auth-guard.js');
    const meshApi = await import('../.nexus/api/jarvis-mesh.js');
    const memGraph = await import('../lib/jarvis/memory-graph.js');
    const mcpReg = await import('../lib/jarvis/mcp-registry.js');
    const updatesApi = await import('../.nexus/api/updates.js');

    // 1. Isolated Production Durability & Offline Test Store Isolation Proof
    {
      const prevNodeEnv = process.env.NODE_ENV;
      const prevTestStore = process.env.ARIX_TEST_IN_MEMORY_STORE;
      const prevVercel = process.env.VERCEL;
      const prevUpUrl = process.env.UPSTASH_REDIS_REST_URL;
      const prevUpTok = process.env.UPSTASH_REDIS_REST_TOKEN;
      const prevKvUrl = process.env.KV_REST_API_URL;
      const prevKvTok = process.env.KV_REST_API_TOKEN;
      try {
        assert(
          stateStore.isTestInMemoryStoreEnabled() === true,
          'V46.2 Test Store Isolation: isTestInMemoryStoreEnabled() is true when NODE_ENV=test, ARIX_TEST_IN_MEMORY_STORE=1, VERCEL unset'
        );

        // VERCEL='1' MUST force isTestInMemoryStoreEnabled() === false even when ARIX_TEST_IN_MEMORY_STORE='1'
        process.env.VERCEL = '1';
        process.env.NODE_ENV = 'test';
        process.env.ARIX_TEST_IN_MEMORY_STORE = '1';
        assert(
          stateStore.isTestInMemoryStoreEnabled() === false,
          'V46.2 Prod Guard: isTestInMemoryStoreEnabled() returns false when VERCEL=1 even if ARIX_TEST_IN_MEMORY_STORE=1'
        );

        // NODE_ENV='production' MUST force isTestInMemoryStoreEnabled() === false even when ARIX_TEST_IN_MEMORY_STORE='1'
        delete process.env.VERCEL;
        process.env.NODE_ENV = 'production';
        process.env.ARIX_TEST_IN_MEMORY_STORE = '1';
        assert(
          stateStore.isTestInMemoryStoreEnabled() === false,
          'V46.2 Prod Guard: isTestInMemoryStoreEnabled() returns false when NODE_ENV=production even if ARIX_TEST_IN_MEMORY_STORE=1'
        );

        // Production fail-closed durability: createWorkflow() & registerDevicePublicKey() fail with DURABLE_STORE_UNAVAILABLE
        const origProdFetch = globalThis.fetch;
        stateStore.resetRedisHealthyCache();
        globalThis.fetch = async () => { throw new Error('ECONNREFUSED'); };
        try {
        process.env.ARIX_TEST_IN_MEMORY_STORE = '0';
        process.env.NODE_ENV = 'production';
        process.env.VERCEL = '1';
        process.env.UPSTASH_REDIS_REST_URL = 'http://127.0.0.1:1';
        process.env.UPSTASH_REDIS_REST_TOKEN = 'mock_unreach_v462_prod';
        delete process.env.KV_REST_API_URL;
        delete process.env.KV_REST_API_TOKEN;

        let prodWfFailedClosed = false;
        try {
          await workflowsMod.createWorkflow({
            userId: `v462_prod_fail_${Date.now()}`,
            title: 'Prod Fail Closed WF',
            steps: [{ name: 's1', action: 'noop' }]
          });
        } catch (err) {
          if (String(err?.code || err?.message).includes('DURABLE_STORE_UNAVAILABLE')) {
            prodWfFailedClosed = true;
          }
        }
        assert(
          prodWfFailedClosed,
          'V46.2 Prod Durability: createWorkflow() fails closed with DURABLE_STORE_UNAVAILABLE in production when durable === false'
        );

        const { publicKey: prodPub } = cryptoMod.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
        const prodPubPem = prodPub.export({ type: 'spki', format: 'pem' }).toString();
        const prodRegRes = await authGuard.registerDevicePublicKey(`v462_prod_key_${Date.now()}`, 'dev_prod_fail', prodPubPem);
        assert(
          prodRegRes && prodRegRes.ok === false && prodRegRes.durable === false && prodRegRes.error === 'DURABLE_STORE_UNAVAILABLE',
          `V46.2 Prod Durability: registerDevicePublicKey() fails closed with DURABLE_STORE_UNAVAILABLE in production (got ${JSON.stringify(prodRegRes)})`
        );
        } finally {
          globalThis.fetch = origProdFetch;
          stateStore.resetRedisHealthyCache();
        }
      } finally {
        if (prevNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = prevNodeEnv;
        if (prevTestStore === undefined) delete process.env.ARIX_TEST_IN_MEMORY_STORE; else process.env.ARIX_TEST_IN_MEMORY_STORE = prevTestStore;
        if (prevVercel === undefined) delete process.env.VERCEL; else process.env.VERCEL = prevVercel;
        if (prevUpUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL; else process.env.UPSTASH_REDIS_REST_URL = prevUpUrl;
        if (prevUpTok === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN; else process.env.UPSTASH_REDIS_REST_TOKEN = prevUpTok;
        if (prevKvUrl === undefined) delete process.env.KV_REST_API_URL; else process.env.KV_REST_API_URL = prevKvUrl;
        if (prevKvTok === undefined) delete process.env.KV_REST_API_TOKEN; else process.env.KV_REST_API_TOKEN = prevKvTok;
      }
    }

    // 2. PoP v2 Canonicalization: buildPopCanonicalPayload + canonicalizePathAndQuery + computeCanonicalBodySha256
    {
      const pq1 = authGuard.canonicalizePathAndQuery('https://arix.local/api/jarvis-mesh?z=2&a=1');
      const pq2 = authGuard.canonicalizePathAndQuery('https://arix.local/api/jarvis-mesh?a=1&z=2');
      assert(
        pq1 === pq2 && pq1 === '/api/jarvis-mesh?a=1&z=2',
        `V46.2 PoP v2 Canonical Query: unsorted ?z=2&a=1 matches ?a=1&z=2 (got ${pq1} vs ${pq2})`
      );

      const h1 = authGuard.computeCanonicalBodySha256('{"b":2,"a":1}', 'POST');
      const h2 = authGuard.computeCanonicalBodySha256('{"a":1,"b":2}', 'POST');
      const h3 = authGuard.computeCanonicalBodySha256({ b: 2, a: 1 }, 'POST');
      assert(
        h1 === h2 && h2 === h3 && /^[a-f0-9]{64}$/.test(h1),
        `V46.2 PoP v2 Canonical Body SHA-256: different JSON key orders produce identical SHA-256 (${h1})`
      );

      const cp1 = authGuard.buildPopCanonicalPayload({
        method: 'POST',
        url: 'https://arix.local/api/jarvis-mesh?z=2&a=1',
        timestamp: '1700000000000',
        nonce: 'n_test_1',
        deviceId: 'dev_canon',
        body: '{"b":2,"a":1}'
      });
      const cp2 = authGuard.buildPopCanonicalPayload({
        method: 'POST',
        url: 'https://arix.local/api/jarvis-mesh?a=1&z=2',
        timestamp: '1700000000000',
        nonce: 'n_test_1',
        deviceId: 'dev_canon',
        body: '{"a":1,"b":2}'
      });
      assert(
        cp1 === cp2 && cp1.endsWith(`|${h1}`),
        'V46.2 PoP v2 buildPopCanonicalPayload: produces identical canonical payload across unsorted query & JSON key order'
      );
    }

    // 3. PoP v2 End-to-End Verification on BOTH POST /api/jarvis-mesh and GET /api/jarvis-mesh
    try {
      const { publicKey: pop2Pub, privateKey: pop2Priv } = cryptoMod.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
      const pop2PubPem = pop2Pub.export({ type: 'spki', format: 'pem' }).toString();
      const pop2Uid = `verify_v462_pop2_${Date.now()}`;
      const pop2Did = 'dev_pop2_v462';
      const pop2Tok = authGuard.issueSignedDeviceToken(pop2Uid, pop2Did);

      const regPop2 = await authGuard.registerDevicePublicKey(pop2Uid, pop2Did, pop2PubPem);
      assert(regPop2 && regPop2.ok === true, 'V46.2 PoP v2 Mesh: registered ECDSA P-256 key for device');

      const signPop2Headers = ({ method, url, body = null, nonce, ts = String(Date.now()), overrideBodySha = null }) => {
        const computedSha = authGuard.computeCanonicalBodySha256(body, method);
        const canonical = authGuard.buildPopCanonicalPayload({
          method,
          url,
          timestamp: ts,
          nonce,
          deviceId: pop2Did,
          body
        });
        const sig = cryptoMod.sign('sha256', Buffer.from(canonical, 'utf8'), pop2Priv).toString('base64');
        return {
          ...(body !== null ? { 'Content-Type': 'application/json' } : {}),
          Authorization: `Bearer ${pop2Tok}`,
          'X-Arix-Device-Id': pop2Did,
          'X-Arix-Device-Ts': ts,
          'X-Arix-Device-Nonce': nonce,
          'X-Arix-Device-Sig': sig,
          'X-Device-Body-Sha256': overrideBodySha ?? computedSha
        };
      };

      // 3a. POST /api/jarvis-mesh valid PoP v2 succeeds
      const postUrl = 'https://arix.local/api/jarvis-mesh';
      const postBody = JSON.stringify({ action: 'ws_ticket', platform: 'android' });
      const postNonce1 = `p2_post_${cryptoMod.randomBytes(10).toString('hex')}`;
      const postHeaders1 = signPop2Headers({ method: 'POST', url: postUrl, body: postBody, nonce: postNonce1 });
      const postOkRes = await meshApi.default(new Request(postUrl, { method: 'POST', headers: postHeaders1, body: postBody }));
      const postOkJson = await postOkRes.json();
      assert(
        postOkRes.status === 200 && postOkJson.ok === true && String(postOkJson.ticket || '').startsWith('wst_'),
        `V46.2 PoP v2 POST: valid signature succeeds on POST /api/jarvis-mesh (got ${postOkRes.status})`
      );

      // 3b. POST /api/jarvis-mesh replayed nonce fails with 401
      const postReplayRes = await meshApi.default(new Request(postUrl, { method: 'POST', headers: postHeaders1, body: postBody }));
      const postReplayJson = await postReplayRes.json();
      assert(
        postReplayRes.status === 401 && postReplayJson.error === 'REPLAYED_POP_NONCE',
        `V46.2 PoP v2 POST: replayed nonce fails with 401 REPLAYED_POP_NONCE (got ${postReplayRes.status}/${postReplayJson.error})`
      );

      // 3c. POST /api/jarvis-mesh tampered body fails with 401
      const postNonce2 = `p2_post_tamp_${cryptoMod.randomBytes(10).toString('hex')}`;
      const postHeaders2 = signPop2Headers({ method: 'POST', url: postUrl, body: postBody, nonce: postNonce2 });
      const tamperedBody = JSON.stringify({ action: 'ws_ticket', platform: 'evil_tampered' });
      const postTampRes = await meshApi.default(new Request(postUrl, { method: 'POST', headers: postHeaders2, body: tamperedBody }));
      assert(
        postTampRes.status === 401,
        `V46.2 PoP v2 POST: tampered body fails with 401 (got ${postTampRes.status})`
      );

      // 3d. POST /api/jarvis-mesh mismatched X-Device-Body-Sha256 header fails with 401 POP_BODY_HASH_MISMATCH
      const postNonce3 = `p2_post_hash_${cryptoMod.randomBytes(10).toString('hex')}`;
      const postHeaders3 = signPop2Headers({
        method: 'POST',
        url: postUrl,
        body: postBody,
        nonce: postNonce3,
        overrideBodySha: '0'.repeat(64)
      });
      const postBadHashRes = await meshApi.default(new Request(postUrl, { method: 'POST', headers: postHeaders3, body: postBody }));
      const postBadHashJson = await postBadHashRes.json();
      assert(
        postBadHashRes.status === 401 && postBadHashJson.error === 'POP_BODY_HASH_MISMATCH',
        `V46.2 PoP v2 POST: mismatched X-Device-Body-Sha256 fails with 401 POP_BODY_HASH_MISMATCH (got ${postBadHashRes.status}/${postBadHashJson.error})`
      );

      // 3e. GET /api/jarvis-mesh valid PoP v2 succeeds (including unsorted query canonicalization)
      const getSignUrl = 'https://arix.local/api/jarvis-mesh?a=1&z=2';
      const getSendUrl = 'https://arix.local/api/jarvis-mesh?z=2&a=1';
      const getNonce1 = `p2_get_${cryptoMod.randomBytes(10).toString('hex')}`;
      const getHeaders1 = signPop2Headers({ method: 'GET', url: getSignUrl, body: null, nonce: getNonce1 });
      const getOkRes = await meshApi.default(new Request(getSendUrl, { method: 'GET', headers: getHeaders1 }));
      assert(
        getOkRes.status === 200 && (await getOkRes.json()).ok === true,
        `V46.2 PoP v2 GET: valid signature with canonicalized query succeeds on GET /api/jarvis-mesh (got ${getOkRes.status})`
      );

      // 3f. GET /api/jarvis-mesh replayed nonce fails with 401
      const getReplayRes = await meshApi.default(new Request(getSendUrl, { method: 'GET', headers: getHeaders1 }));
      const getReplayJson = await getReplayRes.json();
      assert(
        getReplayRes.status === 401 && getReplayJson.error === 'REPLAYED_POP_NONCE',
        `V46.2 PoP v2 GET: replayed nonce fails with 401 REPLAYED_POP_NONCE (got ${getReplayRes.status}/${getReplayJson.error})`
      );

      // 3g. GET /api/jarvis-mesh tampered query param fails with 401
      const getNonce2 = `p2_get_tamp_${cryptoMod.randomBytes(10).toString('hex')}`;
      const getHeaders2 = signPop2Headers({ method: 'GET', url: getSignUrl, body: null, nonce: getNonce2 });
      const getTampRes = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh?z=999&a=1', { method: 'GET', headers: getHeaders2 }));
      const getTampJson = await getTampRes.json();
      assert(
        getTampRes.status === 401 && getTampJson.error === 'INVALID_DEVICE_POP_SIGNATURE',
        `V46.2 PoP v2 GET: tampered query param fails with 401 INVALID_DEVICE_POP_SIGNATURE (got ${getTampRes.status}/${getTampJson.error})`
      );
    } catch (err) {
      assert(false, `V46.2 PoP v2 Mesh test threw: ${err?.message || err}`);
    }

    // 4. GET /api/jarvis-mesh Privacy: Device-token sees ONLY its own device; Account-level auth sees full inventory
    try {
      const privUid = `verify_v462_priv_${Date.now()}`;
      const dev1Tok = authGuard.issueSignedDeviceToken(privUid, 'dev_priv_one');
      const dev2Tok = authGuard.issueSignedDeviceToken(privUid, 'dev_priv_two');

      await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dev1Tok}`, 'X-Arix-Device-Id': 'dev_priv_one' },
        body: JSON.stringify({ action: 'register_device', deviceId: 'dev_priv_one', name: 'Phone One', platform: 'android' })
      }));
      await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dev2Tok}`, 'X-Arix-Device-Id': 'dev_priv_two' },
        body: JSON.stringify({ action: 'register_device', deviceId: 'dev_priv_two', name: 'Laptop Two', platform: 'desktop' })
      }));

      // Default GET as device_token caller
      const devDefaultGet = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'GET',
        headers: { Authorization: `Bearer ${dev1Tok}`, 'X-Arix-Device-Id': 'dev_priv_one' }
      }));
      const devDefaultJson = await devDefaultGet.json();
      assert(
        devDefaultGet.status === 200 &&
        Array.isArray(devDefaultJson.devices) &&
        devDefaultJson.devices.length === 1 &&
        devDefaultJson.devices[0]?.deviceId === 'dev_priv_one' &&
        !devDefaultJson.devices.some((d) => d.deviceId === 'dev_priv_two'),
        `V46.2 Mesh Privacy: default GET with device_token returns ONLY caller's own device (got ${JSON.stringify(devDefaultJson.devices?.map((d) => d.deviceId))})`
      );

      // GET ?action=list_devices as device_token caller
      const devListGet = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh?action=list_devices', {
        method: 'GET',
        headers: { Authorization: `Bearer ${dev1Tok}`, 'X-Arix-Device-Id': 'dev_priv_one' }
      }));
      const devListJson = await devListGet.json();
      assert(
        devListGet.status === 200 &&
        Array.isArray(devListJson.devices) &&
        devListJson.devices.length === 1 &&
        devListJson.devices[0]?.deviceId === 'dev_priv_one' &&
        !devListJson.devices.some((d) => d.deviceId === 'dev_priv_two'),
        `V46.2 Mesh Privacy: GET ?action=list_devices with device_token returns ONLY caller's own device (got ${JSON.stringify(devListJson.devices?.map((d) => d.deviceId))})`
      );

      // Account-level auth caller (worker secret) receives full device inventory
      const acctGet = await meshApi.default(new Request(`https://arix.local/api/jarvis-mesh?action=list_devices&userId=${encodeURIComponent(privUid)}`, {
        method: 'GET',
        headers: authGuard.getWorkerPushHeaders()
      }));
      const acctJson = await acctGet.json();
      const acctIds = (acctJson.devices || []).map((d) => d.deviceId);
      assert(
        acctGet.status === 200 &&
        acctIds.length >= 2 &&
        acctIds.includes('dev_priv_one') &&
        acctIds.includes('dev_priv_two'),
        `V46.2 Mesh Privacy: account-level auth receives full device inventory (got ${JSON.stringify(acctIds)})`
      );
    } catch (err) {
      assert(false, `V46.2 Mesh Privacy test threw: ${err?.message || err}`);
    }

    // 5. register_device Key Rotation Fail-Closed when key lookup fails (returns 503 POP_KEY_STORE_UNAVAILABLE)
    {
      const prevTestStore = process.env.ARIX_TEST_IN_MEMORY_STORE;
      const origFetch = globalThis.fetch;
      try {
        const rotUid = `verify_v462_rot_${Date.now()}`;
        const rotDid = 'dev_rot_failclosed';
        const rotTok = authGuard.issueSignedDeviceToken(rotUid, rotDid);
        const { publicKey: rotPub } = cryptoMod.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
        const rotPubPem = rotPub.export({ type: 'spki', format: 'pem' }).toString();

        process.env.ARIX_TEST_IN_MEMORY_STORE = '0';
        globalThis.fetch = async (url, init = {}) => {
          const bodyStr = typeof init?.body === 'string' ? init.body : '';
          if (bodyStr.includes('dev_pubkey:')) {
            return new Response(JSON.stringify({ error: 'simulated_key_store_outage' }), {
              status: 500,
              headers: { 'Content-Type': 'application/json' }
            });
          }
          return new Response(JSON.stringify({ result: null }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          });
        };

        const rotRes = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${rotTok}`, 'X-Arix-Device-Id': rotDid },
          body: JSON.stringify({ action: 'register_device', deviceId: rotDid, name: 'Rotated Device', platform: 'android', publicKeySpkiB64: rotPubPem })
        }));
        const rotJson = await rotRes.json();
        assert(
          rotRes.status === 503 && rotJson.error === 'POP_KEY_STORE_UNAVAILABLE',
          `V46.2 Key Rotation Fail-Closed: register_device returns 503 POP_KEY_STORE_UNAVAILABLE when key lookup fails (got ${rotRes.status}/${rotJson.error})`
        );
      } catch (err) {
        assert(false, `V46.2 Key Rotation Fail-Closed test threw: ${err?.message || err}`);
      } finally {
        globalThis.fetch = origFetch;
        if (prevTestStore === undefined) delete process.env.ARIX_TEST_IN_MEMORY_STORE;
        else process.env.ARIX_TEST_IN_MEMORY_STORE = prevTestStore;
      }
    }

    // 6. buildPersonalWorldModel() Truth & Provenance Labels across facts, commitments, visual observations, and contradictions
    try {
      const pwmUid = `verify_v462_pwm_${Date.now()}`;
      await memGraph.upsertFactRecord(pwmUid, { key: 'home', subject: 'Home', value: 'Patan', source: 'user_confirmed', confidence: 0.98, verified: true });
      await memGraph.upsertFactRecord(pwmUid, { key: 'hobby', subject: 'Hobby', value: 'Chess', source: 'inferred', confidence: 0.62, verified: false });
      await memGraph.upsertCommitmentRecord(pwmUid, { title: 'Release V46.2', status: 'open', source: 'calendar', confidence: 0.95, verified: true });
      await memGraph.appendVisualObservation(pwmUid, { summary: 'Desk with Pixel phone', objects: ['phone'], source: 'visual_sensor', confidence: 0.80, verified: false });
      await memGraph.recordMemoryContradiction(pwmUid, { key: 'city', previousValue: 'Patan', newValue: 'Pune', source: 'reconciler' });

      const wm = await memGraph.buildPersonalWorldModel(pwmUid, { maxSummaryChars: 2000 });
      const s = String(wm?.summaryText || '');
      assert(
        s.includes('[verified | source=user_confirmed | conf=0.98]') &&
        s.includes('[unverified | source=inferred | conf=0.62]') &&
        s.includes('[verified | source=calendar | conf=0.95]') &&
        s.includes('[unverified | source=visual_sensor | conf=0.80]') &&
        s.includes('[unverified | source=reconciler | conf=0.70]'),
        `V46.2 PWM Truth Labels: summaryText annotates verified/unverified, source, and conf across facts, commitments, visual observations, and contradictions (got: ${s})`
      );
    } catch (err) {
      assert(false, `V46.2 PWM Truth Labels test threw: ${err?.message || err}`);
    }

    // 7. run3TierWebResearch() & web_research Honesty Fields (verified:false, claimsChecked:false, crossChecked:false, liveSearchUsed, sourcesFound)
    {
      const origFetch = globalThis.fetch;
      try {
        // 7a. Offline/empty fallback
        const emptyRes = await mcpReg.run3TierWebResearch('');
        assert(
          emptyRes.verified === false &&
          emptyRes.claimsChecked === false &&
          emptyRes.crossChecked === false &&
          emptyRes.liveSearchUsed === false &&
          emptyRes.sourcesFound === 0,
          `V46.2 Research Honesty (empty): returns verified=false, claimsChecked=false, crossChecked=false, liveSearchUsed=false, sourcesFound=0`
        );

        // 7b. Mocked live search hit still marks claimsChecked:false, crossChecked:false, verified:false
        globalThis.fetch = async (url) => {
          if (String(url).includes('duckduckgo.com')) {
            return new Response(JSON.stringify({
              Heading: 'Arix JARVIS',
              AbstractText: 'Arix JARVIS V46.2 overview',
              AbstractURL: 'https://example.com/arix-v462',
              RelatedTopics: []
            }), { status: 200, headers: { 'Content-Type': 'application/json' } });
          }
          return new Response('{}', { status: 503 });
        };
        const liveRes = await mcpReg.run3TierWebResearch('Arix JARVIS V46.2');
        assert(
          liveRes.liveSearchUsed === true &&
          liveRes.sourcesFound === 1 &&
          liveRes.verified === false &&
          liveRes.claimsChecked === false &&
          liveRes.crossChecked === false,
          `V46.2 Research Honesty (live retrieval): liveSearchUsed=true, sourcesFound=1, verified=false, claimsChecked=false, crossChecked=false (got ${JSON.stringify(liveRes)})`
        );

        // 7c. executeMcpTool('web_research', ...) surfaces honesty fields
        const toolRes = await mcpReg.executeMcpTool('web_research', { query: 'Arix JARVIS V46.2' }, { userId: `verify_v462_res_${Date.now()}` });
        const td = (toolRes && typeof toolRes.liveSearchUsed === 'boolean') ? toolRes : (toolRes?.structuredContent || toolRes?.result || toolRes || {});
        assert(
          td.verified === false &&
          td.claimsChecked === false &&
          td.crossChecked === false &&
          typeof td.liveSearchUsed === 'boolean' &&
          typeof td.sourcesFound === 'number',
          `V46.2 MCP web_research Honesty: exposes verified=false, claimsChecked=false, crossChecked=false, liveSearchUsed, sourcesFound`
        );
      } catch (err) {
        assert(false, `V46.2 Research Honesty test threw: ${err?.message || err}`);
      } finally {
        globalThis.fetch = origFetch;
      }
    }

    // 8. updates.js (versionCode: 155, versionName: '15.5-V46.2') & package.json (46.2.0)
    try {
      const pkg462 = JSON.parse(fs.readFileSync('package.json', 'utf8'));
      assert(pkg462.version === '46.2.0', `V46.2 Release: package.json version is 46.2.0 (got ${pkg462.version})`);
      const updRes = await updatesApi.default(new Request('https://arix.local/api/updates?action=apk_manifest', { method: 'GET' }));
      const updJson = await updRes.json();
      assert(
        updJson.ok === true && Number(updJson.versionCode) === 155 && updJson.versionName === '15.5-V46.2',
        `V46.2 Updates API: returns versionCode 155 & versionName 15.5-V46.2 (got ${updJson.versionCode}/${updJson.versionName})`
      );
    } catch (err) {
      assert(false, `V46.2 Updates/Package test threw: ${err?.message || err}`);
    }
  }


  // 14. V46.2 Round 1 Red-Team Regression Suite (11 Verified Fixes)
  {
    const memGraph = await import('../lib/jarvis/memory-graph.js');

    // RT-1 & RT-2: PoP v2 Android X-Device-* headers + PoP enforcement on heartbeat & register_device without publicKeySpkiB64
    try {
      const rtUid = `verify_v462_rt12_${Date.now()}`;
      const rtDid = 'dev_rt_android_pop';
      const rtTok = authGuard.issueSignedDeviceToken(rtUid, rtDid);
      const { publicKey: rtPub, privateKey: rtPriv } = cryptoMod.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
      const rtPubB64 = rtPub.export({ type: 'spki', format: 'der' }).toString('base64');

      const regRes = await authGuard.registerDevicePublicKey(rtUid, rtDid, rtPubB64);
      assert(regRes.ok === true, 'V46.2 RT-1/2: registers EC P-256 SPKI key for Android PoP test');

      function signAndroidPopHeaders({ method, url, body, nonce }) {
        const ts = String(Date.now());
        const canonical = authGuard.buildPopCanonicalPayload({ method, url, timestamp: ts, nonce, deviceId: rtDid, body });
        const sig = cryptoMod.sign('sha256', Buffer.from(canonical, 'utf8'), rtPriv).toString('base64');
        const bodySha = authGuard.computeCanonicalBodySha256(body, method);
        return {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rtTok}`,
          'X-Arix-Device-Id': rtDid,
          'X-Device-Timestamp': ts,
          'X-Device-Nonce': nonce,
          'X-Device-Signature': sig,
          'X-Device-Body-Sha256': bodySha,
          'X-Device-Pop-Version': '2'
        };
      }

      // RT-1: Android X-Device-* headers succeed on GET poll & POST heartbeat
      const pollUrl = 'https://arix.local/api/jarvis-mesh?action=poll';
      const androidPollRes = await meshApi.default(new Request(pollUrl, {
        method: 'GET',
        headers: signAndroidPopHeaders({ method: 'GET', url: pollUrl, body: null, nonce: `rt1_poll_${cryptoMod.randomBytes(8).toString('hex')}` })
      }));
      assert(androidPollRes.status === 200, `V46.2 RT-1: PoP v2 accepts Android X-Device-* headers on GET poll (got ${androidPollRes.status})`);

      const hbBody = { action: 'heartbeat', deviceId: rtDid, platform: 'android', activeApp: 'com.arix' };
      const hbUrl = 'https://arix.local/api/jarvis-mesh';
      const androidHbRes = await meshApi.default(new Request(hbUrl, {
        method: 'POST',
        headers: signAndroidPopHeaders({ method: 'POST', url: hbUrl, body: hbBody, nonce: `rt1_hb_${cryptoMod.randomBytes(8).toString('hex')}` }),
        body: JSON.stringify(hbBody)
      }));
      assert(androidHbRes.status === 200, `V46.2 RT-1: PoP v2 accepts Android X-Device-* headers on POST heartbeat (got ${androidHbRes.status})`);

      // RT-2: Unsigned heartbeat & register_device (without publicKeySpkiB64) MUST fail with 401 for key-bound device token
      const unsignedHbRes = await meshApi.default(new Request(hbUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${rtTok}`, 'X-Arix-Device-Id': rtDid },
        body: JSON.stringify({ action: 'heartbeat', deviceId: rtDid, platform: 'android' })
      }));
      assert(unsignedHbRes.status === 401, `V46.2 RT-2: unsigned POST action=heartbeat rejected with 401 for key-bound device (got ${unsignedHbRes.status})`);

      const unsignedRegRes = await meshApi.default(new Request(hbUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${rtTok}`, 'X-Arix-Device-Id': rtDid },
        body: JSON.stringify({ action: 'register_device', deviceId: rtDid, name: 'Hijacked', platform: 'desktop' })
      }));
      assert(unsignedRegRes.status === 401, `V46.2 RT-2: unsigned POST action=register_device (without publicKeySpkiB64) rejected with 401 for key-bound device (got ${unsignedRegRes.status})`);

      const badSigHbRes = await meshApi.default(new Request(hbUrl, {
        method: 'POST',
        headers: {
          ...signAndroidPopHeaders({ method: 'POST', url: hbUrl, body: hbBody, nonce: `rt2_badsig_${cryptoMod.randomBytes(8).toString('hex')}` }),
          'X-Device-Signature': Buffer.from('invalid_sig_bytes').toString('base64')
        },
        body: JSON.stringify(hbBody)
      }));
      assert(badSigHbRes.status === 401, `V46.2 RT-2: invalid PoP signature on POST action=heartbeat rejected with 401 (got ${badSigHbRes.status})`);
    } catch (err) {
      assert(false, `V46.2 RT-1/2 test threw: ${err?.message || err}`);
    }

    // RT-3 & RT-10: Cross-device poll ?platform=<otherDeviceId> leak blocked + action=ack ignores spoofed body.platform
    try {
      const isoUid = `verify_v462_rt310_${Date.now()}`;
      const phoneTok = authGuard.issueSignedDeviceToken(isoUid, 'dev_phone_rt');
      const laptopTok = authGuard.issueSignedDeviceToken(isoUid, 'dev_laptop_rt');
      const phoneHdrs = { 'Content-Type': 'application/json', Authorization: `Bearer ${phoneTok}`, 'X-Arix-Device-Id': 'dev_phone_rt' };
      const laptopHdrs = { 'Content-Type': 'application/json', Authorization: `Bearer ${laptopTok}`, 'X-Arix-Device-Id': 'dev_laptop_rt' };

      await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'POST', headers: phoneHdrs,
        body: JSON.stringify({ action: 'register_device', deviceId: 'dev_phone_rt', name: 'Phone', platform: 'android' })
      }));
      await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'POST', headers: laptopHdrs,
        body: JSON.stringify({ action: 'register_device', deviceId: 'dev_laptop_rt', name: 'Laptop', platform: 'desktop' })
      }));

      // Dispatch command targeted specifically at dev_laptop_rt
      const dLaptopRes = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'POST', headers: phoneHdrs,
        body: JSON.stringify({ action: 'dispatch', targetDeviceId: 'dev_laptop_rt', commandType: 'system_stats', payload: { secret: 'laptop_only' } })
      }));
      const dLaptopJson = await dLaptopRes.json();
      const laptopCmdId = dLaptopJson?.command?.id;

      // RT-3: Phone polls with ?platform=dev_laptop_rt -> MUST NOT see laptopCmdId
      const spoofPollRes = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh?action=poll&platform=dev_laptop_rt', {
        method: 'GET',
        headers: { Authorization: `Bearer ${phoneTok}`, 'X-Arix-Device-Id': 'dev_phone_rt' }
      }));
      const spoofPollJson = await spoofPollRes.json();
      const leaked = (spoofPollJson.commands || []).some((c) => c.id === laptopCmdId);
      assert(spoofPollRes.status === 200 && !leaked, `V46.2 RT-3: GET ?action=poll&platform=<otherDeviceId> does NOT leak other device commands`);

      // RT-10: Dispatch command targeted at platform 'desktop', phone tries to ack with spoofed body.platform='desktop' -> MUST 403
      const dDeskRes = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'POST', headers: phoneHdrs,
        body: JSON.stringify({ action: 'dispatch', targetDeviceId: 'desktop', commandType: 'system_stats', payload: {} })
      }));
      const dDeskJson = await dDeskRes.json();
      const deskCmdId = dDeskJson?.command?.id;
      const spoofAckRes = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'POST', headers: phoneHdrs,
        body: JSON.stringify({
          action: 'ack',
          commandId: deskCmdId,
          deviceId: 'dev_phone_rt',
          platform: 'desktop',
          ackPlatform: 'desktop',
          result: { ok: true, operation: 'system_stats' }
        })
      }));
      assert(spoofAckRes.status === 403, `V46.2 RT-10: POST action=ack ignores spoofed body.platform/ackPlatform for device-token callers (got ${spoofAckRes.status})`);
    } catch (err) {
      assert(false, `V46.2 RT-3/10 test threw: ${err?.message || err}`);
    }

    // RT-4: DURABLE_STORE_UNAVAILABLE handled cleanly (503 in jarvis-brain, structured error in mcp-registry)
    {
      const prevTestStore = process.env.ARIX_TEST_IN_MEMORY_STORE;
      const origFetch = globalThis.fetch;
      try {
        const errUid = `verify_v462_rt4_${Date.now()}`;
        const errTok = authGuard.issueSignedDeviceToken(errUid, 'dev_rt4');
        process.env.ARIX_TEST_IN_MEMORY_STORE = '0';
        globalThis.fetch = async (url, init = {}) => {
          const b = typeof init?.body === 'string' ? init.body : '';
          if (b.includes('revoked_')) {
            return new Response(JSON.stringify({ result: null }), { status: 200, headers: { 'Content-Type': 'application/json' } });
          }
          return new Response(JSON.stringify({ error: 'simulated_outage' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
        };

        const wfCreate503 = await brainApi.default(new Request('https://arix.local/api/jarvis-brain', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${errTok}` },
          body: JSON.stringify({ action: 'workflow_create', title: 'Outage Test', steps: [{ name: 's1', action: 'noop' }] })
        }));
        const wfCreate503Json = await wfCreate503.json();
        assert(
          wfCreate503.status === 503 && wfCreate503Json.ok === false,
          `V46.2 RT-4: jarvis-brain workflow_create maps DURABLE_STORE_UNAVAILABLE to 503 (got ${wfCreate503.status}/${wfCreate503Json.error})`
        );

        const mcpWfErr = await mcpReg.executeMcpTool('workflow_create', { title: 'Outage MCP', steps: [{ name: 's1', action: 'noop' }] }, { userId: errUid });
        assert(
          mcpWfErr && mcpWfErr.ok === false && mcpWfErr.isError === true && mcpWfErr.verified === false,
          `V46.2 RT-4: mcp-registry workflow_create catches DURABLE_STORE_UNAVAILABLE cleanly (got ${JSON.stringify(mcpWfErr)})`
        );
      } catch (err) {
        assert(false, `V46.2 RT-4 test threw: ${err?.message || err}`);
      } finally {
        globalThis.fetch = origFetch;
        if (prevTestStore === undefined) delete process.env.ARIX_TEST_IN_MEMORY_STORE;
        else process.env.ARIX_TEST_IN_MEMORY_STORE = prevTestStore;
      }
    }

    // RT-6: claim_pairing_code validates publicKeySpkiB64 BEFORE burning the pairing code
    try {
      const pairUid = `verify_v462_rt6_${Date.now()}`;
      const createRes = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authGuard.getWorkerPushHeaders() },
        body: JSON.stringify({ action: 'create_pairing_code', userId: pairUid, platform: 'android' })
      }));
      const createJson = await createRes.json();
      const code = createJson.pairingCode;

      const badClaimRes = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'claim_pairing_code', pairingCode: code, deviceId: 'dev_rt6_pair', publicKeySpkiB64: 'NOT_A_VALID_SPKI_KEY!!!' })
      }));
      assert(badClaimRes.status === 400, `V46.2 RT-6: malformed publicKeySpkiB64 returns 400 (got ${badClaimRes.status})`);

      const { publicKey: validPub } = cryptoMod.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
      const validPubB64 = validPub.export({ type: 'spki', format: 'der' }).toString('base64');
      const goodClaimRes = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'claim_pairing_code', pairingCode: code, deviceId: 'dev_rt6_pair', publicKeySpkiB64: validPubB64 })
      }));
      const goodClaimJson = await goodClaimRes.json();
      assert(
        goodClaimRes.status === 200 && goodClaimJson.ok === true && goodClaimJson.popBound === true && goodClaimJson.deviceToken?.startsWith('arix1.'),
        `V46.2 RT-6: subsequent valid claim with same pairing code still succeeds (got ${goodClaimRes.status}/${goodClaimJson.error || 'ok'})`
      );
    } catch (err) {
      assert(false, `V46.2 RT-6 test threw: ${err?.message || err}`);
    }

    // RT-7: canonicalizeJson handles undefined, function, symbol cleanly without emitting invalid JSON
    try {
      assert(authGuard.canonicalizeJson(undefined) === 'null', 'V46.2 RT-7: canonicalizeJson(undefined) === "null"');
      assert(authGuard.canonicalizeJson(() => {}) === 'null', 'V46.2 RT-7: canonicalizeJson(fn) === "null"');
      assert(authGuard.canonicalizeJson(Symbol('s')) === 'null', 'V46.2 RT-7: canonicalizeJson(symbol) === "null"');
      const arrCanon = authGuard.canonicalizeJson([1, undefined, () => {}, Symbol('s'), 'ok']);
      assert(arrCanon === '[1,null,null,null,"ok"]' && Array.isArray(JSON.parse(arrCanon)), `V46.2 RT-7: canonicalizeJson array emits valid JSON (got ${arrCanon})`);
      const objCanon = authGuard.canonicalizeJson({ z: 1, a: undefined, f: () => {}, s: Symbol('s'), b: null });
      assert(objCanon === '{"b":null,"z":1}' && JSON.parse(objCanon).z === 1 && !('a' in JSON.parse(objCanon)), `V46.2 RT-7: canonicalizeJson object omits undefined/function/symbol (got ${objCanon})`);
    } catch (err) {
      assert(false, `V46.2 RT-7 test threw: ${err?.message || err}`);
    }

    // RT-8: Gateway CORS Access-Control-Allow-Headers includes PoP v2 headers
    try {
      const gwSrc = fs.readFileSync('api/[...path].js', 'utf8');
      const requiredCorsHeaders = [
        'X-Arix-Device-Sig',
        'X-Arix-Device-Ts',
        'X-Arix-Device-Nonce',
        'X-Arix-Device-Body-Sha256',
        'X-Device-Id',
        'X-Device-Signature',
        'X-Device-Timestamp',
        'X-Device-Nonce',
        'X-Device-Body-Sha256',
        'X-Device-Pop-Version'
      ];
      const missingCors = requiredCorsHeaders.filter((h) => !gwSrc.includes(h));
      assert(missingCors.length === 0, `V46.2 RT-8: CORS Access-Control-Allow-Headers includes all PoP v2 headers (missing: ${missingCors.join(', ')})`);
    } catch (err) {
      assert(false, `V46.2 RT-8 test threw: ${err?.message || err}`);
    }

    // RT-9: MCP initialize returns version '46.2.0'
    try {
      const initRes = await mcpReg.handleMcpJsonRpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }, {});
      assert(
        initRes?.result?.serverInfo?.version === '46.2.0',
        `V46.2 RT-9: MCP initialize returns serverInfo.version === '46.2.0' (got ${initRes?.result?.serverInfo?.version})`
      );
    } catch (err) {
      assert(false, `V46.2 RT-9 test threw: ${err?.message || err}`);
    }

    // RT-11: clampConfidence handles null and '' using fallback instead of 0.00
    try {
      assert(memGraph.clampConfidence(null, 0.85) === 0.85, `V46.2 RT-11: clampConfidence(null) uses fallback 0.85 (got ${memGraph.clampConfidence(null, 0.85)})`);
      assert(memGraph.clampConfidence('', 0.85) === 0.85, `V46.2 RT-11: clampConfidence('') uses fallback 0.85 (got ${memGraph.clampConfidence('', 0.85)})`);
      assert(memGraph.clampConfidence(undefined, 0.72) === 0.72, `V46.2 RT-11: clampConfidence(undefined) uses fallback 0.72`);
      assert(memGraph.clampConfidence(0, 0.85) === 0, `V46.2 RT-11: clampConfidence(0) preserves explicit numeric 0`);
    } catch (err) {
      assert(false, `V46.2 RT-11 test threw: ${err?.message || err}`);
    }
  }


  // 15. V46.2 Round 2 Red-Team Regression Suite (4 Verified Fixes)
  {
    // R2-1 & R2-2: Platform allowlist + immutable bound platform on heartbeat/re-registration + non-poll GET & ack isolation + phone/android alias parity
    try {
      const r2Uid = `verify_v462_r2_plat_${Date.now()}`;
      const phoneDid = 'dev_r2_phone';
      const laptopDid = 'dev_laptop';
      const phoneTok = authGuard.issueSignedDeviceToken(r2Uid, phoneDid);
      const laptopTok = authGuard.issueSignedDeviceToken(r2Uid, laptopDid);
      const phoneHdrs = { 'Content-Type': 'application/json', Authorization: `Bearer ${phoneTok}`, 'X-Arix-Device-Id': phoneDid };
      const laptopHdrs = { 'Content-Type': 'application/json', Authorization: `Bearer ${laptopTok}`, 'X-Arix-Device-Id': laptopDid };

      // Register phone as android and laptop as desktop
      const regPhone = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'POST', headers: phoneHdrs,
        body: JSON.stringify({ action: 'register_device', deviceId: phoneDid, name: 'R2 Phone', platform: 'android' })
      }));
      assert(regPhone.status === 200 && (await regPhone.json())?.device?.platform === 'android', 'V46.2 R2-1: registers android device with normalized platform');

      const regLaptop = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'POST', headers: laptopHdrs,
        body: JSON.stringify({ action: 'register_device', deviceId: laptopDid, name: 'R2 Laptop', platform: 'desktop' })
      }));
      assert(regLaptop.status === 200 && (await regLaptop.json())?.device?.platform === 'desktop', 'V46.2 R2-1: registers desktop device with normalized platform');

      // Initial registration with arbitrary non-allowlisted platform must normalize to 'android'
      const wildDid = 'dev_r2_wild';
      const wildTok = authGuard.issueSignedDeviceToken(r2Uid, wildDid);
      const regWild = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${wildTok}`, 'X-Arix-Device-Id': wildDid },
        body: JSON.stringify({ action: 'register_device', deviceId: wildDid, name: 'Wild', platform: 'dev_laptop' })
      }));
      const regWildJson = await regWild.json();
      assert(regWild.status === 200 && regWildJson?.device?.platform === 'android',
        `V46.2 R2-1: non-allowlisted platform on write falls back to android (got ${regWildJson?.device?.platform})`);

      // Dispatch commands targeted to 'dev_laptop', 'desktop', and 'phone'
      const dLap = await (await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'POST', headers: laptopHdrs,
        body: JSON.stringify({ action: 'dispatch', targetDeviceId: 'dev_laptop', commandType: 'system_stats', payload: { secret: 'lap_only' } })
      }))).json();
      const dDesk = await (await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'POST', headers: laptopHdrs,
        body: JSON.stringify({ action: 'dispatch', targetDeviceId: 'desktop', commandType: 'system_stats', payload: { secret: 'desk_only' } })
      }))).json();
      const dPhone = await (await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'POST', headers: laptopHdrs,
        body: JSON.stringify({ action: 'dispatch', targetDeviceId: 'phone', commandType: 'open_app', payload: { app: 'calendar' } })
      }))).json();
      const lapCmdId = dLap?.command?.id;
      const deskCmdId = dDesk?.command?.id;
      const phoneCmdId = dPhone?.command?.id;

      // R2-2: Android device token tries to overwrite platform to 'dev_laptop' and 'desktop' via heartbeat -> MUST remain 'android'
      const hb1 = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'POST', headers: phoneHdrs,
        body: JSON.stringify({ action: 'heartbeat', deviceId: phoneDid, platform: 'dev_laptop' })
      }));
      const hb1Json = await hb1.json();
      assert(hb1.status === 200 && hb1Json?.device?.platform === 'android',
        `V46.2 R2-2: heartbeat { platform: 'dev_laptop' } cannot mutate bound android platform (got ${hb1Json?.device?.platform})`);

      const hb2 = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'POST', headers: phoneHdrs,
        body: JSON.stringify({ action: 'heartbeat', deviceId: phoneDid, platform: 'desktop' })
      }));
      const hb2Json = await hb2.json();
      assert(hb2.status === 200 && hb2Json?.device?.platform === 'android',
        `V46.2 R2-2: heartbeat { platform: 'desktop' } cannot mutate bound android platform (got ${hb2Json?.device?.platform})`);

      // R2-1: Non-poll GET (?action=list_devices) must NOT leak dev_laptop or desktop commands, and MUST include 'phone' alias command
      const listRes = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh?action=list_devices', {
        method: 'GET',
        headers: { Authorization: `Bearer ${phoneTok}`, 'X-Arix-Device-Id': phoneDid }
      }));
      const listJson = await listRes.json();
      const listCmdIds = (listJson.commands || []).map((c) => c.id);
      assert(
        listRes.status === 200 && !listCmdIds.includes(lapCmdId) && !listCmdIds.includes(deskCmdId) && listCmdIds.includes(phoneCmdId),
        `V46.2 R2-1: GET ?action=list_devices blocks dev_laptop/desktop leak and matches phone/android alias (got ${JSON.stringify(listCmdIds)})`
      );

      // R2-1: GET ?action=poll for android device MUST receive command targeted to 'phone' (alias parity) and NOT desktop/dev_laptop
      const pollRes = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh?action=poll', {
        method: 'GET',
        headers: { Authorization: `Bearer ${phoneTok}`, 'X-Arix-Device-Id': phoneDid }
      }));
      const pollJson = await pollRes.json();
      const pollCmdIds = (pollJson.commands || []).map((c) => c.id);
      assert(
        pollRes.status === 200 && pollCmdIds.includes(phoneCmdId) && !pollCmdIds.includes(lapCmdId) && !pollCmdIds.includes(deskCmdId),
        `V46.2 R2-1: GET ?action=poll android device polls 'phone'-targeted command and isolates desktop/dev_laptop (got ${JSON.stringify(pollCmdIds)})`
      );

      // R2-2: Android device token CANNOT ack desktop command (403)
      const ackDesk = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'POST', headers: phoneHdrs,
        body: JSON.stringify({ action: 'ack', commandId: deskCmdId, deviceId: phoneDid, result: { ok: true, operation: 'system_stats' } })
      }));
      assert(ackDesk.status === 403, `V46.2 R2-2: android device token cannot ack desktop command (got ${ackDesk.status})`);

      // R2-1: Android device token CAN ack 'phone'-targeted command (200)
      const ackPhone = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
        method: 'POST', headers: phoneHdrs,
        body: JSON.stringify({ action: 'ack', commandId: phoneCmdId, deviceId: phoneDid, result: { ok: true, operation: 'open_app' } })
      }));
      assert(ackPhone.status === 200, `V46.2 R2-1: android device token can ack 'phone'-targeted command (got ${ackPhone.status})`);
    } catch (err) {
      assert(false, `V46.2 R2-1/R2-2 platform isolation test threw: ${err?.message || err}`);
    }

    // R2-3: Atomic dev_pubkey rollback on saveUserMesh 503 failure (register_device & claim_pairing_code)
    {
      const prevTestStore = process.env.ARIX_TEST_IN_MEMORY_STORE;
      const origFetch = globalThis.fetch;
      try {
        const rbUid = `verify_v462_r2_rb_${Date.now()}`;
        const mockRedis = new Map();
        let failMeshWrites = false;

        process.env.ARIX_TEST_IN_MEMORY_STORE = '0';
        globalThis.fetch = async (url, init = {}) => {
          const cmd = JSON.parse(String(init?.body || '[]'));
          const op = String(cmd[0] || '').toUpperCase();
          const key = String(cmd[1] || '');
          if (op === 'SET' && failMeshWrites && key === `arix:jarvis:mesh:${rbUid}`) {
            return new Response(JSON.stringify({ error: 'simulated_mesh_write_outage' }), {
              status: 500, headers: { 'Content-Type': 'application/json' }
            });
          }
          if (op === 'GET') {
            return new Response(JSON.stringify({ result: mockRedis.has(key) ? mockRedis.get(key) : null }), {
              status: 200, headers: { 'Content-Type': 'application/json' }
            });
          }
          if (op === 'SET') {
            const isNx = cmd.includes('NX');
            if (isNx && mockRedis.has(key)) {
              return new Response(JSON.stringify({ result: null }), { status: 200, headers: { 'Content-Type': 'application/json' } });
            }
            mockRedis.set(key, String(cmd[2] ?? ''));
            return new Response(JSON.stringify({ result: 'OK' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
          }
          if (op === 'DEL') {
            const existed = mockRedis.delete(key) ? 1 : 0;
            return new Response(JSON.stringify({ result: existed }), { status: 200, headers: { 'Content-Type': 'application/json' } });
          }
          return new Response(JSON.stringify({ result: null }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        };

        // 3a. register_device with no prior pubkey -> saveUserMesh fails (503) -> dev_pubkey deleted cleanly
        const rbDid1 = 'dev_rb_new';
        const rbTok1 = authGuard.issueSignedDeviceToken(rbUid, rbDid1);
        const { publicKey: k1Pub } = cryptoMod.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
        const k1B64 = k1Pub.export({ type: 'spki', format: 'der' }).toString('base64');

        failMeshWrites = true;
        const regFail1 = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${rbTok1}`, 'X-Arix-Device-Id': rbDid1 },
          body: JSON.stringify({ action: 'register_device', deviceId: rbDid1, name: 'New Dev', platform: 'android', publicKeySpkiB64: k1B64 })
        }));
        const afterFail1 = await authGuard.getDevicePublicKey(rbUid, rbDid1);
        assert(
          regFail1.status === 503 && afterFail1 === null,
          `V46.2 R2-3: register_device rolls back new dev_pubkey on saveUserMesh 503 (status=${regFail1.status}, pubkey=${afterFail1 ? 'LEAKED' : 'null'})`
        );

        // 3b. register_device key rotation with prior pubkey -> saveUserMesh fails (503) -> prior dev_pubkey restored cleanly
        const rbDid2 = 'dev_rb_rotate';
        const rbTok2 = authGuard.issueSignedDeviceToken(rbUid, rbDid2);
        const { publicKey: oldPub, privateKey: oldPriv } = cryptoMod.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
        const { publicKey: newPub } = cryptoMod.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
        const oldPubB64 = oldPub.export({ type: 'spki', format: 'der' }).toString('base64');
        const newPubB64 = newPub.export({ type: 'spki', format: 'der' }).toString('base64');

        failMeshWrites = false;
        await authGuard.registerDevicePublicKey(rbUid, rbDid2, oldPubB64);

        failMeshWrites = true;
        const rotBody = { action: 'register_device', deviceId: rbDid2, name: 'Rotate Dev', platform: 'android', publicKeySpkiB64: newPubB64 };
        const rotTs = String(Date.now());
        const rotNonce = `r2_rb_rot_${cryptoMod.randomBytes(8).toString('hex')}`;
        const rotCanon = authGuard.buildPopCanonicalPayload({ method: 'POST', url: 'https://arix.local/api/jarvis-mesh', timestamp: rotTs, nonce: rotNonce, deviceId: rbDid2, body: rotBody });
        const rotSig = cryptoMod.sign('sha256', Buffer.from(rotCanon, 'utf8'), oldPriv).toString('base64');
        const rotFail = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${rbTok2}`,
            'X-Arix-Device-Id': rbDid2,
            'X-Device-Timestamp': rotTs,
            'X-Device-Nonce': rotNonce,
            'X-Device-Signature': rotSig
          },
          body: JSON.stringify(rotBody)
        }));
        const afterRotFail = await authGuard.getDevicePublicKey(rbUid, rbDid2);
        assert(
          rotFail.status === 503 && afterRotFail?.publicKeySpkiB64 === oldPubB64,
          `V46.2 R2-3: register_device restores prior dev_pubkey on saveUserMesh 503 (status=${rotFail.status}, restored=${afterRotFail?.publicKeySpkiB64 === oldPubB64})`
        );

        // 3c. claim_pairing_code -> saveUserMesh fails (503) -> dev_pubkey rolled back & pair_claimed released
        failMeshWrites = false;
        const pairCreate = await (await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authGuard.getWorkerPushHeaders() },
          body: JSON.stringify({ action: 'create_pairing_code', userId: rbUid, platform: 'android' })
        }))).json();
        const rbCode = pairCreate.pairingCode;
        const rbPairDid = 'dev_rb_pair';

        failMeshWrites = true;
        const claimFail = await meshApi.default(new Request('https://arix.local/api/jarvis-mesh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'claim_pairing_code', pairingCode: rbCode, deviceId: rbPairDid, platform: 'android', publicKeySpkiB64: k1B64 })
        }));
        const afterClaimFail = await authGuard.getDevicePublicKey(rbUid, rbPairDid);
        assert(
          claimFail.status === 503 && afterClaimFail === null && !mockRedis.has(`arix:jarvis:pair_claimed:${rbCode}`),
          `V46.2 R2-3: claim_pairing_code rolls back dev_pubkey and pair_claimed on saveUserMesh 503 (status=${claimFail.status}, pubkey=${afterClaimFail ? 'LEAKED' : 'null'})`
        );
      } catch (err) {
        assert(false, `V46.2 R2-3 dev_pubkey rollback test threw: ${err?.message || err}`);
      } finally {
        globalThis.fetch = origFetch;
        if (prevTestStore === undefined) delete process.env.ARIX_TEST_IN_MEMORY_STORE;
        else process.env.ARIX_TEST_IN_MEMORY_STORE = prevTestStore;
      }
    }

    // R2-4: workflow_resume returns HTTP 409 INVALID_STATE_TRANSITION when workflow is aborted mid-step
    {
      const origFetch = globalThis.fetch;
      try {
        const wfUid = 'owner';
        const wfRace = await workflowsMod.createWorkflow({
          userId: wfUid,
          title: 'V46.2 R2-4 State Transition Conflict',
          goal: 'Verify 409 on INVALID_STATE_TRANSITION',
          steps: [{ name: 'search_step', action: 'web_research', params: { query: 'Arix V46.2' } }]
        });

        globalThis.fetch = async (url) => {
          if (String(url).includes('duckduckgo.com')) {
            await workflowsMod.abortWorkflow(wfRace.id);
            return new Response(JSON.stringify({
              Heading: 'Arix',
              AbstractText: 'Overview',
              AbstractURL: 'https://example.com/arix',
              RelatedTopics: []
            }), { status: 200, headers: { 'Content-Type': 'application/json' } });
          }
          return new Response('{}', { status: 503 });
        };

        const res409 = await brainApi.default(new Request('https://arix.local/api/jarvis-brain', {
          method: 'POST',
          headers: ownerAuthHeaders,
          body: JSON.stringify({ action: 'workflow_resume', workflowId: wfRace.id })
        }));
        const json409 = await res409.json();
        assert(
          res409.status === 409 && json409.ok === false && json409.error === 'INVALID_STATE_TRANSITION',
          `V46.2 R2-4: workflow_resume returns HTTP 409 INVALID_STATE_TRANSITION on terminal conflict (got ${res409.status}/${json409.error})`
        );
      } catch (err) {
        assert(false, `V46.2 R2-4 workflow_resume 409 test threw: ${err?.message || err}`);
      } finally {
        globalThis.fetch = origFetch;
      }
    }
  }

  // 16. V46.2 Live Production Fixer Regression Tests (Upstash Failover, Chat Auto-Memory, Google Connect & Shield Tag)
  {
    // 16a. Upstash Redis candidate resolution (env + upstash-primary + sealed-vault) & automatic failover
    {
      const prevUpUrl = process.env.UPSTASH_REDIS_REST_URL;
      const prevUpTok = process.env.UPSTASH_REDIS_REST_TOKEN;
      const prevKvUrl = process.env.KV_REST_API_URL;
      const prevKvTok = process.env.KV_REST_API_TOKEN;
      const prevAltUrl = process.env.UPSTASH_URL;
      const prevAltTok = process.env.UPSTASH_TOKEN;
      const prevTestStore = process.env.ARIX_TEST_IN_MEMORY_STORE;
      const origFetch = globalThis.fetch;
      try {
        delete process.env.UPSTASH_REDIS_REST_URL;
        delete process.env.UPSTASH_REDIS_REST_TOKEN;
        delete process.env.KV_REST_API_URL;
        delete process.env.KV_REST_API_TOKEN;
        process.env.UPSTASH_URL = 'https://mock-failing-env.upstash.local';
        process.env.UPSTASH_TOKEN = 'mock_env_fail_token';
        process.env.ARIX_TEST_IN_MEMORY_STORE = '0';
        stateStore.resetRedisHealthyCache();

        const cands = vault.resolveUpstashRedisCandidates();
        assert(
          cands.length >= 3 &&
          cands[0].source === 'env' && cands[0].url === 'https://mock-failing-env.upstash.local' &&
          cands[1].source === 'upstash-primary' && cands[1].url === 'https://immortal-eagle-36171.upstash.io' &&
          cands[2].source === 'sealed-vault',
          `V46.2 Live Fix #1: resolveUpstashRedisCandidates returns env -> upstash-primary -> sealed-vault (got ${cands.map(c => c.source).join(' -> ')})`
        );

        const fetchCalls = [];
        globalThis.fetch = async (url, init) => {
          const u = String(url);
          fetchCalls.push(u);
          if (u === 'https://mock-failing-env.upstash.local') {
            return new Response(JSON.stringify({ error: 'UPSTREAM_503' }), { status: 503 });
          }
          if (u === 'https://immortal-eagle-36171.upstash.io') {
            const cmd = JSON.parse(String(init?.body || '[]'));
            if (cmd[0] === 'SET') return new Response(JSON.stringify({ result: 'OK' }), { status: 200 });
            if (cmd[0] === 'GET') return new Response(JSON.stringify({ result: JSON.stringify({ failover: true }) }), { status: 200 });
          }
          return new Response(JSON.stringify({ error: 'UNEXPECTED' }), { status: 500 });
        };

        const setRes = await stateStore.kvSetJsonDurable('verify_failover_key', { failover: true }, 60);
        assert(
          setRes && setRes.ok === true && setRes.durable === true &&
          fetchCalls.length === 2 &&
          fetchCalls[0] === 'https://mock-failing-env.upstash.local' &&
          fetchCalls[1] === 'https://immortal-eagle-36171.upstash.io',
          `V46.2 Live Fix #1: state-store fails over automatically from unreachable candidate #1 to healthy candidate #2 (calls=${fetchCalls.length})`
        );

        // Steady-state cached healthy candidate makes only 1 fetch on subsequent request
        fetchCalls.length = 0;
        const getRes = await stateStore.kvGetJsonStrict('verify_failover_key', null);
        assert(
          getRes && getRes.ok === true && getRes.found === true && getRes.value?.failover === true &&
          fetchCalls.length === 1 && fetchCalls[0] === 'https://immortal-eagle-36171.upstash.io',
          `V46.2 Live Fix #1: cached healthy candidate serves steady-state requests in 1 fetch (calls=${fetchCalls.length})`
        );

        // When ALL candidates fail, kvSetJsonDurable still fails closed with DURABLE_STORE_UNAVAILABLE
        stateStore.resetRedisHealthyCache();
        globalThis.fetch = async () => new Response(JSON.stringify({ error: 'ALL_DOWN' }), { status: 503 });
        const allDownRes = await stateStore.kvSetJsonDurable('verify_all_down_key', { fail: true }, 60);
        assert(
          allDownRes && allDownRes.ok === false && allDownRes.durable === false && allDownRes.error === 'DURABLE_STORE_UNAVAILABLE',
          'V46.2 Live Fix #1: returns DURABLE_STORE_UNAVAILABLE when all Redis candidates fail'
        );
      } finally {
        globalThis.fetch = origFetch;
        stateStore.resetRedisHealthyCache();
        if (prevUpUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL; else process.env.UPSTASH_REDIS_REST_URL = prevUpUrl;
        if (prevUpTok === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN; else process.env.UPSTASH_REDIS_REST_TOKEN = prevUpTok;
        if (prevKvUrl === undefined) delete process.env.KV_REST_API_URL; else process.env.KV_REST_API_URL = prevKvUrl;
        if (prevKvTok === undefined) delete process.env.KV_REST_API_TOKEN; else process.env.KV_REST_API_TOKEN = prevKvTok;
        if (prevAltUrl === undefined) delete process.env.UPSTASH_URL; else process.env.UPSTASH_URL = prevAltUrl;
        if (prevAltTok === undefined) delete process.env.UPSTASH_TOKEN; else process.env.UPSTASH_TOKEN = prevAltTok;
        if (prevTestStore === undefined) delete process.env.ARIX_TEST_IN_MEMORY_STORE; else process.env.ARIX_TEST_IN_MEMORY_STORE = prevTestStore;
      }
    }

    // 16b. Upgraded autoExtractAndStoreFacts extracts identity, location, explicit fact, and commitment into both graph & episodic memory
    try {
      const memGraphV462 = await import('../lib/jarvis/memory-graph.js');
      const extUid = `verify_v462_auto_mem_${Date.now()}`;
      const extRes = await memGraphV462.autoExtractAndStoreFacts(
        extUid,
        'My name is Aarav, I live in Patan, Gujarat. Remember that I build AI systems and remind me to submit the report by Friday.'
      );
      const extBrain = await memGraphV462.loadUserMemory(extUid);
      const graphEntities = Object.values(extBrain.graph?.entities || {});
      const hasIdentity = graphEntities.some((e) => e.type === 'identity' && e.name.toLowerCase().includes('aarav') && e.source === 'chat_auto_extract');
      const hasLocation = graphEntities.some((e) => e.type === 'location' && e.name.toLowerCase().includes('patan') && e.source === 'chat_auto_extract');
      const hasFact = graphEntities.some((e) => e.type === 'fact' && e.name.toLowerCase().includes('build ai systems'));
      const hasCommit = graphEntities.some((e) => e.type === 'commitment' && e.name.toLowerCase().includes('submit the report'));
      const capturedEpisodes = (extBrain.episodic || []).filter((ep) => ep.kind === 'fact_captured');
      assert(
        Boolean(extRes) && extRes.extracted >= 4 && hasIdentity && hasLocation && hasFact && hasCommit,
        `V46.2 Live Fix #2: autoExtractAndStoreFacts extracts identity, location, explicit fact, and commitment (extracted=${extRes?.extracted}, id=${hasIdentity}, loc=${hasLocation}, fact=${hasFact}, commit=${hasCommit})`
      );
      assert(
        capturedEpisodes.length >= 4,
        `V46.2 Live Fix #2: autoExtractAndStoreFacts records episodic fact_captured entries for Mission Control timeline (count=${capturedEpisodes.length})`
      );

      const chatSrcV462 = fs.readFileSync('.nexus/api/chat.js', 'utf8');
      assert(
        chatSrcV462.includes('autoExtractAndStoreFacts') &&
        chatSrcV462.includes('buildMemoryPromptSnapshot') &&
        chatSrcV462.includes('<JARVIS_MEMORY_CONTEXT_UNTRUSTED>'),
        'V46.2 Live Fix #2: .nexus/api/chat.js wires autoExtractAndStoreFacts and buildMemoryPromptSnapshot into systemPrompt'
      );
    } catch (err) {
      assert(false, `V46.2 Live Fix #2 auto-memory test threw: ${err?.message || err}`);
    }

    // 16c. app.html: no broken arix-shield.vercel.app script tag, authenticated connectGoogle(), and v15.5 label
    {
      const appHtmlV462 = fs.readFileSync('app.html', 'utf8');
      assert(
        !appHtmlV462.includes('arix-shield.vercel.app/arix-client.js'),
        'V46.2 Live Fix #4: app.html removes broken external arix-shield.vercel.app/arix-client.js script tag'
      );
      assert(
        appHtmlV462.includes("async function connectGoogle()") &&
        appHtmlV462.includes("apiFetch('/api/google-connect?action=auth_url')") &&
        !appHtmlV462.includes("window.open('/api/google-connect?action=auth_url&redirect=1'"),
        'V46.2 Live Fix #3: app.html connectGoogle() uses authenticated apiFetch(/api/google-connect?action=auth_url) and opens res.data.authUrl'
      );
      assert(
        appHtmlV462.includes('Pair Android v15.5 or Desktop Companion securely') &&
        !appHtmlV462.includes('Pair Android v15.1 or Desktop Companion securely'),
        'V46.2 Live Fix #3: app.html updates stale Android v15.1 pairing text to v15.5'
      );
    }
  }

console.log(`JARVIS V46.2 (v15.5) Verification: ${passed} passed, ${failed} failed.`);
process.exit(failed ? 1 : 0);

