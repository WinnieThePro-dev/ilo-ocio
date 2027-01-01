// Shared ES module used by both server.js (authoritative IoU scoring) and the Vite frontend!

export const STAGE_W = 1600;
export const STAGE_H = 1000;
export const SIZE_MIN = 12;
export const SIZE_MAX = 100;

export const SHAPE_TYPES = [
  'square',
  'circle',
  'triangle',
  'star',
  'moon',
  'heart',
  'diamond',
  'arrow',
  'pentagon',
];

const SHAPE_PALETTE = [
  '#1E293B',
  '#EF477A',
  '#4F66B0',
  '#F5831F',
  '#16A34A',
  '#7C3AED',
];

export function clamp(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

export function normalizeDeg(deg) {
  const n = Number(deg);
  if (!Number.isFinite(n)) return 0;
  return ((n % 360) + 360) % 360;
}

export function sizeToRadius(size) {
  return 44 + ((clamp(size, SIZE_MIN, SIZE_MAX) - SIZE_MIN) / (SIZE_MAX - SIZE_MIN)) * 146;
}

// Build normalized unit polygons (-1..+1 radius) so SVG paths & IoU hit-tests match identically!
function regularPolygonVerts(sides, r = 0.9, startDeg = -90) {
  const out = [];
  for (let i = 0; i < sides; i++) {
    const a = ((startDeg + (i * 360) / sides) * Math.PI) / 180;
    out.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return out;
}

function starVerts(points = 5, outerR = 0.94, innerR = 0.42, startDeg = -90) {
  const out = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = ((startDeg + (i * 180) / points) * Math.PI) / 180;
    out.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return out;
}

function heartVerts(steps = 36) {
  const raw = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
    raw.push([x / 18.2, (y + 1.4) / 18.2]);
  }
  return raw;
}

const ARROW_VERTS = [
  [0, -0.94],
  [0.78, -0.10],
  [0.34, -0.10],
  [0.34, 0.92],
  [-0.34, 0.92],
  [-0.34, -0.10],
  [-0.78, -0.10],
];

const DIAMOND_VERTS = [
  [0, -0.94],
  [0.74, 0],
  [0, 0.94],
  [-0.74, 0],
];

const TRIANGLE_VERTS = regularPolygonVerts(3, 0.96, -90);
const PENTAGON_VERTS = regularPolygonVerts(5, 0.92, -90);
const STAR_VERTS = starVerts(5, 0.95, 0.42, -90);
const HEART_VERTS = heartVerts(36);

function vertsToSvgPath(verts) {
  return (
    verts
      .map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${(x * 100).toFixed(1)} ${(y * 100).toFixed(1)}`)
      .join(' ') + ' Z'
  );
}

// Exact crescent moon path built from outer circle (r=88, center 0,0) minus offset circle (r=72, center 36,-10)
function buildMoonPath(steps = 40) {
  // Sample exact circle-difference boundary cleanly via intersection angles
  const R = 88;
  const r = 72;
  const cx = 36;
  const cy = -10;
  const d = Math.hypot(cx, cy);
  const baseAngle = Math.atan2(cy, cx);
  const cosAlpha = clamp((R * R + d * d - r * r) / (2 * R * d), -1, 1);
  const alpha = Math.acos(cosAlpha);
  const p1x = R * Math.cos(baseAngle + alpha);
  const p1y = R * Math.sin(baseAngle + alpha);
  const p2x = R * Math.cos(baseAngle - alpha);
  const p2y = R * Math.sin(baseAngle - alpha);
  // Outer arc (long sweep, CCW from p1 to p2 avoiding cutout)
  // Inner arc (cuts back from p2 to p1)
  return [
    `M ${p1x.toFixed(1)} ${p1y.toFixed(1)}`,
    `A ${R} ${R} 0 1 1 ${p2x.toFixed(1)} ${p2y.toFixed(1)}`,
    `A ${r} ${r} 0 0 0 ${p1x.toFixed(1)} ${p1y.toFixed(1)}`,
    'Z',
  ].join(' ');
}

// SVG paths defined in -100..+100 normalized unit space (centered at 0,0)
export const SHAPE_SVG_PATHS = {
  square: 'M -82 -82 L 82 -82 L 82 82 L -82 82 Z',
  circle: 'M 88 0 A 88 88 0 1 0 -88 0 A 88 88 0 1 0 88 0 Z',
  triangle: vertsToSvgPath(TRIANGLE_VERTS),
  star: vertsToSvgPath(STAR_VERTS),
  moon: buildMoonPath(),
  heart: vertsToSvgPath(HEART_VERTS),
  diamond: vertsToSvgPath(DIAMOND_VERTS),
  arrow: vertsToSvgPath(ARROW_VERTS),
  pentagon: vertsToSvgPath(PENTAGON_VERTS),
};

const UNIT_POLYGONS = {
  triangle: TRIANGLE_VERTS,
  star: STAR_VERTS,
  heart: HEART_VERTS,
  diamond: DIAMOND_VERTS,
  arrow: ARROW_VERTS,
  pentagon: PENTAGON_VERTS,
};

function pointInPolygon(x, y, verts) {
  let inside = false;
  for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
    const xi = verts[i][0];
    const yi = verts[i][1];
    const xj = verts[j][0];
    const yj = verts[j][1];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

// Exact point-in-shape test in normalized -1..+1 unit space
export function isPointInUnitShape(type, ux, uy) {
  if (type === 'square') {
    return Math.abs(ux) <= 0.82 && Math.abs(uy) <= 0.82;
  }
  if (type === 'circle') {
    return ux * ux + uy * uy <= 0.88 * 0.88;
  }
  if (type === 'moon') {
    const inOuter = ux * ux + uy * uy <= 0.88 * 0.88;
    if (!inOuter) return false;
    const dx = ux - 0.36;
    const dy = uy + 0.10;
    return dx * dx + dy * dy > 0.72 * 0.72;
  }
  const poly = UNIT_POLYGONS[type];
  if (poly) return pointInPolygon(ux, uy, poly);
  return ux * ux + uy * uy <= 0.82 * 0.82;
}

export function shapeSvgTransform(shape) {
  const cx = (clamp(shape.x, 0, 100) / 100) * STAGE_W;
  const cy = (clamp(shape.y, 0, 100) / 100) * STAGE_H;
  const scale = sizeToRadius(shape.size) / 100;
  const sx = scale * (shape.stretchX || 1);
  const sy = scale * (shape.stretchY || 1);
  const rot = normalizeDeg(shape.rotation);
  return `translate(${cx.toFixed(1)}, ${cy.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
}

function makeWorldTester(shape) {
  const cx = (clamp(shape.x, 0, 100) / 100) * STAGE_W;
  const cy = (clamp(shape.y, 0, 100) / 100) * STAGE_H;
  const r = sizeToRadius(shape.size);
  const rx = r * (shape.stretchX || 1);
  const ry = r * (shape.stretchY || 1);
  const rad = (-normalizeDeg(shape.rotation) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const bound = Math.hypot(rx, ry) * 1.02;

  return {
    cx,
    cy,
    rx,
    ry,
    minX: cx - bound,
    maxX: cx + bound,
    minY: cy - bound,
    maxY: cy + bound,
    contains(px, py) {
      const dx = px - cx;
      const dy = py - cy;
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;
      const ux = lx / rx;
      const uy = ly / ry;
      if (Math.abs(ux) > 1.05 || Math.abs(uy) > 1.05) return false;
      return isPointInUnitShape(shape.type, ux, uy);
    },
  };
}

// Exact symmetry-aware IoU scoring via 48x48 sampling across the union bounding box!
export function scoreShapeMatch(target, guessRaw) {
  const guess = {
    type: target.type,
    stretchX: target.stretchX || 1,
    stretchY: target.stretchY || 1,
    x: clamp(guessRaw?.x ?? 50, 0, 100),
    y: clamp(guessRaw?.y ?? 50, 0, 100),
    size: clamp(guessRaw?.size ?? 48, SIZE_MIN, SIZE_MAX),
    rotation: normalizeDeg(guessRaw?.rotation ?? 0),
  };

  const t = makeWorldTester(target);
  const g = makeWorldTester(guess);

  const minX = Math.min(t.minX, g.minX);
  const maxX = Math.max(t.maxX, g.maxX);
  const minY = Math.min(t.minY, g.minY);
  const maxY = Math.max(t.maxY, g.maxY);

  const N = 48;
  const stepX = (maxX - minX) / N;
  const stepY = (maxY - minY) / N;
  let inter = 0;
  let union = 0;

  for (let iy = 0; iy < N; iy++) {
    const py = minY + (iy + 0.5) * stepY;
    for (let ix = 0; ix < N; ix++) {
      const px = minX + (ix + 0.5) * stepX;
      const inT = t.contains(px, py);
      const inG = g.contains(px, py);
      if (inT || inG) {
        union += 1;
        if (inT && inG) inter += 1;
      }
    }
  }

  const iou = union > 0 ? inter / union : 0;
  let accuracyPct;

  if (iou >= 0.985) {
    accuracyPct = 100.0;
  } else if (iou > 0) {
    accuracyPct = Number(clamp(12 + 88 * Math.pow(iou, 0.76), 0, 100).toFixed(1));
  } else {
    const dist = Math.hypot(t.cx - g.cx, t.cy - g.cy);
    const sizeDiff = Math.abs(target.size - guess.size) / (SIZE_MAX - SIZE_MIN);
    const prox = clamp(1 - (dist / 1050) * 0.85 - sizeDiff * 0.15, 0, 1);
    accuracyPct = Number(clamp(12 * Math.pow(prox, 1.45), 0, 12).toFixed(1));
  }

  const roundPoints = Math.round(accuracyPct * 10);
  return { iou: Number(iou.toFixed(4)), accuracyPct, roundPoints };
}

// Compute a crisp square zoomed-in SVG viewBox centered tightly on the target shape (framing guess too if nearby)
export function computeZoomViewBox(target, guess) {
  const tcx = (clamp(target.x, 0, 100) / 100) * STAGE_W;
  const tcy = (clamp(target.y, 0, 100) / 100) * STAGE_H;
  const targetR = sizeToRadius(target.size);
  const maxStretch = Math.max(target.stretchX || 1, target.stretchY || 1);
  const baseHalf = Math.max(150, targetR * maxStretch * 1.65);

  const gcx = (clamp(guess?.x ?? 50, 0, 100) / 100) * STAGE_W;
  const gcy = (clamp(guess?.y ?? 50, 0, 100) / 100) * STAGE_H;
  const guessR = sizeToRadius(guess?.size ?? 48);

  const dist = Math.hypot(gcx - tcx, gcy - tcy);
  const maxHalf = 460;

  let centerX = tcx;
  let centerY = tcy;
  let half = baseHalf;
  let offscreenAngle = null;

  if (dist <= baseHalf * 2.1) {
    // Gently frame both target and guess inside one clean zoomed square
    centerX = (tcx + gcx) * 0.5;
    centerY = (tcy + gcy) * 0.5;
    const neededX = Math.max(Math.abs(tcx - centerX) + targetR * maxStretch, Math.abs(gcx - centerX) + guessR * maxStretch);
    const neededY = Math.max(Math.abs(tcy - centerY) + targetR * maxStretch, Math.abs(gcy - centerY) + guessR * maxStretch);
    half = clamp(Math.max(baseHalf, neededX * 1.24, neededY * 1.24), baseHalf, maxHalf);
    if (dist + guessR * maxStretch > half * 1.45) {
      offscreenAngle = (Math.atan2(gcy - tcy, gcx - tcx) * 180) / Math.PI;
    }
  } else {
    offscreenAngle = (Math.atan2(gcy - tcy, gcx - tcx) * 180) / Math.PI;
  }

  return {
    vx: centerX - half,
    vy: centerY - half,
    vw: half * 2,
    vh: half * 2,
    viewBox: `${(centerX - half).toFixed(1)} ${(centerY - half).toFixed(1)} ${(half * 2).toFixed(1)} ${(half * 2).toFixed(1)}`,
    offscreenAngle,
  };
}

function shuffle(arr) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Generate 3 distinct rounds with 3 well-separated stretched shapes per round
export function generateShapeRounds(count = 3) {
  const targetPool = shuffle(SHAPE_TYPES).slice(0, count);
  const rounds = [];

  for (let r = 0; r < count; r++) {
    const missingType = targetPool[r];
    const decoys = shuffle(SHAPE_TYPES.filter((t) => t !== missingType)).slice(0, 2);
    const types = [missingType, decoys[0], decoys[1]];
    const colors = shuffle(SHAPE_PALETTE).slice(0, 3);
    const placed = [];

    for (let i = 0; i < 3; i++) {
      let x = 50;
      let y = 50;
      for (let attempt = 0; attempt < 50; attempt++) {
        const cxPct = 16 + Math.random() * 68; // 16..84
        const cyPct = 20 + Math.random() * 60; // 20..80
        const wx = (cxPct / 100) * STAGE_W;
        const wy = (cyPct / 100) * STAGE_H;
        const ok = placed.every((p) => {
          const px = (p.x / 100) * STAGE_W;
          const py = (p.y / 100) * STAGE_H;
          return Math.hypot(wx - px, wy - py) >= 340;
        });
        x = cxPct;
        y = cyPct;
        if (ok) break;
      }

      const ratio = 0.68 + Math.random() * 0.78; // 0.68..1.46 stretch
      placed.push({
        id: `r${r + 1}_s${i}`,
        type: types[i],
        color: colors[i],
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
        size: Math.round((28 + Math.random() * 52) * 10) / 10, // 28..80
        rotation: Math.round(Math.random() * 359),
        stretchX: Math.round(ratio * 100) / 100,
        stretchY: Math.round((1 / ratio) * 100) / 100,
      });
    }

    // Randomly shuffle display order so missing shape isn't always index 0
    const ordered = shuffle(placed);
    const missingIndex = ordered.findIndex((s) => s.type === missingType);

    rounds.push({
      round: r + 1,
      shapes: ordered,
      missingIndex,
    });
  }

  return rounds;
}
