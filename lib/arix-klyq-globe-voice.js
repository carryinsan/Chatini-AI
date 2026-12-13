/**
 * Arix Klyq — Glowing Reactive Globe, Always-On Directed-Speech Voice Engine,
 * WhatsApp Approval UI & Shared Settings Renderer (lib/arix-klyq-globe-voice.js)
 */
(function () {
  'use strict';
  if (window.__ARIX_KLYQ_GLOBE_VOICE_V1__) return;
  window.__ARIX_KLYQ_GLOBE_VOICE_V1__ = true;

  const alg = () => window.ArixKlyqAlgorithms;
  const i18n = () => window.ArixI18n;

  const vState = {
    rafId: 0,
    canvas: null,
    audioCtx: null,
    analyser: null,
    freqData: null,
    micStream: null,
    recognition: null,
    listeningActive: false,
    energy: 0,
    phase: 0,
    ripples: []
  };

  function escHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // =========================================================================
  // 1. GLOWING REACTIVE GLOBE CANVAS ENGINE (60fps, Voice-Reactive Harmonics)
  // =========================================================================
  function mountGlobe(canvasId = 'klyq-reactive-globe') {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    vState.canvas = canvas;
    if (vState.rafId) cancelAnimationFrame(vState.rafId);

    const ctx = canvas.getContext('2d');
    const dpr = Math.min(Math.min(window.devicePixelRatio || 1, 1.5), 2);
    const size = 270;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = size + 'px';
    canvas.style.height = size + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Precompute 42 orbiting luminous particles on a 3D sphere
    const particles = Array.from({ length: 42 }, (_, idx) => {
      const phi = Math.acos(1 - 2 * ((idx + 0.5) / 42));
      const theta = Math.PI * (1 + Math.sqrt(5)) * idx;
      return { phi, theta, r: 0.96 + (idx % 5) * 0.04, size: 1.4 + (idx % 3) * 0.7 };
    });

    let _lastDrawTs = 0;
    function drawFrame(ts) {
      if (!document.body.contains(canvas)) {
        vState.rafId = 0;
        return;
      }
      // Battery & GPU saver: pause globe rendering completely when tab/screen is hidden
      if (document.hidden) {
        vState.rafId = 0;
        return;
      }
      vState.rafId = requestAnimationFrame(drawFrame);
      const nowTs = ts || performance.now();
      const targetInterval = (vState.energy > 0.08 || vState.mode === 'always_on') ? 24 : 50; // 42fps active, 20fps idle
      if (nowTs - _lastDrawTs < targetInterval) return;
      _lastDrawTs = nowTs;
      vState.phase += 0.018;

      // Sample live microphone FFT when active
      let metrics = { energy: vState.energy * 0.92, bass: 0, mid: 0, treble: 0, speaking: false };
      if (vState.analyser && vState.freqData && alg()) {
        vState.analyser.getByteFrequencyData(vState.freqData);
        metrics = alg().computeGlobeAudioMetrics(vState.freqData, vState.energy);
      }
      vState.energy = metrics.energy;

      const cx = size / 2;
      const cy = size / 2;
      const breath = Math.sin(vState.phase * 1.4) * 2.5;
      const voiceBoost = vState.energy * 26;
      const baseR = 64 + breath + voiceBoost * 0.55;

      ctx.clearRect(0, 0, size, size);

      // Spawn expanding ripple rings when user speaks
      if (metrics.speaking && Math.random() < 0.22) {
        vState.ripples.push({ r: baseR + 4, alpha: 0.55, speed: 1.4 + vState.energy * 2.4 });
      }
      for (let i = vState.ripples.length - 1; i >= 0; i--) {
        const rp = vState.ripples[i];
        rp.r += rp.speed;
        rp.alpha *= 0.955;
        if (rp.alpha < 0.02 || rp.r > size * 0.49) {
          vState.ripples.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(cx, cy, rp.r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(99, 102, 241, ${rp.alpha.toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      // Outer atmospheric aurora glow
      const glowR = baseR + 46 + voiceBoost;
      const aura = ctx.createRadialGradient(cx, cy, baseR * 0.35, cx, cy, glowR);
      const mode = alg() ? alg().getMicMode() : 'wake_word';
      if (mode === 'off') {
        aura.addColorStop(0, 'rgba(148, 163, 184, 0.36)');
        aura.addColorStop(0.55, 'rgba(100, 116, 139, 0.16)');
        aura.addColorStop(1, 'rgba(100, 116, 139, 0)');
      } else if (metrics.speaking) {
        aura.addColorStop(0, 'rgba(56, 189, 248, 0.72)');
        aura.addColorStop(0.45, 'rgba(99, 102, 241, 0.44)');
        aura.addColorStop(0.75, 'rgba(168, 85, 247, 0.22)');
        aura.addColorStop(1, 'rgba(99, 102, 241, 0)');
      } else {
        aura.addColorStop(0, 'rgba(56, 189, 248, 0.45)');
        aura.addColorStop(0.5, 'rgba(79, 70, 229, 0.24)');
        aura.addColorStop(1, 'rgba(79, 70, 229, 0)');
      }
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
      ctx.fill();

      // Core 3D luminous sphere
      const coreGrad = ctx.createRadialGradient(cx - baseR * 0.32, cy - baseR * 0.32, baseR * 0.08, cx, cy, baseR);
      if (mode === 'off') {
        coreGrad.addColorStop(0, '#e2e8f0');
        coreGrad.addColorStop(0.55, '#64748b');
        coreGrad.addColorStop(1, '#1e293b');
      } else {
        coreGrad.addColorStop(0, '#e0f2fe');
        coreGrad.addColorStop(0.32, '#38bdf8');
        coreGrad.addColorStop(0.68, '#4f46e5');
        coreGrad.addColorStop(1, '#1e1b4b');
      }
      ctx.beginPath();
      ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
      ctx.fillStyle = coreGrad;
      ctx.fill();

      // Rotating 3D meridian / latitude wireframe energy rings
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
      ctx.clip();
      for (let k = 0; k < 4; k++) {
        const ang = vState.phase * (0.65 + k * 0.14) + k * 0.85;
        const rx = Math.max(4, Math.abs(Math.cos(ang)) * baseR);
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, baseR, (k - 1.5) * 0.25, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(224, 242, 254, ${(0.18 + vState.energy * 0.42).toFixed(3)})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
      // Voice-reactive equatorial waveform ribbon
      ctx.beginPath();
      for (let x = -baseR; x <= baseR; x += 3) {
        const norm = x / baseR;
        const env = Math.cos(norm * Math.PI * 0.5);
        const wave = Math.sin(norm * 6 + vState.phase * 4.5) * (3.5 + vState.energy * 22) * env;
        const px = cx + x;
        const py = cy + wave;
        if (x === -baseR) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.45 + vState.energy * 0.5).toFixed(3)})`;
      ctx.lineWidth = 1.8 + vState.energy * 1.5;
      ctx.stroke();
      ctx.restore();

      // 3D Orbiting luminous particles
      for (const pt of particles) {
        const rotT = pt.theta + vState.phase * (0.45 + vState.energy * 1.1);
        const radius = (baseR + 10 + vState.energy * 14) * pt.r;
        const x3 = radius * Math.sin(pt.phi) * Math.cos(rotT);
        const y3 = radius * Math.cos(pt.phi);
        const z3 = radius * Math.sin(pt.phi) * Math.sin(rotT);
        const depth = (z3 + radius) / (2 * radius);
        ctx.beginPath();
        ctx.arc(cx + x3, cy + y3 * 0.82, pt.size * (0.6 + depth * 0.65), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(186, 230, 253, ${(0.18 + depth * 0.65).toFixed(3)})`;
        ctx.fill();
      }
    }

    drawFrame();
    if (!window.__arixGlobeVisWired) {
      window.__arixGlobeVisWired = true;
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && !vState.rafId && document.body.contains(canvas)) {
          vState.rafId = requestAnimationFrame(drawFrame);
        }
      });
    }
  }

  // =========================================================================
  // 2. CONTINUOUS MICROPHONE & 8-STAGE DIRECTED-SPEECH LISTENER
  // =========================================================================
  function stopVoiceListener() {
    vState.listeningActive = false;
    try { if (vState.recognition) { vState.recognition.onend = null; vState.recognition.stop(); } } catch (_) {}
    vState.recognition = null;
    try { if (vState.micStream) vState.micStream.getTracks().forEach((t) => t.stop()); } catch (_) {}
    vState.micStream = null;
    try { if (vState.audioCtx) vState.audioCtx.close(); } catch (_) {}
    vState.audioCtx = null;
    vState.analyser = null;
    vState.freqData = null;
    vState.energy = 0;
    updateGlobeStatusLabel();
  }

  async function startVoiceListener() {
    if (!alg()) return;
    const mode = alg().getMicMode();
    const perm = alg().enforcePermissionGate('microphone');
    if (mode === 'off' || !perm.allowed) {
      stopVoiceListener();
      return;
    }
    if (vState.listeningActive) {
      updateGlobeStatusLabel();
      return;
    }
    vState.listeningActive = true;
    updateGlobeStatusLabel();

    // Connect live mic FFT to the Glowing Globe
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        vState.micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          vState.audioCtx = new AC();
          const src = vState.audioCtx.createMediaStreamSource(vState.micStream);
          vState.analyser = vState.audioCtx.createAnalyser();
          vState.analyser.fftSize = 128;
          src.connect(vState.analyser);
          vState.freqData = new Uint8Array(vState.analyser.frequencyBinCount);
        }
      }
    } catch (_) {}

    // Start continuous SpeechRecognition gated by 8-Stage DirectedSpeechGatekeeper
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    const launchRec = () => {
      if (!vState.listeningActive || alg().getMicMode() === 'off') return;
      try {
        const rec = new SR();
        vState.recognition = rec;
        const appLang = i18n() ? i18n().getLanguage() : 'en';
        rec.lang = appLang === 'hi' ? 'hi-IN' : (appLang === 'gu' ? 'gu-IN' : 'en-IN');
        rec.continuous = true;
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        rec.onresult = (ev) => {
          const res = ev.results && ev.results[ev.results.length - 1];
          if (!res || !res.isFinal) return;
          const alt = res[0];
          const text = String(alt?.transcript || '').trim();
          const conf = typeof alt?.confidence === 'number' && alt.confidence > 0 ? alt.confidence : 0.88;
          const verdict = alg().DirectedSpeechGatekeeper.evaluate(text, {
            mode: alg().getMicMode(),
            confidence: conf,
            rmsLevel: Math.max(0.03, vState.energy)
          });
          if (!verdict.accept || !verdict.cleaned) {
            return; // Silently ignored — NOT intended for ArixAI!
          }
          // Verified statement directed at ArixAI!
          dispatchVerifiedVoiceCommand(verdict.cleaned);
        };
        rec.onend = () => {
          if (vState.listeningActive && alg().getMicMode() !== 'off') {
            setTimeout(launchRec, 500);
          }
        };
        rec.onerror = (err) => {
          if (err && (err.error === 'not-allowed' || err.error === 'service-not-allowed')) {
            stopVoiceListener();
          }
        };
        rec.start();
      } catch (_) {}
    };
    launchRec();
  }

  function dispatchVerifiedVoiceCommand(cmdText) {
    // 1. Try Pure Algorithmic Non-AI Fast-Paths first (A1 + A2 + A3 + A24)
    if (tryHandleAlgorithmicCommand(cmdText)) return;
    // 2. Otherwise submit to Arix Klyq AI input
    const input = document.getElementById('goal-input') || document.getElementById('chat-input');
    if (input) {
      input.value = cmdText;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (typeof window.startPilotMission === 'function') {
      window.startPilotMission(cmdText);
    } else if (typeof window.sendMessage === 'function') {
      window.sendMessage();
    }
  }

  // Pure Algorithmic Non-AI Fast-Path Handler (returns true if handled without AI)
  function tryHandleAlgorithmicCommand(prompt) {
    if (!alg()) return false;
    // Algorithm A1: Multi-step instructions MUST go to full AI!
    if (alg().detectCompoundAction(prompt)) return false;

    // Algorithm A2: Direct App Launch ("open Google", "open YouTube", etc.)
    const appHit = alg().matchDirectAppLaunch(prompt);
    if (appHit) {
      if (appHit.internal === 'arixchat' && window.ArixKlyqCallEngine) {
        window.ArixKlyqCallEngine.openPanel('rooms');
        announceAlgorithmicResult(`Opened **ArixChat** (instant algorithmic launch).`);
        return true;
      }
      if (window.ArixDevice && typeof window.ArixDevice.executeAction === 'function') {
        try {
          window.ArixDevice.executeAction(JSON.stringify({ action: 'open_app', params: { name: appHit.appName, packageName: appHit.pkg } }));
          announceAlgorithmicResult(`Opened **${appHit.appName}** directly (non-AI algorithmic launch).`);
          return true;
        } catch (_) {}
      }
      if (appHit.url) {
        window.open(appHit.url, '_blank', 'noopener,noreferrer');
        announceAlgorithmicResult(`Opened **${appHit.appName}** directly (non-AI algorithmic launch).`);
        return true;
      }
    }

    // Algorithm A3: Direct Hardware Toggle ("turn on flashlight", "mute phone", "brightness 70%")
    const hwHit = alg().matchDirectHardwareToggle(prompt);
    if (hwHit) {
      const gate = alg().enforcePermissionGate(hwHit.action);
      if (!gate.allowed) {
        announceAlgorithmicResult(gate.reason);
        return true;
      }
      if (window.ArixDevice && typeof window.ArixDevice.executeAction === 'function') {
        try {
          window.ArixDevice.executeAction(JSON.stringify({ action: hwHit.action, params: hwHit.params }));
          announceAlgorithmicResult(`Done: **${hwHit.label}** (instant algorithmic control).`);
          return true;
        } catch (_) {}
      }
    }

    // Algorithm A24: Deterministic Quick Calculator
    const calcHit = alg().tryDeterministicCalc(prompt);
    if (calcHit) {
      announceAlgorithmicResult(`**${calcHit.expression} = ${calcHit.result}**`);
      return true;
    }

    return false;
  }

  function announceAlgorithmicResult(mdText) {
    if (typeof window.ArixKlyqAppendCallTranscript === 'function') {
      // Reuse clean mission message appender if present, or show toast
    }
    const statusEl = document.getElementById('klyq-globe-status');
    if (statusEl) {
      statusEl.textContent = mdText.replace(/\*\*/g, '');
      setTimeout(updateGlobeStatusLabel, 3500);
    }
  }

  function updateGlobeStatusLabel() {
    const el = document.getElementById('klyq-globe-status');
    if (!el || !alg()) return;
    const mode = alg().getMicMode();
    const tr = i18n() ? i18n().t : (k) => k;
    if (mode === 'off') {
      el.textContent = tr('micOff');
    } else if (mode === 'always_on') {
      el.textContent = vState.listeningActive ? tr('micAlwaysOn') + ' · ' + tr('voiceListening') : tr('micAlwaysOn');
    } else {
      el.textContent = vState.listeningActive ? tr('micWakeWord') + ' · ' + tr('voiceListening') : tr('micWakeWord');
    }
    document.querySelectorAll('[data-klyq-mic-pill]').forEach((btn) => {
      const m = btn.getAttribute('data-klyq-mic-pill');
      const active = m === mode;
      btn.style.background = active ? '#4f46e5' : '#ffffff';
      btn.style.color = active ? '#ffffff' : '#475569';
      btn.style.borderColor = active ? '#4f46e5' : '#e2e8f0';
    });
  }

  window.addEventListener('arix:mic-mode-changed', (ev) => {
    const mode = ev?.detail?.mode || (alg() ? alg().getMicMode() : 'wake_word');
    if (mode === 'off') stopVoiceListener();
    else startVoiceListener();
    updateGlobeStatusLabel();
  });

  // =========================================================================
  // 3. WHATSAPP USER-APPROVAL MODAL (Algorithm A6)
  // =========================================================================
  window.ArixRenderWhatsAppApprovalModal = function (item) {
    if (!item) return;
    let modal = document.getElementById('klyq-wa-approval-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'klyq-wa-approval-modal';
      modal.style.cssText = 'position:fixed;inset:0;z-index:10050;background:rgba(15,23,42,0.58);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px;';
      document.body.appendChild(modal);
    }
    const tr = i18n() ? i18n().t : (k) => k;
    modal.style.display = 'flex';
    modal.innerHTML = `
      <div style="width:min(480px,100%);background:#fff;border-radius:18px;border:1px solid #e2e8f0;box-shadow:0 24px 60px rgba(15,23,42,0.28);padding:20px;display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <strong style="font-size:16px;color:#0f172a;">${escHtml(tr('waApproveTitle'))}</strong>
          <span style="font-size:11px;font-weight:700;background:#dcfce7;color:#15803d;padding:3px 9px;border-radius:999px;">WhatsApp</span>
        </div>
        <div style="font-size:13px;color:#334155;"><strong>Recipient:</strong> ${escHtml(item.contact || 'Select in WhatsApp')}</div>
        ${item.attachmentName ? `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:9px 12px;font-size:12.5px;color:#0f172a;"><strong>Attachment:</strong> ${escHtml(item.attachmentName)}</div>` : ''}
        <div>
          <label style="font-size:11.5px;font-weight:700;color:#64748b;display:block;margin-bottom:4px;">Note / Message (editable before sending)</label>
          <textarea id="klyq-wa-approve-note" rows="3" style="width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:10px;padding:9px 11px;font-size:13px;color:#0f172a;font-family:inherit;">${escHtml(item.note || '')}</textarea>
        </div>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:4px;">
          <button type="button" id="klyq-wa-cancel-btn" style="padding:9px 14px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#475569;font-size:13px;font-weight:600;cursor:pointer;">${escHtml(tr('waCancelBtn'))}</button>
          <button type="button" id="klyq-wa-approve-btn" style="padding:9px 16px;border-radius:10px;border:none;background:#16a34a;color:#fff;font-size:13px;font-weight:700;cursor:pointer;">${escHtml(tr('waApproveBtn'))}</button>
        </div>
      </div>`;

    document.getElementById('klyq-wa-cancel-btn').onclick = () => {
      if (alg()) alg().resolveWhatsAppApproval(item.id, false);
      modal.style.display = 'none';
    };
    document.getElementById('klyq-wa-approve-btn').onclick = () => {
      const editedNote = document.getElementById('klyq-wa-approve-note')?.value || item.note;
      const resolved = alg() ? alg().resolveWhatsAppApproval(item.id, true, editedNote) : item;
      modal.style.display = 'none';
      // Now execute the user-approved WhatsApp send!
      if (window.ArixDevice && typeof window.ArixDevice.executeAction === 'function') {
        try {
          window.ArixDevice.executeAction(JSON.stringify({
            action: 'whatsapp_send',
            params: {
              contact: resolved.contact,
              message: resolved.note,
              filePath: resolved.attachmentPath || '',
              fileName: resolved.attachmentName || '',
              userApproved: true
            }
          }));
          return;
        } catch (_) {}
      }
      const waText = encodeURIComponent(resolved.note + (resolved.attachmentName ? `\n[File: ${resolved.attachmentName}]` : ''));
      const phoneDigits = resolved.contact.replace(/\D+/g, '');
      const url = phoneDigits.length >= 10
        ? `https://wa.me/${phoneDigits}?text=${waText}`
        : `https://wa.me/?text=${waText}`;
      window.open(url, '_blank', 'noopener,noreferrer');
    };
  };

  // =========================================================================
  // 4. SHARED ARIX KLYQ SETTINGS TAB RENDERER (for app.html & pilot.html)
  // =========================================================================
  window.ArixRenderKlyqSettingsTab = function (containerEl) {
    if (!containerEl || !alg()) return;
    const tr = i18n() ? i18n().t : (k) => k;
    const currentLang = i18n() ? i18n().getLanguage() : 'en';
    const micMode = alg().getMicMode();
    const perms = alg().getPermissionsManifest();
    const pendingWa = alg().listPendingWhatsAppApprovals();
    const permRules = alg().loadPermanentRules();

    const permRows = perms.map((p) => `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 11px;border:1px solid #e2e8f0;border-radius:11px;background:#f8fafc;">
        <div style="min-width:0;flex:1;">
          <div style="font-size:12.5px;font-weight:700;color:#0f172a;">${escHtml(p.label)}</div>
          <div style="font-size:11px;color:#64748b;line-height:1.35;">${escHtml(p.desc)}</div>
        </div>
        <button type="button" data-perm-toggle="${escHtml(p.id)}" data-perm-next="${p.granted ? '0' : '1'}" style="padding:5px 11px;border-radius:8px;border:1px solid ${p.granted ? '#bbf7d0' : '#fecaca'};background:${p.granted ? '#f0fdf4' : '#fef2f2'};color:${p.granted ? '#15803d' : '#b91c1c'};font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap;">
          ${p.granted ? escHtml(tr('granted')) + ' · ' + escHtml(tr('revoke')) : escHtml(tr('revoked')) + ' · ' + escHtml(tr('grant'))}
        </button>
      </div>
    `).join('');

    containerEl.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <div style="border:1px solid #e2e8f0;border-radius:14px;padding:12px 14px;background:#fff;">
          <div style="font-size:13px;font-weight:700;color:#0f172a;">${escHtml(tr('appLanguage'))}</div>
          <div style="font-size:11.5px;color:#64748b;margin:3px 0 8px;">${escHtml(tr('appLanguageDesc'))}</div>
          <select data-arix-lang-select style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:10px;font-size:13px;font-weight:600;color:#0f172a;background:#f8fafc;">
            <option value="en" ${currentLang === 'en' ? 'selected' : ''}>English</option>
            <option value="hi" ${currentLang === 'hi' ? 'selected' : ''}>हिंदी (Hindi)</option>
            <option value="gu" ${currentLang === 'gu' ? 'selected' : ''}>ગુજરાતી (Gujarati)</option>
          </select>
        </div>

        <div style="border:1px solid #e2e8f0;border-radius:14px;padding:12px 14px;background:#fff;">
          <div style="font-size:13px;font-weight:700;color:#0f172a;margin-bottom:8px;">${escHtml(tr('micModeTitle'))}</div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            <label style="display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border-radius:10px;border:1px solid ${micMode === 'always_on' ? '#4f46e5' : '#e2e8f0'};background:${micMode === 'always_on' ? '#eef2ff' : '#f8fafc'};cursor:pointer;">
              <input type="radio" name="klyq-mic-mode-radio" value="always_on" ${micMode === 'always_on' ? 'checked' : ''} style="margin-top:3px;accent-color:#4f46e5;" />
              <div><div style="font-size:12.5px;font-weight:700;color:#0f172a;">${escHtml(tr('micAlwaysOn'))}</div><div style="font-size:11px;color:#64748b;">${escHtml(tr('micDescAlwaysOn'))}</div></div>
            </label>
            <label style="display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border-radius:10px;border:1px solid ${micMode === 'wake_word' ? '#4f46e5' : '#e2e8f0'};background:${micMode === 'wake_word' ? '#eef2ff' : '#f8fafc'};cursor:pointer;">
              <input type="radio" name="klyq-mic-mode-radio" value="wake_word" ${micMode === 'wake_word' ? 'checked' : ''} style="margin-top:3px;accent-color:#4f46e5;" />
              <div><div style="font-size:12.5px;font-weight:700;color:#0f172a;">${escHtml(tr('micWakeWord'))}</div><div style="font-size:11px;color:#64748b;">${escHtml(tr('micDescWakeWord'))}</div></div>
            </label>
            <label style="display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border-radius:10px;border:1px solid ${micMode === 'off' ? '#4f46e5' : '#e2e8f0'};background:${micMode === 'off' ? '#eef2ff' : '#f8fafc'};cursor:pointer;">
              <input type="radio" name="klyq-mic-mode-radio" value="off" ${micMode === 'off' ? 'checked' : ''} style="margin-top:3px;accent-color:#4f46e5;" />
              <div><div style="font-size:12.5px;font-weight:700;color:#0f172a;">${escHtml(tr('micOff'))}</div><div style="font-size:11px;color:#64748b;">${escHtml(tr('micDescOff'))}</div></div>
            </label>
          </div>
        </div>

        ${pendingWa.length ? `<div style="border:1px solid #bbf7d0;background:#f0fdf4;border-radius:12px;padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <span style="font-size:12px;font-weight:700;color:#15803d;">${pendingWa.length} WhatsApp send awaiting your approval</span>
          <button type="button" id="klyq-open-pending-wa-btn" style="padding:5px 10px;border-radius:8px;border:none;background:#16a34a;color:#fff;font-size:11.5px;font-weight:700;cursor:pointer;">Review</button>
        </div>` : ''}

        <div style="border:1px solid #e2e8f0;border-radius:14px;padding:12px 14px;background:#fff;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
            <div style="font-size:13px;font-weight:700;color:#0f172a;">${escHtml(tr('permissionsTitle'))}</div>
            <span style="font-size:11px;font-weight:600;color:#4f46e5;">${perms.filter((x) => x.granted).length}/${perms.length} active</span>
          </div>
          <div style="font-size:11.5px;color:#64748b;margin-bottom:10px;">${escHtml(tr('permissionsDesc'))}</div>
          <div style="display:flex;flex-direction:column;gap:6px;max-height:260px;overflow:auto;">${permRows}</div>
        </div>

        ${permRules.length ? `<div style="font-size:11.5px;color:#64748b;">Active permanent recurring rules saved: <strong>${permRules.length}</strong></div>` : ''}
      </div>`;

    const sel = containerEl.querySelector('select[data-arix-lang-select]');
    if (sel) {
      sel.onchange = () => {
        if (i18n()) i18n().setLanguage(sel.value);
        window.ArixRenderKlyqSettingsTab(containerEl);
      };
    }
    containerEl.querySelectorAll('input[name="klyq-mic-mode-radio"]').forEach((r) => {
      r.onchange = () => {
        alg().setMicMode(r.value);
        window.ArixRenderKlyqSettingsTab(containerEl);
      };
    });
    containerEl.querySelectorAll('[data-perm-toggle]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-perm-toggle');
        const next = btn.getAttribute('data-perm-next') === '1';
        alg().setPermissionGrant(id, next);
        window.ArixRenderKlyqSettingsTab(containerEl);
      };
    });
    const openWaBtn = containerEl.querySelector('#klyq-open-pending-wa-btn');
    if (openWaBtn && pendingWa[0]) {
      openWaBtn.onclick = () => window.ArixRenderWhatsAppApprovalModal(pendingWa[0]);
    }
  };

  window.ArixKlyqGlobeVoice = {
    mountGlobe,
    startVoiceListener,
    stopVoiceListener,
    tryHandleAlgorithmicCommand,
    setMicMode: (m) => {
      if (!alg()) return;
      alg().setMicMode(m);
      updateGlobeStatusLabel();
    }
  };
})();
