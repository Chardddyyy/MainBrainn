/**
 * Ultra-Fast Voice Engine (8kHz Pre-Roll WAV -> Gemini + Web Audio ElevenLabs Playback)
 * - No false background auto-activations from room noise (requires sustained speech frames for wake-word)
 * - Instant push-to-talk on Speak / Orb / M key with 0.55s snappy pause detection
 * - Plays ElevenLabs MP3 through unlocked Web AudioContext (never blocked by browser autoplay!)
 * - Streams live interim text into #cmdInput as you speak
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
    this.elevenLabsReady = true;
    this.audioUnlocked = false;

    this.stream = null;
    this.audioCtx = null;
    this.processor = null;
    this.sourceNode = null;
    this.sampleRate = 48000;

    // 0.5s rolling pre-roll buffer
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
    this.activeSource = null; // Web AudioBufferSourceNode for ElevenLabs playback
    this.currentUtter = null;
    this.speakTimer = null;
    this.preferredVoice = null;
    this.liveRec = null;

    if (this.ttsSupported) {
      this.pickBrowserVoice();
      window.speechSynthesis.onvoiceschanged = () => this.pickBrowserVoice();
    }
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
    if (this.audioUnlocked) return;
    this.audioUnlocked = true;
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
    this.maxPreRollSamples = Math.round(this.sampleRate * 0.5);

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

      // Never auto-interrupt while thinking or speaking (prevents false aborts & slowdowns)
      if (this.processing || this.speaking) {
        if (this.onAudioLevel) this.onAudioLevel(this.speaking ? 0.45 : 0.2);
        return;
      }

      // Calm standby threshold so background noise or quiet talking never triggers false recordings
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
        const neededFrames = this.isAwakeWindow() ? 3 : 6; // ~250ms clear direct voice to wake from standby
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

      // Currently recording
      this.activeChunks.push(copy);
      this.activeSamples += copy.length;

      const maxSec = this.currentClipMode === 'standby' ? 4.5 : 11;
      if (this.activeSamples >= this.sampleRate * maxSec) {
        this.finishClip();
        return;
      }

      if (rms > continueThreshold) {
        this.heardSpeechInClip = true;
        this.silenceStart = 0;
      } else if (this.heardSpeechInClip) {
        if (!this.silenceStart) this.silenceStart = now;
        // Snappy 0.55s stop detection after you finish speaking!
        if (now - this.silenceStart > 550) {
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

    // Compact 8kHz mono WAV = 2x smaller & 2x faster upload/transcription!
    const wavBase64 = this.encodeDownsampledWavBase64(chunks, totalSamples, this.sampleRate, 8000);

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

  encodeDownsampledWavBase64(chunks, totalSamples, srcRate, dstRate = 8000) {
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
    this.keepAwake(18000);
    if (this.recording) {
      this.currentClipMode = 'awake';
      this.emitState();
      this.startLivePreview();
    } else {
      this.beginClip('awake', false);
    }
  }

  /**
   * Always plays via ElevenLabs (/api/tts) with 1 automatic retry so the voice NEVER randomly switches
   * to the browser OS voice when reading summaries or inquiries.
   */
  async speak(text) {
    if (!this.voiceEnabled || !text) return;
    this.stopSpeaking();

    if (this.elevenLabsReady) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text })
          });
          if (!res.ok) continue;

          const arrayBuf = await res.arrayBuffer();
          const ctx = this.ensureAudioCtx();
          if (ctx.state === 'suspended') await ctx.resume();
          const audioBuffer = await ctx.decodeAudioData(arrayBuf.slice(0));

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
        } catch {
          // Retry once before falling back
        }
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
    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
      } catch {
        // Ignore
      }
      this.activeSource = null;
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
