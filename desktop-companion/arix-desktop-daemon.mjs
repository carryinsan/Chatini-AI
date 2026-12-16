#!/usr/bin/env node
/**
 * Arix JARVIS V45 — Hardened Liquid Cross-Device Desktop Companion Daemon (Windows / macOS / Linux)
 *
 * V45 Security & Feature Upgrades:
 *  - Strict ALLOWED_WORKSPACE_DIRS sandbox + fs.realpathSync symlink-escape check on all file operations
 *  - Saves `shadow_result` reports cleanly to `~/ArixReports/<title>.md` and auto-opens
 *  - New commands: `media_control`, `system_stats`, `open_project`, `type_text` / `hotkey` (gated by ARIX_ALLOW_INPUT=1)
 *  - Target-aware matching (`all` | `desktop` | exact `DEVICE_ID`) over Fly.io WS + Vercel HTTP fallback
 */
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { exec, execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';

const execAsync = promisify(exec);
const execFileAsync = promisify(execFile);

function runPowerShellEncoded(script, timeout = 8000) {
  const encoded = Buffer.from(String(script || ''), 'utf16le').toString('base64');
  return execFileAsync('powershell', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
    timeout,
    windowsHide: true
  });
}

function pipeStdinToCommand(cmd, args, input, timeout = 5000) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { shell: false, stdio: ['pipe', 'ignore', 'pipe'] });
    let stderr = '';
    const timer = setTimeout(() => {
      try { child.kill(); } catch {}
      reject(new Error(`${cmd} timed out`));
    }, timeout);
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('error', (err) => { clearTimeout(timer); reject(err); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `${cmd} exited with code ${code}`));
    });
    child.stdin.end(String(input || ''), 'utf8');
  });
}

const BASE_URL = String(process.env.ARIX_BASE_URL || 'https://lexis-ai-chatini.vercel.app').replace(/\/+$/, '');
const WORKER_WS_URL = String(process.env.ARIX_WORKER_WS_URL || 'wss://arix-jarvis-realtime.fly.dev').replace(/\/+$/, '');
let activeUserId = String(process.env.ARIX_USER_ID || 'owner');
const DEVICE_ID = String(process.env.ARIX_DEVICE_ID || `desktop_${os.hostname().replace(/[^a-zA-Z0-9_-]/g, '_')}`);
const POLL_MS = Math.max(2500, Number(process.env.ARIX_POLL_MS || 4500));
const ALLOW_SHELL = process.env.ARIX_ALLOW_SHELL === '1';
const ALLOW_INPUT = process.env.ARIX_ALLOW_INPUT === '1';
const ALLOW_SCREENSHOT = process.env.ARIX_ALLOW_SCREENSHOT === '1';
const ALLOW_CLIPBOARD = process.env.ARIX_ALLOW_CLIPBOARD === '1';
const PAIRING_CODE = String(process.env.ARIX_PAIRING_CODE || '').trim();
const STATIC_DEVICE_TOKEN = String(process.env.ARIX_DEVICE_TOKEN || process.env.ARIX_WORKER_SECRET || '').trim();
const TOKEN_STORE_PATH = path.join(os.homedir(), '.arix-desktop-token.json');

function loadPersistedToken() {
  if (STATIC_DEVICE_TOKEN) return null;
  try {
    if (!fs.existsSync(TOKEN_STORE_PATH)) return null;
    const raw = JSON.parse(fs.readFileSync(TOKEN_STORE_PATH, 'utf8'));
    if (raw && typeof raw.deviceToken === 'string' && raw.deviceToken.startsWith('arix1.')) {
      return raw;
    }
  } catch {}
  return null;
}

function persistClaimedToken(deviceToken, userId) {
  if (!deviceToken || !deviceToken.startsWith('arix1.')) return;
  try {
    fs.writeFileSync(
      TOKEN_STORE_PATH,
      JSON.stringify({ deviceToken, userId, deviceId: DEVICE_ID, savedAt: new Date().toISOString() }, null, 2),
      { encoding: 'utf8', mode: 0o600 }
    );
  } catch {}
}

const persistedCreds = loadPersistedToken();
if (!process.env.ARIX_USER_ID && persistedCreds?.userId) {
  activeUserId = String(persistedCreds.userId);
}
let activeDeviceToken = STATIC_DEVICE_TOKEN || String(persistedCreds?.deviceToken || '').trim();
let tokenIssuedAt = activeDeviceToken ? Date.now() : 0;
let cachedCapabilities = [];
let tokenRefreshInFlight = null;
const TOKEN_REFRESH_AGE_MS = 20 * 24 * 60 * 60 * 1000; // Refresh well before 30-day expiry

const DEFAULT_ALLOWED_DIRS = [
  path.join(os.homedir(), 'Desktop'),
  path.join(os.homedir(), 'Documents'),
  path.join(os.homedir(), 'Downloads'),
  path.join(os.homedir(), 'Projects'),
  path.join(os.homedir(), 'ArixReports')
];
const ALLOWED_WORKSPACE_DIRS = (process.env.ARIX_ALLOWED_DIRS
  ? process.env.ARIX_ALLOWED_DIRS.split(path.delimiter).map((d) => path.resolve(d.trim())).filter(Boolean)
  : DEFAULT_ALLOWED_DIRS.map((d) => path.resolve(d))
);

function assertInsideAllowedDirs(rawPath, { allowCreate = false } = {}) {
  const resolved = path.resolve(String(rawPath || ''));
  let realTarget = resolved;
  if (fs.existsSync(resolved)) {
    realTarget = fs.realpathSync(resolved);
  } else if (allowCreate) {
    let parent = path.dirname(resolved);
    while (!fs.existsSync(parent) && parent !== path.dirname(parent)) {
      parent = path.dirname(parent);
    }
    const realParent = fs.existsSync(parent) ? fs.realpathSync(parent) : parent;
    realTarget = path.join(realParent, path.relative(parent, resolved));
  }

  const permitted = ALLOWED_WORKSPACE_DIRS.some((dir) => {
    const realDir = fs.existsSync(dir) ? fs.realpathSync(dir) : dir;
    const rel = path.relative(realDir, realTarget);
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
  });
  if (!permitted) {
    throw new Error(`Access blocked outside allowed workspace directories: ${resolved}`);
  }
  return realTarget;
}

const executedIds = new Set();
let wsConnected = false;
let activeWs = null;
let reconnectTimer = null;
let reconnectDelayMs = 1500;

async function postMesh(payload) {
  const resp = await fetch(`${BASE_URL}/api/jarvis-mesh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Arix-User-Id': activeUserId, 'X-Arix-Device-Id': DEVICE_ID, ...(activeDeviceToken ? { 'X-Arix-Device-Token': activeDeviceToken } : {}) },
    body: JSON.stringify({ userId: activeUserId, deviceId: DEVICE_ID, ...payload }),
    signal: AbortSignal.timeout(10_000)
  });
  if (!resp.ok) {
    const err = new Error(`Mesh HTTP ${resp.status}`);
    err.status = resp.status;
    throw err;
  }
  return await resp.json();
}

async function registerDeviceWithRetry(capabilities = cachedCapabilities, { maxAttempts = 5, initialDelayMs = 1500, forceRefresh = false } = {}) {
  if (tokenRefreshInFlight) return tokenRefreshInFlight;
  tokenRefreshInFlight = (async () => {
    let delay = initialDelayMs;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const regRes = await postMesh({
          action: 'register_device',
          name: `${os.hostname()} (${os.platform()})`,
          platform: 'desktop',
          capabilities
        });
        if (regRes?.deviceToken && (!STATIC_DEVICE_TOKEN || forceRefresh || !activeDeviceToken)) {
          activeDeviceToken = String(regRes.deviceToken).trim();
          tokenIssuedAt = Date.now();
        }
        return regRes;
      } catch (err) {
        if (attempt === maxAttempts) {
          console.warn(`[JARVIS Desktop] register_device failed after ${maxAttempts} attempts: ${err?.message || err}`);
          return null;
        }
        await new Promise((r) => setTimeout(r, delay));
        delay = Math.min(delay * 2, 30_000);
      }
    }
    return null;
  })();
  try {
    return await tokenRefreshInFlight;
  } finally {
    tokenRefreshInFlight = null;
  }
}

async function claimPairingCodeIfNeeded(capabilities = cachedCapabilities) {
  if (!PAIRING_CODE) return null;
  console.log(`[JARVIS Desktop] Claiming ARIX_PAIRING_CODE via ${BASE_URL}/api/jarvis-mesh ...`);
  try {
    const resp = await fetch(`${BASE_URL}/api/jarvis-mesh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Arix-User-Id': activeUserId,
        'X-Arix-Device-Id': DEVICE_ID
      },
      body: JSON.stringify({
        action: 'claim_pairing_code',
        pairingCode: PAIRING_CODE,
        code: PAIRING_CODE,
        userId: activeUserId,
        deviceId: DEVICE_ID,
        name: `${os.hostname()} (${os.platform()})`,
        platform: 'desktop',
        capabilities
      }),
      signal: AbortSignal.timeout(10_000)
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      console.error(`[JARVIS Desktop] Pairing code claim failed (HTTP ${resp.status}): ${data?.error || 'Invalid or expired pairing code.'}`);
      return null;
    }
    const claimedToken = String(data.deviceToken || data.token || '').trim();
    if (!claimedToken.startsWith('arix1.')) {
      console.error('[JARVIS Desktop] Pairing succeeded but server did not return a signed arix1. device token.');
      return null;
    }
    activeDeviceToken = claimedToken;
    tokenIssuedAt = Date.now();
    if (data.userId) activeUserId = String(data.userId);
    persistClaimedToken(activeDeviceToken, activeUserId);
    console.log(`[JARVIS Desktop] Pairing code claimed! Signed arix1. device token bound to user=${activeUserId}, device=${DEVICE_ID}.`);
    return data;
  } catch (err) {
    console.error(`[JARVIS Desktop] Pairing code claim error: ${err?.message || err}`);
    return null;
  }
}

function openExternalTarget(target) {
  const platform = os.platform();
  const strTarget = String(target || '').trim();
  if (!strTarget || /[\r\n\0]/.test(strTarget)) {
    return Promise.reject(new Error('Invalid target string'));
  }
  const isHttpUrl = /^https?:\/\//i.test(strTarget);
  const hasOtherScheme = !isHttpUrl && /^[a-zA-Z][a-zA-Z0-9+.-]{1,20}:/.test(strTarget) && !/^[a-zA-Z]:[\\/]/.test(strTarget);
  if (hasOtherScheme) {
    return Promise.reject(new Error('Blocked non-HTTP URI scheme target.'));
  }
  if (!isHttpUrl && !ALLOW_SHELL) {
    const cleanTarget = strTarget.replace(/[\\/]+$/, '').replace(/[. ]+$/, '');
    const baseName = path.basename(cleanTarget);
    const ext = path.extname(cleanTarget).toLowerCase();
    const blockedExts = new Set(['.exe', '.bat', '.cmd', '.com', '.vbs', '.vbe', '.js', '.jse', '.wsf', '.wsh', '.ps1', '.psm1', '.msi', '.msp', '.msix', '.scr', '.hta', '.cpl', '.reg', '.sh', '.command', '.app', '.bundle', '.workflow', '.action', '.prefpane', '.lnk', '.pif', '.jar', '.py', '.pyw', '.inf', '.url', '.chm', '.docm', '.xlsm', '.xlam', '.pptm', '.desktop', '.run', '.pkg', '.dmg', '.rb', '.pl', '.php', '.msc', '.sct', '.wsc', '.jnlp']);
    if (blockedExts.has(ext)) {
      return Promise.reject(new Error(`Blocked executable or bundle target (${ext}) while ARIX_ALLOW_SHELL is disabled.`));
    }
    let isDir = false;
    try { isDir = fs.existsSync(strTarget) && fs.statSync(strTarget).isDirectory(); } catch {}
    if (!isDir) {
      const safeExtensionless = new Set(['Makefile', 'Dockerfile', 'README', 'LICENSE', 'Procfile', 'Jenkinsfile', 'Vagrantfile', 'Gemfile', 'Rakefile', 'Brewfile', '.env.example', '.gitignore']);
      if (!ext && !safeExtensionless.has(baseName)) {
        return Promise.reject(new Error(`Blocked executable or unsafe target (${baseName}) while ARIX_ALLOW_SHELL is disabled.`));
      }
    }
  }
  if (platform === 'darwin') {
    return execFileAsync('open', [strTarget], { timeout: 6000 });
  }
  if (platform === 'win32') {
    const b64 = Buffer.from(strTarget, 'utf8').toString('base64');
    return runPowerShellEncoded(
      `$t = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${b64}')); Start-Process -FilePath $t`,
      6000
    );
  }
  return execFileAsync('xdg-open', [strTarget], { timeout: 6000 });
}

async function getActiveWindowInfo() {
  const platform = os.platform();
  if (platform === 'win32') {
    const ps = `Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public class Win32 {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
}
"@; $h = [Win32]::GetForegroundWindow(); $sb = New-Object System.Text.StringBuilder 256; [void][Win32]::GetWindowText($h, $sb, 256); $sb.ToString()`;
    const { stdout } = await runPowerShellEncoded(ps, 5000);
    return { title: stdout.trim(), platform };
  }
  if (platform === 'darwin') {
    const { stdout } = await execAsync(`osascript -e 'tell application "System Events" to get name of first application process whose frontmost is true'`, { timeout: 5000 });
    return { title: stdout.trim(), platform };
  }
  const { stdout } = await execAsync('xdotool getactivewindow getwindowname 2>/dev/null || echo unknown', { timeout: 5000 });
  return { title: stdout.trim(), platform };
}

async function readClipboard() {
  const platform = os.platform();
  const cmd = platform === 'darwin'
    ? 'pbpaste'
    : platform === 'win32'
      ? 'powershell -NoProfile -Command "Get-Clipboard"'
      : 'xclip -o -selection clipboard 2>/dev/null || xsel -ob 2>/dev/null || true';
  const { stdout } = await execAsync(cmd, { timeout: 5000 });
  return stdout.slice(0, 12_000);
}

async function writeClipboard(text) {
  const platform = os.platform();
  const safe = String(text || '').slice(0, 12_000);
  if (platform === 'darwin') {
    await pipeStdinToCommand('pbcopy', [], safe, 5000);
  } else if (platform === 'win32') {
    const b64 = Buffer.from(safe, 'utf8').toString('base64');
    await runPowerShellEncoded(
      `[System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${b64}')) | Set-Clipboard`,
      5000
    );
  } else {
    try {
      await pipeStdinToCommand('xclip', ['-selection', 'clipboard'], safe, 5000);
    } catch {
      await pipeStdinToCommand('xsel', ['-ib'], safe, 5000);
    }
  }
}

async function captureDesktopScreenshot() {
  const platform = os.platform();
  const tmpPath = path.join(os.tmpdir(), `arix_screen_${Date.now()}.png`);
  try {
    if (platform === 'darwin') {
      await execFileAsync('screencapture', ['-x', '-t', 'png', tmpPath], { timeout: 8000 });
    } else if (platform === 'win32') {
      const p64 = Buffer.from(tmpPath, 'utf8').toString('base64');
      const ps = `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $out=[System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${p64}')); $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $bmp=New-Object System.Drawing.Bitmap $b.Width,$b.Height; $g=[System.Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($b.Location,[System.Drawing.Point]::Empty,$b.Size); $bmp.Save($out,[System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bmp.Dispose()`;
      await runPowerShellEncoded(ps, 10000);
    } else {
      try {
        await execFileAsync('import', ['-window', 'root', tmpPath], { timeout: 8000 });
      } catch {
        await execFileAsync('gnome-screenshot', ['-f', tmpPath], { timeout: 8000 });
      }
    }
    if (!fs.existsSync(tmpPath)) return { ok: false, error: 'Screenshot tool unavailable on this OS.' };
    const b64 = fs.readFileSync(tmpPath).toString('base64');
    fs.unlinkSync(tmpPath);
    if (b64.length > 900_000) return { ok: false, error: 'Screenshot exceeds 900KB WebSocket frame limit.' };
    return { ok: true, mimeType: 'image/png', imageBase64: b64 };
  } catch (e) {
    try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch {}
    return { ok: false, error: e?.message || 'Screen capture failed' };
  }
}

async function runMediaControl(action = 'play_pause') {
  const platform = os.platform();
  const act = String(action || 'play_pause').toLowerCase();
  if (platform === 'win32') {
    const keyMap = { play_pause: '0xB3', next: '0xB0', prev: '0xB1', mute: '0xAD', vol_up: '0xAF', vol_down: '0xAE' };
    const vk = keyMap[act] || '0xB3';
    const ps = `Add-Type -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);' -Name Win32Media -Namespace Arix; [Arix.Win32Media]::keybd_event(${vk}, 0, 0, [UIntPtr]::Zero); [Arix.Win32Media]::keybd_event(${vk}, 0, 2, [UIntPtr]::Zero)`;
    await runPowerShellEncoded(ps, 4000);
    return { ok: true, action: act };
  }
  if (platform === 'darwin') {
    if (act === 'mute') await execAsync(`osascript -e 'set volume with output muted'`);
    else await execAsync(`osascript -e 'tell application "Music" to playpause'`).catch(() => {});
    return { ok: true, action: act };
  }
  const cmdMap = {
    play_pause: 'playerctl play-pause 2>/dev/null || true',
    next: 'playerctl next 2>/dev/null || true',
    prev: 'playerctl previous 2>/dev/null || true',
    mute: 'pactl set-sink-mute @DEFAULT_SINK@ toggle 2>/dev/null || true'
  };
  await execAsync(cmdMap[act] || cmdMap.play_pause, { timeout: 4000 });
  return { ok: true, action: act };
}

function collectSystemStats() {
  const totalRamGb = Number((os.totalmem() / (1024 ** 3)).toFixed(2));
  const freeRamGb = Number((os.freemem() / (1024 ** 3)).toFixed(2));
  const usedRamPct = Math.round(((totalRamGb - freeRamGb) / Math.max(0.1, totalRamGb)) * 100);
  return {
    ok: true,
    hostname: os.hostname(),
    platform: os.platform(),
    arch: os.arch(),
    cpuCount: os.cpus().length,
    loadAvg: os.loadavg().map((n) => Number(n.toFixed(2))),
    totalRamGb,
    freeRamGb,
    usedRamPct,
    uptimeMinutes: Math.round(os.uptime() / 60)
  };
}

function buildStructuredReceipt(operation, rawResult) {
  const base = (rawResult && typeof rawResult === 'object' && !Array.isArray(rawResult)) ? rawResult : {};
  const ok = typeof base.ok === 'boolean' ? base.ok : false;
  const op = String(operation || base.operation || 'unknown').trim() || 'unknown';
  // V46.0: Set verified: true ONLY when real postcondition evidence exists (e.g. write_file SHA-256 read-back)
  const hasRealPostcondition = Boolean(
    base.verified === true &&
    base.verification &&
    typeof base.verification === 'object' &&
    base.verification.readBackMatched === true &&
    typeof base.verification.sha256 === 'string' &&
    base.verification.sha256.length === 64
  );
  return {
    ...base,
    ok,
    operation: op,
    verified: Boolean(ok && hasRealPostcondition)
  };
}

async function handleCommand(cmd) {
  if (!cmd || !cmd.id || executedIds.has(cmd.id)) return { ok: true, skipped: true, verified: false, operation: String(cmd?.commandType || 'unknown') };
  executedIds.add(cmd.id);
  if (executedIds.size > 200) {
    const first = executedIds.values().next().value;
    executedIds.delete(first);
  }
  const type = String(cmd.commandType || '');
  const rawResult = await executeCommandBody(type, cmd.payload || {});
  return buildStructuredReceipt(type, rawResult);
}

async function executeCommandBody(type, p) {
  try {
    if (type === 'open_url' && typeof p.url === 'string' && /^https?:\/\//i.test(p.url)) {
      await openExternalTarget(p.url);
      return { ok: true, opened: p.url };
    }
    if (type === 'browser_open_tabs' && Array.isArray(p.urls)) {
      const opened = [];
      for (const u of p.urls.slice(0, 8)) {
        if (typeof u === 'string' && /^https?:\/\//i.test(u)) {
          await openExternalTarget(u).catch(() => {});
          opened.push(u);
        }
      }
      return { ok: true, opened };
    }
    if (type === 'get_active_window') return { ok: true, ...(await getActiveWindowInfo()) };
    if (type === 'get_clipboard') {
      if (!ALLOW_CLIPBOARD) {
        return { ok: false, error: 'Desktop clipboard access is disabled for privacy. Start daemon with ARIX_ALLOW_CLIPBOARD=1 to enable.' };
      }
      return { ok: true, text: await readClipboard() };
    }
    if (type === 'set_clipboard' && typeof p.text === 'string') {
      if (!ALLOW_CLIPBOARD) {
        return { ok: false, error: 'Desktop clipboard access is disabled for privacy. Start daemon with ARIX_ALLOW_CLIPBOARD=1 to enable.' };
      }
      await writeClipboard(p.text);
      return { ok: true, bytes: p.text.length };
    }
    if (type === 'capture_screen') {
      if (!ALLOW_SCREENSHOT) {
        return { ok: false, error: 'Desktop screenshot capture is disabled for privacy. Start daemon with ARIX_ALLOW_SCREENSHOT=1 to enable.' };
      }
      return await captureDesktopScreenshot();
    }
    if (type === 'system_stats') return collectSystemStats();
    if (type === 'media_control') return await runMediaControl(p.action || p.command || 'play_pause');
    if (type === 'open_project' && typeof p.path === 'string') {
      const target = assertInsideAllowedDirs(p.path);
      try {
        await execFileAsync('code', [target], { timeout: 6000 });
        return { ok: true, ide: 'vscode', target };
      } catch {
        await openExternalTarget(target);
        return { ok: true, ide: 'default', target };
      }
    }
    if (type === 'open_ide_file' && typeof p.path === 'string') {
      const target = assertInsideAllowedDirs(p.path);
      const line = Math.max(1, Math.floor(Number(p.line || 1) || 1));
      try {
        await execFileAsync('code', ['-g', `${target}:${line}`], { timeout: 6000 });
        return { ok: true, ide: 'vscode', target, line };
      } catch {
        await openExternalTarget(target);
        return { ok: true, ide: 'default', target, line };
      }
    }
    if (type === 'kill_switch') {
      console.warn('[JARVIS Kill Switch] Emergency abort received from cloud.');
      return { ok: true, aborted: true, receivedAt: new Date().toISOString() };
    }
    if (type === 'write_file' && typeof p.path === 'string' && typeof p.content === 'string') {
      const target = assertInsideAllowedDirs(p.path, { allowCreate: true });
      fs.mkdirSync(path.dirname(target), { recursive: true });
      const expectedBuf = Buffer.from(p.content, 'utf8');
      const expectedSha256 = crypto.createHash('sha256').update(expectedBuf).digest('hex');
      fs.writeFileSync(target, expectedBuf);
      // V45.9 Postcondition Verification: re-open and read back file, verify byte length and SHA-256 digest
      const readBackBuf = fs.readFileSync(target);
      const actualBytes = readBackBuf.length;
      const actualSha256 = crypto.createHash('sha256').update(readBackBuf).digest('hex');
      const readBackMatched = actualBytes === expectedBuf.length && actualSha256 === expectedSha256;
      if (!readBackMatched) {
        return {
          ok: false,
          operation: 'write_file',
          path: p.path,
          savedPath: target,
          bytes: actualBytes,
          expectedBytes: expectedBuf.length,
          sha256: actualSha256,
          expectedSha256,
          verified: false,
          verification: { readBackMatched: false, sha256: actualSha256, bytes: actualBytes },
          error: 'write_file postcondition read-back SHA-256/byte mismatch'
        };
      }
      return {
        ok: true,
        operation: 'write_file',
        path: p.path,
        savedPath: target,
        bytes: actualBytes,
        sha256: actualSha256,
        verified: true,
        verification: { readBackMatched: true, sha256: actualSha256, bytes: actualBytes }
      };
    }
    if (type === 'shadow_result') {
      const outDir = path.join(os.homedir(), 'ArixReports');
      fs.mkdirSync(outDir, { recursive: true });
      const safeTitle = String(p.title || 'shadow_result').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
      const outPath = path.join(outDir, `${safeTitle}_${Date.now()}.md`);
      const md = `# ${p.title || 'Arix Shadow Report'}\n\n**Goal:** ${p.goal || ''}\n\n${p.synthesis || ''}\n`;
      fs.writeFileSync(outPath, md, 'utf8');
      await openExternalTarget(outPath).catch(() => {});
      return { ok: true, savedPath: outPath };
    }
    if (type === 'list_dir') {
      const targetDir = assertInsideAllowedDirs(String(p.path || ALLOWED_WORKSPACE_DIRS[0]));
      const entries = fs.readdirSync(targetDir, { withFileTypes: true }).slice(0, 60).map((e) => ({
        name: e.name,
        isDir: e.isDirectory()
      }));
      return { ok: true, path: targetDir, entries };
    }
    if (type === 'read_file' && typeof p.path === 'string') {
      const target = assertInsideAllowedDirs(p.path);
      const content = fs.readFileSync(target, 'utf8').slice(0, 12000);
      return { ok: true, content };
    }
    if (type === 'type_text' || type === 'hotkey') {
      if (!ALLOW_INPUT) {
        return { ok: false, error: 'Keyboard automation disabled. Start daemon with ARIX_ALLOW_INPUT=1 to enable.' };
      }
      if (os.platform() === 'win32') {
        const keys = String(p.keys || p.text || '').slice(0, 200);
        const k64 = Buffer.from(keys, 'utf8').toString('base64');
        await runPowerShellEncoded(
          `$k = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${k64}')); (New-Object -ComObject WScript.Shell).SendKeys($k)`,
          5000
        );
        return { ok: true, sent: keys };
      }
      return { ok: false, error: `${type} currently supported on Windows.` };
    }
    if (type === 'shell') {
      if (!ALLOW_SHELL) {
        return { ok: false, error: 'Desktop shell execution disabled. Start daemon with ARIX_ALLOW_SHELL=1 to enable.' };
      }
      const { stdout, stderr } = await execAsync(String(p.command || ''), { timeout: 25_000 });
      return { ok: true, stdout: stdout.slice(0, 6000), stderr: stderr.slice(0, 2000) };
    }
    return { ok: false, error: `Unsupported commandType: ${type}` };
  } catch (err) {
    return { ok: false, error: err?.message || 'Command failed' };
  }
}

const MAX_RECONNECT_DELAY_MS = 60_000;

function scheduleWsReconnect() {
  if (reconnectTimer) return;
  const baseDelay = Math.min(reconnectDelayMs, MAX_RECONNECT_DELAY_MS);
  // V46.0: Exponential backoff with +/-25% jitter capped at 60s to conserve battery & network
  const jitteredDelay = Math.min(
    MAX_RECONNECT_DELAY_MS,
    Math.max(1000, Math.floor(baseDelay * (0.75 + Math.random() * 0.5)))
  );
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectRealtimeWebSocket();
  }, jitteredDelay);
  reconnectDelayMs = Math.min(reconnectDelayMs * 2, MAX_RECONNECT_DELAY_MS);
}

async function requestWsTicket() {
  if (!activeDeviceToken) return '';
  try {
    const res = await postMesh({ action: 'ws_ticket', platform: 'desktop' });
    const ticket = String(res?.ticket || res?.wsTicket || '').trim();
    return ticket.startsWith('wst_') ? ticket : '';
  } catch (err) {
    if (err?.status === 401) {
      await registerDeviceWithRetry(cachedCapabilities, { maxAttempts: 2, initialDelayMs: 1000, forceRefresh: true }).catch(() => {});
    }
    return '';
  }
}

async function connectRealtimeWebSocket() {
  if (typeof globalThis.WebSocket !== 'function' || !WORKER_WS_URL) return;
  if (activeWs && (activeWs.readyState === 0 || activeWs.readyState === 1)) return;
  const wsTicket = await requestWsTicket();
  if (!wsTicket) {
    wsConnected = false;
    scheduleWsReconnect();
    return;
  }
  const wsUrl = `${WORKER_WS_URL}/?userId=${encodeURIComponent(activeUserId)}&deviceId=${encodeURIComponent(DEVICE_ID)}&platform=desktop&ticket=${encodeURIComponent(wsTicket)}`;
  try {
    let opened = false;
    const ws = new globalThis.WebSocket(wsUrl);
    activeWs = ws;

    ws.addEventListener('open', () => {
      opened = true;
      wsConnected = true;
      reconnectDelayMs = 1500;
      console.log(`[JARVIS Mesh WS] Connected (Second Body V45.9 ticket auth active) -> ${WORKER_WS_URL}`);
    });

    ws.addEventListener('message', async (ev) => {
      try {
        const msg = JSON.parse(String(ev.data || '{}'));
        if (msg.type === 'mesh_command' && msg.command) {
          const cmd = msg.command;
          const t = String(cmd.targetDeviceId || 'all').toLowerCase();
          if (t !== 'all' && t !== 'desktop' && t !== DEVICE_ID.toLowerCase()) return;
          console.log(`[JARVIS Mesh WS] Instant command: ${cmd.commandType} (${cmd.id})`);
          const result = await handleCommand(cmd);
          if (!result?.skipped) {
            if (ws.readyState === 1) {
              ws.send(JSON.stringify({ type: 'mesh_ack', commandId: cmd.id, result }));
            }
            postMesh({ action: 'ack', commandId: cmd.id, result }).catch(() => {});
          }
        }
      } catch {}
    });

    ws.addEventListener('close', async (ev) => {
      wsConnected = false;
      if (activeWs === ws) activeWs = null;
      if (!opened || ev?.code === 1008 || ev?.code === 4401) {
        await registerDeviceWithRetry(cachedCapabilities, { maxAttempts: 2, initialDelayMs: 1000, forceRefresh: true }).catch(() => {});
      }
      scheduleWsReconnect();
    });

    ws.addEventListener('error', async () => {
      wsConnected = false;
      if (activeWs === ws) activeWs = null;
      if (!opened) {
        await registerDeviceWithRetry(cachedCapabilities, { maxAttempts: 2, initialDelayMs: 1000, forceRefresh: true }).catch(() => {});
      }
      scheduleWsReconnect();
    });
  } catch {
    wsConnected = false;
    scheduleWsReconnect();
  }
}

async function main() {
  console.log(`[Arix JARVIS V45.9 Desktop Second Body] ${DEVICE_ID} (user=${activeUserId})`);
  console.log(`[Sandbox] Allowed workspace dirs: ${ALLOWED_WORKSPACE_DIRS.join(', ')}`);
  console.log(`[Privacy] screenshot=${ALLOW_SCREENSHOT ? 'ENABLED' : 'disabled'} | clipboard=${ALLOW_CLIPBOARD ? 'ENABLED' : 'disabled'} | input=${ALLOW_INPUT ? 'ENABLED' : 'disabled'} | shell=${ALLOW_SHELL ? 'ENABLED' : 'disabled'}`);
  const capabilities = [
    'open_url', 'browser_open_tabs', 'get_active_window',
    'open_ide_file', 'open_project', 'write_file', 'read_file', 'list_dir',
    'shadow_result', 'media_control', 'system_stats',
    ...(ALLOW_CLIPBOARD ? ['get_clipboard', 'set_clipboard'] : []),
    ...(ALLOW_SCREENSHOT ? ['capture_screen'] : []),
    ...(ALLOW_INPUT ? ['type_text', 'hotkey'] : []),
    ...(ALLOW_SHELL ? ['shell'] : [])
  ];
  cachedCapabilities = capabilities;
  if (PAIRING_CODE) {
    await claimPairingCodeIfNeeded(capabilities);
  }
  await registerDeviceWithRetry(capabilities, { maxAttempts: 5, initialDelayMs: 1500 });

  connectRealtimeWebSocket();

  // Periodic token refresh well before the 30-day token expiry (checked every 12h to stay within 32-bit timer cap)
  setInterval(() => {
    const tokenExpiredSoon = !activeDeviceToken || (Date.now() - tokenIssuedAt >= TOKEN_REFRESH_AGE_MS);
    if (tokenExpiredSoon) {
      registerDeviceWithRetry(cachedCapabilities, { maxAttempts: 3, initialDelayMs: 2000, forceRefresh: true }).catch(() => {});
    }
  }, 12 * 60 * 60 * 1000);

  setInterval(() => {
    if (wsConnected && activeWs && activeWs.readyState === 1) {
      try { activeWs.send(JSON.stringify({ type: 'ping' })); } catch {}
    }
  }, 45_000);

  setInterval(async () => {
    if (wsConnected) return;
    try {
      const pollResp = await fetch(`${BASE_URL}/api/jarvis-mesh?action=poll&userId=${encodeURIComponent(activeUserId)}&deviceId=${encodeURIComponent(DEVICE_ID)}&platform=desktop`, {
        headers: { 'X-Arix-User-Id': activeUserId, 'X-Arix-Device-Id': DEVICE_ID, ...(activeDeviceToken ? { 'X-Arix-Device-Token': activeDeviceToken } : {}) },
        signal: AbortSignal.timeout(8000)
      });
      if (pollResp.status === 401) {
        await registerDeviceWithRetry(cachedCapabilities, { maxAttempts: 2, initialDelayMs: 1000, forceRefresh: true }).catch(() => {});
        return;
      }
      if (!pollResp.ok) return;
      const data = await pollResp.json();
      for (const cmd of data.commands || []) {
        console.log(`[JARVIS Mesh HTTP Fallback] Executing ${cmd.commandType} (${cmd.id})`);
        const result = await handleCommand(cmd);
        if (!result?.skipped) {
          await postMesh({ action: 'ack', commandId: cmd.id, result }).catch(() => {});
        }
      }
    } catch {}
  }, POLL_MS);

  setInterval(() => {
    postMesh({ action: 'heartbeat', name: `${os.hostname()} (${os.platform()})`, platform: 'desktop' }).catch((err) => {
      if (err?.status === 401) {
        registerDeviceWithRetry(cachedCapabilities, { maxAttempts: 2, initialDelayMs: 1000, forceRefresh: true }).catch(() => {});
      }
    });
  }, 20_000);
}

main().catch((err) => {
  console.error('Fatal daemon error:', err);
  process.exit(1);
});
