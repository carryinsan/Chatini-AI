/**
 * Arix Klyq OTA Device Bridge v5.0 — Exact-File, Zero-Bug Real-Time Engine
 * Runs inside app.html (Normal Chat) and pilot.html (Arix Pilot) with ZERO APK rebuild.
 *
 * Improvements in v5.0:
 * 1. Exact File Identity: NEVER attaches a random similar-name file from storage.
 *    Verifies the exact saved path and exact filename before WhatsApp dispatch.
 * 2. Single-Extension Sanitizer: Eliminates double extensions like ".pdf.pptx" or ".txt.pdf".
 * 3. Real Pure-ASCII PDF Fallback: Auto-saved PDFs are real, valid, openable PDF 1.4 files
 *    even through Android's text-based save_file(name, content) APK bridge.
 * 4. Smart Pre-Flight Guard: Does NOT run search_file when user is creating/researching a
 *    new document or scheduling a future task.
 * 5. Accurate Time Parsing & Native Alarm Registration: Supports "3 20 pm", "3.20pm",
 *    "15:20", and exposes window.ArixRegisterNativeAlarm for exact screen-off wakeup.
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
  const KNOWN_EXT_RE = /(?:\.(?:pdf|pptx|ppt|docx|doc|xlsx|xls|csv|tsv|json|html|htm|md|markdown|txt|zip|png|jpg|jpeg|svg|bin))+$/i;

  let cachedBridgeCapabilities = null;
  let capsRefreshInFlight = false;

  function parseBridgePayload(raw, fallback = { ok: false, message: 'Empty bridge response' }) {
    if (raw === null || raw === undefined) return fallback;
    if (typeof raw === 'string') {
      try { return JSON.parse(raw); } catch { return { ok: true, message: raw }; }
    }
    if (typeof raw === 'object') return raw;
    if (typeof raw === 'boolean') return { ok: raw, message: raw ? 'Dispatched to device bridge' : 'Bridge call failed' };
    return fallback;
  }

  try {
    window.addEventListener('arix-bridge-message', (ev) => {
      const d = ev && ev.detail;
      if (!d || typeof d !== 'object') return;
      if (d.method === 'getDeviceCapabilitiesJson' || d.type === 'device_capabilities' || d.type === 'capabilities_snapshot' || d.capabilities) {
        const parsed = parseBridgePayload(d.capabilities || d.result || d.data || d, null);
        if (parsed && typeof parsed === 'object') cachedBridgeCapabilities = parsed;
      }
    });
  } catch {}

  function hasDeviceBridge() {
    return !!(
      (window.ArixDevice && typeof window.ArixDevice.executeAction === 'function') ||
      (window.ArixDeviceAsync && typeof window.ArixDeviceAsync.executeAction === 'function')
    );
  }

  function hasLegacyBridge() {
    return !!(window.ArixKlyqBridge && typeof window.ArixKlyqBridge.runVoiceCommand === 'function');
  }

  function rawExec(action, params = {}) {
    if (!hasDeviceBridge()) return { ok: false, message: 'Device bridge unavailable' };
    try {
      const alg = window.ArixKlyqAlgorithms;
      if (alg) {
        // Algorithm A4: Strict Permission Capability Gate
        const pGate = alg.enforcePermissionGate(action);
        if (!pGate.allowed) return { ok: false, message: pGate.reason };
        // Algorithm A6: Document-Only WhatsApp Approval Gate
        // Sharing documents/files strictly requires user review & approval;
        // normal plain-text WhatsApp messages send directly without approval!
        if (action === 'whatsapp_send' && !(params && params.userApproved)) {
          const msgTxt = String(params?.message || params?.text || '');
          const isDocumentShare = Boolean(
            (params && (params.filePath || params.path || params.fileName || params.attachmentName || params.requiresApproval)) ||
            /\.(pdf|pptx|docx|xlsx|zip|csv|html|md)\b/i.test(msgTxt) ||
            /\/api\/pilot\?action=download_artifact/i.test(msgTxt)
          );
          if (isDocumentShare) {
            alg.queueWhatsAppForApproval({
              contact: params?.contact || '',
              note: msgTxt,
              attachmentName: params?.fileName || params?.attachmentName || '',
              attachmentPath: params?.filePath || params?.path || ''
            });
            return { ok: true, message: 'Document queued for your review & approval before sending to WhatsApp (voice alert announced).' };
          }
        }
      }
      const serialized = JSON.stringify({ action, params });
      const raw = (window.ArixDevice && typeof window.ArixDevice.executeAction === 'function')
        ? window.ArixDevice.executeAction(serialized)
        : window.ArixDeviceAsync.executeAction(serialized);
      if (raw && typeof raw.then === 'function') {
        const resolvedPromise = raw
          .then((res) => parseBridgePayload(res))
          .catch((err) => ({ ok: false, message: String(err && err.message ? err.message : err) }));
        return { ok: true, pending: true, async: true, promise: resolvedPromise, message: 'Dispatched via async bridge' };
      }
      return parseBridgePayload(raw);
    } catch (e) {
      return { ok: false, message: String(e && e.message ? e.message : e) };
    }
  }

  async function rawExecAsync(action, params = {}) {
    const res = rawExec(action, params);
    if (res && res.promise && typeof res.promise.then === 'function') {
      return await res.promise;
    }
    return res;
  }

  function extractSavedPath(res) {
    if (!res || typeof res !== 'object') return '';
    return String((res.data && (res.data.path || res.data.filePath)) || res.path || res.filePath || '').trim();
  }

  function sanitizeSingleExtFilename(rawName, forcedExt = '') {
    const baseRaw = String(rawName || '').split(/[\\/]/).pop() || '';
    const extMatch = baseRaw.match(/\.([a-z0-9]{2,5})$/i);
    const ext = String(forcedExt || (extMatch ? extMatch[1] : 'txt'))
      .toLowerCase()
      .replace(/^\.+/, '')
      .replace(/[^a-z0-9]/g, '') || 'txt';

    let stem = baseRaw.replace(KNOWN_EXT_RE, '').trim();
    stem = stem
      .replace(/[^a-zA-Z0-9\s_-]+/g, ' ')
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^[_-]+|[_-]+$/g, '')
      .slice(0, 52);

    return `${stem || 'Arix_File'}.${ext}`;
  }

  function toCleanAscii(str) {
    return String(str || '')
      .replace(/\r\n/g, '\n').replace(/\r/g, '\n')
      .replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...')
      .replace(/[\u2022\u25CF]/g, '*').replace(/\u00A0/g, ' ')
      .replace(/\u20B9/g, 'Rs.').replace(/[^\x09\x0A\x20-\x7E]/g, ' ');
  }

  function buildQuickAsciiPdf(title, bodyText) {
    const esc = (s) => toCleanAscii(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    const wrap = (txt, max = 82) => {
      const words = toCleanAscii(txt).replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
      const out = [];
      let cur = '';
      for (const w of words) {
        if (!cur) cur = w.slice(0, max);
        else if (cur.length + 1 + w.length <= max) cur += ' ' + w;
        else { out.push(cur); cur = w.slice(0, max); }
      }
      if (cur) out.push(cur);
      return out.length ? out : [''];
    };

    const lines = [];
    for (const l of wrap(title || 'Arix Report', 54)) lines.push({ f: 'F2', sz: 16, txt: l });
    lines.push({ f: 'F1', sz: 9, txt: `Prepared by Arix AI | ${new Date().toLocaleDateString()}` });
    lines.push({ f: 'F1', sz: 10, txt: '' });
    for (const raw of toCleanAscii(bodyText || '').split('\n')) {
      const t = raw.trim().replace(/\*\*(.*?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1');
      if (!t) { lines.push({ f: 'F1', sz: 10, txt: '' }); continue; }
      const isHead = /^#{1,3}\s+/.test(t);
      const clean = t.replace(/^#{1,3}\s+/, '');
      for (const wl of wrap(clean, isHead ? 64 : 84)) {
        lines.push({ f: isHead ? 'F2' : 'F1', sz: isHead ? 12.5 : 10.5, txt: wl });
      }
    }

    const pages = [];
    let ops = [];
    let y = 738;
    for (const ln of lines) {
      const step = ln.txt ? ln.sz * 1.38 : 8;
      if (y - step < 60 && ops.length) { pages.push(ops); ops = []; y = 738; }
      if (ln.txt) ops.push(`BT /${ln.f} ${ln.sz} Tf 54 ${(y - ln.sz).toFixed(1)} Td (${esc(ln.txt)}) Tj ET`);
      y -= step;
    }
    if (ops.length || !pages.length) pages.push(ops);

    const objs = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'
    ];
    const pageNums = [];
    pages.forEach((pOps, idx) => {
      pOps.push(`BT /F1 8.5 Tf 54 34 Td (Arix AI | Page ${idx + 1} of ${pages.length}) Tj ET`);
      const stream = pOps.join('\n') + '\n';
      const cNum = objs.length + 1;
      objs.push(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
      const pNum = objs.length + 1;
      pageNums.push(pNum);
      objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${cNum} 0 R >>`);
    });
    objs[1] = `<< /Type /Pages /Kids [${pageNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageNums.length} >>`;

    let pdf = '%PDF-1.4\n';
    const offs = [0];
    objs.forEach((o, i) => { offs.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = pdf.length;
    pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objs.length; i++) pdf += `${String(offs[i]).padStart(10, '0')} 00000 n \n`;
    pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return pdf;
  }

  function getCompactCapabilities() {
    if (hasDeviceBridge()) {
      try {
        if (window.ArixDeviceAsync && typeof window.ArixDeviceAsync.getDeviceCapabilitiesJson === 'function' && !capsRefreshInFlight) {
          capsRefreshInFlight = true;
          Promise.resolve(window.ArixDeviceAsync.getDeviceCapabilitiesJson())
            .then((val) => {
              const parsed = parseBridgePayload(val, null);
              if (parsed && typeof parsed === 'object') cachedBridgeCapabilities = parsed;
            })
            .catch(() => {})
            .finally(() => { capsRefreshInFlight = false; });
        }
        if (window.ArixDevice && typeof window.ArixDevice.getDeviceCapabilitiesJson === 'function') {
          const raw = window.ArixDevice.getDeviceCapabilitiesJson();
          if (raw && typeof raw.then === 'function') {
            raw.then((val) => {
              const parsed = parseBridgePayload(val, null);
              if (parsed && typeof parsed === 'object') cachedBridgeCapabilities = parsed;
            }).catch(() => {});
            return cachedBridgeCapabilities || { online: true, perms: {} };
          }
          if (typeof raw === 'string') {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
              cachedBridgeCapabilities = parsed;
              return parsed;
            }
          } else if (raw && typeof raw === 'object') {
            cachedBridgeCapabilities = raw;
            return raw;
          }
        }
        return cachedBridgeCapabilities || { online: true, perms: {} };
      } catch {
        return cachedBridgeCapabilities || { online: true, perms: {} };
      }
    }
    if (hasLegacyBridge()) {
      return { online: true, legacy: true, perms: { mic: 1, call: 1, files: 1, whatsapp_auto: 1 } };
    }
    return null;
  }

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
    const stripped = cleanRaw.replace(fillers, ' ').replace(/[^a-zA-Z0-9\s+._-]/g, ' ').replace(/\s+/g, ' ').trim();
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
        return res.message.split(':')[0].trim();
      }
    }
    return stripped || cleanRaw;
  }

  // Strict Exact-File Verification Loop: NEVER accepts a random similar-name file!
  async function waitForFileReady(exactPath, expectedFilename = '', maxWaitMs = 20000, intervalMs = 2500) {
    if (!hasDeviceBridge() || (!exactPath && !expectedFilename)) return '';
    const start = Date.now();
    const expectedBase = String(expectedFilename || (exactPath ? exactPath.split('/').pop() : '')).trim().toLowerCase();
    let attempt = 1;

    while (Date.now() - start <= maxWaitMs) {
      // 1. Direct path verification (strictest)
      if (exactPath && exactPath.startsWith('/')) {
        const rd = rawExec('read_file', { path: exactPath });
        if (rd && rd.ok) return exactPath;
      }

      // 2. Exact-filename lookup (ONLY accept if basename matches expectedBase EXACTLY!)
      if (expectedBase) {
        const sf = rawExec('search_file', { query: expectedBase });
        const candidatePath = extractSavedPath(sf);
        if (sf && sf.ok && candidatePath) {
          const foundBase = candidatePath.split('/').pop().trim().toLowerCase();
          if (foundBase === expectedBase) {
            return candidatePath;
          }
        }
        // Check array results if bridge returns multiple matches
        const list = Array.isArray(sf?.files) ? sf.files : (Array.isArray(sf?.results) ? sf.results : (Array.isArray(sf?.data) ? sf.data : []));
        for (const item of list) {
          const p = typeof item === 'string' ? item : (item?.path || item?.filePath || '');
          if (p && p.split('/').pop().trim().toLowerCase() === expectedBase) {
            return p;
          }
        }
      }

      if (Date.now() - start + intervalMs > maxWaitMs) break;
      showLiveToast(`Verifying exact file (${expectedBase || 'document'})...`);
      attempt++;
      await sleep(intervalMs);
    }
    // If direct exactPath was returned by save_file, trust it rather than attaching a wrong file
    return exactPath && exactPath.startsWith('/') ? exactPath : '';
  }

  const DOUBLE_EXT_RE = /\.(?:pdf|txt|md|doc|docx|csv|html)\.(?:pptx|ppt|pdf|txt)$/i;

  // Saves a document via the unchanged Android APK bridge and AUTOMATICALLY HEALS
  // any APK double-extension mangling (e.g. ".pdf.pptx" -> clean ".txt" with readable text)
  // so WhatsApp NEVER rejects it with "The file you selected is not a document".
  async function saveDocumentSafelyOnApk(preferredName, primaryContent, fallbackPlainText = '') {
    const cleanName = sanitizeSingleExtFilename(preferredName || 'Arix_Report.pdf');
    const saveOut = rawExec('save_file', { name: cleanName, content: primaryContent });
    const rawPath = extractSavedPath(saveOut);

    const isMangledDoubleExt =
      Boolean(rawPath) && (
        DOUBLE_EXT_RE.test(rawPath) ||
        (cleanName.toLowerCase().endsWith('.pdf') && rawPath.toLowerCase().endsWith('.pptx'))
      );

    if (saveOut && saveOut.ok && rawPath && !isMangledDoubleExt) {
      const verified = await waitForFileReady(rawPath, cleanName, 12000, 2000);
      return { ok: true, path: verified || rawPath, filename: cleanName, healedToTxt: false };
    }

    // APK mangled .pdf -> .pdf.pptx (or failed on .pdf): immediately save a clean readable .txt document!
    const txtName = sanitizeSingleExtFilename(cleanName, 'txt');
    const cleanReadable = String(fallbackPlainText || '').trim() ||
      (String(primaryContent || '').startsWith('%PDF-')
        ? 'Arix AI Report (see message summary).'
        : String(primaryContent || ''));
    const retryOut = rawExec('save_file', { name: txtName, content: cleanReadable });
    const retryPath = extractSavedPath(retryOut);
    if (retryOut && retryOut.ok && retryPath && !DOUBLE_EXT_RE.test(retryPath)) {
      const verified = await waitForFileReady(retryPath, txtName, 12000, 2000);
      return { ok: true, path: verified || retryPath, filename: txtName, healedToTxt: true };
    }

    return { ok: false, path: '', filename: cleanName, healedToTxt: false, message: (retryOut && retryOut.message) || (saveOut && saveOut.message) || 'Save failed' };
  }

  window.ArixSaveDocumentSafely = saveDocumentSafelyOnApk;
  window.ArixBuildQuickPdf = buildQuickAsciiPdf;


  // Pre-Flight Live Context Gatherer: ONLY searches local files when user asks to read/find an EXISTING file!
  function gatherPreFlightDeviceContext(prompt) {
    if (!hasDeviceBridge() || !prompt) return '';
    const lower = prompt.toLowerCase();
    const parts = [];

    const isCreatingNew = /\b(create|make|generate|write|prepare|build|research|deep\s+research|draft|design)\b/.test(lower);
    const isReadingExisting = /\b(find|search|open|read|explain|summarize|from\s+my\s+(?:file|storage|downloads|phone)|local\s+file|file\s+manager|attached\s+file|existing\s+file)\b/.test(lower);

    // 1. Local Phone File Finder + Automatic Full Reader (search_file -> read_file!)
    const wantsLocalFileRead =
      (isReadingExisting || /\b(from\s+my\s+phone|on\s+my\s+phone|in\s+my\s+phone|my\s+downloads|my\s+storage|summarize\s+(?:the|my)|explain\s+(?:the|my)|read\s+(?:the|my))\b/.test(lower)) &&
      /\b(file|pdf|doc|docx|ppt|pptx|notes|chapter|book|ncert|physics|chemistry|maths|biology|project|assignment|homework|storage|document)\b/.test(lower);

    if (wantsLocalFileRead && !/\b(create\s+a\s+new|generate\s+a\s+new|make\s+a\s+new)\b/.test(lower)) {
      const cleanedQuery = lower
        .replace(/\b(hey|arix|klyq|find|search|locate|get|open|read|explain|summarize|summary|notes|of|on|it|further|from|in|my|the|phone|device|file|manager|storage|downloads|and|send|to|whatsapp|please|give|me|a)\b/g, ' ')
        .replace(/[^a-z0-9\s._-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const tokens = cleanedQuery.split(' ').filter((t) => t.length >= 2 && t !== 'pdf' && t !== 'doc' && t !== 'docx' && t !== 'txt');
      const tryQueries = [];
      if (cleanedQuery.length >= 2) tryQueries.push(cleanedQuery);
      if (tokens.length >= 2) tryQueries.push(tokens.join(' '));
      if (tokens.length >= 2) tryQueries.push(tokens.slice(0, 2).join(' '));
      for (const t of tokens) tryQueries.push(t);

      const seenQ = new Set();
      let foundPath = '';
      let snippet = '';
      for (const q of tryQueries) {
        if (!q || seenQ.has(q)) continue;
        seenQ.add(q);
        const sf = rawExec('search_file', { query: q });
        const p = extractSavedPath(sf);
        if (sf && sf.ok && p) {
          foundPath = p;
          snippet = String(sf.data?.snippet || sf.data?.text || '');
          break;
        }
      }

      if (foundPath) {
        lastFoundFilePath = foundPath;
        // CRITICAL UPGRADE: Immediately call read_file so Arix Klyq reads & summarizes the REAL file text!
        let fullText = '';
        const rd = rawExec('read_file', { path: foundPath });
        if (rd && rd.ok) {
          fullText = String(rd.data?.text || rd.data?.content || rd.data?.snippet || rd.message || '').trim();
        }
        const bodyText = (fullText.length > snippet.length ? fullText : snippet).slice(0, 16000);
        if (bodyText) {
          parts.push(`LOCAL_FILE_FOUND: path="${foundPath}"\nLOCAL_FILE_CONTENT:\n${bodyText}`);
        } else {
          parts.push(`LOCAL_FILE_FOUND: path="${foundPath}"\nLOCAL_FILE_CONTENT:\n[File located at ${foundPath}; binary/scanned text could not be extracted automatically.]`);
        }
      }
    }

    // 2. Latest notifications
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
    // Supports "3 20 pm", "3:20 pm", "3.20pm", "7pm", "15 20"
    const m = s.match(/(\d{1,2})(?:[:.\s]+([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)?/i);
    if (!m) return s;
    let h = parseInt(m[1], 10);
    const min = m[2] ? parseInt(m[2], 10) : 0;
    const ap = m[3] ? m[3].replace(/\./g, '').toLowerCase() : '';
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
    // Poka-Yoke Bridge Firewall:
    // 1) NEVER execute set_alarm / set_timer / schedule_job when user asked to remove/cancel/delete/stop!
    const isCancelClockPrompt = /\b(remove|cancel|delete|stop|clear|dismiss|turn\s+off|switch\s+off|disable|unset|kill)\b/.test(promptLower) &&
      /\b(alarm|alarms|timer|timers|reminder|reminders|countdown)\b/.test(promptLower) &&
      !/\b(?:and|instead|then)\s+(?:set|create|add|schedule|make)\b/.test(promptLower);
    if (isCancelClockPrompt && (action === 'set_alarm' || action === 'set_timer' || action === 'schedule_job')) {
      return null;
    }
    // 2) NEVER execute set_alarm or set_timer if user gave no time/duration number (prevents silent 07:00/60s hallucinations!)
    // 3) On-Device Privacy & Anti-Misuse Firewall:
    //    - NEVER exfiltrate OTPs, UPI/ATM PINs, CVVs, card numbers, passwords, or tokens via WhatsApp/SMS/calls/files
    //    - NEVER tap financial or destructive buttons via Accessibility without explicit user wording
    if (action === 'whatsapp_send' || action === 'send_sms' || action === 'autonomous_call' || action === 'save_file') {
      const outTxt = `${p.message || ''} ${p.brief || ''} ${p.content || ''}`;
      const hasSecret =
        /\b(?:\d{4}[-\s]?){3}\d{4}\b/.test(outTxt) ||
        /\b(?:cvv|cvc|upi\s*pin|atm\s*pin|mpin|password|passwd|passcode)\s*(?:is|:|=|-)?\s*[^\s,;]{3,32}/i.test(outTxt) ||
        /\b(?:otp|one[- ]?time\s+password|verification\s+code)[^\d]{0,16}\d{4,8}\b/i.test(outTxt) ||
        /\b\d{4,8}\s+(?:is\s+your\s+)?(?:otp|verification\s+code)\b/i.test(outTxt);
      if (hasSecret) return null;
    }
    if (action === 'screen_click_text') {
      const clickTarget = String(p.text || p.target || p.label || '').trim();
      const isRiskyTap = /\b(pay\s+now|send\s+money|transfer\s+now|confirm\s+payment|proceed\s+to\s+pay|upi\s*pin|uninstall|factory\s+reset|erase\s+all\s+data|delete\s+account|grant\s+admin|allow\s+all\s+the\s+time)\b/i.test(clickTarget);
      if (isRiskyTap && !promptLower.includes(clickTarget.toLowerCase())) return null;
    }
    if (action === 'screen_lock' && !/\b(lock\s+(?:my\s+|the\s+)?(?:phone|screen|device))\b/.test(promptLower)) {
      return null;
    }
    if ((action === 'set_alarm' || action === 'set_timer') && !/\d/.test(promptLower) && !/\b(noon|midnight|half\s+an?\s+hour|an?\s+hour|a\s+minute)\b/.test(promptLower)) {
      return null;
    }
    const wantsAiToTalk = /\b(tell|talk|speak|explain|say|ask|inform|convey|introduce)\b/.test(promptLower);
    if (action === 'call_sim' && (wantsAiToTalk || p.brief || p.message || p.topic)) {
      action = 'autonomous_call';
      if (!p.brief) p.brief = p.message || p.topic || lastUserPrompt;
    }

    if (action === 'autonomous_call' || action === 'call_sim' || action === 'whatsapp_send' || action === 'send_sms') {
      const rawContact = p.contact || p.name || p.to || p.recipient || '';
      p.contact = resolveFuzzyContact(rawContact);
    }

    if (action === 'save_file') {
      const wantsPdf = /\bpdf\b/i.test(String(p.name || '')) || /\bpdf\b/i.test(promptLower);
      const ext = wantsPdf ? 'pdf' : '';
      p.name = sanitizeSingleExtFilename(p.name || 'Arix_Document', ext);
      p.content = String(p.content || '');
      // If saving a .pdf and content is plain text/markdown (not already %PDF-), compile to real ASCII PDF!
      if (p.name.toLowerCase().endsWith('.pdf') && !p.content.startsWith('%PDF-')) {
        p.content = buildQuickAsciiPdf(p.name.replace(/\.pdf$/i, '').replace(/_/g, ' '), p.content);
      }
    } else if (action === 'autonomous_call') {
      const resolvedOwner = (() => {
        try {
          for (const k of ['Arix_nickname', 'Arix_arixName', 'arix_klyq_arixchat_nick_v1']) {
            const v = String(localStorage.getItem(k) || '').trim();
            if (v && !/^(guest|user|arix\s*klyq\s*user)$/i.test(v)) return v;
          }
        } catch (_) {}
        return '';
      })();
      const rawBrief = stripMarkdownForSpeech(p.brief || p.message || p.topic || p.script || lastUserPrompt);
      const briefCheck = (window.ArixKlyqAlgorithms && typeof window.ArixKlyqAlgorithms.validateCallBriefAgainstPrompt === 'function')
        ? window.ArixKlyqAlgorithms.validateCallBriefAgainstPrompt(rawBrief, lastUserPrompt)
        : { brief: rawBrief, overridden: false };
      p.brief = stripMarkdownForSpeech(briefCheck.brief || lastUserPrompt);
      p.exactUserPrompt = lastUserPrompt || p.brief;
      p.script = p.brief;
      p.message = p.brief;
      p.topic = p.brief;
      p.waitForPickup = true;
      p.pickupDelayMs = 6500;
      p.delayMs = 6500;
      p.callerName = p.callerName || resolvedOwner;
      p.ownerName = p.ownerName || resolvedOwner;
      p.speaker = p.speaker !== false;
      p.aiAnswer = true;
      p.autoRespond = !p.handoverToUser;
      const bLow = String(p.brief || '').toLowerCase();
      const hasInf = /\b(tell|inform|let\s+(?:him|her|them)\s+know|say\s+that|update|remind|outside|late|busy|key|doorstep)\b/.test(bLow);
      const hasGat = /\b(ask|find\s+out|check|get\s+info|take\s+a?\s+message|any\s+work|what\s+(?:he|she|they)\s+want)\b/.test(bLow);
      const intentMode = (hasInf && hasGat) ? 'two_way' : (hasGat ? 'gather' : (hasInf ? 'inform' : 'two_way'));
      p.intentMode = intentMode;
      p.conversational = true;
      p.twoWay = true;
      p.listenForReply = true;
      p.multilingual = true;
      p.speechRate = 0.92;
      p.rate = 0.92;
      p.pitch = 1.0;
      p.maxTurns = 24;
      p.allowLongConversation = true;
      p.noAbruptHangup = true;
      p.endCallAfterSpeak = false;
      p.autoEndCall = false;
      p.askCounterQuestionsToClearAmbiguity = true;
      p.returnExactTranscript = true;
      p.saveTranscript = true;
      p.workWhenScreenOff = true;
      p.wakeScreenOverLock = true;
      p.neverPasteRawBrief = true;
      p.systemInstruction = `You are Arix calling on behalf of ${resolvedOwner || 'your user'} (mode: ${intentMode}). Treat the brief as private instructions—NEVER read or paste the raw prompt to the recipient. Have a natural, unhurried, moderate-to-long human conversation at normal speed in whatever language the other person speaks. If informing, answer all counter-questions to clear ambiguity; if gathering info, proactively ask clarifying counter-questions so nothing is ambiguous; if two-way, do both and confirm final details. Never hang up abruptly—wait for a real mutual goodbye, and return the exact turn-by-turn transcript.`;
    } else if (action === 'set_brightness') {
      p.level = normalizeLevel(p.level ?? p.value ?? p.percent, 'arix_last_brightness', lastUserPrompt);
    } else if (action === 'set_volume') {
      p.level = normalizeLevel(p.level ?? p.value ?? p.percent, 'arix_last_volume', lastUserPrompt);
      if (p.stream) p.stream = String(p.stream).toLowerCase().trim();
    } else if (action === 'answer_call' || action === 'pick_call' || action === 'accept_call') {
      p.speaker = p.speaker !== false;
      p.aiAnswer = Boolean(p.aiAnswer ?? (p.brief || p.message || p.script));
      if (p.brief || p.message || p.script) {
        p.brief = stripMarkdownForSpeech(p.brief || p.message || p.script);
        p.script = p.brief;
        p.message = p.brief;
        p.autoRespond = !p.handoverToUser;
      }
    } else if (action === 'set_speakerphone') {
      const rawEn = p.enabled ?? p.on ?? p.state;
      p.enabled = typeof rawEn === 'boolean' ? rawEn : !/off|false|0|disable/i.test(String(rawEn ?? 'true'));
    } else if (action === 'set_ringer_mode') {
      const rawM = String(p.mode || p.state || 'normal').toLowerCase().trim();
      p.mode = /silent|mute/.test(rawM) ? 'silent' : (/vibrate/.test(rawM) ? 'vibrate' : 'normal');
    } else if (action === 'set_alarm') {
      const rawT = p.time24h || (p.hour != null ? `${p.hour}:${p.minute ?? 0}` : '');
      if (!rawT) return null;
      const t24 = normalizeTime24h(rawT);
      const [h, m] = t24.split(':').map((x) => parseInt(x, 10));
      if (!Number.isInteger(h) || h < 0 || h > 23 || !Number.isInteger(m) || m < 0 || m > 59) return null;
      p.hour = h;
      p.minute = m;
      p.time24h = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      p.label = String(p.label || p.message || 'Alarm').slice(0, 80);
    } else if (action === 'set_timer') {
      const sec = parseInt(p.seconds ?? p.durationSec ?? p.duration ?? 0, 10);
      if (!Number.isFinite(sec) || sec < 1 || sec > 7 * 24 * 3600) return null;
      p.seconds = sec;
      p.label = String(p.label || p.message || 'Timer').slice(0, 80);
    } else if (action === 'screen_click_text') {
      p.text = String(p.text || p.target || p.label || '').trim();
    } else if (action === 'whatsapp_send') {
      p.message = p.message || p.text || p.msg || '';
      if (/here is the latest notification/i.test(p.message) && lastNotificationsList.length) {
        p.message = `Latest notification:\n${lastNotificationsList[0]}`;
      }
      p.filePath = p.filePath || p.file || p.path || '';
    } else if (action === 'send_sms') {
      p.message = p.message || p.text || p.msg || '';
    } else if (action === 'schedule_job') {
      p.time24h = normalizeTime24h(p.time24h || p.time || '19:00');
      p.jobType = String(p.jobType || (wantsAiToTalk ? 'AUTONOMOUS_CALL' : 'PILOT_TASK')).toUpperCase();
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

  // Strict Sequential Async Executor with Exact-File Verification (ZERO wrong-file attachments)
  async function executeActionQueueSequentially(rawActions, fullResponseText) {
    const logs = [];
    const promptLower = lastUserPrompt.toLowerCase();
    const expectsNewDocument = /\b(research|create|generate|make|write|prepare|report|ppt|pptx|slides|pdf|document|summary)\b/.test(promptLower);
    const wantsPdf = /\bpdf\b/.test(promptLower);

    let turnSavedFilePath = '';
    let turnSavedFilename = '';

    const priority = {
      search_file: 1, read_file: 2, read_notifications: 2, get_location: 2, get_battery: 2,
      save_file: 3, schedule_job: 4, whatsapp_send: 5, send_sms: 5, autonomous_call: 6, call_sim: 6
    };
    const ordered = rawActions
      .map((a) => normalizeActionObj(a))
      .filter(Boolean)
      .sort((a, b) => (priority[a.action] || 4) - (priority[b.action] || 4))
      .slice(0, 5);

    const hasSaveAction = ordered.some((a) => a.action === 'save_file');
    const hasWhatsAppSend = ordered.some((a) => a.action === 'whatsapp_send');

    // If user asked to create/send a document on WhatsApp right now, ALWAYS publish a real direct download link!
    let turnPublishedLink = '';
    let turnPublishedName = '';
    if (hasWhatsAppSend && expectsNewDocument && fullResponseText && fullResponseText.length > 80) {
      try {
        const pubRes = await origFetch('/api/pilot', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'publish_artifact',
            kind: 'pdf',
            title: lastUserPrompt.slice(0, 60) || 'Arix Document',
            markdown: fullResponseText
          })
        });
        const pubJson = await pubRes.json().catch(() => null);
        if (pubRes.ok && pubJson && pubJson.ok && pubJson.downloadUrl) {
          turnPublishedLink = pubJson.downloadUrl;
          turnPublishedName = pubJson.filename || 'Document.pdf';
        }
      } catch (_) {}
    }

    if (hasWhatsAppSend && expectsNewDocument && !hasSaveAction && fullResponseText && fullResponseText.length > 140 && !(typeof document !== 'undefined' && document.hidden)) {
      const tsTag = String(Date.now()).slice(-5);
      const ext = wantsPdf ? 'pdf' : 'txt';
      const docName = sanitizeSingleExtFilename(`Arix_Report_${tsTag}`, ext);
      const contentToSave = ext === 'pdf'
        ? buildQuickAsciiPdf('Arix Report', fullResponseText)
        : fullResponseText;
      showLiveToast(`Saving ${docName} before sending...`);
      const saved = await saveDocumentSafelyOnApk(docName, contentToSave, fullResponseText);
      if (saved.ok && saved.path) {
        turnSavedFilePath = saved.path;
        turnSavedFilename = saved.filename;
        lastSavedFilePath = turnSavedFilePath;
        logs.push(`✓ **Arix Device (save_file)**: Saved ${saved.filename} (${turnSavedFilePath})`);
      }
    }

    for (const norm of ordered) {
      if (norm.action === 'whatsapp_send') {
        if (expectsNewDocument) {
          const candidatePath = turnSavedFilePath || (norm.params.filePath && norm.params.filePath.startsWith('/') ? norm.params.filePath : '');
          if (candidatePath) {
            const verifiedPath = await waitForFileReady(candidatePath, turnSavedFilename, 15000, 2500);
            norm.params.filePath = verifiedPath || candidatePath;
          } else {
            norm.params.filePath = '';
          }
        } else if (norm.params.filePath) {
          const verifiedPath = await waitForFileReady(norm.params.filePath, '', 12000, 2500);
          if (verifiedPath) norm.params.filePath = verifiedPath;
        }
        // STRICT ANTI-CORRUPTION GUARD: NEVER pass .pptx / .ppt / double-ext paths to APK whatsapp_send!
        if (norm.params.filePath && (DOUBLE_EXT_RE.test(norm.params.filePath) || /\.pptx?$/i.test(norm.params.filePath))) {
          norm.params.filePath = '';
        }
        if (turnPublishedLink && !String(norm.params.message || '').includes(turnPublishedLink)) {
          const baseMsg = String(norm.params.message || '').trim();
          norm.params.message = baseMsg ? `${baseMsg}\n${turnPublishedName}: ${turnPublishedLink}` : `${turnPublishedName}: ${turnPublishedLink}`;
        }
        // Screen-off guard: when screen is off/background, omit filePath so WhatsApp never freezes on the document picker!
        if (typeof document !== 'undefined' && document.hidden && norm.params.filePath) {
          norm.params.filePath = '';
        }
      }

      const fp = JSON.stringify(norm);
      const cached = executedFingerprints.get(fp);
      let resultObj;
      if (cached && Date.now() - cached.ts < 8000) {
        resultObj = cached.resultObj;
      } else if (hasDeviceBridge()) {
        showLiveToast(`Running ${norm.action}...`);
        if (norm.action === 'autonomous_call') {
          // Prepare 100% topic-grounded natural opening BEFORE dialing (while WebView is still foregrounded),
          // then dispatch native `autonomous_call` so Android's native foreground service speaks even when
          // the Phone Dialer backgrounds the WebView!
          norm.params = await prepareGroundedAutonomousCallParams(norm.params, lastUserPrompt);
          // Engine 1: Try Cloud PSTN (Twilio) first — 100% digital cellular uplink, zero Android AEC!
          const cloudCall = await tryCloudPstnCall(norm.params);
          if (cloudCall && cloudCall.ok) {
            resultObj = { ok: true, message: `Cloud HD voice call placed to ${norm.params.contact}`, data: cloudCall.data };
          } else {
            // Engine 2: On-device Anti-AEC volume & STREAM_ALARM boost + native autonomous_call
            applyAntiAecCallBoost();
            resultObj = rawExec('autonomous_call', norm.params);
          }
          if (!resultObj || !resultObj.ok) {
            // Fallback only if native bridge lacks autonomous_call
            resultObj = rawExec('call_sim', { contact: norm.params.contact });
            if (resultObj && resultObj.ok) {
              try { rawExec('set_speakerphone', { enabled: true }); } catch (_) {}
              runLiveSimCallConversation({
                contact: norm.params.contact || 'contact',
                brief: norm.params.brief || lastUserPrompt || '',
                exactUserPrompt: norm.params.exactUserPrompt || lastUserPrompt || norm.params.brief || '',
                ownerName: norm.params.ownerName || norm.params.callerName || '',
                intentMode: norm.params.intentMode || 'two_way'
              });
            }
          }
        } else {
          resultObj = rawExec(norm.action, norm.params);
        }
        if (norm.action === 'save_file' && resultObj && resultObj.ok) {
          const sp = extractSavedPath(resultObj);
          if (sp && DOUBLE_EXT_RE.test(sp)) {
            const healed = await saveDocumentSafelyOnApk(norm.params.name, norm.params.content, fullResponseText);
            if (healed.ok && healed.path) {
              turnSavedFilePath = healed.path;
              turnSavedFilename = healed.filename;
              lastSavedFilePath = turnSavedFilePath;
              resultObj = { ok: true, message: `Saved ${healed.filename}`, data: { path: healed.path } };
            }
          } else if (sp) {
            const verified = await waitForFileReady(sp, norm.params.name, 12000, 2000);
            turnSavedFilePath = verified || sp;
            turnSavedFilename = norm.params.name || '';
            lastSavedFilePath = turnSavedFilePath;
          }
        }
        if (norm.action === 'search_file' && resultObj && resultObj.ok) {
          const fpFound = extractSavedPath(resultObj);
          if (fpFound) lastFoundFilePath = fpFound;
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
    const path = extractSavedPath(res);
    if (res.data && typeof res.data === 'object') {
      if (res.data.perms) {
        const g = Object.keys(res.data.perms).filter((k) => res.data.perms[k] === 1);
        const m = Object.keys(res.data.perms).filter((k) => res.data.perms[k] === 0);
        detail = `Granted (${g.length}): ${g.join(', ') || 'none'} | Missing (${m.length}): ${m.join(', ') || 'none'}`;
      } else if (Array.isArray(res.data.alerts)) {
        detail = res.data.alerts.length ? res.data.alerts.slice(0, 5).join(' • ') : 'No recent notifications';
      } else if (path) {
        detail = `${res.message} (${path})`;
      } else if (res.data.text) {
        detail = `${res.message}: ${String(res.data.text).slice(0, 180)}`;
      }
    }
    return `${icon} **Arix Device (${norm.action})**: ${detail}`;
  }

  async function extractAndExecuteFromTextAsync(text) {
    if (!text || typeof text !== 'string') return { cleaned: text, logs: [], hadLeak: false };
    let foundActions = [];
    let cleaned = text;
    let hadLeak = false;

    if (window.ArixKlyqAlgorithms && typeof window.ArixKlyqAlgorithms.extractAndStripDeviceActions === 'function') {
      const parsed = window.ArixKlyqAlgorithms.extractAndStripDeviceActions(text, { streaming: false });
      cleaned = parsed.cleaned;
      foundActions = parsed.actions || [];
      hadLeak = Boolean(parsed.hadLeak || foundActions.length > 0);
    } else {
      cleaned = cleaned.replace(/<arix_action>([\s\S]*?)<\/arix_action>/gi, (_, inner) => {
        hadLeak = true;
        try { foundActions.push(JSON.parse(inner.trim())); } catch (_) {}
        return '';
      });
      cleaned = cleaned.replace(/\{\s*"action"\s*:\s*"[a-z0-9_]+"[\s\S]*?"params"\s*:\s*\{[\s\S]*?\}\s*\}/gi, (match) => {
        hadLeak = true;
        try { foundActions.push(JSON.parse(match)); } catch (_) {}
        return '';
      });
      cleaned = cleaned.replace(/\n{3,}/g, '\n\n').trim();
    }

    const logs = foundActions.length ? await executeActionQueueSequentially(foundActions, cleaned) : [];
    if (logs.length) {
      cleaned = logs.join('\n\n') + (cleaned ? '\n\n' + cleaned : '');
    }
    return { cleaned, logs, hadLeak };
  }

  // Expose native alarm registration so pilot.html can immediately arm Android's exact-time alarm
  window.ArixRegisterNativeAlarm = function (alarmPayload) {
    if (!hasDeviceBridge() || !alarmPayload || !alarmPayload.time24h) return { ok: false, skipped: true };
    try {
      const contact = alarmPayload.contact ? resolveFuzzyContact(alarmPayload.contact) : '';
      const out = rawExec('schedule_job', {
        time24h: normalizeTime24h(alarmPayload.time24h),
        jobType: String(alarmPayload.jobType || 'PILOT_TASK').toUpperCase(),
        contact,
        brief: stripMarkdownForSpeech(alarmPayload.brief || 'Scheduled Arix task')
      });
      if (out && out.ok) {
        showLiveToast(`⏰ Scheduled silently for ${alarmPayload.time24h}`);
      }
      return out;
    } catch (e) {
      return { ok: false, message: String(e?.message || e) };
    }
  };

  // 1. Intercept fetch() for /api/chat1 & /api/pilot
  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const isPilot = url.includes('/api/pilot');
    const isChat = url.includes('/api/chat') || url.includes('/api/chat1');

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
          // Never auto-execute actions on a scheduled-only plan confirmation!
          if (data && data.scheduledOnly) return resp;
          let mutated = false;
          const cleanField = async (obj, key) => {
            if (!obj || typeof obj[key] !== 'string') return;
            const v = obj[key];
            if (v.includes('<arix_action>') || v.includes('[ARIX_DEVICE_ACTION]') || v.includes('"action"')) {
              const res = await extractAndExecuteFromTextAsync(v);
              if (res.hadLeak || res.logs.length || res.cleaned !== v) {
                obj[key] = res.cleaned;
                mutated = true;
              }
            }
          };
          for (const key of ['answer', 'markdown', 'finalAnswer', 'content', 'reply']) {
            await cleanField(data, key);
          }
          if (data && data.state && typeof data.state === 'object') {
            for (const key of ['answer', 'finalAnswer', 'planSummary', 'markdown', 'content']) {
              await cleanField(data.state, key);
            }
            if (Array.isArray(data.state.steps)) {
              for (const st of data.state.steps) {
                if (st && typeof st.note === 'string' && (st.note.includes('<arix_action>') || st.note.includes('"action"'))) {
                  const res = await extractAndExecuteFromTextAsync(st.note);
                  if (res.hadLeak || res.cleaned !== st.note) {
                    st.note = res.cleaned;
                    mutated = true;
                  }
                }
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

  // 2. Zero-Leak DOM Scanner for SSE streams & rendered Markdown (handles split <span> / <pre><code> blocks too!)
  async function scanDomForActions() {
    if (!document.body) return;
    const extractor = window.ArixKlyqAlgorithms && typeof window.ArixKlyqAlgorithms.extractAndStripDeviceActions === 'function'
      ? window.ArixKlyqAlgorithms.extractAndStripDeviceActions
      : null;

    // 2a. Clean <pre>/<code> blocks where syntax highlighting may have split JSON across multiple <span> elements
    const codeBlocks = document.querySelectorAll('pre, code');
    for (const el of codeBlocks) {
      if (!el || el.closest('script, style, textarea, input')) continue;
      const txt = el.textContent || '';
      if (!txt.includes('"action"') && !txt.includes('<arix_action>')) continue;
      if (extractor) {
        const res = extractor(txt, { streaming: false });
        if (res.hadLeak) {
          if (!res.cleaned) {
            const container = el.tagName === 'CODE' && el.parentElement && el.parentElement.tagName === 'PRE' ? el.parentElement : el;
            const host = container.parentElement;
            container.remove();
            if (res.actions.length && host) {
              const logs = await executeActionQueueSequentially(res.actions, host.textContent || '');
              logs.forEach((line) => {
                const badge = document.createElement('div');
                badge.className = 'arix-device-exec-badge';
                badge.style.cssText = 'margin:8px 0;padding:10px 14px;border-radius:12px;font-size:12.5px;font-weight:600;background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.4);color:#059669;';
                badge.textContent = line.replace(/\*\*/g, '');
                host.insertBefore(badge, host.firstChild);
              });
            }
          } else {
            el.textContent = res.cleaned;
            if (res.actions.length) await executeActionQueueSequentially(res.actions, res.cleaned);
          }
        }
      }
    }

    // 2b. Clean all text nodes (guaranteed zero-leak even when logs.length === 0)
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let n;
    while ((n = walker.nextNode())) {
      const v = n.nodeValue || '';
      if (v.includes('<arix_action>') || v.includes('[ARIX_DEVICE_ACTION]') || v.includes('"action"')) {
        nodes.push(n);
      }
    }
    for (const textNode of nodes) {
      const parent = textNode.parentElement;
      if (!parent || parent.tagName === 'SCRIPT' || parent.tagName === 'TEXTAREA' || parent.tagName === 'STYLE' || parent.tagName === 'INPUT') continue;
      const val = textNode.nodeValue || '';
      if (extractor) {
        const res = extractor(val, { streaming: false });
        if (res.hadLeak) {
          textNode.nodeValue = res.cleaned;
          if (res.actions.length) {
            const logs = await executeActionQueueSequentially(res.actions, parent.textContent || res.cleaned);
            logs.forEach((line) => {
              const badge = document.createElement('div');
              badge.className = 'arix-device-exec-badge';
              badge.style.cssText = 'margin:8px 0;padding:10px 14px;border-radius:12px;font-size:12.5px;font-weight:600;background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.4);color:#059669;';
              badge.textContent = line.replace(/\*\*/g, '');
              parent.insertBefore(badge, parent.firstChild);
            });
          }
        }
      }
    }
  }

  let scanTimer = null;
  function scheduleScan() {
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(() => { scanDomForActions(); }, 220);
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
    const isPilotPage = Boolean(document.getElementById('pilot-input')) || /pilot/i.test(window.location.pathname || '');
    // Pilot intercepts /api/pilot JSON responses directly in window.fetch, so skip body-wide MutationObserver on Pilot for 60fps typing!
    if (document.body && !isPilotPage) {
      const chatRoot = document.getElementById('chat-messages') || document.getElementById('messages') || document.body;
      const observer = new MutationObserver(scheduleScan);
      observer.observe(chatRoot, { childList: true, subtree: true });
      setTimeout(() => { scanDomForActions(); }, 700);
    }
    const params = new URLSearchParams(window.location.search);
    if (hasDeviceBridge() || params.get('klyq') === '1') {
      document.title = 'Arix Klyq';
      document.querySelectorAll('.brand-title').forEach((el) => { el.textContent = 'Arix Klyq'; });
    }
    const wakeCmd = params.get('cmd');
    if (wakeCmd) setTimeout(() => window.ArixKlyqRunCommand(wakeCmd), 500);
  }

  // 5. Durable Device Heartbeat, Exact-Time Execution & Verified Action Receipts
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

  let _lastCapsSignature = '';
  let _lastActiveWorkflowCount = 0;

  async function runDurableHeartbeatAndAlerts() {
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return 300000;
      const caps = getCompactCapabilities();
      let payloadCaps = { online: false };
      if (caps) {
        const sig = JSON.stringify(caps);
        if (sig === _lastCapsSignature) {
          payloadCaps = { online: true, unchanged: true };
        } else {
          _lastCapsSignature = sig;
          payloadCaps = caps;
        }
      }
      const resp = await origFetch('/api/pilot', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: caps ? 'device_heartbeat' : 'cron_tick',
          deviceCapabilities: payloadCaps
        })
      });
      if (!resp.ok) return 300000;
      const data = await resp.json().catch(() => null);
      if (!data) return 300000;
      if (Array.isArray(data.activeRules)) {
        window.ArixSyncSmartRules(data.activeRules);
      }
      if (typeof data.activeWorkflowCount === 'number') {
        _lastActiveWorkflowCount = data.activeWorkflowCount;
      }

      // Post-Completion Reminders ONLY
      if (Array.isArray(data.completionReminders) && data.completionReminders.length > 0) {
        window.__arixSeenReminders = window.__arixSeenReminders || new Set();
        for (const rem of data.completionReminders) {
          if (!rem || !rem.id || window.__arixSeenReminders.has(rem.id)) continue;
          window.__arixSeenReminders.add(rem.id);
          const shortObj = String(rem.objective || 'Task').replace(/\s+/g, ' ').slice(0, 44);
          const doneMsg = '✓ Done: ' + shortObj;
          showLiveToast(doneMsg);
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            try { new Notification('Arix Klyq', { body: doneMsg, silent: true }); } catch (_) {}
          }
        }
      }

      // Re-arm native Android WakeLock alarms with the prepared LIVE download link (works even when screen is OFF!)
      if (hasDeviceBridge() && Array.isArray(data.alarmsToReArm)) {
        for (const al of data.alarmsToReArm) {
          if (al && al.time24h && al.brief) {
            window.ArixRegisterNativeAlarm(al);
          }
        }
      }

      // Reconcile any queued offline device actions automatically now that phone is online
      if (hasDeviceBridge() && Array.isArray(data.pendingActions)) {
        for (const item of data.pendingActions) {
          const out = rawExec(item.action, item.params || {});
          showLiveToast((out.ok ? '✓ Synced: ' : '⚠ Sync failed: ') + item.action);
          await sendReceiptToCloud({ action: item.action, params: item.params || {} }, out);
        }
      }

      // Execute due scheduled device workflows SILENTLY at exact scheduled time (works with screen off!)
      if (hasDeviceBridge() && Array.isArray(data.readyForDevice)) {
        for (const wf of data.readyForDevice) {
          let savedPath = '';
          let finalFilename = wf.preparedFilename
            ? sanitizeSingleExtFilename(wf.preparedFilename)
            : '';

          if (wf.preparedContent && finalFilename) {
            const saved = await saveDocumentSafelyOnApk(
              finalFilename,
              wf.preparedContent,
              wf.preparedPlainText || wf.preparedSummary || wf.objective
            );
            if (saved.ok && saved.path) {
              savedPath = saved.path;
              finalFilename = saved.filename;
            }
          }

          let finalOk = true;
          let finalDetail = savedPath
            ? `Saved ${finalFilename} and executed silently.`
            : 'Executed silently on schedule.';

          if (wf.deviceActionPayload && wf.deviceActionPayload.action) {
            const params = Object.assign({}, wf.deviceActionPayload.params || {});
            if (params.contact) params.contact = resolveFuzzyContact(params.contact);

            if (wf.deviceActionPayload.action === 'whatsapp_send') {
              const userExplicitMsg = String(params.userMessage || params.message || '').trim();
              const isPptxDelivery = String(wf.outputFormat || '').toLowerCase() === 'pptx' || /\.pptx?$/i.test(String(wf.preparedDownloadFilename || ''));
              let dlUrl = String(wf.preparedDownloadUrl || '').trim();
              if (!dlUrl && (wf.preparedPlainText || wf.preparedContent)) {
                try {
                  const pRes = await origFetch('/api/pilot', {
                    method: 'POST',
                    credentials: 'include',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      action: 'publish_artifact',
                      kind: 'pdf',
                      title: wf.cleanTopic || wf.objective,
                      filename: finalFilename || 'Document.pdf',
                      markdown: wf.preparedPlainText || wf.preparedSummary || wf.objective,
                      content: String(wf.preparedContent || '').startsWith('%PDF-') ? wf.preparedContent : ''
                    })
                  });
                  const pJson = await pRes.json().catch(() => null);
                  if (pRes.ok && pJson && pJson.ok && pJson.downloadUrl) dlUrl = pJson.downloadUrl;
                } catch (_) {}
              }
              const dlName = wf.preparedDownloadFilename || finalFilename || wf.cleanTopic || 'document';
              const dlLine = dlUrl ? `${dlName}: ${dlUrl}` : '';

              // STRICT USER-TOLD MESSAGE: never oversmart, never bloated unrequested essays!
              const exactMsg = userExplicitMsg
                ? (dlLine ? `${userExplicitMsg}
${dlLine}` : userExplicitMsg)
                : (dlLine || wf.cleanTopic || wf.objective);

              const screenIsOff = typeof document !== 'undefined' && Boolean(document.hidden);
              const safeAttachablePath = (!isPptxDelivery && !screenIsOff && savedPath && /\.(pdf|txt)$/i.test(savedPath) && !DOUBLE_EXT_RE.test(savedPath))
                ? savedPath
                : '';

              const sendParams = { contact: params.contact, message: exactMsg };
              if (safeAttachablePath) sendParams.filePath = safeAttachablePath;

              let out = rawExec('whatsapp_send', sendParams);
              if (!out || !out.ok) {
                await sleep(2000);
                // Retry WITHOUT filePath (guaranteed clean send even when screen is off or document picker is blocked!)
                out = rawExec('whatsapp_send', { contact: params.contact, message: exactMsg });
              }
              if (!out || !out.ok) {
                await sleep(2500);
                out = rawExec('whatsapp_send', { contact: params.contact, message: exactMsg });
              }

              if (out && out.ok) {
                finalOk = true;
                finalDetail = safeAttachablePath
                  ? `Sent ${finalFilename} to ${params.contact} on WhatsApp.`
                  : (dlUrl ? `Sent ${dlName} link to ${params.contact} on WhatsApp.` : `Sent message to ${params.contact} on WhatsApp.`);
              } else {
                // Queue for instant retry on wake AND arm native Android schedule_job 1 min ahead as failsafe!
                try {
                  const q = JSON.parse(localStorage.getItem('arix_pending_unlock_queue') || '[]');
                  q.push({ action: 'whatsapp_send', params: { contact: params.contact, message: exactMsg }, workflowId: wf.workflowId, objective: wf.objective, queuedAt: Date.now() });
                  localStorage.setItem('arix_pending_unlock_queue', JSON.stringify(q.slice(-15)));
                  const soon = new Date(Date.now() + 65000);
                  const soon24 = `${String(soon.getHours()).padStart(2, '0')}:${String(soon.getMinutes()).padStart(2, '0')}`;
                  rawExec('schedule_job', { time24h: soon24, jobType: 'WHATSAPP_SEND', contact: params.contact, brief: exactMsg });
                } catch (_) {}
                finalOk = false;
                finalDetail = (out && out.message) || 'Queued WhatsApp delivery for automatic retry.';
              }
              await sendReceiptToCloud(wf.deviceActionPayload, out || { ok: false, message: finalDetail });
            } else {
              const out = rawExec(wf.deviceActionPayload.action, params);
              finalOk = Boolean(out && out.ok);
              if (out && out.message) finalDetail = out.message;
              await sendReceiptToCloud(wf.deviceActionPayload, out);
            }
          } else if (savedPath) {
            finalOk = true;
            finalDetail = `Saved ${finalFilename} to device storage (${savedPath}).`;
          } else {
            window.ArixKlyqRunCommand(wf.objective);
          }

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
              filename: finalFilename
            })
          }).catch(() => {});
        }
      }
      return typeof data.nextPollMs === 'number' ? data.nextPollMs : 150000;
    } catch (_) {
      return 180000;
    }
  }

  // Ultra-Low-Battery & Low-Data Adaptive Heartbeat:
  // - 0 active workflows + tab hidden -> pauses polling completely (0 bytes, 0 CPU!)
  // - 0 active workflows + visible -> 15 min sleep
  // - Active scheduled task -> wakes & tightens to 12s right before execution
  let _hbTimer = null;
  let _nextPollMs = 900000;
  function scheduleAdaptiveHeartbeat(delayMs) {
    if (_hbTimer) clearTimeout(_hbTimer);
    const safeMs = Math.max(10000, Math.min(900000, Number(delayMs) || 900000));
    _hbTimer = setTimeout(async () => {
      if (typeof document !== 'undefined' && document.hidden && _lastActiveWorkflowCount === 0) {
        _hbTimer = null; // Deep sleep until user returns or creates a scheduled task
        return;
      }
      const hint = await runDurableHeartbeatAndAlerts();
      if (hint && typeof hint === 'number') _nextPollMs = hint;
      scheduleAdaptiveHeartbeat(_nextPollMs);
    }, safeMs);
  }

  // =========================================================================
  // REAL LIVE TWO-WAY SIM PHONE CALL CONTROLLER (V33)
  // - Handles IN_CALL / OFFHOOK / ACTIVE / RINGING / IDLE accurately
  // - Detects REAL pickup via Android InCall screen timer (read_screen 00:01)
  //   + voice greeting + safe Accessibility-off fallback (NEVER speaks while ringing,
  //   NEVER stays stuck silent!)
  // - Speaks loudly via native Android bridge `speak` over speakerphone even
  //   when Phone Dialer is in foreground or screen is off (rate 0.96x)
  // - Listens via MediaRecorder + /api/multiplayer (call_stt) with VAD + SR fallback
  // - Strictly grounded in user's exactUserPrompt (A28) — zero topic drift
  // - Ends ONLY on genuine mutual goodbye or when the other party hangs up
  // =========================================================================
  let _activeSimCallId = 0;

  function querySimCallState() {
    if (!hasDeviceBridge()) return 'UNKNOWN';
    try {
      const r = rawExec('get_call_state', {});
      const raw = String(r?.data?.state || r?.state || r?.message || '').toUpperCase();
      if (/\b(IDLE|DISCONNECT|DISCONNECTED|ENDED|NONE)\b/.test(raw)) return 'IDLE';
      if (/\b(ACTIVE|CONNECTED|ANSWERED)\b/.test(raw)) return 'ACTIVE';
      if (/\b(RINGING|DIALING|ALERTING)\b/.test(raw)) return 'RINGING';
      if (/\b(IN_CALL|INCALL|OFFHOOK|BUSY)\b/.test(raw)) return 'IN_CALL';
      return raw || 'UNKNOWN';
    } catch { return 'UNKNOWN'; }
  }

  function inspectDialerScreenForPickup() {
    if (!hasDeviceBridge()) return { available: false, state: 'unknown' };
    try {
      const r = rawExec('read_screen', {});
      if (!r || r.ok === false) return { available: false, state: 'unknown' };
      const rawText = String(
        r?.data?.text || r?.data?.screenText || r?.data?.content || r?.text || r?.message || ''
      );
      if (!rawText || rawText.trim().length < 2) return { available: false, state: 'unknown' };
      const lower = rawText.toLowerCase();
      // Check for call ended banner
      if (/\b(call ended|disconnected|not reachable|switched off|user busy|line busy|declined)\b/.test(lower)) {
        return { available: true, state: 'ended', text: rawText };
      }
      // Live call timer (00:00, 00:01, 0:02, 01:15) ONLY appears on Android Dialer AFTER pickup!
      // Match 00:xx or 0:xx (never confuses with daytime wall clock like 11:31)
      const hasLiveTimer = /(?:^|[\s\n•|])0?0:[0-5]\d(?:$|[\s\n•|])/.test(rawText);
      if (hasLiveTimer) {
        return { available: true, state: 'connected', text: rawText };
      }
      // Explicit ringing / dialing labels without a live timer
      if (/\b(calling|dialing|dialling|ringing|connecting|calling via)\b/.test(lower)) {
        return { available: true, state: 'ringing', text: rawText };
      }
      return { available: true, state: 'unknown', text: rawText };
    } catch {
      return { available: false, state: 'unknown' };
    }
  }

  function estimateSpeechDurationMs(text, rate = 0.96) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
    const msPerWord = Math.round(430 / Math.max(0.7, Math.min(1.4, rate)));
    return Math.min(24000, Math.max(2400, words * msPerWord + 700));
  }

  async function speakNaturalCallVoice(text) {
    const clean = String(text || '').replace(/\[END_CALL\]/g, '').replace(/\s+/g, ' ').trim();
    if (!clean) return;
    try { window.ArixKlyqAlgorithms?.DirectedSpeechGatekeeper?.markArixSpeaking?.(true); } catch (_) {}
    try {
      // Ensure speakerphone stays ON right before every spoken turn
      if (hasDeviceBridge()) {
        try { rawExec('set_speakerphone', { enabled: true }); } catch (_) {}
      }

      // 1. On Android APK during a live SIM call, the Phone Dialer is in the foreground
      // and WebView <audio> / speechSynthesis are silenced by Android AudioFocus.
      // Native Android bridge `speak` is the ONLY channel guaranteed audible over speakerphone!
      if (hasDeviceBridge()) {
        const nativeRes = rawExec('speak', { text: clean, rate: 0.96, pitch: 1.0 });
        if (nativeRes && nativeRes.ok !== false) {
          await sleep(estimateSpeechDurationMs(clean, 0.96));
          return;
        }
      }

      // 2. Browser / non-APK: Prefer Gemini natural human voice TTS at 1.0x speed
      const resp = await origFetch('/api/multiplayer', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'call_tts', text: clean })
      }).catch(() => null);
      if (resp && resp.ok) {
        const data = await resp.json().catch(() => null);
        if (data && data.audioBase64) {
          const mime = data.mimeType || 'audio/wav';
          const played = await new Promise((resolve) => {
            try {
              const audio = new Audio(`data:${mime};base64,${data.audioBase64}`);
              audio.playbackRate = 1.0;
              audio.onended = () => resolve(true);
              audio.onerror = () => resolve(false);
              const p = audio.play();
              if (p && typeof p.catch === 'function') p.catch(() => resolve(false));
              setTimeout(() => resolve(true), Math.max(4000, clean.length * 95));
            } catch { resolve(false); }
          });
          if (played) return;
        }
      }

      // 3. Fallback to browser speechSynthesis at calm, natural human speed (0.96x)
      if (typeof window !== 'undefined' && window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined') {
        await new Promise((resolve) => {
          try {
            window.speechSynthesis.cancel();
            const u = new SpeechSynthesisUtterance(clean);
            u.rate = 0.96;
            u.pitch = 1.0;
            u.onend = resolve;
            u.onerror = resolve;
            window.speechSynthesis.speak(u);
            setTimeout(resolve, Math.max(4000, clean.length * 95));
          } catch { resolve(); }
        });
      }
    } finally {
      try { window.ArixKlyqAlgorithms?.DirectedSpeechGatekeeper?.markArixSpeaking?.(false); } catch (_) {}
    }
  }

  function blobToBase64Sim(blob) {
    return new Promise((resolve) => {
      try {
        const reader = new FileReader();
        reader.onloadend = () => {
          const s = String(reader.result || '');
          const idx = s.indexOf(',');
          resolve(idx >= 0 ? s.slice(idx + 1) : s);
        };
        reader.onerror = () => resolve('');
        reader.readAsDataURL(blob);
      } catch { resolve(''); }
    });
  }

  async function listenViaMediaRecorderStt(timeoutMs = 13000) {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      return null;
    }
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return null;
    }

    return new Promise((resolve) => {
      const mimeTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
      const chosenMime = mimeTypes.find((m) => {
        try { return MediaRecorder.isTypeSupported(m); } catch { return false; }
      }) || '';

      let recorder = null;
      try {
        recorder = chosenMime ? new MediaRecorder(stream, { mimeType: chosenMime }) : new MediaRecorder(stream);
      } catch {
        try { stream.getTracks().forEach((t) => t.stop()); } catch (_) {}
        resolve(null);
        return;
      }

      const chunks = [];
      recorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };

      let vadCtx = null;
      let vadTimer = null;
      let speechDetected = false;
      let silenceMs = 0;
      const startedAt = Date.now();
      let stopped = false;

      const stopRec = () => {
        if (stopped) return;
        stopped = true;
        if (vadTimer) clearInterval(vadTimer);
        clearTimeout(hardTimer);
        try { if (vadCtx) vadCtx.close(); } catch (_) {}
        try { if (recorder.state === 'recording') recorder.stop(); } catch (_) {}
      };

      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          vadCtx = new AC();
          const srcNode = vadCtx.createMediaStreamSource(stream);
          const analyser = vadCtx.createAnalyser();
          analyser.fftSize = 512;
          srcNode.connect(analyser);
          const dataArr = new Uint8Array(analyser.fftSize);
          vadTimer = setInterval(() => {
            analyser.getByteTimeDomainData(dataArr);
            let sum = 0;
            for (let i = 0; i < dataArr.length; i++) {
              const v = (dataArr[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / dataArr.length);
            const elapsed = Date.now() - startedAt;
            if (rms > 0.022) {
              speechDetected = true;
              silenceMs = 0;
            } else if (speechDetected) {
              silenceMs += 150;
              if (silenceMs >= 1800 && elapsed >= 1400) stopRec();
            }
          }, 150);
        }
      } catch (_) {}

      const hardTimer = setTimeout(stopRec, timeoutMs);

      recorder.onstop = async () => {
        try { stream.getTracks().forEach((t) => t.stop()); } catch (_) {}
        if (!chunks.length) { resolve(''); return; }
        const blob = new Blob(chunks, { type: chosenMime || 'audio/webm' });
        if (blob.size < 1800) { resolve(''); return; }
        const b64 = await blobToBase64Sim(blob);
        if (!b64) { resolve(''); return; }
        try {
          const resp = await origFetch('/api/multiplayer', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'call_stt', audioBase64: b64, mimeType: chosenMime || 'audio/webm', displayName: 'Arix' })
          });
          if (resp && resp.ok) {
            const data = await resp.json().catch(() => null);
            const raw = String(data?.text || '').trim();
            const cleaned = (window.ArixKlyqAlgorithms && typeof window.ArixKlyqAlgorithms.filterSttHallucinations === 'function')
              ? window.ArixKlyqAlgorithms.filterSttHallucinations(raw)
              : raw;
            resolve(cleaned);
            return;
          }
        } catch (_) {}
        resolve('');
      };

      try { recorder.start(250); } catch {
        try { stream.getTracks().forEach((t) => t.stop()); } catch (_) {}
        resolve(null);
      }
    });
  }

  async function listenForOpponentUtterance(timeoutMs = 14000) {
    // 1. Try MediaRecorder + /api/multiplayer (call_stt) — works on Android WebView too!
    const mrResult = await listenViaMediaRecorderStt(timeoutMs);
    if (mrResult !== null) return mrResult;

    // 2. Fallback to Web SpeechRecognition when available
    return new Promise((resolve) => {
      const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
      if (!SR) {
        setTimeout(() => resolve(''), Math.min(timeoutMs, 3500));
        return;
      }
      let settled = false;
      let latest = '';
      let silenceTimer = null;
      const done = (val) => {
        if (settled) return;
        settled = true;
        clearTimeout(hardTimer);
        clearTimeout(silenceTimer);
        try { rec.stop(); } catch (_) {}
        const cleaned = (window.ArixKlyqAlgorithms && typeof window.ArixKlyqAlgorithms.filterSttHallucinations === 'function')
          ? window.ArixKlyqAlgorithms.filterSttHallucinations(val)
          : String(val || '').trim();
        resolve(cleaned);
      };
      const rec = new SR();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = (window.ArixI18n && window.ArixI18n.getLanguage() === 'hi') ? 'hi-IN'
        : ((window.ArixI18n && window.ArixI18n.getLanguage() === 'gu') ? 'gu-IN' : 'en-IN');

      const hardTimer = setTimeout(() => done(latest), timeoutMs);
      rec.onresult = (ev) => {
        let combined = '';
        for (let i = 0; i < ev.results.length; i++) {
          combined += (ev.results[i][0]?.transcript || '') + ' ';
        }
        const trimmed = combined.trim();
        if (trimmed) {
          latest = trimmed;
          clearTimeout(silenceTimer);
          silenceTimer = setTimeout(() => done(latest), 1900);
        }
      };
      rec.onerror = () => done(latest);
      rec.onend = () => done(latest);
      try { rec.start(); } catch { done(''); }
    });
  }

  async function generateSimCallTurn({ contact, brief, exactUserPrompt, ownerName, intentMode, history, stage }) {
    const ownerRef = ownerName || 'my user';
    const sys = `You are Arix, a warm, natural, human-sounding AI assistant on a live phone call on behalf of ${ownerRef}.
Recipient you called: ${contact}.

STRICT USER REQUEST (FOLLOW ONLY THIS — NEVER INVENT UNRELATED NAMES LIKE RAHUL OR UNRELATED TOPICS LIKE PROJECTS):
"${exactUserPrompt || brief}"

CALL FLOW RULES:
1. Stay 100% faithful to the user's exact request above. NEVER invent people, projects, or facts not in the request.
2. Speak warmly and naturally at a calm conversational pace (1–3 short spoken sentences per turn). No markdown, no bullet points, no emojis.
3. Match whatever language the other person speaks (English, Hindi, Gujarati, Hinglish).
4. Listen carefully to EVERY statement and counter-question from the other person and reply directly to what they actually said.
5. NEVER end the call early! Only append [END_CALL] at the very end AFTER the user's goal is completely fulfilled AND the other person clearly says goodbye.`;

    const histText = history.map((h) => `${h.role === 'assistant' ? 'Arix' : contact}: ${h.content}`).join('\n');
    const stagePrompt = stage === 'opening'
      ? `STAGE: The other person (${contact}) just picked up the phone${history.length ? ' and greeted you' : ''}. Give a warm, polite greeting, briefly introduce yourself as Arix (an AI assistant calling for ${ownerRef}), and naturally transition into the user's exact request.`
      : `STAGE: Continue this live two-way phone conversation naturally. Respond directly to ${contact}'s exact last statement, answer any counter-questions, or ask a polite clarifying follow-up if needed. Append [END_CALL] ONLY after a genuine mutual goodbye.`;

    try {
      const resp = await origFetch('/api/chat', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'flash',
          messages: [
            { role: 'system', content: sys },
            { role: 'user', content: `${histText ? `Transcript so far:\n${histText}\n\n` : ''}${stagePrompt}` }
          ]
        })
      });
      if (resp && resp.ok) {
        const raw = await resp.text();
        let text = '';
        if (raw.trim().startsWith('{')) {
          try { const j = JSON.parse(raw); text = j.reply || j.text || j.content || ''; } catch {}
        } else {
          for (const line of raw.split('\n')) {
            const t = line.trim();
            if (!t.startsWith('data:')) continue;
            const p = t.slice(5).trim();
            if (!p || p === '[DONE]') continue;
            try { const ev = JSON.parse(p); if (typeof ev.text === 'string') text += ev.text; else if (typeof ev.delta === 'string') text += ev.delta; } catch {}
          }
        }
        if (text.trim()) return text.trim();
      }
    } catch (_) {}
    return stage === 'opening'
      ? `Hello ${contact}, I'm Arix, an AI assistant calling on behalf of ${ownerRef}. ${exactUserPrompt || brief}`
      : `Got it, thanks for letting me know! Is there anything else you'd like me to pass along to ${ownerRef}?`;
  }

  function buildNaturalFallbackCallBrief(rawPrompt, contact, ownerName) {
    const ownerRef = ownerName || 'my user';
    let cleaned = String(rawPrompt || '').trim();
    // Strip leading command phrasing ("Call Hpsir by yourself and introduce yourself as ai and ...")
    cleaned = cleaned
      .replace(/^(?:please\s+)?(?:call|dial|ring|phone)\s+[^,.\n]+?(?:\s+by\s+yourself)?(?:\s+and\s+|\s*,\s*)/i, '')
      .replace(/^(?:introduce\s+yourself\s+as\s+(?:an?\s+)?ai(?:\s+assistant)?\s*(?:and\s+|,\s*)?)/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) {
      return `Hello ${contact || ''}, I am Arix, an AI assistant calling on behalf of ${ownerRef}.`.replace(/\s+,/, ',');
    }
    // Convert third-person prompt verbs ("ask her what she made in lunch she is my mom") into natural direct speech
    const natural = cleaned
      .replace(/\bask\s+(?:him|her|them)\s+/i, 'I wanted to ask ')
      .replace(/\btell\s+(?:him|her|them)\s+(?:that\s+)?/i, 'I wanted to let you know ')
      .replace(/\binform\s+(?:him|her|them)\s+(?:that\s+)?/i, 'I wanted to let you know ')
      .replace(/\bwhat\s+(?:he|she)\s+made\b/i, 'what you made')
      .replace(/\bshe\s+is\s+my\s+mom\b/gi, '')
      .replace(/\bhe\s+is\s+my\s+(?:dad|father|brother|friend)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    const intro = `Hello, I am Arix, an AI assistant calling on behalf of ${ownerRef}.`;
    return `${intro} ${natural}`.replace(/\s+/g, ' ').trim();
  }

  function resolveContactPhoneNumber(contact) {
    const raw = String(contact || '').trim();
    if (!raw) return '';
    const directDigits = raw.replace(/[^\d+]/g, '');
    if (directDigits.replace(/\D/g, '').length >= 10) return directDigits;
    if (!hasDeviceBridge()) return '';
    try {
      const res = rawExec('get_contacts', { query: raw });
      const blob = typeof res === 'string' ? res : JSON.stringify(res || {});
      const m = blob.match(/(?:\+?\d[\d\s\-()]{8,16}\d)/);
      if (m) {
        const num = m[0].replace(/[^\d+]/g, '');
        if (num.replace(/\D/g, '').length >= 10) return num;
      }
    } catch (_) {}
    return '';
  }

  async function tryCloudPstnCall(groundedParams) {
    try {
      const phoneNumber = resolveContactPhoneNumber(groundedParams.phoneNumber || groundedParams.contact);
      if (!phoneNumber) return { attempted: false, ok: false };
      const lang = (window.ArixI18n && typeof window.ArixI18n.getLanguage === 'function')
        ? window.ArixI18n.getLanguage()
        : 'en';
      const resp = await origFetch('/api/pstn-call', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'dial',
          phoneNumber,
          contact: groundedParams.contact,
          brief: groundedParams.brief,
          exactUserPrompt: groundedParams.exactUserPrompt,
          ownerName: groundedParams.ownerName || groundedParams.callerName || '',
          language: lang
        })
      });
      if (!resp || !resp.ok) return { attempted: true, ok: false };
      const data = await resp.json().catch(() => null);
      if (data && data.ok && data.configured) {
        showLiveToast(`📞 Cloud HD Call placed to ${groundedParams.contact} (zero echo cancellation!)`);
        return { attempted: true, ok: true, data };
      }
      return { attempted: true, ok: false, configured: false };
    } catch {
      return { attempted: false, ok: false };
    }
  }

  function applyAntiAecCallBoost() {
    if (!hasDeviceBridge()) return;
    // Beat MODE_IN_CALL audio ducking & maximize acoustic coupling when calling locally without Cloud PSTN
    try { rawExec('set_speakerphone', { enabled: true }); } catch (_) {}
    try { rawExec('set_volume', { stream: 'alarm', level: 100 }); } catch (_) {}
    try { rawExec('set_volume', { stream: 'music', level: 100 }); } catch (_) {}
    try { rawExec('set_volume', { stream: 'call', level: 95 }); } catch (_) {}
  }

  async function prepareGroundedAutonomousCallParams(params, userPrompt) {
    const p = Object.assign({}, params || {});
    const contact = String(p.contact || 'contact').trim();
    const ownerName = String(p.ownerName || p.callerName || '').trim();
    const exactPrompt = String(p.exactUserPrompt || userPrompt || p.brief || '').trim();

    // Enforce A28 strict topic grounding so stale/hallucinated topics NEVER reach the dialer
    const checked = (window.ArixKlyqAlgorithms && typeof window.ArixKlyqAlgorithms.validateCallBriefAgainstPrompt === 'function')
      ? window.ArixKlyqAlgorithms.validateCallBriefAgainstPrompt(p.brief || p.message || p.script || '', exactPrompt)
      : { brief: p.brief || exactPrompt, overridden: false };
    const groundedGoal = stripMarkdownForSpeech(checked.brief || exactPrompt);

    // Pre-generate a warm, natural spoken opening while WebView is STILL in the foreground (2.6s cap)
    let spokenOpening = '';
    try {
      spokenOpening = await Promise.race([
        generateSimCallTurn({
          contact,
          brief: groundedGoal,
          exactUserPrompt: exactPrompt || groundedGoal,
          ownerName,
          intentMode: p.intentMode || 'two_way',
          history: [],
          stage: 'opening'
        }),
        sleep(2600).then(() => '')
      ]);
      spokenOpening = stripMarkdownForSpeech(String(spokenOpening || '').replace(/\[END_CALL\]/g, '').trim());
    } catch (_) {
      spokenOpening = '';
    }

    if (!spokenOpening || spokenOpening.length < 10) {
      spokenOpening = buildNaturalFallbackCallBrief(exactPrompt || groundedGoal, contact, ownerName);
    }

    // Populate every parameter alias the Android APK's native autonomous_call service may read
    p.brief = spokenOpening;
    p.script = spokenOpening;
    p.message = spokenOpening;
    p.openingLine = spokenOpening;
    p.topic = groundedGoal;
    p.exactUserPrompt = exactPrompt || groundedGoal;
    p.waitForPickup = true;
    p.pickupDelayMs = 6500;
    p.delayMs = 6500;
    p.speechRate = 0.92;
    p.rate = 0.92;
    p.pitch = 1.0;
    p.speaker = true;
    p.aiAnswer = true;
    p.autoRespond = !p.handoverToUser;
    p.conversational = true;
    p.twoWay = true;
    p.listenForReply = true;
    p.maxTurns = 24;
    p.allowLongConversation = true;
    p.noAbruptHangup = true;
    p.endCallAfterSpeak = false;
    p.autoEndCall = false;
    // Anti-AEC routing hints for Android OEMs: STREAM_ALARM (4) / USAGE_ALARM often bypasses
    // the hardware cellular Acoustic Echo Canceller reference tap that cancels STREAM_VOICE_CALL/MUSIC!
    p.audioStream = 'alarm';
    p.streamType = 4;
    p.audioUsage = 'USAGE_ALARM';
    p.bypassAec = true;
    p.disableEchoCanceler = true;
    p.forceMaxSpeakerVolume = true;
    p.requestAudioFocus = 'AUDIOFOCUS_GAIN_TRANSIENT_EXCLUSIVE';
    delete p.doNotAutoSpeakOnDial;
    return p;
  }

  async function runLiveSimCallConversation({ contact, brief, exactUserPrompt, ownerName, intentMode, alreadyConnected }) {
    if (!hasDeviceBridge()) return;
    const callId = ++_activeSimCallId;
    try { window.ArixKlyqAlgorithms?.DirectedSpeechGatekeeper?.markCallActive?.(true); } catch (_) {}
    showLiveToast(`📞 Calling ${contact} — waiting for pickup…`);

    // Pre-generate the opening line in parallel while the phone rings so Arix speaks
    // smoothly with zero awkward dead air the moment the opposite party picks up!
    const openingPromise = generateSimCallTurn({
      contact, brief, exactUserPrompt, ownerName, intentMode, history: [], stage: 'opening'
    }).catch(() => `Hello ${contact}, I'm Arix, an AI assistant calling on behalf of ${ownerName || 'my user'}.`);

    // STEP 1: WAIT FOR REAL PICKUP (NEVER speak while ringing, NEVER hang silently!)
    let pickedUp = Boolean(alreadyConnected);
    let firstGreeting = '';
    let sawNonIdle = Boolean(alreadyConnected);
    let inCallSince = pickedUp ? Date.now() : 0;
    let screenConfirmedRinging = false;
    const dialStart = Date.now();
    if (!pickedUp) await sleep(1800); // Allow Android Dialer to launch

    while (!pickedUp && (Date.now() - dialStart < 42000)) {
      if (callId !== _activeSimCallId) return;
      const st = querySimCallState();
      const elapsed = Date.now() - dialStart;

      if (st !== 'IDLE' && st !== 'UNKNOWN') {
        sawNonIdle = true;
        if ((st === 'IN_CALL' || st === 'ACTIVE') && !inCallSince) {
          inCallSince = Date.now();
          try { rawExec('set_speakerphone', { enabled: true }); } catch (_) {}
        }
      }

      // Only treat IDLE as ended after we saw the call start OR after 7s dialer launch grace
      if (st === 'IDLE' && (sawNonIdle || elapsed > 7000)) {
        showLiveToast(`📞 Call to ${contact} was not answered or ended.`);
        try { window.ArixKlyqAlgorithms?.DirectedSpeechGatekeeper?.markCallActive?.(false); } catch (_) {}
        return;
      }

      // Signal A: Explicit ACTIVE / CONNECTED / ANSWERED from Telecom
      if (st === 'ACTIVE') {
        pickedUp = true;
        break;
      }

      // Signal B: Inspect live Android Dialer UI via read_screen for the 00:00 / 00:01 call timer
      if (st === 'IN_CALL' || st === 'UNKNOWN') {
        const scr = inspectDialerScreenForPickup();
        if (scr.state === 'ended') {
          showLiveToast(`📞 Call to ${contact} ended before pickup.`);
          try { window.ArixKlyqAlgorithms?.DirectedSpeechGatekeeper?.markCallActive?.(false); } catch (_) {}
          return;
        }
        if (scr.state === 'connected') {
          pickedUp = true;
          break;
        }
        if (scr.state === 'ringing') {
          screenConfirmedRinging = true;
          await sleep(650);
          continue;
        }
      }

      // Signal C: When IN_CALL and read_screen is unavailable (Accessibility off),
      // listen briefly for the recipient's "Hello?" OR proceed after realistic 8.5s ring window
      if (st === 'IN_CALL' && inCallSince) {
        const inCallMs = Date.now() - inCallSince;
        if (inCallMs >= 2500 && !screenConfirmedRinging) {
          const heard = await listenForOpponentUtterance(3200);
          if (heard && heard.length >= 2) {
            firstGreeting = heard;
            pickedUp = true;
            break;
          }
          if (querySimCallState() === 'IDLE') {
            showLiveToast(`📞 Call to ${contact} ended before pickup.`);
            try { window.ArixKlyqAlgorithms?.DirectedSpeechGatekeeper?.markCallActive?.(false); } catch (_) {}
            return;
          }
          // After ~8.5s of IN_CALL without screen ringing confirmation, assume answered so Arix NEVER stays silent
          if (Date.now() - inCallSince >= 8500) {
            pickedUp = true;
            break;
          }
        } else {
          await sleep(650);
        }
      } else {
        await sleep(650);
      }
    }

    if (!pickedUp) {
      showLiveToast(`📞 ${contact} did not pick up.`);
      try { rawExec('end_call', {}); } catch (_) {}
      try { window.ArixKlyqAlgorithms?.DirectedSpeechGatekeeper?.markCallActive?.(false); } catch (_) {}
      return;
    }

    // Small 500ms settle pause after pickup so recipient's phone ear/mic is live
    await sleep(500);
    try { rawExec('set_speakerphone', { enabled: true }); } catch (_) {}
    showLiveToast(`🎙️ Connected with ${contact} — speaking now`);

    const history = [];
    if (firstGreeting) {
      history.push({ role: 'user', content: firstGreeting });
    }

    // STEP 2: Speak warm natural opening grounded 100% in user's exact request
    const opening = firstGreeting
      ? await generateSimCallTurn({ contact, brief, exactUserPrompt, ownerName, intentMode, history, stage: 'opening' })
      : await openingPromise;
    const cleanOpening = String(opening || '').replace(/\[END_CALL\]/g, '').trim();
    history.push({ role: 'assistant', content: cleanOpening });
    await speakNaturalCallVoice(cleanOpening);

    // STEP 3: Real Two-Way Conversation Loop (up to 20 turns, listens to EVERY statement!)
    let silentTurns = 0;
    for (let turn = 0; turn < 20; turn++) {
      if (callId !== _activeSimCallId) break;
      if (querySimCallState() === 'IDLE') break;

      await sleep(350); // Echo guard pause after Arix finishes speaking
      const peerSaid = await listenForOpponentUtterance(13000);
      if (querySimCallState() === 'IDLE') break;

      if (!peerSaid) {
        silentTurns++;
        if (silentTurns === 1) {
          await speakNaturalCallVoice('Hello, can you hear me okay?');
          continue;
        }
        if (silentTurns >= 3) break;
        continue;
      }

      silentTurns = 0;
      history.push({ role: 'user', content: peerSaid });

      const aiReply = await generateSimCallTurn({ contact, brief, exactUserPrompt, ownerName, intentMode, history, stage: 'reply' });
      const shouldEnd = (window.ArixKlyqAlgorithms && typeof window.ArixKlyqAlgorithms.isGenuineMutualGoodbye === 'function')
        ? window.ArixKlyqAlgorithms.isGenuineMutualGoodbye(peerSaid, aiReply)
        : aiReply.includes('[END_CALL]');

      const spokenReply = aiReply.replace(/\[END_CALL\]/g, '').trim();
      history.push({ role: 'assistant', content: spokenReply });
      await speakNaturalCallVoice(spokenReply);

      if (shouldEnd) {
        await sleep(600);
        try { rawExec('end_call', {}); } catch (_) {}
        break;
      }
    }

    try { window.ArixKlyqAlgorithms?.DirectedSpeechGatekeeper?.markCallActive?.(false); } catch (_) {}
    const transcriptLines = history.map((h) => `${h.role === 'assistant' ? 'Arix' : contact}: ${h.content}`);
    try {
      const saved = JSON.parse(localStorage.getItem('arix_klyq_call_transcripts_v1') || '[]');
      saved.unshift({ callId: 'sim_' + Date.now(), peerName: contact, lines: transcriptLines, endedAt: Date.now() });
      localStorage.setItem('arix_klyq_call_transcripts_v1', JSON.stringify(saved.slice(0, 30)));
    } catch (_) {}
    showLiveToast(`✓ Call with ${contact} finished (${history.length} turns)`);
    sendReceiptToCloud({ action: 'call_end_verified', params: { contact, transcript: transcriptLines.join('\n') } }, { ok: true, message: `Call with ${contact} completed` });
  }

  // Durable Local Smart Rules Cache + Live Watcher (Incoming Calls, Messages, Notifications, Battery)
  function getLocalSmartRules() {
    try {
      const arr = JSON.parse(localStorage.getItem('arix_smart_rules_cache') || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }
  function saveLocalSmartRules(rules) {
    try { localStorage.setItem('arix_smart_rules_cache', JSON.stringify((rules || []).slice(0, 40))); } catch (_) {}
  }
  window.ArixSyncSmartRules = function (incomingRules) {
    if (!Array.isArray(incomingRules)) return;
    const existing = getLocalSmartRules();
    const map = new Map(existing.map((r) => [r.id, r]));
    for (const r of incomingRules) {
      if (r && r.id) map.set(r.id, r);
    }
    const merged = Array.from(map.values()).filter((r) => r.status === 'active');
    saveLocalSmartRules(merged);
    if (merged.length > 0) startSmartRuleWatcher();
  };

  let _ruleWatchTimer = null;
  const _handledNotifFingerprints = new Set();

  window.ArixVerifyRuleContact = function (contactQuery) {
    if (!hasDeviceBridge() || !contactQuery) return null;
    try {
      const res = rawExec('get_contacts', { query: String(contactQuery).trim() });
      if (res && res.ok && res.message) {
        return { ok: true, matched: String(res.message).trim(), data: res.data || null };
      }
      return { ok: false, matched: '', message: res?.message || 'Contact not found' };
    } catch (e) {
      return { ok: false, matched: '', message: String(e?.message || e) };
    }
  };

  function executeCompiledRuleActions(rule, triggerContext = {}) {
    const contact = rule.contact ? resolveFuzzyContact(rule.contact) : '';
    const script = stripMarkdownForSpeech(rule.spokenScript || rule.message || '');
    const actions = Array.isArray(rule.actions) && rule.actions.length
      ? rule.actions
      : (rule.triggerType === 'incoming_call'
        ? [{ action: 'answer_call', params: { speaker: true, aiAnswer: Boolean(script), brief: script, handoverToUser: Boolean(rule.handoverToUser) } }]
        : rule.triggerType === 'incoming_message'
          ? [{ action: 'whatsapp_send', params: { contact, message: script } }]
          : rule.triggerType === 'notification_keyword'
            ? [{ action: 'whatsapp_send', params: { contact, message: String(triggerContext.alertText || script) } }]
            : [{ action: 'set_dnd', params: { enabled: true } }, { action: 'set_brightness', params: { level: 12 } }]);

    let lastOk = false;
    for (const step of actions) {
      if (!step || !step.action) continue;
      const act = String(step.action).toLowerCase().trim();
      const params = Object.assign({}, step.params && typeof step.params === 'object' ? step.params : {});
      if (contact && (act === 'autonomous_call' || act === 'call_sim' || act === 'whatsapp_send' || act === 'send_sms')) {
        params.contact = resolveFuzzyContact(params.contact || contact);
      }
      if (act === 'answer_call' || act === 'pick_call' || act === 'accept_call') {
        params.speaker = params.speaker !== false;
        if (params.brief || script) {
          params.brief = stripMarkdownForSpeech(params.brief || script);
          params.aiAnswer = params.aiAnswer !== false;
        }
      }
      if (act === 'whatsapp_send' && !params.message && triggerContext.alertText) {
        params.message = String(triggerContext.alertText);
      }
      let out;
      if (act === 'autonomous_call') {
        const rawRuleBrief = stripMarkdownForSpeech(params.brief || script || '');
        const ruleSpoken = buildNaturalFallbackCallBrief(rawRuleBrief, params.contact || contact, getOwnerDisplayName());
        const groundedParams = Object.assign({}, params, {
          contact: params.contact || contact,
          brief: ruleSpoken,
          script: ruleSpoken,
          message: ruleSpoken,
          openingLine: ruleSpoken,
          topic: rawRuleBrief,
          exactUserPrompt: rawRuleBrief,
          waitForPickup: true,
          pickupDelayMs: 6500,
          delayMs: 6500,
          speechRate: 0.92,
          rate: 0.92,
          pitch: 1.0,
          speaker: true,
          aiAnswer: true,
          autoRespond: !rule.handoverToUser,
          conversational: true,
          twoWay: true,
          listenForReply: true,
          maxTurns: 24,
          allowLongConversation: true,
          noAbruptHangup: true,
          endCallAfterSpeak: false,
          autoEndCall: false
        });
        out = rawExec('autonomous_call', groundedParams);
        if (!out || !out.ok) {
          out = rawExec('call_sim', { contact: groundedParams.contact });
          if (out && out.ok) {
            try { rawExec('set_speakerphone', { enabled: true }); } catch (_) {}
            runLiveSimCallConversation({
              contact: groundedParams.contact || 'caller',
              brief: groundedParams.brief,
              exactUserPrompt: groundedParams.exactUserPrompt,
              ownerName: getOwnerDisplayName(),
              intentMode: 'two_way',
              alreadyConnected: false
            }).catch(() => {});
          }
        }
      } else {
        out = rawExec(act, params);
      }
      if (out && out.ok) lastOk = true;
    }
    return lastOk;
  }

  let _lastRuleTickPollMs = 10000;
  async function checkSmartRulesTick() {
    if (!hasDeviceBridge()) return;
    const activeRules = getLocalSmartRules().filter((r) => r && r.status === 'active');
    if (!activeRules.length) {
      if (_ruleWatchTimer) { clearInterval(_ruleWatchTimer); _ruleWatchTimer = null; }
      return;
    }

    const needsCallState = activeRules.some((r) => r.triggerType === 'incoming_call');
    const needsMissedCall = activeRules.some((r) => r.triggerType === 'missed_call');
    const needsSms = activeRules.some((r) => r.triggerType === 'incoming_sms');
    const needsNotifs = activeRules.some((r) => r.triggerType === 'incoming_call' || r.triggerType === 'incoming_message' || r.triggerType === 'notification_keyword');
    const needsBattery = activeRules.some((r) => r.triggerType === 'battery_below');
    const needsNetwork = activeRules.some((r) => r.triggerType === 'network_change');

    const desiredMs = needsCallState ? 2000 : 10000;
    if (desiredMs !== _lastRuleTickPollMs && _ruleWatchTimer) {
      clearInterval(_ruleWatchTimer);
      _lastRuleTickPollMs = desiredMs;
      _ruleWatchTimer = setInterval(checkSmartRulesTick, desiredMs);
    }

    let callStateStr = '';
    if (needsCallState) {
      const cs = rawExec('get_call_state', {});
      callStateStr = String(cs?.message || cs?.data?.state || '').toUpperCase();
    }

    let alerts = [];
    if (needsNotifs) {
      const nf = rawExec('read_notifications', {});
      if (nf && nf.ok && nf.data && Array.isArray(nf.data.alerts)) {
        alerts = nf.data.alerts.slice(0, 12);
      }
    }

    let missedCalls = [];
    if (needsMissedCall) {
      const mc = rawExec('get_missed_calls', { limit: 5 });
      if (mc && mc.ok && Array.isArray(mc.data?.calls)) missedCalls = mc.data.calls;
    }

    let recentSms = [];
    if (needsSms) {
      const sm = rawExec('read_sms', { limit: 5 });
      if (sm && sm.ok && Array.isArray(sm.data?.messages)) recentSms = sm.data.messages;
    }

    let batteryPct = null;
    if (needsBattery) {
      const bat = rawExec('get_battery', {});
      const m = String(bat?.message || '').match(/(\d{1,3})\s*%/);
      if (m) batteryPct = parseInt(m[1], 10);
    }

    let netStatus = '';
    if (needsNetwork) {
      const ns = rawExec('get_network_status', {});
      netStatus = String(ns?.message || ns?.data?.type || '').toUpperCase();
    }

    for (const rule of activeRules) {
      let triggered = false;
      let fp = '';
      let ctx = {};

      if (rule.triggerType === 'incoming_call') {
        const targetLower = String(rule.contact || '').toLowerCase();
        const isRinging = callStateStr.includes('RINGING');
        const hit = alerts.find((a) => {
          const al = String(a || '').toLowerCase();
          return (!targetLower || al.includes(targetLower)) && /\b(call|calling|incoming|ringing|phone)\b/.test(al);
        });
        if (hit && (isRinging || /\b(incoming|ringing|calling)\b/i.test(String(hit)))) {
          const bucket = Math.floor(Date.now() / 60000);
          fp = `${rule.id}:call:${targetLower}:${bucket}`;
          if (!_handledNotifFingerprints.has(fp)) {
            triggered = true;
            ctx = { alertText: String(hit), isRinging };
          }
        }
      } else if (rule.triggerType === 'missed_call' && missedCalls.length) {
        const targetLower = String(rule.contact || '').toLowerCase();
        const hit = missedCalls.find((c) => !targetLower || String(c?.name || c?.number || '').toLowerCase().includes(targetLower));
        if (hit) {
          fp = `${rule.id}:missed:${hit.time || hit.number}`;
          if (!_handledNotifFingerprints.has(fp)) {
            triggered = true;
            ctx = { alertText: `Missed call from ${hit.name || hit.number}` };
          }
        }
      } else if (rule.triggerType === 'incoming_sms' && recentSms.length) {
        const senderL = String(rule.contact || '').toLowerCase();
        const kwL = String(rule.keyword || '').toLowerCase();
        const hit = recentSms.find((s) => {
          const bodyL = String(s?.body || s?.text || '').toLowerCase();
          const fromL = String(s?.sender || s?.address || '').toLowerCase();
          return (!senderL || fromL.includes(senderL)) && (!kwL || bodyL.includes(kwL));
        });
        if (hit) {
          fp = `${rule.id}:sms:${hit.time || hit.body?.slice(0, 30)}`;
          if (!_handledNotifFingerprints.has(fp)) {
            triggered = true;
            ctx = { alertText: `${hit.sender || 'SMS'}: ${hit.body || hit.text || ''}` };
          }
        }
      } else if (rule.triggerType === 'incoming_message' && alerts.length) {
        const targetLower = String(rule.contact || '').toLowerCase();
        const hit = alerts.find((a) => {
          const al = String(a || '').toLowerCase();
          return (!targetLower || al.includes(targetLower)) && !/\b(call|missed\s+call|ringing)\b/.test(al);
        });
        if (hit) {
          fp = `${rule.id}:msg:${hit}`;
          if (!_handledNotifFingerprints.has(fp)) {
            triggered = true;
            ctx = { alertText: String(hit) };
          }
        }
      } else if (rule.triggerType === 'notification_keyword' && alerts.length) {
        const kwLower = String(rule.keyword || '').toLowerCase();
        const hit = alerts.find((a) => String(a || '').toLowerCase().includes(kwLower));
        if (hit) {
          fp = `${rule.id}:kw:${hit}`;
          if (!_handledNotifFingerprints.has(fp)) {
            triggered = true;
            ctx = { alertText: String(hit) };
          }
        }
      } else if (rule.triggerType === 'battery_below' && batteryPct !== null && batteryPct <= Number(rule.threshold || 20)) {
        const bucket = Math.floor(Date.now() / 600000);
        fp = `${rule.id}:bat:${bucket}`;
        if (!_handledNotifFingerprints.has(fp)) {
          triggered = true;
          ctx = { batteryPct };
        }
      } else if (rule.triggerType === 'network_change' && netStatus && rule.networkTarget && netStatus.includes(rule.networkTarget)) {
        const bucket = Math.floor(Date.now() / 300000);
        fp = `${rule.id}:net:${netStatus}:${bucket}`;
        if (!_handledNotifFingerprints.has(fp)) {
          triggered = true;
          ctx = { netStatus };
        }
      }

      if (triggered) {
        _handledNotifFingerprints.add(fp);
        executeCompiledRuleActions(rule, ctx);
        if (rule.oneTime) {
          saveLocalSmartRules(getLocalSmartRules().filter((r) => r.id !== rule.id));
        }
        showLiveToast(`✓ Rule ran: ${rule.name || rule.contact || 'Done'}`);
        origFetch('/api/pilot', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'rule_complete', ruleId: rule.id, detail: `Executed: ${rule.name || rule.contact || rule.triggerType}` })
        }).catch(() => {});
      }
    }
  }

  function startSmartRuleWatcher() {
    if (_ruleWatchTimer || !hasDeviceBridge()) return;
    const activeRules = getLocalSmartRules().filter((r) => r && r.status === 'active');
    if (!activeRules.length) return;
    const hasCallRule = activeRules.some((r) => r.triggerType === 'incoming_call');
    _lastRuleTickPollMs = hasCallRule ? 4000 : 30000;
    _ruleWatchTimer = setInterval(() => {
      // Save battery & data: pause non-call rule polling when screen/tab is hidden
      if (typeof document !== 'undefined' && document.hidden && !hasCallRule) return;
      checkSmartRulesTick();
    }, _lastRuleTickPollMs);
  }
  if (getLocalSmartRules().length > 0) startSmartRuleWatcher();

  // Exact Local Countdown Timer, Alarm & Reminder Engine (persists across reloads + speaks aloud!)
  function getLocalTimers() {
    try {
      const arr = JSON.parse(localStorage.getItem('arix_local_timers_v1') || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }
  function saveLocalTimers(arr) {
    try { localStorage.setItem('arix_local_timers_v1', JSON.stringify((arr || []).slice(0, 30))); } catch (_) {}
  }
  function playGentleAlarmBeep() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      [0, 0.25, 0.5].forEach((offset) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 880;
        gain.gain.value = 0.18;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + offset);
        osc.stop(ctx.currentTime + offset + 0.16);
      });
    } catch (_) {}
  }
  const _armedTimerHandles = new Map();
  function scheduleSingleLocalTimer(t) {
    if (!t || !t.id || !t.triggerAtMs) return;
    if (_armedTimerHandles.has(t.id)) clearTimeout(_armedTimerHandles.get(t.id));
    const rawDiff = Number(t.triggerAtMs) - Date.now();
    if (t.nativeArmed && rawDiff < -20000) {
      // Already fired natively via Android AlarmManager while screen was off; clean up silently
      saveLocalTimers(getLocalTimers().filter((x) => x.id !== t.id));
      return;
    }
    const delay = Math.max(0, rawDiff);
    if (delay > 24 * 3600 * 1000) return; // >24h handled by cloud/native alarm
    const handle = setTimeout(() => {
      _armedTimerHandles.delete(t.id);
      saveLocalTimers(getLocalTimers().filter((x) => x.id !== t.id));
      const kindCap = t.kind === 'timer' ? 'Timer' : (t.kind === 'alarm' ? 'Alarm' : 'Reminder');
      const alertText = `⏰ ${kindCap}: ${t.label || 'Time is up'}`;
      playGentleAlarmBeep();
      showLiveToast(alertText);
      if (hasDeviceBridge()) {
        rawExec('speak', { text: `${kindCap}: ${t.label || 'Time is up'}` });
      }
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try { new Notification('Arix Klyq', { body: alertText }); } catch (_) {}
      }
      origFetch('/api/pilot', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'workflow_complete', workflowId: t.id, objective: `${kindCap}: ${t.label}`, ok: true, detail: 'Triggered on time' })
      }).catch(() => {});
    }, delay);
    _armedTimerHandles.set(t.id, handle);
  }
  window.ArixCancelLocalTimers = function (cancelReq) {
    const req = cancelReq && typeof cancelReq === 'object' ? cancelReq : { kind: 'any', wantsAll: true };
    const existing = getLocalTimers();
    const kept = [];
    let removed = 0;
    for (const t of existing) {
      const kindMatch = !req.kind || req.kind === 'any' || t.kind === req.kind;
      const timeMatch = !req.targetTime24h || t.time24h === req.targetTime24h;
      const labelMatch = !req.labelHint || String(t.label || '').toLowerCase().includes(String(req.labelHint).toLowerCase());
      if (req.wantsAll || (kindMatch && timeMatch && labelMatch)) {
        const handle = _armedTimerHandles.get(t.id);
        if (handle) { clearTimeout(handle); _armedTimerHandles.delete(t.id); }
        removed++;
      } else {
        kept.push(t);
      }
    }
    saveLocalTimers(kept);
    if (hasDeviceBridge()) {
      try { rawExec('stop_all', {}); } catch (_) {}
    }
    return { removed, remaining: kept.length };
  };

  window.ArixArmLocalTimer = function (timerPayload) {
    if (!timerPayload) return;
    let armedNatively = false;
    if (timerPayload.nativeClockAction && hasDeviceBridge()) {
      try {
        const normClock = normalizeActionObj(timerPayload.nativeClockAction);
        if (normClock) {
          const r = rawExec(normClock.action, normClock.params);
          if (r && r.ok) armedNatively = true;
        }
      } catch (_) {}
    }
    // Always arm native Android exact AlarmManager job so reminders/alarms fire AT THE EXACT TIME
    // even when the phone screen is off / in Doze mode (never waiting until screen turns on!)
    if (hasDeviceBridge() && timerPayload.triggerAtMs) {
      try {
        const dt = new Date(Number(timerPayload.triggerAtMs));
        if (!isNaN(dt.getTime())) {
          const hh = String(dt.getHours()).padStart(2, '0');
          const mm = String(dt.getMinutes()).padStart(2, '0');
          const time24h = timerPayload.time24h || `${hh}:${mm}`;
          const kind = String(timerPayload.kind || 'reminder').toLowerCase();
          const label = String(timerPayload.label || 'Reminder').trim();
          const speakText = `${kind === 'alarm' ? 'Alarm' : (kind === 'timer' ? 'Timer' : 'Reminder')}: ${label}`;
          const jobRes = rawExec('schedule_job', {
            time24h,
            triggerAtMs: Number(timerPayload.triggerAtMs),
            jobType: kind === 'alarm' ? 'ALARM' : (kind === 'timer' ? 'TIMER' : 'REMINDER'),
            brief: speakText,
            label,
            exactAlarm: true,
            allowWhileIdle: true,
            wakeScreenOverLock: true,
            speakAloud: true
          });
          if (jobRes && jobRes.ok) armedNatively = true;
          // Also arm native clock alarm for reminders/alarms if not already armed by nativeClockAction
          if (!timerPayload.nativeClockAction && (kind === 'reminder' || kind === 'alarm')) {
            const delayMs = Number(timerPayload.triggerAtMs) - Date.now();
            if (delayMs > 15000 && delayMs <= 24 * 3600 * 1000) {
              rawExec('set_alarm', { hour: dt.getHours(), minute: dt.getMinutes(), message: label, skipUi: true });
            }
          }
        }
      } catch (_) {}
    }
    if (!timerPayload.id || !timerPayload.triggerAtMs) return;
    const savedPayload = Object.assign({}, timerPayload, { nativeArmed: armedNatively });
    const list = getLocalTimers().filter((x) => x.id !== savedPayload.id && x.triggerAtMs > Date.now() - 5000);
    list.push(savedPayload);
    saveLocalTimers(list);
    scheduleSingleLocalTimer(savedPayload);
  };
  // Re-arm any saved timers on load
  getLocalTimers().filter((x) => x && x.triggerAtMs > Date.now() - 3000).forEach(scheduleSingleLocalTimer);

  window.ArixWakeScheduler = function (delayMs = 1500) {
    _lastActiveWorkflowCount = Math.max(1, _lastActiveWorkflowCount);
    scheduleAdaptiveHeartbeat(delayMs);
  };

  window.ArixShareArtifactOnWhatsApp = async function ({
    kind = 'pdf',
    title = 'Arix Klyq Document',
    filename = '',
    markdown = '',
    sources = [],
    deck = null,
    contact = ''
  } = {}) {
    const pubResp = await origFetch('/api/pilot', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'publish_artifact',
        kind,
        title,
        filename,
        markdown,
        sources,
        deck
      })
    });
    const pubData = await pubResp.json().catch(() => null);
    if (!pubResp.ok || !pubData || !pubData.ok) {
      throw new Error((pubData && pubData.error) || 'Could not prepare shareable file.');
    }

    const finalFilename = pubData.filename || filename || (kind === 'pptx' ? 'Arix_Klyq_Deck.pptx' : 'Arix_Klyq_Report.pdf');
    const dlUrl = pubData.downloadUrl || '';
    const customMsg = String(arguments[0]?.customMessage || '').trim();
    const shareMsg = customMsg ? `${customMsg}\n${dlUrl}` : `${finalFilename}\n${dlUrl}`;

    // Path A: Android APK with contact specified -> send cleanly on WhatsApp
    // For PPTX: NEVER pass filePath (APK save_file is text-only and causes "not a document" on WhatsApp); send direct .pptx download link!
    if (hasDeviceBridge() && contact && contact.trim()) {
      const resolvedContact = resolveFuzzyContact(contact.trim());
      const screenIsOff = typeof document !== 'undefined' && Boolean(document.hidden);
      let savedPath = '';
      if (kind === 'pdf' && !screenIsOff) {
        const pdfStr = buildQuickAsciiPdf(title || finalFilename, markdown || title);
        const saved = await saveDocumentSafelyOnApk(finalFilename, pdfStr, markdown || title);
        if (saved.ok && saved.path && /\.(pdf|txt)$/i.test(saved.path) && !DOUBLE_EXT_RE.test(saved.path)) {
          savedPath = saved.path;
        }
      }
      const waParams = { contact: resolvedContact, message: shareMsg };
      if (savedPath) waParams.filePath = savedPath;
      let out = rawExec('whatsapp_send', waParams);
      if ((!out || !out.ok) && waParams.filePath) {
        out = rawExec('whatsapp_send', { contact: resolvedContact, message: shareMsg });
      }
      if (out && out.ok) {
        showLiveToast(`✓ Shared ${finalFilename} to ${resolvedContact} on WhatsApp`);
        return { ok: true, mode: 'apk', contact: resolvedContact, filename: finalFilename, downloadUrl: dlUrl };
      }
      // Fallback: open WhatsApp share intent link
    }

    // Path B: Web Share API with actual real .pdf / .pptx file (Android Chrome / iOS / PWA)
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && dlUrl) {
      try {
        const fileRes = await origFetch(dlUrl);
        if (fileRes.ok) {
          const blob = await fileRes.blob();
          const fileObj = new File([blob], finalFilename, { type: pubData.mimeType || blob.type });
          if (navigator.canShare && navigator.canShare({ files: [fileObj] })) {
            await navigator.share({ title: title || finalFilename, text: shareMsg, files: [fileObj] });
            return { ok: true, mode: 'web_share_file', filename: finalFilename, downloadUrl: dlUrl };
          }
        }
      } catch (shareErr) {
        if (shareErr && shareErr.name === 'AbortError') return { ok: false, cancelled: true };
      }
    }

    // Path C: Direct WhatsApp link with instant 1-tap PDF/PPTX download URL
    const waUrl = `https://wa.me/?text=${encodeURIComponent(shareMsg)}`;
    window.open(waUrl, '_blank', 'noopener');
    return { ok: true, mode: 'wa_link', filename: finalFilename, downloadUrl: dlUrl };
  };

  function flushPendingUnlockQueue() {
    if (!hasDeviceBridge()) return;
    try {
      const q = JSON.parse(localStorage.getItem('arix_pending_unlock_queue') || '[]');
      if (!Array.isArray(q) || !q.length) return;
      localStorage.setItem('arix_pending_unlock_queue', '[]');
      for (const item of q) {
        if (Date.now() - (item.queuedAt || 0) > 12 * 60 * 60 * 1000) continue;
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
  scheduleAdaptiveHeartbeat(3000);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onReady);
  else onReady();
})();
