import React, { useEffect, useRef, useState } from 'react';
import { EXACT_VECTORS } from '../data/exactVectors.js';
import { audioEngine } from '../audio/audioEngine.js';

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t) {
  const x = 1 - clamp01(t);
  return 1 - x * x * x;
}

function easeInOutCubic(t) {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Generates a ribbon path whose curvature smoothly bends from 0 (completely straight!)
 * into a circular arc around (cx, cy), while carrying a damped traveling sine wave
 * so the shape genuinely "wave-curls" from a straight line into a curved letter!
 */
function sampleCurlingRibbon({
  cx,
  cy,
  radius,
  arcSpanRad,
  endAngleRad,
  length,
  waveAmp,
  waveCycles = 1.6,
  wavePhase = 0,
  startOffsetX = 0,
  startOffsetY = 0,
  curlT,
  segments = 36,
  sweepDir = 1, // +1 CCW in screen coords, -1 CW
}) {
  // Smoothly blend curvature from nearly flat (straight arrow/ribbon) to exact target arc!
  const k = Math.max(0.0001, curlT) * (arcSpanRad / length);
  const pts = [];

  // Anchor the leading tip (s = 0) along a flying path that lands right at the exact arc tip!
  const targetTipX = cx + Math.cos(endAngleRad) * radius;
  const targetTipY = cy + Math.sin(endAngleRad) * radius;
  const tipX = targetTipX + startOffsetX;
  const tipY = targetTipY + startOffsetY;

  // Tangent direction at s=0 going backward along the curve toward the tail
  const targetTangentAngle = endAngleRad - sweepDir * (Math.PI / 2);
  // When straight (curlT = 0), align neatly with the flight vector coming from startOffset
  const flightAngle =
    Math.hypot(startOffsetX, startOffsetY) > 1
      ? Math.atan2(startOffsetY, startOffsetX)
      : targetTangentAngle;
  // Shortest-arc angle blend
  const angleDiff = ((targetTangentAngle - flightAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  const headTangentAngle = flightAngle + angleDiff * curlT;

  let x = tipX;
  let y = tipY;
  let theta = headTangentAngle;
  const ds = length / segments;

  for (let i = 0; i <= segments; i++) {
    const frac = i / segments;
    const wave =
      waveAmp *
      Math.sin(frac * Math.PI * 2 * waveCycles + wavePhase) *
      Math.sin(frac * Math.PI); // pin endpoints cleanly
    const nx = -Math.sin(theta);
    const ny = Math.cos(theta);
    pts.push({
      x: x + nx * wave,
      y: y + ny * wave,
      theta,
    });
    const dTheta = -sweepDir * k * ds;
    const midTheta = theta + dTheta * 0.5;
    x += Math.cos(midTheta) * ds;
    y += Math.sin(midTheta) * ds;
    theta += dTheta;
  }

  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 1; i < pts.length; i++) {
    d += ` L ${pts[i].x.toFixed(2)} ${pts[i].y.toFixed(2)}`;
  }

  return { d, tip: pts[0], tail: pts[pts.length - 1] };
}

/**
 * Arrowhead polygon locked to the leading tip of a curling ribbon.
 * Scales smoothly from a crisp flying arrow down into the letter's serif cap.
 */
function buildArrowHeadPath(tip, size, widthRatio = 0.72) {
  if (size <= 0.8) return '';
  // Leading tip points opposite to the backward-walking tangent!
  const fx = -Math.cos(tip.theta);
  const fy = -Math.sin(tip.theta);
  const px = -fy;
  const py = fx;
  const tipX = tip.x + fx * size * 0.85;
  const tipY = tip.y + fy * size * 0.85;
  const baseX = tip.x - fx * size * 0.45;
  const baseY = tip.y - fy * size * 0.45;
  const halfW = size * widthRatio;

  return [
    `M ${tipX.toFixed(2)} ${tipY.toFixed(2)}`,
    `L ${(baseX + px * halfW).toFixed(2)} ${(baseY + py * halfW).toFixed(2)}`,
    `L ${(tip.x - fx * size * 0.1).toFixed(2)} ${(tip.y - fy * size * 0.1).toFixed(2)}`,
    `L ${(baseX - px * halfW).toFixed(2)} ${(baseY - py * halfW).toFixed(2)}`,
    'Z',
  ].join(' ');
}

/**
 * 4-point star morphing smoothly into a thick round ring (used for oBot!).
 * Returns a closed polygon path centered at (cx, cy).
 */
function buildStarToRingPath(cx, cy, outerR, thickness, morphT, rotationRad) {
  const spikes = 4;
  const steps = 48;
  const innerBias = lerp(0.36, 1.0, morphT);
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2 + rotationRad;
    const starWave = 0.5 + 0.5 * Math.cos((i / steps) * Math.PI * 2 * spikes);
    const r = outerR * lerp(innerBias, 1.0, Math.pow(starWave, 1.6));
    pts.push(`${(cx + Math.cos(a) * r).toFixed(2)} ${(cy + Math.sin(a) * r).toFixed(2)}`);
  }
  const holeR = Math.max(0.1, outerR - thickness) * lerp(0.15, 1.0, morphT);
  const hole = [];
  for (let i = steps - 1; i >= 0; i--) {
    const a = (i / steps) * Math.PI * 2 + rotationRad;
    hole.push(`${(cx + Math.cos(a) * holeR).toFixed(2)} ${(cy + Math.sin(a) * holeR).toFixed(2)}`);
  }
  return `M ${pts[0]} L ${pts.slice(1).join(' L ')} Z M ${hole[0]} L ${hole.slice(1).join(' L ')} Z`;
}

/**
 * Diamond / horizontal dash morphing elastically into a serifed vertical bar (for i1, l, i2!).
 */
function buildBarMorphPath(cx, cy, w, h, diamondMix, serifMix) {
  // Morph between a diamond/rhombus (diamondMix=1) and a rounded-ish serif bar (diamondMix=0)
  const hw = w * 0.5;
  const hh = h * 0.5;
  const sw = hw + serifMix * w * 0.55;
  const sh = Math.min(h * 0.24, 15.5) * serifMix;

  // Interpolate key silhouette vertices around center
  const dScale = 1 - diamondMix;
  const topY = cy - hh;
  const botY = cy + hh;

  if (diamondMix > 0.02) {
    // 8-point diamond-to-rectangle blend
    const rx = lerp(0, hw, dScale);
    const ry = lerp(0, hh, dScale);
    const pts = [
      [cx - rx, topY],
      [cx + rx, topY],
      [cx + hw, cy - ry],
      [cx + hw, cy + ry],
      [cx + rx, botY],
      [cx - rx, botY],
      [cx - hw, cy + ry],
      [cx - hw, cy - ry],
    ];
    return `M ${pts.map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(' L ')} Z`;
  }

  return [
    `M ${(cx - sw).toFixed(2)} ${(botY - sh).toFixed(2)}`,
    `L ${(cx - hw).toFixed(2)} ${(botY - sh).toFixed(2)}`,
    `L ${(cx - hw).toFixed(2)} ${(topY + sh).toFixed(2)}`,
    `L ${(cx - sw * 0.65).toFixed(2)} ${(topY + sh).toFixed(2)}`,
    `L ${(cx - sw * 0.65).toFixed(2)} ${topY.toFixed(2)}`,
    `L ${(cx + hw).toFixed(2)} ${topY.toFixed(2)}`,
    `L ${(cx + hw).toFixed(2)} ${(botY - sh).toFixed(2)}`,
    `L ${(cx + sw).toFixed(2)} ${(botY - sh).toFixed(2)}`,
    `L ${(cx + sw).toFixed(2)} ${botY.toFixed(2)}`,
    `L ${(cx - sw).toFixed(2)} ${botY.toFixed(2)}`,
    'Z',
  ].join(' ');
}

/**
 * Showstopper 60fps parametric shape-morphing logo intro!
 *
 * Every letter starts as a whole new geometric shape and morphs smoothly into Win Kim's
 * 100% exact PDF `mainLogo`:
 * - `c`: flies in from TOP-RIGHT as a **straight arrow**, ripples with a wave, and **wave-curls** into `c`!
 * - `oTop` & `oEnd`: fly in as **straight wavy ribbons** that curl smoothly into full 360° loops!
 * - `i1`: spinning diamond morphing into a vertical serifed bar!
 * - `l`: flat horizontal beam whipping 90° and unrolling vertically!
 * - `oBot`: spinning 4-point star inflating smoothly into the lower ring (fusing into exact PDF `158`)!
 * - `i2`: sleek horizontal dart flipping upright into `i`!
 * - 4 exact colored balls follow with their 4 distinct personalities + SFX + instrumental fanfare!
 */
export function MainLogoIntro({ active, replayKey = 0, onAssembled }) {
  const [phase, setPhase] = useState('idle'); // idle | morphing | balls | lock | settled
  const [showImpact, setShowImpact] = useState(false);

  const timersRef = useRef([]);
  const rafRef = useRef(null);

  // Direct DOM refs for silky zero-React-rerender 60fps SVG path morphing!
  const cBodyRef = useRef(null);
  const cHeadRef = useRef(null);
  const cExactRef = useRef(null);
  const oTopBodyRef = useRef(null);
  const oTopExactRef = useRef(null);
  const eyesRef = useRef(null);
  const oEndBodyRef = useRef(null);
  const oEndExactRef = useRef(null);
  const oBotMorphRef = useRef(null);
  const oBotExactRef = useRef(null);
  const i1MorphRef = useRef(null);
  const i1ExactRef = useRef(null);
  const lMorphRef = useRef(null);
  const lExactRef = useRef(null);
  const i2MorphRef = useRef(null);
  const i2ExactRef = useRef(null);

  const logo = EXACT_VECTORS.mainLogo;
  const byId = Object.fromEntries(logo.paths.map((p) => [p.id, p]));
  const oTop = EXACT_VECTORS.mainLogoSeparateO.oTop;
  const oBot = EXACT_VECTORS.mainLogoSeparateO.oBot;

  useEffect(() => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    if (!active) {
      setPhase('idle');
      setShowImpact(false);
      return;
    }

    const schedule = (fn, ms) => {
      const id = setTimeout(fn, ms);
      timersRef.current.push(id);
    };

    setPhase('morphing');
    setShowImpact(false);

    // Synced SFX choreography for every shape morph + ball personality
    schedule(() => audioEngine.playSfx('letterArrow', 0.9), 40);    // i1 diamond dart
    schedule(() => audioEngine.playSfx('letterArrow', 1.02), 160);  // l whip beam
    schedule(() => audioEngine.playSfx('letterSpin', 0.94), 250);   // oTop ribbon curl
    schedule(() => audioEngine.playSfx('letterSpin', 1.06), 340);   // oBot star-to-ring
    schedule(() => audioEngine.playSfx('letterArrow', 1.28), 360);  // c straight arrow launch!
    schedule(() => audioEngine.playSfx('letterSpin', 1.2), 680);    // c wave-curl snap!
    schedule(() => audioEngine.playSfx('letterArrow', 1.14), 560);  // i2 dart flip
    schedule(() => audioEngine.playSfx('letterSpin', 1.16), 630);   // oEnd ribbon curl

    schedule(() => {
      setPhase('balls');
      audioEngine.playSfx('ballOrange');
    }, 1180);
    schedule(() => audioEngine.playSfx('ballPink'), 1400);
    schedule(() => audioEngine.playSfx('ballBlue'), 1620);
    schedule(() => audioEngine.playSfx('ballMint'), 1860);

    schedule(() => {
      setPhase('lock');
      setShowImpact(true);
      audioEngine.playSfx('introFanfare');
    }, 2300);

    schedule(() => setShowImpact(false), 2900);

    schedule(() => {
      setPhase('settled');
      if (typeof onAssembled === 'function') onAssembled();
    }, 2960);

    // 60fps parametric SVG morph engine (runs 0ms -> 1220ms)
    const startTime = performance.now();

    const frame = (now) => {
      const elapsed = now - startTime;

      // 1. i1 — spinning diamond soaring in from top-left -> vertical serifed bar -> exact PDF path
      {
        const u = clamp01((elapsed - 20) / 560);
        const e = easeOutCubic(u);
        const handoff = clamp01((u - 0.72) / 0.28);
        if (i1MorphRef.current) {
          if (u >= 1) {
            i1MorphRef.current.style.opacity = '0';
          } else {
            const x = lerp(-68, byId[164].cx, e);
            const y = lerp(-40, byId[164].cy + 8, e);
            const rot = lerp(-165, 0, easeInOutCubic(u));
            const diamondMix = 1 - easeOutCubic(clamp01(u * 1.35));
            const serifMix = easeOutCubic(clamp01((u - 0.45) / 0.45));
            const w = lerp(26, 17, e);
            const h = lerp(26, 68, easeOutCubic(clamp01((u - 0.1) / 0.75)));
            i1MorphRef.current.setAttribute('d', buildBarMorphPath(0, 0, w, h, diamondMix, serifMix));
            i1MorphRef.current.setAttribute('transform', `translate(${x.toFixed(1)}, ${y.toFixed(1)}) rotate(${rot.toFixed(1)})`);
            i1MorphRef.current.style.opacity = (u < 0.04 ? u / 0.04 : 1 - handoff).toFixed(3);
          }
        }
        if (i1ExactRef.current) {
          i1ExactRef.current.style.opacity = handoff.toFixed(3);
        }
      }

      // 2. l — flat horizontal beam flying down from top, whipping 90° and unrolling vertically!
      {
        const u = clamp01((elapsed - 120) / 580);
        const e = easeOutCubic(u);
        const handoff = clamp01((u - 0.74) / 0.26);
        if (lMorphRef.current) {
          if (u >= 1) {
            lMorphRef.current.style.opacity = '0';
          } else {
            const x = lerp(18, byId[157].cx + 1, e);
            const y = lerp(-56, byId[157].cy, e);
            const rot = lerp(90, 0, easeInOutCubic(clamp01(u * 1.15)));
            const diamondMix = Math.max(0, 1 - u * 2.2) * 0.35;
            const serifMix = easeOutCubic(clamp01((u - 0.5) / 0.42));
            const w = lerp(14, 17, e);
            const h = lerp(42, 106, easeOutCubic(clamp01((u - 0.16) / 0.72)));
            lMorphRef.current.setAttribute('d', buildBarMorphPath(0, 0, w, h, diamondMix, serifMix));
            lMorphRef.current.setAttribute('transform', `translate(${x.toFixed(1)}, ${y.toFixed(1)}) rotate(${rot.toFixed(1)})`);
            lMorphRef.current.style.opacity = (u < 0.04 ? u / 0.04 : 1 - handoff).toFixed(3);
          }
        }
        if (lExactRef.current) {
          lExactRef.current.style.opacity = handoff.toFixed(3);
        }
      }

      // 3. oTop — straight wavy ribbon curling smoothly into 360° circle around (127.81, 91.15)!
      {
        const u = clamp01((elapsed - 200) / 680);
        const flyE = easeOutCubic(clamp01(u * 1.15));
        const curlT = easeInOutCubic(clamp01((u - 0.06) / 0.8));
        const handoff = clamp01((u - 0.78) / 0.22);
        if (oTopBodyRef.current) {
          if (u >= 1) {
            oTopBodyRef.current.style.opacity = '0';
          } else {
            const waveAmp = 14 * (1 - curlT) * Math.sin(clamp01(u * 1.1) * Math.PI);
            const { d } = sampleCurlingRibbon({
              cx: oTop.cx,
              cy: oTop.cy,
              radius: 31.3,
              arcSpanRad: Math.PI * 2.02,
              endAngleRad: -Math.PI * 0.2,
              length: 196,
              waveAmp,
              waveCycles: 1.7,
              wavePhase: elapsed * 0.018,
              startOffsetX: lerp(-195, 0, flyE),
              startOffsetY: lerp(-72, 0, flyE),
              curlT,
              segments: 38,
              sweepDir: 1,
            });
            oTopBodyRef.current.setAttribute('d', d);
            oTopBodyRef.current.style.opacity = (u < 0.04 ? u / 0.04 : 1 - handoff).toFixed(3);
          }
        }
        if (oTopExactRef.current) {
          oTopExactRef.current.style.opacity = handoff.toFixed(3);
        }
        // Upper 'o' eyes double-blink awake right after oTop completes its loop!
        if (eyesRef.current) {
          const eu = clamp01((elapsed - 820) / 420);
          if (eu <= 0) {
            eyesRef.current.style.opacity = '0';
          } else {
            let sy = 1;
            if (eu < 0.22) sy = eu / 0.22;
            else if (eu < 0.38) sy = lerp(1, 0.08, (eu - 0.22) / 0.16);
            else if (eu < 0.56) sy = lerp(0.08, 1, (eu - 0.38) / 0.18);
            else if (eu < 0.72) sy = lerp(1, 0.1, (eu - 0.56) / 0.16);
            else sy = lerp(0.1, 1, (eu - 0.72) / 0.28);
            const bounce = easeOutCubic(clamp01(eu * 2.4));
            eyesRef.current.style.opacity = clamp01(eu * 4).toFixed(3);
            eyesRef.current.style.transform = `scale(${bounce.toFixed(3)}, ${(sy * bounce).toFixed(3)})`;
          }
        }
      }

      // 4. oBot — spinning 4-point star sweeping up from bottom & inflating into lower 'o'!
      {
        const u = clamp01((elapsed - 280) / 620);
        const e = easeOutCubic(u);
        const handoff = clamp01((u - 0.76) / 0.24);
        if (oBotMorphRef.current) {
          if (u >= 1) {
            oBotMorphRef.current.style.opacity = '0';
          } else {
            const x = lerp(65, oBot.cx, e);
            const y = lerp(248, oBot.cy, e);
            const rot = lerp(220, 0, easeInOutCubic(u));
            const morphT = easeInOutCubic(clamp01((u - 0.12) / 0.74));
            oBotMorphRef.current.setAttribute(
              'd',
              buildStarToRingPath(0, 0, lerp(28, 39.6, morphT), 16.6, morphT, rot * (Math.PI / 180))
            );
            oBotMorphRef.current.setAttribute('transform', `translate(${x.toFixed(1)}, ${y.toFixed(1)})`);
            oBotMorphRef.current.style.opacity = (u < 0.04 ? u / 0.04 : 1 - handoff).toFixed(3);
          }
        }
        if (oBotExactRef.current) {
          oBotExactRef.current.style.opacity = handoff.toFixed(3);
        }
      }

      // 5. SIGNATURE 'c' — straight arrow flying from TOP-RIGHT, wave-curling into exact 'c'!
      {
        const u = clamp01((elapsed - 320) / 800);
        const flyE = easeOutCubic(clamp01(u * 1.18));
        // Hold straight briefly while flying in (0..0.14), then smoothly wave-curl into the exact C arc!
        const curlT = easeInOutCubic(clamp01((u - 0.14) / 0.72));
        const handoff = clamp01((u - 0.80) / 0.20);
        if (cBodyRef.current && cHeadRef.current) {
          if (u >= 1) {
            cBodyRef.current.style.opacity = '0';
            cHeadRef.current.style.opacity = '0';
          } else {
            const waveAmp = 18 * Math.sin(clamp01((u - 0.05) / 0.88) * Math.PI) * (1 - curlT * 0.82);
            // Traces backward CCW from top-right (-35.5°) -> top -> left -> bottom -> bottom-right (+32°)
            const { d, tip } = sampleCurlingRibbon({
              cx: byId[163].cx,
              cy: byId[163].cy,
              radius: 29.8,
              arcSpanRad: Math.PI * 1.62,
              endAngleRad: -0.62,
              length: 152,
              waveAmp,
              waveCycles: 1.85,
              wavePhase: -elapsed * 0.024,
              startOffsetX: lerp(215, 0, flyE),
              startOffsetY: lerp(-165, 0, flyE),
              curlT,
              segments: 40,
              sweepDir: 1,
            });
            const vis = u < 0.03 ? u / 0.03 : 1 - handoff;
            cBodyRef.current.setAttribute('d', d);
            cBodyRef.current.setAttribute('stroke-width', lerp(12, 18.2, curlT).toFixed(2));
            cBodyRef.current.style.opacity = vis.toFixed(3);

            // Big crisp arrowhead during straight flight, smoothly tucking into the 'c' opening!
            const headSize = lerp(30, 0, easeInOutCubic(clamp01((u - 0.58) / 0.34)));
            cHeadRef.current.setAttribute('d', buildArrowHeadPath(tip, headSize, 0.72));
            cHeadRef.current.style.opacity = (vis * (headSize > 1 ? 1 : 0)).toFixed(3);
          }
        }
        if (cExactRef.current) {
          cExactRef.current.style.opacity = handoff.toFixed(3);
          const popScale = u >= 1 ? 1 : lerp(1.07, 1, handoff);
          cExactRef.current.style.transform = `scale(${popScale.toFixed(3)})`;
        }
      }

      // 6. i2 — sleek horizontal dart shooting from mid-right & flipping upright into 'i'!
      {
        const u = clamp01((elapsed - 470) / 560);
        const e = easeOutCubic(u);
        const handoff = clamp01((u - 0.74) / 0.26);
        if (i2MorphRef.current) {
          if (u >= 1) {
            i2MorphRef.current.style.opacity = '0';
          } else {
            const x = lerp(455, byId[165].cx, e);
            const y = lerp(112, byId[165].cy + 6, e);
            const rot = lerp(-92, 0, easeInOutCubic(u));
            const diamondMix = Math.max(0, 1 - u * 1.9) * 0.55;
            const serifMix = easeOutCubic(clamp01((u - 0.48) / 0.42));
            const w = lerp(22, 17, e);
            const h = lerp(34, 68, easeOutCubic(clamp01((u - 0.1) / 0.72)));
            i2MorphRef.current.setAttribute('d', buildBarMorphPath(0, 0, w, h, diamondMix, serifMix));
            i2MorphRef.current.setAttribute('transform', `translate(${x.toFixed(1)}, ${y.toFixed(1)}) rotate(${rot.toFixed(1)})`);
            i2MorphRef.current.style.opacity = (u < 0.04 ? u / 0.04 : 1 - handoff).toFixed(3);
          }
        }
        if (i2ExactRef.current) {
          i2ExactRef.current.style.opacity = handoff.toFixed(3);
        }
      }

      // 7. oEnd — straight wavy ribbon flying from bottom-right & curling into closing 'o'!
      {
        const u = clamp01((elapsed - 520) / 640);
        const flyE = easeOutCubic(clamp01(u * 1.15));
        const curlT = easeInOutCubic(clamp01((u - 0.08) / 0.78));
        const handoff = clamp01((u - 0.78) / 0.22);
        if (oEndBodyRef.current) {
          if (u >= 1) {
            oEndBodyRef.current.style.opacity = '0';
          } else {
            const waveAmp = 14 * (1 - curlT) * Math.sin(clamp01(u * 1.1) * Math.PI);
            const { d } = sampleCurlingRibbon({
              cx: byId[159].cx,
              cy: byId[159].cy,
              radius: 31.3,
              arcSpanRad: Math.PI * 2.02,
              endAngleRad: -Math.PI * 0.25,
              length: 196,
              waveAmp,
              waveCycles: 1.6,
              wavePhase: elapsed * 0.02,
              startOffsetX: lerp(150, 0, flyE),
              startOffsetY: lerp(110, 0, flyE),
              curlT,
              segments: 38,
              sweepDir: -1,
            });
            oEndBodyRef.current.setAttribute('d', d);
            oEndBodyRef.current.style.opacity = (u < 0.04 ? u / 0.04 : 1 - handoff).toFixed(3);
          }
        }
        if (oEndExactRef.current) {
          oEndExactRef.current.style.opacity = handoff.toFixed(3);
        }
      }

      if (elapsed < 1260) {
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

  const showBalls = phase === 'balls' || phase === 'lock' || phase === 'settled';
  const isLocked = phase === 'lock' || phase === 'settled';

  return (
    <div className={`logo-stage ${phase === 'settled' ? 'logo-stage--settled' : ''}`}>
      {showImpact && (
        <>
          <div className="impact-ring" aria-hidden="true" />
          <div className="impact-ring impact-ring--accent" aria-hidden="true" />
        </>
      )}

      <svg
        viewBox={logo.viewBox}
        className="logo-svg"
        role="img"
        aria-label="ilo ocio"
        style={{ overflow: 'visible' }}
      >
        <style>{`
          /* 4 exact colored balls with individual personalities */
          .ex-orange {
            transform-origin: ${byId[166].cx}px ${byId[166].cy}px;
            opacity: 0;
          }
          .ex-orange.go {
            animation: exOrange 0.56s cubic-bezier(0.34, 1.75, 0.64, 1) forwards;
          }
          @keyframes exOrange {
            0%   { opacity: 0; transform: translate(-180px, 35px) scale(1.25, 0.65) rotate(-32deg); }
            48%  { opacity: 1; transform: translate(16px, -22px) scale(0.86, 1.18) rotate(12deg); }
            72%  { opacity: 1; transform: translate(-6px, 9px) scale(1.14, 0.86) rotate(-6deg); }
            100% { opacity: 1; transform: translate(0, 0) scale(1, 1) rotate(0deg); }
          }

          .ex-pink {
            transform-origin: ${byId[167].cx}px ${byId[167].cy}px;
            opacity: 0;
          }
          .ex-pink.go {
            animation: exPink 0.64s cubic-bezier(0.22, 1, 0.36, 1) 0.2s forwards;
          }
          @keyframes exPink {
            0%   { opacity: 0; transform: translate(-50px, -140px) rotate(-200deg) scale(0.45); }
            55%  { opacity: 1; transform: translate(8px, -14px) rotate(16deg) scale(1.14); }
            80%  { opacity: 1; transform: translate(-3px, 5px) rotate(-5deg) scale(0.96); }
            100% { opacity: 1; transform: translate(0, 0) rotate(0deg) scale(1); }
          }

          .ex-blue {
            transform-origin: ${byId[160].cx}px ${byId[160].cy}px;
            opacity: 0;
          }
          .ex-blue.go {
            animation: exBlue 0.64s ease-out 0.44s forwards;
          }
          @keyframes exBlue {
            0%   { opacity: 0; transform: translate(0, -170px) scale(0.82, 1.24); }
            42%  { opacity: 1; transform: translate(0, 12px) scale(1.32, 0.68); }
            66%  { opacity: 1; transform: translate(0, -12px) scale(0.9, 1.12); }
            84%  { opacity: 1; transform: translate(0, 4px) scale(1.06, 0.94); }
            100% { opacity: 1; transform: translate(0, 0) scale(1, 1); }
          }

          .ex-mint {
            transform-origin: ${byId[156].cx}px ${byId[156].cy}px;
            opacity: 0;
          }
          .ex-mint.go {
            animation: exMint 0.72s ease-in-out 0.68s forwards;
          }
          @keyframes exMint {
            0%   { opacity: 0; transform: translate(80px, 100px) scale(0.5); }
            24%  { opacity: 1; transform: translate(54px, 76px) scale(0.94); }
            40%  { opacity: 1; transform: translate(38px, 86px) scale(1.08, 0.92); }
            58%  { opacity: 1; transform: translate(18px, 50px) scale(0.92, 1.08); }
            78%  { opacity: 1; transform: translate(-2px, -8px) scale(1.1, 0.9); }
            100% { opacity: 1; transform: translate(0, 0) scale(1, 1); }
          }

          .ex-all {
            transform-origin: 188px 100px;
          }
          .ex-all.locked {
            animation: exLock 0.44s cubic-bezier(0.34, 1.56, 0.64, 1);
          }
          @keyframes exLock {
            0%   { transform: scale(1); }
            35%  { transform: scale(1.08, 0.93); }
            70%  { transform: scale(0.97, 1.03); }
            100% { transform: scale(1); }
          }

          .ex-bob-1 { animation: exBob 2.3s ease-in-out infinite; transform-origin: ${byId[166].cx}px ${byId[166].cy}px; }
          .ex-bob-2 { animation: exBob 2.9s ease-in-out 0.4s infinite; transform-origin: ${byId[167].cx}px ${byId[167].cy}px; }
          .ex-bob-3 { animation: exBob 3.4s ease-in-out 0.8s infinite; transform-origin: ${byId[160].cx}px ${byId[160].cy}px; }
          .ex-bob-4 { animation: exBob 2.7s ease-in-out 1.1s infinite; transform-origin: ${byId[156].cx}px ${byId[156].cy}px; }
          @keyframes exBob {
            0%, 100% { transform: translateY(0); }
            50%      { transform: translateY(-2.8px); }
          }
        `}</style>

        <g className={`ex-all ${isLocked ? 'locked' : ''}`}>
          {/* Parametric morph layer — hidden automatically once each letter locks into its exact PDF shape! */}
          {!isLocked && (
            <g aria-hidden="true">
              <path ref={i1MorphRef} fill="#000000" style={{ opacity: 0 }} />
              <path ref={lMorphRef} fill="#000000" style={{ opacity: 0 }} />
              <path
                ref={oTopBodyRef}
                fill="none"
                stroke="#000000"
                strokeWidth="16.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ opacity: 0 }}
              />
              <path ref={oBotMorphRef} fill="#000000" fillRule="evenodd" style={{ opacity: 0 }} />
              <path
                ref={cBodyRef}
                fill="none"
                stroke="#000000"
                strokeWidth="16"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ opacity: 0 }}
              />
              <path ref={cHeadRef} fill="#000000" style={{ opacity: 0 }} />
              <path ref={i2MorphRef} fill="#000000" style={{ opacity: 0 }} />
              <path
                ref={oEndBodyRef}
                fill="none"
                stroke="#000000"
                strokeWidth="16.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ opacity: 0 }}
              />
            </g>
          )}

          {/* 100% EXACT PDF letter paths (faded in seamlessly on exact silhouette match during handoff!) */}
          <path ref={i1ExactRef} d={byId[164].d} fill="#000000" fillRule="evenodd" style={{ opacity: isLocked ? 1 : 0 }} />
          <path ref={lExactRef} d={byId[157].d} fill="#000000" fillRule="evenodd" style={{ opacity: isLocked ? 1 : 0 }} />

          {!isLocked ? (
            <>
              <path ref={oTopExactRef} d={oTop.d} fill="#000000" fillRule="evenodd" style={{ opacity: 0 }} />
              <path ref={oBotExactRef} d={oBot.d} fill="#000000" fillRule="evenodd" style={{ opacity: 0 }} />
            </>
          ) : (
            <path d={byId[158].d} fill="#000000" fillRule="evenodd" />
          )}

          <g
            ref={eyesRef}
            style={{
              transformOrigin: '131px 88px',
              opacity: isLocked ? 1 : 0,
            }}
          >
            <path d={byId[161].d} fill="#000000" />
            <path d={byId[162].d} fill="#000000" />
          </g>

          <path
            ref={cExactRef}
            d={byId[163].d}
            fill="#000000"
            fillRule="evenodd"
            style={{
              transformOrigin: `${byId[163].cx}px ${byId[163].cy}px`,
              opacity: isLocked ? 1 : 0,
            }}
          />
          <path ref={i2ExactRef} d={byId[165].d} fill="#000000" fillRule="evenodd" style={{ opacity: isLocked ? 1 : 0 }} />
          <path ref={oEndExactRef} d={byId[159].d} fill="#000000" fillRule="evenodd" style={{ opacity: isLocked ? 1 : 0 }} />

          {/* 4 EXACT colored balls with individual personalities! */}
          <g className={phase === 'settled' ? 'ex-bob-1' : ''}>
            <g className={`ex-orange ${showBalls ? 'go' : ''}`}>
              <path d={byId[166].d} fill="#F5831F" />
            </g>
          </g>
          <g className={phase === 'settled' ? 'ex-bob-2' : ''}>
            <g className={`ex-pink ${showBalls ? 'go' : ''}`}>
              <path d={byId[167].d} fill="#EF477A" />
            </g>
          </g>
          <g className={phase === 'settled' ? 'ex-bob-3' : ''}>
            <g className={`ex-blue ${showBalls ? 'go' : ''}`}>
              <path d={byId[160].d} fill="#4F66B0" />
            </g>
          </g>
          <g className={phase === 'settled' ? 'ex-bob-4' : ''}>
            <g className={`ex-mint ${showBalls ? 'go' : ''}`}>
              <path d={byId[156].d} fill="#7AC79B" />
            </g>
          </g>
        </g>

        {/* Spider-Verse comic impact bursts on lock-in! */}
        {showImpact && (
          <g strokeLinecap="round">
            <line x1="12" y1="18" x2="-14" y2="0" stroke="#000000" strokeWidth="4.2" />
            <line x1="48" y1="10" x2="38" y2="-14" stroke="#F5831F" strokeWidth="4" />
            <line x1="358" y1="92" x2="384" y2="76" stroke="#EF477A" strokeWidth="4" />
            <line x1="370" y1="126" x2="398" y2="120" stroke="#000000" strokeWidth="4.2" />
            <line x1="88" y1="184" x2="68" y2="206" stroke="#4F66B0" strokeWidth="4" />
            <line x1="210" y1="188" x2="218" y2="214" stroke="#7AC79B" strokeWidth="4" />
          </g>
        )}
      </svg>
    </div>
  );
}
