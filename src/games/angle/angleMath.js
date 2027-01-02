// Shared Angle Guessing math for "Acute Crisis!" / "각이 안 나오네?!" (server.js + React)

export const ANGLE_STAGE_W = 1600;
export const ANGLE_STAGE_H = 1000;
export const VERTEX_X = 800;
export const VERTEX_Y = 760;
export const RAY_LEN = 580;
export const ANGLE_MIN = 3;
export const ANGLE_MAX = 177;
export const ANGLE_TOTAL_ROUNDS = 5;

const RAY_COLORS = ['#EF477A', '#F5831F', '#4F66B0', '#16A34A', '#EF477A'];
const GOO_VARIANTS = ['lime', 'tangerine', 'berry'];
const SHADOW_EPISODES = ['teen_phone', 'auntie_umbrella', 'grandpa_hat', 'kid_balloon'];
const CAT_COATS = ['tuxedo', 'tabby'];
const NOTE_TONES = ['yellow', 'pink', 'mint'];

export function clampAngle(deg) {
  const n = Number(deg);
  if (!Number.isFinite(n)) return 60;
  return Math.max(ANGLE_MIN, Math.min(ANGLE_MAX, n));
}

export function getRayTip(baseTilt = 0, angleDeg = 0, len = RAY_LEN) {
  const baseRad = (baseTilt * Math.PI) / 180;
  const rayRad = baseRad - (angleDeg * Math.PI) / 180;
  return {
    x: VERTEX_X + len * Math.cos(rayRad),
    y: VERTEX_Y + len * Math.sin(rayRad),
    rad: rayRad,
  };
}

export function getBaseTip(baseTilt = 0, len = RAY_LEN) {
  return getRayTip(baseTilt, 0, len);
}

export function buildAngleWedgePath(baseTilt = 0, angleDeg = 45, radius = 150) {
  const clamped = clampAngle(angleDeg);
  const b = getBaseTip(baseTilt, radius);
  const t = getRayTip(baseTilt, clamped, radius);
  return `M ${VERTEX_X} ${VERTEX_Y} L ${b.x.toFixed(2)} ${b.y.toFixed(2)} A ${radius} ${radius} 0 0 0 ${t.x.toFixed(2)} ${t.y.toFixed(2)} Z`;
}

export function buildAngleArcPath(baseTilt = 0, angleDeg = 45, radius = 150) {
  const clamped = clampAngle(angleDeg);
  const b = getBaseTip(baseTilt, radius);
  const t = getRayTip(baseTilt, clamped, radius);
  return `M ${b.x.toFixed(2)} ${b.y.toFixed(2)} A ${radius} ${radius} 0 0 0 ${t.x.toFixed(2)} ${t.y.toFixed(2)}`;
}

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildRound5Event(targetAngle, baseTilt, forcedType = null) {
  // Shadow only spawns when both angle arms clear the head/shoulders silhouette cleanly (not steep 77°..103°).
  const shadowSafe = targetAngle <= 76 || targetAngle >= 104;
  const pool = shadowSafe
    ? ['goo', 'shadow', 'broken_lcd', 'cat', 'sticky_note']
    : ['goo', 'broken_lcd', 'cat', 'sticky_note'];
  const type = forcedType && (forcedType !== 'shadow' || shadowSafe)
    ? forcedType
    : pickRandom(pool);

  const seed = Math.floor(Math.random() * 100000);
  if (type === 'goo') {
    return {
      type: 'goo',
      colorVariant: pickRandom(GOO_VARIANTS),
      seed,
    };
  }
  if (type === 'shadow') {
    return {
      type: 'shadow',
      episode: pickRandom(SHADOW_EPISODES),
      enterFrom: Math.random() < 0.5 ? 'left' : 'right',
      seed,
    };
  }
  if (type === 'broken_lcd') {
    const bTip = getBaseTip(baseTilt);
    const tTip = getRayTip(baseTilt, targetAngle);
    const bRad = Math.atan2(bTip.y - VERTEX_Y, bTip.x - VERTEX_X);
    const tRad = Math.atan2(tTip.y - VERTEX_Y, tTip.x - VERTEX_X);
    // Midpoint angle bisector pointing into the angle sector
    const halfSpread = ((clampAngle(targetAngle) * Math.PI) / 180) * 0.5;
    const damageBisectorRad = bRad - halfSpread;
    return {
      type: 'broken_lcd',
      seed,
      damageBisectorRad: Number(damageBisectorRad.toFixed(4)),
      spreadRad: Number(Math.max(0.32, Math.min(1.55, halfSpread)).toFixed(4)),
      bRad: Number(bRad.toFixed(4)),
      tRad: Number(tRad.toFixed(4)),
    };
  }
  if (type === 'cat') {
    return {
      type: 'cat',
      coat: pickRandom(CAT_COATS),
      enterFrom: Math.random() < 0.5 ? 'left' : 'right',
      seed,
    };
  }
  return {
    type: 'sticky_note',
    noteTone: pickRandom(NOTE_TONES),
    seed,
  };
}

export function generateAngleRounds(count = ANGLE_TOTAL_ROUNDS) {
  const buckets = shuffle([
    () => randRange(18, 62),
    () => {
      let a = randRange(68, 122);
      for (let i = 0; i < 12 && a >= 87 && a <= 93; i++) {
        a = randRange(68, 122);
      }
      return a;
    },
    () => randRange(126, 162),
  ]);
  const colors = shuffle(RAY_COLORS);

  const rounds = [];
  for (let i = 0; i < count; i++) {
    const rNum = i + 1;
    let targetAngle = Number(buckets[i % buckets.length]().toFixed(1));
    let baseTilt = 0;
    let twist = 'normal';
    let twistParams = null;
    let round5Event = null;

    if (rNum === 2) {
      const sign = Math.random() < 0.5 ? -1 : 1;
      baseTilt = Number((sign * randRange(6, 12)).toFixed(1));
    } else if (rNum === 3) {
      twist = 'float_rotate';
      const sign = Math.random() < 0.5 ? -1 : 1;
      baseTilt = Number((sign * randRange(4, 10)).toFixed(1));
      twistParams = {
        floatSeed: Math.floor(Math.random() * 10000),
        rotDir: Math.random() < 0.5 ? -1 : 1,
        rotSpeedDegPerSec: Number(randRange(11, 16).toFixed(2)),
        ampX: Number(randRange(120, 150).toFixed(1)),
        ampY: Number(randRange(55, 75).toFixed(1)),
      };
    } else if (rNum === 4) {
      twist = 'slit_scan';
      const sign = Math.random() < 0.5 ? -1 : 1;
      baseTilt = Number((sign * randRange(5, 11)).toFixed(1));
      const slitAxis = targetAngle <= 42 || targetAngle >= 132 ? 'horizontal' : 'vertical';
      twistParams = {
        slitAxis,
        slitDir: Math.random() < 0.5 ? 1 : -1,
      };
    } else if (rNum >= 5) {
      twist = 'round5_event';
      targetAngle = Number(randRange(26, 154).toFixed(1));
      if (targetAngle >= 87 && targetAngle <= 93) {
        targetAngle = Math.random() < 0.5 ? 72.4 : 114.6;
      }
      const sign = Math.random() < 0.5 ? -1 : 1;
      baseTilt = Number((sign * randRange(3, 10)).toFixed(1));
      round5Event = buildRound5Event(targetAngle, baseTilt);
    }

    rounds.push({
      round: rNum,
      targetAngle,
      baseTilt,
      color: colors[i % colors.length],
      twist,
      twistParams,
      round5Event,
    });
  }
  return rounds;
}

export function scoreAngleMatch(targetAngle, guessAngle) {
  const target = clampAngle(targetAngle);
  const guess = clampAngle(guessAngle);
  const errDeg = Math.abs(target - guess);
  const accuracyPct =
    errDeg < 0.05
      ? 100.0
      : Number((100 * Math.exp(-Math.pow(errDeg / 20, 1.35))).toFixed(1));
  const roundPoints = Math.round(accuracyPct * 10);
  return {
    errDeg: Number(errDeg.toFixed(1)),
    accuracyPct,
    roundPoints,
  };
}

export function computeTipZoomViewBox(baseTilt = 0, targetAngle = 60, guessAngle = 65) {
  const T = getRayTip(baseTilt, targetAngle);
  const G = getRayTip(baseTilt, guessAngle);
  const dist = Math.hypot(G.x - T.x, G.y - T.y);

  let cx;
  let cy;
  let box;
  let offscreenAngle = null;

  if (dist <= 280) {
    cx = (T.x + G.x) * 0.5;
    cy = (T.y + G.y) * 0.5;
    box = Math.max(210, Math.min(440, dist * 1.95 + 115));
  } else {
    cx = T.x;
    cy = T.y;
    box = 280;
    offscreenAngle = (Math.atan2(G.y - T.y, G.x - T.x) * 180) / Math.PI;
  }

  return {
    viewBox: `${(cx - box * 0.5).toFixed(1)} ${(cy - box * 0.5).toFixed(1)} ${box.toFixed(1)} ${box.toFixed(1)}`,
    box,
    cx,
    cy,
    targetTip: T,
    guessTip: G,
    offscreenAngle,
  };
}
