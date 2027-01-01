// Shared Beat Matching math, grooves, voice-memo bar generator, and scoring (server.js + React)

export const BEAT_DURATION_MS = 7000;
export const BEAT_TOTAL_ROUNDS = 3;
export const WAVEFORM_BINS = 112;

export const BASE_GROOVES = [
  {
    id: 'boombap',
    name: 'Boom-Bap Funk',
    koName: '붐뱁 펑크',
    beatCount: 12,
    stepsPerBar: 16,
    totalSteps: 48,
    bpm: Math.round((12 / 7) * 60),
    scale: [60, 63, 65, 67, 70, 72], // C minor pentatonic
    color: '#F5831F',
  },
  {
    id: 'house',
    name: 'Electro Bounce',
    koName: '일렉트로 바운스',
    beatCount: 16,
    stepsPerBar: 16,
    totalSteps: 64,
    bpm: Math.round((16 / 7) * 60),
    scale: [62, 65, 67, 69, 72, 74], // D minor funk
    color: '#4F66B0',
  },
  {
    id: 'latin',
    name: 'Bossa Clave',
    koName: '보사 클라베',
    beatCount: 12,
    stepsPerBar: 16,
    totalSteps: 48,
    bpm: Math.round((12 / 7) * 60),
    scale: [65, 67, 69, 72, 74, 77], // F major jazz
    color: '#7AC79B',
  },
  {
    id: 'chillhop',
    name: 'Half-Time Groove',
    koName: '하프타임 그루브',
    beatCount: 8,
    stepsPerBar: 16,
    totalSteps: 32,
    bpm: Math.round((8 / 7) * 60),
    scale: [67, 70, 72, 74, 77, 79], // G minor
    color: '#FFC82C',
  },
  {
    id: 'reggaeton',
    name: 'Dembow Pop',
    koName: '뎀보우 팝',
    beatCount: 16,
    stepsPerBar: 16,
    totalSteps: 64,
    bpm: Math.round((16 / 7) * 60),
    scale: [69, 72, 74, 76, 79, 81], // A minor
    color: '#EF477A',
  },
];

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

function randInt(min, max) {
  return Math.floor(randRange(min, max + 1));
}

function shuffle(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildRandomTrumpetNotes(groove) {
  const scale = groove.scale;
  const pickNote = (prevMidi = null) => {
    if (prevMidi === null || Math.random() < 0.32) {
      return scale[randInt(0, scale.length - 1)];
    }
    const candidates = scale.filter((n) => n !== prevMidi);
    return candidates[randInt(0, candidates.length - 1)] ?? scale[0];
  };

  // Guarantee variety: 1-2 long sustained notes + 1 fast burst + short staccato/random hits
  const motifDeck = [
    'long',
    'burst',
    'short',
    'short',
    Math.random() < 0.65 ? 'long' : 'solo',
    Math.random() < 0.55 ? 'burst' : 'solo',
    'short',
    'solo',
  ];
  const ordered = shuffle(motifDeck);

  const notes = [];
  let t = Math.round(randRange(380, 620));
  const maxEnd = 6550;
  let lastMidi = null;

  for (let mIdx = 0; mIdx < ordered.length && t < maxEnd - 180; mIdx++) {
    const kind = ordered[mIdx];
    if (kind === 'long') {
      const dur = Math.round(randRange(480, 860));
      if (t + dur <= maxEnd) {
        const midi = pickNote(lastMidi);
        notes.push({ startMs: t, endMs: t + dur, noteMidi: midi });
        lastMidi = midi;
        t += dur + Math.round(randRange(180, 420));
      }
    } else if (kind === 'burst') {
      const hits = randInt(2, 3);
      const step = Math.round(randRange(155, 210));
      const burstMidi = pickNote(lastMidi);
      for (let h = 0; h < hits; h++) {
        const dur = Math.round(randRange(95, 125));
        if (t + dur > maxEnd) break;
        const midi = h === hits - 1 && Math.random() < 0.45 ? pickNote(burstMidi) : burstMidi;
        notes.push({ startMs: t, endMs: t + dur, noteMidi: midi });
        lastMidi = midi;
        if (h < hits - 1) t += step;
        else t += dur + Math.round(randRange(210, 480));
      }
    } else if (kind === 'short') {
      const dur = Math.round(randRange(115, 175));
      if (t + dur <= maxEnd) {
        const midi = pickNote(lastMidi);
        notes.push({ startMs: t, endMs: t + dur, noteMidi: midi });
        lastMidi = midi;
        t += dur + Math.round(randRange(170, 520));
      }
    } else {
      const dur = Math.round(randRange(180, 320));
      if (t + dur <= maxEnd) {
        const midi = pickNote(lastMidi);
        notes.push({ startMs: t, endMs: t + dur, noteMidi: midi });
        lastMidi = midi;
        t += dur + Math.round(randRange(220, 620));
      }
    }

    if (notes.length >= 11) break;
  }

  // Ensure at least 7 notes if random gaps landed long
  while (notes.length < 7) {
    const gapIdx = notes.length > 0 ? notes[notes.length - 1].endMs + 140 : 420;
    if (gapIdx + 140 <= maxEnd) {
      const midi = pickNote(lastMidi);
      notes.push({ startMs: gapIdx, endMs: gapIdx + 140, noteMidi: midi });
      lastMidi = midi;
    } else {
      break;
    }
  }

  // Enforce >= 105ms silence gap cleanly
  const clean = [];
  for (const n of notes) {
    if (!clean.length) {
      clean.push(n);
      continue;
    }
    const prev = clean[clean.length - 1];
    const startMs = Math.max(prev.endMs + 105, n.startMs);
    if (startMs + 95 <= maxEnd) {
      clean.push({
        startMs,
        endMs: Math.min(maxEnd, Math.max(startMs + 95, n.endMs)),
        noteMidi: n.noteMidi,
      });
    }
  }

  return clean.slice(0, 11);
}

export function generateBeatRounds(count = BEAT_TOTAL_ROUNDS) {
  const pickedGrooves = shuffle(BASE_GROOVES);
  const rounds = [];
  for (let i = 0; i < count; i++) {
    const g = pickedGrooves[i % pickedGrooves.length];
    rounds.push({
      round: i + 1,
      grooveId: g.id,
      grooveName: g.name,
      grooveKoName: g.koName,
      grooveColor: g.color,
      bpm: g.bpm,
      beatCount: g.beatCount,
      stepsPerBar: g.stepsPerBar,
      totalSteps: g.totalSteps,
      notes: buildRandomTrumpetNotes(g),
    });
  }
  return rounds;
}

export function sanitizePlayerEvents(rawEvents, durationMs = BEAT_DURATION_MS) {
  if (!Array.isArray(rawEvents)) return [];
  const items = [];
  for (const ev of rawEvents) {
    if (!ev || typeof ev !== 'object') continue;
    let s = Number(ev.startMs);
    let e = Number(ev.endMs);
    if (!Number.isFinite(s)) continue;
    if (!Number.isFinite(e)) e = s + 95;
    s = Math.max(0, Math.min(durationMs - 10, s));
    e = Math.max(s + 95, Math.min(durationMs, e));
    items.push({ startMs: Math.round(s), endMs: Math.round(e) });
  }
  items.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);

  const merged = [];
  for (const cur of items) {
    if (merged.length >= 60) break;
    if (!merged.length) {
      merged.push(cur);
      continue;
    }
    const prev = merged[merged.length - 1];
    if (cur.startMs < prev.endMs) {
      prev.endMs = Math.max(prev.endMs, cur.endMs);
    } else {
      merged.push(cur);
    }
  }
  return merged;
}

/**
 * Generates realistic Apple Voice-Memo vertical waveform bar heights in [0.06..1.0].
 * Quiet flat baseline in silence, sharp tall attack spike on onset, wavy textured sustain on holds.
 */
export function buildVoiceMemoBars(events = [], bins = WAVEFORM_BINS, durationMs = BEAT_DURATION_MS) {
  const clean = sanitizePlayerEvents(events, durationMs);
  const binMs = durationMs / bins;
  const bars = new Array(bins);

  for (let i = 0; i < bins; i++) {
    const tCenter = (i + 0.5) * binMs;
    const tStart = i * binMs;
    const tEnd = tStart + binMs;
    let maxVal = 0.068;

    for (let k = 0; k < clean.length; k++) {
      const ev = clean[k];
      const ov = Math.max(0, Math.min(tEnd, ev.endMs) - Math.max(tStart, ev.startMs));
      const len = Math.max(95, ev.endMs - ev.startMs);

      if (ov > 0) {
        const rel = (tCenter - ev.startMs) / len;
        // Sharp attack spike at onset -> textured harmonic sustain -> soft release tail
        if (tCenter - ev.startMs < 55) {
          maxVal = Math.max(maxVal, 0.96 + 0.04 * Math.sin(i * 3.1 + k));
        } else if (ev.endMs - tCenter < 50) {
          maxVal = Math.max(maxVal, 0.44 + 0.22 * (ov / binMs));
        } else {
          const wave = 0.72 + 0.14 * Math.sin(i * 1.9 + k * 2.3) + 0.06 * Math.cos(i * 4.3);
          const taper = rel > 0.85 ? 0.9 : 1;
          maxVal = Math.max(maxVal, wave * taper);
        }
      } else if (tCenter < ev.startMs && ev.startMs - tCenter < binMs * 0.85) {
        // Subtle pre-attack transient shoulder
        maxVal = Math.max(maxVal, 0.24);
      } else if (tCenter > ev.endMs && tCenter - ev.endMs < binMs * 0.85) {
        // Subtle release shoulder
        maxVal = Math.max(maxVal, 0.19);
      }
    }

    bars[i] = Number(Math.max(0.06, Math.min(1, maxVal)).toFixed(3));
  }

  return bars;
}

export function scoreBeatMatch(targetNotes = [], rawPlayerEvents = []) {
  const targets = sanitizePlayerEvents(targetNotes, BEAT_DURATION_MS);
  const events = sanitizePlayerEvents(rawPlayerEvents, BEAT_DURATION_MS);

  if (targets.length === 0 || events.length === 0) {
    return {
      accuracyPct: 0,
      roundPoints: 0,
      onsetScore: 0,
      durationScore: 0,
      avgErrorMs: 999,
      hitCount: events.length,
    };
  }

  // 1) 55% One-to-one greedy closest onset matching (window 380ms, grace 30ms)
  const pairs = [];
  for (let ti = 0; ti < targets.length; ti++) {
    for (let pi = 0; pi < events.length; pi++) {
      const dt = Math.abs(targets[ti].startMs - events[pi].startMs);
      if (dt <= 380) pairs.push({ ti, pi, dt });
    }
  }
  pairs.sort((a, b) => a.dt - b.dt);

  const usedT = new Set();
  const usedP = new Set();
  let onsetSum = 0;
  let errSum = 0;
  let matchedCount = 0;

  for (const p of pairs) {
    if (usedT.has(p.ti) || usedP.has(p.pi)) continue;
    usedT.add(p.ti);
    usedP.add(p.pi);
    const pen = Math.max(0, p.dt - 30);
    onsetSum += Math.exp(-Math.pow(pen / 140, 1.55));
    errSum += p.dt;
    matchedCount += 1;
  }

  const onsetScore = onsetSum / Math.max(targets.length, events.length);
  const avgErrorMs = matchedCount > 0 ? Math.round(errSum / matchedCount) : 999;

  // 2) 35% Continuous 350-bin envelope IoU (20ms/bin, ±25ms soft shoulders)
  const numBins = 350;
  const binMs = BEAT_DURATION_MS / numBins;
  let inter = 0;
  let union = 0;
  for (let b = 0; b < numBins; b++) {
    const t = (b + 0.5) * binMs;
    const evalEnv = (list) => {
      let v = 0;
      for (let i = 0; i < list.length; i++) {
        const ev = list[i];
        if (t >= ev.startMs && t <= ev.endMs) return 1;
        const dist = t < ev.startMs ? ev.startMs - t : t - ev.endMs;
        if (dist <= 25) v = Math.max(v, 1 - dist / 25);
      }
      return v;
    };
    const vt = evalEnv(targets);
    const vp = evalEnv(events);
    inter += Math.min(vt, vp);
    union += Math.max(vt, vp);
  }
  const durationScore = union > 0 ? inter / union : 0;

  // 3) 10% Count fidelity
  const countScore = Math.min(targets.length, events.length) / Math.max(targets.length, events.length);

  const rawAcc = 100 * (0.55 * onsetScore + 0.35 * durationScore + 0.1 * countScore);
  const accuracyPct = Number(Math.max(0, Math.min(100, rawAcc)).toFixed(1));
  const roundPoints = Math.round(accuracyPct * 10);

  return {
    accuracyPct,
    roundPoints,
    onsetScore: Number((onsetScore * 100).toFixed(1)),
    durationScore: Number((durationScore * 100).toFixed(1)),
    avgErrorMs,
    hitCount: events.length,
  };
}
