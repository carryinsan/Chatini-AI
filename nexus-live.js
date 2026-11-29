const API = '/api/nexus';

function toBase64(bytes) {
  let binary = '';
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const step = 0x8000;
  for (let offset = 0; offset < view.length; offset += step) {
    binary += String.fromCharCode(...view.subarray(offset, Math.min(offset + step, view.length)));
  }
  return btoa(binary);
}

async function postNexus(action, payload = {}) {
  const response = await fetch(API, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...payload })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.ok) throw new Error(data.error || `NEXUS request failed (${response.status}).`);
  return data;
}

export class NexusLiveVoice {
  constructor({ onStatus = () => {}, onTranscript = () => {}, onMissionCreated = () => {}, onError = () => {} } = {}) {
    this.onStatus = onStatus;
    this.onTranscript = onTranscript;
    this.onMissionCreated = onMissionCreated;
    this.onError = onError;
    this.socket = null;
    this.connected = false;
    this.connecting = false;
    this.pauseMic = false;
    this.micStream = null;
    this.cameraStream = null;
    this.cameraVideo = null;
    this.cameraTimer = null;
    this.cameraLimitTimer = null;
    this.cameraCanvas = document.createElement('canvas');
    this.audioContext = null;
    this.sourceNode = null;
    this.workletNode = null;
    this.muteGain = null;
    this.outputSources = new Set();
    this.nextAudioTime = 0;
    this.sessionTimer = null;
    this.sessionStartedAt = 0;
    this.lastTranscript = '';
  }

  setStatus(message, state = 'info') {
    this.onStatus(message, state);
  }

  mediaErrorMessage(error, kind = 'microphone') {
    const name = String(error?.name || '');
    const policy = document.permissionsPolicy || document.featurePolicy;
    let blockedByPolicy = false;
    try { blockedByPolicy = Boolean(policy?.allowsFeature && !policy.allowsFeature(kind)); } catch {}

    if (blockedByPolicy) {
      return `The site security policy blocks ${kind} access. The NEXUS deployment needs the ${kind} Permissions-Policy set to self. Reload after deploying the updated patch.`;
    }
    if (name === 'NotAllowedError' || name === 'SecurityError' || /permission denied|not allowed/i.test(String(error?.message || ''))) {
      if (!window.isSecureContext) {
        return `The ${kind} can only be used on HTTPS (or localhost). Open the HTTPS version of this NEXUS site and try again.`;
      }
      return `${kind === 'microphone' ? 'Microphone' : 'Camera'} access is blocked by the browser or device. In Chrome, click the site-controls icon beside the address bar → Site settings → ${kind === 'microphone' ? 'Microphone' : 'Camera'} → Allow, then reload NEXUS and press Start Live voice again. Also check Windows Settings → Privacy & security → ${kind === 'microphone' ? 'Microphone' : 'Camera'} and allow desktop apps. A website cannot override a permission that the browser or operating system has denied.`;
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return `No ${kind} device was found. Connect or enable a ${kind} and retry.`;
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return `The ${kind} is present but could not be opened. Close other apps currently using it, check device privacy settings, and retry.`;
    }
    if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
      return `The selected ${kind} does not support the requested capture settings. Choose another device or use the browser's default settings.`;
    }
    return `${kind[0].toUpperCase()}${kind.slice(1)} access failed${name ? ` (${name})` : ''}: ${String(error?.message || 'unknown device error')}`;
  }

  async requestMicrophone() {
    const policy = document.permissionsPolicy || document.featurePolicy;
    try {
      if (policy?.allowsFeature && !policy.allowsFeature('microphone')) {
        throw new Error(this.mediaErrorMessage({ name: 'NotAllowedError', message: 'Denied by Permissions-Policy' }, 'microphone'));
      }
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('The site security policy')) throw error;
    }
    try {
      // The request is made directly from the Start Live voice click handler.
      return await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    } catch (error) {
      throw new Error(this.mediaErrorMessage(error, 'microphone'));
    }
  }

  async connect() {
    if (this.connected) return true;
    if (this.connecting) return false;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !window.WebSocket || !window.AudioWorkletNode) {
      throw new Error('Gemini Live requires a secure HTTPS page, microphone access and AudioWorklet support in this browser.');
    }

    this.connecting = true;
    this.setStatus('Requesting microphone permission…', 'pending');
    try {
      const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCtor) throw new Error('This browser does not support Web Audio. Use an up-to-date version of Chrome, Edge or Firefox.');
      // Unlock audio output while the Start button's user activation is still active.
      this.audioContext = new AudioContextCtor();
      const resumeAudio = this.audioContext.resume();
      this.micStream = await this.requestMicrophone();
      await resumeAudio;

      this.setStatus('Securing a short-lived Gemini Live session…', 'pending');
      const tokenData = await postNexus('live_token', {});
      if (!tokenData.token || !tokenData.model || !tokenData.setupConfig) throw new Error('NEXUS did not receive a valid Gemini Live session configuration.');

      await this.openSocket(tokenData);
      await this.startMicrophonePipeline();
      if (this.socket?.readyState !== WebSocket.OPEN) throw new Error('Gemini Live closed while the microphone pipeline was starting. Please retry.');
      this.connected = true;
      this.sessionStartedAt = Date.now();
      this.sessionTimer = window.setTimeout(() => {
        this.disconnect({ quiet: true }).finally(() => this.setStatus('This Live session reached its 14-minute safety window. Restart Live voice to continue.', 'pending'));
      }, 14 * 60 * 1000);
      this.setStatus(`Connected · ${tokenData.model} · microphone active`, 'good');
      return true;
    } catch (error) {
      await this.cleanup();
      this.setStatus(error.message || 'Could not connect to Gemini Live.', 'bad');
      throw error;
    } finally {
      this.connecting = false;
    }
  }

  openSocket(tokenData) {
    return new Promise((resolve, reject) => {
      const token = encodeURIComponent(tokenData.token);
      // Ephemeral auth tokens are supported only by v1alpha and must connect
      // through BidiGenerateContentConstrained (not the standard API-key route).
      const url = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained?access_token=${token}`;
      const socket = new WebSocket(url);
      this.socket = socket;
      socket.binaryType = 'arraybuffer';
      let settled = false;
      const timeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error('Gemini Live did not confirm the WebSocket session in time.'));
          try { socket.close(); } catch {}
        }
      }, 18000);

      socket.onopen = () => {
        const setup = { model: `models/${tokenData.model}`, ...tokenData.setupConfig };
        socket.send(JSON.stringify({ setup }));
      };
      socket.onmessage = event => {
        if (typeof event.data !== 'string') return;
        let message;
        try { message = JSON.parse(event.data); }
        catch { return; }
        if (message.setupComplete && !settled) {
          settled = true;
          window.clearTimeout(timeout);
          resolve(true);
        }
        this.handleServerMessage(message).catch(error => this.onError(error));
      };
      socket.onerror = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timeout);
          reject(new Error('Gemini Live WebSocket connection failed. Check your network and Gemini API access.'));
        } else {
          this.setStatus('Gemini Live connection error. Try restarting the voice session.', 'bad');
        }
      };
      socket.onclose = event => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timeout);
          reject(new Error(event.code === 1008 ? 'Google rejected the Gemini Live session (WebSocket 1008). Check that the Gemini key belongs to a project with Gemini Live access, then retry.' : `Gemini Live closed before setup completed (code ${event.code || 'unknown'}).`));
        } else if (this.connected) {
          const reason = event.code === 1008 ? 'Google rejected this Gemini Live session (1008). Check Live API access for the configured Gemini project. Microphone and camera are off.' : `Gemini Live disconnected${event.code ? ` (${event.code})` : ''}. Microphone and camera are off.`;
          this.disconnect({ quiet: true }).finally(() => this.setStatus(reason, 'bad'));
        }
      };
    });
  }

  async startMicrophonePipeline() {
    await this.audioContext.audioWorklet.addModule('/nexus-audio-worklet.js');
    this.sourceNode = this.audioContext.createMediaStreamSource(this.micStream);
    this.workletNode = new AudioWorkletNode(this.audioContext, 'nexus-pcm16-processor', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1]
    });
    this.workletNode.port.onmessage = event => {
      if (!this.connected && this.socket?.readyState !== WebSocket.OPEN) return;
      if (this.pauseMic || this.socket?.readyState !== WebSocket.OPEN) return;
      const pcm = event.data;
      if (!(pcm instanceof Int16Array)) return;
      try { this.send({ realtimeInput: { audio: { mimeType: 'audio/pcm;rate=16000', data: toBase64(new Uint8Array(pcm.buffer)) } } }); }
      catch (error) { this.onError(error); }
    };
    this.muteGain = this.audioContext.createGain();
    this.muteGain.gain.value = 0;
    this.sourceNode.connect(this.workletNode);
    this.workletNode.connect(this.muteGain);
    this.muteGain.connect(this.audioContext.destination);
  }

  send(payload) {
    if (this.socket?.readyState !== WebSocket.OPEN) throw new Error('Gemini Live is not connected.');
    this.socket.send(JSON.stringify(payload));
  }

  async handleServerMessage(message) {
    if (message.error) {
      this.onError(new Error(message.error.message || 'Gemini Live returned an error.'));
      return;
    }
    if (message.serverContent) {
      const content = message.serverContent;
      if (content.inputTranscription?.text) this.onTranscript('you', content.inputTranscription.text);
      if (content.outputTranscription?.text) this.onTranscript('arix', content.outputTranscription.text);
      for (const part of content.modelTurn?.parts || []) {
        if (part.inlineData?.data && String(part.inlineData.mimeType || '').includes('audio/pcm')) {
          this.playPcm(part.inlineData.data, part.inlineData.mimeType);
        }
      }
      if (content.interrupted) this.flushAudio();
      if (content.turnComplete) this.setStatus('Listening · Gemini 3.8 Live is ready', 'good');
    }
    if (message.toolCall?.functionCalls?.length) await this.handleToolCalls(message.toolCall.functionCalls);
    if (message.goAway) this.setStatus('Gemini Live is preparing to close this session. Restart to continue.', 'pending');
  }

  playPcm(base64, mimeType = 'audio/pcm;rate=24000') {
    if (!this.audioContext) return;
    const match = String(mimeType).match(/rate=(\d+)/i);
    const sampleRate = match ? Number(match[1]) : 24000;
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    const alignedLength = bytes.length - (bytes.length % 2);
    if (!alignedLength) return;
    const samples = new Int16Array(bytes.buffer, bytes.byteOffset, alignedLength / 2);
    const buffer = this.audioContext.createBuffer(1, samples.length, sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) channel[i] = samples[i] / 32768;
    const source = this.audioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(this.audioContext.destination);
    const startAt = Math.max(this.audioContext.currentTime + 0.025, this.nextAudioTime);
    source.start(startAt);
    this.nextAudioTime = startAt + buffer.duration;
    this.outputSources.add(source);
    source.onended = () => this.outputSources.delete(source);
  }

  flushAudio() {
    for (const source of this.outputSources) {
      try { source.stop(); } catch {}
    }
    this.outputSources.clear();
    if (this.audioContext) this.nextAudioTime = this.audioContext.currentTime;
  }

  async handleToolCalls(calls) {
    this.pauseMic = true;
    this.setStatus('Arix is checking NEXUS and preparing the requested operation…', 'pending');
    const functionResponses = [];
    for (const call of calls) {
      let response;
      try {
        const args = call.args && typeof call.args === 'object' ? call.args : {};
        if (call.name === 'create_nexus_mission') {
          const instruction = String(args.instruction || '').trim();
          if (!instruction || instruction.length > 6000) throw new Error('The requested mission instruction is empty or too long.');
          const result = await postNexus('live_create_mission', {
            instruction,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
            now: new Date().toISOString()
          });
          const mission = result.mission;
          try { await this.onMissionCreated(mission); }
          catch (uiError) { this.onError(uiError); }
          response = {
            ok: true,
            status: 'awaiting_approval',
            missionId: mission.id,
            title: mission.title,
            summary: mission.plan?.summary || 'Mission proposal saved.',
            actionCount: mission.plan?.actions?.length || 0,
            approvalRequired: true,
            message: 'Mission saved to Mission Control and awaits the user\'s explicit approval. It has not executed device or external actions.'
          };
        } else if (call.name === 'get_nexus_status') {
          const result = await postNexus('live_get_status', {});
          response = { ok: true, ...result };
        } else {
          response = { ok: false, error: 'This NEXUS tool is not available.' };
        }
      } catch (error) {
        response = { ok: false, error: String(error?.message || 'NEXUS could not complete the requested operation.').slice(0, 300) };
      }
      functionResponses.push({ id: call.id, name: call.name, response });
    }
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.send({ toolResponse: { functionResponses } });
    }
    this.pauseMic = false;
    this.setStatus('Listening · Gemini 3.8 Live is ready', 'good');
  }

  sendText(text) {
    const value = String(text || '').trim();
    if (!value) return;
    this.send({ realtimeInput: { text: value } });
  }

  async sendImage(file) {
    if (!this.connected) throw new Error('Start Gemini Live voice before sharing an image.');
    if (!(file instanceof Blob) || !String(file.type).startsWith('image/')) throw new Error('Choose a supported image file.');
    if (file.size > 12 * 1024 * 1024) throw new Error('Choose an image smaller than 12 MB.');
    const bitmap = await createImageBitmap(file);
    try {
      const maxDimension = 1600;
      const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
      this.cameraCanvas.width = Math.max(1, Math.round(bitmap.width * scale));
      this.cameraCanvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = this.cameraCanvas.getContext('2d', { alpha: false });
      context.drawImage(bitmap, 0, 0, this.cameraCanvas.width, this.cameraCanvas.height);
      const dataUrl = this.cameraCanvas.toDataURL('image/jpeg', 0.82);
      const base64 = dataUrl.split(',')[1];
      this.send({ clientContent: { turns: [{ role: 'user', parts: [
        { inlineData: { mimeType: 'image/jpeg', data: base64 } },
        { text: 'Please inspect the image I just shared and tell me what is relevant. Do not assume you can access anything outside this image.' }
      ] }], turnComplete: true } });
    } finally {
      bitmap.close?.();
    }
  }

  async startCamera(videoElement) {
    if (!this.connected) throw new Error('Connect Gemini Live voice before starting the camera.');
    if (this.cameraStream) return;
    const videoSessionRemainingMs = 110000 - (Date.now() - this.sessionStartedAt);
    if (videoSessionRemainingMs < 5000) throw new Error('Start a fresh Live voice session before enabling video. Gemini audio-plus-video sessions have a shorter provider limit.');
    let cameraStream;
    try { cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }); }
    catch (error) { throw new Error(this.mediaErrorMessage(error, 'camera')); }
    this.cameraStream = cameraStream;
    this.cameraVideo = videoElement;
    try {
      videoElement.srcObject = cameraStream;
      await videoElement.play();
    } catch (error) {
      cameraStream.getTracks().forEach(track => track.stop());
      this.cameraStream = null;
      this.cameraVideo = null;
      videoElement.srcObject = null;
      throw error;
    }
    const sendFrame = () => {
      if (!this.connected || !this.cameraVideo || !this.cameraStream || this.socket?.readyState !== WebSocket.OPEN) return;
      const video = this.cameraVideo;
      if (!video.videoWidth || !video.videoHeight) return;
      const width = Math.min(640, video.videoWidth);
      const height = Math.round(width * video.videoHeight / video.videoWidth);
      this.cameraCanvas.width = width;
      this.cameraCanvas.height = height;
      const context = this.cameraCanvas.getContext('2d', { alpha: false });
      context.drawImage(video, 0, 0, width, height);
      const base64 = this.cameraCanvas.toDataURL('image/jpeg', 0.55).split(',')[1];
      try { this.send({ realtimeInput: { video: { mimeType: 'image/jpeg', data: base64 } } }); }
      catch (error) { this.onError(error); }
    };
    sendFrame();
    this.cameraTimer = window.setInterval(sendFrame, 1100);
    this.cameraLimitTimer = window.setTimeout(() => {
      this.disconnect({ quiet: true }).finally(() => this.setStatus('The Live camera session reached the provider two-minute audio-plus-video limit. Microphone and camera are now off; restart Live voice to continue.', 'pending'));
    }, videoSessionRemainingMs);
    this.setStatus('Live camera is sharing frames at approximately 1 frame per second. This audio-plus-video session will stop before the provider two-minute limit.', 'pending');
  }

  stopCamera() {
    if (this.cameraTimer) window.clearInterval(this.cameraTimer);
    if (this.cameraLimitTimer) window.clearTimeout(this.cameraLimitTimer);
    this.cameraTimer = null;
    this.cameraLimitTimer = null;
    if (this.cameraStream) this.cameraStream.getTracks().forEach(track => track.stop());
    this.cameraStream = null;
    if (this.cameraVideo) {
      this.cameraVideo.pause();
      this.cameraVideo.srcObject = null;
    }
    this.cameraVideo = null;
  }

  speak(message) {
    const text = String(message || '').trim();
    if (!text) return false;
    if (this.connected && this.socket?.readyState === WebSocket.OPEN) {
      try {
        this.sendText(`Give me this exact short status update aloud. Do not call tools or add unsupported claims: ${text}`);
        return true;
      } catch { return false; }
    }
    return false;
  }

  async disconnect({ quiet = false } = {}) {
    await this.cleanup();
    if (!quiet) this.setStatus('Live voice disconnected. Microphone and camera are off.', 'info');
  }

  async cleanup() {
    this.connected = false;
    this.pauseMic = false;
    if (this.sessionTimer) window.clearTimeout(this.sessionTimer);
    this.sessionTimer = null;
    this.stopCamera();
    this.flushAudio();
    if (this.workletNode) {
      this.workletNode.port.onmessage = null;
      try { this.workletNode.disconnect(); } catch {}
    }
    if (this.sourceNode) { try { this.sourceNode.disconnect(); } catch {} }
    if (this.muteGain) { try { this.muteGain.disconnect(); } catch {} }
    this.workletNode = null;
    this.sourceNode = null;
    this.muteGain = null;
    if (this.micStream) this.micStream.getTracks().forEach(track => track.stop());
    this.micStream = null;
    if (this.audioContext) {
      try { await this.audioContext.close(); } catch {}
    }
    this.audioContext = null;
    if (this.socket) {
      const socket = this.socket;
      this.socket = null;
      try { socket.close(1000, 'User ended NEXUS Live session'); } catch {}
    }
  }
}
