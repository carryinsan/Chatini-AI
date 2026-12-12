/**
 * Arix Klyq OTA Device Bridge v2.1 (Server-Driven on Vercel)
 * Loaded by both app.html (Normal Chat) and pilot.html (Arix Pilot).
 *
 * - Detects Android APK native bridge (window.ArixDevice) without requiring APK rebuilds.
 * - Injects compact, token-efficient live permission status into /api/chat1 & /api/pilot.
 * - Executes <arix_action>{...}</arix_action> tags emitted by AI on the Android device.
 * - Directly triggers Arix Pilot (#pilot-input / #pilot-send-btn / handleSubmit) or
 *   Normal Chat (#chat-input / #send-btn) when woken by "Hey Arix".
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
        'margin:8px 0;padding:8px 12px;border-radius:10px;font-size:12px;font-weight:600;line-height:1.4;' +
        (resultObj.ok
          ? 'background:rgba(16,185,129,0.14);border:1px solid rgba(16,185,129,0.45);color:#10b981;'
          : 'background:rgba(239,68,68,0.14);border:1px solid rgba(239,68,68,0.45);color:#ef4444;');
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
      const val = textNode.nodeValue;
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

  let scanTimer = null;
  function scheduleScan() {
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(scanDomForActions, 220);
  }

  // 3. Hands-Free Wake Command Runner (Exact selectors for pilot.html & app.html)
  window.ArixKlyqRunCommand = function (commandText) {
    const cmd = String(commandText || '').trim();
    if (!cmd) return false;

    // Priority 1: Arix Pilot (#pilot-input + handleSubmit / #pilot-send-btn)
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
      }, 150);
      return true;
    }

    // Priority 2: Normal Chat (#chat-input + #send-btn)
    const chatInput = document.getElementById('chat-input');
    if (chatInput) {
      chatInput.focus();
      chatInput.value = cmd;
      chatInput.dispatchEvent(new Event('input', { bubbles: true }));
      setTimeout(() => {
        const sendBtn = document.getElementById('send-btn');
        if (sendBtn) sendBtn.click();
      }, 150);
      return true;
    }

    return false;
  };

  // 4. Clean "Arix" branding in APK wake mode + auto-submit URL command
  function onReady() {
    if (document.body) {
      const observer = new MutationObserver(scheduleScan);
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    }

    const params = new URLSearchParams(window.location.search);
    if (isApk() || params.get('klyq') === '1') {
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
