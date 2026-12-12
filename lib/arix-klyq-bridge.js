/**
 * Arix Klyq OTA Device Bridge (Server-Driven on Vercel)
 * Loaded by both app.html (Normal Chat) and pilot.html (Arix Pilot).
 *
 * - Automatically detects Android APK native bridge (window.ArixDevice).
 * - Injects compact, token-efficient live permission status into /api/chat1 & /api/pilot.
 * - Executes <arix_action>{...}</arix_action> tags emitted by AI on the Android device.
 * - Handles hands-free "Hey Arix" wake auto-submission in Arix Pilot.
 * - Future device workflows & prompt rules update automatically via Vercel push (no APK rebuild).
 */
(function () {
  if (typeof window === 'undefined' || window.__ARIX_KLYQ_BRIDGE_LOADED__) return;
  window.__ARIX_KLYQ_BRIDGE_LOADED__ = true;

  const isApk = () => !!(window.ArixDevice && typeof window.ArixDevice.executeAction === 'function');

  function getCompactCapabilities() {
    if (!isApk()) return null;
    try {
      const raw = window.ArixDevice.getDeviceCapabilitiesJson();
      return JSON.parse(raw);
    } catch {
      return { online: true, perms: {} };
    }
  }

  // 1. Transparently attach live device capabilities to /api/chat1 and /api/pilot
  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    try {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      if (isApk() && init && typeof init.body === 'string' && (url.includes('/api/chat1') || url.includes('/api/pilot'))) {
        const caps = getCompactCapabilities();
        if (caps) {
          const parsed = JSON.parse(init.body);
          parsed.deviceCapabilities = caps;
          init = Object.assign({}, init, { body: JSON.stringify(parsed) });
        }
      }
    } catch (_) {}
    return origFetch(input, init);
  };

  // 2. Execute <arix_action>{"action":"...","params":{...}}</arix_action> tags
  const executedKeys = new Set();

  function runActionJson(rawJson, hostEl) {
    const key = rawJson.trim();
    if (!key || executedKeys.has(key)) return;
    executedKeys.add(key);

    if (!isApk()) return;
    let resultObj = { ok: false, message: 'Device bridge unavailable' };
    try {
      const resStr = window.ArixDevice.executeAction(key);
      resultObj = JSON.parse(resStr);
    } catch (err) {
      resultObj = { ok: false, message: String(err && err.message ? err.message : err) };
    }

    if (hostEl) {
      const badge = document.createElement('div');
      badge.className = 'arix-device-exec-badge';
      badge.style.cssText =
        'margin:8px 0;padding:8px 12px;border-radius:10px;font-size:12px;font-weight:600;' +
        (resultObj.ok
          ? 'background:rgba(16,185,129,0.14);border:1px solid rgba(16,185,129,0.45);color:#34d399;'
          : 'background:rgba(239,68,68,0.14);border:1px solid rgba(239,68,68,0.45);color:#f87171;');
      const actionName = (() => {
        try { return JSON.parse(key).action || 'device_action'; } catch { return 'device_action'; }
      })();
      badge.textContent = (resultObj.ok ? '✓ Arix Device: ' : '⚠ Arix Device: ') + actionName + ' — ' + (resultObj.message || 'Done');
      hostEl.appendChild(badge);
    }
  }

  function scanDomForActions() {
    if (!isApk()) return;
    const regex = /<arix_action>([\s\S]*?)<\/arix_action>/gi;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let n;
    while ((n = walker.nextNode())) {
      if (n.nodeValue && n.nodeValue.includes('<arix_action>')) {
        nodes.push(n);
      }
    }
    for (const textNode of nodes) {
      const parent = textNode.parentElement;
      if (!parent || parent.tagName === 'SCRIPT' || parent.tagName === 'TEXTAREA' || parent.tagName === 'CODE') continue;
      let val = textNode.nodeValue;
      let match;
      let changed = false;
      while ((match = regex.exec(val)) !== null) {
        runActionJson(match[1], parent);
        changed = true;
      }
      if (changed) {
        textNode.nodeValue = val.replace(regex, '').trim();
      }
    }
  }

  // Observe chat / pilot responses as they stream in
  let scanTimer = null;
  function scheduleScan() {
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(scanDomForActions, 250);
  }

  // 3. Expose global helper for Android APK to trigger hands-free commands directly in Arix Pilot
  window.ArixKlyqRunCommand = function (commandText) {
    const cmd = String(commandText || '').trim();
    if (!cmd) return false;
    const input =
      document.querySelector('#goalInput, #pilotInput, #chatInput, textarea[placeholder], textarea');
    if (!input) return false;
    input.focus();
    input.value = cmd;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    setTimeout(() => {
      const sendBtn =
        document.querySelector('#sendBtn, #pilotSendBtn, #runBtn, button[type="submit"], button[aria-label*="Send" i]');
      if (sendBtn && !sendBtn.disabled) {
        sendBtn.click();
      } else {
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
      }
    }, 180);
    return true;
  };

  // 4. Clean "Arix" branding when running in APK wake mode + auto-submit URL command
  function onReady() {
    const observer = new MutationObserver(scheduleScan);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });

    const params = new URLSearchParams(window.location.search);
    if (isApk() || params.get('klyq') === '1') {
      document.title = 'Arix';
      document.querySelectorAll('.brand-title').forEach((el) => { el.textContent = 'Arix'; });
    }
    const wakeCmd = params.get('cmd');
    if (wakeCmd) {
      setTimeout(() => window.ArixKlyqRunCommand(wakeCmd), 600);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onReady);
  } else {
    onReady();
  }
})();
