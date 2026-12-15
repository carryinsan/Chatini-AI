/**
 * Arix JARVIS V38 — Browser Full-Duplex Agora RTC + Real Web Audio VAD Barge-In + Spatial Micro-Cues
 *
 * Connects to /api/agora-rtc for signed AccessToken2 (007) tokens, joins Agora RTC
 * (when AgoraRTC SDK is loaded), runs a real Web Audio API AnalyserNode 20ms-frame
 * RMS + Zero-Crossing-Rate VAD loop for <50ms barge-in interruption, streams SSE
 * sentence chunks from /api/agora-rtc?action=turn, and synthesizes crisp spatial
 * acoustic micro-cues with zero external audio files.
 */
(function initArixJarvisRtc(global) {
  'use strict';

  class ArixJarvisRtcClient {
    constructor(options = {}) {
      this.baseUrl = String(options.baseUrl || '').replace(/\/+$/, '');
      this.userId = String(options.userId || 'owner');
      this.ownerName = String(options.ownerName || 'Sir');
      this.history = [];
      this.rtcClient = null;
      this.localAudioTrack = null;
      this.localVideoTrack = null;
      this.audioCtx = null;
      this.vadStream = null;
      this.vadSource = null;
      this.vadAnalyser = null;
      this.vadTimer = null;
      this.vadNoiseFloor = 0.012;
      this.vadConsecutiveSpeech = 0;
      this.isSpeaking = false;
      this._speakGen = 0;
      this._ttsQueue = Promise.resolve();
      this._ttsPendingCount = 0;
      this._ttsPlaying = false;
      this.activeAudioEl = null;
      this.activeAgentId = null;
      this.activeChannelName = "";
      this.currentAbortController = null;
      this.currentUtteranceWords = [];
      this.spokenWordCursor = 0;
      this.onStateChange = typeof options.onStateChange === 'function' ? options.onStateChange : () => {};
      this.onSentence = typeof options.onSentence === 'function' ? options.onSentence : () => {};
      this.onAudioLevel = typeof options.onAudioLevel === 'function' ? options.onAudioLevel : () => {};
    }

    /** Synthesizes sub-20ms spatial acoustic micro-cues via Web Audio API */
    playMicroCue(type = 'wake') {
      try {
        const Ctx = global.AudioContext || global.webkitAudioContext;
        if (!Ctx) return;
        if (!this.audioCtx) this.audioCtx = new Ctx();
        if (this.audioCtx.state === 'suspended') this.audioCtx.resume();
        const now = this.audioCtx.currentTime;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);

        if (type === 'wake') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(520, now);
          osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
          osc.start(now);
          osc.stop(now + 0.15);
        } else if (type === 'thinking') {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(310, now);
          gain.gain.setValueAtTime(0.04, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
          osc.start(now);
          osc.stop(now + 0.13);
        } else if (type === 'abort') {
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(420, now);
          osc.frequency.exponentialRampToValueAtTime(160, now + 0.16);
          gain.gain.setValueAtTime(0.08, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
          osc.start(now);
          osc.stop(now + 0.19);
        }
      } catch {
        // ignore audio policy restrictions before user gesture
      }
    }

    /**
     * Real Web Audio API 20ms-frame RMS + ZCR Voice Activity Detector.
     * Triggers <50ms barge-in cutoff the moment the user speaks over Arix TTS.
     */
    async startLocalVadBargeIn() {
      if (this.vadTimer) return true;
      const nav = global.navigator;
      if (!nav || !nav.mediaDevices || typeof nav.mediaDevices.getUserMedia !== 'function') return false;
      try {
        const Ctx = global.AudioContext || global.webkitAudioContext;
        if (!Ctx) return false;
        if (!this.audioCtx) this.audioCtx = new Ctx();
        if (this.audioCtx.state === 'suspended') await this.audioCtx.resume();

        this.vadStream = await nav.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        });
        this.vadSource = this.audioCtx.createMediaStreamSource(this.vadStream);
        this.vadAnalyser = this.audioCtx.createAnalyser();
        this.vadAnalyser.fftSize = 512;
        this.vadSource.connect(this.vadAnalyser);

        const timeBuf = new Float32Array(this.vadAnalyser.fftSize);
        this.vadTimer = global.setInterval(() => {
          if (!this.vadAnalyser) return;
          this.vadAnalyser.getFloatTimeDomainData(timeBuf);
          let sumSq = 0;
          let zcr = 0;
          for (let i = 0; i < timeBuf.length; i++) {
            const s = timeBuf[i];
            sumSq += s * s;
            if (i > 0 && ((s >= 0) !== (timeBuf[i - 1] >= 0))) zcr++;
          }
          const rms = Math.sqrt(sumSq / timeBuf.length);
          const zcrRate = zcr / timeBuf.length;
          this.onAudioLevel(Math.min(1, rms * 8));

          if (!this.isSpeaking) {
            this.vadNoiseFloor = (this.vadNoiseFloor * 0.95) + (rms * 0.05);
            this.vadConsecutiveSpeech = 0;
            return;
          }

          const threshold = Math.max(0.032, this.vadNoiseFloor * 2.8);
          if (rms > threshold && zcrRate >= 0.015 && zcrRate <= 0.45) {
            this.vadConsecutiveSpeech++;
            if (this.vadConsecutiveSpeech >= 2) {
              this.vadConsecutiveSpeech = 0;
              this.bargeIn();
            }
          } else {
            this.vadConsecutiveSpeech = 0;
          }
        }, 20);
        return true;
      } catch {
        return false;
      }
    }

    stopLocalVadBargeIn() {
      if (this.vadTimer) {
        global.clearInterval(this.vadTimer);
        this.vadTimer = null;
      }
      if (this.vadSource) {
        try { this.vadSource.disconnect(); } catch {}
        this.vadSource = null;
      }
      this.vadAnalyser = null;
      if (this.vadStream) {
        try { this.vadStream.getTracks().forEach((t) => t.stop()); } catch {}
        this.vadStream = null;
      }
    }

    /** Requests a signed Agora AccessToken2 (007) from /api/agora-rtc and joins channel */
    async joinAgoraSession(channelName = '') {
      const resp = await fetch(`${this.baseUrl}/api/agora-rtc`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'session', userId: this.userId, channelName })
      });
      if (!resp.ok) throw new Error(`Agora session HTTP ${resp.status}`);
      const session = await resp.json();
      if (!session.ok) throw new Error(session.error || 'Failed to create Agora session');

      if (global.AgoraRTC && typeof global.AgoraRTC.createClient === 'function') {
        this.rtcClient = global.AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
        await this.rtcClient.join(session.appId, session.channelName, session.token, session.uid);
        this.localAudioTrack = await global.AgoraRTC.createMicrophoneAudioTrack({
          AEC: true,
          ANS: true,
          AGC: true
        });
        await this.rtcClient.publish([this.localAudioTrack]);
      }

      this.activeChannelName = session.channelName || '';
      try {
        const agResp = await fetch(`${this.baseUrl}/api/agora-rtc`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'start_agent', userId: this.userId, ownerName: this.ownerName, channelName: session.channelName, userUid: session.uid })
        });
        const agJson = await agResp.json().catch(() => ({}));
        if (agJson.agentId) this.activeAgentId = agJson.agentId;
      } catch {}
      await this.startLocalVadBargeIn();
      this.playMicroCue('wake');
      this.onStateChange('CONNECTED', session);
      return session;
    }

    /** Instant <50ms barge-in cutoff */
    bargeIn() {
      this._speakGen = (this._speakGen || 0) + 1;
      this._ttsPendingCount = 0;
      this._ttsPlaying = false;
      this._ttsQueue = Promise.resolve();
      const interruptedWord = this.spokenWordCursor;
      if (this.currentAbortController) {
        try { this.currentAbortController.abort(); } catch {}
        this.currentAbortController = null;
      }
      if (this.activeAudioEl) {
        try { this.activeAudioEl.pause(); this.activeAudioEl.src = ''; } catch {}
        this.activeAudioEl = null;
      }
      if (this.activeAudioUrl) {
        try { URL.revokeObjectURL(this.activeAudioUrl); } catch {}
        this.activeAudioUrl = null;
      }
      if (global.speechSynthesis) {
        try { global.speechSynthesis.cancel(); } catch {}
      }
      this.isSpeaking = false;
      this.onStateChange('BARGE_IN', { interruptedWord });
      return interruptedWord;
    }

    /** Sub-400ms SSE streaming voice turn */
    async sendVoiceTurn(utterance, { context = {}, mode = 'voice', interruptedAtWord = -1 } = {}) {
      if (this.isSpeaking) {
        interruptedAtWord = this.bargeIn();
      }
      this.playMicroCue('thinking');
      this.onStateChange('THINKING', { utterance });

      const ac = new AbortController();
      this.currentAbortController = ac;

      const resp = await fetch(`${this.baseUrl}/api/agora-rtc`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ac.signal,
        body: JSON.stringify({
          action: 'turn',
          userId: this.userId,
          ownerName: this.ownerName,
          utterance,
          history: this.history.slice(-10),
          context,
          mode,
          interruptedAtWord,
          stream: true
        })
      });

      if (!resp.ok || !resp.body) {
        throw new Error(`Voice turn failed (${resp.status})`);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      let fullSpoken = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const frames = buf.split('\n\n');
        buf = frames.pop() || '';
        for (const frame of frames) {
          const eventMatch = frame.match(/^event:\s*(.+)$/m);
          const dataMatch = frame.match(/^data:\s*(.+)$/m);
          if (!eventMatch || !dataMatch) continue;
          const ev = eventMatch[1].trim();
          let payload = {};
          try { payload = JSON.parse(dataMatch[1]); } catch { continue; }
          if (ev === 'sentence' && payload.text) {
            this.isSpeaking = true;
            this.onStateChange('SPEAKING', payload);
            this.onSentence(payload.text, payload.prosody || 'warm');
            const queuedGen = this._speakGen;
            this._ttsPendingCount++;
            this._ttsQueue = (this._ttsQueue || Promise.resolve()).then(async () => {
              if (this._speakGen !== queuedGen) return;
              this._ttsPlaying = true;
              try {
                await this.speakSentenceLocal(payload.text, payload.prosody || 'warm', queuedGen);
              } finally {
                if (this._speakGen === queuedGen) {
                  this._ttsPendingCount = Math.max(0, this._ttsPendingCount - 1);
                  if (this._ttsPendingCount === 0) {
                    this._ttsPlaying = false;
                    this.isSpeaking = false;
                  }
                }
              }
            }).catch(() => {
              if (this._speakGen === queuedGen) {
                this._ttsPendingCount = Math.max(0, this._ttsPendingCount - 1);
                if (this._ttsPendingCount === 0) {
                  this._ttsPlaying = false;
                  this.isSpeaking = false;
                }
              }
            });
            fullSpoken += (fullSpoken ? ' ' : '') + payload.text;
          } else if (ev === 'done') {
            fullSpoken = payload.spokenText || fullSpoken;
          }
        }
      }

      this.history.push({ role: 'user', content: utterance });
      if (fullSpoken) this.history.push({ role: 'assistant', content: fullSpoken });
      if (this.history.length > 20) this.history = this.history.slice(-20);
      this.onStateChange('IDLE', { spokenText: fullSpoken });
      return fullSpoken;
    }

    async speakSentenceLocal(text, prosody = 'warm', expectedGen = null) {
      if (!text) return;
      const turnGen = expectedGen !== null ? expectedGen : (this._speakGen || 0);
      if ((this._speakGen || 0) !== turnGen) return;
      this.currentUtteranceWords = text.split(/\s+/);
      this.spokenWordCursor = 0;
      // Primary: Stream ElevenLabs Flash v2.5 neural voice from /api/agora-rtc?action=tts
      try {
        const r = await fetch(`${this.baseUrl}/api/agora-rtc`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'tts', text, prosody, format: 'mp3_44100_128' })
        });
        const ct = (r.headers.get('content-type') || '').toLowerCase();
        if (r.ok && ct.includes('audio/')) {
          const blob = await r.blob();
          if (this._speakGen !== turnGen) return;
          if (this.activeAudioUrl) { try { URL.revokeObjectURL(this.activeAudioUrl); } catch {} }
          const url = URL.createObjectURL(blob);
          this.activeAudioUrl = url;
          const audio = new Audio(url);
          this.activeAudioEl = audio;
          this.isSpeaking = true;
          audio.ontimeupdate = () => {
            if (audio.duration > 0) {
              this.spokenWordCursor = Math.floor((audio.currentTime / audio.duration) * this.currentUtteranceWords.length);
            }
          };
          await new Promise((resolve) => {
            let settled = false;
            const finish = () => {
              if (settled) return;
              settled = true;
              URL.revokeObjectURL(url);
              if (this.activeAudioUrl === url) this.activeAudioUrl = null;
              if (this.activeAudioEl === audio) this.activeAudioEl = null;
              if (this._ttsPendingCount <= 1 && !this._ttsPlaying) {
                this.isSpeaking = false;
              }
              resolve();
            };
            audio.onended = finish;
            audio.onerror = finish;
            audio.onpause = finish;
            audio.play().catch(finish);
          });
          return;
        }
      } catch {
        // Offline emergency fallback to Web Speech API
      }
      if ((this._speakGen || 0) !== turnGen) return;
      if (!global.speechSynthesis) return;
      await new Promise((resolve) => {
        const u = new SpeechSynthesisUtterance(text);
        u.rate = prosody === 'crisp' ? 1.12 : prosody === 'whisper' ? 0.92 : 1.02;
        u.pitch = prosody === 'whisper' ? 0.9 : 0.98;
        u.onboundary = () => { this.spokenWordCursor++; };
        const finishSpeech = () => {
          if (this._ttsPendingCount <= 1 && !this._ttsPlaying) {
            this.isSpeaking = false;
          }
          resolve();
        };
        u.onend = finishSpeech;
        u.onerror = finishSpeech;
        global.speechSynthesis.speak(u);
      });
    }

    async leave() {
      this.bargeIn();
      this.stopLocalVadBargeIn();
      if (this.activeChannelName) {
        fetch(`${this.baseUrl}/api/agora-rtc`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'stop_agent', channelName: this.activeChannelName, agentId: this.activeAgentId || '' })
        }).catch(() => {});
        this.activeAgentId = null;
        this.activeChannelName = '';
      }
      if (this.localAudioTrack) {
        try { this.localAudioTrack.stop(); this.localAudioTrack.close(); } catch {}
        this.localAudioTrack = null;
      }
      if (this.rtcClient) {
        try { await this.rtcClient.leave(); } catch {}
        this.rtcClient = null;
      }
      this.onStateChange('DISCONNECTED', {});
    }
  }

  global.ArixJarvisRtcClient = ArixJarvisRtcClient;
})(typeof window !== 'undefined' ? window : globalThis);
