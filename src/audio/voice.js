// Voice engine for ilo ocio:
// 1. Orchestral "ilo ocio" (일로 오시오) intro fanfare + lush choir formants + clean speech (NO punctuation read aloud!)
// 2. Super energetic, bright, baby-like voice cues inspired by Rhythm Heaven Groove & Super Mario Party Jamboree!
// Also automatically plays custom MP3 files if dropped in public/audio/ and APP_CONFIG.useCustomAudioFiles is true.

import { APP_CONFIG } from '../config.js';

const VOWEL_FORMANTS = {
  i: [320, 2350, 3050],
  o: [460, 880, 2500],
  e: [540, 1880, 2520],
  a: [760, 1180, 2480],
  u: [330, 760, 2320],
};

function sanitizeForSpeech(text) {
  // Prevent TTS engines from ever reading punctuation like "exclamation point", "hyphen", etc.
  return String(text || '')
    .replace(/[!?.:;,\-—–_~()\[\]{}"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function synthesizeChoirSyllable(ctx, dest, { freq, vowel = 'o', start = 0, duration = 0.28, gain = 0.14 }) {
  const t = ctx.currentTime + start;
  const formants = VOWEL_FORMANTS[vowel] || VOWEL_FORMANTS.o;
  const detunes = [-9, 0, 9];
  const mix = ctx.createGain();
  mix.gain.setValueAtTime(0.0001, t);
  mix.gain.linearRampToValueAtTime(gain, t + 0.04);
  mix.gain.setValueAtTime(gain * 0.85, t + duration * 0.65);
  mix.gain.exponentialRampToValueAtTime(0.0001, t + duration);

  formants.forEach((fFreq, fi) => {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(fFreq, t);
    bp.Q.setValueAtTime(fi === 0 ? 4.5 : 6.0, t);

    const fg = ctx.createGain();
    fg.gain.setValueAtTime(fi === 0 ? 0.9 : fi === 1 ? 0.55 : 0.25, t);

    bp.connect(fg);
    fg.connect(mix);

    detunes.forEach((d) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      osc.detune.setValueAtTime(d, t);
      osc.connect(bp);
      osc.start(t);
      osc.stop(t + duration + 0.04);
    });
  });

  mix.connect(dest);
}

function playOrchestraChord(ctx, dest, freqs, { start = 0, duration = 0.9, gain = 0.07 }) {
  const t = ctx.currentTime + start;
  freqs.forEach((f) => {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(f, t);
    osc2.frequency.setValueAtTime(f, t);
    osc2.detune.setValueAtTime(6, t);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1600, t);
    lp.frequency.exponentialRampToValueAtTime(3600, t + 0.2);
    lp.frequency.exponentialRampToValueAtTime(1250, t + duration);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.07);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    osc1.connect(lp);
    osc2.connect(lp);
    lp.connect(g);
    g.connect(dest);
    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + duration + 0.05);
    osc2.stop(t + duration + 0.05);
  });
}

// Hyper-energetic Rhythm Heaven Groove / Super Mario Party Jamboree baby-voice synth cheer!
function playEnergeticBabyCheer(ctx, dest, notes = [784, 1046, 1318], startDelay = 0) {
  notes.forEach((f, i) => {
    const t = ctx.currentTime + startDelay + i * 0.075;
    const osc = ctx.createOscillator();
    const over = ctx.createOscillator();
    const bp = ctx.createBiquadFilter();
    const g = ctx.createGain();

    // Cute bubbly upward baby-pitch chirp!
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f * 0.86, t);
    osc.frequency.exponentialRampToValueAtTime(f * 1.24, t + 0.05);
    osc.frequency.exponentialRampToValueAtTime(f * 1.12, t + 0.11);

    over.type = 'sine';
    over.frequency.setValueAtTime(f * 2.0, t);
    over.frequency.exponentialRampToValueAtTime(f * 2.35, t + 0.07);

    // High child-like vocal tract formant resonance
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1850 + i * 280, t);
    bp.Q.setValueAtTime(2.6, t);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.18, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);

    const overG = ctx.createGain();
    overG.gain.value = 0.28;

    osc.connect(bp);
    over.connect(overG);
    overG.connect(bp);
    bp.connect(g);
    g.connect(dest);

    osc.start(t);
    over.start(t);
    osc.stop(t + 0.13);
    over.stop(t + 0.13);
  });
}

function pickVoice(lang = 'en') {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const prefix = lang === 'ko' ? 'ko' : 'en';
  const candidates = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith(prefix));
  if (!candidates.length) return voices[0] || null;
  // Prefer cute, bright, higher-pitched natural voices
  const preferred = candidates.find((v) =>
    /yuna|sunhi|heami|samantha|karen|tessa|aria|ava|allison|zira|google|natural|female/i.test(v.name)
  );
  return preferred || candidates[0];
}

function speakLine(rawText, { lang = 'en', pitch = 2.0, rate = 1.24, volume = 1.0 } = {}) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const text = sanitizeForSpeech(rawText);
  if (!text) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const v = pickVoice(lang);
    if (v) {
      utter.voice = v;
      utter.lang = v.lang;
    } else {
      utter.lang = lang === 'ko' ? 'ko-KR' : 'en-US';
    }
    utter.pitch = Math.min(2.0, Math.max(0.5, pitch));
    utter.rate = Math.min(2.0, Math.max(0.6, rate));
    utter.volume = volume;
    window.speechSynthesis.speak(utter);
  } catch {
    // Gracefully fall back to synthesized energetic baby chirps
  }
}

export class VoiceEngine {
  constructor() {
    this.customChecked = new Map();
  }

  async checkCustom(name) {
    if (!APP_CONFIG.useCustomAudioFiles) return null;
    if (this.customChecked.has(name)) return this.customChecked.get(name);
    const url = `/audio/${name}.mp3`;
    try {
      const res = await fetch(url, { method: 'HEAD' });
      const ok = res.ok && (res.headers.get('content-type') || '').includes('audio');
      this.customChecked.set(name, ok ? url : null);
      return ok ? url : null;
    } catch {
      this.customChecked.set(name, null);
      return null;
    }
  }

  // Grand orchestral "ilo ocio" (일로 오시오) intro fanfare + choir voice — ZERO punctuation spoken!
  async playIntroOrchestra(ctx, dest) {
    const customUrl = await this.checkCustom('voice-intro');
    if (customUrl) {
      const audio = new Audio(customUrl);
      audio.volume = 0.95;
      audio.play().catch(() => {});
      return;
    }

    // Lush triumphant orchestral chord swell
    playOrchestraChord(ctx, dest, [130.81, 196.0, 261.63, 329.63, 392.0], { start: 0.0, duration: 0.72, gain: 0.09 });
    playOrchestraChord(ctx, dest, [174.61, 261.63, 349.23, 440.0, 523.25], { start: 0.4, duration: 0.55, gain: 0.085 });
    playOrchestraChord(ctx, dest, [130.81, 261.63, 329.63, 392.0, 523.25, 659.25], { start: 0.82, duration: 1.4, gain: 0.11 });

    // Synthesized choir singing: "il lo o si o"
    const syllables = [
      { vowel: 'i', freq: 392.0,  start: 0.04, duration: 0.21 },
      { vowel: 'o', freq: 440.0,  start: 0.23, duration: 0.21 },
      { vowel: 'o', freq: 523.25, start: 0.48, duration: 0.21 },
      { vowel: 'i', freq: 587.33, start: 0.68, duration: 0.18 },
      { vowel: 'o', freq: 659.25, start: 0.85, duration: 0.82 },
    ];
    syllables.forEach((s) => {
      synthesizeChoirSyllable(ctx, dest, { ...s, gain: 0.17 });
      synthesizeChoirSyllable(ctx, dest, { ...s, freq: s.freq * 0.5, gain: 0.11 });
    });

    const hasKoVoice =
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      (window.speechSynthesis.getVoices() || []).some((v) => v.lang?.toLowerCase().startsWith('ko'));

    // NO exclamation mark or hyphens so TTS never reads "exclamation point"!
    setTimeout(() => {
      speakLine(hasKoVoice ? '일로 오시오' : 'eello ohsheeo', {
        lang: hasKoVoice ? 'ko' : 'en',
        pitch: 1.15,
        rate: 0.96,
        volume: 0.95,
      });
    }, 55);
  }

  // Hyper-energetic baby-like voice cues (Rhythm Heaven Groove / Super Mario Party Jamboree vibe!)
  async say(ctx, dest, cue, lang = 'en', extra = {}) {
    const customMap = {
      gameStart: `voice-game-start-${lang}`,
      crown: `voice-crown-${lang}`,
    };
    if (customMap[cue]) {
      const customUrl = await this.checkCustom(customMap[cue]);
      if (customUrl) {
        const audio = new Audio(customUrl);
        audio.volume = 0.95;
        audio.play().catch(() => {});
        return;
      }
    }

    const numWordsEn = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
    const pNum = Number(extra.number) || 1;

    const lines = {
      welcome: {
        en: { text: 'yay welcome', notes: [784, 1046, 1318] },
        ko: { text: '와 환영해요', notes: [784, 1046, 1318] },
      },
      gameStart: {
        en: { text: 'woo hoo game start', notes: [659, 784, 1046, 1318] },
        ko: { text: '우와 게임 시작', notes: [659, 784, 1046, 1318] },
      },
      playerJoin: {
        en: { text: `yay player ${numWordsEn[pNum] || pNum}`, notes: [784, 1174] },
        ko: { text: `야호 ${pNum}번 플레이어`, notes: [784, 1174] },
      },
      colorPick: {
        en: { text: extra.colorName ? `${extra.colorName} yay` : 'ooh so cute', notes: [987, 1318] },
        ko: { text: extra.colorName ? `${extra.colorName} 와아` : '우와 예뻐요', notes: [987, 1318] },
      },
      crown: {
        en: { text: 'yay new crown', notes: [784, 987, 1318, 1568] },
        ko: { text: '우와 새 방장', notes: [784, 987, 1318, 1568] },
      },
      ready: {
        en: { text: 'lets go ready', notes: [880, 1174] },
        ko: { text: '준비 완료 야호', notes: [880, 1174] },
      },
      oops: {
        en: { text: 'uh oh oopsie', notes: [659, 440] },
        ko: { text: '어머나 다시', notes: [659, 440] },
      },
    };

    const entry = lines[cue]?.[lang] || lines[cue]?.en;
    if (!entry) return;

    playEnergeticBabyCheer(ctx, dest, entry.notes, 0);
    // Max bright baby-like pitch (2.0) and snappy playful energy!
    speakLine(entry.text, { lang, pitch: 2.0, rate: 1.26, volume: 1.0 });
  }
}
