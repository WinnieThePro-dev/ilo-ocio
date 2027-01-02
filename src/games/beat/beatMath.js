// Shared K-Pop Crowd "Hey!" timing math, 5 K-pop songs, voice-memo bar generator, and scoring

export const BEAT_DURATION_MS = 5000;
export const BEAT_TOTAL_ROUNDS = 3;
export const WAVEFORM_BINS = 112;

export const KPOP_SONGS = [
  {
    id: 'royalpop',
    name: 'Candy Crush Pop',
    koName: '캔디 팝',
    beatCount: 10,
    stepsPerBar: 16,
    totalSteps: 40,
    bpm: 120,
    keyRootMidi: 65, // F Major (Bbmaj7 -> C7 -> Am7)
    scale: [65, 69, 72, 74, 77],
    color: '#EF477A',
  },
  {
    id: 'seoulfunk',
    name: 'Midnight Disco',
    koName: '서울 디스코',
    beatCount: 10,
    stepsPerBar: 16,
    totalSteps: 40,
    bpm: 120,
    keyRootMidi: 67, // G Minor (Gm9 -> C13 -> Fmaj7)
    scale: [67, 70, 74, 77, 79],
    color: '#F5831F',
  },
  {
    id: 'dreamyrnb',
    name: 'Velvet Groove',
    koName: '벨벳 알앤비',
    beatCount: 8,
    stepsPerBar: 16,
    totalSteps: 32,
    bpm: 96,
    keyRootMidi: 63, // Eb Major (Abmaj7 -> Gm7)
    scale: [63, 67, 70, 72, 75],
    color: '#4F66B0',
  },
  {
    id: 'hypercrush',
    name: 'Cyber Crush',
    koName: '사이버 크러시',
    beatCount: 12,
    stepsPerBar: 16,
    totalSteps: 48,
    bpm: 144,
    keyRootMidi: 69, // A Minor (Am -> F -> C)
    scale: [69, 72, 76, 79, 81],
    color: '#FFC82C',
  },
  {
    id: 'sunshine',
    name: 'Bubblegum Bounce',
    koName: '버블검 바운스',
    beatCount: 10,
    stepsPerBar: 16,
    totalSteps: 40,
    bpm: 120,
    keyRootMidi: 60, // C Major (Fmaj7 -> G6 -> Em7)
    scale: [60, 64, 67, 69, 72],
    color: '#7AC79B',
  },
];

// Re-export for backwards compatibility
export const BASE_GROOVES = KPOP_SONGS;

function shuffle(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Curated beat-locked K-pop fanchant templates: [beatPos, durBeats, isLong]
// Guaranteed: locked to musical beats/half-beats, 4–6 cheers, 1–2 long holds, gaps >= 280ms, endMs <= 4780ms
const FANCHANT_TEMPLATES = {
  10: [
    [[1, 0.44, false], [3, 0.44, false], [5, 1.24, true], [8, 0.44, false]],
    [[1, 0.44, false], [2, 0.44, false], [4, 1.28, true], [7, 0.44, false], [8.5, 0.44, false]],
    [[0.5, 0.44, false], [2, 1.2, true], [5, 0.44, false], [6.5, 0.44, false], [8, 1.24, true]],
    [[1, 0.44, false], [3, 0.44, false], [4.5, 0.44, false], [6, 0.44, false], [7.5, 1.44, true]],
    [[1, 1.24, true], [4, 0.44, false], [5.5, 0.44, false], [7.5, 0.44, false], [8.5, 0.44, false]],
    [[0.5, 0.42, false], [2, 0.42, false], [3, 0.42, false], [4.5, 1.18, true], [7, 0.42, false], [8.5, 0.42, false]],
  ],
  8: [
    [[1, 0.36, false], [2.5, 0.36, false], [4, 1.1, true], [6.5, 0.36, false]],
    [[0.5, 0.36, false], [2, 0.36, false], [3, 1.04, true], [5.5, 0.36, false], [6.5, 0.36, false]],
    [[1, 0.96, true], [3, 0.36, false], [4.5, 0.36, false], [6, 1.12, true]],
    [[1, 0.36, false], [2, 0.36, false], [3.5, 0.36, false], [5, 0.36, false], [6, 1.12, true]],
    [[0.5, 0.36, false], [1.5, 0.36, false], [3, 0.96, true], [5, 0.36, false], [6.5, 0.36, false]],
    [[1, 0.36, false], [2.5, 0.96, true], [4.5, 0.36, false], [5.5, 0.36, false], [6.5, 0.36, false]],
  ],
  12: [
    [[1, 0.54, false], [3, 0.54, false], [5, 1.56, true], [8, 0.54, false], [10, 0.54, false]],
    [[1, 0.54, false], [2.5, 0.54, false], [4, 1.5, true], [7, 0.54, false], [9, 1.5, true]],
    [[1, 1.5, true], [4, 0.54, false], [6, 0.54, false], [8, 0.54, false], [9.5, 0.54, false]],
    [[1, 0.54, false], [2.5, 0.54, false], [4, 0.54, false], [6, 1.62, true], [9.5, 0.54, false]],
    [[1, 0.54, false], [3, 0.54, false], [5, 0.54, false], [6.5, 0.54, false], [8, 1.68, true]],
    [[1, 0.52, false], [2.5, 0.52, false], [4, 1.44, true], [6.5, 0.52, false], [8, 0.52, false], [9.5, 0.52, false]],
  ],
};

function buildBeatLockedHeys(song, templateIndex = 0) {
  const bank = FANCHANT_TEMPLATES[song.beatCount] || FANCHANT_TEMPLATES[10];
  const tpl = bank[((templateIndex % bank.length) + bank.length) % bank.length];
  const beatMs = BEAT_DURATION_MS / song.beatCount;
  const maxEnd = 4780;

  return tpl
    .map(([beatPos, durBeats, isLong]) => {
      const startMs = Math.round(beatPos * beatMs);
      const endMs = Math.min(maxEnd, Math.round((beatPos + durBeats) * beatMs));
      return {
        startMs,
        endMs: Math.max(startMs + 140, endMs),
        isLong: Boolean(isLong || endMs - startMs >= 420),
        noteMidi: song.keyRootMidi,
        beatPos,
      };
    })
    .filter((h) => h.startMs < maxEnd - 150);
}

export function generateBeatRounds(count = BEAT_TOTAL_ROUNDS) {
  const pickedSongs = shuffle(KPOP_SONGS);
  const templateOrder = shuffle([0, 1, 2, 3, 4, 5]);
  const rounds = [];
  for (let i = 0; i < count; i++) {
    const g = pickedSongs[i % pickedSongs.length];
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
      notes: buildBeatLockedHeys(g, templateOrder[i % templateOrder.length]),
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
        maxVal = Math.max(maxVal, 0.24);
      } else if (tCenter > ev.endMs && tCenter - ev.endMs < binMs * 0.85) {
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

  // 2) 35% Continuous 250-bin envelope IoU (20ms/bin, ±25ms soft shoulders)
  const numBins = 250;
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

/**
 * Partitions the ~300-person 3D concert audience horizontally into N = players.length equal
 * invisible vertical lanes (left-to-right matching player number), placing each player near
 * the middle of their lane with subtle random horizontal jitter and a completely random depth row!
 */
export function assignConcertCrowdSlots(players = [], numRows = 12, numCols = 25) {
  const ordered = (Array.isArray(players) ? players : [])
    .slice()
    .sort((a, b) => (a.number || 0) - (b.number || 0));
  const n = Math.max(1, ordered.length);
  const slots = {};
  ordered.forEach((p, idx) => {
    const laneLeft = idx / n;
    const laneWidth = 1 / n;
    const jitter = (Math.random() - 0.5) * 0.34 * laneWidth; // ±17% around lane middle
    const xNorm = Math.max(laneLeft + 0.08 * laneWidth, Math.min(laneLeft + 0.92 * laneWidth, laneLeft + laneWidth * 0.5 + jitter));
    const col = Math.max(0, Math.min(numCols - 1, Math.floor(xNorm * numCols)));
    const row = 2 + Math.floor(Math.random() * Math.max(1, numRows - 3)); // random vertical height (2..numRows-2)
    slots[p.id] = {
      laneIndex: idx,
      laneCount: n,
      xNorm: Number(xNorm.toFixed(4)),
      row,
      col,
      pan: Number((-0.78 + ((idx + 0.5) / n) * 1.56).toFixed(3)),
    };
  });
  return slots;
}
