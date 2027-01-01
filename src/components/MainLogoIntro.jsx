import React, { useEffect, useRef, useState } from 'react';
import { EXACT_VECTORS } from '../data/exactVectors.js';
import { audioEngine } from '../audio/audioEngine.js';

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

// Pure smooth one-way deceleration (Apple / Nintendo Switch feel — zero wobble, zero reverse bounce!)
function easeOutExpo(t) {
  const x = clamp01(t);
  return x >= 1 ? 1 : 1 - Math.pow(2, -9 * x);
}

/**
 * Clean, smooth, one-way, ZERO-fade animated assembly of Win Kim's EXACT PDF `mainLogo`!
 *
 * - ZERO opacity fades anywhere (every part uses crisp geometric clip/mask sweeps or scale 0 -> 1).
 * - ZERO wobble or overshoot — pure smooth Expo deceleration directly into Win Kim's exact vectors.
 * - `i1`, `l`, `i2`: slide cleanly out from crisp clip bounds.
 * - `oo` (exact PDF path 158) & final `o` (159): traced smoothly around their circles via SVG stroke masks.
 * - `c` (163): swept clockwise in one sleek continuous circular arrow motion through its arrowhead!
 * - 4 exact colored balls: glide smoothly along one-way paths from scale(0) into place.
 */
export function MainLogoIntro({ active, replayKey = 0, onAssembled }) {
  const [phase, setPhase] = useState('idle'); // idle | animating | settled
  const timersRef = useRef([]);
  const rafRef = useRef(null);

  // Direct DOM refs for zero-React-rerender 60fps one-way animation
  const i1Ref = useRef(null);
  const lRef = useRef(null);
  const i2Ref = useRef(null);
  const oTopArcRef = useRef(null);
  const oBotArcRef = useRef(null);
  const cArcRef = useRef(null);
  const oEndArcRef = useRef(null);
  const eyesRef = useRef(null);
  const orangeRef = useRef(null);
  const blueRef = useRef(null);
  const pinkRef = useRef(null);
  const mintRef = useRef(null);

  const logo = EXACT_VECTORS.mainLogo;
  const byId = Object.fromEntries(logo.paths.map((p) => [p.id, p]));

  // Exact mask circle circumferences
  const C_OTOP = 2 * Math.PI * 28;
  const C_OBOT = 2 * Math.PI * 32;
  const C_C = 2 * Math.PI * 35;
  const C_OEND = 2 * Math.PI * 32;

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

    // Crisp synced SFX matching the clean one-way choreography
    schedule(() => audioEngine.playSfx('letterArrow', 0.94), 30);
    schedule(() => audioEngine.playSfx('letterArrow', 1.04), 100);
    schedule(() => audioEngine.playSfx('letterSpin', 0.96), 170);
    schedule(() => audioEngine.playSfx('letterSpin', 1.04), 260);
    schedule(() => audioEngine.playSfx('letterArrow', 1.2), 340);
    schedule(() => audioEngine.playSfx('letterArrow', 1.12), 460);
    schedule(() => audioEngine.playSfx('letterSpin', 1.16), 530);

    schedule(() => audioEngine.playSfx('ballOrange'), 930);
    schedule(() => audioEngine.playSfx('ballBlue'), 1070);
    schedule(() => audioEngine.playSfx('ballPink'), 1210);
    schedule(() => audioEngine.playSfx('ballMint'), 1350);

    schedule(() => audioEngine.playSfx('introFanfare'), 1820);

    schedule(() => {
      setPhase('settled');
      if (typeof onAssembled === 'function') onAssembled();
    }, 2150);

    const startTime = performance.now();

    const frame = (now) => {
      const elapsed = now - startTime;

      // 1. i1 — crisp upward slide out of clip-i1 (0 -> 440ms)
      if (i1Ref.current) {
        const e = easeOutExpo((elapsed - 0) / 440);
        i1Ref.current.setAttribute('transform', `translate(0, ${(82 * (1 - e)).toFixed(2)})`);
      }

      // 2. l — crisp downward slide out of clip-l (70 -> 520ms)
      if (lRef.current) {
        const e = easeOutExpo((elapsed - 70) / 450);
        lRef.current.setAttribute('transform', `translate(0, ${(-118 * (1 - e)).toFixed(2)})`);
      }

      // 3. oo (exact PDF 158) — upper & lower smooth circular mask sweeps
      if (oTopArcRef.current) {
        const e = easeOutExpo((elapsed - 150) / 490);
        oTopArcRef.current.setAttribute('stroke-dashoffset', (C_OTOP * (1 - e)).toFixed(2));
      }
      if (oBotArcRef.current) {
        const e = easeOutExpo((elapsed - 240) / 500);
        oBotArcRef.current.setAttribute('stroke-dashoffset', (C_OBOT * (1 - e)).toFixed(2));
      }

      // 4. c (exact PDF 163) — one smooth continuous clockwise sweep straight through its arrowhead
      if (cArcRef.current) {
        const e = easeOutExpo((elapsed - 320) / 560);
        cArcRef.current.setAttribute('stroke-dashoffset', (C_C * (1 - e)).toFixed(2));
      }

      // 5. i2 — crisp upward slide out of clip-i2 (430 -> 840ms)
      if (i2Ref.current) {
        const e = easeOutExpo((elapsed - 430) / 410);
        i2Ref.current.setAttribute('transform', `translate(0, ${(82 * (1 - e)).toFixed(2)})`);
      }

      // 6. oEnd (exact PDF 159) — smooth circular mask sweep
      if (oEndArcRef.current) {
        const e = easeOutExpo((elapsed - 500) / 480);
        oEndArcRef.current.setAttribute('stroke-dashoffset', (C_OEND * (1 - e)).toFixed(2));
      }

      // 7. Upper o eyes — pure scale(0 -> 1), zero opacity fade!
      if (eyesRef.current) {
        const e = easeOutExpo((elapsed - 640) / 260);
        eyesRef.current.setAttribute(
          'transform',
          `translate(131, 88) scale(${e.toFixed(4)}) translate(-131, -88)`
        );
      }

      // 8. Four exact colored balls — smooth one-way slide + scale(0 -> 1), zero fade, zero wobble!
      if (orangeRef.current) {
        const e = easeOutExpo((elapsed - 920) / 420);
        const cx = byId[166].cx;
        const cy = byId[166].cy;
        orangeRef.current.setAttribute(
          'transform',
          `translate(${cx}, ${cy + -72 * (1 - e)}) scale(${e.toFixed(4)}) translate(${-cx}, ${-cy})`
        );
      }
      if (blueRef.current) {
        const e = easeOutExpo((elapsed - 1060) / 420);
        const cx = byId[160].cx;
        const cy = byId[160].cy;
        blueRef.current.setAttribute(
          'transform',
          `translate(${cx}, ${cy + 72 * (1 - e)}) scale(${e.toFixed(4)}) translate(${-cx}, ${-cy})`
        );
      }
      if (pinkRef.current) {
        const e = easeOutExpo((elapsed - 1200) / 420);
        const cx = byId[167].cx;
        const cy = byId[167].cy;
        pinkRef.current.setAttribute(
          'transform',
          `translate(${cx}, ${cy + -72 * (1 - e)}) scale(${e.toFixed(4)}) translate(${-cx}, ${-cy})`
        );
      }
      if (mintRef.current) {
        const e = easeOutExpo((elapsed - 1340) / 420);
        const cx = byId[156].cx;
        const cy = byId[156].cy;
        mintRef.current.setAttribute(
          'transform',
          `translate(${cx + 72 * (1 - e)}, ${cy}) scale(${e.toFixed(4)}) translate(${-cx}, ${-cy})`
        );
      }

      if (elapsed < 1860) {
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
            <rect x="0" y="45" width="58" height="78" />
          </clipPath>
          <clipPath id="clip-l" clipPathUnits="userSpaceOnUse">
            <rect x="46" y="8" width="56" height="116" />
          </clipPath>
          <clipPath id="clip-i2" clipPathUnits="userSpaceOnUse">
            <rect x="242" y="108" width="52" height="80" />
          </clipPath>
          <clipPath id="clip-oo-top" clipPathUnits="userSpaceOnUse">
            <rect x="80" y="44" width="96" height="70" />
          </clipPath>
          <clipPath id="clip-oo-bot" clipPathUnits="userSpaceOnUse">
            <rect x="80" y="111" width="96" height="82" />
          </clipPath>

          <mask id="mask-oo" maskUnits="userSpaceOnUse" x="76" y="40" width="104" height="156">
            <rect x="76" y="40" width="104" height="156" fill="#000000" />
            <g clipPath="url(#clip-oo-top)">
              <circle
                ref={oTopArcRef}
                cx="127.81"
                cy="84.98"
                r="28"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="22"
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
                r="32"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="24"
                strokeLinecap="butt"
                strokeDasharray={C_OBOT}
                strokeDashoffset={C_OBOT}
                transform="rotate(-90 127.81 146.09)"
              />
            </g>
          </mask>

          <mask id="mask-c" maskUnits="userSpaceOnUse" x="155" y="88" width="108" height="114">
            <rect x="155" y="88" width="108" height="114" fill="#000000" />
            <circle
              ref={cArcRef}
              cx="209.68"
              cy="144.15"
              r="35"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="46"
              strokeLinecap="butt"
              strokeDasharray={C_C}
              strokeDashoffset={C_C}
              transform="rotate(42 209.68 144.15)"
            />
          </mask>

          <mask id="mask-oend" maskUnits="userSpaceOnUse" x="276" y="96" width="98" height="98">
            <rect x="276" y="96" width="98" height="98" fill="#000000" />
            <circle
              ref={oEndArcRef}
              cx="324.88"
              cy="146.09"
              r="32"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="24"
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
          /* Clean one-way ZERO-fade geometric reveals directly on Win Kim's exact PDF paths */
          <g>
            <g clipPath="url(#clip-i1)">
              <path ref={i1Ref} d={byId[164].d} fill="#000000" fillRule="evenodd" transform="translate(0, 82)" />
            </g>
            <g clipPath="url(#clip-l)">
              <path ref={lRef} d={byId[157].d} fill="#000000" fillRule="evenodd" transform="translate(0, -118)" />
            </g>
            <path d={byId[158].d} fill="#000000" fillRule="evenodd" mask="url(#mask-oo)" />
            <g ref={eyesRef} transform="translate(131, 88) scale(0) translate(-131, -88)">
              <path d={byId[161].d} fill="#000000" />
              <path d={byId[162].d} fill="#000000" />
            </g>
            <path d={byId[163].d} fill="#000000" fillRule="evenodd" mask="url(#mask-c)" />
            <g clipPath="url(#clip-i2)">
              <path ref={i2Ref} d={byId[165].d} fill="#000000" fillRule="evenodd" transform="translate(0, 82)" />
            </g>
            <path d={byId[159].d} fill="#000000" fillRule="evenodd" mask="url(#mask-oend)" />

            <path
              ref={orangeRef}
              d={byId[166].d}
              fill="#F5831F"
              transform={`translate(${byId[166].cx}, ${byId[166].cy - 72}) scale(0) translate(${-byId[166].cx}, ${-byId[166].cy})`}
            />
            <path
              ref={blueRef}
              d={byId[160].d}
              fill="#4F66B0"
              transform={`translate(${byId[160].cx}, ${byId[160].cy + 72}) scale(0) translate(${-byId[160].cx}, ${-byId[160].cy})`}
            />
            <path
              ref={pinkRef}
              d={byId[167].d}
              fill="#EF477A"
              transform={`translate(${byId[167].cx}, ${byId[167].cy - 72}) scale(0) translate(${-byId[167].cx}, ${-byId[167].cy})`}
            />
            <path
              ref={mintRef}
              d={byId[156].d}
              fill="#7AC79B"
              transform={`translate(${byId[156].cx + 72}, ${byId[156].cy}) scale(0) translate(${-byId[156].cx}, ${-byId[156].cy})`}
            />
          </g>
        ) : null}
      </svg>
    </div>
  );
}
