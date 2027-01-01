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

  vibrate(pattern = 12) {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {}
    }
  }
}

export const audioEngine = new AudioEngine();
