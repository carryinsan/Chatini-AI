#!/usr/bin/env node
/**
 * Arix JARVIS V41 — Desktop Companion Daemon (Windows / macOS / Linux)
 *
 * Zero-dependency Node.js (>=20) background daemon:
 *  - Primary: Persistent WebSocket connection to your 24/7 Fly.io Realtime Worker
 *    (instant <50ms Phone <-> Desktop handoffs, zero polling, exponential reconnect)
 *  - Failsafe: Automatic HTTP polling fallback to Vercel (/api/jarvis-mesh) whenever
 *    the WebSocket worker is offline or not yet deployed
 *
 * Usage:
 *   ARIX_WORKER_WS_URL=wss://arix-jarvis-realtime.fly.dev ARIX_USER_ID=owner node arix-desktop-daemon.mjs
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
  const cmd = platform === 'darwin'
    ? `open "${target.replace(/"/g, '\\"')}"`
    : platform === 'win32'
      ? `start "" "${target.replace(/"/g, '\\"')}"`
      : `xdg-open "${target.replace(/"/g, '\\"')}"`;
  return execAsync(cmd);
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

function connectRealtimeWebSocket() {
  if (typeof globalThis.WebSocket !== 'function' || !WORKER_WS_URL) return;
  const wsUrl = `${WORKER_WS_URL}/?userId=${encodeURIComponent(USER_ID)}&deviceId=${encodeURIComponent(DEVICE_ID)}&platform=desktop`;
  try {
    const ws = new globalThis.WebSocket(wsUrl);
    activeWs = ws;

    ws.addEventListener('open', () => {
      wsConnected = true;
      reconnectDelayMs = 1500;
      console.log(`[JARVIS Mesh WS] Connected (zero-polling mode) -> ${WORKER_WS_URL}`);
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
      activeWs = null;
      setTimeout(connectRealtimeWebSocket, reconnectDelayMs);
      reconnectDelayMs = Math.min(reconnectDelayMs * 2, 30_000);
    });

    ws.addEventListener('error', () => {
      wsConnected = false;
    });
  } catch {
    wsConnected = false;
  }
}

async function main() {
  console.log(`[Arix JARVIS V41 Desktop Daemon] ${DEVICE_ID} (user=${USER_ID})`);
  await postMesh({
    action: 'register_device',
    name: `${os.hostname()} (${os.platform()})`,
    platform: 'desktop',
    capabilities: ['open_url', 'shadow_result', 'list_dir', 'read_file', ...(ALLOW_SHELL ? ['shell'] : [])]
  }).catch(() => {});

  connectRealtimeWebSocket();

  // Keepalive ping over WS when connected
  setInterval(() => {
    if (wsConnected && activeWs && activeWs.readyState === 1) {
      try { activeWs.send(JSON.stringify({ type: 'ping' })); } catch {}
    }
  }, 20_000);

  // Automatic Vercel HTTP polling fallback ONLY when WS is disconnected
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
