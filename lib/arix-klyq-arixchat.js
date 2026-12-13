/**
 * Arix Klyq — Integrated ArixChat & Autonomous ArixCall Engine
 * (lib/arix-klyq-arixchat.js)
 *
 * - Embeds ArixChat directly inside Arix Klyq (rooms + ArixCall + ArixID address book).
 * - Places encrypted WebRTC Voice, Video, and Autonomous AI Voice Calls to any ArixChat
 *   user via their ArixID (ARX-...) using /api/multiplayer signaling.
 * - Autonomous mode connects WebRTC audio, speaks the user's exact brief, listens for
 *   the peer's spoken reply, responds concisely via /api/chat, and hangs up cleanly.
 * - Enforces strict privacy (no OTP/PIN/password/card leaks) and leak-free call cleanup.
 */
(function () {
  'use strict';
  if (window.__ARIX_KLYQ_ARIXCHAT_V1__) return;
  window.__ARIX_KLYQ_ARIXCHAT_V1__ = true;

  const API = '/api/multiplayer';
  const ARIX_ID_RE = /^ARX-[A-F0-9]{32}$/;
  const CONTACTS_KEY = 'arix_klyq_arixids_v1';
  const NICK_KEY = 'arix_klyq_arixchat_nick_v1';
  const TRANSCRIPTS_KEY = 'arix_klyq_call_transcripts_v1';
  const AUTO_ANSWER_KEY = 'arix_klyq_auto_answer_v1';

  const DEFAULT_METERED_ICE_SERVERS = [
    { urls: 'stun:stun.relay.metered.ca:80' },
    { urls: 'turn:global.relay.metered.ca:80', username: '473ec286e01f12e61535106e', credential: 'ekfBESk1J5B6nNX0' },
    { urls: 'turn:global.relay.metered.ca:80?transport=tcp', username: '473ec286e01f12e61535106e', credential: 'ekfBESk1J5B6nNX0' },
    { urls: 'turn:global.relay.metered.ca:443', username: '473ec286e01f12e61535106e', credential: 'ekfBESk1J5B6nNX0' },
    { urls: 'turns:global.relay.metered.ca:443?transport=tcp', username: '473ec286e01f12e61535106e', credential: 'ekfBESk1J5B6nNX0' }
  ];

  const state = {
    myArixId: '',
    nickname: '',
    iceServers: DEFAULT_METERED_ICE_SERVERS.slice(),
    sse: null,
    streamReady: false,
    presenceTimer: null,
    initialized: false,
    activeCall: null,
  };

  function mergeIceServers(serverList) {
    const configured = Array.isArray(serverList) && serverList.length ? serverList : [];
    const hasMetered = configured.some((s) => JSON.stringify(s?.urls || '').includes('global.relay.metered.ca'));
    return hasMetered ? configured : [...DEFAULT_METERED_ICE_SERVERS, ...configured];
  }

  function safeJsonParse(str, fb) {
    try { return JSON.parse(str); } catch { return fb; }
  }

  function escHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function containsSecretData(text) {
    const s = String(text || '');
    return (
      /\b(?:\d{4}[-\s]?){3}\d{4}\b/.test(s) ||
      /\b(?:cvv|cvc|upi\s*pin|atm\s*pin|mpin|password|passwd|passcode)\s*(?:is|:|=|-)?\s*[^\s,;]{3,32}/i.test(s) ||
      /\b(?:otp|one[- ]?time\s+password|verification\s+code)[^\d]{0,16}\d{4,8}\b/i.test(s) ||
      /\b\d{4,8}\s+(?:is\s+your\s+)?(?:otp|verification\s+code)\b/i.test(s)
    );
  }

  function generateCallId() {
    const bytes = new Uint8Array(16);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
    else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `klyq_call_${hex}`; // 42 chars, strictly matches /^[a-zA-Z0-9_-]{24,80}$/
  }

  function isGenericPlaceholderName(name) {
    const s = String(name || '').trim().toLowerCase();
    return !s || s === 'guest' || s === 'user' || s === 'arix klyq user' || s === 'arixklyq user' || s === 'arixchat user' || s === 'anonymous';
  }

  function setNickname(name) {
    const clean = String(name || '').trim().slice(0, 40);
    if (!clean || isGenericPlaceholderName(clean)) return getNickname();
    state.nickname = clean;
    try {
      localStorage.setItem(NICK_KEY, clean);
      localStorage.setItem('Arix_nickname', clean);
    } catch (_) {}
    const el = document.getElementById('klyq-my-username-input');
    if (el && el.value !== clean) el.value = clean;
    return clean;
  }

  function getNickname() {
    if (state.nickname && !isGenericPlaceholderName(state.nickname)) return state.nickname;
    try {
      const candidates = [
        localStorage.getItem('Arix_nickname'),
        localStorage.getItem('Arix_arixName'),
        localStorage.getItem(NICK_KEY),
        safeJsonParse(localStorage.getItem('Arix_user_profile') || '{}', {})?.name
      ];
      for (const c of candidates) {
        const clean = String(c || '').trim().slice(0, 40);
        if (clean && !isGenericPlaceholderName(clean)) {
          state.nickname = clean;
          return state.nickname;
        }
      }
    } catch (_) {}
    return state.nickname && !isGenericPlaceholderName(state.nickname) ? state.nickname : '';
  }

  async function syncAuthenticatedUsername() {
    const existing = getNickname();
    if (existing) return existing;
    try {
      const res = await fetch('/api/otp', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'session' })
      });
      if (res.ok) {
        const data = await res.json();
        const found = data?.user?.username || data?.user?.displayName || data?.username || data?.displayName || '';
        if (found && !isGenericPlaceholderName(found)) {
          return setNickname(found);
        }
      }
    } catch (_) {}
    return getNickname();
  }

  // ---- ArixID Address Book ----
  function listContacts() {
    const arr = safeJsonParse(localStorage.getItem(CONTACTS_KEY) || '[]', []);
    return Array.isArray(arr) ? arr : [];
  }

  function saveContact(name, arixId) {
    const cleanId = String(arixId || '').trim().toUpperCase();
    if (!ARIX_ID_RE.test(cleanId)) return null;
    const cleanName = String(name || 'ArixChat User').trim().slice(0, 48);
    const list = listContacts().filter((c) => c.arixId !== cleanId);
    const entry = { name: cleanName, arixId: cleanId, updatedAt: Date.now() };
    list.unshift(entry);
    try { localStorage.setItem(CONTACTS_KEY, JSON.stringify(list.slice(0, 80))); } catch (_) {}
    renderAddressBook();
    renderRecentTranscripts();
    const cb = document.getElementById('klyq-auto-answer-toggle');
    if (cb) cb.checked = isAutoAnswerEnabled();
    return entry;
  }

  function deleteContact(arixId) {
    const cleanId = String(arixId || '').trim().toUpperCase();
    const list = listContacts().filter((c) => c.arixId !== cleanId);
    try { localStorage.setItem(CONTACTS_KEY, JSON.stringify(list)); } catch (_) {}
    renderAddressBook();
  }

  function findContactByNameOrId(query) {
    const q = String(query || '').trim();
    if (!q) return null;
    const upper = q.toUpperCase();
    if (ARIX_ID_RE.test(upper)) {
      const hit = listContacts().find((c) => c.arixId === upper);
      return hit || { name: 'ArixChat User', arixId: upper };
    }
    const low = q.toLowerCase();
    const list = listContacts();
    return (
      list.find((c) => c.name.toLowerCase() === low) ||
      list.find((c) => c.name.toLowerCase().includes(low) || low.includes(c.name.toLowerCase())) ||
      null
    );
  }

  // ---- Multiplayer Signaling Helpers ----
  async function apiPost(payload) {
    const res = await fetch(API, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({ success: false, error: `HTTP ${res.status}` }));
    if (!res.ok || data.success === false) {
      throw new Error(data.error || `ArixChat error (${res.status})`);
    }
    return data;
  }

  async function ensureReady() {
    await syncAuthenticatedUsername();
    const nick = getNickname() || 'Arix';
    if (!state.initialized) {
      try {
        const sess = await apiPost({ action: 'session', displayName: nick });
        if (sess?.user?.arixCallId) state.myArixId = String(sess.user.arixCallId);
        if (!getNickname() && sess?.user?.displayName && !isGenericPlaceholderName(sess.user.displayName)) {
          setNickname(sess.user.displayName);
        }
        if (Array.isArray(sess?.user?.callIceServers) && sess.user.callIceServers.length) {
          state.iceServers = mergeIceServers(sess.user.callIceServers);
        }
      } catch (_) {}
      const pres = await apiPost({ action: 'call_presence', displayName: nick });
      if (pres?.arixCallId) state.myArixId = String(pres.arixCallId);
      if (Array.isArray(pres?.iceServers) && pres.iceServers.length) {
        state.iceServers = mergeIceServers(pres.iceServers);
      }
      state.initialized = true;
      updateMyIdDisplay();
      startPresenceHeartbeat();
    }
    if (!state.sse) connectCallStream();
    return state.myArixId;
  }

  function isAutoAnswerEnabled() {
    try { return localStorage.getItem(AUTO_ANSWER_KEY) === '1'; } catch { return false; }
  }

  function setAutoAnswerEnabled(val) {
    try { localStorage.setItem(AUTO_ANSWER_KEY, val ? '1' : '0'); } catch (_) {}
    const cb = document.getElementById('klyq-auto-answer-toggle');
    if (cb) cb.checked = Boolean(val);
  }

  function loadCallTranscripts() {
    const arr = safeJsonParse(localStorage.getItem(TRANSCRIPTS_KEY) || '[]', []);
    return Array.isArray(arr) ? arr : [];
  }

  function saveCallTranscriptRecord(rec) {
    const list = loadCallTranscripts();
    list.unshift(rec);
    try { localStorage.setItem(TRANSCRIPTS_KEY, JSON.stringify(list.slice(0, 30))); } catch (_) {}
    renderRecentTranscripts();
  }

  function startPresenceHeartbeat() {
    if (state.presenceTimer) return;
    // Keep presence alive EVEN when screen is locked/off (document.hidden) so incoming calls work!
    state.presenceTimer = setInterval(() => {
      if (!navigator.onLine) return;
      apiPost({ action: 'call_presence', displayName: getNickname() || 'Arix' }).then((pres) => {
        if (pres?.arixCallId) {
          state.myArixId = String(pres.arixCallId);
          updateMyIdDisplay();
        }
        if (Array.isArray(pres?.iceServers) && pres.iceServers.length) {
          state.iceServers = mergeIceServers(pres.iceServers);
        }
      }).catch(() => {});
    }, 20000);
  }

  function connectCallStream() {
    if (state.sse) return;
    try {
      const es = new EventSource(`${API}?action=call_stream`, { withCredentials: true });
      state.sse = es;

      // Exact named SSE events emitted by .nexus/api/multiplayer.js
      es.addEventListener('ready', (ev) => {
        if (state.sse !== es) return;
        state.streamReady = true;
        const ready = safeJsonParse(ev.data, {});
        if (ready.arixCallId) {
          state.myArixId = String(ready.arixCallId);
          updateMyIdDisplay();
        }
        if (Array.isArray(ready.iceServers) && ready.iceServers.length) {
          state.iceServers = mergeIceServers(ready.iceServers);
        }
        apiPost({ action: 'call_presence', displayName: getNickname() }).catch(() => {});
      });

      es.addEventListener('signal', (ev) => {
        if (!ev.data) return;
        const msg = safeJsonParse(ev.data, null);
        if (!msg || !msg.type) return;
        handleSignalEvent(msg).catch((err) => {
          console.warn('[ArixKlyqCall] signal error:', err);
        });
      });

      // Fallback for any unnamed message frames
      es.onmessage = (ev) => {
        if (!ev.data) return;
        const msg = safeJsonParse(ev.data, null);
        if (!msg || !msg.type) return;
        handleSignalEvent(msg).catch(() => {});
      };

      es.onerror = () => {
        if (state.sse !== es) return;
        state.streamReady = false;
        // Let EventSource auto-reconnect unless CLOSED
        if (es.readyState === EventSource.CLOSED) {
          state.sse = null;
          setTimeout(() => {
            if (state.initialized && !state.sse) connectCallStream();
          }, 2500);
        }
      };
    } catch (_) {
      state.streamReady = false;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!state.initialized || !navigator.onLine) return;
    if (!state.sse || state.sse.readyState === EventSource.CLOSED) {
      state.sse = null;
      connectCallStream();
    }
    apiPost({ action: 'call_presence', displayName: getNickname() || 'Arix' }).catch(() => {});
  });

  async function acquireCallWakeLock(call) {
    try {
      if (navigator.wakeLock && typeof navigator.wakeLock.request === 'function') {
        call.wakeLock = await navigator.wakeLock.request('screen');
      }
    } catch (_) {}
  }

  async function waitForCallStream() {
    if (!state.sse) connectCallStream();
    for (let i = 0; i < 20; i++) {
      if (state.streamReady && state.sse && state.sse.readyState === EventSource.OPEN) return true;
      await new Promise((r) => setTimeout(r, 250));
    }
    return Boolean(state.sse && state.sse.readyState === EventSource.OPEN);
  }

  async function lookupArixId(targetArixId) {
    await ensureReady();
    const clean = String(targetArixId || '').trim().toUpperCase();
    if (!ARIX_ID_RE.test(clean)) {
      throw new Error('Invalid ArixID format. Expected ARX- followed by 32 hex characters.');
    }
    const res = await apiPost({ action: 'call_lookup', targetArixId: clean, displayName: getNickname() });
    if (res.peer && res.peer.arixCallId) {
      saveContact(res.peer.displayName || 'ArixChat User', res.peer.arixCallId);
    }
    return res.peer;
  }

  // ---- Real WebRTC Two-Way AI Voice Pipeline (TTS -> WebRTC Track, Remote Track -> STT) ----
  function b64ToArrayBuffer(b64) {
    const bin = atob(String(b64 || ''));
    const len = bin.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  async function playAudioBufferIntoCall(call, arrayBuffer) {
    if (!call || !call.audioCtx || !call.audioDest) throw new Error('AudioContext not ready');
    if (call.audioCtx.state === 'suspended') {
      try { await call.audioCtx.resume(); } catch (_) {}
    }
    const audioBuf = await call.audioCtx.decodeAudioData(arrayBuffer.slice(0));
    return new Promise((resolve) => {
      if (!state.activeCall || state.activeCall.callId !== call.callId) { resolve(); return; }
      const srcNode = call.audioCtx.createBufferSource();
      srcNode.buffer = audioBuf;
      srcNode.playbackRate.value = 1.0;
      const gain = call.audioCtx.createGain();
      gain.gain.value = 1.05;
      srcNode.connect(gain);
      // Pipe DIRECTLY into WebRTC outgoing MediaStream track so remote peer hears crystal-clear AI voice!
      gain.connect(call.audioDest);
      // Also monitor locally so the user hears what AI is saying
      try { gain.connect(call.audioCtx.destination); } catch (_) {}
      call.currentSpeechNode = srcNode;
      srcNode.onended = () => {
        if (call.currentSpeechNode === srcNode) call.currentSpeechNode = null;
        resolve();
      };
      try {
        srcNode.start(0);
      } catch (_) {
        resolve();
      }
    });
  }

  async function speakOverCall(text, onDone) {
    const clean = String(text || '').replace(/[#*_`>~]/g, '').replace(/\s+/g, ' ').trim();
    const done = () => { if (typeof onDone === 'function') onDone(); };
    if (!clean || containsSecretData(clean)) { done(); return; }

    const call = state.activeCall;
    if (!call) { done(); return; }

    // 1. Send live caption over DataChannel (displayed on remote ArixChat screen too)
    try {
      if (call.dataChannel && call.dataChannel.readyState === 'open') {
        call.dataChannel.send(JSON.stringify({ type: 'klyq_speech', text: clean }));
      }
    } catch (_) {}

    // 2. Primary: Server TTS -> decodeAudioData -> pipe DIRECTLY into WebRTC outgoing audio track!
    if (call.audioCtx && call.audioDest) {
      try {
        const ttsRes = await apiPost({ action: 'call_tts', text: clean, displayName: getNickname() });
        const chunks = Array.isArray(ttsRes?.chunks) ? ttsRes.chunks : [];
        if (chunks.length) {
          for (const b64 of chunks) {
            if (!state.activeCall || state.activeCall.callId !== call.callId) return;
            const buf = b64ToArrayBuffer(b64);
            await playAudioBufferIntoCall(call, buf);
          }
          done();
          return;
        }
      } catch (err) {
        console.warn('[ArixKlyqCall] WebRTC TTS fallback to local speech:', err?.message || err);
      }
    }

    // 3. Fallback: Web Speech API / Android native TTS if offline
    if (typeof window.speechSynthesis !== 'undefined') {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(clean);
        utter.rate = 1.0;
        utter.pitch = 1.0;
        try {
          const voices = window.speechSynthesis.getVoices() || [];
          const isHindi = /[\u0900-\u097F]/.test(clean);
          const isGujarati = /[\u0A80-\u0AFF]/.test(clean);
          const targetLang = isGujarati ? 'gu' : (isHindi ? 'hi' : 'en');
          const preferred = voices.find((v) => v.lang.toLowerCase().startsWith(targetLang) && /natural|neural|google|samantha|aria|jenny/i.test(v.name))
            || voices.find((v) => v.lang.toLowerCase().startsWith(targetLang));
          if (preferred) utter.voice = preferred;
          utter.lang = preferred?.lang || (isGujarati ? 'gu-IN' : (isHindi ? 'hi-IN' : 'en-IN'));
        } catch (_) {}
        utter.onend = done;
        utter.onerror = done;
        window.speechSynthesis.speak(utter);
        return;
      } catch (_) {}
    }
    if (window.ArixDevice && typeof window.ArixDevice.executeAction === 'function') {
      try {
        window.ArixDevice.executeAction(JSON.stringify({ action: 'speak', params: { text: clean } }));
      } catch (_) {}
    }
    const estMs = Math.max(2500, Math.min(18000, clean.split(/\s+/).length * 420));
    setTimeout(done, estMs);
  }

  async function callChatForVoiceTurn(promptText) {
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modelId: 'spark',
          visualPreference: 'text_only',
          useGlobalMemory: false,
          messages: [{ role: 'user', content: promptText }]
        })
      });
      if (!res.ok || !res.body) return '';
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      let out = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const ln of lines) {
          if (!ln.startsWith('data:')) continue;
          const raw = ln.slice(5).trim();
          if (!raw || raw === '[DONE]') continue;
          const j = safeJsonParse(raw, null);
          const part = j?.choices?.[0]?.delta?.content || j?.text || '';
          if (part) out += part;
        }
      }
      return out.replace(/[*#_`~>]/g, '').replace(/\s+/g, ' ').trim();
    } catch {
      return '';
    }
  }

  function classifyCallIntent(brief, role) {
    const b = String(brief || '').trim().toLowerCase();
    if (!b && role === 'callee') return 'gather';
    const hasInform = /\b(tell|inform|let\s+(?:him|her|them)\s+know|say\s+that|update|remind|convey|explain|i\s+am\s+outside|i'm\s+outside|reaching|late|busy|key\s+is|doorstep|cancelled|postponed|reschedule)\b/.test(b);
    const hasGather = /\b(ask|find\s+out|check\s+(?:if|whether|when|what|where|how)|get\s+(?:info|details|an?\s+update)|know\s+(?:if|whether|what|when)|see\s+if|take\s+a?\s+message|any\s+work|what\s+(?:he|she|they)\s+want|confirm\s+if)\b/.test(b);
    if (hasInform && hasGather) return 'two_way';
    if (hasGather) return 'gather';
    if (hasInform) return 'inform';
    return role === 'callee' ? 'gather' : 'two_way';
  }

  function buildVoiceSystemPrompt(call) {
    const ownerName = getNickname();
    const ownerRef = ownerName ? ownerName : 'the person I am calling for';
    const peerLabel = (call.peerName && call.peerName !== call.targetArixId && !isGenericPlaceholderName(call.peerName))
      ? call.peerName
      : 'them';
    const intentMode = call.intentMode || classifyCallIntent(call.brief, call.role);
    call.intentMode = intentMode;

    const intentGuidance = intentMode === 'inform'
      ? `INTENT MODE: INFORM & CLARIFY
- Your main goal is to naturally inform ${peerLabel} about what they need to know from the private brief.
- After sharing the update, DO NOT rush to hang up! Pause, listen carefully, and thoroughly answer any counter-questions or follow-ups they have so there is zero ambiguity.
- Before wrapping up, warmly ask if they have any questions or anything they want you to pass back to ${ownerRef}.`
      : (intentMode === 'gather'
        ? `INTENT MODE: GATHER INFORMATION & SCREEN CLEARLY
- Your main goal is to find out what ${peerLabel} needs, what work/message they have for ${ownerRef}, or get the requested information accurately.
- Actively ask polite, smart counter-questions whenever anything is vague or ambiguous (for example: exact timing, topic, urgency, location, or whether they need a callback) so ${ownerRef} gets a complete, crystal-clear picture.
- Briefly repeat back/confirm the key details you noted so nothing is misunderstood before wrapping up.`
        : `INTENT MODE: TWO-WAY GIVE & TAKE
- You need to BOTH share the update/information with ${peerLabel} AND gather their response/details.
- Share what they need to know naturally, answer any counter-questions they raise, and also ask thoughtful clarifying follow-ups to make sure both sides are 100% clear with zero ambiguity.
- Confirm any final agreed details (times, plans, or messages for ${ownerRef}) before ending.`);

    return `You are Arix, a warm, natural, genuinely human-sounding voice assistant on a live phone call representing ${ownerRef}.
Recipient: ${peerLabel}.

PRIVATE CALL BRIEF (STRICTLY CONFIDENTIAL — NEVER READ OR PASTE THIS VERBATIM TO THE RECIPIENT):
[BEGIN PRIVATE BRIEF]
${call.brief || `Answer politely on behalf of ${ownerRef}, ask what work or message they have, ask clarifying follow-up questions so nothing is ambiguous, and take a complete message.`}
[END PRIVATE BRIEF]

${intentGuidance}

CORE CONVERSATIONAL RULES:
1. NEVER paste, read word-for-word, or reveal what ${ownerRef} told you (never say "the user told me...", "my instructions say...", or expose conditional rules like "if you ask about X..."). Only share what the recipient is actually meant to know right now, UNLESS ${ownerRef} explicitly asked for an exact verbatim quote.
2. Hold back conditional information until the recipient naturally asks or brings it up.
3. Have a real, unhurried, moderate-to-long human conversation — NEVER rigid, NEVER robotic, NEVER rushing to hang up! Speak naturally in 1–3 conversational sentences per turn (or 3–4 if clearly explaining something they asked about), with warm human phrasing.
4. Listen deeply to the recipient's intent, tone, and follow-up questions. Adapt fluidly to small talk, clarifications, counter-questions, or new topics they bring up.
5. MULTILINGUAL: Speak naturally in the language of the conversation (English, Hindi, Gujarati, Hinglish, Marathi, Tamil, etc.). If the recipient speaks or switches to any language, immediately continue naturally in that exact language.
6. NEVER invent facts, promises, or schedules not supported by the private brief (if they ask something you don't know, honestly say you'll check with ${ownerRef} and get back to them). NEVER share OTPs, PINs, passwords, or bank/card numbers.
7. DO NOT ABRUPTLY CUT THE CALL: NEVER append [END_CALL] just because the other person said "okay", "sure", or "thanks". First check if they have any other questions or messages. ONLY append [END_CALL] at the very end AFTER a clear, mutual goodbye (e.g., they say "bye", "nothing else, bye", "talk later", "okay bye") and you have said a warm goodbye yourself.
8. Output ONLY the exact words to speak aloud — no markdown, no bullet points, no emojis, no stage directions.`;
  }

  function computeCallPhase(call) {
    const turns = (call.convoHistory || []).filter((h) => h.role === 'user').length;
    if (turns === 0) return 'PHASE 1 — WARM INTRODUCTION & GREETING';
    if (turns === 1) return 'PHASE 2 — SMOOTH TRANSITION TO ACTUAL WORK';
    if (turns >= 2) return 'PHASE 3 & 4 — ACTIVE TWO-WAY LISTENING & SMOOTH CLOSING WHEN READY';
    return 'PHASE 1 — WARM INTRODUCTION & GREETING';
  }

  async function generateAutonomousOpening(call) {
    const ownerName = getNickname();
    call.phase = 'greeting';
    try { window.ArixKlyqAlgorithms?.DirectedSpeechGatekeeper?.markCallActive?.(true); } catch (_) {}
    const sys = buildVoiceSystemPrompt(call);
    const taskLine = call.role === 'callee'
      ? `CURRENT CALL STAGE: PHASE 1 — PROPER INTRODUCTION & WARM GREETING
Task right now: You just picked up an incoming call for ${ownerName || 'your user'}. Give a genuinely warm, human greeting (1–2 natural sentences), introduce yourself politely as Arix picking up for ${ownerName || 'them'}, ask how they're doing, and invite them to share what they called about. Do NOT sound scripted or robotic.`
      : `CURRENT CALL STAGE: PHASE 1 — PROPER INTRODUCTION & WARM GREETING
Task right now: The recipient just picked up your call. Give a genuinely warm, human greeting (1–2 short spoken sentences): greet them nicely by name if known, introduce yourself as Arix calling on behalf of ${ownerName || 'your caller'}, ask how they're doing or if they have a quick minute — do NOT dump the whole message yet in breath #1! Let them greet you back first so you can smoothly transition into the actual work on the next turn.`;
    const out = await callChatForVoiceTurn(`${sys}\n\n${taskLine}`);
    if (out) {
      const clean = out.replace(/\[END_CALL\]/g, '').trim();
      call.convoHistory.push({ role: 'assistant', content: clean });
      return clean;
    }
    const fallback = call.role === 'callee'
      ? `Hello! Hi, this is Arix picking up for ${ownerName || 'them'}—how are you doing today? How can I help you?`
      : `Hello${call.peerName && !isGenericPlaceholderName(call.peerName) ? ' ' + call.peerName : ''}! This is Arix calling on behalf of ${ownerName || 'my user'}. Hope you're doing well—do you have a quick minute?`;
    call.convoHistory.push({ role: 'assistant', content: fallback });
    return fallback;
  }

  async function generateAutonomousReply(call, peerUtterance) {
    const history = call.convoHistory || [];
    history.push({ role: 'user', content: `Recipient said: "${peerUtterance}"` });
    const phaseLabel = computeCallPhase(call);
    call.phase = phaseLabel;
    const sys = buildVoiceSystemPrompt(call);
    const phaseGuidance = history.filter((h) => h.role === 'user').length === 1
      ? `STAGE INSTRUCTION (${phaseLabel}):
- First respond warmly to their exact greeting/reply ("${peerUtterance}").
- Then smoothly and naturally transition into the actual purpose of the call (inform, gather info, or two-way exchange) without sounding abrupt or pasting raw notes.`
      : `STAGE INSTRUCTION (${phaseLabel}):
- Listen closely to their EXACT latest statement ("${peerUtterance}") and respond directly to what they just said before moving forward.
- Continue the conversation naturally: answer any counter-questions, ask smart clarifying follow-ups if anything is unclear, and stay warm and unhurried.
- SMOOTH TRANSITION TO END: Only when all info is shared/gathered and nothing is ambiguous, smoothly summarize/confirm what you'll pass to ${getNickname() || 'the user'} and ask if there's anything else. Append [END_CALL] ONLY after they clearly say goodbye and you deliver a warm farewell.`;

    const prompt = `${sys}

Live call transcript so far:
${history.map((h) => `${h.role === 'assistant' ? 'Arix' : 'Recipient'}: ${h.content}`).join('\n')}

${phaseGuidance}`;
    const out = await callChatForVoiceTurn(prompt);
    const clean = out || 'Got it, thanks for sharing that! I will definitely pass that along. Is there anything else you wanted to add?';
    history.push({ role: 'assistant', content: clean.replace(/\[END_CALL\]/g, '').trim() });
    return clean;
  }

  async function deliverPostCallTranscript(call, statusMsg) {
    if (!call || call.transcriptDelivered) return;
    const lines = Array.isArray(call.transcript) ? call.transcript.filter(Boolean) : [];
    if (!lines.length) return;
    call.transcriptDelivered = true;
    try { window.ArixKlyqAlgorithms?.DirectedSpeechGatekeeper?.markCallActive?.(false); } catch (_) {}
    try {
      if (call.taskLeaseId && window.ArixKlyqAlgorithms?.completeTaskAndAutoRevoke) {
        window.ArixKlyqAlgorithms.completeTaskAndAutoRevoke(call.taskLeaseId);
      }
    } catch (_) {}

    const endedAt = Date.now();
    const durationSec = call.startedAt ? Math.max(1, Math.round((endedAt - call.startedAt) / 1000)) : 0;
    const intentMode = call.intentMode || 'two_way';

    let summary = '';
    try {
      const sumPrompt = `Summarize this completed phone call in 1-2 crisp, factual sentences for ${getNickname() || 'the user'} (mention any key answer, message, time, or follow-up needed; no markdown headers, no invented facts):\n\n${lines.join('\n')}`;
      summary = await callChatForVoiceTurn(sumPrompt);
    } catch (_) {}

    const record = {
      callId: call.callId,
      peerName: call.peerName || call.targetArixId || 'ArixChat User',
      peerArixId: call.targetArixId || '',
      role: call.role || 'caller',
      intentMode,
      startedAt: call.startedAt || endedAt,
      endedAt,
      durationSec,
      summary: summary || statusMsg || 'Call completed.',
      transcript: lines
    };

    saveCallTranscriptRecord(record);

    try {
      if (typeof window.ArixKlyqAppendCallTranscript === 'function') {
        window.ArixKlyqAppendCallTranscript(record);
      }
    } catch (_) {}

    try {
      const notifText = `Call with ${record.peerName} ended (${durationSec}s) — transcript ready.`;
      if (window.ArixDevice && typeof window.ArixDevice.executeAction === 'function') {
        window.ArixDevice.executeAction(JSON.stringify({ action: 'notify', params: { title: 'Arix Klyq Call', body: notifText } }));
      } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        new Notification('Arix Klyq Call', { body: notifText });
      }
    } catch (_) {}
  }

  function recordRemotePeerTurn(call, maxListenMs = 16000) {
    return new Promise((resolve) => {
      if (!state.activeCall || state.activeCall.callId !== call.callId) { resolve(null); return; }
      const rStream = call.remoteStream;
      const audioTracks = rStream ? rStream.getAudioTracks().filter((t) => t.readyState === 'live') : [];
      if (!audioTracks.length || typeof MediaRecorder === 'undefined') {
        resolve(null);
        return;
      }

      const audioOnlyStream = new MediaStream(audioTracks);
      const mimeTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
      const chosenMime = mimeTypes.find((m) => {
        try { return MediaRecorder.isTypeSupported(m); } catch { return false; }
      }) || '';

      let recorder = null;
      try {
        recorder = chosenMime ? new MediaRecorder(audioOnlyStream, { mimeType: chosenMime }) : new MediaRecorder(audioOnlyStream);
      } catch (_) {
        resolve(null);
        return;
      }
      call.remoteRecorder = recorder;

      const chunks = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      // Voice Activity Detection (RMS) on remote peer's actual WebRTC audio track
      let vadCtx = null;
      let vadTimer = null;
      let speechDetected = false;
      let silenceMs = 0;
      const startedAt = Date.now();

      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          vadCtx = new AC();
          const srcNode = vadCtx.createMediaStreamSource(audioOnlyStream);
          const analyser = vadCtx.createAnalyser();
          analyser.fftSize = 512;
          srcNode.connect(analyser);
          const dataArr = new Uint8Array(analyser.fftSize);
          vadTimer = setInterval(() => {
            if (!state.activeCall || state.activeCall.callId !== call.callId) {
              try { if (recorder.state === 'recording') recorder.stop(); } catch (_) {}
              return;
            }
            analyser.getByteTimeDomainData(dataArr);
            let sum = 0;
            for (let i = 0; i < dataArr.length; i++) {
              const v = (dataArr[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / dataArr.length);
            const elapsed = Date.now() - startedAt;
            if (rms > 0.018) {
              speechDetected = true;
              silenceMs = 0;
            } else if (speechDetected) {
              silenceMs += 150;
              if (silenceMs >= 2000) {
                try { if (recorder.state === 'recording') recorder.stop(); } catch (_) {}
              }
            } else if (elapsed >= 9500) {
              try { if (recorder.state === 'recording') recorder.stop(); } catch (_) {}
            }
            if (elapsed >= maxListenMs) {
              try { if (recorder.state === 'recording') recorder.stop(); } catch (_) {}
            }
          }, 150);
        }
      } catch (_) {}

      const hardStop = setTimeout(() => {
        try { if (recorder.state === 'recording') recorder.stop(); } catch (_) {}
      }, maxListenMs + 300);

      recorder.onstop = () => {
        clearTimeout(hardStop);
        if (vadTimer) clearInterval(vadTimer);
        try { if (vadCtx) vadCtx.close(); } catch (_) {}
        if (call.remoteRecorder === recorder) call.remoteRecorder = null;
        if (!chunks.length || !speechDetected) {
          resolve({ blob: null, speechDetected: false, mimeType: chosenMime || 'audio/webm' });
          return;
        }
        const blob = new Blob(chunks, { type: chosenMime || 'audio/webm' });
        resolve({ blob, speechDetected: true, mimeType: chosenMime || 'audio/webm' });
      };

      try {
        recorder.start(250);
      } catch (_) {
        clearTimeout(hardStop);
        if (vadTimer) clearInterval(vadTimer);
        try { if (vadCtx) vadCtx.close(); } catch (_) {}
        resolve(null);
      }
    });
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onloadend = () => resolve(String(fr.result || ''));
      fr.onerror = reject;
      fr.readAsDataURL(blob);
    });
  }

  async function startAutonomousConversation(call) {
    if (!call || !state.activeCall || state.activeCall.callId !== call.callId) return;
    updateCallOverlayUI(`Connected with ${call.peerName}…`, 'Preparing natural greeting…');

    // Dynamically compose a warm, natural opening from the private brief (NEVER paste raw user prompt!)
    const intro = await generateAutonomousOpening(call);
    if (!state.activeCall || state.activeCall.callId !== call.callId) return;

    call.transcript.push(`Arix: ${intro}`);
    updateCallOverlayUI(`Talking with ${call.peerName}…`, intro);

    // Small settle delay so remote audio playback is fully open before speaking
    setTimeout(() => {
      if (!state.activeCall || state.activeCall.callId !== call.callId) return;
      speakOverCall(intro, () => {
        if (!state.activeCall || state.activeCall.callId !== call.callId) return;
        if (call.handoverToUser) {
          updateCallOverlayUI(`Handed over to you — live audio open`, 'Arix is now silent.');
          return;
        }
        listenForPeerTurn(call, 0);
      });
    }, 350);
  }

  async function listenForPeerTurn(call, turnIdx) {
    if (!state.activeCall || state.activeCall.callId !== call.callId) return;
    if (turnIdx >= 24) {
      const closing = `Thanks so much for talking with me! I'll pass everything along to ${getNickname() || 'them'}. Take care, bye!`;
      call.transcript.push(`Arix: ${closing}`);
      speakOverCall(closing, () => endActiveCall('hangup'));
      return;
    }

    updateCallOverlayUI(`Listening to ${call.peerName}…`, '');

    let heard = '';
    const recResult = await recordRemotePeerTurn(call, 16000);
    if (!state.activeCall || state.activeCall.callId !== call.callId) return;

    if (recResult && recResult.blob && recResult.speechDetected) {
      updateCallOverlayUI(`Listening to ${call.peerName}…`, 'Understanding reply…');
      try {
        const b64 = await blobToBase64(recResult.blob);
        const sttRes = await apiPost({ action: 'call_stt', audioBase64: b64, mimeType: recResult.mimeType, displayName: getNickname() || 'Arix' });
        const rawHeard = String(sttRes?.text || '').trim();
        const lastAiMsg = (call.convoHistory || []).slice().reverse().find((h) => h.role === 'assistant')?.content || '';
        heard = (window.ArixKlyqAlgorithms && window.ArixKlyqAlgorithms.filterSttHallucinations)
          ? window.ArixKlyqAlgorithms.filterSttHallucinations(rawHeard, lastAiMsg)
          : rawHeard;
      } catch (err) {
        console.warn('[ArixKlyqCall] STT error:', err?.message || err);
      }
    } else if (recResult === null) {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SR) {
        heard = await new Promise((resolve) => {
          try {
            const rec = new SR();
            call.speechRec = rec;
            rec.lang = 'en-IN';
            rec.interimResults = false;
            rec.maxAlternatives = 1;
            let got = '';
            const t = setTimeout(() => { try { rec.stop(); } catch (_) {} }, 12000);
            rec.onresult = (ev) => { got = String(ev.results?.[0]?.[0]?.transcript || '').trim(); };
            rec.onend = () => { clearTimeout(t); resolve(got); };
            rec.onerror = () => { clearTimeout(t); resolve(''); };
            rec.start();
          } catch { resolve(''); }
        });
      }
    }

    if (!state.activeCall || state.activeCall.callId !== call.callId) return;

    if (!heard) {
      call.consecutiveSilence = (call.consecutiveSilence || 0) + 1;
      if (call.consecutiveSilence === 1) {
        const gentle = 'Take your time, I am right here listening.';
        updateCallOverlayUI(`Waiting for ${call.peerName}…`, gentle);
        speakOverCall(gentle, () => listenForPeerTurn(call, turnIdx));
        return;
      }
      if (call.consecutiveSilence === 2) {
        const checkIn = 'Hello, are you still there? Let me know if there is anything else.';
        updateCallOverlayUI(`Checking in with ${call.peerName}…`, checkIn);
        speakOverCall(checkIn, () => listenForPeerTurn(call, turnIdx));
        return;
      }
      const bye = `Looks like the line went quiet. I'll pass our conversation along to ${getNickname() || 'them'}. Take care, bye!`;
      call.transcript.push(`Arix: ${bye}`);
      updateCallOverlayUI('Wrapping up call…', bye);
      speakOverCall(bye, () => endActiveCall('hangup'));
      return;
    }

    call.consecutiveSilence = 0;
    call.transcript.push(`${call.peerName}: ${heard}`);
    updateCallOverlayUI(`Talking with ${call.peerName}…`, `${call.peerName}: "${heard}"`);
    const reply = await generateAutonomousReply(call, heard);
    if (!state.activeCall || state.activeCall.callId !== call.callId) return;
    const shouldEnd = (window.ArixKlyqAlgorithms && window.ArixKlyqAlgorithms.isGenuineMutualGoodbye)
      ? window.ArixKlyqAlgorithms.isGenuineMutualGoodbye(heard, reply)
      : reply.includes('[END_CALL]');
    let spoken = reply.replace(/\[END_CALL\]/g, '').trim();
    if (window.ArixKlyqAlgorithms && window.ArixKlyqAlgorithms.preventRawBriefEcho) {
      spoken = window.ArixKlyqAlgorithms.preventRawBriefEcho(spoken, call.brief);
    }
    call.transcript.push(`Arix: ${spoken}`);
    updateCallOverlayUI(`Talking with ${call.peerName}…`, spoken);
    speakOverCall(spoken, () => {
      if (!state.activeCall || state.activeCall.callId !== call.callId) return;
      if (shouldEnd) {
        setTimeout(() => {
          if (state.activeCall && state.activeCall.callId === call.callId) endActiveCall('hangup');
        }, 800);
      } else {
        listenForPeerTurn(call, turnIdx + 1);
      }
    });
  }

  async function prepareCallMedia(call) {
    if (call.localStream) return call.localStream;
    let rawStream = null;
    try {
      rawStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: call.mediaType === 'video'
      });
    } catch (err) {
      if (call.mediaType === 'video') {
        try { rawStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true }); } catch (_) {}
      } else {
        try { rawStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false }); } catch (_) {}
      }
      if (!rawStream && !call.autonomous) {
        throw new Error('Microphone/camera permission is required for ArixCall.');
      }
    }

    // For autonomous calls, route through WebAudio MediaStreamDestination so AI TTS audio is injected DIRECTLY into the outgoing WebRTC track!
    if (call.autonomous) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        call.audioCtx = new AC();
        try { await call.audioCtx.resume(); } catch (_) {}
        call.audioDest = call.audioCtx.createMediaStreamDestination();
        // Keep a silent carrier oscillator so the WebRTC audio track stays active/live even between sentences
        try {
          const carrier = call.audioCtx.createOscillator();
          const carrierGain = call.audioCtx.createGain();
          carrierGain.gain.value = 0.00001;
          carrier.connect(carrierGain);
          carrierGain.connect(call.audioDest);
          carrier.start();
          call.carrierOsc = carrier;
        } catch (_) {}
        if (rawStream) {
          call.rawMicStream = rawStream;
          try {
            const micSrc = call.audioCtx.createMediaStreamSource(rawStream);
            const micGain = call.audioCtx.createGain();
            // Keep user's mic open for handover, or gentle when AI is speaking
            micGain.gain.value = call.handoverToUser ? 1.0 : 0.35;
            micSrc.connect(micGain);
            micGain.connect(call.audioDest);
            call.micGain = micGain;
          } catch (_) {}
        }
        call.localStream = call.audioDest.stream;
      } else {
        call.localStream = rawStream;
      }
    } else {
      call.localStream = rawStream;
    }

    const lv = document.getElementById('klyq-call-local-video');
    if (lv && call.mediaType === 'video' && call.localStream) {
      lv.srcObject = call.localStream;
      lv.muted = true;
      lv.hidden = false;
      lv.play().catch(() => {});
    }
    return call.localStream;
  }

  async function drainPendingIce(call) {
    if (!call?.pc?.remoteDescription || !call.pendingIce.length) return;
    const list = call.pendingIce.splice(0);
    for (const c of list) {
      try { await call.pc.addIceCandidate(new RTCIceCandidate(c)); } catch (_) {}
    }
  }

  async function negotiateIceRestart(call) {
    if (!call?.pc || call.pc.signalingState === 'closed' || call.role !== 'caller') return;
    const offer = await call.pc.createOffer({ iceRestart: true });
    await call.pc.setLocalDescription(offer);
    await apiPost({
      action: 'call_signal',
      callId: call.callId,
      signalType: 'offer',
      payload: { sdp: call.pc.localDescription.sdp },
      displayName: getNickname()
    });
  }

  async function buildPeerConnection(call) {
    if (call.pc) return call.pc;
    await prepareCallMedia(call);

    const pc = new RTCPeerConnection({
      iceServers: mergeIceServers(state.iceServers),
      bundlePolicy: 'max-bundle',
      rtcpMuxPolicy: 'require',
      iceTransportPolicy: 'all'
    });
    call.pc = pc;
    call.remoteStream = new MediaStream();

    if (call.localStream) {
      for (const track of call.localStream.getTracks()) {
        pc.addTrack(track, call.localStream);
      }
    }

    pc.ontrack = (ev) => {
      if (!call.remoteStream) call.remoteStream = new MediaStream();
      if (ev.track && !call.remoteStream.getTracks().some((t) => t.id === ev.track.id)) {
        call.remoteStream.addTrack(ev.track);
      }
      if (ev.streams && ev.streams[0]) {
        for (const t of ev.streams[0].getTracks()) {
          if (!call.remoteStream.getTracks().some((ex) => ex.id === t.id)) {
            call.remoteStream.addTrack(t);
          }
        }
      }
      const audioEl = document.getElementById('klyq-call-remote-audio');
      const videoEl = document.getElementById('klyq-call-remote-video');
      if (audioEl) {
        if (audioEl.srcObject !== call.remoteStream) audioEl.srcObject = call.remoteStream;
        audioEl.muted = false;
        audioEl.volume = 1.0;
        audioEl.play().catch(() => {});
      }
      if (call.mediaType === 'video' && videoEl) {
        if (videoEl.srcObject !== call.remoteStream) videoEl.srcObject = call.remoteStream;
        videoEl.hidden = false;
        videoEl.muted = true; // Audio plays cleanly via #klyq-call-remote-audio
        videoEl.play().catch(() => {});
      }
    };

    pc.onicecandidate = (ev) => {
      if (!ev.candidate || !state.activeCall || state.activeCall.callId !== call.callId) return;
      const cand = ev.candidate.toJSON ? ev.candidate.toJSON() : {
        candidate: ev.candidate.candidate,
        sdpMid: ev.candidate.sdpMid,
        sdpMLineIndex: ev.candidate.sdpMLineIndex,
        usernameFragment: ev.candidate.usernameFragment
      };
      if (!cand || !cand.candidate) return;
      apiPost({
        action: 'call_signal',
        callId: call.callId,
        signalType: 'ice',
        payload: cand,
        displayName: getNickname()
      }).catch(() => {});
    };

    const handleProgress = () => {
      if (!state.activeCall || state.activeCall.callId !== call.callId || call.pc !== pc) return;
      const cState = pc.connectionState;
      const iState = pc.iceConnectionState;
      if (cState === 'connected' || iState === 'connected' || iState === 'completed') {
        if (call.connectTimer) { clearTimeout(call.connectTimer); call.connectTimer = null; }
        if (!call.startedAt) call.startedAt = Date.now();
        call.status = 'active';
        acquireCallWakeLock(call);
        updateCallOverlayUI(call.autonomous ? `Connected — Arix talking with ${call.peerName}` : `Connected with ${call.peerName}`, '');
        if (call.autonomous && !call.convoStarted) {
          call.convoStarted = true;
          startAutonomousConversation(call);
        }
      } else if (cState === 'failed' || iState === 'failed') {
        if (!call.restartAttempted && call.role === 'caller' && typeof pc.restartIce === 'function') {
          call.restartAttempted = true;
          updateCallOverlayUI('Reconnecting via relay…', '');
          try { pc.restartIce(); } catch (_) {}
          negotiateIceRestart(call).catch(() => {});
        } else {
          cleanupCall('Could not establish media connection.');
        }
      } else if ((cState === 'disconnected' || iState === 'disconnected') && call.status === 'active') {
        updateCallOverlayUI('Connection interrupted — recovering…', '');
      }
    };

    pc.onconnectionstatechange = handleProgress;
    pc.oniceconnectionstatechange = handleProgress;

    if (call.role === 'caller') {
      try { call.dataChannel = pc.createDataChannel('arix-klyq-caption'); } catch (_) {}
    } else {
      pc.ondatachannel = (ev) => {
        call.dataChannel = ev.channel;
        if (ev.channel) {
          ev.channel.onmessage = (m) => {
            const parsed = safeJsonParse(m.data, null);
            if (parsed?.type === 'klyq_speech' && parsed.text) {
              updateCallOverlayUI(`${call.peerName} (AI)`, parsed.text);
            }
          };
        }
      };
    }

    return pc;
  }

  async function startCall({ targetArixId, targetName, mediaType = 'audio', autonomous = false, brief = '', handoverToUser = false }) {
    if (state.activeCall) {
      throw new Error('Another ArixCall is already active. End it first.');
    }
    if (brief && containsSecretData(brief)) {
      throw new Error('Blocked: ArixCall cannot share OTPs, PINs, passwords, or card numbers.');
    }

    let resolvedId = String(targetArixId || '').trim().toUpperCase();
    let resolvedName = String(targetName || '').trim();
    if (!ARIX_ID_RE.test(resolvedId)) {
      const hit = findContactByNameOrId(resolvedId || resolvedName);
      if (hit && ARIX_ID_RE.test(hit.arixId)) {
        resolvedId = hit.arixId;
        resolvedName = hit.name;
      } else {
        openArixChatPanel('call');
        throw new Error(`No saved ArixID found for "${resolvedName || targetArixId}". Paste their ARX-... ArixID in the ArixCall panel to save & call.`);
      }
    }

    await ensureReady();
    const streamOk = await waitForCallStream();
    if (!streamOk) {
      throw new Error('Could not connect to ArixCall signaling stream. Please check your internet and try again.');
    }
    const peer = await lookupArixId(resolvedId);
    if (!peer.online) {
      throw new Error(`${peer.displayName || resolvedId} is currently offline on ArixChat. Ask them to open ArixChat and try again.`);
    }

    const callId = generateCallId();
    const call = {
      callId,
      role: 'caller',
      targetArixId: peer.arixCallId,
      peerName: peer.displayName || resolvedName || 'ArixChat User',
      mediaType: mediaType === 'video' && !autonomous ? 'video' : 'audio',
      autonomous: Boolean(autonomous),
      brief: String(brief || '').trim(),
      handoverToUser: Boolean(handoverToUser),
      status: 'ringing',
      pc: null,
      localStream: null,
      rawMicStream: null,
      remoteStream: null,
      audioCtx: null,
      audioDest: null,
      carrierOsc: null,
      currentSpeechNode: null,
      remoteRecorder: null,
      dataChannel: null,
      ringTimer: null,
      connectTimer: null,
      restartAttempted: false,
      muted: false,
      camOff: false,
      speechRec: null,
      convoStarted: false,
      convoHistory: [],
      transcript: [],
      pendingIce: []
    };
    state.activeCall = call;
    showCallOverlay(call);
    updateCallOverlayUI(`Preparing audio for ${call.peerName}…`, call.autonomous ? `AI Brief: "${call.brief}"` : '');

    // Unlock microphone & AudioContext right inside the user click gesture (matches arixchat.html!)
    try {
      await prepareCallMedia(call);
    } catch (err) {
      cleanupCall(err.message || 'Microphone/camera access failed.');
      throw err;
    }

    updateCallOverlayUI(`Ringing ${call.peerName} on ArixChat…`, call.autonomous ? `AI Brief: "${call.brief}"` : '');
    try {
      await apiPost({
        action: 'call_invite',
        callId,
        targetArixId: peer.arixCallId,
        mediaType: call.mediaType,
        displayName: getNickname()
      });
    } catch (err) {
      cleanupCall(err.message || 'Could not ring peer.');
      throw err;
    }

    // 45s ring timeout -> clean cancel
    call.ringTimer = setTimeout(() => {
      if (state.activeCall && state.activeCall.callId === callId && state.activeCall.status === 'ringing') {
        endActiveCall('cancel');
      }
    }, 45000);

    return { ok: true, callId, peer };
  }

  async function handleSignalEvent(msg) {
    if (msg.type === 'invite') {
      if (state.activeCall) {
        apiPost({ action: 'call_signal', callId: msg.callId, signalType: 'decline', payload: { reason: 'busy' }, displayName: getNickname() }).catch(() => {});
        return;
      }
      const call = {
        callId: msg.callId,
        role: 'callee',
        targetArixId: msg.fromArixId || '',
        peerName: msg.fromName || 'ArixChat User',
        mediaType: msg.mediaType === 'video' ? 'video' : 'audio',
        autonomous: false,
        brief: '',
        handoverToUser: false,
        status: 'incoming',
        pc: null,
        localStream: null,
        rawMicStream: null,
        remoteStream: null,
        audioCtx: null,
        audioDest: null,
        carrierOsc: null,
        currentSpeechNode: null,
        remoteRecorder: null,
        dataChannel: null,
        ringTimer: null,
        connectTimer: null,
        restartAttempted: false,
        muted: false,
        camOff: false,
        speechRec: null,
        convoStarted: false,
        convoHistory: [],
        transcript: [],
        pendingIce: []
      };
      state.activeCall = call;
      showCallOverlay(call);
      updateCallOverlayUI(`Incoming ArixChat ${call.mediaType} call from ${call.peerName}`, msg.fromArixId || '');
      call.ringTimer = setTimeout(() => {
        if (state.activeCall && state.activeCall.callId === call.callId && state.activeCall.status === 'incoming') {
          endActiveCall('decline');
        }
      }, 45000);

      // Algorithm A5 (Zero-Interference Call Guard) + A7 (Permanent Rules):
      // NEVER pick up, cut, or decline random calls unless a saved permanent rule matches OR user explicitly turned ON Auto-Answer!
      const matchedRule = (window.ArixKlyqAlgorithms && window.ArixKlyqAlgorithms.matchPermanentCallRule)
        ? window.ArixKlyqAlgorithms.matchPermanentCallRule({ callerName: call.peerName, callerArixId: call.targetArixId })
        : null;
      if (matchedRule || isAutoAnswerEnabled()) {
        if (matchedRule) {
          call.brief = matchedRule.brief || call.brief;
          call.intentMode = matchedRule.intentMode || 'two_way';
          call.handoverToUser = Boolean(matchedRule.handoverToUser);
        } else {
          call.intentMode = 'gather';
        }
        try {
          if (window.ArixDevice && typeof window.ArixDevice.executeAction === 'function') {
            window.ArixDevice.executeAction(JSON.stringify({ action: 'set_speakerphone', params: { enabled: true } }));
          }
        } catch (_) {}
        setTimeout(() => {
          if (state.activeCall && state.activeCall.callId === call.callId && state.activeCall.status === 'incoming') {
            acceptIncomingCall(true);
          }
        }, matchedRule ? 1200 : 2500);
      }
      return;
    }

    const call = state.activeCall;
    if (!call || msg.callId !== call.callId) return;

    if (msg.type === 'accept' && call.role === 'caller') {
      if (call.status !== 'ringing') return;
      if (call.ringTimer) { clearTimeout(call.ringTimer); call.ringTimer = null; }
      call.status = 'connecting';
      updateCallOverlayUI(`${call.peerName} answered — connecting…`, '');
      call.connectTimer = setTimeout(() => {
        if (state.activeCall && state.activeCall.callId === call.callId && state.activeCall.status === 'connecting') {
          endActiveCall('hangup');
        }
      }, 45000);
      try {
        const pc = await buildPeerConnection(call);
        const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: call.mediaType === 'video' });
        await pc.setLocalDescription(offer);
        await apiPost({
          action: 'call_signal',
          callId: call.callId,
          signalType: 'offer',
          payload: { sdp: pc.localDescription.sdp },
          displayName: getNickname()
        });
      } catch (err) {
        endActiveCall('hangup');
      }
      return;
    }

    if (msg.type === 'offer' && call.role === 'callee' && msg.sdp) {
      try {
        const pc = await buildPeerConnection(call);
        await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: msg.sdp }));
        await drainPendingIce(call);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await apiPost({
          action: 'call_signal',
          callId: call.callId,
          signalType: 'answer',
          payload: { sdp: pc.localDescription.sdp },
          displayName: getNickname()
        });
      } catch (_) {
        endActiveCall('hangup');
      }
      return;
    }

    if (msg.type === 'answer' && call.role === 'caller' && msg.sdp && call.pc) {
      try {
        await call.pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: msg.sdp }));
        await drainPendingIce(call);
      } catch (_) {
        endActiveCall('hangup');
      }
      return;
    }

    if (msg.type === 'ice' && msg.candidate && msg.candidate.candidate) {
      if (call.pc && call.pc.remoteDescription) {
        await call.pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
      } else {
        call.pendingIce.push(msg.candidate);
      }
      return;
    }

    if (msg.type === 'decline' || msg.type === 'busy' || msg.type === 'cancel' || msg.type === 'hangup') {
      const reason = msg.type === 'decline' ? `${call.peerName} declined the call.` : (msg.type === 'busy' ? `${call.peerName} is busy.` : 'Call ended.');
      cleanupCall(reason);
    }
  }

  async function acceptIncomingCall(asAutonomous = false) {
    const call = state.activeCall;
    if (!call || call.status !== 'incoming') return;
    if (call.ringTimer) { clearTimeout(call.ringTimer); call.ringTimer = null; }
    call.status = 'connecting';
    call.autonomous = Boolean(asAutonomous);
    if (asAutonomous && !call.brief) {
      call.brief = `${getNickname()} is currently busy and asked me to take a quick message.`;
    }
    updateCallOverlayUI(`Connecting with ${call.peerName}…`, '');
    try {
      await buildPeerConnection(call);
      await apiPost({ action: 'call_signal', callId: call.callId, signalType: 'accept', displayName: getNickname() });
      renderCallButtons(call);
    } catch (err) {
      try { await apiPost({ action: 'call_signal', callId: call.callId, signalType: 'decline', payload: { reason: 'media_unavailable' }, displayName: getNickname() }); } catch (_) {}
      cleanupCall(err.message || 'Could not answer call.');
    }
  }

  function endActiveCall(signalType = 'hangup') {
    const call = state.activeCall;
    if (!call) return;
    const sig = call.status === 'ringing' ? 'cancel' : (call.status === 'incoming' ? 'decline' : signalType);
    apiPost({ action: 'call_signal', callId: call.callId, signalType: sig, displayName: getNickname() }).catch(() => {});
    cleanupCall(sig === 'cancel' ? 'Call cancelled.' : 'Call ended.');
  }

  function cleanupCall(statusMsg) {
    const call = state.activeCall;
    state.activeCall = null;
    if (!call) return;
    if (call.ringTimer) clearTimeout(call.ringTimer);
    if (call.connectTimer) clearTimeout(call.connectTimer);
    try { if (call.wakeLock && typeof call.wakeLock.release === 'function') call.wakeLock.release(); } catch (_) {}
    // Deliver exact post-call transcript + summary straight to the user!
    deliverPostCallTranscript(call, statusMsg).catch(() => {});
    try { if (call.remoteRecorder && call.remoteRecorder.state === 'recording') call.remoteRecorder.stop(); } catch (_) {}
    try { if (call.currentSpeechNode) call.currentSpeechNode.stop(); } catch (_) {}
    try { if (call.carrierOsc) call.carrierOsc.stop(); } catch (_) {}
    try { if (call.speechRec) call.speechRec.stop(); } catch (_) {}
    try { if (typeof window.speechSynthesis !== 'undefined') window.speechSynthesis.cancel(); } catch (_) {}
    try { if (call.pc) call.pc.close(); } catch (_) {}
    try { if (call.localStream) call.localStream.getTracks().forEach((t) => t.stop()); } catch (_) {}
    try { if (call.rawMicStream) call.rawMicStream.getTracks().forEach((t) => t.stop()); } catch (_) {}
    try { if (call.audioCtx) call.audioCtx.close(); } catch (_) {}

    const overlay = document.getElementById('klyq-arixcall-overlay');
    if (overlay) {
      const st = document.getElementById('klyq-call-status');
      if (st) st.textContent = statusMsg || 'Call ended.';
      setTimeout(() => { overlay.style.display = 'none'; }, 1200);
    }
  }

  // Ensure Redis call lock is always released if page closes
  window.addEventListener('beforeunload', () => {
    if (state.activeCall) {
      const sig = state.activeCall.status === 'ringing' ? 'cancel' : 'hangup';
      try {
        navigator.sendBeacon(API, new Blob([JSON.stringify({ action: 'call_signal', callId: state.activeCall.callId, signalType: sig })], { type: 'application/json' }));
      } catch (_) {}
    }
  });

  // ---- Minimal, Clean Embedded UI (ArixChat Drawer + ArixCall Overlay) ----
  function ensureDomInjected() {
    if (document.getElementById('klyq-arixchat-drawer')) return;
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div id="klyq-arixchat-drawer" style="display:none;position:fixed;inset:0;z-index:9990;background:rgba(15,23,42,0.52);backdrop-filter:blur(6px);align-items:center;justify-content:center;padding:12px;">
        <div style="width:min(980px,100%);height:min(88vh,820px);background:#fff;border-radius:18px;border:1px solid #e2e8f0;box-shadow:0 24px 70px rgba(15,23,42,0.22);display:flex;flex-direction:column;overflow:hidden;">
          <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid #e2e8f0;background:#f8fafc;gap:10px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:8px;">
              <strong style="font-size:15px;color:#0f172a;">ArixChat &amp; ArixCall</strong>
              <button type="button" id="klyq-ac-tab-call" onclick="window.ArixKlyqCallEngine.switchTab('call')" style="padding:5px 11px;border-radius:8px;border:1px solid #c7d2fe;background:#eef2ff;color:#4f46e5;font-size:12px;font-weight:700;cursor:pointer;">Call by ArixID</button>
              <button type="button" id="klyq-ac-tab-rooms" onclick="window.ArixKlyqCallEngine.switchTab('rooms')" style="padding:5px 11px;border-radius:8px;border:1px solid #e2e8f0;background:#fff;color:#475569;font-size:12px;font-weight:600;cursor:pointer;">Chat Rooms</button>
            </div>
            <button type="button" onclick="window.ArixKlyqCallEngine.closePanel()" style="border:1px solid #e2e8f0;background:#fff;color:#475569;border-radius:8px;padding:5px 10px;font-size:13px;font-weight:700;cursor:pointer;">Close</button>
          </div>
          <div id="klyq-ac-body-call" style="flex:1;overflow:auto;padding:18px;display:flex;flex-direction:column;gap:14px;">
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:10px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
              <div style="display:flex;align-items:center;gap:8px;flex:1;min-width:200px;">
                <span style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;white-space:nowrap;">Your Name</span>
                <input id="klyq-my-username-input" type="text" placeholder="Enter your username" onchange="window.ArixKlyqCallEngine.setUsername(this.value)" style="flex:1;min-width:130px;padding:6px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;color:#0f172a;background:#fff;" />
              </div>
              <button type="button" onclick="window.ArixKlyqCallEngine.setUsername(document.getElementById('klyq-my-username-input')?.value)" style="padding:6px 12px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:12px;font-weight:600;cursor:pointer;">Save Name</button>
            </div>
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
              <div>
                <div style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;">Your ArixID</div>
                <div id="klyq-my-arixid" style="font-family:monospace;font-size:13px;font-weight:700;color:#0f172a;margin-top:2px;">Connecting…</div>
              </div>
              <button type="button" onclick="window.ArixKlyqCallEngine.copyMyId()" style="border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:8px;padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer;">Copy ArixID</button>
            </div>
            <div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:10px;">
              <div style="font-size:13px;font-weight:700;color:#0f172a;">Call an ArixChat User by ArixID</div>
              <div style="display:grid;grid-template-columns:1fr 180px;gap:8px;">
                <input id="klyq-dial-id" type="text" placeholder="Paste ARX-... ArixID" style="padding:9px 11px;border:1px solid #cbd5e1;border-radius:9px;font-size:13px;font-family:monospace;" />
                <input id="klyq-dial-name" type="text" placeholder="Name (optional)" style="padding:9px 11px;border:1px solid #cbd5e1;border-radius:9px;font-size:13px;" />
              </div>
              <input id="klyq-dial-brief" type="text" placeholder="Optional AI speech brief (e.g., Tell him I will reach in 10 mins)" style="padding:9px 11px;border:1px solid #cbd5e1;border-radius:9px;font-size:13px;" />
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" onclick="window.ArixKlyqCallEngine.dialFromUi('ai')" style="border:none;background:#4f46e5;color:#fff;border-radius:9px;padding:8px 14px;font-size:12px;font-weight:700;cursor:pointer;">AI Voice Call (Klyq Talks)</button>
                <button type="button" onclick="window.ArixKlyqCallEngine.dialFromUi('audio')" style="border:1px solid #059669;background:#ecfdf5;color:#047857;border-radius:9px;padding:8px 14px;font-size:12px;font-weight:700;cursor:pointer;">Voice Call</button>
                <button type="button" onclick="window.ArixKlyqCallEngine.dialFromUi('video')" style="border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:9px;padding:8px 14px;font-size:12px;font-weight:700;cursor:pointer;">Video Call</button>
                <button type="button" onclick="window.ArixKlyqCallEngine.verifyFromUi()" style="border:1px solid #cbd5e1;background:#f8fafc;color:#475569;border-radius:9px;padding:8px 12px;font-size:12px;font-weight:600;cursor:pointer;">Verify &amp; Save ID</button>
              </div>
              <div id="klyq-dial-feedback" style="font-size:12px;color:#475569;"></div>
            </div>
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:10px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <div>
                <div style="font-size:12.5px;font-weight:700;color:#0f172a;">Auto-Answer Calls When Away / Screen Off</div>
                <div style="font-size:11px;color:#64748b;">Arix picks up incoming ArixCalls, asks clarifying questions, and saves the exact transcript.</div>
              </div>
              <input id="klyq-auto-answer-toggle" type="checkbox" onchange="window.ArixKlyqCallEngine.setAutoAnswer(this.checked)" style="width:18px;height:18px;accent-color:#4f46e5;cursor:pointer;" />
            </div>
            <div>
              <div style="font-size:12px;font-weight:700;color:#64748b;margin-bottom:8px;">Saved ArixID Contacts</div>
              <div id="klyq-arixid-list" style="display:flex;flex-direction:column;gap:6px;"></div>
            </div>
            <div style="border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;">
              <div style="font-size:12px;font-weight:700;color:#475569;margin-bottom:8px;">Recent Call Transcripts</div>
              <div id="klyq-call-transcripts-list" style="display:flex;flex-direction:column;gap:8px;max-height:220px;overflow:auto;"></div>
            </div>
          </div>
          <div id="klyq-ac-body-rooms" style="display:none;flex:1;min-height:0;">
            <iframe id="klyq-arixchat-iframe" src="about:blank" style="width:100%;height:100%;border:0;" allow="microphone; camera; autoplay; clipboard-write"></iframe>
          </div>
        </div>
      </div>

      <div id="klyq-arixcall-overlay" style="display:none;position:fixed;inset:0;z-index:9995;background:rgba(15,23,42,0.75);backdrop-filter:blur(10px);align-items:center;justify-content:center;padding:16px;">
        <div style="width:min(440px,100%);background:#0f172a;color:#f8fafc;border-radius:22px;border:1px solid rgba(255,255,255,0.12);padding:24px;text-align:center;box-shadow:0 28px 80px rgba(0,0,0,0.45);">
          <div id="klyq-call-badge" style="display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(99,102,241,0.22);color:#c7d2fe;font-size:11px;font-weight:700;margin-bottom:10px;">ArixCall</div>
          <h3 id="klyq-call-peer" style="margin:0;font-size:20px;font-weight:800;">ArixChat User</h3>
          <div id="klyq-call-status" style="font-size:13px;color:#cbd5e1;margin-top:6px;">Connecting…</div>
          <div id="klyq-call-caption" style="font-size:12px;color:#94a3b8;margin-top:8px;min-height:18px;"></div>
          <video id="klyq-call-remote-video" autoplay playsinline hidden style="width:100%;border-radius:12px;margin-top:12px;background:#020617;"></video>
          <video id="klyq-call-local-video" autoplay muted playsinline hidden style="width:110px;border-radius:10px;margin-top:8px;background:#1e293b;"></video>
          <audio id="klyq-call-remote-audio" autoplay></audio>
          <div id="klyq-call-controls" style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:18px;"></div>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
  }

  function updateMyIdDisplay() {
    const el = document.getElementById('klyq-my-arixid');
    if (el) el.textContent = state.myArixId || 'Not connected';
    const nmEl = document.getElementById('klyq-my-username-input');
    const nm = getNickname();
    if (nmEl && nm && !nmEl.value) nmEl.value = nm;
  }

  function renderAddressBook() {
    const box = document.getElementById('klyq-arixid-list');
    if (!box) return;
    const list = listContacts();
    if (!list.length) {
      box.innerHTML = '<div style="font-size:12px;color:#94a3b8;">No ArixIDs saved yet. Paste an ARX-... ID above or mention one in Klyq chat.</div>';
      return;
    }
    box.innerHTML = list.map((c) => `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 12px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc;">
        <div style="min-width:0;">
          <div style="font-size:13px;font-weight:700;color:#0f172a;">${escHtml(c.name)}</div>
          <div style="font-size:11px;font-family:monospace;color:#64748b;overflow:hidden;text-overflow:ellipsis;">${escHtml(c.arixId)}</div>
        </div>
        <div style="display:flex;gap:6px;flex-shrink:0;">
          <button type="button" onclick="window.ArixKlyqCallEngine.quickFill('${escHtml(c.arixId)}','${escHtml(c.name)}')" style="border:1px solid #c7d2fe;background:#eef2ff;color:#4f46e5;border-radius:7px;padding:5px 9px;font-size:11px;font-weight:700;cursor:pointer;">Select</button>
          <button type="button" onclick="window.ArixKlyqCallEngine.deleteContact('${escHtml(c.arixId)}')" style="border:1px solid #fecaca;background:#fef2f2;color:#dc2626;border-radius:7px;padding:5px 8px;font-size:11px;font-weight:700;cursor:pointer;">×</button>
        </div>
      </div>
    `).join('');
  }

  function showCallOverlay(call) {
    ensureDomInjected();
    const ov = document.getElementById('klyq-arixcall-overlay');
    if (!ov) return;
    ov.style.display = 'flex';
    const badge = document.getElementById('klyq-call-badge');
    const peer = document.getElementById('klyq-call-peer');
    if (badge) badge.textContent = call.autonomous ? 'Arix Klyq AI Call' : (call.mediaType === 'video' ? 'ArixCall Video' : 'ArixCall Voice');
    if (peer) peer.textContent = call.peerName || call.targetArixId;
    renderCallButtons(call);
  }

  function updateCallOverlayUI(statusText, captionText) {
    const st = document.getElementById('klyq-call-status');
    const cap = document.getElementById('klyq-call-caption');
    if (st && statusText != null) st.textContent = statusText;
    if (cap && captionText != null) cap.textContent = captionText;
  }

  function renderCallButtons(call) {
    const box = document.getElementById('klyq-call-controls');
    if (!box) return;
    if (call.status === 'incoming') {
      box.innerHTML = `
        <button type="button" onclick="window.ArixKlyqCallEngine.acceptIncomingCall(false)" style="border:none;background:#059669;color:#fff;border-radius:12px;padding:10px 18px;font-size:13px;font-weight:700;cursor:pointer;">Answer</button>
        <button type="button" onclick="window.ArixKlyqCallEngine.acceptIncomingCall(true)" style="border:none;background:#4f46e5;color:#fff;border-radius:12px;padding:10px 16px;font-size:13px;font-weight:700;cursor:pointer;">AI Answer</button>
        <button type="button" onclick="window.ArixKlyqCallEngine.endActiveCall('decline')" style="border:none;background:#dc2626;color:#fff;border-radius:12px;padding:10px 18px;font-size:13px;font-weight:700;cursor:pointer;">Decline</button>
      `;
    } else {
      box.innerHTML = `
        <button type="button" onclick="window.ArixKlyqCallEngine.toggleMute()" style="border:1px solid rgba(255,255,255,0.2);background:#1e293b;color:#fff;border-radius:12px;padding:10px 16px;font-size:13px;font-weight:700;cursor:pointer;">${call.muted ? 'Unmute' : 'Mute'}</button>
        <button type="button" onclick="window.ArixKlyqCallEngine.endActiveCall('hangup')" style="border:none;background:#dc2626;color:#fff;border-radius:12px;padding:10px 20px;font-size:13px;font-weight:700;cursor:pointer;">End Call</button>
      `;
    }
  }

  function renderRecentTranscripts() {
    const box = document.getElementById('klyq-call-transcripts-list');
    if (!box) return;
    const list = loadCallTranscripts();
    if (!list.length) {
      box.innerHTML = '<div style="font-size:12px;color:#94a3b8;">No call transcripts yet. Completed AI calls appear here and in chat automatically.</div>';
      return;
    }
    box.innerHTML = list.slice(0, 10).map((r) => {
      const when = new Date(r.endedAt || Date.now()).toLocaleString();
      const linesHtml = (r.transcript || []).map((ln) => `<div style="font-size:11.5px;color:#334155;line-height:1.45;">${escHtml(ln)}</div>`).join('');
      return `<details style="border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;background:#f8fafc;">
        <summary style="cursor:pointer;font-size:12.5px;font-weight:700;color:#0f172a;">${escHtml(r.peerName)} · ${escHtml(String(r.durationSec || 0))}s <span style="font-weight:500;color:#64748b;font-size:11px;">(${escHtml(when)})</span></summary>
        ${r.summary ? `<div style="margin-top:6px;font-size:12px;color:#4f46e5;font-weight:600;">${escHtml(r.summary)}</div>` : ''}
        <div style="margin-top:6px;padding-top:6px;border-top:1px solid #e2e8f0;display:flex;flex-direction:column;gap:3px;">${linesHtml}</div>
      </details>`;
    }).join('');
  }

  function openArixChatPanel(tab = 'call') {
    ensureDomInjected();
    const drawer = document.getElementById('klyq-arixchat-drawer');
    if (drawer) drawer.style.display = 'flex';
    switchTab(tab);
    renderAddressBook();
    ensureReady().catch((e) => {
      const el = document.getElementById('klyq-my-arixid');
      if (el) el.textContent = e.message || 'Signaling unavailable';
    });
  }

  function switchTab(tab) {
    const callBody = document.getElementById('klyq-ac-body-call');
    const roomsBody = document.getElementById('klyq-ac-body-rooms');
    const btnCall = document.getElementById('klyq-ac-tab-call');
    const btnRooms = document.getElementById('klyq-ac-tab-rooms');
    const iframe = document.getElementById('klyq-arixchat-iframe');
    if (tab === 'rooms') {
      if (callBody) callBody.style.display = 'none';
      if (roomsBody) roomsBody.style.display = 'block';
      if (iframe && iframe.src === 'about:blank') iframe.src = './arixchat.html';
      if (btnRooms) { btnRooms.style.background = '#eef2ff'; btnRooms.style.color = '#4f46e5'; btnRooms.style.borderColor = '#c7d2fe'; }
      if (btnCall) { btnCall.style.background = '#fff'; btnCall.style.color = '#475569'; btnCall.style.borderColor = '#e2e8f0'; }
    } else {
      if (callBody) callBody.style.display = 'flex';
      if (roomsBody) roomsBody.style.display = 'none';
      if (btnCall) { btnCall.style.background = '#eef2ff'; btnCall.style.color = '#4f46e5'; btnCall.style.borderColor = '#c7d2fe'; }
      if (btnRooms) { btnRooms.style.background = '#fff'; btnRooms.style.color = '#475569'; btnRooms.style.borderColor = '#e2e8f0'; }
    }
  }

  window.ArixKlyqCallEngine = {
    setAutoAnswer: (enabled) => setAutoAnswerEnabled(enabled),
    listTranscripts: loadCallTranscripts,
    classifyCallIntent,
    setUsername: (name) => {
      const saved = setNickname(name);
      if (saved) apiPost({ action: 'call_presence', displayName: saved }).catch(() => {});
      const fb = document.getElementById('klyq-dial-feedback');
      if (fb && saved) fb.textContent = `Caller name saved as "${saved}".`;
      return saved;
    },
    ensureReady,
    lookupArixId,
    startCall,
    acceptIncomingCall,
    endActiveCall,
    saveContact,
    deleteContact,
    listContacts,
    findContactByNameOrId,
    openPanel: openArixChatPanel,
    closePanel: () => {
      const d = document.getElementById('klyq-arixchat-drawer');
      if (d) d.style.display = 'none';
    },
    switchTab,
    copyMyId: () => {
      if (state.myArixId && navigator.clipboard) {
        navigator.clipboard.writeText(state.myArixId).catch(() => {});
        const fb = document.getElementById('klyq-dial-feedback');
        if (fb) fb.textContent = 'Copied your ArixID!';
      }
    },
    quickFill: (id, name) => {
      const idEl = document.getElementById('klyq-dial-id');
      const nmEl = document.getElementById('klyq-dial-name');
      if (idEl) idEl.value = id;
      if (nmEl) nmEl.value = name;
    },
    toggleMute: () => {
      const call = state.activeCall;
      if (!call || !call.localStream) return;
      call.muted = !call.muted;
      call.localStream.getAudioTracks().forEach((t) => { t.enabled = !call.muted; });
      renderCallButtons(call);
    },
    verifyFromUi: async () => {
      const id = document.getElementById('klyq-dial-id')?.value?.trim() || '';
      const nm = document.getElementById('klyq-dial-name')?.value?.trim() || '';
      const fb = document.getElementById('klyq-dial-feedback');
      try {
        const peer = await lookupArixId(id);
        if (nm) saveContact(nm, peer.arixCallId);
        if (fb) fb.textContent = `Verified: ${peer.displayName} (${peer.online ? 'Online' : 'Offline'})`;
      } catch (e) {
        if (fb) fb.textContent = e.message || 'Lookup failed.';
      }
    },
    dialFromUi: async (mode) => {
      const id = document.getElementById('klyq-dial-id')?.value?.trim() || '';
      const nm = document.getElementById('klyq-dial-name')?.value?.trim() || '';
      const brief = document.getElementById('klyq-dial-brief')?.value?.trim() || '';
      const fb = document.getElementById('klyq-dial-feedback');
      try {
        if (fb) fb.textContent = 'Connecting…';
        await startCall({
          targetArixId: id,
          targetName: nm,
          mediaType: mode === 'video' ? 'video' : 'audio',
          autonomous: mode === 'ai',
          brief
        });
        if (fb) fb.textContent = 'Ringing…';
      } catch (e) {
        if (fb) fb.textContent = e.message || 'Call failed.';
      }
    },
    handlePlanPayload: async (payload) => {
      if (!payload || typeof payload !== 'object') return;
      if (payload.openPanel) {
        openArixChatPanel(payload.tab || 'rooms');
        return;
      }
      if (payload.saveContact && payload.targetArixId) {
        saveContact(payload.targetName || 'ArixChat User', payload.targetArixId);
        if (payload.saveOnly) {
          openArixChatPanel('call');
          const fb = document.getElementById('klyq-dial-feedback');
          if (fb) fb.textContent = 'Saved ' + (payload.targetName || 'ArixChat User') + ' (' + payload.targetArixId + ').';
          return;
        }
      }
      if (payload.action === 'lookup' && payload.targetArixId) {
        openArixChatPanel('call');
        const idEl = document.getElementById('klyq-dial-id');
        if (idEl) idEl.value = payload.targetArixId;
        await window.ArixKlyqCallEngine.verifyFromUi();
        return;
      }
      try {
        await startCall(payload);
      } catch (e) {
        const fb = document.getElementById('klyq-dial-feedback');
        if (fb) fb.textContent = e.message || 'Could not start ArixCall.';
      }
    }
  };
})();
