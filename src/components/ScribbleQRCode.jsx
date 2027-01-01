import React, { useMemo } from 'react';
import QRCode from 'qrcode';

// Deterministic Mulberry32 PRNG seeded from the QR string so strokes stay steady (no flicker)
function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isFinderModule(r, c, size) {
  // Include 7x7 finder pattern + 1-module quiet separator inside the corner reserve
  if (r < 8 && c < 8) return true;
  if (r < 8 && c >= size - 8) return true;
  if (r >= size - 8 && c < 8) return true;
  return false;
}

export function buildScribbleQrPaths(value) {
  if (!value) return { size: 0, paths: [], dots: [] };
  const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const rng = makeRng(hashSeed(value));

  const dark = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => Boolean(qr.modules.get(r, c)))
  );
  const visited = Array.from({ length: size }, () => Array(size).fill(false));

  // Mark 3 corner finder patterns as handled separately (drawn as crisp bold anchors like IMG_2094.png)
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (isFinderModule(r, c, size)) visited[r][c] = true;
    }
  }

  // Orthogonal neighbors first (tighter marker continuity & zero white-cell cutting!), then safe diagonals
  const ortho = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ];
  const diag = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];

  const paths = [];
  const dots = [];

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!dark[r][c] || visited[r][c]) continue;

      const chain = [[r, c]];
      visited[r][c] = true;
      const maxLen = 2 + Math.floor(rng() * 5); // 2..6 module fluid marker strokes

      let curR = r;
      let curC = c;
      while (chain.length < maxLen) {
        const candidates = [];
        for (const [dr, dc] of ortho) {
          const nr = curR + dr;
          const nc = curC + dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size && dark[nr][nc] && !visited[nr][nc]) {
            candidates.push([nr, nc]);
          }
        }
        // Only follow diagonal if at least one flanking cell is NOT white-sensitive, or keep stroke tight
        if (candidates.length === 0) {
          for (const [dr, dc] of diag) {
            const nr = curR + dr;
            const nc = curC + dc;
            if (
              nr >= 0 &&
              nr < size &&
              nc >= 0 &&
              nc < size &&
              dark[nr][nc] &&
              !visited[nr][nc] &&
              (dark[curR][nc] || dark[nr][curC])
            ) {
              candidates.push([nr, nc]);
            }
          }
        }
        if (candidates.length === 0) break;
        const pick = candidates[Math.floor(rng() * candidates.length)];
        visited[pick[0]][pick[1]] = true;
        chain.push(pick);
        curR = pick[0];
        curC = pick[1];
      }

      if (chain.length === 1) {
        const x = c + 0.5;
        const y = r + 0.5;
        const ang = rng() * Math.PI;
        const len = 0.08 + rng() * 0.08;
        dots.push({
          d: `M ${(x - Math.cos(ang) * len).toFixed(2)} ${(y - Math.sin(ang) * len).toFixed(2)} L ${(x + Math.cos(ang) * len).toFixed(2)} ${(y + Math.sin(ang) * len).toFixed(2)}`,
          sw: 0.84 + rng() * 0.12,
        });
      } else {
        // Quadratic Bézier marker path passing EXACTLY through every dark module center!
        let d = `M ${(chain[0][1] + 0.5).toFixed(2)} ${(chain[0][0] + 0.5).toFixed(2)}`;
        for (let i = 1; i < chain.length; i++) {
          const x0 = chain[i - 1][1] + 0.5;
          const y0 = chain[i - 1][0] + 0.5;
          const x1 = chain[i][1] + 0.5;
          const y1 = chain[i][0] + 0.5;
          const mx = (x0 + x1) * 0.5;
          const my = (y0 + y1) * 0.5;
          const dx = x1 - x0;
          const dy = y1 - y0;
          const dist = Math.hypot(dx, dy) || 1;
          const jitter = (rng() - 0.5) * 0.24; // subtle hand-drawn wobble (±0.12 module max!)
          const qx = mx + (-dy / dist) * jitter;
          const qy = my + (dx / dist) * jitter;
          d += ` Q ${qx.toFixed(2)} ${qy.toFixed(2)} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
        }
        paths.push({
          d,
          sw: 0.80 + rng() * 0.14,
        });
      }
    }
  }

  return { size, paths, dots };
}

function FinderAnchor({ x, y }) {
  return (
    <g>
      <rect x={x} y={y} width="7" height="7" fill="#000000" />
      <rect x={x + 1} y={y + 1} width="5" height="5" fill="#FFFFFF" />
      <rect x={x + 2} y={y + 2} width="3" height="3" fill="#000000" />
    </g>
  );
}

/**
 * Hand-drawn scribble-line QR code inspired by Win Kim's reference (IMG_2094.png)!
 * - Bold, ultra-scannable 7x7 anchor squares in the 3 corners.
 * - Organic chained quadratic-Bézier marker strokes connecting adjacent dark modules
 *   while passing cleanly through every dark center and avoiding white cells!
 */
export function ScribbleQRCode({ value, alt = 'QR Code', className = '' }) {
  const { size, paths, dots } = useMemo(() => buildScribbleQrPaths(value), [value]);
  if (!size) return null;

  return (
    <svg
      viewBox={`-2 -2 ${size + 4} ${size + 4}`}
      className={`scribble-qr-svg ${className}`}
      role="img"
      aria-label={alt}
      style={{ width: '100%', height: '100%', display: 'block', borderRadius: 6 }}
    >
      <rect x="-2" y="-2" width={size + 4} height={size + 4} fill="#FFFFFF" />

      {/* 3 crisp bold corner finder squares */}
      <FinderAnchor x={0} y={0} />
      <FinderAnchor x={size - 7} y={0} />
      <FinderAnchor x={0} y={size - 7} />

      {/* Continuous organic marker scribble strokes */}
      <g fill="none" stroke="#000000" strokeLinecap="round" strokeLinejoin="round">
        {paths.map((p, idx) => (
          <path key={idx} d={p.d} strokeWidth={p.sw.toFixed(2)} />
        ))}
        {dots.map((p, idx) => (
          <path key={`dot-${idx}`} d={p.d} strokeWidth={p.sw.toFixed(2)} />
        ))}
      </g>
    </svg>
  );
}
