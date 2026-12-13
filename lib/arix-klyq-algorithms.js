/**
 * Arix Klyq — 24-Algorithm Deterministic Engine (lib/arix-klyq-algorithms.js)
 * Works in both Browser (window.ArixKlyqAlgorithms) and Node.js (module.exports).
 */
(function (root) {
  'use strict';

  const PERM_STORAGE_KEY = 'arix_klyq_perm_overrides_v1';
  const MIC_MODE_KEY = 'arix_klyq_mic_mode_v1';
  const WA_QUEUE_KEY = 'arix_klyq_wa_approvals_v1';
  const PERM_RULES_KEY = 'arix_klyq_permanent_rules_v1';
  const IDB_NAME = 'ArixKlyqPermanentVault';
  const IDB_STORE = 'rules';

  // Full 18-Permission Registry (Android APK + Web capabilities)
  const PERMISSION_REGISTRY = [
    { id: 'microphone', label: 'Microphone', android: 'RECORD_AUDIO', desc: 'Voice commands, Always-On / Hey Arix listening, and voice calls.', defaultGranted: true },
    { id: 'phone_calls', label: 'Phone Calls & Call Log', android: 'CALL_PHONE, READ_PHONE_STATE, ANSWER_PHONE_CALLS, READ_CALL_LOG', desc: 'Dialing, answering/ending calls when instructed, and reading call history.', defaultGranted: true },
    { id: 'contacts', label: 'Contacts', android: 'READ_CONTACTS', desc: 'Resolving contact names and phone numbers.', defaultGranted: true },
    { id: 'sms', label: 'SMS Messages', android: 'SEND_SMS, READ_SMS', desc: 'Reading and sending text messages.', defaultGranted: true },
    { id: 'camera_flash', label: 'Camera & Flashlight', android: 'CAMERA', desc: 'Toggling flashlight and taking photos.', defaultGranted: true },
    { id: 'location', label: 'Location', android: 'ACCESS_FINE_LOCATION', desc: 'Location-aware reminders and sharing location.', defaultGranted: true },
    { id: 'calendar', label: 'Calendar', android: 'READ_CALENDAR, WRITE_CALENDAR', desc: 'Reading and creating calendar events.', defaultGranted: true },
    { id: 'bluetooth', label: 'Bluetooth', android: 'BLUETOOTH_CONNECT, BLUETOOTH_SCAN', desc: 'Viewing and managing Bluetooth devices.', defaultGranted: true },
    { id: 'notifications', label: 'Notifications', android: 'POST_NOTIFICATIONS', desc: 'Showing task completion alerts and call notifications.', defaultGranted: true },
    { id: 'all_files', label: 'All Files Access', android: 'MANAGE_EXTERNAL_STORAGE', desc: 'Searching phone files and saving PDF, PPTX, or ZIP files.', defaultGranted: true },
    { id: 'overlay', label: 'Display Over Other Apps', android: 'SYSTEM_ALERT_WINDOW', desc: 'Waking visibly over the lock screen when a task or call finishes.', defaultGranted: true },
    { id: 'system_settings', label: 'Modify System Settings', android: 'WRITE_SETTINGS', desc: 'Adjusting screen brightness and device controls.', defaultGranted: true },
    { id: 'dnd', label: 'Do Not Disturb', android: 'ACCESS_NOTIFICATION_POLICY', desc: 'Toggling Focus / Do Not Disturb mode.', defaultGranted: true },
    { id: 'exact_alarms', label: 'Exact Alarms', android: 'SCHEDULE_EXACT_ALARM', desc: 'Firing alarms, timers, and recurring tasks on time.', defaultGranted: true },
    { id: 'battery', label: 'Unrestricted Battery', android: 'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS', desc: 'Keeping background listeners and recurring rules alive when screen is off.', defaultGranted: true },
    { id: 'notification_bridge', label: 'Notification Bridge', android: 'BIND_NOTIFICATION_LISTENER_SERVICE', desc: 'Reading incoming WhatsApp and SMS notifications.', defaultGranted: true },
    { id: 'accessibility', label: 'Accessibility Control', android: 'BIND_ACCESSIBILITY_SERVICE', desc: 'Hands-free screen automation (only when explicitly instructed).', defaultGranted: true },
    { id: 'default_assistant', label: 'Default Digital Assistant', android: 'BIND_VOICE_INTERACTION', desc: 'System-level voice assistant integration.', defaultGranted: true }
  ];

  // Action -> required permission ID mapping
  const ACTION_PERMISSION_MAP = {
    autonomous_call: 'phone_calls',
    call_sim: 'phone_calls',
    answer_call: 'phone_calls',
    pick_call: 'phone_calls',
    accept_call: 'phone_calls',
    decline_call: 'phone_calls',
    reject_call: 'phone_calls',
    end_call: 'phone_calls',
    hangup_call: 'phone_calls',
    read_call_log: 'phone_calls',
    get_missed_calls: 'phone_calls',
    read_contacts: 'contacts',
    send_sms: 'sms',
    read_sms: 'sms',
    toggle_flashlight: 'camera_flash',
    take_photo: 'camera_flash',
    get_location: 'location',
    read_calendar: 'calendar',
    add_calendar_event: 'calendar',
    get_bluetooth_devices: 'bluetooth',
    open_bluetooth_settings: 'bluetooth',
    notify: 'notifications',
    read_notifications: 'notification_bridge',
    search_file: 'all_files',
    read_file: 'all_files',
    save_file: 'all_files',
    set_brightness: 'system_settings',
    set_dnd: 'dnd',
    set_alarm: 'exact_alarms',
    set_timer: 'exact_alarms',
    schedule_job: 'exact_alarms',
    whatsapp_send: 'accessibility',
    screen_click_text: 'accessibility',
    read_screen: 'accessibility',
    screen_back: 'accessibility',
    screen_home: 'accessibility',
    screen_recents: 'accessibility',
    screen_screenshot: 'accessibility',
    screen_lock: 'accessibility'
  };

  function safeJson(str, fb) {
    try { return JSON.parse(str); } catch { return fb; }
  }

  function hasStorage() {
    try { return typeof localStorage !== 'undefined'; } catch { return false; }
  }

  // =========================================================================
  // ALGORITHM A1: Compound-Intent Guard (Strictly separates simple algorithmic
  // commands from multi-step tasks that MUST go to full AI!)
  // =========================================================================
  function detectCompoundAction(prompt) {
    const s = String(prompt || '').trim();
    if (!s) return false;
    const low = s.toLowerCase();
    // Explicit multi-step connectors or follow-up actions after opening an app
    if (/\b(and\s+then|then\s+(?:search|find|play|send|open|click|tap|type|message|call|download|check|read|watch|book|order|scroll|select|choose|write|reply)|after\s+that|followed\s+by)\b/.test(low)) {
      return true;
    }
    if (/\b(?:open|launch|start)\s+[a-z0-9\s]{1,28}\s+(?:and|&|to)\s+(?:search|find|play|send|message|call|download|watch|look\s+for|check|read|type|write|post|upload|share|book|order|compare|summarize|ask)\b/.test(low)) {
      return true;
    }
    if (/\b(if\s+.+\s+then|whenever|every\s+day|every\s+week|recurring|summarize|explain|compare|research|build|create|write\s+a|make\s+a\s+(?:pdf|ppt|presentation|report|code|zip|website|app))\b/.test(low)) {
      return true;
    }
    // Long multi-clause sentences (>11 words) should go to AI
    if (low.split(/\s+/).filter(Boolean).length > 11) return true;
    return false;
  }

  // =========================================================================
  // ALGORITHM A2: Deterministic App & URL Launcher (Zero-AI instant routing)
  // =========================================================================
  const APP_CATALOG = {
    google: { name: 'Google', pkg: 'com.google.android.googlequicksearchbox', url: 'https://www.google.com' },
    chrome: { name: 'Chrome', pkg: 'com.android.chrome', url: 'https://www.google.com' },
    youtube: { name: 'YouTube', pkg: 'com.google.android.youtube', url: 'https://www.youtube.com' },
    whatsapp: { name: 'WhatsApp', pkg: 'com.whatsapp', url: 'https://web.whatsapp.com' },
    gmail: { name: 'Gmail', pkg: 'com.google.android.gm', url: 'https://mail.google.com' },
    maps: { name: 'Google Maps', pkg: 'com.google.android.apps.maps', url: 'https://maps.google.com' },
    'google maps': { name: 'Google Maps', pkg: 'com.google.android.apps.maps', url: 'https://maps.google.com' },
    instagram: { name: 'Instagram', pkg: 'com.instagram.android', url: 'https://www.instagram.com' },
    spotify: { name: 'Spotify', pkg: 'com.spotify.music', url: 'https://open.spotify.com' },
    telegram: { name: 'Telegram', pkg: 'org.telegram.messenger', url: 'https://web.telegram.org' },
    camera: { name: 'Camera', pkg: 'android.media.action.STILL_IMAGE_CAMERA', url: '' },
    settings: { name: 'Settings', pkg: 'com.android.settings', url: '' },
    calculator: { name: 'Calculator', pkg: 'com.google.android.calculator', url: '' },
    calendar: { name: 'Calendar', pkg: 'com.google.android.calendar', url: 'https://calendar.google.com' },
    clock: { name: 'Clock', pkg: 'com.google.android.deskclock', url: '' },
    contacts: { name: 'Contacts', pkg: 'com.google.android.contacts', url: '' },
    messages: { name: 'Messages', pkg: 'com.google.android.apps.messaging', url: '' },
    phone: { name: 'Phone', pkg: 'com.google.android.dialer', url: '' },
    playstore: { name: 'Play Store', pkg: 'com.android.vending', url: 'https://play.google.com' },
    'play store': { name: 'Play Store', pkg: 'com.android.vending', url: 'https://play.google.com' },
    drive: { name: 'Google Drive', pkg: 'com.google.android.apps.docs', url: 'https://drive.google.com' },
    'google drive': { name: 'Google Drive', pkg: 'com.google.android.apps.docs', url: 'https://drive.google.com' },
    photos: { name: 'Google Photos', pkg: 'com.google.android.apps.photos', url: 'https://photos.google.com' },
    files: { name: 'Files', pkg: 'com.google.android.apps.nbu.files', url: '' },
    github: { name: 'GitHub', pkg: 'com.github.android', url: 'https://github.com' },
    x: { name: 'X', pkg: 'com.twitter.android', url: 'https://x.com' },
    twitter: { name: 'X', pkg: 'com.twitter.android', url: 'https://x.com' },
    linkedin: { name: 'LinkedIn', pkg: 'com.linkedin.android', url: 'https://www.linkedin.com' },
    amazon: { name: 'Amazon', pkg: 'in.amazon.mShop.android.shopping', url: 'https://www.amazon.in' },
    flipkart: { name: 'Flipkart', pkg: 'com.flipkart.android', url: 'https://www.flipkart.com' },
    paytm: { name: 'Paytm', pkg: 'net.one97.paytm', url: 'https://paytm.com' },
    gpay: { name: 'Google Pay', pkg: 'com.google.android.apps.nbu.paisa.user', url: '' },
    'google pay': { name: 'Google Pay', pkg: 'com.google.android.apps.nbu.paisa.user', url: '' },
    phonepe: { name: 'PhonePe', pkg: 'com.phonepe.app', url: '' },
    netflix: { name: 'Netflix', pkg: 'com.netflix.mediaclient', url: 'https://www.netflix.com' },
    hotstar: { name: 'JioHotstar', pkg: 'in.startv.hotstar', url: 'https://www.hotstar.com' },
    uber: { name: 'Uber', pkg: 'com.ubercab', url: 'https://m.uber.com' },
    zomato: { name: 'Zomato', pkg: 'com.application.zomato', url: 'https://www.zomato.com' },
    swiggy: { name: 'Swiggy', pkg: 'in.swiggy.android', url: 'https://www.swiggy.com' },
    arixchat: { name: 'ArixChat', pkg: '', url: './arixchat.html', internal: 'arixchat' }
  };

  function matchDirectAppLaunch(prompt) {
    if (detectCompoundAction(prompt)) return null; // Multi-step MUST go to AI!
    const clean = String(prompt || '').trim().replace(/[.!?]+$/g, '').trim();
    const m = clean.match(/^(?:please\s+)?(?:open|launch|start|go\s+to|खोलो|खोलें|ખોલો)\s+(?:the\s+)?(?:app\s+)?([a-zA-Z0-9\s._-]{1,30})(?:\s+app)?$/i);
    if (!m) return null;
    const rawTarget = m[1].trim().toLowerCase();
    // Never intercept "open arixchat" if user wants internal drawer — handle cleanly
    const entry = APP_CATALOG[rawTarget];
    if (entry) {
      return { algorithmic: true, algorithm: 'A2:matchDirectAppLaunch', action: 'open_app', appName: entry.name, pkg: entry.pkg, url: entry.url, internal: entry.internal || '' };
    }
    // Generic single-word app name (e.g. "open Notion", "open Snapchat")
    if (/^[a-z0-9]{2,22}$/i.test(rawTarget) && !/^(this|that|it|file|pdf|photo|video|link|chat|call|alarm|timer|reminder)$/.test(rawTarget)) {
      const cap = rawTarget.charAt(0).toUpperCase() + rawTarget.slice(1);
      return { algorithmic: true, algorithm: 'A2:matchDirectAppLaunch', action: 'open_app', appName: cap, pkg: '', url: '' };
    }
    return null;
  }

  // =========================================================================
  // ALGORITHM A3: Direct Hardware Toggle Engine (Zero-AI deterministic controls)
  // =========================================================================
  function matchDirectHardwareToggle(prompt) {
    if (detectCompoundAction(prompt)) return null;
    const low = String(prompt || '').trim().toLowerCase().replace(/[.!?]+$/g, '');
    if (/^(?:please\s+)?(?:turn|switch)\s+(on|off)\s+(?:the\s+)?(?:flash\s*light|torch)$/.test(low) || /^(?:flash\s*light|torch)\s+(on|off)$/.test(low)) {
      const on = /\bon\b/.test(low);
      return { algorithmic: true, algorithm: 'A3:matchDirectHardwareToggle', action: 'toggle_flashlight', params: { enabled: on }, label: `Flashlight ${on ? 'ON' : 'OFF'}` };
    }
    if (/^(?:please\s+)?(?:turn|switch)\s+(on|off)\s+(?:the\s+)?(?:dnd|do\s+not\s+disturb|focus\s+mode)$/.test(low)) {
      const on = /\bon\b/.test(low);
      return { algorithmic: true, algorithm: 'A3:matchDirectHardwareToggle', action: 'set_dnd', params: { enabled: on }, label: `Do Not Disturb ${on ? 'ON' : 'OFF'}` };
    }
    if (/^(?:please\s+)?(?:mute|silent|silence)\s+(?:the\s+)?phone$/.test(low) || /^(?:put|set)\s+(?:phone\s+)?(?:on|to)\s+(silent|vibrate|normal)$/.test(low)) {
      const mode = /vibrate/.test(low) ? 'vibrate' : (/normal/.test(low) ? 'normal' : 'silent');
      return { algorithmic: true, algorithm: 'A3:matchDirectHardwareToggle', action: 'set_ringer_mode', params: { mode }, label: `Ringer mode: ${mode}` };
    }
    const brM = low.match(/^(?:please\s+)?(?:set\s+)?brightness\s+(?:to\s+)?(\d{1,3})\s*%?$/);
    if (brM) {
      const level = Math.max(0, Math.min(100, Number(brM[1])));
      return { algorithmic: true, algorithm: 'A3:matchDirectHardwareToggle', action: 'set_brightness', params: { level }, label: `Brightness set to ${level}%` };
    }
    const volM = low.match(/^(?:please\s+)?(?:set\s+)?(?:(media|ring|alarm|call|notification)\s+)?volume\s+(?:to\s+)?(\d{1,3})\s*%?$/);
    if (volM) {
      const level = Math.max(0, Math.min(100, Number(volM[2])));
      const stream = volM[1] || 'media';
      return { algorithmic: true, algorithm: 'A3:matchDirectHardwareToggle', action: 'set_volume', params: { level, stream }, label: `${stream} volume set to ${level}%` };
    }
    if (/^(?:check\s+)?(?:my\s+)?(?:battery|battery\s+level|battery\s+status)$/.test(low)) {
      return { algorithmic: true, algorithm: 'A3:matchDirectHardwareToggle', action: 'get_battery', params: {}, label: 'Checked battery status' };
    }
    if (/^(?:open\s+)?bluetooth\s+settings$/.test(low)) {
      return { algorithmic: true, algorithm: 'A3:matchDirectHardwareToggle', action: 'open_bluetooth_settings', params: {}, label: 'Opened Bluetooth settings' };
    }
    return null;
  }

  // =========================================================================
  // ALGORITHM A4: Strict Permission Capability Gate & Live Manifest
  // =========================================================================
  function getPermissionOverrides() {
    if (!hasStorage()) return {};
    return safeJson(localStorage.getItem(PERM_STORAGE_KEY) || '{}', {});
  }

  function getPermissionsManifest() {
    const overrides = getPermissionOverrides();
    const micMode = getMicMode();
    return PERMISSION_REGISTRY.map((p) => {
      let granted = typeof overrides[p.id] === 'boolean' ? overrides[p.id] : p.defaultGranted;
      if (p.id === 'microphone' && micMode === 'off') granted = false;
      return { ...p, granted };
    });
  }

  function setPermissionGrant(permId, granted) {
    const overrides = getPermissionOverrides();
    overrides[permId] = Boolean(granted);
    if (hasStorage()) {
      try { localStorage.setItem(PERM_STORAGE_KEY, JSON.stringify(overrides)); } catch (_) {}
    }
    if (permId === 'microphone') {
      if (!granted) setMicMode('off');
      else if (getMicMode() === 'off') setMicMode('wake_word');
    }
    // Also notify native Android bridge if present
    try {
      if (typeof window !== 'undefined' && window.ArixDevice && typeof window.ArixDevice.executeAction === 'function') {
        if (granted) {
          window.ArixDevice.executeAction(JSON.stringify({ action: 'request_permission', params: { permission: permId } }));
        }
      }
    } catch (_) {}
    return getPermissionsManifest();
  }

  function enforcePermissionGate(actionName) {
    const reqPerm = ACTION_PERMISSION_MAP[String(actionName || '').trim()];
    if (!reqPerm) return { allowed: true, permissionId: null };
    const manifest = getPermissionsManifest();
    const entry = manifest.find((p) => p.id === reqPerm);
    if (!entry || entry.granted) return { allowed: true, permissionId: reqPerm };
    return {
      allowed: false,
      permissionId: reqPerm,
      reason: `Permission "${entry.label}" is currently revoked in Settings -> Arix Klyq. Grant it to use ${actionName}.`
    };
  }

  function getCapabilitiesSummaryForAI() {
    const manifest = getPermissionsManifest();
    const allowed = manifest.filter((p) => p.granted).map((p) => p.id);
    const revoked = manifest.filter((p) => !p.granted).map((p) => p.id);
    return { allowed, revoked, micMode: getMicMode() };
  }

  // =========================================================================
  // ALGORITHM A5: Zero-Interference Call Guard (NEVER picks/cuts/declines random calls)
  // =========================================================================
  function verifyCallActionAuthorization(actionName, { explicitUserCommand = false, matchedRule = null, autoAnswerExplicit = false } = {}) {
    const act = String(actionName || '').toLowerCase();
    const callActs = new Set(['answer_call', 'pick_call', 'accept_call', 'decline_call', 'reject_call', 'end_call', 'hangup_call', 'autonomous_call', 'call_sim']);
    if (!callActs.has(act)) return { allowed: true };
    const perm = enforcePermissionGate(act);
    if (!perm.allowed) return perm;
    if (explicitUserCommand || Boolean(matchedRule) || (act === 'answer_call' && autoAnswerExplicit)) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: 'Blocked unrequested call action: Arix never picks up, declines, or cuts calls unless explicitly instructed or matched by a saved rule.'
    };
  }

  // =========================================================================
  // ALGORITHM A6: WhatsApp Human-in-the-Loop Approval Gate (with Screen-Off Voice Alert)
  // =========================================================================
  function listPendingWhatsAppApprovals() {
    if (!hasStorage()) return [];
    const arr = safeJson(localStorage.getItem(WA_QUEUE_KEY) || '[]', []);
    return Array.isArray(arr) ? arr : [];
  }

  function savePendingWhatsAppApprovals(list) {
    if (!hasStorage()) return;
    try { localStorage.setItem(WA_QUEUE_KEY, JSON.stringify((list || []).slice(0, 25))); } catch (_) {}
  }

  function queueWhatsAppForApproval({ contact, message, note, attachmentName, attachmentPath, attachmentMime, attachmentUrl }) {
    const item = {
      id: 'wa_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      contact: String(contact || '').trim(),
      note: String(note || message || '').trim(),
      attachmentName: String(attachmentName || '').trim(),
      attachmentPath: String(attachmentPath || '').trim(),
      attachmentMime: String(attachmentMime || '').trim(),
      attachmentUrl: String(attachmentUrl || '').trim(),
      createdAt: Date.now(),
      status: 'pending'
    };
    const list = listPendingWhatsAppApprovals();
    list.unshift(item);
    savePendingWhatsAppApprovals(list);

    // Speak aloud EVEN when phone screen is off so user knows to turn on phone, review, and approve!
    const spokenAlert = item.attachmentName
      ? `Your task is done. The file ${item.attachmentName} for ${item.contact || 'WhatsApp'} is ready. Please turn on your phone, review it, and tap Approve to send.`
      : `Your task is done. Your WhatsApp message for ${item.contact || 'your contact'} is ready. Please turn on your phone, review it, and tap Approve to send.`;
    try {
      if (typeof window !== 'undefined') {
        if (window.ArixDevice && typeof window.ArixDevice.executeAction === 'function') {
          window.ArixDevice.executeAction(JSON.stringify({ action: 'notify', params: { title: 'Review & Approve WhatsApp', body: spokenAlert } }));
          window.ArixDevice.executeAction(JSON.stringify({ action: 'speak', params: { text: spokenAlert, wakeScreen: true } }));
        } else if (typeof window.speechSynthesis !== 'undefined') {
          const u = new SpeechSynthesisUtterance(spokenAlert);
          u.rate = 1.0;
          window.speechSynthesis.speak(u);
        }
        if (typeof window.ArixRenderWhatsAppApprovalModal === 'function') {
          window.ArixRenderWhatsAppApprovalModal(item);
        }
      }
    } catch (_) {}
    return item;
  }

  function resolveWhatsAppApproval(id, approved, editedNote) {
    const list = listPendingWhatsAppApprovals();
    const idx = list.findIndex((x) => x.id === id);
    if (idx === -1) return null;
    const item = list[idx];
    if (typeof editedNote === 'string') item.note = editedNote.trim();
    item.status = approved ? 'approved' : 'rejected';
    list.splice(idx, 1);
    savePendingWhatsAppApprovals(list);
    return item;
  }

  // =========================================================================
  // ALGORITHM A7: Permanent Rule & Recurrence Engine (Zero-Expiry: 1 Day to 1+ Year)
  // =========================================================================
  function openRulesIdb() {
    return new Promise((resolve) => {
      if (typeof indexedDB === 'undefined') { resolve(null); return; }
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch { resolve(null); }
    });
  }

  function loadPermanentRules() {
    if (!hasStorage()) return [];
    const arr = safeJson(localStorage.getItem(PERM_RULES_KEY) || '[]', []);
    return Array.isArray(arr) ? arr : [];
  }

  function savePermanentRule(rule) {
    const clean = {
      id: rule.id || ('rule_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
      triggerType: rule.triggerType || 'incoming_call', // 'incoming_call' | 'recurring_time'
      callerName: String(rule.callerName || '').trim(),
      callerPhone: canonicalizePhoneNumber(rule.callerPhone || ''),
      callerArixId: String(rule.callerArixId || '').trim().toUpperCase(),
      brief: String(rule.brief || '').trim(),
      questionsToAsk: Array.isArray(rule.questionsToAsk) ? rule.questionsToAsk : [],
      intentMode: rule.intentMode || classifyCallIntent(rule.brief || '', 'callee'),
      handoverToUser: Boolean(rule.handoverToUser),
      recurring: rule.recurring !== false, // Permanent by default!
      scheduleCron: String(rule.scheduleCron || '').trim(),
      active: rule.active !== false,
      createdAt: rule.createdAt || Date.now(),
      lastTriggeredAt: rule.lastTriggeredAt || 0,
      triggerCount: Number(rule.triggerCount || 0)
    };
    const list = loadPermanentRules().filter((r) => r.id !== clean.id);
    list.unshift(clean);
    if (hasStorage()) {
      try { localStorage.setItem(PERM_RULES_KEY, JSON.stringify(list)); } catch (_) {}
    }
    // Mirror to IndexedDB so rules survive even long periods (1 day to 1+ year)
    openRulesIdb().then((db) => {
      if (!db) return;
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(clean);
      } catch (_) {}
    });
    return clean;
  }

  function matchPermanentCallRule({ callerName = '', callerPhone = '', callerArixId = '' } = {}) {
    const rules = loadPermanentRules().filter((r) => r.active !== false && r.triggerType === 'incoming_call');
    const normPhone = canonicalizePhoneNumber(callerPhone);
    const normArix = String(callerArixId || '').trim().toUpperCase();
    const normName = String(callerName || '').trim().toLowerCase();

    for (const r of rules) {
      if (normArix && r.callerArixId && r.callerArixId === normArix) return r;
      if (normPhone && r.callerPhone && r.callerPhone === normPhone) return r;
      if (normName && r.callerName) {
        const rn = r.callerName.toLowerCase();
        if (normName === rn || normName.includes(rn) || rn.includes(normName) || levenshtein(normName, rn) <= 2) {
          return r;
        }
      }
    }
    return null;
  }

  // =========================================================================
  // ALGORITHM A8: Directed-Speech Intent Gatekeeper (12-Stage Bayesian Veto Ensemble)
  // Modes: 'always_on' | 'wake_word' | 'off'
  // Ultra-strict multi-signal ensemble designed to block bystander chatter,
  // TV/media audio, third-person stories, and fillers while reliably capturing
  // genuine statements directed at ArixAI / Arix Klyq.
  // =========================================================================
  function getMicMode() {
    if (!hasStorage()) return 'wake_word';
    const m = String(localStorage.getItem(MIC_MODE_KEY) || 'wake_word').trim();
    return ['always_on', 'wake_word', 'off'].includes(m) ? m : 'wake_word';
  }

  function setMicMode(mode) {
    const safe = ['always_on', 'wake_word', 'off'].includes(mode) ? mode : 'wake_word';
    if (hasStorage()) {
      try { localStorage.setItem(MIC_MODE_KEY, safe); } catch (_) {}
    }
    try {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('arix:mic-mode-changed', { detail: { mode: safe } }));
      }
    } catch (_) {}
    return safe;
  }

  const WAKE_WORD_RE = /^(?:hey|hi|hello|ok|okay|yo|listen|please|अरे|हे|सुनो|હે|સાંભળો)?\s*,?\s*(?:arix\s*klyq|arix\s*ai|arix|erix|ariks|arrix|klyq|एरिक्स|क्लिक|એરિક્સ|ક્લિક)(?=\s|[,:!?.\-]|$)[\s,:-]*/i;
  const WAKE_WORD_ANYWHERE_RE = /(?:^|[\s,:!?.\-])(?:hey\s+arix|ok\s+arix|okay\s+arix|arix\s*klyq|arix\s*ai|हे\s+एरिक्स|अरे\s+एरिक्स|હે\s+એરિક્સ)(?=\s|[,:!?.\-]|$)/i;

  // Stage 4: Human-Addressee Vocative Veto (talking to another person, NOT Arix)
  const HUMAN_VOCATIVE_RE = /\b(bro|bruh|dude|buddy|mate|man|guys|folks|everyone|mom|mum|mummy|mama|dad|papa|baba|bhai|bhaiya|bhaijaan|yaar|dost|beta|beti|didi|behen|ben|sir|ma'am|madam|uncle|aunty|auntie|bhabhi|chacha|nana|dada|darling|honey|sweetie)\b/i;
  const OTHER_NAME_GREETING_RE = /^(?:hey|hi|hello|yo|listen|oy|oye|arey|अरे|हे|હે)\s+([A-Z][a-z]{2,15})\b/;

  // Stage 5: Third-Person Narrative & Storytelling Veto
  const THIRD_PERSON_STORY_RE = /\b(i\s+told\s+(?:him|her|them)|(?:he|she|they)\s+(?:said|told|went|came|was|were|called|asked|gave|took)|we\s+(?:went|will\s+go|are\s+going|were\s+talking)|yesterday\s+(?:he|she|we|they)|usne\s+(?:bola|kaha|kiya)|maine\s+(?:usko|unhe)|hum\s+log|emne\s+kahyu|tene\s+kahyu)\b/i;

  // Stage 6: Media / TV / YouTube / Broadcast / Lyrics Veto
  const MEDIA_BROADCAST_RE = /\b(subscribe\s+to\s+(?:my|our|the)\s+channel|welcome\s+back\s+guys|in\s+today'?s\s+video|like\s+and\s+share|hit\s+the\s+bell\s+icon|breaking\s+news|stay\s+tuned|sponsored\s+by|link\s+in\s+(?:the\s+)?description|thank(?:s|\s+you)\s+for\s+watching|subtitles\s+by|amara\.org)\b/i;

  // Stage 7: Assistant-Directed Imperative & Interrogative Signals (EN / HI / GU)
  const DIRECT_COMMAND_RE = /^(?:open|launch|start|close|turn\s+(?:on|off)|enable|disable|set|create|make|build|write|draft|send|call|dial|search|find|check|show|tell\s+me|explain|summarize|calculate|convert|translate|schedule|remind|book|play|pause|stop|delete|cancel|remove|help\s+me|can\s+you|could\s+you|would\s+you|please|what|when|where|who|why|how|is\s+there|are\s+there|do\s+you|खोलो|बंद\s+करो|बताओ|लगाओ|भेजो|कॉल\s+करो|खोजो|બતાવો|ખોલો|બંધ\s+કરો|મોકલો|કોલ\s+કરો)\b/i;
  const ASSISTANT_PRONOUN_RE = /\b(can\s+you|could\s+you|will\s+you|would\s+you|do\s+you\s+know|for\s+me|remind\s+me|tell\s+me|help\s+me|show\s+me|give\s+me|my\s+(?:alarm|timer|schedule|calendar|tasks|calls|messages|battery|notes|files))\b/i;

  // Stage 10: Filler / Ambient Fragment Veto
  const AMBIENT_FILLER_RE = /^(?:yeah|yes|yep|yup|no|nope|nah|okay|ok|alright|right|sure|hmm+|uh+|um+|oh+|ah+|wow|nice|cool|fine|wait|hold\s+on|achha|accha|ha|haan|nahi|theek\s+hai|saru|barabar|bas)\b[.!?]*$/i;

  function hasPhoneticWakeWord(raw) {
    const tokens = String(raw || '').toLowerCase().replace(/[^a-z0-9\s\u0900-\u097F\u0A80-\u0AFF]/g, ' ').trim().split(/\s+/);
    if (!tokens.length) return false;
    const targets = ['arix', 'klyq'];
    const windowTokens = tokens.slice(0, 3);
    for (let i = 0; i < windowTokens.length; i++) {
      const tok = windowTokens[i];
      if (tok.length < 4 || tok.length > 6) continue;
      if (['alex', 'eric', 'erik', 'aris', 'area', 'arms', 'arts', 'axis'].includes(tok)) continue;
      for (const tgt of targets) {
        if (levenshtein(tok, tgt) <= 1) {
          const prev = i > 0 ? windowTokens[i - 1] : '';
          if (tok === tgt || /^(hey|hi|ok|okay|hello|yo)$/.test(prev)) return true;
        }
      }
    }
    return false;
  }

  const DirectedSpeechGatekeeper = {
    lastAcceptedText: '',
    lastAcceptedAt: 0,
    lastArixResponseAt: 0,
    isArixSpeaking: false,
    isInActiveCall: false,
    ambientNoiseFloor: 0.012,
    awaitingShortConfirmation: false,

    markArixSpeaking(speaking) {
      this.isArixSpeaking = Boolean(speaking);
      if (!speaking) this.lastArixResponseAt = Date.now();
    },

    markArixReplied(expectingShortConfirm = false) {
      this.lastArixResponseAt = Date.now();
      this.awaitingShortConfirmation = Boolean(expectingShortConfirm);
    },

    markCallActive(active) {
      this.isInActiveCall = Boolean(active);
    },

    updateNoiseFloor(rmsLevel) {
      const r = Number(rmsLevel || 0);
      if (r > 0.0005 && r < 0.08) {
        this.ambientNoiseFloor = (this.ambientNoiseFloor * 0.92) + (r * 0.08);
      }
    },

    evaluate(transcript, { mode = getMicMode(), confidence = 0.9, rmsLevel = 0.05, now = Date.now() } = {}) {
      const raw = String(transcript || '').replace(/\s+/g, ' ').trim();
      const stagesPassed = [];
      if (!raw) return { accept: false, score: 0, probability: 0, vetoStage: 'empty', reason: 'empty', cleaned: '', stagesPassed };

      // Stage 1: Hard Mic-Mode, Self-Echo & Active-Call Veto
      if (mode === 'off') {
        return { accept: false, score: 0, probability: 0, vetoStage: 'S1_mic_off', reason: 'mic_mode_off', cleaned: '', stagesPassed };
      }
      if (this.isArixSpeaking) {
        return { accept: false, score: 0, probability: 0, vetoStage: 'S1_self_echo', reason: 'self_echo_suppressed', cleaned: '', stagesPassed };
      }
      stagesPassed.push('S1_mode_echo');

      // Stage 2: Acoustic Quality, Confidence & Whisper Noise Gate
      if (confidence < 0.62 || rmsLevel < 0.006) {
        return { accept: false, score: 0.04, probability: 0.04, vetoStage: 'S2_acoustic_floor', reason: 'low_acoustic_confidence', cleaned: '', stagesPassed };
      }
      if (!filterSttHallucinations(raw)) {
        return { accept: false, score: 0.02, probability: 0.02, vetoStage: 'S2_whisper_noise', reason: 'stt_noise_filtered', cleaned: '', stagesPassed };
      }
      stagesPassed.push('S2_acoustic_clean');

      // Stage 12 (Early Temporal Deduplication): Prevent double-firing identical phrase within 3.5s
      if (raw.toLowerCase() === this.lastAcceptedText && (now - this.lastAcceptedAt) < 3500) {
        return { accept: false, score: 0.05, probability: 0.05, vetoStage: 'S12_dedupe', reason: 'duplicate_suppression', cleaned: '', stagesPassed };
      }

      // Stage 3: Exact & Phonetic Multilingual Wake-Word Detector (EN / HI / GU)
      const hasExactWake = WAKE_WORD_RE.test(raw) || WAKE_WORD_ANYWHERE_RE.test(raw);
      const hasFuzzyWake = !hasExactWake && hasPhoneticWakeWord(raw);
      const hasWake = hasExactWake || hasFuzzyWake;
      const cleaned = raw.replace(WAKE_WORD_RE, '').trim();

      if (this.isInActiveCall && !hasExactWake) {
        return { accept: false, score: 0.05, probability: 0.05, vetoStage: 'S1_active_call_mute', reason: 'active_call_guard', cleaned: '', stagesPassed };
      }

      if (mode === 'wake_word') {
        if (!hasWake) {
          return { accept: false, score: 0.08, probability: 0.08, vetoStage: 'S3_wake_required', reason: 'wake_word_missing', cleaned: '', stagesPassed };
        }
        stagesPassed.push('S3_wake_word');
        this.lastAcceptedText = raw.toLowerCase();
        this.lastAcceptedAt = now;
        return { accept: true, score: 0.999, probability: 0.999, vetoStage: null, reason: 'wake_word_matched', cleaned: cleaned || raw, stagesPassed };
      }

      if (hasWake) {
        stagesPassed.push('S3_wake_word');
        this.lastAcceptedText = raw.toLowerCase();
        this.lastAcceptedAt = now;
        return { accept: true, score: 0.999, probability: 0.999, vetoStage: null, reason: 'wake_word_matched', cleaned: cleaned || raw, stagesPassed };
      }

      // --- ALWAYS_ON WITHOUT WAKE WORD: ULTRA-STRICT MULTI-VETO BAYESIAN PIPELINE ---

      // Stage 4: Human-Addressee Vocative Veto
      const otherNameMatch = raw.match(OTHER_NAME_GREETING_RE);
      if (otherNameMatch && !/^(arix|klyq|arrix|erix)$/i.test(otherNameMatch[1])) {
        return { accept: false, score: 0.01, probability: 0.01, vetoStage: 'S4_other_person_name', reason: 'addressed_other_person', cleaned: '', stagesPassed };
      }
      if (HUMAN_VOCATIVE_RE.test(raw)) {
        return { accept: false, score: 0.02, probability: 0.02, vetoStage: 'S4_human_vocative', reason: 'human_to_human_vocative', cleaned: '', stagesPassed };
      }
      stagesPassed.push('S4_no_human_vocative');

      // Stage 5: Third-Person Narrative & Storytelling Veto
      if (THIRD_PERSON_STORY_RE.test(raw)) {
        return { accept: false, score: 0.02, probability: 0.02, vetoStage: 'S5_third_person_story', reason: 'third_person_chatter', cleaned: '', stagesPassed };
      }
      stagesPassed.push('S5_no_storytelling');

      // Stage 6: Media / TV / Broadcast / YouTube Veto
      if (MEDIA_BROADCAST_RE.test(raw)) {
        return { accept: false, score: 0.01, probability: 0.01, vetoStage: 'S6_media_broadcast', reason: 'media_or_broadcast_audio', cleaned: '', stagesPassed };
      }
      stagesPassed.push('S6_no_broadcast');

      // Stage 9: Near-Field Acoustic SNR Ratio Gate (blocks distant room voices)
      const snrRatio = rmsLevel / Math.max(0.004, this.ambientNoiseFloor);
      if (snrRatio < 2.2) {
        return { accept: false, score: 0.06, probability: 0.06, vetoStage: 'S9_distant_voice_snr', reason: 'distant_background_voice', cleaned: '', stagesPassed };
      }
      stagesPassed.push('S9_near_field_snr');

      // Stage 10: Semantic Coherence & Ambient Filler Veto
      const wordCount = raw.split(/\s+/).filter(Boolean).length;
      if (AMBIENT_FILLER_RE.test(raw) && !this.awaitingShortConfirmation) {
        return { accept: false, score: 0.03, probability: 0.03, vetoStage: 'S10_ambient_filler', reason: 'ambient_filler_rejected', cleaned: '', stagesPassed };
      }
      if (wordCount < 2 && !this.awaitingShortConfirmation) {
        return { accept: false, score: 0.04, probability: 0.04, vetoStage: 'S10_too_short', reason: 'single_word_fragment', cleaned: '', stagesPassed };
      }
      stagesPassed.push('S10_coherent_utterance');

      // Stage 7 + Stage 8 + Stage 11: Bayesian Log-Odds Calibration
      let logOdds = -2.2;
      const isDirectCmd = DIRECT_COMMAND_RE.test(raw);
      const hasAssistantPronoun = ASSISTANT_PRONOUN_RE.test(raw);
      const isQuestion = /\?$/.test(raw) || /^(what|when|where|who|why|how|can|could|will|would|is|are|do|does)\b/i.test(raw);
      const isDeterministicAction = Boolean(matchDirectAppLaunch(raw) || matchDirectHardwareToggle(raw) || tryDeterministicCalc(raw));

      if (isDirectCmd) { logOdds += 2.6; stagesPassed.push('S7_direct_imperative'); }
      if (hasAssistantPronoun) { logOdds += 2.2; stagesPassed.push('S7_assistant_pronoun'); }
      if (isQuestion) { logOdds += 1.4; stagesPassed.push('S7_interrogative'); }
      if (isDeterministicAction) { logOdds += 2.4; stagesPassed.push('S7_deterministic_intent'); }

      // Stage 8: Conversational Follow-Up Window Decay Curve (0..18s after Arix replied)
      const msSinceReply = this.lastArixResponseAt ? (now - this.lastArixResponseAt) : Infinity;
      if (msSinceReply >= 0 && msSinceReply <= 18000) {
        const decay = Math.exp(-msSinceReply / 9000);
        logOdds += (2.4 * decay);
        stagesPassed.push('S8_followup_window');
      }

      if (confidence >= 0.88 && snrRatio >= 3.5) logOdds += 0.9;
      if (wordCount > 22 && !isDirectCmd && !hasAssistantPronoun) logOdds -= 2.0;

      const probability = 1 / (1 + Math.exp(-logOdds));
      const threshold = (msSinceReply <= 18000) ? 0.88 : 0.94;

      if (probability >= threshold) {
        stagesPassed.push('S11_bayesian_accepted');
        this.lastAcceptedText = raw.toLowerCase();
        this.lastAcceptedAt = now;
        this.awaitingShortConfirmation = false;
        return {
          accept: true,
          score: Number(probability.toFixed(4)),
          probability: Number(probability.toFixed(4)),
          vetoStage: null,
          reason: 'bayesian_directed_intent',
          cleaned: raw,
          stagesPassed
        };
      }

      return {
        accept: false,
        score: Number(probability.toFixed(4)),
        probability: Number(probability.toFixed(4)),
        vetoStage: 'S11_below_threshold',
        reason: 'not_directed_to_arix',
        cleaned: '',
        stagesPassed
      };
    }
  };

  // =========================================================================
  // ALGORITHM A9: Exact Time & Relative Duration Parser
  // =========================================================================
  function parseExactTimeSpec(text) {
    const s = String(text || '').toLowerCase();
    const rel = s.match(/\bin\s+(\d{1,3})\s*(sec|secs|second|seconds|min|mins|minute|minutes|hr|hrs|hour|hours)\b/);
    if (rel) {
      const n = Number(rel[1]);
      const mult = /^sec/.test(rel[2]) ? 1 : (/^min/.test(rel[2]) ? 60 : 3600);
      return { kind: 'relative', seconds: n * mult };
    }
    const abs = s.match(/\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)\b/);
    if (abs) {
      let h = Number(abs[1]);
      const m = Number(abs[2] || 0);
      const isPm = abs[3].startsWith('p');
      if (h === 12) h = isPm ? 12 : 0;
      else if (isPm) h += 12;
      if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return { kind: 'clock', hour: h, minute: m };
    }
    return null;
  }

  // =========================================================================
  // ALGORITHM A10: Cancel-vs-Create Disambiguator
  // =========================================================================
  function isCancelOrDeleteCommand(text) {
    return /\b(cancel|remove|delete|stop|clear|turn\s+off|dismiss|disable|unset)\b[^.?!]{0,40}\b(?:alarm|alarms|timer|timers|reminder|reminders|rule|rules)\b/i.test(String(text || ''));
  }

  // =========================================================================
  // ALGORITHM A11: Phone Number Canonicalizer (Exact 10-digit suffix)
  // =========================================================================
  function canonicalizePhoneNumber(num) {
    const digits = String(num || '').replace(/\D+/g, '');
    return digits.length >= 10 ? digits.slice(-10) : digits;
  }

  // =========================================================================
  // ALGORITHM A12: Levenshtein Phonetic Contact Matcher
  // =========================================================================
  function levenshtein(a, b) {
    const s = String(a || '').toLowerCase();
    const t = String(b || '').toLowerCase();
    if (!s.length) return t.length;
    if (!t.length) return s.length;
    const dp = Array.from({ length: s.length + 1 }, () => new Array(t.length + 1).fill(0));
    for (let i = 0; i <= s.length; i++) dp[i][0] = i;
    for (let j = 0; j <= t.length; j++) dp[0][j] = j;
    for (let i = 1; i <= s.length; i++) {
      for (let j = 1; j <= t.length; j++) {
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (s[i - 1] === t[j - 1] ? 0 : 1));
      }
    }
    return dp[s.length][t.length];
  }

  function fuzzyMatchContact(query, contactsList) {
    const q = String(query || '').trim().toLowerCase();
    if (!q || !Array.isArray(contactsList) || !contactsList.length) return null;
    let best = null;
    let bestScore = Infinity;
    for (const c of contactsList) {
      const name = String(c?.name || c || '').trim().toLowerCase();
      if (!name) continue;
      if (name === q) return c;
      const dist = name.includes(q) ? 0.5 : levenshtein(q, name);
      if (dist < bestScore && dist <= Math.max(2, Math.floor(q.length * 0.35))) {
        bestScore = dist;
        best = c;
      }
    }
    return best;
  }

  // =========================================================================
  // ALGORITHM A13: Multi-Language Script & Hinglish/Gujlish Detector
  // =========================================================================
  function detectLanguage(text) {
    const s = String(text || '');
    if (/[\u0A80-\u0AFF]/.test(s)) return 'gu';
    if (/[\u0900-\u097F]/.test(s)) return 'hi';
    if (/\b(kem\s+cho|majama|tame|chhe|hu|saru|aavjo)\b/i.test(s)) return 'gu';
    if (/\b(namaste|kaise|kya|haan|nahi|theek|bhai|aap|mein|karna|chabi|darwaze)\b/i.test(s)) return 'hi';
    return 'en';
  }

  // =========================================================================
  // ALGORITHM A14: Strict Output Language Enforcer
  // =========================================================================
  function buildLanguageLockDirective(appLang) {
    const lang = ['en', 'hi', 'gu'].includes(appLang) ? appLang : 'en';
    if (lang === 'hi') {
      return 'STRICT LANGUAGE RULE: Always write your entire response in natural Hindi (हिंदी, Devanagari script) unless the user explicitly requests a different language inside this prompt.';
    }
    if (lang === 'gu') {
      return 'STRICT LANGUAGE RULE: Always write your entire response in natural Gujarati (ગુજરાતી, Gujarati script) unless the user explicitly requests a different language inside this prompt.';
    }
    return 'STRICT LANGUAGE RULE: Respond in clear, natural English unless the user explicitly requests another language inside this prompt.';
  }

  // =========================================================================
  // ALGORITHM A15: Sensitive Data Redaction Firewall
  // =========================================================================
  function redactSensitiveSpeech(text) {
    return String(text || '')
      .replace(/\b(?:\d{4}[-\s]?){3}\d{4}\b/g, '[REDACTED_CARD]')
      .replace(/\b(?:otp|one[- ]?time\s+password|verification\s+code)[^\d]{0,16}\d{4,8}\b/gi, '[REDACTED_OTP]')
      .replace(/\b(?:cvv|cvc|upi\s*pin|atm\s*pin|mpin|password|passwd|passcode)\s*(?:is|:|=|-)?\s*[^\s,;]{3,32}/gi, '[REDACTED_SECRET]')
      .replace(/\b\d{4}\s\d{4}\s\d{4}\b/g, '[REDACTED_ID]')
      .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, '[REDACTED_PAN]');
  }

  // =========================================================================
  // ALGORITHM A16: File Extension & Deliverable Verifier
  // =========================================================================
  function verifyAttachmentIntegrity(fileMeta) {
    if (!fileMeta || !fileMeta.name) return { valid: false, reason: 'Missing file name' };
    const ext = String(fileMeta.name).split('.').pop().toLowerCase();
    const blocked = new Set(['exe', 'bat', 'cmd', 'sh', 'msi', 'apk', 'dll']);
    if (blocked.has(ext)) return { valid: false, reason: `Blocked executable extension .${ext}` };
    return { valid: true, ext, name: String(fileMeta.name).trim() };
  }

  // =========================================================================
  // ALGORITHM A17: Adaptive Remote Voice Activity Detector (Noise-Floor RMS)
  // =========================================================================
  function createAdaptiveVad(initialFloor = 0.012) {
    let noiseFloor = initialFloor;
    return {
      update(rms) {
        const threshold = Math.max(0.016, noiseFloor * 2.2);
        const isSpeech = rms > threshold;
        if (!isSpeech) {
          noiseFloor = noiseFloor * 0.92 + rms * 0.08;
        }
        return { isSpeech, threshold, noiseFloor };
      }
    };
  }

  // =========================================================================
  // ALGORITHM A18: Exact Opponent-Statement Echo & Whisper Hallucination Filter
  // =========================================================================
  const WHISPER_NOISE_PHRASES = [
    /^thank\s+you\.?$/i,
    /^thank(?:s|\s+you)\s+for\s+watching[!?.]*$/i,
    /^(?:please\s+)?subscribe\s+to\s+(?:my|our|the)\s+channel[!?.]*$/i,
    /^subtitles?\s+by\b/i,
    /^amara\.org/i,
    /^mbc\s+뉴스/i,
    /^[\s.,!?;:\-–—]+$/,
    /^you\.?$/i,
    /^bye\.?\s*bye\.?$/i
  ];

  function filterSttHallucinations(transcript, lastAiLine = '') {
    const clean = String(transcript || '').replace(/\s+/g, ' ').trim();
    if (!clean || clean.length < 2) return '';
    for (const re of WHISPER_NOISE_PHRASES) {
      if (re.test(clean)) return '';
    }
    // Reject acoustic echo of Arix's own previous sentence
    if (lastAiLine) {
      const a = clean.toLowerCase();
      const b = String(lastAiLine).toLowerCase();
      if (a.length >= 10 && b.includes(a)) return '';
    }
    return clean;
  }

  // =========================================================================
  // ALGORITHM A19: 3-Mode Call Intent Classifier (inform / gather / two_way)
  // =========================================================================
  function classifyCallIntent(brief, role = 'caller') {
    const b = String(brief || '').trim().toLowerCase();
    if (!b && role === 'callee') return 'gather';
    const hasInform = /\b(tell|inform|let\s+(?:him|her|them)\s+know|say\s+that|update|remind|convey|explain|outside|reaching|late|busy|key\s+is|doorstep|cancelled|postponed)\b/.test(b);
    const hasGather = /\b(ask|find\s+out|check\s+(?:if|whether|when|what|where|how)|get\s+(?:info|details|update)|know\s+(?:if|whether|what|when)|see\s+if|take\s+a?\s+message|any\s+work|confirm\s+if)\b/.test(b);
    if (hasInform && hasGather) return 'two_way';
    if (hasGather) return 'gather';
    if (hasInform) return 'inform';
    return role === 'callee' ? 'gather' : 'two_way';
  }

  // =========================================================================
  // ALGORITHM A20: Private-Brief Leak Guard
  // =========================================================================
  function preventRawBriefEcho(spokenLine, rawBrief) {
    const s = String(spokenLine || '').trim();
    if (!s) return s;
    const leaksRaw = /\b(the\s+user\s+told\s+me|my\s+instructions\s+say|if\s+you\s+ask\s+about|private\s+call\s+brief)\b/i.test(s);
    if (leaksRaw) {
      return s.replace(/\b(?:the\s+user\s+told\s+me\s+(?:to\s+)?|my\s+instructions\s+say\s+(?:to\s+)?)/gi, '').trim();
    }
    return s;
  }

  // =========================================================================
  // ALGORITHM A21: Adaptive Audio-Reactive Globe Harmonics
  // =========================================================================
  function computeGlobeAudioMetrics(freqData, prevEnergy = 0) {
    if (!freqData || !freqData.length) {
      return { energy: prevEnergy * 0.9, bass: 0, mid: 0, treble: 0, speaking: false };
    }
    const len = freqData.length;
    const bassEnd = Math.max(1, Math.floor(len * 0.18));
    const midEnd = Math.max(bassEnd + 1, Math.floor(len * 0.55));
    let bass = 0, mid = 0, treble = 0;
    for (let i = 0; i < len; i++) {
      const v = freqData[i] / 255;
      if (i < bassEnd) bass += v;
      else if (i < midEnd) mid += v;
      else treble += v;
    }
    bass /= bassEnd;
    mid /= (midEnd - bassEnd);
    treble /= Math.max(1, len - midEnd);
    const rawEnergy = Math.min(1, bass * 0.45 + mid * 0.4 + treble * 0.15);
    const energy = prevEnergy * 0.72 + rawEnergy * 0.28;
    return { energy, bass, mid, treble, speaking: energy > 0.06 };
  }

  // =========================================================================
  // ALGORITHM A22: Mutual-Goodbye Call-End Verifier
  // =========================================================================
  function isGenuineMutualGoodbye(peerText, aiReply) {
    const hasTag = String(aiReply || '').includes('[END_CALL]');
    if (!hasTag) return false;
    const p = String(peerText || '').toLowerCase();
    // Never hang up if peer asked a question or only said "okay" without farewell
    if (/\?/.test(p) || /\b(wait|hold\s+on|one\s+more|actually|also|what\s+about|when|where|why|how)\b/.test(p)) {
      return false;
    }
    return true;
  }

  // =========================================================================
  // ALGORITHM A23: Screen-Off Presence & Wake-Lock Guardian
  // =========================================================================
  async function requestWakeLockSafe() {
    try {
      if (typeof navigator !== 'undefined' && navigator.wakeLock && typeof navigator.wakeLock.request === 'function') {
        return await navigator.wakeLock.request('screen');
      }
    } catch (_) {}
    return null;
  }

  // =========================================================================
  // ALGORITHM A24: Deterministic Quick Calculator & Unit Converter (Zero-AI)
  // =========================================================================
  function tryDeterministicCalc(prompt) {
    if (detectCompoundAction(prompt)) return null;
    const raw = String(prompt || '').trim().replace(/^(?:what\s+is|calculate|calc|compute|solve)\s+/i, '').replace(/[?=]+$/g, '').trim();
    // Safe arithmetic only: digits, +, -, *, /, %, ^, (, ), ., spaces
    if (/^[\d\s+\-*/().%]+$/.test(raw) && /[+\-*/%]/.test(raw) && raw.length <= 64) {
      try {
        const val = Function(`"use strict"; return (${raw});`)();
        if (typeof val === 'number' && Number.isFinite(val)) {
          return { algorithmic: true, algorithm: 'A24:tryDeterministicCalc', expression: raw, result: Number(val.toFixed(8)) };
        }
      } catch (_) {}
    }
    return null;
  }

  // =========================================================================
  // ALGORITHM A25: Task Lifecycle & Duration Classifier
  // Smartly distinguishes between:
  //   - 'instant'      : zero-AI deterministic 1-step command (open app, toggle, calc)
  //   - 'one_time'     : single-execution scheduled or active task (auto-revokes after run)
  //   - 'moderate'     : bounded multi-step deliverable (research, slides, code, study pack)
  //   - 'long_running' : permanent recurring rule/automation (1 day to 1+ year, never auto-revoked)
  // =========================================================================
  function classifyTaskLifecycle(promptText) {
    const raw = String(promptText || '').trim();
    const t = raw.toLowerCase();
    if (!t) return { tier: 'instant', autoRevokeOnComplete: true, persistPermanently: false, reason: 'empty' };

    const isRecurring = /\b(whenever|every\s+(?:day|morning|night|evening|week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday|time|hour)|daily|weekly|monthly|always\s+(?:when|if|pick|answer|reply|tell|ask)|from\s+now\s+on|permanently|for\s+(?:1|one)\s+year|recurring|keep\s+monitoring|keep\s+watching)\b/i.test(t)
      || /(जब\s+भी|हमेशा|हर\s+(?:दिन|सुबह|रात|हफ्ते)|જ્યારે\s+પણ|હંમેશા|દરરોજ)/.test(raw);
    if (isRecurring) {
      return {
        tier: 'long_running',
        autoRevokeOnComplete: false,
        persistPermanently: true,
        label: 'Long-Running / Permanent Rule',
        reason: 'recurring_permanent_trigger'
      };
    }

    if (!detectCompoundAction(raw) && (matchDirectAppLaunch(raw) || matchDirectHardwareToggle(raw) || tryDeterministicCalc(raw))) {
      return {
        tier: 'instant',
        autoRevokeOnComplete: true,
        persistPermanently: false,
        label: 'Instant Algorithmic Action',
        reason: 'deterministic_zero_ai'
      };
    }

    const isModerate = /\b(research|report|deep\s+dive|presentation|slides|pptx|pdf|codebase|build\s+(?:a|an|the)|website|web\s+app|study\s+pack|flashcards|quiz|analyze|compare|spreadsheet|excel|xlsx|docx|zip|video|audio|podcast)\b/i.test(t);
    if (isModerate) {
      return {
        tier: 'moderate',
        autoRevokeOnComplete: true,
        persistPermanently: false,
        label: 'Moderate Multi-Step Mission',
        reason: 'bounded_multi_step_deliverable'
      };
    }

    return {
      tier: 'one_time',
      autoRevokeOnComplete: true,
      persistPermanently: false,
      label: 'One-Time Task',
      reason: 'single_execution_task'
    };
  }

  // =========================================================================
  // ALGORITHM A26: Smart Task Lease & Auto-Revoke Engine
  // Automatically revokes one-time rules and temporary task leases as soon as
  // they finish, while preserving long-running permanent rules indefinitely.
  // =========================================================================
  const TASK_LEASES_KEY = 'arix_klyq_task_leases_v1';

  function listActiveTaskLeases() {
    if (!hasStorage()) return [];
    const arr = safeJson(localStorage.getItem(TASK_LEASES_KEY) || '[]', []);
    return Array.isArray(arr) ? arr.filter((x) => x && x.status === 'active') : [];
  }

  function registerTaskLease({ id, prompt, scopedPermissions = [], ruleId = null } = {}) {
    const lifecycle = classifyTaskLifecycle(prompt || '');
    const lease = {
      id: id || ('lease_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
      prompt: String(prompt || '').slice(0, 240),
      tier: lifecycle.tier,
      autoRevokeOnComplete: lifecycle.autoRevokeOnComplete,
      persistPermanently: lifecycle.persistPermanently,
      scopedPermissions: Array.isArray(scopedPermissions) ? scopedPermissions : [],
      ruleId: ruleId || null,
      status: 'active',
      createdAt: Date.now(),
      completedAt: 0
    };
    const all = listActiveTaskLeases().filter((x) => x.id !== lease.id);
    all.unshift(lease);
    if (hasStorage()) {
      try { localStorage.setItem(TASK_LEASES_KEY, JSON.stringify(all.slice(0, 60))); } catch (_) {}
    }
    return lease;
  }

  function completeTaskAndAutoRevoke(leaseId) {
    if (!hasStorage()) return { revoked: false, lease: null };
    const all = safeJson(localStorage.getItem(TASK_LEASES_KEY) || '[]', []);
    const idx = all.findIndex((x) => x && x.id === leaseId);
    if (idx === -1) return { revoked: false, lease: null };
    const lease = all[idx];

    if (lease.tier === 'long_running' || lease.persistPermanently) {
      lease.lastRunAt = Date.now();
      lease.runCount = (Number(lease.runCount || 0) + 1);
      try { localStorage.setItem(TASK_LEASES_KEY, JSON.stringify(all)); } catch (_) {}
      return { revoked: false, keptPermanent: true, lease };
    }

    lease.status = 'completed_revoked';
    lease.completedAt = Date.now();
    try { localStorage.setItem(TASK_LEASES_KEY, JSON.stringify(all)); } catch (_) {}

    if (lease.ruleId) {
      const rules = loadPermanentRules();
      const rIdx = rules.findIndex((r) => r.id === lease.ruleId && r.recurring === false);
      if (rIdx !== -1) {
        rules[rIdx].active = false;
        try { localStorage.setItem(PERM_RULES_KEY, JSON.stringify(rules)); } catch (_) {}
      }
    }
    return { revoked: true, keptPermanent: false, lease };
  }

  function revokeTaskLease(leaseId) {
    if (!hasStorage()) return false;
    const all = safeJson(localStorage.getItem(TASK_LEASES_KEY) || '[]', []);
    const idx = all.findIndex((x) => x && x.id === leaseId);
    if (idx === -1) return false;
    all[idx].status = 'manually_revoked';
    all[idx].completedAt = Date.now();
    try { localStorage.setItem(TASK_LEASES_KEY, JSON.stringify(all)); } catch (_) {}
    return true;
  }

  // =========================================================================
  // ALGORITHM A27: Zero-Leak Device Action Extractor & Balanced-Brace UI Sanitizer
  // Guarantees raw device-action JSON ({"action":"set_dnd","params":{...}},
  // <arix_action>...</arix_action>, [ARIX_DEVICE_ACTION], fenced json action
  // blocks, or partial streaming action prefixes) NEVER leaks into the UI,
  // while still extracting every valid action cleanly for execution.
  // =========================================================================
  const KNOWN_DEVICE_ACTIONS = new Set([
    'answer_call', 'pick_call', 'accept_call', 'decline_call', 'reject_call',
    'end_call', 'hangup_call', 'get_call_state', 'set_speakerphone',
    'autonomous_call', 'call_sim', 'read_call_log', 'get_missed_calls',
    'read_sms', 'send_sms', 'whatsapp_send', 'send_whatsapp', 'get_contacts',
    'read_notifications', 'read_calendar', 'add_calendar_event',
    'get_bluetooth_devices', 'open_bluetooth_settings', 'get_network_status',
    'set_ringer_mode', 'set_volume', 'set_brightness', 'set_dnd',
    'set_alarm', 'cancel_alarm', 'delete_alarm', 'set_timer', 'cancel_timer',
    'schedule_job', 'screen_click_text', 'read_screen', 'screen_back',
    'screen_home', 'screen_recents', 'screen_screenshot', 'screen_lock',
    'open_app', 'search_file', 'read_file', 'save_file', 'flashlight',
    'set_flashlight', 'toggle_flashlight', 'set_wifi', 'set_bluetooth',
    'get_location', 'get_battery', 'check_permissions', 'request_permission',
    'speak', 'stop_all'
  ]);

  function findBalancedJsonObjects(text) {
    const str = String(text || '');
    const results = [];
    let i = 0;
    while (i < str.length) {
      if (str[i] === '{') {
        let depth = 0;
        let inStr = false;
        let esc = false;
        let j = i;
        for (; j < str.length; j++) {
          const ch = str[j];
          if (esc) { esc = false; continue; }
          if (ch === '\\' && inStr) { esc = true; continue; }
          if (ch === '"') { inStr = !inStr; continue; }
          if (!inStr) {
            if (ch === '{') depth++;
            else if (ch === '}') {
              depth--;
              if (depth === 0) {
                results.push({ start: i, end: j + 1, raw: str.slice(i, j + 1) });
                i = j;
                break;
              }
            }
          }
        }
      }
      i++;
    }
    return results;
  }

  function isDeviceActionPayload(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
    if (typeof obj.action !== 'string') return false;
    const act = obj.action.trim().toLowerCase();
    if (!/^[a-z0-9_]{2,40}$/.test(act)) return false;
    if (KNOWN_DEVICE_ACTIONS.has(act)) return true;
    // Also match any object that strictly has { action, params } shape
    const keys = Object.keys(obj);
    if (keys.includes('params') && typeof obj.params === 'object' && keys.length <= 4) return true;
    return false;
  }

  function extractAndStripDeviceActions(text, { streaming = false } = {}) {
    if (typeof text !== 'string' || !text) return { cleaned: text || '', actions: [], hadLeak: false };
    let working = text;
    const actions = [];
    let hadLeak = false;

    // 1. Strip <arix_action>...</arix_action> and [ARIX_DEVICE_ACTION]...[/ARIX_DEVICE_ACTION]
    working = working.replace(/<arix_action>([\s\S]*?)<\/arix_action>/gi, (_, inner) => {
      hadLeak = true;
      try {
        const parsed = JSON.parse(inner.trim());
        if (Array.isArray(parsed)) parsed.forEach((p) => { if (isDeviceActionPayload(p)) actions.push(p); });
        else if (isDeviceActionPayload(parsed)) actions.push(parsed);
      } catch (_) {}
      return '';
    });
    working = working.replace(/\[ARIX_DEVICE_ACTION\]([\s\S]*?)\[\/ARIX_DEVICE_ACTION\]/gi, (_, inner) => {
      hadLeak = true;
      try {
        const parsed = JSON.parse(inner.trim());
        if (isDeviceActionPayload(parsed)) actions.push(parsed);
      } catch (_) {}
      return '';
    });

    // 2. Strip fenced ```json ... ``` blocks whose entire content is device action JSON(s)
    working = working.replace(/```(?:json)?\s*([\s\S]*?)```/gi, (full, inner) => {
      const objs = findBalancedJsonObjects(inner);
      if (!objs.length) return full;
      const valid = [];
      for (const o of objs) {
        try {
          const parsed = JSON.parse(o.raw);
          if (isDeviceActionPayload(parsed)) valid.push(parsed);
        } catch (_) {}
      }
      if (!valid.length) return full;
      // Check if remaining non-JSON content inside fence is empty/whitespace/brackets
      let leftover = inner;
      for (let k = objs.length - 1; k >= 0; k--) {
        leftover = leftover.slice(0, objs[k].start) + leftover.slice(objs[k].end);
      }
      if (/^[\s,\[\]]*$/.test(leftover)) {
        hadLeak = true;
        valid.forEach((v) => actions.push(v));
        return '';
      }
      return full;
    });

    // 3. Balanced-brace scan for bare JSON action objects anywhere in prose
    const spans = findBalancedJsonObjects(working);
    const removeSpans = [];
    for (const sp of spans) {
      if (!sp.raw.includes('"action"')) continue;
      try {
        const parsed = JSON.parse(sp.raw);
        if (isDeviceActionPayload(parsed)) {
          actions.push(parsed);
          removeSpans.push(sp);
          hadLeak = true;
        }
      } catch (_) {}
    }
    if (removeSpans.length) {
      for (let k = removeSpans.length - 1; k >= 0; k--) {
        const sp = removeSpans[k];
        working = working.slice(0, sp.start) + ' ' + working.slice(sp.end);
      }
    }

    // 4. Streaming protection: hide incomplete trailing action tag or partial {"action":...
    if (streaming) {
      working = working.replace(/<arix_action>[\s\S]*$/i, () => { hadLeak = true; return ''; });
      working = working.replace(/\[ARIX_DEVICE_ACTION\][\s\S]*$/i, () => { hadLeak = true; return ''; });
      working = working.replace(/\{\s*"action"\s*:\s*"[a-z0-9_]*[\s\S]*$/i, () => { hadLeak = true; return ''; });
    }

    // 5. Clean up empty spaces/excess blank lines left behind after stripping
    working = working
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n[ \t]+/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    return { cleaned: working, actions, hadLeak };
  }

  function sanitizeUiText(text, opts) {
    return extractAndStripDeviceActions(text, opts).cleaned;
  }

  // =========================================================================
  // ALGORITHM A28: Call Brief Grounding Guard
  // Guarantees an outgoing AI phone call NEVER speaks a hallucinated/stale
  // brief (e.g. "Rahul / project") when the user actually asked something
  // completely different (e.g. "ask Mom what she made for lunch").
  // =========================================================================
  const BRIEF_STOPWORDS = new Set([
    'call', 'phone', 'dial', 'ring', 'speak', 'talk', 'tell', 'ask', 'say',
    'introduce', 'yourself', 'arix', 'klyq', 'please', 'about', 'that', 'this',
    'with', 'from', 'have', 'what', 'when', 'where', 'your', 'mine', 'them',
    'they', 'their', 'just', 'like', 'make', 'made', 'some', 'very', 'into',
    'then', 'also', 'here', 'there', 'will', 'would', 'could', 'should', 'being'
  ]);

  function extractBriefKeywords(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s\u0900-\u097F\u0A80-\u0AFF]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !BRIEF_STOPWORDS.has(w));
  }

  function validateCallBriefAgainstPrompt(candidateBrief, userPrompt) {
    const prompt = String(userPrompt || '').trim();
    const brief = String(candidateBrief || '').trim();
    if (!prompt) return { brief, overridden: false, reason: 'no_user_prompt' };
    if (!brief || brief.length < 8) return { brief: prompt, overridden: true, reason: 'empty_brief' };

    const promptKw = extractBriefKeywords(prompt);
    const briefKw = new Set(extractBriefKeywords(brief));
    if (!promptKw.length) return { brief, overridden: false, reason: 'no_prompt_keywords' };

    const overlap = promptKw.filter((w) => briefKw.has(w));
    // If brief shares ZERO real topic words with the user's actual prompt -> hallucinated/stale brief!
    if (overlap.length === 0) {
      return {
        brief: prompt,
        overridden: true,
        reason: 'zero_topic_overlap_replaced_with_exact_user_prompt'
      };
    }
    return { brief, overridden: false, reason: 'grounded', overlapCount: overlap.length };
  }

  const api = {
    VERSION: '32.0',
    ALGORITHM_COUNT: 28,
    PERMISSION_REGISTRY,
    detectCompoundAction,
    matchDirectAppLaunch,
    matchDirectHardwareToggle,
    getPermissionsManifest,
    setPermissionGrant,
    enforcePermissionGate,
    getCapabilitiesSummaryForAI,
    verifyCallActionAuthorization,
    listPendingWhatsAppApprovals,
    queueWhatsAppForApproval,
    resolveWhatsAppApproval,
    loadPermanentRules,
    savePermanentRule,
    matchPermanentCallRule,
    getMicMode,
    setMicMode,
    DirectedSpeechGatekeeper,
    parseExactTimeSpec,
    isCancelOrDeleteCommand,
    canonicalizePhoneNumber,
    levenshtein,
    fuzzyMatchContact,
    detectLanguage,
    buildLanguageLockDirective,
    redactSensitiveSpeech,
    verifyAttachmentIntegrity,
    createAdaptiveVad,
    filterSttHallucinations,
    classifyCallIntent,
    preventRawBriefEcho,
    computeGlobeAudioMetrics,
    isGenuineMutualGoodbye,
    requestWakeLockSafe,
    tryDeterministicCalc,
    classifyTaskLifecycle,
    listActiveTaskLeases,
    registerTaskLease,
    completeTaskAndAutoRevoke,
    revokeTaskLease,
    extractAndStripDeviceActions,
    sanitizeUiText,
    validateCallBriefAgainstPrompt
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.ArixKlyqAlgorithms = api;
    root.ArixSanitizeUiText = sanitizeUiText;
  }
})(typeof window !== 'undefined' ? window : globalThis);
