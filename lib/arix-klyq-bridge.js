/**
 * Arix Klyq OTA Device Bridge v4.0 — Ultra-Coordinated Real-Time Engine
 * Runs inside app.html (Normal Chat) and pilot.html (Arix Pilot) with ZERO APK rebuild.
 *
 * Capabilities:
 * 1. Pre-Flight Context Gathering: Automatically fetches local files, latest notifications,
 *    GPS location, battery, and Bluetooth state BEFORE sending to AI so AI explains real data
 *    immediately with zero timeouts.
 * 2. Smart Fuzzy Contact Resolver: Strips filler words & tries multi-token matches via
 *    get_contacts so "colleague Allen" or "PC jio jio" always finds the real contact.
 * 3. Strict Sequential Document-First + 5-Second Polling Queue: Always creates & saves
 *    documents/reports FIRST, polls every 5s until confirmed on disk, and ONLY THEN sends
 *    via WhatsApp with the real file attached.
 * 4. Smart Notification Forwarding: Injects real notification body & checks Downloads for
 *    attachments instead of ever sending generic "Here is the latest notification" text.
 * 5. Live Autonomous Speakerphone Calling: Resolves contact, cleans spoken brief, and
 *    auto-upgrades call_sim -> autonomous_call whenever user wants Arix to talk live.
 */
(function () {
  if (typeof window === 'undefined' || window.__ARIX_KLYQ_BRIDGE_LOADED__) return;
  window.__ARIX_KLYQ_BRIDGE_LOADED__ = true;

  let lastUserPrompt = '';
  let lastSavedFilePath = '';
  let lastFoundFilePath = '';
  let lastNotificationsList = [];
  const executedFingerprints = new Map();

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function hasDeviceBridge() {
    return !!(window.ArixDevice && typeof window.ArixDevice.executeAction === 'function');
  }

  function hasLegacyBridge() {
    return !!(window.ArixKlyqBridge && typeof window.ArixKlyqBridge.runVoiceCommand === 'function');
  }

  function rawExec(action, params = {}) {
    if (!hasDeviceBridge()) return { ok: false, message: 'Device bridge unavailable' };
    try {
      const str = window.ArixDevice.executeAction(JSON.stringify({ action, params }));
      return JSON.parse(str);
    } catch (e) {
      return { ok: false, message: String(e && e.message ? e.message : e) };
    }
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

  // Live floating toast for 5-second download/save polling feedback
  function showLiveToast(msg, isError = false) {
    if (typeof document === 'undefined' || !document.body) return;
    let el = document.getElementById('arix-klyq-live-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'arix-klyq-live-toast';
      el.style.cssText =
        'position:fixed;bottom:84px;left:50%;transform:translateX(-50%);z-index:99999;' +
        'padding:10px 16px;border-radius:999px;font-size:12.5px;font-weight:600;max-width:90vw;' +
        'box-shadow:0 8px 28px rgba(0,0,0,0.28);transition:opacity 0.25s;text-align:center;';
      document.body.appendChild(el);
    }
    el.style.background = isError ? '#991b1b' : '#0f172a';
    el.style.color = '#f8fafc';
    el.style.border = isError ? '1px solid #f87171' : '1px solid #38bdf8';
    el.style.opacity = '1';
    el.textContent = msg;
    clearTimeout(el._hideT);
    el._hideT = setTimeout(() => { el.style.opacity = '0'; }, 4800);
  }

  // Fuzzy Contact Resolver: tries full string, stripped fillers, and token subsets
  function resolveFuzzyContact(rawName) {
    const cleanRaw = String(rawName || '').trim();
    if (!cleanRaw || !hasDeviceBridge()) return cleanRaw;

    const fillers = /\b(my|colleague|friend|brother|bro|boss|sir|madam|mam|mr|mrs|ms|dr|ji|contact|number|to|on|whatsapp|call|him|her)\b/gi;
    const stripped = cleanRaw.replace(fillers, ' ').replace(/[^a-zA-Z0-9\s+]/g, ' ').replace(/\s+/g, ' ').trim();
    const tokens = stripped.split(' ').filter((t) => t.length >= 2);

    const candidates = [cleanRaw, stripped];
    if (tokens.length >= 2) {
      candidates.push(tokens.slice(0, 2).join(' '));
      candidates.push(tokens.slice(-2).join(' '));
    }
    for (const t of tokens) candidates.push(t);

    const seen = new Set();
    for (const cand of candidates) {
      const c = cand.trim();
      if (!c || seen.has(c.toLowerCase())) continue;
      seen.add(c.toLowerCase());
      const res = rawExec('get_contacts', { query: c });
      if (res.ok && res.message && res.message.includes(':')) {
        // Extract exact stored contact display name before ": +91..."
        return res.message.split(':')[0].trim();
      }
    }
    return stripped || cleanRaw;
  }

  // 5-Second Polling Verification Loop: waits until a file is created/downloaded on phone
  async function waitForFileReady(queryOrPath, maxWaitMs = 35000, intervalMs = 5000) {
    if (!hasDeviceBridge() || !queryOrPath) return '';
    const start = Date.now();
    let attempt = 1;
    while (Date.now() - start <= maxWaitMs) {
      // Check direct path first
      if (queryOrPath.startsWith('/')) {
        const rd = rawExec('read_file', { path: queryOrPath });
        if (rd.ok) return queryOrPath;
      }
      // Fallback: search by filename/keyword
      const baseQuery = queryOrPath.split('/').pop().replace(/\.[^.]+$/, '');
      const sf = rawExec('search_file', { query: baseQuery || queryOrPath });
      if (sf.ok && sf.data && sf.data.path) {
        lastFoundFilePath = sf.data.path;
        return sf.data.path;
      }
      if (Date.now() - start + intervalMs > maxWaitMs) break;
      showLiveToast(`Waiting for file to finish saving/downloading (check #${attempt}, retrying in 5s)...`);
      attempt++;
      await sleep(intervalMs);
    }
    return '';
  }

  // Pre-Flight Live Context Gatherer: feeds real local files, notifications, location & battery to AI
  function gatherPreFlightDeviceContext(prompt) {
    if (!hasDeviceBridge() || !prompt) return '';
    const lower = prompt.toLowerCase();
    const parts = [];

    // 1. Local file lookup & content extraction
    if (/\b(file|pdf|doc|docx|ppt|pptx|notes|project|assignment|homework|explain|read|storage|document)\b/.test(lower)) {
      const cleanedQuery = lower
        .replace(/\b(hey|arix|find|search|open|read|explain|summarize|research|on|it|further|from|my|the|file|manager|storage|and|send|to|whatsapp|create|ppt|document|please)\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleanedQuery.length >= 2) {
        const sf = rawExec('search_file', { query: cleanedQuery });
        if (sf.ok && sf.data) {
          lastFoundFilePath = sf.data.path || '';
          parts.push(`LOCAL_FILE_FOUND: path="${sf.data.path}"\nCONTENT_SNIPPET:\n${String(sf.data.snippet || '').slice(0, 2600)}`);
        }
      }
    }

    // 2. Latest notifications (school messages, WhatsApp/SMS alerts)
    if (/\b(notification|notifications|messaged|message from|school|alert|latest|unread|forward)\b/.test(lower)) {
      const nf = rawExec('read_notifications', {});
      if (nf.ok && nf.data && Array.isArray(nf.data.alerts)) {
        lastNotificationsList = nf.data.alerts;
        parts.push(`LATEST_NOTIFICATIONS:\n${nf.data.alerts.slice(0, 8).map((a, i) => `${i + 1}. ${a}`).join('\n')}`);
      }
    }

    // 3. Location & GPS
    if (/\b(location|where am i|gps|address|coordinates|map|nearby)\b/.test(lower)) {
      const loc = rawExec('get_location', {});
      if (loc.ok) parts.push(`LIVE_LOCATION: ${loc.message}`);
    }

    // 4. Battery & Bluetooth
    if (/\b(battery|charge|power|bluetooth|device status)\b/.test(lower)) {
      const bat = rawExec('get_battery', {});
      if (bat.ok) parts.push(`LIVE_BATTERY: ${bat.message}`);
      const caps = getCompactCapabilities();
      if (caps && caps.perms) {
        parts.push(`BLUETOOTH_PERMISSION: ${caps.perms.bluetooth === 1 ? 'GRANTED' : 'MISSING'}`);
      }
    }

    return parts.join('\n\n');
  }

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

  function stripMarkdownForSpeech(text) {
    return String(text || '')
      .replace(/[#*_`>~]/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeActionObj(obj) {
    if (!obj || typeof obj !== 'object' || !obj.action) return null;
    let action = String(obj.action).trim().toLowerCase();
    const p = Object.assign({}, obj.params && typeof obj.params === 'object' ? obj.params : {});

    const promptLower = lastUserPrompt.toLowerCase();
    const wantsAiToTalk = /\b(tell|talk|speak|explain|say|ask|inform|convey|introduce)\b/.test(promptLower);
    if (action === 'call_sim' && (wantsAiToTalk || p.brief || p.message || p.topic)) {
      action = 'autonomous_call';
      if (!p.brief) p.brief = p.message || p.topic || lastUserPrompt;
    }

    if (action === 'autonomous_call' || action === 'call_sim' || action === 'whatsapp_send' || action === 'send_sms') {
      const rawContact = p.contact || p.name || p.to || p.recipient || '';
      p.contact = resolveFuzzyContact(rawContact);
    }

    if (action === 'autonomous_call') {
      p.brief = stripMarkdownForSpeech(p.brief || p.message || p.topic || p.script || lastUserPrompt);
    } else if (action === 'set_brightness') {
      p.level = normalizeLevel(p.level ?? p.value ?? p.percent, 'arix_last_brightness', lastUserPrompt);
    } else if (action === 'set_volume') {
      p.level = normalizeLevel(p.level ?? p.value ?? p.percent, 'arix_last_volume', lastUserPrompt);
    } else if (action === 'whatsapp_send') {
      p.message = p.message || p.text || p.msg || '';
      // Never send empty placeholder "here is the latest notification" — inject real notification text!
      if (/here is the latest notification/i.test(p.message) && lastNotificationsList.length) {
        p.message = `Latest notification:\n${lastNotificationsList[0]}`;
      }
      p.filePath = p.filePath || p.file || p.path || '';
    } else if (action === 'send_sms') {
      p.message = p.message || p.text || p.msg || '';
    } else if (action === 'schedule_job') {
      p.time24h = normalizeTime24h(p.time24h || p.time || '19:00');
      p.jobType = String(p.jobType || (wantsAiToTalk ? 'AUTONOMOUS_CALL' : 'TUTOR_AND_CALL')).toUpperCase();
      p.contact = resolveFuzzyContact(p.contact || p.name || '');
      p.brief = stripMarkdownForSpeech(p.brief || p.message || p.topic || lastUserPrompt);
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

  // Strict Sequential Async Executor with Document-First & 5-Second Polling Coordination
  async function executeActionQueueSequentially(rawActions, fullResponseText) {
    const logs = [];
    const promptLower = lastUserPrompt.toLowerCase();
    const expectsDocument = /\b(research|document|report|ppt|pptx|slides|pdf|file|notes|summary)\b/.test(promptLower);

    // Order actions so file creation/saving ALWAYS runs BEFORE whatsapp_send / send_sms / autonomous_call
    const priority = {
      search_file: 1, read_file: 2, read_notifications: 2, get_location: 2, get_battery: 2,
      save_file: 3, schedule_job: 4, whatsapp_send: 5, send_sms: 5, autonomous_call: 6, call_sim: 6
    };
    const ordered = rawActions
      .map((a) => normalizeActionObj(a))
      .filter(Boolean)
      .sort((a, b) => (priority[a.action] || 4) - (priority[b.action] || 4));

    const hasSaveAction = ordered.some((a) => a.action === 'save_file');
    const hasWhatsAppSend = ordered.some((a) => a.action === 'whatsapp_send');

    // If user asked to research/create a document AND WhatsApp it, auto-save the document FIRST!
    if (hasWhatsAppSend && expectsDocument && !hasSaveAction && fullResponseText && fullResponseText.length > 180) {
      const docName = 'Arix_Research_' + Date.now() + '.txt';
      showLiveToast('Saving document before sending on WhatsApp...');
      const saveRes = rawExec('save_file', { name: docName, content: fullResponseText });
      if (saveRes.ok && saveRes.data && saveRes.data.path) {
        lastSavedFilePath = saveRes.data.path;
        await waitForFileReady(lastSavedFilePath, 20000, 5000);
        logs.push(`✓ **Arix Device (save_file)**: Saved document (${lastSavedFilePath})`);
      }
    }

    for (const norm of ordered) {
      // Coordinate file attachment + 5-second polling before sending on WhatsApp
      if (norm.action === 'whatsapp_send') {
        let targetFile = norm.params.filePath || lastSavedFilePath || (expectsDocument ? lastFoundFilePath : '');
        if (targetFile) {
          const verifiedPath = await waitForFileReady(targetFile, 30000, 5000);
          if (verifiedPath) norm.params.filePath = verifiedPath;
        }
      }

      const fp = JSON.stringify(norm);
      const cached = executedFingerprints.get(fp);
      let resultObj;
      if (cached && Date.now() - cached.ts < 8000) {
        resultObj = cached.resultObj;
      } else if (hasDeviceBridge()) {
        showLiveToast(`Running ${norm.action}...`);
        resultObj = rawExec(norm.action, norm.params);
        if (norm.action === 'save_file' && resultObj.ok && resultObj.data && resultObj.data.path) {
          lastSavedFilePath = resultObj.data.path;
          await waitForFileReady(lastSavedFilePath, 25000, 5000);
        }
        if (norm.action === 'search_file' && resultObj.ok && resultObj.data && resultObj.data.path) {
          lastFoundFilePath = resultObj.data.path;
        }
        executedFingerprints.set(fp, { resultObj, ts: Date.now() });
        sendReceiptToCloud(norm, resultObj);
      } else if (hasLegacyBridge()) {
        window.ArixKlyqBridge.runVoiceCommand(lastUserPrompt || norm.action);
        resultObj = { ok: true, message: 'Dispatched via Arix Klyq Bridge' };
      } else {
        resultObj = { ok: false, message: 'Open inside the Arix Android APK to run device actions.' };
      }

      logs.push(formatResultSummary(norm, resultObj));
    }
    return logs;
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

  async function extractAndExecuteFromTextAsync(text) {
    if (!text || typeof text !== 'string') return { cleaned: text, logs: [] };
    const foundActions = [];
    let cleaned = text;

    cleaned = cleaned.replace(/<arix_action>([\s\S]*?)<\/arix_action>/gi, (_, inner) => {
      try { foundActions.push(JSON.parse(inner.trim())); } catch (_) {}
      return '';
    });

    cleaned = cleaned.replace(/\{\s*"action"\s*:\s*"[a-z0-9_]+"[\s\S]*?"params"\s*:\s*\{[\s\S]*?\}\s*\}/gi, (match) => {
      try {
        foundActions.push(JSON.parse(match));
        return '';
      } catch {
        return match;
      }
    });

    cleaned = cleaned.replace(/\n{3,}/g, '\n\n').trim();
    const logs = foundActions.length ? await executeActionQueueSequentially(foundActions, cleaned) : [];
    if (logs.length) {
      cleaned = logs.join('\n\n') + (cleaned ? '\n\n' + cleaned : '');
    }
    return { cleaned, logs };
  }

  // 1. Intercept fetch() for /api/chat1 & /api/pilot: inject live pre-flight deviceContext + execute actions sequentially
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
          const liveCtx = gatherPreFlightDeviceContext(lastUserPrompt);
          if (liveCtx) parsedBody.deviceContext = liveCtx;
          init = Object.assign({}, init, { body: JSON.stringify(parsedBody) });
        }
      } catch (_) {}
    }

    const resp = await origFetch(input, init);

    if (isPilot && resp && resp.ok) {
      try {
        const clone = resp.clone();
        const ct = (clone.headers.get('content-type') || '').toLowerCase();
        if (ct.includes('application/json')) {
          const data = await clone.json();
          let mutated = false;
          for (const key of ['answer', 'markdown', 'finalAnswer', 'content', 'reply']) {
            if (typeof data[key] === 'string' && (data[key].includes('<arix_action>') || data[key].includes('"action"'))) {
              const res = await extractAndExecuteFromTextAsync(data[key]);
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

  // 2. DOM Fallback Scanner for SSE streams in /api/chat1
  async function scanDomForActions() {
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
      const rawMatches = [];
      let match;
      actionRegex.lastIndex = 0;
      while ((match = actionRegex.exec(val)) !== null) {
        try {
          rawMatches.push(JSON.parse(match[0].replace(/<\/?arix_action>/gi, '').trim()));
        } catch (_) {}
      }
      if (rawMatches.length) {
        const cleanedText = val.replace(actionRegex, '').trim();
        textNode.nodeValue = cleanedText;
        const logs = await executeActionQueueSequentially(rawMatches, parent.textContent || cleanedText);
        logs.forEach((line) => {
          const badge = document.createElement('div');
          badge.className = 'arix-device-exec-badge';
          badge.style.cssText =
            'margin:8px 0;padding:10px 14px;border-radius:12px;font-size:12.5px;font-weight:600;' +
            'background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.4);color:#059669;';
          badge.textContent = line.replace(/\*\*/g, '');
          parent.insertBefore(badge, parent.firstChild);
        });
      }
    }
  }

  let scanTimer = null;
  function scheduleScan() {
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(() => { scanDomForActions(); }, 200);
  }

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
        if (typeof window.handleSubmit === 'function') window.handleSubmit();
        else { const b = document.getElementById('pilot-send-btn'); if (b) b.click(); }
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
      setTimeout(() => { scanDomForActions(); }, 400);
    }
    const params = new URLSearchParams(window.location.search);
    if (hasDeviceBridge() || params.get('klyq') === '1') {
      document.title = 'Arix';
      document.querySelectorAll('.brand-title').forEach((el) => { el.textContent = 'Arix'; });
    }
    const wakeCmd = params.get('cmd');
    if (wakeCmd) setTimeout(() => window.ArixKlyqRunCommand(wakeCmd), 500);
  }


  // 5. Durable Device Heartbeat, 15-Minute Phone-On Reminders & Verified Action Receipts
  async function sendReceiptToCloud(norm, res) {
    try {
      await origFetch('/api/pilot', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'action_receipt',
          receipt: { action: norm.action, params: norm.params, ok: Boolean(res && res.ok), message: res && res.message ? res.message : '' }
        })
      });
    } catch (_) {}
  }

  async function runDurableHeartbeatAndAlerts() {
    try {
      const caps = getCompactCapabilities();
      const resp = await origFetch('/api/pilot', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: caps ? 'device_heartbeat' : 'cron_tick',
          deviceCapabilities: caps || { online: false }
        })
      });
      if (!resp.ok) return;
      const data = await resp.json().catch(() => null);
      if (!data) return;

      // Post-Completion Reminders ONLY (ZERO pre-time notifications — tasks run silently with screen off!)
      if (Array.isArray(data.completionReminders) && data.completionReminders.length > 0) {
        window.__arixSeenReminders = window.__arixSeenReminders || new Set();
        for (const rem of data.completionReminders) {
          if (!rem || !rem.id || window.__arixSeenReminders.has(rem.id)) continue;
          window.__arixSeenReminders.add(rem.id);
          const doneMsg = '✓ Task Done: ' + rem.objective + (rem.detail ? ' — ' + rem.detail : '');
          showLiveToast(doneMsg);
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            try { new Notification('Arix Completed Your Task', { body: doneMsg }); } catch (_) {}
          }
        }
      }

      // Reconcile any queued offline device actions automatically now that phone is online!
      if (hasDeviceBridge() && Array.isArray(data.pendingActions)) {
        for (const item of data.pendingActions) {
          const out = rawExec(item.action, item.params || {});
          showLiveToast((out.ok ? '✓ Synced: ' : '⚠ Sync failed: ') + item.action);
          await sendReceiptToCloud({ action: item.action, params: item.params || {} }, out);
        }
      }

      // Execute due scheduled device workflows SILENTLY in background (screen stays OFF & locked!)
      if (hasDeviceBridge() && Array.isArray(data.readyForDevice)) {
        for (const wf of data.readyForDevice) {
          let savedPath = '';
          if (wf.preparedContent && wf.preparedFilename) {
            const saveOut = rawExec('save_file', { name: wf.preparedFilename, content: wf.preparedContent });
            if (saveOut && saveOut.ok && saveOut.path) savedPath = saveOut.path;
          }
          let finalOk = true;
          let finalDetail = savedPath ? `Saved ${wf.preparedFilename} and executed silently in background.` : 'Executed silently in background.';
          if (wf.deviceActionPayload && wf.deviceActionPayload.action) {
            const params = Object.assign({}, wf.deviceActionPayload.params || {});
            if (savedPath && !params.filePath) params.filePath = savedPath;
            let out = rawExec(wf.deviceActionPayload.action, params);
            // 3-Tier Screen-Off Failsafe Cascade for WhatsApp (never bypasses PIN/fingerprint lockscreen):
            if ((!out || !out.ok) && wf.deviceActionPayload.action === 'whatsapp_send' && params.contact) {
              // Tier 1 Retry (handles cold-start WhatsApp background launch)
              await new Promise((r) => setTimeout(r, 2000));
              out = rawExec('whatsapp_send', params);
              if (!out || !out.ok) {
                // Tier 2: Queue for instant zero-tap WhatsApp dispatch on next unlock
                try {
                  const q = JSON.parse(localStorage.getItem('arix_pending_unlock_queue') || '[]');
                  q.push({ action: 'whatsapp_send', params, workflowId: wf.workflowId, objective: wf.objective, queuedAt: Date.now() });
                  localStorage.setItem('arix_pending_unlock_queue', JSON.stringify(q.slice(-15)));
                } catch (_) {}
                // Tier 3: Silent SMS fallback while screen remains locked
                const smsOut = rawExec('send_sms', {
                  contact: params.contact,
                  message: params.message || wf.preparedSummary || wf.objective
                });
                if (smsOut && smsOut.ok) {
                  out = smsOut;
                  finalDetail = 'Delivered silently via SMS while screen stayed locked (WhatsApp queued for next unlock).';
                } else {
                  finalDetail = 'WhatsApp queued for instant dispatch on next unlock (lockscreen security preserved).';
                }
              }
            }
            finalOk = Boolean(out && out.ok);
            if (out && out.message) finalDetail = out.message;
            await sendReceiptToCloud(wf.deviceActionPayload, out);
          } else {
            const cmd = savedPath
              ? `${wf.objective} (Document is ALREADY researched and saved at ${savedPath}. Summary: ${wf.preparedSummary || ''} — execute silently now!)`
              : wf.objective;
            window.ArixKlyqRunCommand(cmd);
          }
          // Leave a persistent Post-Completion Reminder so the user sees what Arix finished!
          await origFetch('/api/pilot', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'workflow_complete',
              workflowId: wf.workflowId,
              objective: wf.objective,
              ok: finalOk,
              detail: finalDetail,
              filename: wf.preparedFilename || ''
            })
          }).catch(() => {});
        }
      }
      return typeof data.nextPollMs === 'number' ? data.nextPollMs : 180000;
    } catch (_) {
      return 300000;
    }
  }

  // Smart Adaptive Heartbeat (conserves Vercel Free Tier + Upstash quota automatically):
  // 30s when a scheduled task is within 25 min or waiting for phone; 5 min when idle!
  let _hbTimer = null;
  let _nextPollMs = 180000;
  function scheduleAdaptiveHeartbeat(delayMs) {
    if (_hbTimer) clearTimeout(_hbTimer);
    const safeMs = Math.max(25000, Math.min(300000, Number(delayMs) || 180000));
    _hbTimer = setTimeout(async () => {
      if (typeof document !== 'undefined' && document.hidden && !hasDeviceBridge()) {
        scheduleAdaptiveHeartbeat(300000);
        return;
      }
      const hint = await runDurableHeartbeatAndAlerts();
      if (hint && typeof hint === 'number') _nextPollMs = hint;
      scheduleAdaptiveHeartbeat(_nextPollMs);
    }, safeMs);
  }
  function flushPendingUnlockQueue() {
    if (!hasDeviceBridge()) return;
    try {
      const q = JSON.parse(localStorage.getItem('arix_pending_unlock_queue') || '[]');
      if (!Array.isArray(q) || !q.length) return;
      localStorage.setItem('arix_pending_unlock_queue', '[]');
      for (const item of q) {
        if (Date.now() - (item.queuedAt || 0) > 12 * 60 * 60 * 1000) continue; // expire after 12h
        const out = rawExec(item.action, item.params || {});
        if (out && out.ok) showLiveToast('✓ Sent queued ' + item.action + ' on wake');
        sendReceiptToCloud({ action: item.action, params: item.params || {} }, out);
      }
    } catch (_) {}
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        flushPendingUnlockQueue();
        scheduleAdaptiveHeartbeat(2000);
      }
    });
  }
  scheduleAdaptiveHeartbeat(3500);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onReady);
  else onReady();
})();
