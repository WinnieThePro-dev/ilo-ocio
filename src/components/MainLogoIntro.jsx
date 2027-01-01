import React, { useEffect, useRef, useState } from 'react';
import { EXACT_VECTORS } from '../data/exactVectors.js';
import { audioEngine } from '../audio/audioEngine.js';

/**
 * Showstopper animated assembly of Win Kim's EXACT individual logo parts from ilo_ocio.pdf!
 *
 * Every single letter flies in independently with string-like arrow stretch + circle-spin choreography:
 * - `c` (signature!): zips in from TOP-RIGHT stretched like a string-arrow, sweeps into a full
 *   circle-spin with a curved motion-ribbon trail, and snaps into its exact form!
 * - `i1`, `l`, `oTop`, `oBot`, `i2`, `oEnd`: each uses matching string-arrow + whip/spin energy
 *   from its own direction using the EXACT PDF single-'o' & letter vector paths!
 * - Then the 4 colored balls (Orange, Pink, Blue, Mint) enter with distinct personalities.
 * - Final lock-in plays a lush instrumental orchestral chord fanfare + Spider-Verse impact burst!
 */
export function MainLogoIntro({ active, replayKey = 0, onAssembled }) {
  const [phase, setPhase] = useState('idle'); // idle | letters | balls | lock | settled
  const [showImpact, setShowImpact] = useState(false);
  const timersRef = useRef([]);

  const logo = EXACT_VECTORS.mainLogo;
  const byId = Object.fromEntries(logo.paths.map((p) => [p.id, p]));
  const oTop = EXACT_VECTORS.mainLogoSeparateO.oTop;
  const oBot = EXACT_VECTORS.mainLogoSeparateO.oBot;

  useEffect(() => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];

    if (!active) {
      setPhase('idle');
      setShowImpact(false);
      return;
    }

    const schedule = (fn, ms) => {
      const id = setTimeout(fn, ms);
      timersRef.current.push(id);
    };

    setPhase('idle');
    setShowImpact(false);

    // Beat 1: All 7 individual letter parts whip/spin in like string-arrows!
    schedule(() => {
      setPhase('letters');
      audioEngine.playSfx('letterArrow', 0.92); // i1 dart
    }, 60);
    schedule(() => audioEngine.playSfx('letterArrow', 1.04), 170); // l streak
    schedule(() => audioEngine.playSfx('letterSpin', 0.96), 280);  // oTop lasso spin
    schedule(() => audioEngine.playSfx('letterSpin', 1.06), 380);  // oBot opposing spin
    schedule(() => audioEngine.playSfx('letterArrow', 1.24), 470); // c signature top-right arrow!
    schedule(() => audioEngine.playSfx('letterSpin', 1.22), 620);  // c circle-spin snap
    schedule(() => audioEngine.playSfx('letterArrow', 1.12), 590); // i2 dart
    schedule(() => audioEngine.playSfx('letterSpin', 1.16), 690);  // oEnd spin

    // Beat 2: The 4 exact colored balls follow with distinct personalities!
    schedule(() => {
      setPhase('balls');
      audioEngine.playSfx('ballOrange');
    }, 960);
    schedule(() => audioEngine.playSfx('ballPink'), 1180);
    schedule(() => audioEngine.playSfx('ballBlue'), 1410);
    schedule(() => audioEngine.playSfx('ballMint'), 1660);

    // Beat 3: Lock-in! Pure instrumental orchestral fanfare + Spider-Verse impact burst (NO voice!)
    schedule(() => {
      setPhase('lock');
      setShowImpact(true);
      audioEngine.playSfx('introFanfare');
    }, 2060);

    schedule(() => setShowImpact(false), 2660);

    // Beat 4: Settled — gentle alive bob + buttons spring in!
    schedule(() => {
      setPhase('settled');
      if (typeof onAssembled === 'function') onAssembled();
    }, 2720);

    return () => {
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
    };
  }, [active, replayKey]);

  const showLetters = phase !== 'idle';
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
      >
        <style>{`
          /* --- Motion ribbon trails that streak in like string-arrows and vanish! --- */
          .ribbon-c {
            fill: none;
            stroke: #000000;
            stroke-width: 5;
            stroke-linecap: round;
            stroke-dasharray: 290;
            stroke-dashoffset: 290;
            opacity: 0;
          }
          .ribbon-c.go {
            animation: ribbonSweep 0.62s cubic-bezier(0.22, 1, 0.36, 1) 0.36s forwards;
          }
          .ribbon-otop {
            fill: none;
            stroke: #EF477A;
            stroke-width: 4;
            stroke-linecap: round;
            stroke-dasharray: 210;
            stroke-dashoffset: 210;
            opacity: 0;
          }
          .ribbon-otop.go {
            animation: ribbonSweep 0.56s cubic-bezier(0.22, 1, 0.36, 1) 0.16s forwards;
          }
          .ribbon-oend {
            fill: none;
            stroke: #7AC79B;
            stroke-width: 4;
            stroke-linecap: round;
            stroke-dasharray: 180;
            stroke-dashoffset: 180;
            opacity: 0;
          }
          .ribbon-oend.go {
            animation: ribbonSweep 0.56s cubic-bezier(0.22, 1, 0.36, 1) 0.48s forwards;
          }
          @keyframes ribbonSweep {
            0%   { stroke-dashoffset: 290; opacity: 0; }
            25%  { opacity: 0.85; }
            72%  { stroke-dashoffset: 0; opacity: 0.65; }
            100% { stroke-dashoffset: -120; opacity: 0; }
          }

          /* 1. i1 — shoots from top-left like a string-dart & whips upright */
          .lp-i1 {
            transform-origin: ${byId[164].cx}px ${byId[164].cy}px;
            opacity: 0;
          }
          .lp-i1.go {
            animation: lpI1 0.56s cubic-bezier(0.22, 1, 0.36, 1) 0s forwards;
          }
          @keyframes lpI1 {
            0%   { opacity: 0; transform: translate(-220px, -130px) rotate(-52deg) scaleX(0.32) scaleY(2.35); }
            48%  { opacity: 1; transform: translate(10px, 12px) rotate(14deg) scaleX(1.18) scaleY(0.84); }
            74%  { opacity: 1; transform: translate(-4px, -4px) rotate(-5deg) scaleX(0.95) scaleY(1.06); }
            100% { opacity: 1; transform: translate(0, 0) rotate(0deg) scale(1, 1); }
          }

          /* 2. l — streaks down from top like a vertical ribbon arrow */
          .lp-l {
            transform-origin: ${byId[157].cx}px ${byId[157].cy}px;
            opacity: 0;
          }
          .lp-l.go {
            animation: lpL 0.58s cubic-bezier(0.22, 1, 0.36, 1) 0.1s forwards;
          }
          @keyframes lpL {
            0%   { opacity: 0; transform: translate(-45px, -210px) rotate(-18deg) scaleX(0.3) scaleY(2.2); }
            50%  { opacity: 1; transform: translate(0, 14px) rotate(6deg) scaleX(1.22) scaleY(0.82); }
            76%  { opacity: 1; transform: translate(0, -5px) rotate(-2deg) scaleX(0.95) scaleY(1.05); }
            100% { opacity: 1; transform: translate(0, 0) rotate(0deg) scale(1, 1); }
          }

          /* 3. oTop (separate PDF 'o') — slingshots from bottom-left & circle-spins into upper o! */
          .lp-otop {
            transform-origin: ${oTop.cx}px ${oTop.cy}px;
            opacity: 0;
          }
          .lp-otop.go {
            animation: lpOTop 0.72s cubic-bezier(0.22, 1, 0.36, 1) 0.18s forwards;
          }
          @keyframes lpOTop {
            0%   { opacity: 0; transform: translate(-220px, 120px) rotate(-340deg) scaleX(1.9) scaleY(0.45); }
            45%  { opacity: 1; transform: translate(22px, -26px) rotate(-110deg) scaleX(1.18) scaleY(0.86); }
            72%  { opacity: 1; transform: translate(-6px, 8px) rotate(18deg) scale(0.94, 1.08); }
            100% { opacity: 1; transform: translate(0, 0) rotate(0deg) scale(1, 1); }
          }

          /* 4. oBot (separate PDF 'o') — arcs from bottom with opposing circle-spin! */
          .lp-obot {
            transform-origin: ${oBot.cx}px ${oBot.cy}px;
            opacity: 0;
          }
          .lp-obot.go {
            animation: lpOBot 0.72s cubic-bezier(0.22, 1, 0.36, 1) 0.28s forwards;
          }
          @keyframes lpOBot {
            0%   { opacity: 0; transform: translate(-90px, 175px) rotate(340deg) scaleX(1.8) scaleY(0.45); }
            46%  { opacity: 1; transform: translate(18px, -18px) rotate(95deg) scaleX(1.12) scaleY(0.9); }
            74%  { opacity: 1; transform: translate(-4px, 6px) rotate(-16deg) scale(0.95, 1.06); }
            100% { opacity: 1; transform: translate(0, 0) rotate(0deg) scale(1, 1); }
          }

          /* 5. Upper o eyes pop open after oTop lands! */
          .lp-eyes {
            transform-origin: 131px 88px;
            opacity: 0;
          }
          .lp-eyes.go {
            animation: lpEyes 0.36s cubic-bezier(0.34, 1.85, 0.64, 1) 0.72s forwards;
          }
          @keyframes lpEyes {
            0%   { opacity: 0; transform: scale(0.1) rotate(-25deg); }
            100% { opacity: 1; transform: scale(1) rotate(0deg); }
          }

          /* 6. SIGNATURE 'c' — flies from TOP-RIGHT stretched like a string-arrow, circle-spins into exact 'c'! */
          .lp-c {
            transform-origin: ${byId[163].cx}px ${byId[163].cy}px;
            opacity: 0;
          }
          .lp-c.go {
            animation: lpCArrowSpin 0.84s cubic-bezier(0.22, 1, 0.36, 1) 0.36s forwards;
          }
          @keyframes lpCArrowSpin {
            0%   { opacity: 0; transform: translate(240px, -175px) skewX(-26deg) scaleX(2.25) scaleY(0.36) rotate(-400deg); }
            34%  { opacity: 1; transform: translate(78px, -62px) skewX(-14deg) scaleX(1.48) scaleY(0.68) rotate(-230deg); }
            62%  { opacity: 1; transform: translate(-18px, 14px) skewX(6deg) scaleX(0.92) scaleY(1.12) rotate(-52deg); }
            82%  { opacity: 1; transform: translate(6px, -5px) skewX(-2deg) scaleX(1.06) scaleY(0.95) rotate(20deg); }
            100% { opacity: 1; transform: translate(0, 0) skewX(0deg) scaleX(1) scaleY(1) rotate(0deg); }
          }

          /* 7. i2 — darts from mid-right like a sleek arrow */
          .lp-i2 {
            transform-origin: ${byId[165].cx}px ${byId[165].cy}px;
            opacity: 0;
          }
          .lp-i2.go {
            animation: lpI2 0.56s cubic-bezier(0.22, 1, 0.36, 1) 0.48s forwards;
          }
          @keyframes lpI2 {
            0%   { opacity: 0; transform: translate(220px, -30px) rotate(68deg) scaleX(2.1) scaleY(0.38); }
            48%  { opacity: 1; transform: translate(-12px, 4px) rotate(-14deg) scaleX(0.88) scaleY(1.14); }
            76%  { opacity: 1; transform: translate(4px, -2px) rotate(5deg) scaleX(1.04) scaleY(0.96); }
            100% { opacity: 1; transform: translate(0, 0) rotate(0deg) scale(1, 1); }
          }

          /* 8. oEnd — curves in from bottom-right with a circle-spin! */
          .lp-oend {
            transform-origin: ${byId[159].cx}px ${byId[159].cy}px;
            opacity: 0;
          }
          .lp-oend.go {
            animation: lpOEnd 0.7s cubic-bezier(0.22, 1, 0.36, 1) 0.52s forwards;
          }
          @keyframes lpOEnd {
            0%   { opacity: 0; transform: translate(170px, 140px) rotate(-360deg) scaleX(1.85) scaleY(0.42); }
            48%  { opacity: 1; transform: translate(-14px, -16px) rotate(-95deg) scaleX(1.14) scaleY(0.9); }
            76%  { opacity: 1; transform: translate(4px, 5px) rotate(14deg) scale(0.96, 1.05); }
            100% { opacity: 1; transform: translate(0, 0) rotate(0deg) scale(1, 1); }
          }

          /* --- 4 exact colored balls with distinct personalities --- */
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

        {/* Curved string-arrow swoosh ribbons behind the spinning letters */}
        <path
          d="M 418 -20 Q 320 40 250 110 T 208 148"
          className={`ribbon-c ${showLetters ? 'go' : ''}`}
        />
        <path
          d="M -60 198 Q 30 140 85 110 T 128 92"
          className={`ribbon-otop ${showLetters ? 'go' : ''}`}
        />
        <path
          d="M 438 228 Q 390 190 356 160 T 326 146"
          className={`ribbon-oend ${showLetters ? 'go' : ''}`}
        />

        <g className={`ex-all ${isLocked ? 'locked' : ''}`}>
          {/* During assembly: 7 INDIVIDUAL exact PDF letter parts whip & circle-spin in! */}
          {/* Once locked/settled, seamlessly keep exact PDF stacked `oo` (158) so the junction matches 1:1! */}
          <g className={`lp-i1 ${showLetters ? 'go' : ''}`}>
            <path d={byId[164].d} fill="#000000" fillRule="evenodd" />
          </g>
          <g className={`lp-l ${showLetters ? 'go' : ''}`}>
            <path d={byId[157].d} fill="#000000" fillRule="evenodd" />
          </g>

          {!isLocked ? (
            <>
              <g className={`lp-otop ${showLetters ? 'go' : ''}`}>
                <path d={oTop.d} fill="#000000" fillRule="evenodd" />
              </g>
              <g className={`lp-obot ${showLetters ? 'go' : ''}`}>
                <path d={oBot.d} fill="#000000" fillRule="evenodd" />
              </g>
            </>
          ) : (
            <path d={byId[158].d} fill="#000000" fillRule="evenodd" />
          )}

          <g className={`lp-eyes ${showLetters ? 'go' : ''}`}>
            <path d={byId[161].d} fill="#000000" />
            <path d={byId[162].d} fill="#000000" />
          </g>

          <g className={`lp-c ${showLetters ? 'go' : ''}`}>
            <path d={byId[163].d} fill="#000000" fillRule="evenodd" />
          </g>
          <g className={`lp-i2 ${showLetters ? 'go' : ''}`}>
            <path d={byId[165].d} fill="#000000" fillRule="evenodd" />
          </g>
          <g className={`lp-oend ${showLetters ? 'go' : ''}`}>
            <path d={byId[159].d} fill="#000000" fillRule="evenodd" />
          </g>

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
