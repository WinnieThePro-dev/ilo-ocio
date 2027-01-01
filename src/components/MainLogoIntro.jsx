import React, { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../audio/audioEngine.js';

/**
 * Showstopper animated logo assembly for ilo ocio!
 *
 * Matches ilo_ocio.pdf "main logo" structure:
 * - Upper-left: `i` (dot is the HYPER Orange ball!), `l`, and stacked upper `o` (with mascot face!)
 * - Lower-right: stacked lower `o` (with Blue/Pink/Mint buddy energy!), `c`, `i`, `o`
 * - Each of the 4 colored balls enters with its own DISTINCT personality:
 *   1. Orange (#F5831F) — "The Hyper One": zips fast, overshoots, double-boings onto the `i`!
 *   2. Pink (#EF477A)   — "The Graceful Diva": silky arc swoop, spins, winks into place!
 *   3. Blue (#4F66B0)   — "The Heavy/Chill One": drops from the sky with heavy squash THUD!
 *   4. Mint (#7AC79B)   — "The Shy/Sneaky One": tiptoes in nervously, gets startled, pops snugly!
 */
export function MainLogoIntro({ active, replayKey = 0, onAssembled }) {
  const [phase, setPhase] = useState('idle'); // idle | letters | balls | lock | settled
  const [showImpact, setShowImpact] = useState(false);
  const [blinkBall, setBlinkBall] = useState(null);
  const timersRef = useRef([]);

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

    // Beat 1: Letter chunks slide & snap in
    schedule(() => {
      setPhase('letters');
      audioEngine.playSfx('letterSlide', 0.96);
    }, 60);

    schedule(() => {
      audioEngine.playSfx('letterSnap', 1.0);
    }, 340);

    schedule(() => {
      audioEngine.playSfx('letterSlide', 1.08);
    }, 240);

    schedule(() => {
      audioEngine.playSfx('letterSnap', 1.12);
    }, 520);

    // Beat 2: The 4 colored balls enter one by one with unique personalities!
    schedule(() => {
      setPhase('balls');
      audioEngine.playSfx('ballOrange');
    }, 600);

    schedule(() => {
      audioEngine.playSfx('ballPink');
    }, 840);

    schedule(() => {
      audioEngine.playSfx('ballBlue');
    }, 1090);

    schedule(() => {
      audioEngine.playSfx('ballMint');
    }, 1360);

    // Beat 3: Lock-in! Spider-Verse impact ring + orchestral "ilo ocio! (일로 오시오)"!
    schedule(() => {
      setPhase('lock');
      setShowImpact(true);
      audioEngine.playSfx('logoLockIn');
      audioEngine.playIntroOrchestra();
    }, 1780);

    schedule(() => {
      setShowImpact(false);
    }, 2400);

    // Beat 4: Settled — gentle idle breathing + buttons pop in!
    schedule(() => {
      setPhase('settled');
      if (typeof onAssembled === 'function') onAssembled();
    }, 2480);

    return () => {
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
    };
  }, [active, replayKey]);

  // Cute random blink loop once settled so the mascot balls feel alive!
  useEffect(() => {
    if (phase !== 'settled') return;
    const interval = setInterval(() => {
      const names = ['orange', 'pink', 'blue', 'mint', null];
      const pick = names[Math.floor(Math.random() * 4)];
      setBlinkBall(pick);
      setTimeout(() => setBlinkBall(null), 160);
    }, 2200);
    return () => clearInterval(interval);
  }, [phase]);

  const showLetters = phase !== 'idle';
  const showBalls = phase === 'balls' || phase === 'lock' || phase === 'settled';
  const isLocked = phase === 'lock' || phase === 'settled';

  return (
    <div className={`logo-stage ${phase === 'settled' ? 'logo-stage--settled' : ''}`}>
      {showImpact && <div className="impact-ring" aria-hidden="true" />}

      <svg
        viewBox="0 0 640 270"
        className="logo-svg"
        role="img"
        aria-label="ilo ocio"
      >
        <style>{`
          .logo-chunk-left {
            transform-origin: 215px 115px;
            opacity: 0;
            transform: translate(-180px, -60px) rotate(-14deg) scale(0.75);
            transition: transform 0.56s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.3s ease;
          }
          .logo-chunk-left.in {
            opacity: 1;
            transform: translate(0, 0) rotate(0deg) scale(1);
          }

          .logo-chunk-right {
            transform-origin: 390px 175px;
            opacity: 0;
            transform: translate(190px, 70px) rotate(12deg) scale(0.75);
            transition: transform 0.56s cubic-bezier(0.34, 1.56, 0.64, 1) 0.16s, opacity 0.3s ease 0.16s;
          }
          .logo-chunk-right.in {
            opacity: 1;
            transform: translate(0, 0) rotate(0deg) scale(1);
          }

          /* 1. ORANGE: The Hyper One (fast zip, overshoot bounce!) */
          .ball-orange {
            transform-origin: 158px 46px;
            opacity: 0;
            transform: translate(-260px, 40px) scale(0.6) rotate(-40deg);
          }
          .ball-orange.go {
            animation: orangeHyper 0.62s cubic-bezier(0.34, 1.75, 0.64, 1) forwards;
          }
          @keyframes orangeHyper {
            0%   { opacity: 0; transform: translate(-260px, 40px) scale(1.25, 0.65) rotate(-35deg); }
            45%  { opacity: 1; transform: translate(26px, -28px) scale(0.88, 1.18) rotate(14deg); }
            68%  { opacity: 1; transform: translate(-8px, 12px) scale(1.16, 0.84) rotate(-8deg); }
            84%  { opacity: 1; transform: translate(3px, -6px) scale(0.95, 1.05) rotate(4deg); }
            100% { opacity: 1; transform: translate(0, 0) scale(1, 1) rotate(0deg); }
          }

          /* 2. PINK: The Graceful Diva (swoopy arc twirl + wink!) */
          .ball-pink {
            transform-origin: 274px 102px;
            opacity: 0;
          }
          .ball-pink.go {
            animation: pinkGraceful 0.72s cubic-bezier(0.22, 1, 0.36, 1) 0.22s forwards;
          }
          @keyframes pinkGraceful {
            0%   { opacity: 0; transform: translate(-80px, -190px) rotate(-200deg) scale(0.4); }
            55%  { opacity: 1; transform: translate(12px, -18px) rotate(18deg) scale(1.12); }
            78%  { opacity: 1; transform: translate(-4px, 6px) rotate(-6deg) scale(0.96); }
            100% { opacity: 1; transform: translate(0, 0) rotate(0deg) scale(1); }
          }

          /* 3. BLUE: The Heavy/Chill One (big drop + chunky squash THUD!) */
          .ball-blue {
            transform-origin: 312px 176px;
            opacity: 0;
          }
          .ball-blue.go {
            animation: blueHeavyDrop 0.68s ease-out 0.48s forwards;
          }
          @keyframes blueHeavyDrop {
            0%   { opacity: 0; transform: translate(0, -230px) scale(0.82, 1.22); }
            42%  { opacity: 1; transform: translate(0, 14px) scale(1.32, 0.68); }
            64%  { opacity: 1; transform: translate(0, -16px) scale(0.9, 1.12); }
            82%  { opacity: 1; transform: translate(0, 5px) scale(1.08, 0.92); }
            100% { opacity: 1; transform: translate(0, 0) scale(1, 1); }
          }

          /* 4. MINT: The Shy/Sneaky One (tiny nervous hops from bottom, then pops in!) */
          .ball-mint {
            transform-origin: 459px 112px;
            opacity: 0;
          }
          .ball-mint.go {
            animation: mintShy 0.78s ease-in-out 0.72s forwards;
          }
          @keyframes mintShy {
            0%   { opacity: 0; transform: translate(120px, 140px) scale(0.5); }
            22%  { opacity: 1; transform: translate(82px, 108px) scale(0.95); }
            36%  { opacity: 1; transform: translate(62px, 122px) scale(1.06, 0.92); }
            52%  { opacity: 1; transform: translate(34px, 84px) scale(0.92, 1.08); }
            68%  { opacity: 1; transform: translate(10px, 28px) scale(1.1, 0.9); }
            86%  { opacity: 1; transform: translate(-4px, -10px) scale(0.96, 1.04); }
            100% { opacity: 1; transform: translate(0, 0) scale(1, 1); }
          }

          /* Whole logo lock-in pop! */
          .logo-all {
            transform-origin: 320px 135px;
          }
          .logo-all.locked {
            animation: logoPunch 0.44s cubic-bezier(0.34, 1.56, 0.64, 1);
          }
          @keyframes logoPunch {
            0%   { transform: scale(1); }
            35%  { transform: scale(1.08, 0.94); }
            70%  { transform: scale(0.97, 1.03); }
            100% { transform: scale(1); }
          }

          /* Cute idle personality bobs when settled */
          .settled-bob-1 { animation: miniBob 2.4s ease-in-out infinite; transform-origin: 158px 46px; }
          .settled-bob-2 { animation: miniBob 3.1s ease-in-out 0.4s infinite; transform-origin: 274px 102px; }
          .settled-bob-3 { animation: miniBob 3.5s ease-in-out 0.9s infinite; transform-origin: 312px 176px; }
          .settled-bob-4 { animation: miniBob 2.8s ease-in-out 1.2s infinite; transform-origin: 459px 112px; }
          @keyframes miniBob {
            0%, 100% { transform: translateY(0); }
            50%      { transform: translateY(-4px); }
          }
        `}</style>

        <g className={`logo-all ${isLocked ? 'locked' : ''}`}>
          {/* === Upper-left Logo Part: "i l o" === */}
          <g className={`logo-chunk-left ${showLetters ? 'in' : ''}`}>
            {/* Stem of "i" (dot is the hyper Orange ball!) */}
            <rect x="142" y="76" width="32" height="72" rx="16" fill="#000000" />
            {/* "l" */}
            <rect x="188" y="34" width="32" height="114" rx="16" fill="#000000" />
            {/* Upper "o" ring (stacked playfully over the lower "o" of ocio!) */}
            <circle cx="274" cy="102" r="46" fill="#000000" />
            <circle cx="274" cy="102" r="26" fill="#FFFFFF" />
          </g>

          {/* === Lower-right Logo Part: "o c i o" === */}
          <g className={`logo-chunk-right ${showLetters ? 'in' : ''}`}>
            {/* Lower stacked "o" (overlaps/links with upper "o" like the PDF's figure-8!) */}
            <circle cx="312" cy="176" r="48" fill="#000000" />
            <circle cx="312" cy="176" r="27" fill="#FFFFFF" />

            {/* "c" */}
            <path
              d="M428 152 A38 38 0 1 0 428 202"
              fill="none"
              stroke="#000000"
              strokeWidth="29"
              strokeLinecap="round"
            />

            {/* Stem of "i" (dot is the shy Mint ball!) */}
            <rect x="444" y="142" width="30" height="72" rx="15" fill="#000000" />

            {/* Final "o" */}
            <circle cx="526" cy="176" r="40" fill="#000000" />
            <circle cx="526" cy="176" r="19" fill="#FFFFFF" />
          </g>

          {/* === The 4 Personality Balls! === */}

          {/* 1. Orange Ball — Hyper dot on first "i"! */}
          <g className={phase === 'settled' ? 'settled-bob-1' : ''}>
            <g className={`ball-orange ${showBalls ? 'go' : ''}`}>
              <circle cx="158" cy="46" r="23" fill="#F5831F" stroke="#000000" strokeWidth="5.5" />
              {blinkBall === 'orange' ? (
                <>
                  <line x1="149" y1="47" x2="155" y2="45" stroke="#000" strokeWidth="3.5" strokeLinecap="round" />
                  <line x1="160" y1="45" x2="166" y2="43" stroke="#000" strokeWidth="3.5" strokeLinecap="round" />
                </>
              ) : (
                <g transform="rotate(-12 158 46)">
                  <ellipse cx="152.5" cy="46.5" rx="3" ry="4.4" fill="#000000" />
                  <ellipse cx="163" cy="45" rx="3" ry="4.4" fill="#000000" />
                </g>
              )}
            </g>
          </g>

          {/* 2. Pink Ball — Graceful diva tucked snugly inside upper "o"! */}
          <g className={phase === 'settled' ? 'settled-bob-2' : ''}>
            <g className={`ball-pink ${showBalls ? 'go' : ''}`}>
              <circle cx="274" cy="102" r="22.5" fill="#EF477A" stroke="#000000" strokeWidth="4.5" />
              {blinkBall === 'pink' ? (
                <>
                  <line x1="265" y1="103" x2="271" y2="101" stroke="#000" strokeWidth="3.5" strokeLinecap="round" />
                  <line x1="276" y1="101" x2="282" y2="99" stroke="#000" strokeWidth="3.5" strokeLinecap="round" />
                </>
              ) : (
                <g transform="rotate(-8 274 102)">
                  <ellipse cx="268.5" cy="102.5" rx="2.9" ry="4.2" fill="#000000" />
                  <ellipse cx="279" cy="101" rx="2.9" ry="4.2" fill="#000000" />
                </g>
              )}
            </g>
          </g>

          {/* 3. Blue Ball — Heavy/Chill buddy inside lower stacked "o"! */}
          <g className={phase === 'settled' ? 'settled-bob-3' : ''}>
            <g className={`ball-blue ${showBalls ? 'go' : ''}`}>
              <circle cx="312" cy="176" r="23.5" fill="#4F66B0" stroke="#000000" strokeWidth="4.5" />
              {blinkBall === 'blue' ? (
                <>
                  <line x1="303" y1="177" x2="309" y2="175" stroke="#000" strokeWidth="3.5" strokeLinecap="round" />
                  <line x1="314" y1="175" x2="320" y2="173" stroke="#000" strokeWidth="3.5" strokeLinecap="round" />
                </>
              ) : (
                <g transform="rotate(-14 312 176)">
                  <ellipse cx="306.5" cy="176.5" rx="3" ry="4.4" fill="#000000" />
                  <ellipse cx="317" cy="175" rx="3" ry="4.4" fill="#000000" />
                </g>
              )}
            </g>
          </g>

          {/* 4. Mint Ball — Shy buddy peeking playfully above second "i"! */}
          <g className={phase === 'settled' ? 'settled-bob-4' : ''}>
            <g className={`ball-mint ${showBalls ? 'go' : ''}`}>
              <circle cx="459" cy="112" r="21" fill="#7AC79B" stroke="#000000" strokeWidth="5" />
              {blinkBall === 'mint' ? (
                <>
                  <line x1="451" y1="113" x2="456" y2="111" stroke="#000" strokeWidth="3.2" strokeLinecap="round" />
                  <line x1="461" y1="111" x2="466" y2="109" stroke="#000" strokeWidth="3.2" strokeLinecap="round" />
                </>
              ) : (
                <g transform="rotate(-10 459 112)">
                  <ellipse cx="454" cy="112.5" rx="2.7" ry="4" fill="#000000" />
                  <ellipse cx="463.5" cy="111" rx="2.7" ry="4" fill="#000000" />
                </g>
              )}
            </g>
          </g>
        </g>

        {/* Subtle Spider-Verse accent spark lines that flash on lock-in! */}
        {showImpact && (
          <g stroke="#000000" strokeWidth="5" strokeLinecap="round">
            <line x1="112" y1="36" x2="88" y2="18" />
            <line x1="126" y1="18" x2="114" y2="-4" />
            <line x1="546" y1="112" x2="572" y2="94" />
            <line x1="564" y1="142" x2="594" y2="136" />
            <line x1="210" y1="224" x2="190" y2="246" />
            <line x1="406" y1="240" x2="416" y2="264" />
          </g>
        )}
      </svg>
    </div>
  );
}
