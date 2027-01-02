// Shared Time Guessing math for "Time's Up... Maybe" / "대충 5초 됐겠지" (server.js + React)

export const TIME_TOTAL_ROUNDS = 2;
export const TIME_MIN_TARGET_MS = 7000;
export const TIME_MAX_TARGET_MS = 20000;
export const TIME_PICK_MS = 25000;
export const TIME_COUNTDOWN_MS = 3200;
export const TIME_DRUMROLL_MS = 1800;

function randInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function shuffle(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function generateTimeRounds(count = TIME_TOTAL_ROUNDS) {
  // Always pair one medium-short (7.0–13.0s) and one long (13.5–20.0s), shuffled across rounds!
  const ranges = shuffle([
    [7000, 13000],
    [13500, 20000],
  ]);
  const rounds = [];
  for (let i = 0; i < count; i++) {
    const [lo, hi] = ranges[i % ranges.length];
    let targetMs = randInt(lo, hi);
    // Avoid boring exact .000 endings so milliseconds matter
    if (targetMs % 1000 === 0) targetMs += randInt(137, 863);
    targetMs = Math.max(TIME_MIN_TARGET_MS, Math.min(TIME_MAX_TARGET_MS, targetMs));

    const fadeStartMs = randInt(1800, 2550);
    const fadeEndMs = Math.max(3200, Math.min(4900, Math.max(fadeStartMs + 1300, randInt(3400, 4850))));

    rounds.push({
      round: i + 1,
      targetMs,
      fadeStartMs,
      fadeEndMs,
    });
  }
  return rounds;
}

/**
 * Formats milliseconds as crisp stopwatch "SS.mmm" (e.g. 12458 -> "12.458").
 */
export function formatStopwatch(ms) {
  const safe = Math.max(0, Math.round(Number(ms) || 0));
  const secs = Math.floor(safe / 1000);
  const rem = safe % 1000;
  return `${String(secs).padStart(2, '0')}.${String(rem).padStart(3, '0')}`;
}

/**
 * Formats signed error in seconds (e.g. +420 -> "+0.42s", -1150 -> "-1.15s", 0 -> "EXACT!").
 */
export function formatSecondsSigned(diffMs) {
  const d = Math.round(Number(diffMs) || 0);
  if (Math.abs(d) < 5) return '0.00s';
  const sign = d > 0 ? '+' : '-';
  return `${sign}${(Math.abs(d) / 1000).toFixed(2)}s`;
}

/**
 * Parses typed stopwatch input ("12.45", "9", "08.321") into integer milliseconds in [0, 60000], or null.
 */
export function sanitizeTimeGuessMs(raw) {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!str) return null;
  if (!/^\d{1,2}(\.\d{0,3})?$/.test(str)) {
    const n = Number(str);
    if (!Number.isFinite(n) || n < 0) return null;
    return Math.round(Math.min(60, n) * 1000);
  }
  const n = Number(str);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(Math.min(60, n) * 1000);
}

/**
 * Computes fairness accuracy & points for Time Guessing.
 * <50ms off = 100.0%, smooth exponential falloff centered at 2.4s.
 */
export function scoreTimeMatch(targetMs, guessMs) {
  const target = Math.max(TIME_MIN_TARGET_MS, Math.min(TIME_MAX_TARGET_MS, Number(targetMs) || 10000));
  if (guessMs === null || guessMs === undefined || !Number.isFinite(Number(guessMs))) {
    return {
      guessMs: null,
      diffMs: 0,
      errMs: 99999,
      accuracyPct: 0,
      roundPoints: 0,
    };
  }
  const cleanGuess = Math.max(0, Math.min(60000, Math.round(Number(guessMs))));
  const diffMs = cleanGuess - target;
  const errMs = Math.abs(diffMs);
  const accuracyPct =
    errMs < 50
      ? 100.0
      : Number((100 * Math.exp(-Math.pow(errMs / 2400, 1.35))).toFixed(1));
  const roundPoints = Math.round(accuracyPct * 10);

  return {
    guessMs: cleanGuess,
    diffMs,
    errMs,
    accuracyPct,
    roundPoints,
  };
}
