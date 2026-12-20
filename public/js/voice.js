/**
 * Always-On Hands-Free Wake-Word + Universal Voice Engine
 * - Uses native MediaRecorder + Web Audio Voice Activity Detection (zero Chrome Web Speech "network" errors!)
 * - Quietly listens in the background on load (when mic is allowed) for "Hey", "Hey MainBrain", "MainBrain", or "Brain"
 * - Automatically wakes up, answers your question out loud, and stays awake for follow-ups for 20s
 * - Also supports direct click-to-talk on the orb or Speak button (or M key)
 */
export class VoiceEngine {
  constructor({ onAudioRecorded, onStateChange, onAudioLevel, onError }) {
    this.onAudioRecorded = onAudioRecorded;
    this.onStateChange = onStateChange;
    this.onAudioLevel = onAudioLevel;
    this.onError = onError;

    this.ttsSupported = 'speechSynthesis' in window;
    this.alwaysOnArmed = false;
    this.awakeUntil = 0; // timestamp until which any speech is treated as awake follow-up
    this.manualListening = false;
    this.recording = false;
    this.processing = false;
    this.speaking = false;
    this.voiceEnabled = true;
    this.elevenLabsReady = false;
    this.audioUnlocked = false;

    this.stream = null;
    this.audioCtx = null;
    this.analyser = null;
    this.vadRaf = null;
    this.recorder = null;
    this.chunks = [];
    this.currentClipMode = 'standby';
    this.maxDurationTimer = null;

    this.currentAudio = null;
    this.currentUtter = null;
    this.speakTimer = null;
    this.preferredVoice = null;
    this.abortController = null;
    this.noiseFloor = 0.01;

    if (this.ttsSupported) {
      this.pickBrowserVoice();
      window.speechSynthesis.onvoiceschanged = () => this.pickBrowserVoice();
    }
  }

  unlockAudio() {
    if (this.audioUnlocked || !this.ttsSupported) return;
    this.audioUnlocked = true;
    try {
      const primer = new SpeechSynthesisUtterance('');
      primer.volume = 0;
      window.speechSynthesis.speak(primer);
    } catch {
      // Ignore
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

  keepAwake(ms = 20000) {
    this.awakeUntil = Date.now() + ms;
  }

  isAwakeWindow() {
    return this.manualListening || Date.now() < this.awakeUntil;
  }

  pickMimeType() {
    if (typeof MediaRecorder === 'undefined') return '';
    const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    for (const m of candidates) {
      if (MediaRecorder.isTypeSupported(m)) return m;
    }
    return '';
  }

  /**
   * Arms background hands-free listening for "Hey", "MainBrain", or "Brain".
   * Automatically starts on load if mic permission is already granted!
   */
  async armAlwaysOn(silentIfBlocked = true) {
    if (this.alwaysOnArmed) return true;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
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
      this.alwaysOnArmed = true;
      this.startVadLoop();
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

  /**
   * Continuous ultra-lightweight Voice Activity Detection loop.
   * When you speak, automatically records your phrase and sends it to Gemini.
   */
  startVadLoop() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!this.audioCtx) this.audioCtx = new AC();
      if (this.audioCtx.state === 'suspended') this.audioCtx.resume();

      const src = this.audioCtx.createMediaStreamSource(this.stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 512;
      src.connect(this.analyser);

      const data = new Uint8Array(this.analyser.frequencyBinCount);
      let silenceStart = 0;
      let heardSpeechInClip = false;
      let bargeFrames = 0;

      cancelAnimationFrame(this.vadRaf);
      const tick = () => {
        this.vadRaf = requestAnimationFrame(tick);

        if (!this.stream || !this.stream.active) return;

        this.analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        const now = performance.now();

        // Adapt smoothly to room ambient noise when quiet
        if (!this.recording && !this.speaking && rms < 0.03) {
          this.noiseFloor = this.noiseFloor * 0.96 + rms * 0.04;
        }

        const startThreshold = Math.max(0.022, this.noiseFloor * 2.5);
        const continueThreshold = Math.max(0.015, this.noiseFloor * 1.8);
        // Slightly higher threshold while speaking/thinking to avoid self-echo yet allow instant user barge-in!
        const bargeThreshold = this.speaking ? Math.max(0.065, this.noiseFloor * 4.2) : Math.max(0.032, this.noiseFloor * 2.8);

        // TRUE BARGE-IN: User can talk even while Main Brain is thinking OR speaking!
        if (this.speaking || this.processing) {
          if (rms > bargeThreshold) {
            bargeFrames++;
            if (bargeFrames >= 3) {
              bargeFrames = 0;
              this.interruptAndListen();
            }
          } else {
            bargeFrames = 0;
          }
          if (this.onAudioLevel) this.onAudioLevel(this.speaking ? 0.65 : 0.35);
          return;
        }

        bargeFrames = 0;

        if (this.isAwakeWindow() || this.recording) {
          const level = Math.min(1, rms * 6.0);
          if (this.onAudioLevel) this.onAudioLevel(this.isAwakeWindow() ? level : 0);
        } else if (this.onAudioLevel) {
          this.onAudioLevel(0);
        }

        // Start recording automatically when voice is detected
        if (!this.recording && rms > startThreshold) {
          heardSpeechInClip = true;
          silenceStart = 0;
          this.beginClip(this.isAwakeWindow() ? 'awake' : 'standby');
          return;
        }

        if (this.recording) {
          if (rms > continueThreshold) {
            // User is STILL talking — reset silence timer immediately!
            heardSpeechInClip = true;
            silenceStart = 0;
          } else if (heardSpeechInClip) {
            if (!silenceStart) silenceStart = now;
            // Snappy 0.75s stop detection after user finishes speaking
            if (now - silenceStart > 750) {
              heardSpeechInClip = false;
              silenceStart = 0;
              this.finishClip();
            }
          }
        }
      };

      this.vadRaf = requestAnimationFrame(tick);
    } catch {
      // Fallback handled by manual toggle
    }
  }

  beginClip(mode) {
    if (this.recording || !this.stream || !this.stream.active) return;
    this.currentClipMode = mode;
    const mimeType = this.pickMimeType();
    this.chunks = [];

    try {
      this.recorder = mimeType ? new MediaRecorder(this.stream, { mimeType }) : new MediaRecorder(this.stream);
    } catch {
      this.recorder = new MediaRecorder(this.stream);
    }

    this.recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) this.chunks.push(e.data);
    };

    this.recorder.onstop = async () => {
      clearTimeout(this.maxDurationTimer);
      this.recording = false;
      this.manualListening = false;

      const finalMime = this.recorder?.mimeType || mimeType || 'audio/webm';
      const clipMode = this.currentClipMode;
      const blob = new Blob(this.chunks, { type: finalMime });
      this.chunks = [];

      if (blob.size < 900) {
        this.emitState();
        return;
      }

      this.processing = true;
      if (this.abortController) this.abortController.abort();
      this.abortController = new AbortController();
      const myController = this.abortController;
      if (clipMode === 'awake') this.emitState();

      try {
        const base64 = await this.blobToBase64(blob);
        if (myController.signal.aborted) return;
        if (this.onAudioRecorded) {
          await this.onAudioRecorded(base64, finalMime, clipMode, myController.signal);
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
    };

    this.recording = true;
    if (mode === 'awake') this.emitState();
    this.recorder.start(250);

    clearTimeout(this.maxDurationTimer);
    this.maxDurationTimer = setTimeout(() => {
      if (this.recording) this.finishClip();
    }, mode === 'standby' ? 7000 : 14000);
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
      this.beginClip('awake');
    } else {
      this.currentClipMode = 'awake';
      this.emitState();
    }
  }

  finishClip() {
    clearTimeout(this.maxDurationTimer);
    if (this.recorder && this.recorder.state !== 'inactive') {
      try {
        this.recorder.stop();
      } catch {
        this.recording = false;
        this.emitState();
      }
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
    this.keepAwake(20000);
    if (this.recording) {
      // Promote an in-progress standby clip to awake immediately
      this.currentClipMode = 'awake';
      this.emitState();
    } else {
      this.beginClip('awake');
    }
  }

  blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = String(reader.result || '');
        const idx = res.indexOf(',');
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(new Error('Failed to encode audio'));
      reader.readAsDataURL(blob);
    });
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
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          this.currentAudio = audio;

          audio.onplay = () => {
            this.speaking = true;
            this.emitState();
          };
          audio.onended = () => {
            URL.revokeObjectURL(url);
            this.currentAudio = null;
            this.speaking = false;
            this.emitState();
          };
          audio.onerror = () => {
            URL.revokeObjectURL(url);
            this.currentAudio = null;
            this.speaking = false;
            this.emitState();
            this.speakBrowserFallback(text);
          };

          await audio.play();
          return;
        }
      } catch {
        // Fallback to local OS voice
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
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio = null;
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
