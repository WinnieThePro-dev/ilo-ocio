import React, { useEffect, useRef, useState } from 'react';
import { EXACT_VECTORS } from '../data/exactVectors.js';
import { audioEngine } from '../audio/audioEngine.js';

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Exact After Effects-style cubic-bezier(x1, y1, x2, y2) solver via Newton-Raphson.
 * Guarantees exact 0 at t <= 0 and exact 1 at t >= 1.
 */
function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;

  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  const sampleX = (u) => ((ax * u + bx) * u + cx) * u;
  const sampleY = (u) => ((ay * u + by) * u + cy) * u;
  const sampleDX = (u) => (3 * ax * u + 2 * bx) * u + cx;

  return function ease(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let u = t;
    for (let i = 0; i < 6; i++) {
      const err = sampleX(u) - t;
      if (Math.abs(err) < 1e-6) break;
      const dx = sampleDX(u);
      if (Math.abs(dx) < 1e-6) break;
      u -= err / dx;
    }
    if (u < 0 || u > 1) {
      let lo = 0;
      let hi = 1;
      u = t;
      for (let i = 0; i < 12; i++) {
        const val = sampleX(u);
        if (val < t) lo = u;
        else hi = u;
        u = (lo + hi) * 0.5;
      }
    }
    return sampleY(u);
  };
}

// Studio-tuned After Effects speed-graph curves (zero wobble!)
const AE_WHIP = cubicBezier(0.68, 0.0, 0.16, 1.0);
const AE_SILK = cubicBezier(0.22, 1.0, 0.36, 1.0);
const AE_SWIRL = cubicBezier(0.42, 0.0, 0.18, 1.0);
const AE_POP = cubicBezier(0.18, 1.24, 0.32, 1.0);

/**
 * Generates a crisp, mathematically smooth closed calligraphic ribbon SVG path along
 * parametric curve `sampleFn(s)` over `[sStart, sEnd]`.
 * - Smoothly tapers from a delicate tail (`0.14×`) to a lush body (`1.0×`).
 * - Optional crisp arrowhead tip at the leading head (`arrowTip > 0`).
 * - ZERO sine-wave jitter, ZERO opacity fading!
 */
function buildTaperedRibbonPath(sampleFn, sStart, sEnd, halfWidthFn, steps = 32, arrowTip = 0) {
  const span = sEnd - sStart;
  if (span <= 0.002) return '';

  const n = Math.max(4, Math.round(steps));
  const pts = new Array(n + 1);
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    pts[i] = sampleFn(sStart + span * f);
  }

  const left = new Array(n + 1);
  const right = new Array(n + 1);

  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const pPrev = pts[Math.max(0, i - 1)];
    const pNext = pts[Math.min(n, i + 1)];
    let tx = pNext.x - pPrev.x;
    let ty = pNext.y - pPrev.y;
    const tlen = Math.hypot(tx, ty) || 1;
    tx /= tlen;
    ty /= tlen;
    const nx = -ty;
    const ny = tx;

    const baseHw = typeof halfWidthFn === 'function' ? halfWidthFn(sStart + span * f, f) : halfWidthFn;
    // Tail tapers cleanly, body stays bold, head rounds neatly (or flares into arrow neck)
    let taper;
    if (arrowTip > 0 && f > 0.88) {
      taper = 1.0;
    } else if (f < 0.72) {
      taper = 0.14 + 0.86 * Math.sin((f / 0.72) * (Math.PI * 0.5));
    } else {
      taper = arrowTip > 0 ? 1.0 : 0.72 + 0.28 * Math.cos(((f - 0.72) / 0.28) * (Math.PI * 0.5));
    }

    const hw = baseHw * taper;
    left[i] = [pts[i].x + nx * hw, pts[i].y + ny * hw];
    right[i] = [pts[i].x - nx * hw, pts[i].y - ny * hw];
  }

  let d = `M ${left[0][0].toFixed(2)} ${left[0][1].toFixed(2)}`;
  for (let i = 1; i <= n; i++) {
    d += ` L ${left[i][0].toFixed(2)} ${left[i][1].toFixed(2)}`;
  }

  if (arrowTip > 0) {
    const pEnd = pts[n];
    const pPrev = pts[n - 1];
    let tx = pEnd.x - pPrev.x;
    let ty = pEnd.y - pPrev.y;
    const tlen = Math.hypot(tx, ty) || 1;
    tx /= tlen;
    ty /= tlen;
    const nx = -ty;
    const ny = tx;
    const wing = arrowTip * 0.92;
    const backX = pEnd.x - tx * arrowTip * 0.28;
    const backY = pEnd.y - ty * arrowTip * 0.28;
    const tipX = pEnd.x + tx * arrowTip;
    const tipY = pEnd.y + ty * arrowTip;
    d += ` L ${(backX + nx * wing).toFixed(2)} ${(backY + ny * wing).toFixed(2)}`;
    d += ` L ${tipX.toFixed(2)} ${tipY.toFixed(2)}`;
    d += ` L ${(backX - nx * wing).toFixed(2)} ${(backY - ny * wing).toFixed(2)}`;
  }

  for (let i = n; i >= 0; i--) {
    d += ` L ${right[i][0].toFixed(2)} ${right[i][1].toFixed(2)}`;
  }
  d += ' Z';
  return d;
}

// Smooth cubic Bézier curve sampler
function cubicPt(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  return {
    x: uu * u * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + tt * t * p3.x,
    y: uu * u * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + tt * t * p3.y,
  };
}

// --- Smooth parametric ribbon paths for every letter (zero wobble!) ---
// 1. i1 (fast crisp left dart -> stem top-to-bottom at x=29.7)
const i1Curve = (s) => {
  if (s <= 0.72) {
    return cubicPt(
      { x: -460, y: 40 },
      { x: -240, y: -36 },
      { x: 10, y: 12 },
      { x: 29.7, y: 52 },
      s / 0.72
    );
  }
  const u = (s - 0.72) / 0.28;
  return { x: 29.7, y: 52 + 64 * u };
};

// 2. l (medium sweeping tall S-curve ribbon from top-left -> stem top-to-bottom at x=74.76)
const lCurve = (s) => {
  if (s <= 0.66) {
    return cubicPt(
      { x: -10, y: -420 },
      { x: -95, y: -195 },
      { x: 145, y: -85 },
      { x: 74.76, y: 16 },
      s / 0.66
    );
  }
  const u = (s - 0.66) / 0.34;
  return { x: 74.76, y: 16 + 100 * u };
};

// 3. oTop (playful bouncy curl from top-left -> 1.0 smooth orbit around (127.81, 84.98))
const oTopCurve = (s) => {
  const cx = 127.81;
  const cy = 84.98;
  const rEnd = 28.0;
  if (s <= 0.45) {
    const u = s / 0.45;
    return cubicPt(
      { x: -380, y: -300 },
      { x: -195, y: -165 },
      { x: 52, y: -25 },
      { x: cx - rEnd, y: cy },
      u
    );
  }
  const u = (s - 0.45) / 0.55;
  const theta = Math.PI + u * Math.PI * 2.05;
  return {
    x: cx + Math.cos(theta) * rEnd,
    y: cy + Math.sin(theta) * rEnd * 0.94,
  };
};

// 4. oBot (slower sweeping bottom loop from bottom-left -> 1.0 smooth orbit around (127.81, 146.09))
const oBotCurve = (s) => {
  const cx = 127.81;
  const cy = 146.09;
  const rEnd = 31.5;
  if (s <= 0.46) {
    const u = s / 0.46;
    return cubicPt(
      { x: -320, y: 420 },
      { x: -175, y: 265 },
      { x: 48, y: 215 },
      { x: cx - rEnd, y: cy },
      u
    );
  }
  const u = (s - 0.46) / 0.54;
  const theta = Math.PI - u * Math.PI * 2.05;
  return {
    x: cx + Math.cos(theta) * rEnd,
    y: cy + Math.sin(theta) * rEnd,
  };
};

// 5. HERO c (163): Smooth mathematical 2.25-turn inward clockwise spiral from far top-right!
//    Monotonically tightens from r=420px -> 115px -> 56px -> 31.5px around (209.68, 144.15),
//    and the final ~280° traces the EXACT body of `c` ending at its top-right arrowhead!
const C_CX = 209.68;
const C_CY = 144.15;
const C_END_ANGLE = Math.PI * 2 * 2 - 0.83; // ~2.25 turns landing cleanly on top-right arrow
const C_START_ANGLE = -0.74;
const cCurve = (s) => {
  const u = clamp01(s);
  const theta = C_START_ANGLE + (C_END_ANGLE - C_START_ANGLE) * u;
  // Smooth monotonic tightening: fast outer sweep -> graceful swirling inner loops -> exact 31.5px radius
  const inv = 1 - u;
  const r = 31.5 + 388.5 * Math.pow(inv, 2.85);
  return {
    x: C_CX + Math.cos(theta) * r,
    y: C_CY + Math.sin(theta) * r * (0.94 + 0.06 * u),
  };
};

// 6. i2 (ultra-snappy bottom whip -> stem bottom-to-top at x=266.96)
const i2Curve = (s) => {
  if (s <= 0.68) {
    return cubicPt(
      { x: 290, y: 440 },
      { x: 350, y: 310 },
      { x: 215, y: 240 },
      { x: 266.96, y: 180 },
      s / 0.68
    );
  }
  const u = (s - 0.68) / 0.32;
  return { x: 266.96, y: 180 - 62 * u };
};

// 7. oEnd (medium-fast roll-loop from far right -> 1.25 smooth loops around (324.88, 146.09))
const oEndCurve = (s) => {
  const cx = 324.88;
  const cy = 146.09;
  const rEnd = 31.5;
  if (s <= 0.42) {
    const u = s / 0.42;
    return cubicPt(
      { x: 560, y: 110 },
      { x: 470, y: 55 },
      { x: 392, y: 95 },
      { x: cx + rEnd, y: cy },
      u
    );
  }
  const u = (s - 0.42) / 0.58;
  const theta = u * Math.PI * 2.5;
  return {
    x: cx + Math.cos(theta) * rEnd,
    y: cy + Math.sin(theta) * rEnd,
  };
};

// Upper 'o' matching the exact stacked `oo` (id=158) top ring geometry
const TOP_O_EXACT_D = [
  'M 127.81 51.45',
  'A 36.28 33.53 0 1 1 127.80 51.45 Z',
  'M 127.75 65.76',
  'A 19.78 19.20 0 1 0 127.76 65.76 Z',
].join(' ');

// Short perimeter comic burst lines animated purely via stroke-dashoffset (ZERO fade!)
const BURST_LINES = [
  { x1: 12, y1: 18, x2: -10, y2: 2, stroke: '#000000', width: 4.2 },
  { x1: 48, y1: 10, x2: 40, y2: -12, stroke: '#F5831F', width: 4.0 },
  { x1: 356, y1: 92, x2: 380, y2: 78, stroke: '#EF477A', width: 4.0 },
  { x1: 370, y1: 126, x2: 394, y2: 121, stroke: '#000000', width: 4.2 },
  { x1: 90, y1: 184, x2: 74, y2: 204, stroke: '#4F66B0', width: 4.0 },
  { x1: 210, y1: 188, x2: 216, y2: 210, stroke: '#7AC79B', width: 4.0 },
].map((ln) => ({
  ...ln,
  len: Math.hypot(ln.x2 - ln.x1, ln.y2 - ln.y1),
}));

/**
 * Helper to drive a ribbon-to-letter handoff cleanly with ZERO opacity fade and ZERO clipping masks!
 */
function updateRibbonLetter(ribbonEl, letterEl, elapsed, spec) {
  const { start, dur, curve, tailLag, halfWidth, steps = 30, arrowTip = 0, cx, cy, popX = 0.08, popY = 0.08, rotStart = 0 } = spec;
  const end = start + dur;
  const handoff = start + dur * 0.68;
  const tailEnd = end + 110;

  if (ribbonEl) {
    if (elapsed < start || elapsed > tailEnd) {
      ribbonEl.setAttribute('d', '');
    } else {
      const headT = AE_SWIRL(clamp01((elapsed - start) / dur));
      const tailT = AE_WHIP(clamp01((elapsed - (start + dur * tailLag)) / (tailEnd - (start + dur * tailLag))));
      const sEnd = headT;
      const sStart = Math.min(sEnd - 0.004, tailT * (arrowTip > 0 ? 0.94 : 0.98));
      if (sEnd <= 0.01 || sEnd - sStart < 0.008) {
        ribbonEl.setAttribute('d', '');
      } else {
        const d = buildTaperedRibbonPath(curve, Math.max(0, sStart), sEnd, halfWidth, steps, arrowTip);
        ribbonEl.setAttribute('d', d);
      }
    }
  }

  if (letterEl) {
    if (elapsed < handoff) {
      letterEl.setAttribute('transform', `translate(${cx}, ${cy}) scale(0, 0) translate(${-cx}, ${-cy})`);
    } else {
      const u = clamp01((elapsed - handoff) / (end + 110 - handoff));
      const ePop = AE_POP(u);
      // Smooth clean unfurl from 0 -> slight tactile overshoot -> 1.0 (zero fade!)
      const scaleX = Math.max(0, ePop * (1 + (u < 0.5 ? popX * (1 - u / 0.5) : 0)));
      const scaleY = Math.max(0, ePop * (1 + (u < 0.5 ? -popY * 0.45 * (1 - u / 0.5) : 0)));
      const rot = rotStart * (1 - AE_SILK(u));
      letterEl.setAttribute(
        'transform',
        `translate(${cx}, ${cy}) rotate(${rot.toFixed(2)}) scale(${(Math.min(1.14, scaleX) || 0).toFixed(4)}, ${(Math.min(1.14, scaleY) || 0).toFixed(4)}) translate(${-cx}, ${-cy})`
      );
    }
  }
}

/**
 * Showstopper Ribbon-String Logo Intro + Smooth Real-Drum Beat Bounce:
 * - Distinct React `key` props guarantee NO DOM attribute (`display="none"`) can ever leak
 *   between `animating` and `settled` phases — all 12 exact PDF vectors ALWAYS render!
 * - All letters fly in as smooth tapered calligraphic ribbons at VARIED speeds, transforming
 *   seamlessly into exact unclipped PDF letters (ZERO opacity fade, ZERO masks, ZERO wobble!).
 * - Hero `c` flies in from top-right as a ribbon string that swirls 2.25 smooth loops around
 *   its center and transforms cleanly into exact unclipped `byId[163]`.
 * - 4 distinct colored ball personalities follow in Act 2.
 * - Real-time smooth raised-cosine beat bounce synced to LARGE drum hits once settled!
 */
export function MainLogoIntro({ active, replayKey = 0, onAssembled }) {
  const [phase, setPhase] = useState('idle'); // idle | animating | settled
  const timersRef = useRef([]);
  const rafRef = useRef(null);

  // Intro refs
  const stageRef = useRef(null);
  const i1RibbonRef = useRef(null);
  const i1Ref = useRef(null);
  const lRibbonRef = useRef(null);
  const lRef = useRef(null);
  const oTopRibbonRef = useRef(null);
  const oTopRef = useRef(null);
  const oBotRibbonRef = useRef(null);
  const oBotRef = useRef(null);
  const ooFusedRef = useRef(null);
  const cRibbonRef = useRef(null);
  const cRef = useRef(null);
  const i2RibbonRef = useRef(null);
  const i2Ref = useRef(null);
  const oEndRibbonRef = useRef(null);
  const oEndRef = useRef(null);
  const eyesRef = useRef(null);
  const orangeRef = useRef(null);
  const blueRef = useRef(null);
  const pinkRef = useRef(null);
  const mintRef = useRef(null);
  const burstRefs = useRef([]);

  // Settled real-time beat-bounce refs
  const beatLogoRef = useRef(null);
  const beatBallRefs = useRef([]);

  const logo = EXACT_VECTORS.mainLogo;
  const byId = Object.fromEntries(logo.paths.map((p) => [p.id, p]));
  const oBotExact = EXACT_VECTORS.mainLogoSeparateO.oBot;

  const LOGO_CX = 188.05;
  const LOGO_CY = 98.56;

  // Intro choreography
  useEffect(() => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    if (!active) {
      setPhase('idle');
      return;
    }

    const schedule = (fn, ms) => {
      const id = setTimeout(fn, ms);
      timersRef.current.push(id);
    };

    setPhase('animating');

    // Tightly synced SFX choreography matching varied ribbon speeds
    schedule(() => audioEngine.playSfx('letterArrow', 0.92), 20);    // i1 fast dart
    schedule(() => audioEngine.playSfx('letterArrow', 1.04), 90);    // l tall sweep
    schedule(() => audioEngine.playSfx('letterSpin', 0.96), 160);    // oTop curl
    schedule(() => audioEngine.playSfx('letterSpin', 1.06), 240);    // oBot loop
    schedule(() => audioEngine.playSfx('letterSpin', 1.24), 290);    // c hero 2.25-turn swirl
    schedule(() => audioEngine.playSfx('letterArrow', 1.15), 590);   // i2 ultra-snappy whip
    schedule(() => audioEngine.playSfx('letterSpin', 1.18), 640);    // oEnd roll-loop
    schedule(() => audioEngine.playSfx('letterSnap', 1.08), 870);    // stacked oo fuse!

    schedule(() => audioEngine.playSfx('ballOrange'), 1120);
    schedule(() => audioEngine.playSfx('ballPink'), 1290);
    schedule(() => audioEngine.playSfx('ballBlue'), 1450);
    schedule(() => audioEngine.playSfx('ballMint'), 1640);

    schedule(() => audioEngine.playSfx('introFanfare'), 2280);

    schedule(() => {
      setPhase('settled');
      if (typeof onAssembled === 'function') onAssembled();
    }, 2550);

    const startTime = performance.now();

    const frame = (now) => {
      const elapsed = now - startTime;

      // Stage camera: subtle macro settle + heavy Blue-ball landing micro-jolt at 1720ms + fanfare pulse
      if (stageRef.current) {
        const camE = AE_SILK(clamp01(elapsed / 2150));
        let scale = 1.05 - 0.05 * camE;
        let dy = 0;

        if (elapsed >= 1720 && elapsed <= 1880) {
          const j = (elapsed - 1720) / 160;
          dy += 4.2 * Math.sin(j * Math.PI) * (1 - j * 0.4);
        }

        if (elapsed >= 2280 && elapsed <= 2520) {
          const p = (elapsed - 2280) / 240;
          scale *= 1 + 0.032 * Math.sin(p * Math.PI);
        }

        stageRef.current.setAttribute(
          'transform',
          `translate(${LOGO_CX}, ${(LOGO_CY + dy).toFixed(2)}) scale(${scale.toFixed(4)}) translate(${-LOGO_CX}, ${-LOGO_CY})`
        );
      }

      // --- ACT 1: Varied-speed calligraphic ribbons -> exact unclipped PDF letters ---
      // 1. i1 (fast crisp dart, 0 -> 320ms)
      updateRibbonLetter(i1RibbonRef.current, i1Ref.current, elapsed, {
        start: 0, dur: 320, curve: i1Curve, tailLag: 0.28, halfWidth: 7.4, steps: 26,
        cx: byId[164].cx, cy: byId[164].cy, popX: 0.08, popY: 0.14, rotStart: -10,
      });

      // 2. l (medium sweeping tall ribbon, 70 -> 530ms)
      updateRibbonLetter(lRibbonRef.current, lRef.current, elapsed, {
        start: 70, dur: 460, curve: lCurve, tailLag: 0.26, halfWidth: 8.2, steps: 32,
        cx: byId[157].cx, cy: byId[157].cy, popX: 0.08, popY: 0.12, rotStart: 7,
      });

      // 3 & 4. Separate stacked `o`s fly in as distinct ribbons, then fuse into exact PDF `158` at 870ms!
      const ooFused = elapsed >= 870;
      if (oTopRef.current) {
        if (ooFused) {
          oTopRef.current.setAttribute('display', 'none');
          if (oTopRibbonRef.current) oTopRibbonRef.current.setAttribute('d', '');
        } else {
          oTopRef.current.removeAttribute('display');
          updateRibbonLetter(oTopRibbonRef.current, oTopRef.current, elapsed, {
            start: 140, dur: 560, curve: oTopCurve, tailLag: 0.30, halfWidth: 7.8, steps: 34,
            cx: 127.81, cy: 84.98, popX: 0.08, popY: 0.08, rotStart: -32,
          });
        }
      }
      if (oBotRef.current) {
        if (ooFused) {
          oBotRef.current.setAttribute('display', 'none');
          if (oBotRibbonRef.current) oBotRibbonRef.current.setAttribute('d', '');
        } else {
          oBotRef.current.removeAttribute('display');
          updateRibbonLetter(oBotRibbonRef.current, oBotRef.current, elapsed, {
            start: 210, dur: 640, curve: oBotCurve, tailLag: 0.30, halfWidth: 8.2, steps: 36,
            cx: 127.81, cy: 146.09, popX: 0.08, popY: 0.08, rotStart: 32,
          });
        }
      }
      if (ooFusedRef.current) {
        if (ooFused) {
          ooFusedRef.current.removeAttribute('display');
          const fU = clamp01((elapsed - 870) / 140);
          const fSq = Math.sin(fU * Math.PI);
          const sx = 1 + 0.045 * fSq;
          const sy = 1 - 0.032 * fSq;
          ooFusedRef.current.setAttribute(
            'transform',
            `translate(127.81, 118.62) scale(${sx.toFixed(4)}, ${sy.toFixed(4)}) translate(-127.81, -118.62)`
          );
        } else {
          ooFusedRef.current.setAttribute('display', 'none');
        }
      }

      // 5. HERO `c`: 2.25-turn inward swirling ribbon string -> exact raw unclipped `byId[163]`!
      {
        const cStart = 260;
        const cDur = 840;
        const cHandoff = 960;
        const cTailEnd = 1140;

        if (cRibbonRef.current) {
          if (elapsed < cStart || elapsed > cTailEnd) {
            cRibbonRef.current.setAttribute('d', '');
          } else {
            const headT = AE_SWIRL(clamp01((elapsed - cStart) / cDur));
            const tailStartAt = 370;
            const tailT = AE_WHIP(clamp01((elapsed - tailStartAt) / (cTailEnd - tailStartAt)));
            const sEnd = headT;
            // Let the tail tighten gracefully into the bottom-right curl (~0.84) as handoff completes
            const sStart = Math.min(sEnd - 0.008, tailT * 0.87);
            if (sEnd <= 0.015 || sEnd - sStart < 0.012) {
              cRibbonRef.current.setAttribute('d', '');
            } else {
              const d = buildTaperedRibbonPath(
                cCurve,
                Math.max(0, sStart),
                sEnd,
                (s) => 4.2 + 4.8 * Math.pow(clamp01(s), 1.4),
                64,
                14 * clamp01((sEnd - 0.35) / 0.65)
              );
              cRibbonRef.current.setAttribute('d', d);
            }
          }
        }

        if (cRef.current) {
          if (elapsed < cHandoff) {
            cRef.current.setAttribute('transform', `translate(${C_CX}, ${C_CY}) scale(0, 0) translate(${-C_CX}, ${-C_CY})`);
          } else {
            const u = clamp01((elapsed - cHandoff) / 260);
            // Smooth tactile settle from 0.90 -> ~1.05 -> 1.00 with -16° -> 0° follow-through
            const sc = u < 0.25 ? (u / 0.25) * 0.90 : 0.90 + 0.10 * AE_POP((u - 0.25) / 0.75);
            const rot = -16 * (1 - AE_SILK(u));
            cRef.current.setAttribute(
              'transform',
              `translate(${C_CX}, ${C_CY}) rotate(${rot.toFixed(2)}) scale(${Math.max(0, sc).toFixed(4)}) translate(${-C_CX}, ${-C_CY})`
            );
          }
        }
      }

      // 6. i2 (ultra-snappy bottom whip, 580 -> 880ms)
      updateRibbonLetter(i2RibbonRef.current, i2Ref.current, elapsed, {
        start: 580, dur: 300, curve: i2Curve, tailLag: 0.28, halfWidth: 7.4, steps: 24,
        cx: byId[165].cx, cy: byId[165].cy, popX: 0.08, popY: 0.14, rotStart: 12,
      });

      // 7. oEnd (medium-fast roll-loop, 620 -> 1140ms)
      updateRibbonLetter(oEndRibbonRef.current, oEndRef.current, elapsed, {
        start: 620, dur: 520, curve: oEndCurve, tailLag: 0.30, halfWidth: 8.2, steps: 38,
        cx: byId[159].cx, cy: byId[159].cy, popX: 0.08, popY: 0.08, rotStart: -36,
      });

      // Upper o eyes: pop scale(0 -> 1) + one crisp wake-up blink after `oo` fuses!
      if (eyesRef.current) {
        const popE = AE_POP(clamp01((elapsed - 820) / 180));
        let scaleY = popE;
        if (elapsed >= 1020 && elapsed <= 1160) {
          const b = (elapsed - 1020) / 140;
          scaleY = b < 0.5 ? 1 - (b / 0.5) * 0.92 : 0.08 + ((b - 0.5) / 0.5) * 0.92;
        }
        eyesRef.current.setAttribute(
          'transform',
          `translate(131, 88) scale(${Math.max(0, popE).toFixed(4)}, ${Math.max(0, scaleY).toFixed(4)}) translate(-131, -88)`
        );
      }

      // --- ACT 2: 4 DISTINCT colored ball personalities (1120 -> 2260ms, ZERO fade!) ---
      // 1. Orange (166, 1120 -> 1600ms): HYPER BOUNCER — 3 parabolic diminishing hops + squash!
      if (orangeRef.current) {
        const cx = byId[166].cx;
        const cy = byId[166].cy;
        const u = clamp01((elapsed - 1120) / 480);
        const x = -440 * (1 - AE_SILK(u));
        let y = 0;
        let sx = 1;
        let sy = 1;
        if (elapsed < 1120) {
          y = -200;
        } else if (u < 0.45) {
          const h = u / 0.45;
          y = -145 * (4 * h * (1 - h));
          if (h > 0.86) {
            const sq = (h - 0.86) / 0.14;
            sx = 1 + 0.16 * sq;
            sy = 1 - 0.14 * sq;
          }
        } else if (u < 0.77) {
          const h = (u - 0.45) / 0.32;
          y = -58 * (4 * h * (1 - h));
          if (h < 0.18) {
            const sq = 1 - h / 0.18;
            sx = 1 + 0.14 * sq;
            sy = 1 - 0.12 * sq;
          }
        } else if (u < 1) {
          const h = (u - 0.77) / 0.23;
          y = -18 * (4 * h * (1 - h));
          if (h < 0.22) {
            const sq = 1 - h / 0.22;
            sx = 1 + 0.08 * sq;
            sy = 1 - 0.07 * sq;
          }
        }
        orangeRef.current.setAttribute(
          'transform',
          `translate(${(cx + x).toFixed(2)}, ${(cy + y).toFixed(2)}) scale(${sx.toFixed(3)}, ${sy.toFixed(3)}) translate(${-cx}, ${-cy})`
        );
      }

      // 2. Pink (167, 1280 -> 1780ms): GRACEFUL DANCER — smooth S-curve figure-skating descent
      if (pinkRef.current) {
        const cx = byId[167].cx;
        const cy = byId[167].cy;
        const u = clamp01((elapsed - 1280) / 500);
        const e = AE_WHIP(u);
        const sway = Math.sin(u * Math.PI * 2) * 32 * (1 - u);
        const x = 420 * (1 - e) + sway;
        const y = -280 * (1 - AE_SILK(u));
        const rot = 28 * Math.sin(u * Math.PI * 1.5) * (1 - u);
        pinkRef.current.setAttribute(
          'transform',
          `translate(${(cx + x).toFixed(2)}, ${(cy + y).toFixed(2)}) rotate(${rot.toFixed(2)}) translate(${-cx}, ${-cy})`
        );
      }

      // 3. Blue (160, 1440 -> 1920ms): HEAVY CHILL THUD — gravity drop (g^2) + chunky squash settle
      if (blueRef.current) {
        const cx = byId[160].cx;
        const cy = byId[160].cy;
        let y = 0;
        let sx = 1;
        let sy = 1;
        if (elapsed < 1440) {
          y = -480;
        } else if (elapsed < 1720) {
          const g = (elapsed - 1440) / 280;
          y = -480 * (1 - g * g);
          sx = 1 - 0.08 * g;
          sy = 1 + 0.1 * g;
        } else if (elapsed < 1920) {
          const s = clamp01((elapsed - 1720) / 200);
          const impact = Math.pow(1 - s, 2) * Math.cos(s * Math.PI * 1.2);
          sx = 1 + 0.22 * impact;
          sy = 1 - 0.20 * impact;
        }
        blueRef.current.setAttribute(
          'transform',
          `translate(${cx}, ${(cy + y).toFixed(2)}) scale(${sx.toFixed(3)}, ${sy.toFixed(3)}) translate(${-cx}, ${-cy})`
        );
      }

      // 4. Mint (156, 1620 -> 2260ms): SHY/SNEAKY TIPTOER — glide, pause/peek, 2 tiny hops, zip home!
      if (mintRef.current) {
        const cx = byId[156].cx;
        const cy = byId[156].cy;
        let x = 480;
        let y = 0;
        let sx = 1;
        let sy = 1;
        if (elapsed >= 1620 && elapsed < 1820) {
          const u = (elapsed - 1620) / 200;
          x = 480 + (96 - 480) * AE_SILK(u);
        } else if (elapsed >= 1820 && elapsed < 1950) {
          const p = (elapsed - 1820) / 130;
          x = 96;
          y = -6 * Math.sin(p * Math.PI);
          sx = 1 - 0.06 * Math.sin(p * Math.PI);
          sy = 1 + 0.06 * Math.sin(p * Math.PI);
        } else if (elapsed >= 1950 && elapsed < 2060) {
          const h = (elapsed - 1950) / 110;
          x = 96 + (54 - 96) * h;
          y = -20 * (4 * h * (1 - h));
        } else if (elapsed >= 2060 && elapsed < 2170) {
          const h = (elapsed - 2060) / 110;
          x = 54 + (18 - 54) * h;
          y = -14 * (4 * h * (1 - h));
        } else if (elapsed >= 2170 && elapsed < 2260) {
          const z = AE_POP((elapsed - 2170) / 90);
          x = 18 * (1 - z);
        } else if (elapsed >= 2260) {
          x = 0;
        }
        mintRef.current.setAttribute(
          'transform',
          `translate(${(cx + x).toFixed(2)}, ${(cy + y).toFixed(2)}) scale(${sx.toFixed(3)}, ${sy.toFixed(3)}) translate(${-cx}, ${-cy})`
        );
      }

      // --- ACT 3: Zero-fade trim-path perimeter accent bursts (2260 -> 2520ms) ---
      for (let i = 0; i < BURST_LINES.length; i++) {
        const el = burstRefs.current[i];
        if (!el) continue;
        const len = BURST_LINES[i].len;
        if (elapsed < 2260 || elapsed > 2520) {
          el.setAttribute('stroke-dashoffset', len.toFixed(2));
        } else {
          const u = (elapsed - 2260) / 260;
          const offset = u <= 0.5 ? len * (1 - AE_SILK(u * 2)) : -len * AE_WHIP((u - 0.5) * 2);
          el.setAttribute('stroke-dashoffset', offset.toFixed(2));
        }
      }

      if (elapsed < 2550) {
        rafRef.current = requestAnimationFrame(frame);
      }
    };

    rafRef.current = requestAnimationFrame(frame);

    return () => {
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [active, replayKey]);

  // Smooth variable real-drum beat-bounce once settled!
  useEffect(() => {
    if (phase !== 'settled') return;
    let rafId = null;
    let last = performance.now();

    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - last) / 1000));
      last = now;
      const { pulse, direction } = audioEngine.sampleBeat(dt);

      if (beatLogoRef.current) {
        const sx = 1 + 0.036 * pulse;
        const sy = 1 + 0.056 * pulse;
        const dy = -7.5 * pulse;
        const rot = direction * 1.4 * pulse;
        beatLogoRef.current.setAttribute(
          'transform',
          `translate(${LOGO_CX}, ${(LOGO_CY + dy).toFixed(2)}) rotate(${rot.toFixed(2)}) scale(${sx.toFixed(4)}, ${sy.toFixed(4)}) translate(${-LOGO_CX}, ${-LOGO_CY})`
        );
      }

      const ballWeights = [1.0, 0.85, 0.94, 0.88];
      for (let i = 0; i < 4; i++) {
        const bEl = beatBallRefs.current[i];
        if (!bEl) continue;
        const by = -6.5 * pulse * ballWeights[i];
        bEl.setAttribute('transform', `translate(0, ${by.toFixed(2)})`);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [phase]);

  const isSettled = phase === 'settled';
  const isIdle = phase === 'idle';

  return (
    <div className={`logo-stage ${isSettled ? 'logo-stage--settled' : ''}`}>
      <svg
        key={replayKey}
        viewBox={logo.viewBox}
        className="logo-svg"
        role="img"
        aria-label="ilo ocio"
        style={{ overflow: 'visible' }}
      >
        {isSettled ? (
          /* Distinct React key prevents ANY DOM attribute leakage (e.g. display="none") from intro! */
          <g key="logo-settled" ref={beatLogoRef}>
            <path key="settled-164" d={byId[164].d} fill="#000000" fillRule="evenodd" />
            <path key="settled-157" d={byId[157].d} fill="#000000" fillRule="evenodd" />
            <path key="settled-158" d={byId[158].d} fill="#000000" fillRule="evenodd" />
            <path key="settled-161" d={byId[161].d} fill="#000000" />
            <path key="settled-162" d={byId[162].d} fill="#000000" />
            <path key="settled-163" d={byId[163].d} fill="#000000" fillRule="evenodd" />
            <path key="settled-165" d={byId[165].d} fill="#000000" fillRule="evenodd" />
            <path key="settled-159" d={byId[159].d} fill="#000000" fillRule="evenodd" />
            <g key="settled-ball-0" ref={(el) => (beatBallRefs.current[0] = el)}><path d={byId[166].d} fill="#F5831F" /></g>
            <g key="settled-ball-1" ref={(el) => (beatBallRefs.current[1] = el)}><path d={byId[167].d} fill="#EF477A" /></g>
            <g key="settled-ball-2" ref={(el) => (beatBallRefs.current[2] = el)}><path d={byId[160].d} fill="#4F66B0" /></g>
            <g key="settled-ball-3" ref={(el) => (beatBallRefs.current[3] = el)}><path d={byId[156].d} fill="#7AC79B" /></g>
          </g>
        ) : !isIdle ? (
          /* Distinct React key for ribbon-string intro + swirling `c` + 4 ball personalities (ZERO fade!) */
          <g key="logo-animating" ref={stageRef}>
            {/* Flying calligraphic ribbons */}
            <path key="rib-i1" ref={i1RibbonRef} d="" fill="#000000" />
            <path key="rib-l" ref={lRibbonRef} d="" fill="#000000" />
            <path key="rib-oTop" ref={oTopRibbonRef} d="" fill="#000000" />
            <path key="rib-oBot" ref={oBotRibbonRef} d="" fill="#000000" />
            <path key="rib-c" ref={cRibbonRef} d="" fill="#000000" />
            <path key="rib-i2" ref={i2RibbonRef} d="" fill="#000000" />
            <path key="rib-oEnd" ref={oEndRibbonRef} d="" fill="#000000" />

            {/* Exact PDF letters unfurling straight out of their ribbon heads */}
            <path key="anim-i1" ref={i1Ref} d={byId[164].d} fill="#000000" fillRule="evenodd" transform="translate(29.7, 84.25) scale(0, 0) translate(-29.7, -84.25)" />
            <path key="anim-l" ref={lRef} d={byId[157].d} fill="#000000" fillRule="evenodd" transform="translate(73.86, 65.7) scale(0, 0) translate(-73.86, -65.7)" />

            <path key="anim-oTop" ref={oTopRef} d={TOP_O_EXACT_D} fill="#000000" fillRule="evenodd" transform="translate(127.81, 84.98) scale(0, 0) translate(-127.81, -84.98)" />
            <path key="anim-oBot" ref={oBotRef} d={oBotExact.d} fill="#000000" fillRule="evenodd" transform="translate(127.81, 146.09) scale(0, 0) translate(-127.81, -146.09)" />
            <path key="anim-ooFused" ref={ooFusedRef} d={byId[158].d} fill="#000000" fillRule="evenodd" display="none" />

            <g key="anim-eyes" ref={eyesRef} transform="translate(131, 88) scale(0, 0) translate(-131, -88)">
              <path key="anim-eye-1" d={byId[161].d} fill="#000000" />
              <path key="anim-eye-2" d={byId[162].d} fill="#000000" />
            </g>

            {/* Raw unclipped `c` emerging cleanly from its 2.25-turn swirling ribbon */}
            <path key="anim-c" ref={cRef} d={byId[163].d} fill="#000000" fillRule="evenodd" transform="translate(209.68, 144.15) scale(0, 0) translate(-209.68, -144.15)" />
            <path key="anim-i2" ref={i2Ref} d={byId[165].d} fill="#000000" fillRule="evenodd" transform="translate(266.96, 148.79) scale(0, 0) translate(-266.96, -148.79)" />
            <path key="anim-oEnd" ref={oEndRef} d={byId[159].d} fill="#000000" fillRule="evenodd" transform="translate(324.88, 146.09) scale(0, 0) translate(-324.88, -146.09)" />

            <path key="anim-orange" ref={orangeRef} d={byId[166].d} fill="#F5831F" transform="translate(-440, -200)" />
            <path key="anim-pink" ref={pinkRef} d={byId[167].d} fill="#EF477A" transform="translate(420, -280)" />
            <path key="anim-blue" ref={blueRef} d={byId[160].d} fill="#4F66B0" transform="translate(0, -480)" />
            <path key="anim-mint" ref={mintRef} d={byId[156].d} fill="#7AC79B" transform="translate(480, 0)" />

            {/* Zero-fade trim-path lock-in accent burst */}
            <g key="anim-bursts" strokeLinecap="round" fill="none">
              {BURST_LINES.map((ln, idx) => (
                <line
                  key={`burst-${idx}`}
                  ref={(el) => (burstRefs.current[idx] = el)}
                  x1={ln.x1}
                  y1={ln.y1}
                  x2={ln.x2}
                  y2={ln.y2}
                  stroke={ln.stroke}
                  strokeWidth={ln.width}
                  strokeDasharray={ln.len}
                  strokeDashoffset={ln.len}
                />
              ))}
            </g>
          </g>
        ) : null}
      </svg>
    </div>
  );
}
