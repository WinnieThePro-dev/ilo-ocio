import React, { useEffect, useRef } from 'react';

// Uniform stroke thickness (11.5px on 100×100 viewBox) across ALL floating symbols!
// All symbols draw solid #000 inside ONE shared .bg-symbols-layer (half-res scaled 2x + opacity + soft blur),
// so even crossing shapes NEVER darken where they overlap and GPU load stays feather-light!
const STROKE = 11.5;

// 10 massive, slow, peacefully bouncing symbols (half-res sizes -> rendered 2x larger on screen: 240px–660px!)
const FLOATING_ITEMS = [
  { kind: 'num', val: '6', fx: 0.08, fy: 0.14, size: 'clamp(145px, 19.5vw, 330px)', vx: 7.2,  vy: 5.1,  r0: -18, omega: 1.1 },
  { kind: 'num', val: '5', fx: 0.72, fy: 0.10, size: 'clamp(145px, 19.5vw, 325px)', vx: -6.4, vy: 5.8,  r0: -16, omega: -0.9 },
  { kind: 'mascot',        fx: 0.14, fy: 0.56, size: 'clamp(150px, 20vw, 330px)',   vx: 6.1,  vy: -4.9, r0: -12, omega: 0.8 },
  { kind: 'crown',         fx: 0.42, fy: 0.24, size: 'clamp(120px, 16vw, 265px)',   vx: 8.1,  vy: 4.4,  r0: -14, omega: 1.3 },
  { kind: 'music',         fx: 0.88, fy: 0.34, size: 'clamp(122px, 16vw, 270px)',   vx: -7.5, vy: 4.6,  r0: 14,  omega: -1.2 },

  { kind: 'num', val: '2', fx: 0.46, fy: 0.62, size: 'clamp(145px, 19vw, 320px)',   vx: -5.8, vy: -5.2, r0: -16, omega: 0.7 },
  { kind: 'refresh',       fx: 0.86, fy: 0.72, size: 'clamp(148px, 19.5vw, 326px)', vx: -6.8, vy: -4.7, r0: -12, omega: 1.4 },
  { kind: 'num', val: '1', fx: 0.04, fy: 0.88, size: 'clamp(146px, 19.5vw, 328px)', vx: 7.4,  vy: -5.6, r0: -20, omega: -1.0 },
  { kind: 'num', val: '8', fx: 0.62, fy: 0.90, size: 'clamp(146px, 19.5vw, 328px)', vx: -5.9, vy: -6.2, r0: 16,  omega: 0.9 },
  { kind: 'pencil',        fx: 0.92, fy: 0.92, size: 'clamp(124px, 16vw, 270px)',   vx: -8.0, vy: -5.1, r0: -22, omega: -1.3 },
];

// Small crisp colored confetti dots matching the 4 hero colors (PDF Panel 2) — spread widely, slow drift + gentle fade in/out!
const CONFETTI_DOTS = [
  { color: '#F5831F', top: '6%',  left: '6%',  size: 14, dur: 64, delay: -8,  fadeDur: 11, fadeDelay: -2,  ax: '11vw',  ay: '9vh',   bx: '-8vw',  by: '12vh' },
  { color: '#EF477A', top: '14%', left: '24%', size: 12, dur: 74, delay: -24, fadeDur: 14, fadeDelay: -6,  ax: '-10vw', ay: '11vh',  bx: '10vw',  by: '-8vh' },
  { color: '#4F66B0', top: '8%',  left: '49%', size: 15, dur: 78, delay: -18, fadeDur: 12, fadeDelay: -9,  ax: '12vw',  ay: '12vh',  bx: '-11vw', by: '9vh' },
  { color: '#7AC79B', top: '9%',  left: '74%', size: 13, dur: 86, delay: -40, fadeDur: 16, fadeDelay: -4,  ax: '-12vw', ay: '11vh',  bx: '11vw',  by: '8vh' },
  { color: '#F5831F', top: '12%', left: '93%', size: 13, dur: 68, delay: -14, fadeDur: 10, fadeDelay: -7,  ax: '-11vw', ay: '10vh',  bx: '-6vw',  by: '14vh' },

  { color: '#4F66B0', top: '34%', left: '5%',  size: 16, dur: 68, delay: -16, fadeDur: 15, fadeDelay: -11, ax: '13vw',  ay: '-9vh',  bx: '7vw',   by: '12vh' },
  { color: '#7AC79B', top: '38%', left: '36%', size: 12, dur: 82, delay: -32, fadeDur: 13, fadeDelay: -3,  ax: '10vw',  ay: '-11vh', bx: '-12vw', by: '9vh' },
  { color: '#F5831F', top: '44%', left: '62%', size: 15, dur: 58, delay: -12, fadeDur: 11, fadeDelay: -8,  ax: '-12vw', ay: '-10vh', bx: '10vw',  by: '10vh' },
  { color: '#EF477A', top: '40%', left: '92%', size: 14, dur: 72, delay: -28, fadeDur: 17, fadeDelay: -5,  ax: '-12vw', ay: '9vh',   bx: '-8vw',  by: '-11vh' },

  { color: '#7AC79B', top: '63%', left: '12%', size: 14, dur: 82, delay: -36, fadeDur: 12, fadeDelay: -10, ax: '13vw',  ay: '-12vh', bx: '-9vw',  by: '-8vh' },
  { color: '#EF477A', top: '68%', left: '42%', size: 11, dur: 70, delay: -22, fadeDur: 15, fadeDelay: -1,  ax: '-10vw', ay: '-11vh', bx: '12vw',  by: '8vh' },
  { color: '#4F66B0', top: '64%', left: '78%', size: 16, dur: 76, delay: -30, fadeDur: 14, fadeDelay: -12, ax: '-13vw', ay: '-10vh', bx: '9vw',   by: '-12vh' },
  { color: '#F5831F', top: '72%', left: '94%', size: 12, dur: 66, delay: -19, fadeDur: 9,  fadeDelay: -4,  ax: '-11vw', ay: '-9vh',  bx: '-6vw',  by: '10vh' },

  { color: '#EF477A', top: '89%', left: '8%',  size: 13, dur: 62, delay: -20, fadeDur: 13, fadeDelay: -7,  ax: '12vw',  ay: '-11vh', bx: '6vw',   by: '-14vh' },
  { color: '#F5831F', top: '91%', left: '34%', size: 14, dur: 66, delay: -32, fadeDur: 16, fadeDelay: -13, ax: '13vw',  ay: '-11vh', bx: '-11vw', by: '-8vh' },
  { color: '#7AC79B', top: '90%', left: '66%', size: 13, dur: 79, delay: -44, fadeDur: 11, fadeDelay: -6,  ax: '-11vw', ay: '-12vh', bx: '11vw',  by: '-9vh' },
];

function SymbolGlyph({ item }) {
  switch (item.kind) {
    case 'num':
      return (
        <svg viewBox="0 0 100 100" fill="none">
          <text
            x="50"
            y="80"
            textAnchor="middle"
            fill="#000000"
            style={{
              fontFamily: "var(--font-num), 'HeadLineA', 'Black Han Sans', sans-serif",
              fontSize: '96px',
              fontWeight: 400,
            }}
          >
            {item.val}
          </text>
        </svg>
      );
    case 'mascot':
      return (
        <svg viewBox="0 0 100 100" fill="none">
          <circle cx="50" cy="50" r="36" stroke="#000000" strokeWidth={STROKE + 3} />
          <circle cx="42" cy="52" r="5" fill="#000000" />
          <circle cx="58" cy="48" r="5" fill="#000000" />
        </svg>
      );
    case 'refresh':
      return (
        <svg viewBox="0 0 100 100" fill="none">
          <path
            d="M78 36 A33 33 0 1 0 82 58"
            stroke="#000000"
            strokeWidth={STROKE}
            strokeLinecap="round"
          />
          <path
            d="M66 18 L81 36 L60 40"
            stroke="#000000"
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'music':
      return (
        <svg viewBox="0 0 100 100" fill="none">
          <path
            d="M42 72 V24 L80 16 V62"
            stroke="#000000"
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="30" cy="74" r="12.5" fill="#000000" />
          <circle cx="68" cy="64" r="12.5" fill="#000000" />
        </svg>
      );
    case 'pencil':
      return (
        <svg viewBox="0 0 100 100" fill="none">
          <path
            d="M20 80 L28 56 L68 16 L84 32 L44 72 Z"
            stroke="#000000"
            strokeWidth={STROKE}
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'crown':
      return (
        <svg viewBox="0 0 100 100" fill="none">
          <path
            d="M16 74 L12 32 L36 48 L50 22 L64 48 L88 32 L84 74 Z"
            stroke="#000000"
            strokeWidth={STROKE}
            strokeLinejoin="round"
          />
        </svg>
      );
    default:
      return null;
  }
}

export function AnimatedBackground({ calm = false }) {
  const layerRef = useRef(null);
  const symbolElsRef = useRef([]);

  // Slow, smooth 2D elastic collision physics so giant background icons gently bounce off each other!
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;

    let W = Math.max(320, layer.clientWidth || window.innerWidth * 0.5);
    let H = Math.max(200, layer.clientHeight || window.innerHeight * 0.5);

    const bodies = FLOATING_ITEMS.map((item, i) => {
      const el = symbolElsRef.current[i];
      const sizePx = el ? el.offsetWidth || 160 : 160;
      return {
        x: item.fx * W,
        y: item.fy * H,
        vx: item.vx,
        vy: item.vy,
        r: sizePx * 0.44,
        halfSize: sizePx * 0.5,
        rot: item.r0,
        omega: item.omega,
      };
    });

    const onResize = () => {
      W = Math.max(320, layer.clientWidth || window.innerWidth * 0.5);
      H = Math.max(200, layer.clientHeight || window.innerHeight * 0.5);
      for (let i = 0; i < bodies.length; i++) {
        const el = symbolElsRef.current[i];
        const sizePx = el ? el.offsetWidth || 160 : 160;
        bodies[i].r = sizePx * 0.44;
        bodies[i].halfSize = sizePx * 0.5;
      }
    };
    window.addEventListener('resize', onResize);

    let rafId = null;
    let last = performance.now();

    const clampSpeed = (b) => {
      const spd = Math.hypot(b.vx, b.vy);
      if (spd < 4.0) {
        const scale = 4.0 / (spd || 1);
        b.vx = (spd ? b.vx : 1) * scale;
        b.vy = (spd ? b.vy : 0.6) * scale;
      } else if (spd > 11.0) {
        const scale = 11.0 / spd;
        b.vx *= scale;
        b.vy *= scale;
      }
    };

    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - last) / 1000));
      last = now;

      // Integrate positions & gently reverse at soft off-screen margins
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.rot += b.omega * dt;

        const margin = b.r * 0.55;
        if (b.x < -margin) {
          b.x = -margin;
          b.vx = Math.abs(b.vx);
        } else if (b.x > W + margin) {
          b.x = W + margin;
          b.vx = -Math.abs(b.vx);
        }
        if (b.y < -margin) {
          b.y = -margin;
          b.vy = Math.abs(b.vy);
        } else if (b.y > H + margin) {
          b.y = H + margin;
          b.vy = -Math.abs(b.vy);
        }
      }

      // Smooth elastic pairwise bounces (45 pairs — basically free!)
      const restitution = 0.92;
      for (let i = 0; i < bodies.length; i++) {
        const a = bodies[i];
        for (let j = i + 1; j < bodies.length; j++) {
          const b = bodies[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          const minDist = (a.r + b.r) * 0.88;
          if (dist < minDist && dist > 0.001) {
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = (minDist - dist) * 0.5;
            a.x -= nx * overlap;
            a.y -= ny * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;

            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const velAlongNormal = rvx * nx + rvy * ny;
            if (velAlongNormal < 0) {
              const imp = (-(1 + restitution) * velAlongNormal) * 0.5;
              a.vx -= imp * nx;
              a.vy -= imp * ny;
              b.vx += imp * nx;
              b.vy += imp * ny;
              // Gently nudge spin on soft glance
              a.omega = Math.max(-2.2, Math.min(2.2, a.omega - ny * 0.15));
              b.omega = Math.max(-2.2, Math.min(2.2, b.omega + ny * 0.15));
              clampSpeed(a);
              clampSpeed(b);
            }
          }
        }
      }

      // Direct GPU transform writes (zero React re-renders!)
      for (let i = 0; i < bodies.length; i++) {
        const el = symbolElsRef.current[i];
        if (!el) continue;
        const b = bodies[i];
        el.style.transform = `translate3d(${(b.x - b.halfSize).toFixed(1)}px, ${(b.y - b.halfSize).toFixed(1)}px, 0) rotate(${b.rot.toFixed(1)}deg)`;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <div className="bg-canvas" aria-hidden="true">
      <div className="bg-blob bg-blob--mint" />
      <div className="bg-blob bg-blob--blue" />
      <div className="bg-blob bg-blob--pink" />
      <div className="bg-blob bg-blob--orange" />
      <div className="bg-halftone" />
      <div className="bg-halftone-corners" />
      <div className="bg-symbols" style={{ opacity: calm ? 0.65 : 1 }}>
        {/* Single flattened opacity + soft blur layer scaled 2x: ZERO dark overlap! */}
        <div ref={layerRef} className="bg-symbols-layer">
          {FLOATING_ITEMS.map((item, idx) => (
            <div
              key={idx}
              ref={(el) => (symbolElsRef.current[idx] = el)}
              className="bg-symbol"
              style={{
                width: item.size,
                height: item.size,
              }}
            >
              <SymbolGlyph item={item} />
            </div>
          ))}
        </div>
        <div className="bg-dots-layer">
          {CONFETTI_DOTS.map((d, idx) => (
            <div
              key={`dot-${idx}`}
              className="bg-dot"
              style={{
                background: d.color,
                top: d.top,
                left: d.left,
                width: d.size,
                height: d.size,
                '--dur': `${d.dur}s`,
                '--delay': `${d.delay}s`,
                '--ax': d.ax,
                '--ay': d.ay,
                '--bx': d.bx,
                '--by': d.by,
                '--fade-dur': `${d.fadeDur}s`,
                '--fade-delay': `${d.fadeDelay}s`,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
