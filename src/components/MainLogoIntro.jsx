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

// Studio-tuned After Effects speed-graph curves
const AE_WHIP = cubicBezier(0.72, 0.0, 0.14, 1.0); // Fast silky whip-glide, zero wobble
const AE_SILK = cubicBezier(0.22, 1.0, 0.36, 1.0); // Smooth expo deceleration
const AE_POP = cubicBezier(0.18, 1.24, 0.32, 1.0); // Crisp single tactile cushion

// Upper 'o' matching the exact stacked `oo` (id=158) top ring geometry:
// center (127.81, 84.98), outer rx=36.28 ry=33.53, inner hole rx=19.78 ry=19.20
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
 * Showstopper all-directions, ZERO-mask, ZERO-fade logo intro with:
 * - Raw exact PDF paths (zero clipping on `c` ever!) flying in from ALL 8 off-screen directions.
 * - Both stacked `o`s flying in SEPARATELY from opposite corners (top-left & bottom-left) and fusing into exact `oo` (158)!
 * - 4 distinct colored ball personalities:
 *     Orange: Hyper bouncer (3 parabolic hops + subtle squash)
 *     Pink:   Graceful figure-skating S-curve dancer
 *     Blue:   Heavy chill gravity drop + chunky squash + logo-stage micro-jolt!
 *     Mint:   Shy/sneaky tiptoer (glides in, pauses & peeks, 2 tiny hops, zips home!)
 * - Real-time Web Audio beat-bounce once settled (synced to actual kick/bass beats of Party Lobby.mp3!).
 */
export function MainLogoIntro({ active, replayKey = 0, onAssembled }) {
  const [phase, setPhase] = useState('idle'); // idle | animating | settled
  const timersRef = useRef([]);
  const rafRef = useRef(null);

  // Intro refs
  const stageRef = useRef(null);
  const i1Ref = useRef(null);
  const lRef = useRef(null);
  const oTopRef = useRef(null);
  const oBotRef = useRef(null);
  const ooFusedRef = useRef(null);
  const cRef = useRef(null);
  const i2Ref = useRef(null);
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

    // Tightly synced SFX choreography
    schedule(() => audioEngine.playSfx('letterArrow', 0.92), 30);    // i1 left
    schedule(() => audioEngine.playSfx('letterArrow', 1.04), 95);    // l top
    schedule(() => audioEngine.playSfx('letterSpin', 0.95), 160);    // oTop top-left
    schedule(() => audioEngine.playSfx('letterSpin', 1.06), 240);    // oBot bottom-left
    schedule(() => audioEngine.playSfx('letterArrow', 1.24), 310);   // c top-right spin
    schedule(() => audioEngine.playSfx('letterArrow', 1.12), 410);   // i2 bottom
    schedule(() => audioEngine.playSfx('letterSpin', 1.18), 480);    // oEnd right
    schedule(() => audioEngine.playSfx('letterSnap', 1.06), 740);    // stacked oo fuse!

    schedule(() => audioEngine.playSfx('ballOrange'), 880);
    schedule(() => audioEngine.playSfx('ballPink'), 1060);
    schedule(() => audioEngine.playSfx('ballBlue'), 1240);
    schedule(() => audioEngine.playSfx('ballMint'), 1460);

    schedule(() => audioEngine.playSfx('introFanfare'), 2080);

    schedule(() => {
      setPhase('settled');
      if (typeof onAssembled === 'function') onAssembled();
    }, 2320);

    const startTime = performance.now();

    const frame = (now) => {
      const elapsed = now - startTime;

      // Stage camera: subtle macro settle + heavy Blue-ball landing micro-jolt at 1500ms + beat pulse at 2080ms
      if (stageRef.current) {
        const camE = AE_SILK(clamp01(elapsed / 1900));
        let scale = 1.05 - 0.05 * camE;
        let dy = 0;

        // Blue heavy thud impact micro-jolt (1500 -> 1660ms)
        if (elapsed >= 1500 && elapsed <= 1660) {
          const j = (elapsed - 1500) / 160;
          dy += 4.2 * Math.sin(j * Math.PI) * (1 - j * 0.4);
        }

        // Subtle fanfare lock-in pulse (2080 -> 2300ms)
        if (elapsed >= 2080 && elapsed <= 2300) {
          const p = (elapsed - 2080) / 220;
          scale *= 1 + 0.032 * Math.sin(p * Math.PI);
        }

        stageRef.current.setAttribute(
          'transform',
          `translate(${LOGO_CX}, ${(LOGO_CY + dy).toFixed(2)}) scale(${scale.toFixed(4)}) translate(${-LOGO_CX}, ${-LOGO_CY})`
        );
      }

      // --- ACT 1: Letters fly in from ALL directions (zero mask, zero opacity fade!) ---
      // 1. i1 (far left, 0 -> 460ms)
      if (i1Ref.current) {
        const e = AE_WHIP(clamp01((elapsed - 0) / 460));
        const dx = -540 * (1 - e);
        const dy = -40 * (1 - e);
        const rot = -18 * (1 - e);
        i1Ref.current.setAttribute(
          'transform',
          `translate(${dx.toFixed(2)}, ${dy.toFixed(2)}) rotate(${rot.toFixed(2)} ${byId[164].cx} ${byId[164].cy})`
        );
      }

      // 2. l (top, 70 -> 520ms)
      if (lRef.current) {
        const e = AE_WHIP(clamp01((elapsed - 70) / 450));
        const dx = -24 * (1 - e);
        const dy = -460 * (1 - e);
        const rot = 8 * (1 - e);
        lRef.current.setAttribute(
          'transform',
          `translate(${dx.toFixed(2)}, ${dy.toFixed(2)}) rotate(${rot.toFixed(2)} ${byId[157].cx} ${byId[157].cy})`
        );
      }

      // 3 & 4. Separate stacked `o`s fly in from opposite left corners and kiss at 740ms!
      const ooFused = elapsed >= 740;
      if (oTopRef.current) {
        if (ooFused) {
          oTopRef.current.setAttribute('display', 'none');
        } else {
          oTopRef.current.removeAttribute('display');
          const e = AE_WHIP(clamp01((elapsed - 140) / 500));
          const dx = -440 * (1 - e);
          const dy = -380 * (1 - e);
          const rot = -270 * (1 - e);
          oTopRef.current.setAttribute(
            'transform',
            `translate(${dx.toFixed(2)}, ${dy.toFixed(2)}) rotate(${rot.toFixed(2)} 127.81 84.98)`
          );
        }
      }
      if (oBotRef.current) {
        if (ooFused) {
          oBotRef.current.setAttribute('display', 'none');
        } else {
          oBotRef.current.removeAttribute('display');
          const e = AE_WHIP(clamp01((elapsed - 220) / 500));
          const dx = -360 * (1 - e);
          const dy = 420 * (1 - e);
          const rot = 270 * (1 - e);
          oBotRef.current.setAttribute(
            'transform',
            `translate(${dx.toFixed(2)}, ${dy.toFixed(2)}) rotate(${rot.toFixed(2)} 127.81 146.09)`
          );
        }
      }
      if (ooFusedRef.current) {
        if (ooFused) ooFusedRef.current.removeAttribute('display');
        else ooFusedRef.current.setAttribute('display', 'none');
      }

      // 5. Raw unclipped `c` (top-right spin sweep, 290 -> 830ms)
      if (cRef.current) {
        const e = AE_WHIP(clamp01((elapsed - 290) / 540));
        const dx = 540 * (1 - e);
        const dy = -340 * (1 - e);
        const rot = -360 * (1 - e);
        cRef.current.setAttribute(
          'transform',
          `translate(${dx.toFixed(2)}, ${dy.toFixed(2)}) rotate(${rot.toFixed(2)} ${byId[163].cx} ${byId[163].cy})`
        );
      }

      // 6. i2 (bottom launch, 390 -> 820ms)
      if (i2Ref.current) {
        const e = AE_WHIP(clamp01((elapsed - 390) / 430));
        const dx = 40 * (1 - e);
        const dy = 440 * (1 - e);
        const rot = 14 * (1 - e);
        i2Ref.current.setAttribute(
          'transform',
          `translate(${dx.toFixed(2)}, ${dy.toFixed(2)}) rotate(${rot.toFixed(2)} ${byId[165].cx} ${byId[165].cy})`
        );
      }

      // 7. oEnd (far right roll-in, 460 -> 940ms)
      if (oEndRef.current) {
        const e = AE_WHIP(clamp01((elapsed - 460) / 480));
        const dx = 540 * (1 - e);
        const dy = 180 * (1 - e);
        const rot = -300 * (1 - e);
        oEndRef.current.setAttribute(
          'transform',
          `translate(${dx.toFixed(2)}, ${dy.toFixed(2)}) rotate(${rot.toFixed(2)} ${byId[159].cx} ${byId[159].cy})`
        );
      }

      // Upper o eyes: pop scale(0 -> 1) + one crisp blink
      if (eyesRef.current) {
        const popE = AE_POP(clamp01((elapsed - 650) / 190));
        let scaleY = popE;
        if (elapsed >= 860 && elapsed <= 1000) {
          const b = (elapsed - 860) / 140;
          scaleY = b < 0.5 ? 1 - (b / 0.5) * 0.92 : 0.08 + ((b - 0.5) / 0.5) * 0.92;
        }
        eyesRef.current.setAttribute(
          'transform',
          `translate(131, 88) scale(${Math.max(0, popE).toFixed(4)}, ${Math.max(0, scaleY).toFixed(4)}) translate(-131, -88)`
        );
      }

      // --- ACT 2: 4 DISTINCT colored ball personalities (ZERO fade!) ---
      // 1. Orange (166, 860 -> 1360ms): HYPER BOUNCER — 3 parabolic diminishing hops + squash!
      if (orangeRef.current) {
        const cx = byId[166].cx;
        const cy = byId[166].cy;
        const u = clamp01((elapsed - 860) / 500);
        const x = -440 * (1 - AE_SILK(u));
        let y = 0;
        let sx = 1;
        let sy = 1;
        if (elapsed < 860) {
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

      // 2. Pink (167, 1040 -> 1560ms): GRACEFUL DANCER — smooth S-curve figure-skating descent
      if (pinkRef.current) {
        const cx = byId[167].cx;
        const cy = byId[167].cy;
        const u = clamp01((elapsed - 1040) / 520);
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

      // 3. Blue (160, 1220 -> 1720ms): HEAVY CHILL THUD — gravity drop (t^2) + chunky squash settle
      if (blueRef.current) {
        const cx = byId[160].cx;
        const cy = byId[160].cy;
        let y = 0;
        let sx = 1;
        let sy = 1;
        if (elapsed < 1220) {
          y = -480;
        } else if (elapsed < 1500) {
          const g = (elapsed - 1220) / 280;
          y = -480 * (1 - g * g);
          // Slight vertical stretch while falling fast
          sx = 1 - 0.08 * g;
          sy = 1 + 0.1 * g;
        } else if (elapsed < 1720) {
          const s = clamp01((elapsed - 1500) / 220);
          const impact = Math.pow(1 - s, 2) * Math.cos(s * Math.PI * 1.2);
          sx = 1 + 0.22 * impact;
          sy = 1 - 0.20 * impact;
        }
        blueRef.current.setAttribute(
          'transform',
          `translate(${cx}, ${(cy + y).toFixed(2)}) scale(${sx.toFixed(3)}, ${sy.toFixed(3)}) translate(${-cx}, ${-cy})`
        );
      }

      // 4. Mint (156, 1440 -> 2060ms): SHY/SNEAKY TIPTOER — glide, pause/peek, 2 tiny hops, zip home!
      if (mintRef.current) {
        const cx = byId[156].cx;
        const cy = byId[156].cy;
        let x = 480;
        let y = 0;
        let sx = 1;
        let sy = 1;
        if (elapsed >= 1440 && elapsed < 1640) {
          const u = (elapsed - 1440) / 200;
          x = 480 + (96 - 480) * AE_SILK(u);
        } else if (elapsed >= 1640 && elapsed < 1770) {
          // Pause & cheeky shy peek!
          const p = (elapsed - 1640) / 130;
          x = 96;
          y = -6 * Math.sin(p * Math.PI);
          sx = 1 - 0.06 * Math.sin(p * Math.PI);
          sy = 1 + 0.06 * Math.sin(p * Math.PI);
        } else if (elapsed >= 1770 && elapsed < 1870) {
          const h = (elapsed - 1770) / 100;
          x = 96 + (54 - 96) * h;
          y = -20 * (4 * h * (1 - h));
        } else if (elapsed >= 1870 && elapsed < 1970) {
          const h = (elapsed - 1870) / 100;
          x = 54 + (18 - 54) * h;
          y = -14 * (4 * h * (1 - h));
        } else if (elapsed >= 1970 && elapsed < 2060) {
          const z = AE_POP((elapsed - 1970) / 90);
          x = 18 * (1 - z);
        } else if (elapsed >= 2060) {
          x = 0;
        }
        mintRef.current.setAttribute(
          'transform',
          `translate(${(cx + x).toFixed(2)}, ${(cy + y).toFixed(2)}) scale(${sx.toFixed(3)}, ${sy.toFixed(3)}) translate(${-cx}, ${-cy})`
        );
      }

      // --- ACT 3: Zero-fade trim-path perimeter accent bursts (2060 -> 2310ms) ---
      for (let i = 0; i < BURST_LINES.length; i++) {
        const el = burstRefs.current[i];
        if (!el) continue;
        const len = BURST_LINES[i].len;
        if (elapsed < 2060 || elapsed > 2310) {
          el.setAttribute('stroke-dashoffset', len.toFixed(2));
        } else {
          const u = (elapsed - 2060) / 250;
          const offset = u <= 0.5 ? len * (1 - AE_SILK(u * 2)) : -len * AE_WHIP((u - 0.5) * 2);
          el.setAttribute('stroke-dashoffset', offset.toFixed(2));
        }
      }

      if (elapsed < 2320) {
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

  // Real-time Web Audio beat-bounce once the Home logo settles!
  useEffect(() => {
    if (phase !== 'settled') return;
    let rafId = null;
    let last = performance.now();

    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - last) / 1000));
      last = now;
      const { pulse } = audioEngine.sampleBeat(dt);

      if (beatLogoRef.current) {
        const sx = 1 + 0.042 * pulse;
        const sy = 1 + 0.055 * pulse;
        const dy = -5.5 * pulse;
        beatLogoRef.current.setAttribute(
          'transform',
          `translate(${LOGO_CX}, ${(LOGO_CY + dy).toFixed(2)}) scale(${sx.toFixed(4)}, ${sy.toFixed(4)}) translate(${-LOGO_CX}, ${-LOGO_CY})`
        );
      }

      // Slight staggered bounce on the 4 hero balls for extra life!
      const ballWeights = [1.0, 0.85, 0.92, 0.88];
      for (let i = 0; i < 4; i++) {
        const bEl = beatBallRefs.current[i];
        if (!bEl) continue;
        const by = -4.5 * pulse * ballWeights[i];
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
          /* Pure raw exact PDF vectors bouncing live to the beat of Party Lobby.mp3! */
          <g ref={beatLogoRef}>
            <path d={byId[164].d} fill="#000000" fillRule="evenodd" />
            <path d={byId[157].d} fill="#000000" fillRule="evenodd" />
            <path d={byId[158].d} fill="#000000" fillRule="evenodd" />
            <path d={byId[161].d} fill="#000000" />
            <path d={byId[162].d} fill="#000000" />
            <path d={byId[163].d} fill="#000000" fillRule="evenodd" />
            <path d={byId[165].d} fill="#000000" fillRule="evenodd" />
            <path d={byId[159].d} fill="#000000" fillRule="evenodd" />
            <g ref={(el) => (beatBallRefs.current[0] = el)}><path d={byId[166].d} fill="#F5831F" /></g>
            <g ref={(el) => (beatBallRefs.current[1] = el)}><path d={byId[167].d} fill="#EF477A" /></g>
            <g ref={(el) => (beatBallRefs.current[2] = el)}><path d={byId[160].d} fill="#4F66B0" /></g>
            <g ref={(el) => (beatBallRefs.current[3] = el)}><path d={byId[156].d} fill="#7AC79B" /></g>
          </g>
        ) : !isIdle ? (
          /* All-directions raw-vector intro: separate `o`s, unclipped `c`, 4 ball personalities, ZERO fade! */
          <g ref={stageRef}>
            <path ref={i1Ref} d={byId[164].d} fill="#000000" fillRule="evenodd" transform="translate(-540, -40)" />
            <path ref={lRef} d={byId[157].d} fill="#000000" fillRule="evenodd" transform="translate(-24, -460)" />

            {/* Separate stacked `o`s fly in from opposite corners, then fuse cleanly into exact PDF 158! */}
            <path ref={oTopRef} d={TOP_O_EXACT_D} fill="#000000" fillRule="evenodd" transform="translate(-440, -380)" />
            <path ref={oBotRef} d={oBotExact.d} fill="#000000" fillRule="evenodd" transform="translate(-360, 420)" />
            <path ref={ooFusedRef} d={byId[158].d} fill="#000000" fillRule="evenodd" display="none" />

            <g ref={eyesRef} transform="translate(131, 88) scale(0, 0) translate(-131, -88)">
              <path d={byId[161].d} fill="#000000" />
              <path d={byId[162].d} fill="#000000" />
            </g>

            {/* Raw unclipped `c` sweeping in from top-right! */}
            <path ref={cRef} d={byId[163].d} fill="#000000" fillRule="evenodd" transform="translate(540, -340)" />
            <path ref={i2Ref} d={byId[165].d} fill="#000000" fillRule="evenodd" transform="translate(40, 440)" />
            <path ref={oEndRef} d={byId[159].d} fill="#000000" fillRule="evenodd" transform="translate(540, 180)" />

            <path ref={orangeRef} d={byId[166].d} fill="#F5831F" transform="translate(-440, -200)" />
            <path ref={pinkRef} d={byId[167].d} fill="#EF477A" transform="translate(420, -280)" />
            <path ref={blueRef} d={byId[160].d} fill="#4F66B0" transform="translate(0, -480)" />
            <path ref={mintRef} d={byId[156].d} fill="#7AC79B" transform="translate(480, 0)" />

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
