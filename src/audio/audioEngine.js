import { ProceduralBGM } from './bgm.js';
import { SFX } from './sfx.js';
import { VoiceEngine } from './voice.js';

const STORAGE_KEY = 'ilo_ocio_prefs_v1';

const DEFAULT_PREFS = {
  lang: 'en',
  music: true,
  voice: true,
  sfx: true,
};

export function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(prefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {}
}

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.voiceGain = null;
    this.bgm = new ProceduralBGM();
    this.voice = new VoiceEngine();
    this.prefs = loadPrefs();
    this.desiredBgmMode = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;
      this.masterGain.connect(this.ctx.destination);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.prefs.music ? 0.55 : 0;
      this.bgmGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.prefs.sfx ? 0.9 : 0;
      this.sfxGain.connect(this.masterGain);

      this.voiceGain = this.ctx.createGain();
      this.voiceGain.gain.value = this.prefs.voice ? 1.0 : 0;
      this.voiceGain.connect(this.masterGain);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    const ctx = this.ensureContext();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      // Warm up voices list on iOS/Chrome
      window.speechSynthesis.getVoices();
    }
    return ctx;
  }

  applyPrefs(nextPrefs) {
    this.prefs = { ...this.prefs, ...nextPrefs };
    savePrefs(this.prefs);
    if (this.ctx) {
      const t = this.ctx.currentTime;
      this.bgmGain.gain.setTargetAtTime(this.prefs.music ? 0.55 : 0, t, 0.08);
      this.sfxGain.gain.setTargetAtTime(this.prefs.sfx ? 0.9 : 0, t, 0.04);
      this.voiceGain.gain.setTargetAtTime(this.prefs.voice ? 1.0 : 0, t, 0.04);
    }
    if (!this.prefs.music) {
      this.bgm.stop();
    } else if (this.desiredBgmMode && this.ctx) {
      this.bgm.start(this.ctx, this.bgmGain, this.desiredBgmMode);
    }
    if (!this.prefs.voice && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  startBgm(mode = 'home') {
    this.desiredBgmMode = mode;
    if (!this.prefs.music) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.bgmGain.gain.setTargetAtTime(0.55, ctx.currentTime, 0.25);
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

  playIntroOrchestra() {
    if (!this.prefs.voice) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.voice.playIntroOrchestra(ctx, this.voiceGain);
  }

  say(cue, extra = {}) {
    if (!this.prefs.voice) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.voice.say(ctx, this.voiceGain, cue, this.prefs.lang, extra);
  }

  vibrate(pattern = 12) {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {}
    }
  }
}

export const audioEngine = new AudioEngine();
