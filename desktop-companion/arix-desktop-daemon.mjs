#!/usr/bin/env node
/**
 * Arix JARVIS V44 — Liquid Cross-Device Desktop Companion Daemon (Windows / macOS / Linux)
 *
 * True Second Body over your 24/7 Fly.io Realtime WebSocket Mesh:
 *  - Active-window & foreground app awareness (`get_active_window`)
 *  - System clipboard read/write (`get_clipboard`, `set_clipboard`)
 *  - On-demand desktop screenshot capture (`capture_screen`) for JARVIS vision
 *  - File read/write & IDE jump (`read_file`, `write_file`, `open_ide_file`, `list_dir`)
 *  - Multi-tab browser & app handoff (`open_url`, `browser_open_tabs`, `focus_app`, `shadow_result`)
 *  - Optional shell execution (`shell`, gated by ARIX_ALLOW_SHELL=1)
 *  - Automatic Vercel HTTP polling fallback when WS is offline
 */
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';

const execAsync = promisify(exec);

const BASE_URL = String(process.env.ARIX_BASE_URL || 'https://lexis-ai-chatini.vercel.app').replace(/\/+$/, '');
const WORKER_WS_URL = String(process.env.ARIX_WORKER_WS_URL || 'wss://arix-jarvis-realtime.fly.dev').replace(/\/+$/, '');
const USER_ID = String(process.env.ARIX_USER_ID || 'owner');
const DEVICE_ID = String(process.env.ARIX_DEVICE_ID || `desktop_${os.hostname().replace(/[^a-zA-Z0-9_-]/g, '_')}`);
const POLL_MS = Math.max(2500, Number(process.env.ARIX_POLL_MS || 4500));
const ALLOW_SHELL = process.env.ARIX_ALLOW_SHELL === '1';

const executedIds = new Set();
let wsConnected = false;
let activeWs = null;
let reconnectTimer = null;
let reconnectDelayMs = 1500;

async function postMesh(payload) {
  const resp = await fetch(`${BASE_URL}/api/jarvis-mesh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: USER_ID, deviceId: DEVICE_ID, ...payload }),
    signal: AbortSignal.timeout(10_000)
  });
  return await resp.json();
}

function openExternalTarget(target) {
  const platform = os.platform();
  const safe = String(target).replace(/"/g, '\\"');
  const cmd = platform === 'darwin'
    ? `open "${safe}"`
    : platform === 'win32'
      ? `start "" "${safe}"`
      : `xdg-open "${safe}"`;
  return execAsync(cmd);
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
    const { stdout } = await execAsync(`powershell -NoProfile -Command "${ps.replace(/\n/g, ' ').replace(/"/g, '\\"')}"`, { timeout: 5000 });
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
    await execAsync(`printf %s ${JSON.stringify(safe)} | pbcopy`, { timeout: 5000 });
  } else if (platform === 'win32') {
    const b64 = Buffer.from(safe, 'utf8').toString('base64');
    await execAsync(`powershell -NoProfile -Command "[System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${b64}')) | Set-Clipboard"`, { timeout: 5000 });
  } else {
    await execAsync(`printf %s ${JSON.stringify(safe)} | xclip -selection clipboard`, { timeout: 5000 });
  }
}

async function captureDesktopScreenshot() {
  const platform = os.platform();
  const tmpPath = path.join(os.tmpdir(), `arix_screen_${Date.now()}.png`);
  try {
    if (platform === 'darwin') {
      await execAsync(`screencapture -x -t png "${tmpPath}"`, { timeout: 8000 });
    } else if (platform === 'win32') {
      const ps = `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $bmp=New-Object System.Drawing.Bitmap $b.Width,$b.Height; $g=[System.Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($b.Location,[System.Drawing.Point]::Empty,$b.Size); $bmp.Save('${tmpPath.replace(/\\/g, '\\\\')}',[System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bmp.Dispose()`;
      await execAsync(`powershell -NoProfile -Command "${ps}"`, { timeout: 10000 });
    } else {
      await execAsync(`import -window root "${tmpPath}" 2>/dev/null || gnome-screenshot -f "${tmpPath}" 2>/dev/null`, { timeout: 8000 });
    }
    if (!fs.existsSync(tmpPath)) return { ok: false, error: 'Screenshot tool unavailable on this OS.' };
    const b64 = fs.readFileSync(tmpPath).toString('base64');
    fs.unlinkSync(tmpPath);
    return { ok: true, mimeType: 'image/png', imageBase64: b64.slice(0, 1_800_000) };
  } catch (e) {
    try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch {}
    return { ok: false, error: e?.message || 'Screen capture failed' };
  }
}

async function handleCommand(cmd) {
  if (!cmd || !cmd.id || executedIds.has(cmd.id)) return { ok: true, skipped: true };
  executedIds.add(cmd.id);
  if (executedIds.size > 200) {
    const first = executedIds.values().next().value;
    executedIds.delete(first);
  }
  const type = String(cmd.commandType || '');
  const p = cmd.payload || {};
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
    if (type === 'get_active_window') {
      return { ok: true, ...(await getActiveWindowInfo()) };
    }
    if (type === 'get_clipboard') {
      return { ok: true, text: await readClipboard() };
    }
    if (type === 'set_clipboard' && typeof p.text === 'string') {
      await writeClipboard(p.text);
      return { ok: true, bytes: p.text.length };
    }
    if (type === 'capture_screen') {
      return await captureDesktopScreenshot();
    }
    if (type === 'open_ide_file' && typeof p.path === 'string') {
      const target = path.resolve(p.path);
      const line = Number(p.line || 1);
      try {
        await execAsync(`code -g "${target}:${line}"`, { timeout: 6000 });
        return { ok: true, ide: 'vscode', target, line };
      } catch {
        await openExternalTarget(target);
        return { ok: true, ide: 'default', target, line };
      }
    }
    if (type === 'write_file' && typeof p.path === 'string' && typeof p.content === 'string') {
      const target = path.resolve(p.path);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, p.content, 'utf8');
      return { ok: true, savedPath: target, bytes: p.content.length };
    }
    if (type === 'shadow_result') {
      const outDir = path.join(os.homedir(), 'ArixShadowResults');
      fs.mkdirSync(outDir, { recursive: true });
      const safeTitle = String(p.title || 'shadow_result').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
      const outPath = path.join(outDir, `${safeTitle}_${Date.now()}.md`);
      const md = `# ${p.title || 'Arix Shadow Result'}\n\n**Goal:** ${p.goal || ''}\n\n${p.synthesis || ''}\n`;
      fs.writeFileSync(outPath, md, 'utf8');
      await openExternalTarget(outPath).catch(() => {});
      return { ok: true, savedPath: outPath };
    }
    if (type === 'list_dir') {
      const targetDir = path.resolve(String(p.path || os.homedir()));
      const entries = fs.readdirSync(targetDir, { withFileTypes: true }).slice(0, 60).map((e) => ({
        name: e.name,
        isDir: e.isDirectory()
      }));
      return { ok: true, path: targetDir, entries };
    }
    if (type === 'read_file' && typeof p.path === 'string') {
      const content = fs.readFileSync(path.resolve(p.path), 'utf8').slice(0, 12000);
      return { ok: true, content };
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

function scheduleWsReconnect() {
  if (reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectRealtimeWebSocket();
  }, reconnectDelayMs);
  reconnectDelayMs = Math.min(reconnectDelayMs * 2, 30_000);
}

function connectRealtimeWebSocket() {
  if (typeof globalThis.WebSocket !== 'function' || !WORKER_WS_URL) return;
  if (activeWs && (activeWs.readyState === 0 || activeWs.readyState === 1)) return;
  const wsUrl = `${WORKER_WS_URL}/?userId=${encodeURIComponent(USER_ID)}&deviceId=${encodeURIComponent(DEVICE_ID)}&platform=desktop`;
  try {
    const ws = new globalThis.WebSocket(wsUrl);
    activeWs = ws;

    ws.addEventListener('open', () => {
      wsConnected = true;
      reconnectDelayMs = 1500;
      console.log(`[JARVIS Mesh WS] Connected (Second Body active) -> ${WORKER_WS_URL}`);
    });

    ws.addEventListener('message', async (ev) => {
      try {
        const msg = JSON.parse(String(ev.data || '{}'));
        if (msg.type === 'mesh_command' && msg.command) {
          const cmd = msg.command;
          if (cmd.targetDeviceId && cmd.targetDeviceId !== 'all' && cmd.targetDeviceId !== DEVICE_ID) return;
          console.log(`[JARVIS Mesh WS] Instant command: ${cmd.commandType} (${cmd.id})`);
          const result = await handleCommand(cmd);
          if (ws.readyState === 1) {
            ws.send(JSON.stringify({ type: 'mesh_ack', commandId: cmd.id, result }));
          }
          postMesh({ action: 'ack', commandId: cmd.id, result }).catch(() => {});
        }
      } catch { /* ignore */ }
    });

    ws.addEventListener('close', () => {
      wsConnected = false;
      if (activeWs === ws) activeWs = null;
      scheduleWsReconnect();
    });

    ws.addEventListener('error', () => {
      wsConnected = false;
      scheduleWsReconnect();
    });
  } catch {
    wsConnected = false;
    scheduleWsReconnect();
  }
}

async function main() {
  console.log(`[Arix JARVIS V44 Desktop Second Body] ${DEVICE_ID} (user=${USER_ID})`);
  const capabilities = [
    'open_url', 'browser_open_tabs', 'get_active_window', 'get_clipboard', 'set_clipboard',
    'capture_screen', 'open_ide_file', 'write_file', 'read_file', 'list_dir', 'shadow_result',
    ...(ALLOW_SHELL ? ['shell'] : [])
  ];
  await postMesh({
    action: 'register_device',
    name: `${os.hostname()} (${os.platform()})`,
    platform: 'desktop',
    capabilities
  }).catch(() => {});

  connectRealtimeWebSocket();

  setInterval(() => {
    if (wsConnected && activeWs && activeWs.readyState === 1) {
      try { activeWs.send(JSON.stringify({ type: 'ping' })); } catch {}
    }
  }, 20_000);

  setInterval(async () => {
    if (wsConnected) return;
    try {
      const pollResp = await fetch(`${BASE_URL}/api/jarvis-mesh?action=poll&userId=${encodeURIComponent(USER_ID)}&deviceId=${encodeURIComponent(DEVICE_ID)}`, {
        signal: AbortSignal.timeout(8000)
      });
      const data = await pollResp.json();
      for (const cmd of data.commands || []) {
        console.log(`[JARVIS Mesh HTTP Fallback] Executing ${cmd.commandType} (${cmd.id})`);
        const result = await handleCommand(cmd);
        await postMesh({ action: 'ack', commandId: cmd.id, result }).catch(() => {});
      }
    } catch { /* silent retry */ }
  }, POLL_MS);

  setInterval(() => {
    postMesh({ action: 'heartbeat', name: `${os.hostname()} (${os.platform()})`, platform: 'desktop' }).catch(() => {});
  }, 20_000);
}

main().catch((err) => {
  console.error('Fatal daemon error:', err);
  process.exit(1);
});
