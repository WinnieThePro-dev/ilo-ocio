import React, { useMemo } from 'react';
import QRCode from 'qrcode';
import { EXACT_VECTORS } from '../data/exactVectors.js';

// Deterministic Mulberry32 PRNG seeded from the QR string so artwork never flickers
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
  if (r < 8 && c < 8) return true;
  if (r < 8 && c >= size - 8) return true;
  if (r >= size - 8 && c < 8) return true;
  return false;
}

function isAlignmentModule(r, c, size) {
  // QR versions 2..6 have a 5x5 alignment anchor centered at (size - 7, size - 7)
  if (size < 25) return false;
  const a = size - 7;
  return Math.abs(r - a) <= 2 && Math.abs(c - a) <= 2;
}

function isMedallionModule(r, c, size) {
  const mid = (size - 1) / 2;
  // Compact center sticker reserve (< 3% of H-level QR code, huge ECC safety margin!)
  return Math.abs(r - mid) <= 1.6 && Math.abs(c - mid) <= 1.6;
}

// --- Hand-drawn micro-glyph generators (centered at (x, y), covering the dark module cleanly!) ---
function starPath(cx, cy, outerR, innerR, points = 5, rot = -Math.PI / 2) {
  let d = '';
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = rot + (i * Math.PI) / points;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    d += `${i === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)} `;
  }
  return `${d}Z`;
}

function heartPath(cx, cy, r) {
  const s = r;
  return [
    `M ${cx.toFixed(2)} ${(cy + s * 0.92).toFixed(2)}`,
    `C ${(cx - s * 1.15).toFixed(2)} ${(cy + s * 0.15).toFixed(2)}, ${(cx - s * 1.1).toFixed(2)} ${(cy - s * 0.92).toFixed(2)}, ${cx.toFixed(2)} ${(cy - s * 0.25).toFixed(2)}`,
    `C ${(cx + s * 1.1).toFixed(2)} ${(cy - s * 0.92).toFixed(2)}, ${(cx + s * 1.15).toFixed(2)} ${(cy + s * 0.15).toFixed(2)}, ${cx.toFixed(2)} ${(cy + s * 0.92).toFixed(2)} Z`,
  ].join(' ');
}

function spiralStroke(cx, cy, maxR, turns = 2.0, steps = 20) {
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const a = u * Math.PI * 2 * turns;
    const r = 0.04 + (maxR - 0.04) * u;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    d += `${i === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)} `;
  }
  return d.trim();
}

function sparklePath(cx, cy, r) {
  const inner = r * 0.38;
  return [
    `M ${cx.toFixed(2)} ${(cy - r).toFixed(2)}`,
    `Q ${(cx + inner * 0.35).toFixed(2)} ${(cy - inner * 0.35).toFixed(2)} ${(cx + r).toFixed(2)} ${cy.toFixed(2)}`,
    `Q ${(cx + inner * 0.35).toFixed(2)} ${(cy + inner * 0.35).toFixed(2)} ${cx.toFixed(2)} ${(cy + r).toFixed(2)}`,
    `Q ${(cx - inner * 0.35).toFixed(2)} ${(cy + inner * 0.35).toFixed(2)} ${(cx - r).toFixed(2)} ${cy.toFixed(2)}`,
    `Q ${(cx - inner * 0.35).toFixed(2)} ${(cy - inner * 0.35).toFixed(2)} ${cx.toFixed(2)} ${(cy - r).toFixed(2)} Z`,
  ].join(' ');
}

// Hand-inked slightly wobbly rectangle outline (stays tightly within ±0.045 module!)
function handRectPath(x, y, w, h, rng) {
  const j = () => (rng() - 0.5) * 0.08;
  const mx1 = x + w * 0.5;
  const my1 = y;
  const mx2 = x + w;
  const my2 = y + h * 0.5;
  const mx3 = x + w * 0.5;
  const my3 = y + h;
  const mx4 = x;
  const my4 = y + h * 0.5;
  return [
    `M ${(x + j() * 0.4).toFixed(2)} ${(y + j() * 0.4).toFixed(2)}`,
    `Q ${mx1.toFixed(2)} ${(my1 + j()).toFixed(2)} ${(x + w + j() * 0.4).toFixed(2)} ${(y + j() * 0.4).toFixed(2)}`,
    `Q ${(mx2 + j()).toFixed(2)} ${my2.toFixed(2)} ${(x + w + j() * 0.4).toFixed(2)} ${(y + h + j() * 0.4).toFixed(2)}`,
    `Q ${mx3.toFixed(2)} ${(my3 + j()).toFixed(2)} ${(x + j() * 0.4).toFixed(2)} ${(y + h + j() * 0.4).toFixed(2)}`,
    `Q ${(mx4 + j()).toFixed(2)} ${my4.toFixed(2)} ${(x + j() * 0.4).toFixed(2)} ${(y + j() * 0.4).toFixed(2)} Z`,
  ].join(' ');
}

export function buildArtQrData(value) {
  if (!value) return { size: 0, strokes: [], fills: [], center: 0, finderPaths: [], alignPath: null };
  const qr = QRCode.create(value, { errorCorrectionLevel: 'H' });
  const size = qr.modules.size;
  const center = size / 2;
  const rng = makeRng(hashSeed(value));

  const dark = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => Boolean(qr.modules.get(r, c)))
  );
  const visited = Array.from({ length: size }, () => Array(size).fill(false));

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (isFinderModule(r, c, size) || isAlignmentModule(r, c, size) || isMedallionModule(r, c, size)) {
        visited[r][c] = true;
      }
    }
  }

  const strokes = []; // { d, sw }
  const fills = [];   // { d }

  // 1. Hand-drawn 2x2 dark squares -> 8 playful black-marker doodles (all 4 module centers remain solidly black!)
  let quadIdx = 0;
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      if (
        dark[r][c] && !visited[r][c] &&
        dark[r][c + 1] && !visited[r][c + 1] &&
        dark[r + 1][c] && !visited[r + 1][c] &&
        dark[r + 1][c + 1] && !visited[r + 1][c + 1]
      ) {
        visited[r][c] = true;
        visited[r][c + 1] = true;
        visited[r + 1][c] = true;
        visited[r + 1][c + 1] = true;

        const cx = c + 1.0;
        const cy = r + 1.0;
        const pick = (quadIdx++ + Math.floor(rng() * 8)) % 8;

        if (pick === 0) {
          // Mini sketchbook crown
          fills.push({
            d: [
              `M ${(cx - 0.88).toFixed(2)} ${(cy + 0.86).toFixed(2)}`,
              `L ${(cx - 0.90).toFixed(2)} ${(cy - 0.78).toFixed(2)}`,
              `L ${(cx - 0.30).toFixed(2)} ${(cy - 0.24).toFixed(2)}`,
              `L ${cx.toFixed(2)} ${(cy - 0.88).toFixed(2)}`,
              `L ${(cx + 0.30).toFixed(2)} ${(cy - 0.24).toFixed(2)}`,
              `L ${(cx + 0.90).toFixed(2)} ${(cy - 0.78).toFixed(2)}`,
              `L ${(cx + 0.88).toFixed(2)} ${(cy + 0.86).toFixed(2)} Z`,
            ].join(' '),
          });
        } else if (pick === 1) {
          // Cute spooky ghost (tiny white eyes tucked away from module centers)
          fills.push({
            d: [
              `M ${(cx - 0.88).toFixed(2)} ${(cy + 0.88).toFixed(2)}`,
              `L ${(cx - 0.88).toFixed(2)} ${(cy - 0.08).toFixed(2)}`,
              `C ${(cx - 0.88).toFixed(2)} ${(cy - 1.02).toFixed(2)}, ${(cx + 0.88).toFixed(2)} ${(cy - 1.02).toFixed(2)}, ${(cx + 0.88).toFixed(2)} ${(cy - 0.08).toFixed(2)}`,
              `L ${(cx + 0.88).toFixed(2)} ${(cy + 0.88).toFixed(2)}`,
              `Q ${(cx + 0.66).toFixed(2)} ${(cy + 0.56).toFixed(2)} ${(cx + 0.44).toFixed(2)} ${(cy + 0.88).toFixed(2)}`,
              `Q ${(cx + 0.22).toFixed(2)} ${(cy + 0.56).toFixed(2)} ${cx.toFixed(2)} ${(cy + 0.88).toFixed(2)}`,
              `Q ${(cx - 0.22).toFixed(2)} ${(cy + 0.56).toFixed(2)} ${(cx - 0.44).toFixed(2)} ${(cy + 0.88).toFixed(2)}`,
              `Q ${(cx - 0.66).toFixed(2)} ${(cy + 0.56).toFixed(2)} ${(cx - 0.88).toFixed(2)} ${(cy + 0.88).toFixed(2)} Z`,
              // tiny cutout eyes near center
              `M ${(cx - 0.22 - 0.10).toFixed(2)} ${(cy - 0.16).toFixed(2)} a 0.10 0.13 0 1 0 0.20 0 a 0.10 0.13 0 1 0 -0.20 0 Z`,
              `M ${(cx + 0.22 - 0.10).toFixed(2)} ${(cy - 0.16).toFixed(2)} a 0.10 0.13 0 1 0 0.20 0 a 0.10 0.13 0 1 0 -0.20 0 Z`,
            ].join(' '),
            evenOdd: true,
          });
        } else if (pick === 2) {
          // Happy chonky smiley doodle (tiny cutout smile & eyes in dead center!)
          fills.push({
            d: [
              `M ${(cx - 0.94).toFixed(2)} ${cy.toFixed(2)} a 0.94 0.94 0 1 0 1.88 0 a 0.94 0.94 0 1 0 -1.88 0 Z`,
              `M ${(cx - 0.26 - 0.09).toFixed(2)} ${(cy - 0.18).toFixed(2)} a 0.09 0.10 0 1 0 0.18 0 a 0.09 0.10 0 1 0 -0.18 0 Z`,
              `M ${(cx + 0.26 - 0.09).toFixed(2)} ${(cy - 0.18).toFixed(2)} a 0.09 0.10 0 1 0 0.18 0 a 0.09 0.10 0 1 0 -0.18 0 Z`,
              `M ${(cx - 0.30).toFixed(2)} ${(cy + 0.08).toFixed(2)} Q ${cx.toFixed(2)} ${(cy + 0.44).toFixed(2)} ${(cx + 0.30).toFixed(2)} ${(cy + 0.08).toFixed(2)} Q ${cx.toFixed(2)} ${(cy + 0.24).toFixed(2)} ${(cx - 0.30).toFixed(2)} ${(cy + 0.08).toFixed(2)} Z`,
            ].join(' '),
            evenOdd: true,
          });
        } else if (pick === 3) {
          // Cute cat head doodle with pointed ears!
          fills.push({
            d: [
              `M ${(cx - 0.88).toFixed(2)} ${(cy + 0.80).toFixed(2)}`,
              `L ${(cx - 0.88).toFixed(2)} ${(cy - 0.88).toFixed(2)}`,
              `L ${(cx - 0.34).toFixed(2)} ${(cy - 0.44).toFixed(2)}`,
              `L ${(cx + 0.34).toFixed(2)} ${(cy - 0.44).toFixed(2)}`,
              `L ${(cx + 0.88).toFixed(2)} ${(cy - 0.88).toFixed(2)}`,
              `L ${(cx + 0.88).toFixed(2)} ${(cy + 0.80).toFixed(2)}`,
              `Q ${cx.toFixed(2)} ${(cy + 1.06).toFixed(2)} ${(cx - 0.88).toFixed(2)} ${(cy + 0.80).toFixed(2)} Z`,
              `M ${(cx - 0.24 - 0.09).toFixed(2)} ${(cy + 0.04).toFixed(2)} a 0.09 0.09 0 1 0 0.18 0 a 0.09 0.09 0 1 0 -0.18 0 Z`,
              `M ${(cx + 0.24 - 0.09).toFixed(2)} ${(cy + 0.04).toFixed(2)} a 0.09 0.09 0 1 0 0.18 0 a 0.09 0.09 0 1 0 -0.18 0 Z`,
            ].join(' '),
            evenOdd: true,
          });
        } else if (pick === 4) {
          // Puffy hand-drawn cloud
          fills.push({
            d: [
              `M ${(cx - 0.88).toFixed(2)} ${(cy + 0.84).toFixed(2)}`,
              `C ${(cx - 1.12).toFixed(2)} ${(cy + 0.22).toFixed(2)}, ${(cx - 0.86).toFixed(2)} ${(cy - 0.62).toFixed(2)}, ${(cx - 0.36).toFixed(2)} ${(cy - 0.56).toFixed(2)}`,
              `C ${(cx - 0.18).toFixed(2)} ${(cy - 1.02).toFixed(2)}, ${(cx + 0.38).toFixed(2)} ${(cy - 1.02).toFixed(2)}, ${(cx + 0.48).toFixed(2)} ${(cy - 0.54).toFixed(2)}`,
              `C ${(cx + 0.96).toFixed(2)} ${(cy - 0.54).toFixed(2)}, ${(cx + 1.12).toFixed(2)} ${(cy + 0.24).toFixed(2)}, ${(cx + 0.88).toFixed(2)} ${(cy + 0.84).toFixed(2)} Z`,
            ].join(' '),
          });
        } else if (pick === 5) {
          // Chunky ink star-burst hitting all 4 quadrant centers!
          fills.push({ d: starPath(cx, cy, 1.06, 0.70, 8, rng() * 0.3) });
        } else if (pick === 6) {
          // Bold coiled marker spiral hitting all 4 centers
          strokes.push({ d: spiralStroke(cx, cy, 0.76, 2.1, 24), sw: 0.58 });
          fills.push({ d: `M ${cx - 0.36} ${cy} a 0.36 0.36 0 1 0 0.72 0 a 0.36 0.36 0 1 0 -0.72 0 Z` });
        } else {
          // Mini rounded sticker block with chunky ink outline
          strokes.push({ d: handRectPath(c + 0.40, r + 0.40, 1.20, 1.20, rng), sw: 0.72 });
          fills.push({ d: `M ${cx - 0.28} ${cy} a 0.28 0.28 0 1 0 0.56 0 a 0.28 0.28 0 1 0 -0.56 0 Z` });
        }
      }
    }
  }

  // 2. Straight 3..7 module horizontal & vertical dark runs -> wavy lines, sketched arrows, zig-zags!
  let runStyleIdx = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!dark[r][c] || visited[r][c]) continue;

      let hLen = 1;
      while (c + hLen < size && dark[r][c + hLen] && !visited[r][c + hLen]) hLen++;
      let vLen = 1;
      while (r + vLen < size && dark[r + vLen][c] && !visited[r + vLen][c]) vLen++;

      if (hLen >= 3 && hLen >= vLen) {
        const take = Math.min(hLen, 7);
        for (let k = 0; k < take; k++) visited[r][c + k] = true;
        const y0 = r + 0.5;
        const xStart = c + 0.5;
        const xEnd = c + take - 0.5;
        const style = runStyleIdx++ % 3;

        if (style === 0) {
          let d = `M ${xStart.toFixed(2)} ${y0.toFixed(2)}`;
          for (let k = 1; k < take; k++) {
            const xPrev = c + k - 0.5;
            const xCur = c + k + 0.5;
            const wave = k % 2 === 1 ? -0.14 : 0.14;
            d += ` Q ${((xPrev + xCur) * 0.5).toFixed(2)} ${(y0 + wave).toFixed(2)} ${xCur.toFixed(2)} ${y0.toFixed(2)}`;
          }
          strokes.push({ d, sw: 0.70 });
        } else if (style === 1) {
          const d = `M ${xStart.toFixed(2)} ${y0.toFixed(2)} Q ${((xStart + xEnd) * 0.5).toFixed(2)} ${(y0 + (rng() - 0.5) * 0.12).toFixed(2)} ${xEnd.toFixed(2)} ${y0.toFixed(2)}`;
          strokes.push({ d, sw: 0.70 });
          const head = `M ${(xEnd - 0.34).toFixed(2)} ${(y0 - 0.28).toFixed(2)} L ${(xEnd + 0.08).toFixed(2)} ${y0.toFixed(2)} L ${(xEnd - 0.34).toFixed(2)} ${(y0 + 0.28).toFixed(2)}`;
          strokes.push({ d: head, sw: 0.36 });
        } else {
          let d = `M ${xStart.toFixed(2)} ${y0.toFixed(2)}`;
          for (let k = 1; k < take; k++) {
            const xMid = c + k;
            const zOff = k % 2 === 1 ? -0.13 : 0.13;
            d += ` L ${xMid.toFixed(2)} ${(y0 + zOff).toFixed(2)} L ${(c + k + 0.5).toFixed(2)} ${y0.toFixed(2)}`;
          }
          strokes.push({ d, sw: 0.66 });
        }
      } else if (vLen >= 3) {
        const take = Math.min(vLen, 7);
        for (let k = 0; k < take; k++) visited[r + k][c] = true;
        const x0 = c + 0.5;
        const yStart = r + 0.5;
        const yEnd = r + take - 0.5;
        const style = runStyleIdx++ % 3;

        if (style === 0) {
          let d = `M ${x0.toFixed(2)} ${yStart.toFixed(2)}`;
          for (let k = 1; k < take; k++) {
            const yPrev = r + k - 0.5;
            const yCur = r + k + 0.5;
            const wave = k % 2 === 1 ? 0.14 : -0.14;
            d += ` Q ${(x0 + wave).toFixed(2)} ${((yPrev + yCur) * 0.5).toFixed(2)} ${x0.toFixed(2)} ${yCur.toFixed(2)}`;
          }
          strokes.push({ d, sw: 0.70 });
        } else if (style === 1) {
          const d = `M ${x0.toFixed(2)} ${yStart.toFixed(2)} Q ${(x0 + (rng() - 0.5) * 0.12).toFixed(2)} ${((yStart + yEnd) * 0.5).toFixed(2)} ${x0.toFixed(2)} ${yEnd.toFixed(2)}`;
          strokes.push({ d, sw: 0.70 });
          const head = `M ${(x0 - 0.28).toFixed(2)} ${(yEnd - 0.34).toFixed(2)} L ${x0.toFixed(2)} ${(yEnd + 0.08).toFixed(2)} L ${(x0 + 0.28).toFixed(2)} ${(yEnd - 0.34).toFixed(2)}`;
          strokes.push({ d: head, sw: 0.36 });
        } else {
          let d = `M ${x0.toFixed(2)} ${yStart.toFixed(2)}`;
          for (let k = 1; k < take; k++) {
            const yMid = r + k;
            const zOff = k % 2 === 1 ? 0.13 : -0.13;
            d += ` L ${(x0 + zOff).toFixed(2)} ${yMid.toFixed(2)} L ${x0.toFixed(2)} ${(r + k + 0.5).toFixed(2)}`;
          }
          strokes.push({ d, sw: 0.66 });
        }
      }
    }
  }

  // 3. Remaining branching chains (2..6 modules) & charming isolated micro-doodles!
  const ortho = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  const diag = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  let dotIdx = 0;

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!dark[r][c] || visited[r][c]) continue;
      const chain = [[r, c]];
      visited[r][c] = true;
      const maxLen = 2 + Math.floor(rng() * 5);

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
        if (candidates.length === 0) {
          for (const [dr, dc] of diag) {
            const nr = curR + dr;
            const nc = curC + dc;
            if (
              nr >= 0 && nr < size && nc >= 0 && nc < size &&
              dark[nr][nc] && !visited[nr][nc] &&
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
        const cx = c + 0.5;
        const cy = r + 0.5;
        const kind = dotIdx++ % 5;
        if (kind === 0) {
          fills.push({ d: starPath(cx, cy, 0.50, 0.28, 5, rng() * 0.6) });
        } else if (kind === 1) {
          fills.push({ d: heartPath(cx, cy, 0.47) });
        } else if (kind === 2) {
          strokes.push({ d: spiralStroke(cx, cy, 0.36, 1.85, 16), sw: 0.32 });
          fills.push({ d: `M ${cx - 0.20} ${cy} a 0.20 0.20 0 1 0 0.40 0 a 0.20 0.20 0 1 0 -0.40 0 Z` });
        } else if (kind === 3) {
          fills.push({ d: sparklePath(cx, cy, 0.49) });
        } else {
          const rx = 0.35 + rng() * 0.05;
          const ry = 0.34 + rng() * 0.05;
          fills.push({
            d: `M ${(cx - rx).toFixed(2)} ${cy.toFixed(2)} a ${rx.toFixed(2)} ${ry.toFixed(2)} 0 1 0 ${(rx * 2).toFixed(2)} 0 a ${rx.toFixed(2)} ${ry.toFixed(2)} 0 1 0 ${(-rx * 2).toFixed(2)} 0 Z`,
          });
        }
      } else {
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
          const wobble = (rng() - 0.5) * 0.16;
          d += ` Q ${(mx + (-dy / dist) * wobble).toFixed(2)} ${(my + (dx / dist) * wobble).toFixed(2)} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
        }
        strokes.push({ d, sw: 0.66 + rng() * 0.08 });
      }
    }
  }

  // Hand-inked finder patterns (exact 7x7 / 5x5 / 3x3 silhouette with organic pen edges!)
  const finderCoords = [
    [0, 0],
    [size - 7, 0],
    [0, size - 7],
  ];
  const finderPaths = finderCoords.map(([x, y]) => ({
    x,
    y,
    outer: handRectPath(x, y, 7, 7, rng),
    white: handRectPath(x + 1, y + 1, 5, 5, rng),
    inner: handRectPath(x + 2, y + 2, 3, 3, rng),
    sketch: handRectPath(x - 0.08, y - 0.08, 7.16, 7.16, rng),
  }));

  // Crisp hand-inked 5x5 alignment pattern anchor (QR versions 2..6)
  const alignPath = size >= 25 ? {
    outer: handRectPath(size - 9, size - 9, 5, 5, rng),
    white: handRectPath(size - 8, size - 8, 3, 3, rng),
    inner: handRectPath(size - 7, size - 7, 1, 1, rng),
  } : null;

  return { size, strokes, fills, center, finderPaths, alignPath };
}

/**
 * Hand-drawn sketchbook art piece QR code inspired by IMG_2094.png & Win Kim's `ilo ocio` style!
 * - High ECC (`H`, 30% recovery) keeps scanning instant while airy ink strokes breathe.
 * - Doodle motifs (mini crowns, stars, hearts, coils, arrows, wavy ink lines) + tiny center mascot badge.
 * - Color-accented sketchbook border art lives strictly OUTSIDE the 2.4-module pure-white quiet zone!
 */
export function ScribbleQRCode({ value, alt = 'QR Code', className = '' }) {
  const { size, strokes, fills, center, finderPaths, alignPath } = useMemo(() => buildArtQrData(value), [value]);
  if (!size) return null;

  const mascot = EXACT_VECTORS.mascot;
  const badgeSize = 3.9;
  const badgeX = center - badgeSize / 2;
  const badgeY = center - badgeSize / 2;

  return (
    <svg
      viewBox={`-4.6 -4.6 ${size + 9.2} ${size + 9.2}`}
      className={`scribble-qr-svg ${className}`}
      role="img"
      aria-label={alt}
      style={{ width: '100%', height: '100%', display: 'block', borderRadius: 10 }}
    >
      {/* Pure white paper canvas */}
      <rect x="-4.6" y="-4.6" width={size + 9.2} height={size + 9.2} fill="#FFFFFF" />

      {/* Sketchbook margin art STRICTLY OUTSIDE the [-2.4, size+2.4] pure-white quiet zone! */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {/* Hand-sketched comic corner brackets */}
        <path d="M -3.5 2.4 L -3.5 -3.4 L 2.8 -3.4" stroke="#000000" strokeWidth="0.58" />
        <path d={`M ${size - 2.8} -3.4 L ${size + 3.5} -3.4 L ${size + 3.5} 2.4`} stroke="#000000" strokeWidth="0.58" />
        <path d={`M -3.5 ${size - 2.4} L -3.5 ${size + 3.5} L 2.8 ${size + 3.5}`} stroke="#000000" strokeWidth="0.58" />
        <path d={`M ${size - 2.8} ${size + 3.5} L ${size + 3.5} ${size + 3.5} L ${size + 3.5} ${size - 2.4}`} stroke="#000000" strokeWidth="0.58" />

        {/* Subtle doubled offset pencil ticks */}
        <path d="M -3.9 1.0 L -3.9 -3.8 L 1.2 -3.8" stroke="#F5831F" strokeWidth="0.28" opacity="0.9" />
        <path d={`M ${size - 1.2} ${size + 3.9} L ${size + 3.9} ${size + 3.9} L ${size + 3.9} ${size - 1.0}`} stroke="#4F66B0" strokeWidth="0.28" opacity="0.9" />

        {/* Playful side doodle strokes */}
        <path d={`M -3.6 ${center - 2.2} L -3.9 ${center - 1.4} M -3.5 ${center} L -4.1 ${center} M -3.6 ${center + 2.2} L -3.9 ${center + 1.4}`} stroke="#EF477A" strokeWidth="0.34" />
        <path d={`M ${size + 3.6} ${center - 2.0} Q ${size + 4.2} ${center} ${size + 3.6} ${center + 2.0}`} stroke="#7AC79B" strokeWidth="0.38" />

        {/* Tiny top-right curved arrow pointing gently toward the corner */}
        <path d={`M ${size - 5.2} -3.4 Q ${size - 4.0} -4.1 ${size - 3.3} -2.75`} stroke="#000000" strokeWidth="0.34" />
        <path d={`M ${size - 3.8} -2.95 L ${size - 3.25} -2.65 L ${size - 3.15} -3.35`} stroke="#000000" strokeWidth="0.32" />
      </g>

      {/* Tiny hero-color floating sparkles strictly in outer margin */}
      <path d={sparklePath(center - 5.4, -3.4, 0.72)} fill="#F5831F" />
      <path d={starPath(center + 5.6, -3.4, 0.68, 0.30, 5)} fill="#EF477A" />
      <path d={sparklePath(center - 4.8, size + 3.45, 0.68)} fill="#4F66B0" />
      <path d={heartPath(center + 4.9, size + 3.4, 0.56)} fill="#7AC79B" />

      {/* Crisp playful hand-drawn margin label */}
      <text
        x={center}
        y="-2.9"
        textAnchor="middle"
        fill="#000000"
        fontSize="1.65"
        fontWeight="800"
        letterSpacing="0.16"
        fontFamily="var(--font-display), sans-serif"
      >
        SCAN ME
      </text>
      <text
        x={center}
        y={size + 3.95}
        textAnchor="middle"
        fill="#000000"
        fontSize="1.4"
        fontWeight="700"
        letterSpacing="0.12"
        fontFamily="var(--font-display), sans-serif"
      >
        ilo ocio
      </text>

      {/* 3 Hand-inked bold corner finder squares */}
      {finderPaths.map((fp, i) => (
        <g key={`finder-${i}`}>
          <path d={fp.sketch} fill="none" stroke="#000000" strokeWidth="0.16" strokeLinecap="round" opacity="0.55" />
          <path d={fp.outer} fill="#000000" />
          <path d={fp.white} fill="#FFFFFF" />
          <path d={fp.inner} fill="#000000" />
        </g>
      ))}

      {/* Hand-inked 5x5 alignment pattern anchor for fast scanning on longer URLs */}
      {alignPath && (
        <g>
          <path d={alignPath.outer} fill="#000000" />
          <path d={alignPath.white} fill="#FFFFFF" />
          <path d={alignPath.inner} fill="#000000" />
        </g>
      )}

      {/* Airy pen-and-ink doodle strokes & motif fills */}
      <g fill="none" stroke="#000000" strokeLinecap="round" strokeLinejoin="round">
        {strokes.map((p, idx) => (
          <path key={`s-${idx}`} d={p.d} strokeWidth={p.sw.toFixed(2)} />
        ))}
      </g>
      <g fill="#000000">
        {fills.map((p, idx) => (
          <path key={`f-${idx}`} d={p.d} fillRule={p.evenOdd ? 'evenodd' : 'nonzero'} />
        ))}
      </g>

      {/* Tiny pure-white central ilo ocio mascot sticker medallion (safe inside ECC 'H' budget!) */}
      <rect
        x={badgeX}
        y={badgeY}
        width={badgeSize}
        height={badgeSize}
        rx="0.95"
        ry="0.95"
        fill="#FFFFFF"
        stroke="#000000"
        strokeWidth="0.28"
      />
      <svg
        x={badgeX + 0.35}
        y={badgeY + 0.35}
        width={badgeSize - 0.7}
        height={badgeSize - 0.7}
        viewBox={mascot.viewBox}
      >
        {mascot.paths.map((p) => (
          <path key={p.id} d={p.d} fill="#000000" fillRule={p.id === 180 ? 'evenodd' : 'nonzero'} />
        ))}
      </svg>
    </svg>
  );
}
