import React, { useEffect, useRef, useState } from 'react';
import { EXACT_VECTORS } from '../data/exactVectors.js';
import { audioEngine } from '../audio/audioEngine.js';

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Exact After Effects-style cubic-bezier(x1, y1, x2, y2) solver via Newton-Raphson.
 * Guarantees EXACT 0 at t <= 0 and EXACT 1 at t >= 1 (no asymptotic 0.998 cutoff!).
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

// Studio-tuned After Effects speed-graph curves
const AE_WHIP = cubicBezier(0.72, 0.0, 0.14, 1.0);   // Fast whip-glide, buttery zero-wobble settle
const AE_SILK = cubicBezier(0.22, 1.0, 0.36, 1.0);   // Gentle macro camera pull-back
const AE_POP = cubicBezier(0.18, 1.24, 0.32, 1.0);   // Single crisp tactile cushion (~1.04 -> 1.00)

// Short perimeter comic burst lines animated strictly via trim-path strokeDashoffset (ZERO fade!)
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
 * Studio-grade, one-way, ZERO-fade animated assembly of Win Kim's EXACT PDF `mainLogo`!
 *
 * Key fixes:
 * - Zero-hole pie-wedge masks (`strokeWidth = 2 * radius`) so `c`'s inner arrowhead corner
 *   (`pt 23`, r=6.62) and outer tip (`pt 27`, r=52.80) are 100% sharp and never carved!
 * - `mask-c` starts cleanly inside the open mouth at +27° (before tail +30.67°), sweeping clockwise
 *   through the entire `c` with a sleek `-14deg -> 0deg` rotational follow-through lock-in.
 * - `mask-oo` uses a continuous figure-8 flow: top ring clockwise -> waist -> bottom ring counter-clockwise.
 * - Exact cubic-bezier speed-graph easing (AE_WHIP / AE_SILK / AE_POP), zero opacity fading anywhere!
 */
export function MainLogoIntro({ active, replayKey = 0, onAssembled }) {
  const [phase, setPhase] = useState('idle'); // idle | animating | settled
  const timersRef = useRef([]);
  const rafRef = useRef(null);

  // Direct DOM refs for zero-React-rerender 60fps animation
  const stageRef = useRef(null);
  const i1Ref = useRef(null);
  const lRef = useRef(null);
  const i2Ref = useRef(null);
  const oTopArcRef = useRef(null);
  const oBotArcRef = useRef(null);
  const cGroupRef = useRef(null);
  const cArcRef = useRef(null);
  const oEndArcRef = useRef(null);
  const eyesRef = useRef(null);
  const orangeRef = useRef(null);
  const blueRef = useRef(null);
  const pinkRef = useRef(null);
  const mintRef = useRef(null);
  const burstRefs = useRef([]);

  const logo = EXACT_VECTORS.mainLogo;
  const byId = Object.fromEntries(logo.paths.map((p) => [p.id, p]));

  // Zero-hole pie-wedge circumferences (strokeWidth === 2 * r -> fills r=[0 .. 2*r] solidly!)
  const C_OTOP = 2 * Math.PI * 22;   // covers r=[0..44] around (127.81, 84.98)
  const C_OBOT = 2 * Math.PI * 24;   // covers r=[0..48] around (127.81, 146.09)
  const C_C = 2 * Math.PI * 32;      // covers r=[0..64] around (209.68, 144.15)
  const C_OEND = 2 * Math.PI * 24;   // covers r=[0..48] around (324.88, 146.09)

  const LOGO_CX = 188.05;
  const LOGO_CY = 98.56;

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

    // Tightly synced audio choreography matching the 3-act After Effects timeline
    schedule(() => audioEngine.playSfx('letterArrow', 0.94), 30);
    schedule(() => audioEngine.playSfx('letterArrow', 1.04), 105);
    schedule(() => audioEngine.playSfx('letterSpin', 0.96), 175);
    schedule(() => audioEngine.playSfx('letterSpin', 1.04), 270);
    schedule(() => audioEngine.playSfx('letterArrow', 1.2), 370);
    schedule(() => audioEngine.playSfx('letterArrow', 1.12), 500);
    schedule(() => audioEngine.playSfx('letterSpin', 1.16), 580);
    schedule(() => audioEngine.playSfx('letterSnap', 1.08), 890);

    schedule(() => audioEngine.playSfx('ballOrange'), 915);
    schedule(() => audioEngine.playSfx('ballBlue'), 1055);
    schedule(() => audioEngine.playSfx('ballPink'), 1185);
    schedule(() => audioEngine.playSfx('ballMint'), 1335);

    schedule(() => audioEngine.playSfx('introFanfare'), 1690);

    schedule(() => {
      setPhase('settled');
      if (typeof onAssembled === 'function') onAssembled();
    }, 2050);

    const startTime = performance.now();

    const frame = (now) => {
      const elapsed = now - startTime;

      // Master Camera: gentle macro pull-back (1.08 -> 1.00) + single subtle beat-pulse on lock-in
      if (stageRef.current) {
        const camE = AE_SILK(clamp01(elapsed / 1650));
        let camScale = 1.08 - 0.08 * camE;
        const camY = 8 * (1 - camE);

        if (elapsed >= 1680 && elapsed <= 1980) {
          const p = (elapsed - 1680) / 300;
          camScale *= 1 + 0.03 * Math.sin(p * Math.PI);
        }

        stageRef.current.setAttribute(
          'transform',
          `translate(${LOGO_CX}, ${LOGO_CY + camY}) scale(${camScale.toFixed(4)}) translate(${-LOGO_CX}, ${-LOGO_CY})`
        );
      }

      // Act 1 — Overlapping left-to-right typographic wave (AE_WHIP, zero wobble, zero fade)
      // 1. i1 (0 -> 420ms): crisp upward slide out of clip-i1
      if (i1Ref.current) {
        const e = AE_WHIP(clamp01((elapsed - 0) / 420));
        i1Ref.current.setAttribute('transform', `translate(0, ${(78 * (1 - e)).toFixed(2)})`);
      }

      // 2. l (75 -> 510ms): counterpoint downward glide out of clip-l
      if (lRef.current) {
        const e = AE_WHIP(clamp01((elapsed - 75) / 435));
        lRef.current.setAttribute('transform', `translate(0, ${(-114 * (1 - e)).toFixed(2)})`);
      }

      // 3. oo (exact PDF 158) — continuous figure-8: top clockwise -> waist -> bottom counter-clockwise
      if (oTopArcRef.current) {
        const e = AE_WHIP(clamp01((elapsed - 155) / 475));
        oTopArcRef.current.setAttribute('stroke-dashoffset', (C_OTOP * (1 - e)).toFixed(2));
      }
      if (oBotArcRef.current) {
        const e = AE_WHIP(clamp01((elapsed - 250) / 480));
        oBotArcRef.current.setAttribute('stroke-dashoffset', (C_OBOT * (1 - e)).toFixed(2));
      }

      // 4. c (exact PDF 163, 350 -> 890ms): zero-hole clockwise arrow sweep + -14deg -> 0deg lock-in!
      {
        const e = AE_WHIP(clamp01((elapsed - 350) / 540));
        if (cArcRef.current) {
          cArcRef.current.setAttribute('stroke-dashoffset', (C_C * (1 - e)).toFixed(2));
        }
        if (cGroupRef.current) {
          const rot = -14 * (1 - e);
          cGroupRef.current.setAttribute('transform', `rotate(${rot.toFixed(2)} 209.68 144.15)`);
        }
      }

      // 5. i2 (480 -> 880ms): crisp upward slide out of clip-i2
      if (i2Ref.current) {
        const e = AE_WHIP(clamp01((elapsed - 480) / 400));
        i2Ref.current.setAttribute('transform', `translate(0, ${(78 * (1 - e)).toFixed(2)})`);
      }

      // 6. oEnd (exact PDF 159, 560 -> 1020ms): zero-hole clockwise pie-wedge sweep
      if (oEndArcRef.current) {
        const e = AE_WHIP(clamp01((elapsed - 560) / 460));
        oEndArcRef.current.setAttribute('stroke-dashoffset', (C_OEND * (1 - e)).toFixed(2));
      }

      // 7. Upper o eyes: clean scale(0 -> 1) (640 -> 840ms) + single crisp wake-up blink (880 -> 1040ms)
      if (eyesRef.current) {
        const popE = AE_POP(clamp01((elapsed - 640) / 200));
        let scaleY = popE;
        if (elapsed >= 880 && elapsed <= 1040) {
          const b = (elapsed - 880) / 160;
          scaleY = b < 0.5 ? 1 - (b / 0.5) * 0.92 : 0.08 + ((b - 0.5) / 0.5) * 0.92;
        }
        eyesRef.current.setAttribute(
          'transform',
          `translate(131, 88) scale(${Math.max(0, popE).toFixed(4)}, ${Math.max(0, scaleY).toFixed(4)}) translate(-131, -88)`
        );
      }

      // Act 2 — 4 distinct clean ball personalities (ZERO fade, ZERO jello wobble!)
      // Orange (166, 900 -> 1260ms): energetic bullet-drop from above
      if (orangeRef.current) {
        const e = AE_POP(clamp01((elapsed - 900) / 360));
        const cx = byId[166].cx;
        const cy = byId[166].cy;
        const sc = Math.max(0, Math.min(1.06, e));
        orangeRef.current.setAttribute(
          'transform',
          `translate(${cx}, ${(cy - 85 * (1 - e)).toFixed(2)}) scale(${sc.toFixed(4)}) translate(${-cx}, ${-cy})`
        );
      }

      // Blue (160, 1040 -> 1450ms): grounded weighty glide (zero overshoot)
      if (blueRef.current) {
        const e = AE_WHIP(clamp01((elapsed - 1040) / 410));
        const cx = byId[160].cx;
        const cy = byId[160].cy;
        blueRef.current.setAttribute(
          'transform',
          `translate(${cx}, ${(cy + 56 * (1 - e)).toFixed(2)}) scale(${e.toFixed(4)}) translate(${-cx}, ${-cy})`
        );
      }

      // Pink (167, 1170 -> 1560ms): graceful parabolic arc from upper-right
      if (pinkRef.current) {
        const e = AE_POP(clamp01((elapsed - 1170) / 390));
        const cx = byId[167].cx;
        const cy = byId[167].cy;
        const dx = 62 * Math.pow(Math.max(0, 1 - e), 1.4);
        const dy = -68 * (1 - e);
        const sc = Math.max(0, Math.min(1.05, e));
        pinkRef.current.setAttribute(
          'transform',
          `translate(${(cx + dx).toFixed(2)}, ${(cy + dy).toFixed(2)}) scale(${sc.toFixed(4)}) translate(${-cx}, ${-cy})`
        );
      }

      // Mint (156, 1320 -> 1660ms): cheeky horizontal closer from right
      if (mintRef.current) {
        const e = AE_POP(clamp01((elapsed - 1320) / 340));
        const cx = byId[156].cx;
        const cy = byId[156].cy;
        const sc = Math.max(0, Math.min(1.05, e));
        mintRef.current.setAttribute(
          'transform',
          `translate(${(cx + 76 * (1 - e)).toFixed(2)}, ${cy}) scale(${sc.toFixed(4)}) translate(${-cx}, ${-cy})`
        );
      }

      // Act 3 — Zero-fade trim-path perimeter accent bursts (1680 -> 2020ms)
      for (let i = 0; i < BURST_LINES.length; i++) {
        const el = burstRefs.current[i];
        if (!el) continue;
        const len = BURST_LINES[i].len;
        if (elapsed < 1680 || elapsed > 2020) {
          el.setAttribute('stroke-dashoffset', len.toFixed(2));
        } else {
          const u = (elapsed - 1680) / 340;
          const offset = u <= 0.5 ? len * (1 - AE_SILK(u * 2)) : -len * AE_WHIP((u - 0.5) * 2);
          el.setAttribute('stroke-dashoffset', offset.toFixed(2));
        }
      }

      if (elapsed < 2040) {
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
        <defs>
          <clipPath id="clip-i1" clipPathUnits="userSpaceOnUse">
            <rect x="4" y="45" width="52" height="78" />
          </clipPath>
          <clipPath id="clip-l" clipPathUnits="userSpaceOnUse">
            <rect x="48" y="8" width="52" height="115" />
          </clipPath>
          <clipPath id="clip-i2" clipPathUnits="userSpaceOnUse">
            <rect x="242" y="108" width="50" height="80" />
          </clipPath>
          <clipPath id="clip-oo-top" clipPathUnits="userSpaceOnUse">
            <rect x="76" y="40" width="104" height="74" />
          </clipPath>
          <clipPath id="clip-oo-bot" clipPathUnits="userSpaceOnUse">
            <rect x="76" y="111" width="104" height="85" />
          </clipPath>

          {/* Zero-hole figure-8 mask for stacked `oo` (exact PDF path 158) */}
          <mask id="mask-oo" maskUnits="userSpaceOnUse" x="76" y="40" width="104" height="156">
            <rect x="76" y="40" width="104" height="156" fill="#000000" />
            <g clipPath="url(#clip-oo-top)">
              <circle
                ref={oTopArcRef}
                cx="127.81"
                cy="84.98"
                r="22"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="44"
                strokeLinecap="butt"
                strokeDasharray={C_OTOP}
                strokeDashoffset={C_OTOP}
                transform="rotate(-90 127.81 84.98)"
              />
            </g>
            <g clipPath="url(#clip-oo-bot)">
              <circle
                ref={oBotArcRef}
                cx="127.81"
                cy="146.09"
                r="24"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="48"
                strokeLinecap="butt"
                strokeDasharray={C_OBOT}
                strokeDashoffset={C_OBOT}
                transform="translate(255.62, 0) scale(-1, 1) rotate(-90 127.81 146.09)"
              />
            </g>
          </mask>

          {/* Zero-hole pie-wedge mask for `c` (163): covers r=[0..64], starts cleanly inside mouth at +27deg! */}
          <mask id="mask-c" maskUnits="userSpaceOnUse" x="144" y="78" width="132" height="132">
            <rect x="144" y="78" width="132" height="132" fill="#000000" />
            <circle
              ref={cArcRef}
              cx="209.68"
              cy="144.15"
              r="32"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="64"
              strokeLinecap="butt"
              strokeDasharray={C_C}
              strokeDashoffset={C_C}
              transform="rotate(27 209.68 144.15)"
            />
          </mask>

          {/* Zero-hole pie-wedge mask for closing `o` (159): covers r=[0..48] */}
          <mask id="mask-oend" maskUnits="userSpaceOnUse" x="274" y="96" width="102" height="100">
            <rect x="274" y="96" width="102" height="100" fill="#000000" />
            <circle
              ref={oEndArcRef}
              cx="324.88"
              cy="146.09"
              r="24"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="48"
              strokeLinecap="butt"
              strokeDasharray={C_OEND}
              strokeDashoffset={C_OEND}
              transform="rotate(-90 324.88 146.09)"
            />
          </mask>
        </defs>

        <style>{`
          .ex-bob-1 { animation: exBob 2.6s ease-in-out infinite; transform-origin: ${byId[166].cx}px ${byId[166].cy}px; }
          .ex-bob-2 { animation: exBob 3.1s ease-in-out 0.4s infinite; transform-origin: ${byId[167].cx}px ${byId[167].cy}px; }
          .ex-bob-3 { animation: exBob 3.5s ease-in-out 0.8s infinite; transform-origin: ${byId[160].cx}px ${byId[160].cy}px; }
          .ex-bob-4 { animation: exBob 2.9s ease-in-out 1.1s infinite; transform-origin: ${byId[156].cx}px ${byId[156].cy}px; }
          @keyframes exBob {
            0%, 100% { transform: translateY(0); }
            50%      { transform: translateY(-2.4px); }
          }
        `}</style>

        {isSettled ? (
          /* Pure raw exact PDF vectors with zero mask overhead once settled */
          <g>
            <path d={byId[164].d} fill="#000000" fillRule="evenodd" />
            <path d={byId[157].d} fill="#000000" fillRule="evenodd" />
            <path d={byId[158].d} fill="#000000" fillRule="evenodd" />
            <path d={byId[161].d} fill="#000000" />
            <path d={byId[162].d} fill="#000000" />
            <path d={byId[163].d} fill="#000000" fillRule="evenodd" />
            <path d={byId[165].d} fill="#000000" fillRule="evenodd" />
            <path d={byId[159].d} fill="#000000" fillRule="evenodd" />
            <g className="ex-bob-1"><path d={byId[166].d} fill="#F5831F" /></g>
            <g className="ex-bob-2"><path d={byId[167].d} fill="#EF477A" /></g>
            <g className="ex-bob-3"><path d={byId[160].d} fill="#4F66B0" /></g>
            <g className="ex-bob-4"><path d={byId[156].d} fill="#7AC79B" /></g>
          </g>
        ) : !isIdle ? (
          /* Clean 3-act After Effects reveal: ZERO opacity fade, ZERO wobble, zero-hole masks */
          <g
            ref={stageRef}
            transform={`translate(${LOGO_CX}, ${LOGO_CY + 8}) scale(1.08) translate(${-LOGO_CX}, ${-LOGO_CY})`}
          >
            <g clipPath="url(#clip-i1)">
              <path ref={i1Ref} d={byId[164].d} fill="#000000" fillRule="evenodd" transform="translate(0, 78)" />
            </g>
            <g clipPath="url(#clip-l)">
              <path ref={lRef} d={byId[157].d} fill="#000000" fillRule="evenodd" transform="translate(0, -114)" />
            </g>
            <path d={byId[158].d} fill="#000000" fillRule="evenodd" mask="url(#mask-oo)" />
            <g ref={eyesRef} transform="translate(131, 88) scale(0, 0) translate(-131, -88)">
              <path d={byId[161].d} fill="#000000" />
              <path d={byId[162].d} fill="#000000" />
            </g>
            <g ref={cGroupRef} transform="rotate(-14 209.68 144.15)">
              <path d={byId[163].d} fill="#000000" fillRule="evenodd" mask="url(#mask-c)" />
            </g>
            <g clipPath="url(#clip-i2)">
              <path ref={i2Ref} d={byId[165].d} fill="#000000" fillRule="evenodd" transform="translate(0, 78)" />
            </g>
            <path d={byId[159].d} fill="#000000" fillRule="evenodd" mask="url(#mask-oend)" />

            <path
              ref={orangeRef}
              d={byId[166].d}
              fill="#F5831F"
              transform={`translate(${byId[166].cx}, ${byId[166].cy - 85}) scale(0) translate(${-byId[166].cx}, ${-byId[166].cy})`}
            />
            <path
              ref={blueRef}
              d={byId[160].d}
              fill="#4F66B0"
              transform={`translate(${byId[160].cx}, ${byId[160].cy + 56}) scale(0) translate(${-byId[160].cx}, ${-byId[160].cy})`}
            />
            <path
              ref={pinkRef}
              d={byId[167].d}
              fill="#EF477A"
              transform={`translate(${byId[167].cx + 62}, ${byId[167].cy - 68}) scale(0) translate(${-byId[167].cx}, ${-byId[167].cy})`}
            />
            <path
              ref={mintRef}
              d={byId[156].d}
              fill="#7AC79B"
              transform={`translate(${byId[156].cx + 76}, ${byId[156].cy}) scale(0) translate(${-byId[156].cx}, ${-byId[156].cy})`}
            />

            {/* Zero-fade trim-path lock-in accent burst */}
            <g strokeLinecap="round" fill="none">
              {BURST_LINES.map((ln, idx) => (
                <line
                  key={idx}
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
