/**
 * Pre-Roll Ring-Buffer Always-On Voice Engine (16kHz Mono WAV -> Gemini Audio)
 * - Keeps a continuous 0.6s audio pre-roll buffer in memory so short wake words like "Hey" or "Brain" are NEVER cut off
 * - Automatically resumes AudioContext on any click/tap (fixes Chrome suspended-AudioContext silence bug)
 * - Works on Desktop Chrome, Safari, Brave, Arc, Firefox, Android & iOS (standard WAV, zero MediaRecorder codec issues)
 * - Supports live barge-in while thinking/speaking + ElevenLabs/local OS voice replies
 */
export class VoiceEngine {
  constructor({ onAudioRecorded, onLiveTranscript, onStateChange, onAudioLevel, onError }) {
    this.onAudioRecorded = onAudioRecorded;
    this.onLiveTranscript = onLiveTranscript;
    this.onStateChange = onStateChange;
    this.onAudioLevel = onAudioLevel;
    this.onError = onError;

    this.ttsSupported = 'speechSynthesis' in window;
    this.alwaysOnArmed = false;
    this.awakeUntil = 0;
    this.manualListening = false;
    this.recording = false;
    this.processing = false;
    this.speaking = false;
    this.voiceEnabled = true;
    this.elevenLabsReady = false;
    this.audioUnlocked = false;

    this.stream = null;
    this.audioCtx = null;
    this.processor = null;
    this.sourceNode = null;
    this.sampleRate = 48000;

    // 0.6s rolling pre-roll ring buffer (holds recent Float32 chunks so "Hey" is never clipped!)
    this.preRollChunks = [];
    this.preRollSamples = 0;
    this.maxPreRollSamples = 28800; // updated to 0.6 * sampleRate once AudioContext opens

    this.activeChunks = [];
    this.activeSamples = 0;
    this.currentClipMode = 'standby';
    this.silenceStart = 0;
    this.heardSpeechInClip = false;
    this.bargeFrames = 0;
    this.noiseFloor = 0.008;

    this.abortController = null;
    this.audioEl = new Audio();
    this.audioEl.preload = 'auto';
    this.currentAudioUrl = null;
    this.currentUtter = null;
    this.speakTimer = null;
    this.preferredVoice = null;
    this.liveRec = null;

    if (this.ttsSupported) {
      this.pickBrowserVoice();
      window.speechSynthesis.onvoiceschanged = () => this.pickBrowserVoice();
    }
  }

  unlockAudio() {
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    if (this.audioUnlocked) return;
    this.audioUnlocked = true;
    // Unlock HTMLAudioElement for ElevenLabs MP3 playback
    try {
      this.audioEl.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
      this.audioEl.volume = 0;
      const p = this.audioEl.play();
      if (p && p.then) p.then(() => { this.audioEl.pause(); this.audioEl.volume = 1; }).catch(() => { this.audioEl.volume = 1; });
    } catch {
      this.audioEl.volume = 1;
    }
    // Unlock browser fallback TTS
    if (this.ttsSupported) {
      try {
        const primer = new SpeechSynthesisUtterance('');
        primer.volume = 0;
        window.speechSynthesis.speak(primer);
      } catch {
        // Ignore
      }
    }
  }

  pickBrowserVoice() {
    if (!this.ttsSupported) return;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return;
    const localEn = voices.filter((v) => v.localService && /^en/i.test(v.lang));
    const pool = localEn.length ? localEn : voices.filter((v) => /^en/i.test(v.lang));
    const preferred = ['Samantha', 'Daniel', 'Alex', 'Karen', 'Moira', 'Tessa', 'Aaron'];
    for (const name of preferred) {
      const found = pool.find((v) => v.name.includes(name));
      if (found) {
        this.preferredVoice = found;
        return;
      }
    }
    this.preferredVoice = pool[0] || voices[0];
  }

  setVoiceEnabled(enabled) {
    this.voiceEnabled = Boolean(enabled);
    if (!this.voiceEnabled) this.stopSpeaking();
  }

  setElevenLabsReady(ready) {
    this.elevenLabsReady = Boolean(ready);
  }

  keepAwake(ms = 22000) {
    this.awakeUntil = Date.now() + ms;
  }

  isAwakeWindow() {
    return this.manualListening || Date.now() < this.awakeUntil;
  }

  async armAlwaysOn(silentIfBlocked = true) {
    // If already armed, make sure AudioContext is resumed!
    if (this.alwaysOnArmed) {
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume().catch(() => {});
      }
      return true;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return false;
    }

    try {
      if (!this.stream || !this.stream.active) {
        this.stream = await navigator.mediaDevices.getUserMedia({
          audio: {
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
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!this.audioCtx) this.audioCtx = new AC();
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }

    this.sampleRate = this.audioCtx.sampleRate || 48000;
    this.maxPreRollSamples = Math.round(this.sampleRate * 0.65);

    this.sourceNode = this.audioCtx.createMediaStreamSource(stream);
    // 2048 samples (~42ms at 48kHz) for responsive, low-CPU real-time VAD + pre-roll
    this.processor = this.audioCtx.createScriptProcessor(2048, 1, 1);

    // Connect through silent gain so ScriptProcessor runs in Chrome/Safari without playing mic feedback
    const silentGain = this.audioCtx.createGain();
    silentGain.gain.value = 0;

    this.sourceNode.connect(this.processor);
    this.processor.connect(silentGain);
    silentGain.connect(this.audioCtx.destination);

    this.processor.onaudioprocess = (e) => {
      const input = e.inputBuffer.getChannelData(0);
      const copy = new Float32Array(input.length);
      copy.set(input);

      // Compute RMS energy of this 42ms frame
      let sum = 0;
      for (let i = 0; i < copy.length; i++) {
        sum += copy[i] * copy[i];
      }
      const rms = Math.sqrt(sum / copy.length);
      const now = performance.now();

      // Always keep rolling 0.65s pre-roll buffer updated when not recording
      if (!this.recording) {
        this.preRollChunks.push(copy);
        this.preRollSamples += copy.length;
        while (this.preRollSamples > this.maxPreRollSamples && this.preRollChunks.length > 1) {
          const removed = this.preRollChunks.shift();
          this.preRollSamples -= removed.length;
        }
      }

      // Smooth room noise-floor calibration
      if (!this.recording && !this.speaking && rms < 0.025) {
        this.noiseFloor = this.noiseFloor * 0.95 + rms * 0.05;
      }

      const startThreshold = Math.max(0.016, this.noiseFloor * 2.2);
      const continueThreshold = Math.max(0.012, this.noiseFloor * 1.6);

      // While thinking or speaking, do NOT auto-abort from tiny room noise!
      // Only interrupt speaking if user deliberately speaks loudly over Main Brain for ~0.4s.
      if (this.processing) {
        if (this.onAudioLevel) this.onAudioLevel(0.25);
        return;
      }

      if (this.speaking) {
        const bargeThreshold = Math.max(0.085, this.noiseFloor * 5.0);
        if (rms > bargeThreshold) {
          this.bargeFrames++;
          if (this.bargeFrames >= 10) {
            this.bargeFrames = 0;
            this.interruptAndListen();
          }
        } else {
          this.bargeFrames = 0;
        }
        if (this.onAudioLevel) this.onAudioLevel(0.45);
        return;
      }

      this.bargeFrames = 0;

      if (this.isAwakeWindow() || (this.recording && this.currentClipMode === 'awake')) {
        if (this.onAudioLevel) this.onAudioLevel(Math.min(1, rms * 5.0));
      } else if (this.onAudioLevel) {
        this.onAudioLevel(0);
      }

      // Auto-trigger recording as soon as speech starts (prepending the 0.65s pre-roll!)
      if (!this.recording && rms > startThreshold) {
        this.beginClip(this.isAwakeWindow() ? 'awake' : 'standby', true);
        return;
      }

      if (this.recording) {
        this.activeChunks.push(copy);
        this.activeSamples += copy.length;

        // Max clip length cap (6s standby / 13s awake)
        const maxSec = this.currentClipMode === 'standby' ? 6 : 13;
        if (this.activeSamples >= this.sampleRate * maxSec) {
          this.finishClip();
          return;
        }

        if (rms > continueThreshold) {
          this.heardSpeechInClip = true;
          this.silenceStart = 0;
        } else if (this.heardSpeechInClip) {
          if (!this.silenceStart) this.silenceStart = now;
          // Finish 0.7s after user pauses speaking
          if (now - this.silenceStart > 700) {
            this.finishClip();
          }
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

  /**
   * Best-effort silent live preview into the text input while talking.
   * Never shows errors if the browser's Web Speech service is offline — WAV + Gemini always handles final transcription.
   */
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
        for (let i = 0; i < ev.results.length; i++) {
          txt += ev.results[i][0].transcript;
        }
        if (txt.trim() && this.onLiveTranscript) {
          this.onLiveTranscript(txt.trim());
        }
      };
      rec.onerror = () => {}; // Silently ignore network/service errors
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

    // Ignore ultra-tiny clicks (< 0.25s)
    if (totalSamples < this.sampleRate * 0.25) {
      this.emitState();
      return;
    }

    const wavBase64 = this.encodeDownsampledWavBase64(chunks, totalSamples, this.sampleRate, 16000);

    this.processing = true;
    if (this.abortController) this.abortController.abort();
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

  /**
   * Downsamples Float32 PCM chunks to compact 16kHz 16-bit mono WAV and returns Base64
   */
  encodeDownsampledWavBase64(chunks, totalSamples, srcRate, dstRate = 16000) {
    const merged = new Float32Array(totalSamples);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.length;
    }

    const ratio = srcRate / dstRate;
    const outLen = Math.max(1, Math.floor(totalSamples / ratio));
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
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, dstRate, true);
    view.setUint32(28, dstRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, outLen * 2, true);

    let bytePos = 44;
    for (let i = 0; i < outLen; i++) {
      const s = Math.max(-1, Math.min(1, merged[Math.floor(i * ratio)] || 0));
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

  interruptAndListen() {
    this.stopSpeaking();
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this.processing = false;
    this.keepAwake(25000);
    if (!this.recording) {
      this.beginClip('awake', true);
    } else {
      this.currentClipMode = 'awake';
      this.emitState();
    }
  }

  async toggleListening() {
    this.unlockAudio();
    if (this.recording && this.currentClipMode === 'awake') {
      this.finishClip();
      return;
    }
    if (this.processing) return;

    this.stopSpeaking();
    const ok = await this.armAlwaysOn(false);
    if (!ok) return;

    this.manualListening = true;
    this.keepAwake(22000);
    if (this.recording) {
      this.currentClipMode = 'awake';
      this.emitState();
    } else {
      this.beginClip('awake', false);
    }
  }

  async speak(text) {
    if (!this.voiceEnabled || !text) return;
    this.stopSpeaking();

    if (this.elevenLabsReady) {
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text })
        });
        if (res.ok) {
          const blob = await res.blob();
          if (this.currentAudioUrl) URL.revokeObjectURL(this.currentAudioUrl);
          this.currentAudioUrl = URL.createObjectURL(blob);

          const audio = this.audioEl;
          audio.volume = 1;
          audio.src = this.currentAudioUrl;

          audio.onplay = () => {
            this.speaking = true;
            this.emitState();
          };
          audio.onended = () => {
            this.speaking = false;
            this.emitState();
          };
          audio.onerror = () => {
            this.speaking = false;
            this.emitState();
            this.speakBrowserFallback(text);
          };

          await audio.play();
          return;
        }
      } catch {
        // Fallback to local OS voice if ElevenLabs or autoplay fails
      }
    }

    this.speakBrowserFallback(text);
  }

  speakBrowserFallback(text) {
    if (!this.ttsSupported) return;

    const doSpeak = () => {
      try {
        window.speechSynthesis.resume();
      } catch {
        // Ignore
      }
      const utter = new SpeechSynthesisUtterance(text);
      if (!this.preferredVoice) this.pickBrowserVoice();
      if (this.preferredVoice) utter.voice = this.preferredVoice;
      utter.lang = 'en-US';
      utter.volume = 1.0;
      utter.rate = 1.0;
      utter.pitch = 0.98;

      this.currentUtter = utter;
      utter.onstart = () => {
        this.speaking = true;
        this.emitState();
      };
      utter.onend = () => {
        this.currentUtter = null;
        this.speaking = false;
        this.emitState();
      };
      utter.onerror = () => {
        this.currentUtter = null;
        this.speaking = false;
        this.emitState();
      };

      window.speechSynthesis.speak(utter);
    };

    clearTimeout(this.speakTimer);
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      window.speechSynthesis.cancel();
      this.speakTimer = setTimeout(doSpeak, 80);
    } else {
      doSpeak();
    }
  }

  stopSpeaking() {
    clearTimeout(this.speakTimer);
    try {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
    } catch {
      // Ignore
    }
    if (this.ttsSupported && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) {
      window.speechSynthesis.cancel();
    }
    this.currentUtter = null;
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
