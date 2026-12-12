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

  const state = {
    myArixId: '',
    nickname: '',
    iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }],
    sse: null,
    presenceTimer: null,
    initialized: false,
    activeCall: null, // { callId, role, targetArixId, peerName, mediaType, autonomous, brief, handoverToUser, status, pc, localStream, remoteStream, audioCtx, ringTimer, muted, camOff, speechRec, convoHistory, transcript }
  };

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

  function getNickname() {
    if (state.nickname) return state.nickname;
    try {
      const saved = localStorage.getItem(NICK_KEY);
      if (saved && saved.trim()) { state.nickname = saved.trim().slice(0, 32); return state.nickname; }
      const prof = safeJsonParse(localStorage.getItem('Arix_user_profile') || '{}', {});
      if (prof && prof.name) { state.nickname = String(prof.name).trim().slice(0, 32); return state.nickname; }
    } catch (_) {}
    state.nickname = 'Arix Klyq User';
    return state.nickname;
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
    if (state.initialized && state.myArixId) return state.myArixId;
    const nick = getNickname();
    try {
      await apiPost({ action: 'session', nickname: nick });
    } catch (_) {}
    const pres = await apiPost({ action: 'call_presence', nickname: nick });
    state.myArixId = String(pres.arixCallId || '');
    if (Array.isArray(pres.iceServers) && pres.iceServers.length) {
      state.iceServers = pres.iceServers;
    }
    state.initialized = true;
    updateMyIdDisplay();
    startPresenceHeartbeat();
    connectCallStream();
    return state.myArixId;
  }

  function startPresenceHeartbeat() {
    if (state.presenceTimer) return;
    state.presenceTimer = setInterval(() => {
      if (document.hidden) return;
      apiPost({ action: 'call_presence', nickname: getNickname() }).catch(() => {});
    }, 40000);
  }

  function connectCallStream() {
    if (state.sse) return;
    try {
      const es = new EventSource(`${API}?action=call_stream`, { withCredentials: true });
      state.sse = es;
      es.onmessage = (ev) => {
        if (!ev.data) return;
        const msg = safeJsonParse(ev.data, null);
        if (!msg || !msg.type) return;
        handleSignalEvent(msg);
      };
      es.onerror = () => {
        try { es.close(); } catch (_) {}
        state.sse = null;
        setTimeout(() => {
          if (state.initialized) connectCallStream();
        }, 4000);
      };
    } catch (_) {}
  }

  async function lookupArixId(targetArixId) {
    await ensureReady();
    const clean = String(targetArixId || '').trim().toUpperCase();
    if (!ARIX_ID_RE.test(clean)) {
      throw new Error('Invalid ArixID format. Expected ARX- followed by 32 hex characters.');
    }
    const res = await apiPost({ action: 'call_lookup', targetArixId: clean });
    if (res.peer && res.peer.arixCallId) {
      saveContact(res.peer.displayName || 'ArixChat User', res.peer.arixCallId);
    }
    return res.peer;
  }

  // ---- WebRTC & Autonomous Speech Pipeline ----
  function speakOverCall(text, onDone) {
    const clean = String(text || '').replace(/[#*_`>~]/g, '').replace(/\s+/g, ' ').trim();
    if (!clean || containsSecretData(clean)) {
      if (typeof onDone === 'function') onDone();
      return;
    }
    // Play a soft WebRTC audio cue so remote peer hears connection chime
    try {
      const call = state.activeCall;
      if (call && call.audioCtx && call.audioDest) {
        const osc = call.audioCtx.createOscillator();
        const gain = call.audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 520;
        gain.gain.value = 0.04;
        osc.connect(gain);
        gain.connect(call.audioDest);
        osc.start();
        osc.stop(call.audioCtx.currentTime + 0.12);
      }
    } catch (_) {}

    // Send caption via DataChannel if open
    try {
      const call = state.activeCall;
      if (call && call.dataChannel && call.dataChannel.readyState === 'open') {
        call.dataChannel.send(JSON.stringify({ type: 'klyq_speech', text: clean }));
      }
    } catch (_) {}

    // Speak aloud via Web Speech API (and Android native speak fallback)
    if (typeof window.speechSynthesis !== 'undefined') {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(clean);
        utter.rate = 1.02;
        utter.pitch = 1.0;
        utter.onend = () => { if (typeof onDone === 'function') onDone(); };
        utter.onerror = () => { if (typeof onDone === 'function') onDone(); };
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
    setTimeout(() => { if (typeof onDone === 'function') onDone(); }, estMs);
  }

  async function generateAutonomousReply(call, peerUtterance) {
    const history = call.convoHistory || [];
    history.push({ role: 'user', content: `Caller/Peer said: "${peerUtterance}"` });
    const sys = `You are Arix Klyq on a live ArixChat voice call speaking on behalf of ${getNickname()}.
Your exact objective: ${call.brief}.
Rules:
- Reply in 1-2 short, natural spoken sentences (no markdown, no bullet points, no emojis).
- Stick strictly to the user's objective; never invent facts or share OTPs/PINs/passwords.
- If the objective is complete or the peer says goodbye/okay/thanks, end with [END_CALL].`;
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modelId: 'spark',
          visualPreference: 'text_only',
          useGlobalMemory: false,
          messages: [{ role: 'user', content: `${sys}\n\nConversation so far:\n${history.map((h) => `${h.role}: ${h.content}`).join('\n')}` }]
        })
      });
      if (!res.ok || !res.body) return 'Got it, thank you. Goodbye! [END_CALL]';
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
      const clean = out.trim() || 'Understood, thank you! [END_CALL]';
      history.push({ role: 'assistant', content: clean });
      return clean;
    } catch {
      return 'Understood, I will pass that along. Goodbye! [END_CALL]';
    }
  }

  function startAutonomousConversation(call) {
    if (!call || call.status !== 'active') return;
    const intro = call.brief
      ? `Hello ${call.peerName || ''}, this is Arix Klyq calling on behalf of ${getNickname()}. ${call.brief}`
      : `Hello ${call.peerName || ''}, this is Arix Klyq calling on behalf of ${getNickname()}.`;

    call.transcript.push(`Arix Klyq: ${intro}`);
    updateCallOverlayUI(`Speaking to ${call.peerName}…`, intro);

    speakOverCall(intro, () => {
      if (!state.activeCall || state.activeCall.callId !== call.callId) return;
      if (call.handoverToUser) {
        updateCallOverlayUI(`Handed over to you — live audio open`, 'Klyq is now silent.');
        return;
      }
      // Listen for peer reply if SpeechRecognition is available
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) {
        updateCallOverlayUI('Message delivered — ending call…', '');
        setTimeout(() => {
          if (state.activeCall && state.activeCall.callId === call.callId) endActiveCall('hangup');
        }, 2500);
        return;
      }
      listenForPeerTurn(call, 0);
    });
  }

  function listenForPeerTurn(call, turnIdx) {
    if (!state.activeCall || state.activeCall.callId !== call.callId) return;
    if (turnIdx >= 4) {
      speakOverCall('Thank you, goodbye!', () => endActiveCall('hangup'));
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { endActiveCall('hangup'); return; }
    try {
      const rec = new SR();
      call.speechRec = rec;
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      let heard = '';
      const silenceTimer = setTimeout(() => {
        try { rec.stop(); } catch (_) {}
      }, 9000);

      updateCallOverlayUI(`Listening to ${call.peerName}…`, '');
      rec.onresult = (ev) => {
        heard = String(ev.results?.[0]?.[0]?.transcript || '').trim();
      };
      rec.onend = async () => {
        clearTimeout(silenceTimer);
        if (!state.activeCall || state.activeCall.callId !== call.callId) return;
        if (!heard) {
          updateCallOverlayUI('Call complete — hanging up…', '');
          endActiveCall('hangup');
          return;
        }
        call.transcript.push(`${call.peerName}: ${heard}`);
        updateCallOverlayUI('Thinking of reply…', `${call.peerName}: "${heard}"`);
        const reply = await generateAutonomousReply(call, heard);
        const shouldEnd = reply.includes('[END_CALL]');
        const spoken = reply.replace(/\[END_CALL\]/g, '').trim();
        call.transcript.push(`Arix Klyq: ${spoken}`);
        updateCallOverlayUI(`Speaking to ${call.peerName}…`, spoken);
        speakOverCall(spoken, () => {
          if (!state.activeCall || state.activeCall.callId !== call.callId) return;
          if (shouldEnd) endActiveCall('hangup');
          else listenForPeerTurn(call, turnIdx + 1);
        });
      };
      rec.onerror = () => {
        clearTimeout(silenceTimer);
        if (state.activeCall && state.activeCall.callId === call.callId) endActiveCall('hangup');
      };
      rec.start();
    } catch {
      endActiveCall('hangup');
    }
  }

  async function buildPeerConnection(call) {
    const pc = new RTCPeerConnection({ iceServers: state.iceServers });
    call.pc = pc;

    // Acquire mic/camera (graceful AudioContext fallback for autonomous mode if mic permission denied)
    let localStream = null;
    try {
      localStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: call.mediaType === 'video'
      });
    } catch (err) {
      if (call.autonomous) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          call.audioCtx = new AC();
          call.audioDest = call.audioCtx.createMediaStreamDestination();
          localStream = call.audioDest.stream;
        }
      } else {
        throw new Error('Microphone/camera permission is required for ArixCall.');
      }
    }

    if (call.autonomous && !call.audioCtx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          call.audioCtx = new AC();
          call.audioDest = call.audioCtx.createMediaStreamDestination();
          if (localStream) {
            const micSrc = call.audioCtx.createMediaStreamSource(localStream);
            micSrc.connect(call.audioDest);
          }
          localStream = call.audioDest.stream;
        }
      } catch (_) {}
    }

    call.localStream = localStream;
    if (localStream) {
      localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));
      const lv = document.getElementById('klyq-call-local-video');
      if (lv && call.mediaType === 'video') {
        lv.srcObject = localStream;
        lv.hidden = false;
      }
    }

    pc.ontrack = (ev) => {
      const stream = ev.streams && ev.streams[0];
      if (!stream) return;
      call.remoteStream = stream;
      const audioEl = document.getElementById('klyq-call-remote-audio');
      const videoEl = document.getElementById('klyq-call-remote-video');
      if (call.mediaType === 'video' && videoEl) {
        videoEl.srcObject = stream;
        videoEl.hidden = false;
      } else if (audioEl) {
        audioEl.srcObject = stream;
        audioEl.play().catch(() => {});
      }
    };

    pc.onicecandidate = (ev) => {
      if (!ev.candidate || !state.activeCall || state.activeCall.callId !== call.callId) return;
      const c = ev.candidate;
      apiPost({
        action: 'call_signal',
        callId: call.callId,
        signalType: 'ice',
        payload: {
          candidate: c.candidate,
          sdpMid: c.sdpMid,
          sdpMLineIndex: c.sdpMLineIndex,
          usernameFragment: c.usernameFragment
        }
      }).catch(() => {});
    };

    pc.onconnectionstatechange = () => {
      if (!state.activeCall || state.activeCall.callId !== call.callId) return;
      if (pc.connectionState === 'connected') {
        updateCallOverlayUI(call.autonomous ? `Connected — Arix Klyq talking to ${call.peerName}` : `Connected with ${call.peerName}`, '');
        if (call.autonomous && !call.convoStarted) {
          call.convoStarted = true;
          startAutonomousConversation(call);
        }
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected' || pc.connectionState === 'closed') {
        cleanupCall('Call ended.');
      }
    };

    if (call.role === 'caller') {
      try { call.dataChannel = pc.createDataChannel('arix-klyq-caption'); } catch (_) {}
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
      remoteStream: null,
      audioCtx: null,
      audioDest: null,
      dataChannel: null,
      ringTimer: null,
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
    updateCallOverlayUI(`Ringing ${call.peerName} on ArixChat…`, call.autonomous ? `AI Brief: "${call.brief}"` : '');

    try {
      await apiPost({
        action: 'call_invite',
        callId,
        targetArixId: peer.arixCallId,
        mediaType: call.mediaType
      });
    } catch (err) {
      cleanupCall(err.message || 'Could not ring peer.');
      throw err;
    }

    // 35s ring timeout -> clean cancel so Redis locks never leak
    call.ringTimer = setTimeout(() => {
      if (state.activeCall && state.activeCall.callId === callId && state.activeCall.status === 'ringing') {
        endActiveCall('cancel');
      }
    }, 35000);

    return { ok: true, callId, peer };
  }

  async function handleSignalEvent(msg) {
    if (msg.type === 'invite') {
      if (state.activeCall) {
        apiPost({ action: 'call_signal', callId: msg.callId, signalType: 'decline' }).catch(() => {});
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
        remoteStream: null,
        audioCtx: null,
        audioDest: null,
        ringTimer: null,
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
      return;
    }

    const call = state.activeCall;
    if (!call || msg.callId !== call.callId) return;

    if (msg.type === 'accept' && call.role === 'caller') {
      if (call.ringTimer) { clearTimeout(call.ringTimer); call.ringTimer = null; }
      call.status = 'active';
      updateCallOverlayUI(`${call.peerName} answered — connecting…`, '');
      try {
        const pc = await buildPeerConnection(call);
        const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: call.mediaType === 'video' });
        await pc.setLocalDescription(offer);
        await apiPost({ action: 'call_signal', callId: call.callId, signalType: 'offer', payload: { sdp: offer.sdp } });
      } catch (err) {
        endActiveCall('hangup');
      }
      return;
    }

    if (msg.type === 'offer' && call.role === 'callee' && msg.sdp) {
      try {
        const pc = call.pc || await buildPeerConnection(call);
        await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: msg.sdp }));
        for (const c of call.pendingIce) await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        call.pendingIce = [];
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await apiPost({ action: 'call_signal', callId: call.callId, signalType: 'answer', payload: { sdp: answer.sdp } });
      } catch (_) {
        endActiveCall('hangup');
      }
      return;
    }

    if (msg.type === 'answer' && call.role === 'caller' && msg.sdp && call.pc) {
      try {
        await call.pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: msg.sdp }));
        for (const c of call.pendingIce) await call.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        call.pendingIce = [];
      } catch (_) {
        endActiveCall('hangup');
      }
      return;
    }

    if (msg.type === 'ice' && msg.candidate) {
      if (call.pc && call.pc.remoteDescription) {
        await call.pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
      } else {
        call.pendingIce.push(msg.candidate);
      }
      return;
    }

    if (msg.type === 'decline' || msg.type === 'cancel' || msg.type === 'hangup') {
      const reason = msg.type === 'decline' ? `${call.peerName} declined the call.` : 'Call ended.';
      cleanupCall(reason);
    }
  }

  async function acceptIncomingCall(asAutonomous = false) {
    const call = state.activeCall;
    if (!call || call.status !== 'incoming') return;
    call.status = 'active';
    call.autonomous = Boolean(asAutonomous);
    if (asAutonomous && !call.brief) {
      call.brief = `${getNickname()} is currently busy and asked me to take a quick message.`;
    }
    updateCallOverlayUI(`Connecting with ${call.peerName}…`, '');
    try {
      await buildPeerConnection(call);
      await apiPost({ action: 'call_signal', callId: call.callId, signalType: 'accept' });
      renderCallButtons(call);
    } catch (err) {
      cleanupCall(err.message || 'Could not answer call.');
    }
  }

  function endActiveCall(signalType = 'hangup') {
    const call = state.activeCall;
    if (!call) return;
    const sig = call.status === 'ringing' ? 'cancel' : (call.status === 'incoming' ? 'decline' : signalType);
    apiPost({ action: 'call_signal', callId: call.callId, signalType: sig }).catch(() => {});
    cleanupCall(sig === 'cancel' ? 'Call cancelled.' : 'Call ended.');
  }

  function cleanupCall(statusMsg) {
    const call = state.activeCall;
    state.activeCall = null;
    if (!call) return;
    if (call.ringTimer) clearTimeout(call.ringTimer);
    try { if (call.speechRec) call.speechRec.stop(); } catch (_) {}
    try { if (typeof window.speechSynthesis !== 'undefined') window.speechSynthesis.cancel(); } catch (_) {}
    try { if (call.pc) call.pc.close(); } catch (_) {}
    try { if (call.localStream) call.localStream.getTracks().forEach((t) => t.stop()); } catch (_) {}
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
            <div>
              <div style="font-size:12px;font-weight:700;color:#64748b;margin-bottom:8px;">Saved ArixID Contacts</div>
              <div id="klyq-arixid-list" style="display:flex;flex-direction:column;gap:6px;"></div>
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
