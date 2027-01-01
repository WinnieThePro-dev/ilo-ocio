import { ProceduralBGM } from './bgm.js';
import { SFX } from './sfx.js';

const STORAGE_KEY = 'ilo_ocio_prefs_v2';

const DEFAULT_PREFS = {
  lang: 'en',
  music: true,
  sfx: true,
};

export function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    return {
      lang: parsed.lang === 'ko' ? 'ko' : 'en',
      music: parsed.music !== false,
      sfx: parsed.sfx !== false,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(prefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      lang: prefs.lang,
      music: prefs.music,
      sfx: prefs.sfx,
    }));
  } catch {}
}

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.bgm = new ProceduralBGM();
    this.prefs = loadPrefs();
    this.desiredBgmMode = null;

    // Real-time low-pass beat detector state
    this.beatAnalyser = null;
    this.beatBuf = null;
    this.rmsHistory = [];
    this.deltaHistory = [];
    this.prevRms = 0;
    this.beatPulse = 0;
    this.beatCount = 0;
    this.lastBeatMs = 0;
    this.lastSampleMs = 0;
    this.lastGroove = 0;

    // Lazy hidden iOS 17.4+/18+ Safari Taptic Engine switch element
    this._iosHapticLabel = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.88;
      this.masterGain.connect(this.ctx.destination);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.prefs.music ? 0.58 : 0;
      this.bgmGain.connect(this.masterGain);

      // Silent low-pass tap isolating kick drums & bass thumps for real-time beat sync
      try {
        const beatFilter = this.ctx.createBiquadFilter();
        beatFilter.type = 'lowpass';
        beatFilter.frequency.value = 155;
        beatFilter.Q.value = 1.1;

        const beatAnalyser = this.ctx.createAnalyser();
        beatAnalyser.fftSize = 256;
        beatAnalyser.smoothingTimeConstant = 0.2;

        const beatSink = this.ctx.createGain();
        beatSink.gain.value = 0;

        this.bgmGain.connect(beatFilter);
        beatFilter.connect(beatAnalyser);
        beatAnalyser.connect(beatSink);
        beatSink.connect(this.ctx.destination);

        this.beatAnalyser = beatAnalyser;
        this.beatBuf = new Uint8Array(beatAnalyser.fftSize);
      } catch {}

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.prefs.sfx ? 0.92 : 0;
      this.sfxGain.connect(this.masterGain);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    const ctx = this.ensureContext();
    if (ctx) {
      this.bgm.preload(ctx);
    }
    return ctx;
  }

  /**
   * Samples real-time kick/bass energy from the currently playing BGM track.
   * Deduplicates calls within 8ms so Home & Lobby icons share the exact same beat pulse per frame.
   */
  sampleBeat(dtSec = 0.016) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastSampleMs < 8) {
      return { pulse: this.beatPulse, groove: this.lastGroove, beatCount: this.beatCount };
    }
    this.lastSampleMs = now;
    const dt = Math.min(0.05, Math.max(0.004, dtSec));

    if (
      !this.prefs.music ||
      !this.desiredBgmMode ||
      !this.ctx ||
      this.ctx.state !== 'running' ||
      !this.beatAnalyser ||
      !this.beatBuf
    ) {
      this.beatPulse *= Math.exp(-12 * dt);
      this.lastGroove = 0;
      this.prevRms = 0;
      return { pulse: this.beatPulse, groove: 0, beatCount: this.beatCount };
    }

    this.beatAnalyser.getByteTimeDomainData(this.beatBuf);
    let sumSq = 0;
    const len = this.beatBuf.length;
    for (let i = 0; i < len; i++) {
      const sample = (this.beatBuf[i] - 128) / 128;
      sumSq += sample * sample;
    }
    const rms = Math.sqrt(sumSq / len);
    const delta = Math.max(0, rms - this.prevRms);
    this.prevRms = rms;

    this.rmsHistory.push(rms);
    if (this.rmsHistory.length > 45) this.rmsHistory.shift();
    this.deltaHistory.push(delta);
    if (this.deltaHistory.length > 45) this.deltaHistory.shift();

    let meanRms = 0;
    for (let i = 0; i < this.rmsHistory.length; i++) meanRms += this.rmsHistory[i];
    meanRms /= this.rmsHistory.length || 1;

    let meanDelta = 0;
    for (let i = 0; i < this.deltaHistory.length; i++) meanDelta += this.deltaHistory[i];
    meanDelta /= this.deltaHistory.length || 1;

    if (
      rms > Math.max(0.032, meanRms * 1.22) &&
      delta > Math.max(0.007, meanDelta * 1.42) &&
      now - this.lastBeatMs > 270
    ) {
      this.beatPulse = 1.0;
      this.beatCount += 1;
      this.lastBeatMs = now;
    } else {
      this.beatPulse *= Math.exp(-10.5 * dt);
    }

    this.lastGroove = Math.min(1, rms * 2.2);
    return { pulse: this.beatPulse, groove: this.lastGroove, beatCount: this.beatCount };
  }

  applyPrefs(nextPrefs) {
    this.prefs = {
      lang: nextPrefs.lang === 'ko' ? 'ko' : 'en',
      music: Boolean(nextPrefs.music),
      sfx: Boolean(nextPrefs.sfx),
    };
    savePrefs(this.prefs);
    if (this.ctx) {
      const t = this.ctx.currentTime;
      this.bgmGain.gain.setTargetAtTime(this.prefs.music ? 0.58 : 0, t, 0.08);
      this.sfxGain.gain.setTargetAtTime(this.prefs.sfx ? 0.92 : 0, t, 0.04);
    }
    if (!this.prefs.music) {
      this.bgm.stop();
    } else if (this.desiredBgmMode && this.ctx) {
      this.bgm.start(this.ctx, this.bgmGain, this.desiredBgmMode);
    }
  }

  startBgm(mode = 'home') {
    this.desiredBgmMode = mode;
    if (!this.prefs.music) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.bgmGain.gain.setTargetAtTime(0.58, ctx.currentTime, 0.25);
    this.bgm.start(ctx, this.bgmGain, mode);
  }

  stopBgm({ fade = 0.2 } = {}) {
    this.desiredBgmMode = null;
    if (!this.ctx) {
      this.bgm.stop();
      return;
    }
    this.bgmGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, fade * 0.4);
    setTimeout(() => {
      if (!this.desiredBgmMode) this.bgm.stop();
    }, fade * 1000);
  }

  playSfx(name, ...args) {
    if (!this.prefs.sfx) return;
    const ctx = this.ensureContext();
    if (!ctx || typeof SFX[name] !== 'function') return;
    SFX[name](ctx, this.sfxGain, ...args);
  }

  _triggerIosHaptic() {
    if (typeof document === 'undefined' || !document.body) return;
    try {
      if (!this._iosHapticLabel) {
        const id = 'ilo-ocio-ios-haptic-switch';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.id = id;
        input.setAttribute('switch', '');
        input.setAttribute('aria-hidden', 'true');
        input.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;pointer-events:none;width:1px;height:1px;';

        const label = document.createElement('label');
        label.htmlFor = id;
        label.setAttribute('aria-hidden', 'true');
        label.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;pointer-events:none;width:1px;height:1px;';

        document.body.appendChild(input);
        document.body.appendChild(label);
        this._iosHapticLabel = label;
      }
      this._iosHapticLabel.click();
    } catch {}
  }

  vibrate(pattern = 12) {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        const ok = navigator.vibrate(pattern);
        if (ok) return;
      } catch {}
    }
    // iPhone / iOS 17.4+ Safari Taptic Engine fallback via hidden <input type="checkbox" switch>
    this._triggerIosHaptic();
  }
}

export const audioEngine = new AudioEngine();
