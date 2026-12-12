/**
 * Arix Klyq OTA Device Bridge v3.0 (Real-Time Execution Engine on Vercel)
 * Works on BOTH app.html (Normal Chat) and pilot.html (Arix Pilot) with ZERO APK changes.
 *
 * Fixes:
 * 1. Intercepts BOTH raw /api/pilot & /api/chat1 responses AND DOM nodes BEFORE/AFTER
 *    DOMPurify strips <arix_action> tags, executing actions immediately in real time.
 * 2. Smart Parameter Normalizer: converts "10%"/"+10%" -> clean int, "7pm" -> "19:00",
 *    and auto-upgrades call_sim -> autonomous_call when user asks Arix to talk/tell/explain.
 * 3. Strips raw JSON action strings from UI bubbles and renders sleek real-time result cards
 *    showing live returned data (permissions, notifications, files, battery, location, calls).
 */
(function () {
  if (typeof window === 'undefined' || window.__ARIX_KLYQ_BRIDGE_LOADED__) return;
  window.__ARIX_KLYQ_BRIDGE_LOADED__ = true;

  let lastUserPrompt = '';
  const executedFingerprints = new Map(); // fingerprint -> { resultObj, ts }

  function hasDeviceBridge() {
    return !!(window.ArixDevice && typeof window.ArixDevice.executeAction === 'function');
  }

  function hasLegacyBridge() {
    return !!(window.ArixKlyqBridge && typeof window.ArixKlyqBridge.runVoiceCommand === 'function');
  }

  function getCompactCapabilities() {
    if (hasDeviceBridge()) {
      try {
        return JSON.parse(window.ArixDevice.getDeviceCapabilitiesJson());
      } catch {
        return { online: true, perms: {} };
      }
    }
    if (hasLegacyBridge()) {
      return { online: true, legacy: true, perms: { mic: 1, call: 1, files: 1, whatsapp_auto: 1 } };
    }
    return null;
  }

  // Convert "7pm", "7:30 PM", "21:00" -> "19:00", "19:30", "21:00"
  function normalizeTime24h(raw) {
    const s = String(raw || '').trim().toLowerCase();
    if (/^\d{1,2}:\d{2}$/.test(s)) {
      const [h, m] = s.split(':');
      return `${String(Number(h)).padStart(2, '0')}:${m}`;
    }
    const m = s.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);
    if (!m) return s;
    let h = parseInt(m[1], 10);
    const min = m[2] ? parseInt(m[2], 10) : 0;
    const ap = m[3].toLowerCase();
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }

  // Convert "10%", "+10%", "-15%", 75 -> clean integer 0..100 for Android optInt()
  function normalizeLevel(rawVal, storageKey, promptText) {
    const pLower = String(promptText || '').toLowerCase();
    const s = String(rawVal ?? '').trim();
    const numMatch = s.match(/-?\d+/);
    const num = numMatch ? parseInt(numMatch[0], 10) : 70;
    const prev = parseInt(localStorage.getItem(storageKey) || '60', 10);

    let nextVal = num;
    if (s.startsWith('+') || /\b(increase|raise|up|brighter|louder|higher)\b/.test(pLower)) {
      nextVal = Math.min(100, prev + Math.abs(num));
    } else if (s.startsWith('-') || /\b(decrease|lower|dim|down|quieter|reduce)\b/.test(pLower)) {
      nextVal = Math.max(5, prev - Math.abs(num));
    }
    nextVal = Math.max(5, Math.min(100, nextVal));
    try { localStorage.setItem(storageKey, String(nextVal)); } catch {}
    return nextVal;
  }

  // Normalize AI action payload so Android DeviceActionExecutor NEVER fails on types or aliases
  function normalizeActionObj(obj) {
    if (!obj || typeof obj !== 'object' || !obj.action) return null;
    let action = String(obj.action).trim().toLowerCase();
    const p = Object.assign({}, obj.params && typeof obj.params === 'object' ? obj.params : {});

    // Auto-upgrade call_sim -> autonomous_call whenever user asked Arix to talk/tell/explain/ask
    const promptLower = lastUserPrompt.toLowerCase();
    const wantsAiToTalk = /\b(tell|talk|speak|explain|say|ask|inform|convey|introduce)\b/.test(promptLower);
    if (action === 'call_sim' && (wantsAiToTalk || p.brief || p.message || p.topic)) {
      action = 'autonomous_call';
      if (!p.brief) p.brief = p.message || p.topic || lastUserPrompt;
    }

    if (action === 'autonomous_call') {
      p.contact = p.contact || p.name || p.to || p.recipient || '';
      p.brief = p.brief || p.message || p.topic || p.script || lastUserPrompt;
    } else if (action === 'call_sim') {
      p.contact = p.contact || p.name || p.to || '';
    } else if (action === 'set_brightness') {
      p.level = normalizeLevel(p.level ?? p.value ?? p.percent, 'arix_last_brightness', lastUserPrompt);
    } else if (action === 'set_volume') {
      p.level = normalizeLevel(p.level ?? p.value ?? p.percent, 'arix_last_volume', lastUserPrompt);
    } else if (action === 'whatsapp_send') {
      p.contact = p.contact || p.to || p.name || p.recipient || '';
      p.message = p.message || p.text || p.msg || '';
      p.filePath = p.filePath || p.file || p.path || '';
    } else if (action === 'send_sms') {
      p.contact = p.contact || p.to || p.name || '';
      p.message = p.message || p.text || p.msg || '';
    } else if (action === 'schedule_job') {
      p.time24h = normalizeTime24h(p.time24h || p.time || '19:00');
      p.jobType = String(p.jobType || (wantsAiToTalk ? 'AUTONOMOUS_CALL' : 'TUTOR_AND_CALL')).toUpperCase();
      p.contact = p.contact || p.name || '';
      p.brief = p.brief || p.message || p.topic || lastUserPrompt;
    } else if (action === 'search_file') {
      p.query = p.query || p.name || p.filename || '';
    } else if (action === 'open_app') {
      p.appName = p.appName || p.app || p.name || '';
    } else if (action === 'flashlight') {
      const rawOn = p.on ?? p.enabled ?? p.state;
      p.on = typeof rawOn === 'boolean' ? rawOn : !/off|false|0/i.test(String(rawOn ?? 'true'));
    } else if (action === 'set_dnd') {
      const rawEn = p.enabled ?? p.on ?? p.state;
      p.enabled = typeof rawEn === 'boolean' ? rawEn : !/off|false|0|disable/i.test(String(rawEn ?? 'true'));
    }

    return { action, params: p };
  }

  function executeNormalizedAction(rawObj) {
    const norm = normalizeActionObj(rawObj);
    if (!norm) return null;

    const fp = JSON.stringify(norm);
    const cached = executedFingerprints.get(fp);
    if (cached && Date.now() - cached.ts < 8000) {
      return { norm, result: cached.resultObj };
    }

    let resultObj = { ok: false, message: 'Open inside the Arix Android APK to run device actions.' };
    if (hasDeviceBridge()) {
      try {
        const resStr = window.ArixDevice.executeAction(fp);
        resultObj = JSON.parse(resStr);
      } catch (err) {
        resultObj = { ok: false, message: String(err && err.message ? err.message : err) };
      }
    } else if (hasLegacyBridge()) {
      try {
        window.ArixKlyqBridge.runVoiceCommand(lastUserPrompt || norm.action);
        resultObj = { ok: true, message: 'Dispatched via Arix Klyq Bridge' };
      } catch (err) {
        resultObj = { ok: false, message: String(err && err.message ? err.message : err) };
      }
    }

    executedFingerprints.set(fp, { resultObj, ts: Date.now() });
    return { norm, result: resultObj };
  }

  function formatResultSummary(norm, res) {
    const icon = res.ok ? '✓' : '⚠';
    let detail = res.message || (res.ok ? 'Done' : 'Failed');
    if (res.data && typeof res.data === 'object') {
      if (res.data.perms) {
        const g = Object.keys(res.data.perms).filter((k) => res.data.perms[k] === 1);
        const m = Object.keys(res.data.perms).filter((k) => res.data.perms[k] === 0);
        detail = `Granted (${g.length}): ${g.join(', ') || 'none'} | Missing (${m.length}): ${m.join(', ') || 'none'}`;
      } else if (Array.isArray(res.data.alerts)) {
        detail = res.data.alerts.length ? res.data.alerts.slice(0, 5).join(' • ') : 'No recent notifications';
      } else if (res.data.path) {
        detail = `${res.message} (${res.data.path})`;
      } else if (res.data.text) {
        detail = `${res.message}: ${String(res.data.text).slice(0, 180)}`;
      }
    }
    return `${icon} **Arix Device (${norm.action})**: ${detail}`;
  }

  // Extract both <arix_action>{...}</arix_action> AND standalone {"action":"...","params":{...}}
  function extractAndExecuteFromText(text) {
    if (!text || typeof text !== 'string') return { cleaned: text, logs: [] };
    const logs = [];
    let cleaned = text;

    // 1) Explicit <arix_action>...</arix_action> tags
    cleaned = cleaned.replace(/<arix_action>([\s\S]*?)<\/arix_action>/gi, (_, inner) => {
      try {
        const parsed = JSON.parse(inner.trim());
        const out = executeNormalizedAction(parsed);
        if (out) logs.push(formatResultSummary(out.norm, out.result));
      } catch (_) {}
      return '';
    });

    // 2) Standalone {"action":"...","params":{...}} JSON lines (in case model omitted tags)
    cleaned = cleaned.replace(/\{\s*"action"\s*:\s*"[a-z0-9_]+"[\s\S]*?"params"\s*:\s*\{[\s\S]*?\}\s*\}/gi, (match) => {
      try {
        const parsed = JSON.parse(match);
        const out = executeNormalizedAction(parsed);
        if (out) logs.push(formatResultSummary(out.norm, out.result));
        return '';
      } catch {
        return match;
      }
    });

    cleaned = cleaned.replace(/\n{3,}/g, '\n\n').trim();
    if (logs.length) {
      cleaned = logs.join('\n\n') + (cleaned ? '\n\n' + cleaned : '');
    }
    return { cleaned, logs };
  }

  // 1. Intercept fetch() for /api/chat1 & /api/pilot: inject capabilities AND execute returned actions immediately
  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const isPilot = url.includes('/api/pilot');
    const isChat = url.includes('/api/chat1');

    if ((isPilot || isChat) && init && typeof init.body === 'string') {
      try {
        const parsedBody = JSON.parse(init.body);
        const promptCandidate = parsedBody.goal || parsedBody.prompt ||
          (Array.isArray(parsedBody.messages) ? parsedBody.messages[parsedBody.messages.length - 1]?.content : '');
        if (typeof promptCandidate === 'string' && promptCandidate.trim()) {
          lastUserPrompt = promptCandidate.trim();
        }
        const caps = getCompactCapabilities();
        if (caps) {
          parsedBody.deviceCapabilities = caps;
          init = Object.assign({}, init, { body: JSON.stringify(parsedBody) });
        }
      } catch (_) {}
    }

    const resp = await origFetch(input, init);

    // Real-time execution on /api/pilot JSON responses BEFORE Markdown/DOMPurify strips tags!
    if (isPilot && resp && resp.ok) {
      try {
        const clone = resp.clone();
        const ct = (clone.headers.get('content-type') || '').toLowerCase();
        if (ct.includes('application/json')) {
          const data = await clone.json();
          let mutated = false;
          for (const key of ['answer', 'markdown', 'finalAnswer', 'content', 'reply']) {
            if (typeof data[key] === 'string' && (data[key].includes('<arix_action>') || data[key].includes('"action"'))) {
              const res = extractAndExecuteFromText(data[key]);
              if (res.logs.length) {
                data[key] = res.cleaned;
                mutated = true;
              }
            }
          }
          if (mutated) {
            return new Response(JSON.stringify(data), {
              status: resp.status,
              statusText: resp.statusText,
              headers: resp.headers
            });
          }
        }
      } catch (_) {}
    }

    return resp;
  };

  // 2. DOM Fallback Scanner (for SSE streams in /api/chat1 or any already-rendered JSON action)
  function renderStatusBadge(parent, norm, res) {
    const badge = document.createElement('div');
    badge.className = 'arix-device-exec-badge';
    badge.style.cssText =
      'margin:8px 0;padding:10px 14px;border-radius:12px;font-size:12.5px;font-weight:600;line-height:1.45;' +
      (res.ok
        ? 'background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.4);color:#059669;'
        : 'background:rgba(239,68,68,0.12);border:1px solid rgba(239,68,68,0.4);color:#dc2626;');
    badge.textContent = formatResultSummary(norm, res).replace(/\*\*/g, '');
    parent.insertBefore(badge, parent.firstChild);
  }

  function scanDomForActions() {
    if (!document.body) return;
    const actionRegex = /(<arix_action>[\s\S]*?<\/arix_action>|\{\s*"action"\s*:\s*"[a-z0-9_]+"[\s\S]*?"params"\s*:\s*\{[\s\S]*?\}\s*\})/gi;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let n;
    while ((n = walker.nextNode())) {
      const v = n.nodeValue || '';
      if (v.includes('<arix_action>') || (v.includes('"action"') && v.includes('"params"'))) {
        nodes.push(n);
      }
    }
    for (const textNode of nodes) {
      const parent = textNode.parentElement;
      if (!parent || parent.tagName === 'SCRIPT' || parent.tagName === 'TEXTAREA' || parent.tagName === 'STYLE') continue;
      const val = textNode.nodeValue || '';
      let match;
      let changed = false;
      actionRegex.lastIndex = 0;
      while ((match = actionRegex.exec(val)) !== null) {
        const jsonStr = match[0].replace(/<\/?arix_action>/gi, '').trim();
        try {
          const parsed = JSON.parse(jsonStr);
          const out = executeNormalizedAction(parsed);
          if (out) {
            renderStatusBadge(parent, out.norm, out.result);
            changed = true;
          }
        } catch (_) {}
      }
      if (changed) {
        textNode.nodeValue = val.replace(actionRegex, '').trim();
      }
    }
  }

  let scanTimer = null;
  function scheduleScan() {
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(scanDomForActions, 180);
  }

  // 3. Hands-Free Wake Command Runner (Exact selectors for pilot.html & app.html)
  window.ArixKlyqRunCommand = function (commandText) {
    const cmd = String(commandText || '').trim();
    if (!cmd) return false;
    lastUserPrompt = cmd;

    const pilotInput = document.getElementById('pilot-input');
    if (pilotInput) {
      pilotInput.focus();
      pilotInput.value = cmd;
      pilotInput.dispatchEvent(new Event('input', { bubbles: true }));
      setTimeout(() => {
        if (typeof window.handleSubmit === 'function') {
          window.handleSubmit();
        } else {
          const pilotBtn = document.getElementById('pilot-send-btn');
          if (pilotBtn) pilotBtn.click();
        }
      }, 140);
      return true;
    }

    const chatInput = document.getElementById('chat-input');
    if (chatInput) {
      chatInput.focus();
      chatInput.value = cmd;
      chatInput.dispatchEvent(new Event('input', { bubbles: true }));
      setTimeout(() => {
        const sendBtn = document.getElementById('send-btn');
        if (sendBtn) sendBtn.click();
      }, 140);
      return true;
    }
    return false;
  };

  function onReady() {
    if (document.body) {
      const observer = new MutationObserver(scheduleScan);
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
      setTimeout(scanDomForActions, 400);
    }

    const params = new URLSearchParams(window.location.search);
    if (hasDeviceBridge() || params.get('klyq') === '1') {
      document.title = 'Arix';
      document.querySelectorAll('.brand-title').forEach((el) => { el.textContent = 'Arix'; });
    }
    const wakeCmd = params.get('cmd');
    if (wakeCmd) {
      setTimeout(() => window.ArixKlyqRunCommand(wakeCmd), 500);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onReady);
  } else {
    onReady();
  }
})();
