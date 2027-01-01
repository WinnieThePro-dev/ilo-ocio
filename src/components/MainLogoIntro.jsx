import React, { useEffect, useRef, useState } from 'react';
import { EXACT_VECTORS } from '../data/exactVectors.js';
import { audioEngine } from '../audio/audioEngine.js';

/**
 * Showstopper animated assembly of Win Kim's EXACT `main logo` from ilo_ocio.pdf!
 *
 * Every single letter stem, stacked `oo`, `c`, `i`, `o`, eyes, and colored ball
 * uses the EXACT Adobe Illustrator vector paths extracted straight from the PDF:
 * - Upper-left group (`ilo`): `i` stem (164), `l` (157), stacked `oo` (158), eyes (161, 162)
 * - Lower-right group (`cio`): `c` (163), `i` stem (165), final `o` (159)
 * - The 4 colored balls enter one by one with distinct personalities:
 *     1. Orange (166, #F5831F) — HYPER zip & double-boing onto first `i`!
 *     2. Pink   (167, #EF477A) — GRACEFUL spinning swoop onto second `i`!
 *     3. Blue   (160, #4F66B0) — HEAVY drop + squash THUD into lower stacked `o`!
 *     4. Mint   (156, #7AC79B) — SHY nervous hops into final `o`!
 */
export function MainLogoIntro({ active, replayKey = 0, onAssembled }) {
  const [phase, setPhase] = useState('idle'); // idle | letters | balls | lock | settled
  const [showImpact, setShowImpact] = useState(false);
  const timersRef = useRef([]);

  const logo = EXACT_VECTORS.mainLogo;
  const byId = Object.fromEntries(logo.paths.map((p) => [p.id, p]));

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

    // Beat 1: Exact letter chunks slide & snap in
    schedule(() => {
      setPhase('letters');
      audioEngine.playSfx('letterSlide', 0.96);
    }, 60);
    schedule(() => audioEngine.playSfx('letterSlide', 1.08), 220);
    schedule(() => audioEngine.playSfx('letterSnap', 1.0), 340);
    schedule(() => audioEngine.playSfx('letterSnap', 1.12), 510);

    // Beat 2: 4 personality balls assemble into their exact PDF homes!
    schedule(() => {
      setPhase('balls');
      audioEngine.playSfx('ballOrange');
    }, 580);
    schedule(() => audioEngine.playSfx('ballPink'), 810);
    schedule(() => audioEngine.playSfx('ballBlue'), 1050);
    schedule(() => audioEngine.playSfx('ballMint'), 1300);

    // Beat 3: Lock-in! Impact ring + orchestral "ilo ocio" (일로 오시오)!
    schedule(() => {
      setPhase('lock');
      setShowImpact(true);
      audioEngine.playSfx('logoLockIn');
      audioEngine.playIntroOrchestra();
    }, 1740);

    schedule(() => setShowImpact(false), 2320);

    // Beat 4: Settled — gentle breathing + buttons pop in!
    schedule(() => {
      setPhase('settled');
      if (typeof onAssembled === 'function') onAssembled();
    }, 2400);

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
      {showImpact && <div className="impact-ring" aria-hidden="true" />}

      <svg
        viewBox={logo.viewBox}
        className="logo-svg"
        role="img"
        aria-label="ilo ocio"
      >
        <style>{`
          .ex-left {
            transform-origin: 95px 110px;
            opacity: 0;
            transform: translate(-120px, -45px) rotate(-12deg) scale(0.76);
            transition: transform 0.52s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.28s ease;
          }
          .ex-left.in {
            opacity: 1;
            transform: translate(0, 0) rotate(0deg) scale(1);
          }

          .ex-right {
            transform-origin: 265px 145px;
            opacity: 0;
            transform: translate(120px, 50px) rotate(10deg) scale(0.76);
            transition: transform 0.52s cubic-bezier(0.34, 1.56, 0.64, 1) 0.14s, opacity 0.28s ease 0.14s;
          }
          .ex-right.in {
            opacity: 1;
            transform: translate(0, 0) rotate(0deg) scale(1);
          }

          /* 1. ORANGE (dot of first i): Hyper zip + double boing! */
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

          /* 2. PINK (dot of second i): Graceful twirl swoop! */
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

          /* 3. BLUE (inside lower stacked o): Heavy drop + squash THUD! */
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

          /* 4. MINT (inside final o): Shy nervous hops, then pops snugly! */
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
            animation: exLock 0.42s cubic-bezier(0.34, 1.56, 0.64, 1);
          }
          @keyframes exLock {
            0%   { transform: scale(1); }
            35%  { transform: scale(1.07, 0.94); }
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
          {/* EXACT left chunk: i stem (164), l (157), stacked oo (158), cute upper-o eyes (161, 162) */}
          <g className={`ex-left ${showLetters ? 'in' : ''}`}>
            <path d={byId[164].d} fill="#000000" fillRule="evenodd" />
            <path d={byId[157].d} fill="#000000" fillRule="evenodd" />
            <path d={byId[158].d} fill="#000000" fillRule="evenodd" />
            <path d={byId[161].d} fill="#000000" />
            <path d={byId[162].d} fill="#000000" />
          </g>

          {/* EXACT right chunk: c (163), i stem (165), final o (159) */}
          <g className={`ex-right ${showLetters ? 'in' : ''}`}>
            <path d={byId[163].d} fill="#000000" fillRule="evenodd" />
            <path d={byId[165].d} fill="#000000" fillRule="evenodd" />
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

        {/* Subtle Spider-Verse comic impact lines on lock-in! */}
        {showImpact && (
          <g stroke="#000000" strokeWidth="3.8" strokeLinecap="round">
            <line x1="12" y1="18" x2="-10" y2="2" />
            <line x1="48" y1="10" x2="40" y2="-10" />
            <line x1="358" y1="92" x2="380" y2="78" />
            <line x1="370" y1="126" x2="394" y2="122" />
            <line x1="88" y1="184" x2="72" y2="202" />
            <line x1="210" y1="188" x2="216" y2="210" />
          </g>
        )}
      </svg>
    </div>
  );
}
