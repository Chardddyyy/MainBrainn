/**
 * ElevenLabs-Only Voice Engine (8kHz Pre-Roll WAV -> Gemini + ElevenLabs Web Audio Playback)
 * - ZERO browser/OS fallback voices — strictly uses your ElevenLabs voice (/api/tts) only
 * - Instant Stop button: clicking Stop while listening, thinking, or speaking halts immediately
 */
export class VoiceEngine {
  constructor({ onAudioRecorded, onLiveTranscript, onStateChange, onAudioLevel, onError }) {
    this.onAudioRecorded = onAudioRecorded;
    this.onLiveTranscript = onLiveTranscript;
    this.onStateChange = onStateChange;
    this.onAudioLevel = onAudioLevel;
    this.onError = onError;

    this.alwaysOnArmed = false;
    this.awakeUntil = 0;
    this.manualListening = false;
    this.recording = false;
    this.processing = false;
    this.speaking = false;
    this.voiceEnabled = true;

    this.stream = null;
    this.audioCtx = null;
    this.processor = null;
    this.sourceNode = null;
    this.sampleRate = 48000;

    this.preRollChunks = [];
    this.preRollSamples = 0;
    this.maxPreRollSamples = 24000;

    this.activeChunks = [];
    this.activeSamples = 0;
    this.currentClipMode = 'standby';
    this.silenceStart = 0;
    this.heardSpeechInClip = false;
    this.speechFrames = 0;
    this.noiseFloor = 0.012;

    this.abortController = null;
    this.ttsAbortController = null;
    this.activeSource = null;
    this.liveRec = null;
  }

  ensureAudioCtx() {
    if (!this.audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.audioCtx = new AC();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  unlockAudio() {
    this.ensureAudioCtx();
  }

  setVoiceEnabled(enabled) {
    this.voiceEnabled = Boolean(enabled);
    if (!this.voiceEnabled) this.stopSpeaking();
  }

  setElevenLabsReady() {
    // Always ElevenLabs-only
  }

  keepAwake(ms = 10000) {
    this.awakeUntil = Date.now() + ms;
  }

  isAwakeWindow() {
    return this.manualListening || Date.now() < this.awakeUntil;
  }

  async armAlwaysOn(silentIfBlocked = true) {
    if (this.alwaysOnArmed) {
      this.ensureAudioCtx();
      return true;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return false;

    try {
      if (!this.stream || !this.stream.active) {
        this.stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            sampleRate: { ideal: 16000 },
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          }
        });
      }
      this.setupAudioCapture(this.stream);
      this.alwaysOnArmed = true;
      return true;
    } catch (err) {
      if (!silentIfBlocked && this.onError) {
        this.onError(
          err.name === 'NotAllowedError'
            ? 'Microphone permission denied. Allow microphone access in your browser bar.'
            : `Microphone error: ${err.message || err.name}`
        );
      }
      return false;
    }
  }

  setupAudioCapture(stream) {
    const ctx = this.ensureAudioCtx();
    this.sampleRate = ctx.sampleRate || 48000;
    this.maxPreRollSamples = Math.round(this.sampleRate * 0.65);

    this.sourceNode = ctx.createMediaStreamSource(stream);
    this.processor = ctx.createScriptProcessor(2048, 1, 1);

    const silentGain = ctx.createGain();
    silentGain.gain.value = 0;
    this.sourceNode.connect(this.processor);
    this.processor.connect(silentGain);
    silentGain.connect(ctx.destination);

    this.processor.onaudioprocess = (e) => {
      const input = e.inputBuffer.getChannelData(0);
      const copy = new Float32Array(input.length);
      copy.set(input);

      let sum = 0;
      for (let i = 0; i < copy.length; i++) sum += copy[i] * copy[i];
      const rms = Math.sqrt(sum / copy.length);
      const now = performance.now();

      if (!this.recording) {
        this.preRollChunks.push(copy);
        this.preRollSamples += copy.length;
        while (this.preRollSamples > this.maxPreRollSamples && this.preRollChunks.length > 1) {
          const removed = this.preRollChunks.shift();
          this.preRollSamples -= removed.length;
        }
      }

      if (!this.recording && !this.speaking && rms < 0.03) {
        this.noiseFloor = this.noiseFloor * 0.95 + rms * 0.05;
      }

      if (this.processing || this.speaking) {
        if (this.onAudioLevel) this.onAudioLevel(this.speaking ? 0.45 : 0.2);
        return;
      }

      const wakeThreshold = Math.max(0.055, this.noiseFloor * 4.5);
      const awakeThreshold = Math.max(0.028, this.noiseFloor * 2.6);
      const continueThreshold = Math.max(0.018, this.noiseFloor * 1.9);

      if (this.isAwakeWindow() || (this.recording && this.currentClipMode === 'awake')) {
        if (this.onAudioLevel) this.onAudioLevel(Math.min(1, rms * 4.5));
      } else if (this.onAudioLevel) {
        this.onAudioLevel(0);
      }

      if (!this.recording) {
        const thresh = this.isAwakeWindow() ? awakeThreshold : wakeThreshold;
        const neededFrames = this.isAwakeWindow() ? 3 : 6;
        if (rms > thresh) {
          this.speechFrames++;
          if (this.speechFrames >= neededFrames) {
            this.speechFrames = 0;
            this.beginClip(this.isAwakeWindow() ? 'awake' : 'standby', true);
          }
        } else {
          this.speechFrames = 0;
        }
        return;
      }

      this.activeChunks.push(copy);
      this.activeSamples += copy.length;

      const maxSec = this.currentClipMode === 'standby' ? 4.5 : 16;
      if (this.activeSamples >= this.sampleRate * maxSec) {
        this.finishClip();
        return;
      }

      const silenceLimitMs = this.currentClipMode === 'standby' ? 650 : 1050;
      if (rms > continueThreshold) {
        this.heardSpeechInClip = true;
        this.silenceStart = 0;
      } else if (this.heardSpeechInClip) {
        if (!this.silenceStart) this.silenceStart = now;
        if (now - this.silenceStart > silenceLimitMs) {
          this.finishClip();
        }
      }
    };
  }

  beginClip(mode, includePreRoll = true) {
    if (this.recording) return;
    this.currentClipMode = mode;
    this.recording = true;
    this.heardSpeechInClip = includePreRoll;
    this.silenceStart = 0;

    if (includePreRoll && this.preRollChunks.length) {
      this.activeChunks = [...this.preRollChunks];
      this.activeSamples = this.preRollSamples;
    } else {
      this.activeChunks = [];
      this.activeSamples = 0;
    }
    this.preRollChunks = [];
    this.preRollSamples = 0;

    if (mode === 'awake') {
      this.emitState();
      this.startLivePreview();
    }
  }

  startLivePreview() {
    this.stopLivePreview();
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    try {
      const rec = new SR();
      rec.lang = 'en-US';
      rec.interimResults = true;
      rec.continuous = true;
      rec.onresult = (ev) => {
        let txt = '';
        for (let i = 0; i < ev.results.length; i++) txt += ev.results[i][0].transcript;
        if (txt.trim() && this.onLiveTranscript) this.onLiveTranscript(txt.trim());
      };
      rec.onerror = () => {};
      rec.start();
      this.liveRec = rec;
    } catch {
      // Ignore
    }
  }

  stopLivePreview() {
    if (this.liveRec) {
      try {
        this.liveRec.onresult = null;
        this.liveRec.onerror = null;
        this.liveRec.abort();
      } catch {
        // Ignore
      }
      this.liveRec = null;
    }
  }

  /**
   * Immediately halts recording, thinking, AND speaking in 0ms!
   */
  stopAllImmediately() {
    this.stopLivePreview();
    this.stopSpeaking();

    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }

    this.recording = false;
    this.processing = false;
    this.manualListening = false;
    this.awakeUntil = 0;
    this.heardSpeechInClip = false;
    this.silenceStart = 0;
    this.activeChunks = [];
    this.activeSamples = 0;
    if (this.onAudioLevel) this.onAudioLevel(0);
    this.emitState();
  }

  async finishClip() {
    if (!this.recording) return;
    this.stopLivePreview();
    this.recording = false;
    this.manualListening = false;
    this.heardSpeechInClip = false;
    this.silenceStart = 0;

    const chunks = this.activeChunks;
    const totalSamples = this.activeSamples;
    const clipMode = this.currentClipMode;
    this.activeChunks = [];
    this.activeSamples = 0;

    if (totalSamples < this.sampleRate * 0.25) {
      this.emitState();
      return;
    }

    const wavBase64 = this.encodeDownsampledWavBase64(chunks, totalSamples, this.sampleRate, 16000);

    this.processing = true;
    this.abortController = new AbortController();
    const myController = this.abortController;
    if (clipMode === 'awake') this.emitState();

    try {
      if (this.onAudioRecorded) {
        await this.onAudioRecorded(wavBase64, 'audio/wav', clipMode, myController.signal);
      }
    } catch (err) {
      if (err?.name === 'AbortError' || myController.signal.aborted) return;
      if (clipMode === 'awake' && this.onError) {
        this.onError(err.message || 'Voice processing failed.');
      }
    } finally {
      if (this.abortController === myController) {
        this.processing = false;
        this.emitState();
      }
    }
  }

  encodeDownsampledWavBase64(chunks, totalSamples, srcRate, dstRate = 16000) {
    const merged = new Float32Array(totalSamples);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.length;
    }

    // Remove DC offset and compute peak for gentle voice normalization
    let mean = 0;
    for (let i = 0; i < totalSamples; i++) mean += merged[i];
    mean /= Math.max(1, totalSamples);

    const ratio = srcRate / dstRate;
    const outLen = Math.max(1, Math.floor(totalSamples / ratio));
    const resampled = new Float32Array(outLen);
    let peak = 0;

    // Anti-aliased box-filter resampling + 1-pole high-pass filter (removes room rumble/fan hum)
    let prevIn = 0;
    let prevOut = 0;
    for (let i = 0; i < outLen; i++) {
      const start = Math.floor(i * ratio);
      const end = Math.min(totalSamples, Math.max(start + 1, Math.floor((i + 1) * ratio)));
      let sum = 0;
      for (let j = start; j < end; j++) sum += merged[j] - mean;
      const raw = sum / (end - start);
      const hp = 0.96 * (prevOut + raw - prevIn);
      prevIn = raw;
      prevOut = hp;
      resampled[i] = hp;
      const abs = Math.abs(hp);
      if (abs > peak) peak = abs;
    }

    // Gentle normalization: boost quiet voices cleanly (max 4x gain) without clipping
    const gain = peak > 0.008 ? Math.min(4.0, 0.85 / peak) : 1.0;

    const buffer = new ArrayBuffer(44 + outLen * 2);
    const view = new DataView(buffer);

    const writeStr = (pos, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(pos + i, str.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + outLen * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, dstRate, true);
    view.setUint32(28, dstRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, outLen * 2, true);

    let bytePos = 44;
    for (let i = 0; i < outLen; i++) {
      const s = Math.max(-1, Math.min(1, resampled[i] * gain));
      view.setInt16(bytePos, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      bytePos += 2;
    }

    const bytes = new Uint8Array(buffer);
    let binary = '';
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
    }
    return btoa(binary);
  }

  /**
   * Clicking the Mic button:
   * - If Listening, Thinking, or Speaking -> STOPS IMMEDIATELY!
   * - If Idle -> starts listening!
   */
  async toggleListening() {
    this.unlockAudio();

    if ((this.recording && this.currentClipMode === 'awake') || this.processing || this.speaking) {
      this.stopAllImmediately();
      return;
    }

    const ok = await this.armAlwaysOn(false);
    if (!ok) return;

    this.manualListening = true;
    this.keepAwake(10000);
    if (this.recording) {
      this.currentClipMode = 'awake';
      this.emitState();
      this.startLivePreview();
    } else {
      this.beginClip('awake', false);
    }
  }

  /**
   * ElevenLabs-ONLY playback (zero browser/OS fallback voices).
   */
  async speak(text) {
    if (!this.voiceEnabled || !text) return;
    this.stopSpeaking();

    this.ttsAbortController = new AbortController();
    const myTts = this.ttsAbortController;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text }),
          signal: myTts.signal
        });
        if (myTts.signal.aborted) return;
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          if (res.status === 401 || res.status === 402 || res.status === 403) {
            if (this.onError) this.onError(errData.error || 'ElevenLabs voice error.');
            return;
          }
          continue;
        }

        const arrayBuf = await res.arrayBuffer();
        if (myTts.signal.aborted) return;

        const ctx = this.ensureAudioCtx();
        if (ctx.state === 'suspended') await ctx.resume();
        const audioBuffer = await ctx.decodeAudioData(arrayBuf.slice(0));
        if (myTts.signal.aborted) return;

        const src = ctx.createBufferSource();
        src.buffer = audioBuffer;
        src.connect(ctx.destination);
        this.activeSource = src;

        this.speaking = true;
        this.emitState();

        src.onended = () => {
          if (this.activeSource === src) {
            this.activeSource = null;
            this.speaking = false;
            this.emitState();
          }
        };

        src.start(0);
        return;
      } catch (err) {
        if (err?.name === 'AbortError' || myTts.signal.aborted) return;
      }
    }
  }

  stopSpeaking() {
    if (this.ttsAbortController) {
      this.ttsAbortController.abort();
      this.ttsAbortController = null;
    }
    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
      } catch {
        // Ignore
      }
      this.activeSource = null;
    }
    this.speaking = false;
    this.emitState();
  }

  emitState() {
    if (!this.onStateChange) return;
    const state = this.speaking
      ? 'speaking'
      : this.processing && this.currentClipMode === 'awake'
        ? 'thinking'
        : this.recording && this.currentClipMode === 'awake'
          ? 'listening'
          : 'idle';
    this.onStateChange(state);
  }
}
