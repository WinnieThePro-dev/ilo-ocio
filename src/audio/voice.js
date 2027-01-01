import { APP_CONFIG } from '../config.js';

// Voice engine for ilo ocio:
// 1. Orchestral "ilo ocio!" (일로 오시오) intro fanfare + synthesized choir formants + speech
// 2. Cute baby-like voice cues inspired by Rhythm Heaven Groove & Super Mario Party Jamboree!
// Also automatically plays custom MP3 files if dropped in public/audio/ and APP_CONFIG.useCustomAudioFiles is true.

const VOWEL_FORMANTS = {
  i: [300, 2300, 3000], // "ee" in 일/i
  o: [460, 880, 2500],  // "oh" in 로/오
  e: [530, 1840, 2480], // playful mid
  a: [730, 1150, 2440], // bright "ah"
  u: [320, 750, 2300],  // "oo"
};

function synthesizeChoirSyllable(ctx, dest, { freq, vowel = 'o', start = 0, duration = 0.28, gain = 0.14 }) {
  const t = ctx.currentTime + start;
  const formants = VOWEL_FORMANTS[vowel] || VOWEL_FORMANTS.o;

  // Slightly detuned sawtooth ensemble for lush orchestral choir warmth
  const detunes = [-9, 0, 9];
  const mix = ctx.createGain();
  mix.gain.setValueAtTime(0.0001, t);
  mix.gain.linearRampToValueAtTime(gain, t + 0.045);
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
    lp.frequency.exponentialRampToValueAtTime(3400, t + 0.22);
    lp.frequency.exponentialRampToValueAtTime(1200, t + duration);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.08);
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

// Cute Rhythm-Heaven / Mario-Party-style tonal "baby chirp" syllable backing
function playBabyChirp(ctx, dest, notes = [587, 784, 987], startDelay = 0) {
  notes.forEach((f, i) => {
    const t = ctx.currentTime + startDelay + i * 0.085;
    const osc = ctx.createOscillator();
    const bp = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f * 0.92, t);
    osc.frequency.exponentialRampToValueAtTime(f * 1.12, t + 0.065);

    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400 + i * 250, t);
    bp.Q.setValueAtTime(2.2, t);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.14, t + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);

    osc.connect(bp);
    bp.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + 0.11);
  });
}

function pickVoice(lang = 'en') {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const prefix = lang === 'ko' ? 'ko' : 'en';
  const candidates = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith(prefix));
  if (!candidates.length) return voices[0] || null;
  // Prefer brighter / higher-pitched friendly voices
  const preferred = candidates.find((v) =>
    /samantha|yuna|sunhi|heami|karen|zira|aria|google|natural|female|child/i.test(v.name)
  );
  return preferred || candidates[0];
}

function speakLine(text, { lang = 'en', pitch = 1.68, rate = 1.12, volume = 0.95 } = {}) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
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
    utter.pitch = pitch;
    utter.rate = rate;
    utter.volume = volume;
    window.speechSynthesis.speak(utter);
  } catch {
    // Gracefully fall back to synthesized chirps only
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

  // Grand orchestral "ilo ocio!" (일로 오시오) intro fanfare + choir voice!
  async playIntroOrchestra(ctx, dest) {
    const customUrl = await this.checkCustom('voice-intro');
    if (customUrl) {
      const audio = new Audio(customUrl);
      audio.volume = 0.95;
      audio.play().catch(() => {});
      return;
    }

    // Lush orchestral chord swell + timpani hit
    playOrchestraChord(ctx, dest, [130.81, 196.0, 261.63, 329.63, 392.0], { start: 0.0, duration: 0.72, gain: 0.085 });
    playOrchestraChord(ctx, dest, [174.61, 261.63, 349.23, 440.0, 523.25], { start: 0.42, duration: 0.55, gain: 0.08 });
    playOrchestraChord(ctx, dest, [130.81, 261.63, 329.63, 392.0, 523.25, 659.25], { start: 0.85, duration: 1.35, gain: 0.1 });

    // Synthesized choir syllables singing: "il - lo - o - si - o!"
    const syllables = [
      { vowel: 'i', freq: 392.0,  start: 0.04, duration: 0.22 }, // 일 (il)
      { vowel: 'o', freq: 440.0,  start: 0.24, duration: 0.22 }, // 로 (lo)
      { vowel: 'o', freq: 523.25, start: 0.50, duration: 0.22 }, // 오 (o)
      { vowel: 'i', freq: 587.33, start: 0.70, duration: 0.18 }, // 시 (si)
      { vowel: 'o', freq: 659.25, start: 0.88, duration: 0.78 }, // 오! (o!)
    ];
    syllables.forEach((s) => {
      synthesizeChoirSyllable(ctx, dest, { ...s, gain: 0.16 });
      // Rich octave harmony for that grand orchestral choir feel!
      synthesizeChoirSyllable(ctx, dest, { ...s, freq: s.freq * 0.5, gain: 0.1 });
    });

    // Warm spoken "일로 오시오!" (uses Korean voice if installed, otherwise phonetic)
    const hasKoVoice =
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      (window.speechSynthesis.getVoices() || []).some((v) => v.lang?.toLowerCase().startsWith('ko'));

    setTimeout(() => {
      speakLine(hasKoVoice ? '일로 오시오!' : 'Eel-lo oh-shee-oh!', {
        lang: hasKoVoice ? 'ko' : 'en',
        pitch: 1.05,
        rate: 0.96,
        volume: 0.92,
      });
    }, 60);
  }

  // Cute baby-like voice cues (Rhythm Heaven Groove / Super Mario Party Jamboree vibe!)
  async say(ctx, dest, cue, lang = 'en', extra = {}) {
    const customMap = {
      gameStart: `voice-game-start-${lang}`,
      crown: `voice-crown-${lang}`,
    };
    if (customMap[cue]) {
      const customUrl = await this.checkCustom(customMap[cue]);
      if (customUrl) {
        const audio = new Audio(customUrl);
        audio.volume = 0.92;
        audio.play().catch(() => {});
        return;
      }
    }

    const lines = {
      welcome: {
        en: { text: 'Welcome!', notes: [659, 880, 1046] },
        ko: { text: '환영해요!', notes: [659, 880, 1046] },
      },
      gameStart: {
        en: { text: 'Game Start!', notes: [523, 659, 784, 1046] },
        ko: { text: '게임 시작!', notes: [523, 659, 784, 1046] },
      },
      playerJoin: {
        en: { text: `Player ${extra.number || 1}!`, notes: [587, 880] },
        ko: { text: `${extra.number || 1}번 플레이어!`, notes: [587, 880] },
      },
      colorPick: {
        en: { text: extra.colorName ? `${extra.colorName}!` : 'Ooh, nice!', notes: [784, 1046] },
        ko: { text: extra.colorName ? `${extra.colorName}!` : '우와, 예뻐요!', notes: [784, 1046] },
      },
      crown: {
        en: { text: 'Crown passed!', notes: [659, 784, 1174] },
        ko: { text: '왕관이 넘어갔어요!', notes: [659, 784, 1174] },
      },
      ready: {
        en: { text: 'Ready!', notes: [659, 987] },
        ko: { text: '준비 완료!', notes: [659, 987] },
      },
      oops: {
        en: { text: 'Oops!', notes: [523, 392] },
        ko: { text: '어머!', notes: [523, 392] },
      },
    };

    const entry = lines[cue]?.[lang] || lines[cue]?.en;
    if (!entry) return;

    playBabyChirp(ctx, dest, entry.notes, 0);
    speakLine(entry.text, { lang, pitch: 1.72, rate: 1.14, volume: 0.95 });
  }
}
