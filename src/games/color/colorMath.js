// Shared ES module used by both server.js (authoritative scoring) and the Vite frontend!

export function clamp(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

export function hsvToRgb(h, s, v) {
  const hh = ((Number(h) % 360) + 360) % 360;
  const ss = clamp(s, 0, 100) / 100;
  const vv = clamp(v, 0, 100) / 100;

  const c = vv * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = vv - c;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;

  if (hh < 60) {
    r1 = c; g1 = x; b1 = 0;
  } else if (hh < 120) {
    r1 = x; g1 = c; b1 = 0;
  } else if (hh < 180) {
    r1 = 0; g1 = c; b1 = x;
  } else if (hh < 240) {
    r1 = 0; g1 = x; b1 = c;
  } else if (hh < 300) {
    r1 = x; g1 = 0; b1 = c;
  } else {
    r1 = c; g1 = 0; b1 = x;
  }

  return {
    r: Math.round(clamp((r1 + m) * 255, 0, 255)),
    g: Math.round(clamp((g1 + m) * 255, 0, 255)),
    b: Math.round(clamp((b1 + m) * 255, 0, 255)),
  };
}

export function rgbToHsv(r, g, b) {
  const rr = clamp(r, 0, 255) / 255;
  const gg = clamp(g, 0, 255) / 255;
  const bb = clamp(b, 0, 255) / 255;

  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === rr) {
      h = 60 * (((gg - bb) / d) % 6);
    } else if (max === gg) {
      h = 60 * ((bb - rr) / d + 2);
    } else {
      h = 60 * ((rr - gg) / d + 4);
    }
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;

  return {
    h: Math.round(h * 10) / 10,
    s: Math.round(s * 10) / 10,
    v: Math.round(v * 10) / 10,
  };
}

function toHexByte(n) {
  return Math.round(clamp(n, 0, 255)).toString(16).padStart(2, '0').toUpperCase();
}

export function rgbToHex(r, g, b) {
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
}

export function hexToRgb(hex) {
  const clean = String(hex || '').trim().replace(/^#/, '');
  if (/^[0-9A-Fa-f]{3}$/.test(clean)) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16),
    };
  }
  if (/^[0-9A-Fa-f]{6}$/.test(clean)) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }
  return { r: 128, g: 128, b: 128 };
}

function srgbToLinear(c) {
  const v = clamp(c, 0, 255) / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

// Convert sRGB (0..255) to CIE L*a*b* (D65 reference white)
export function rgbToLab(r, g, b) {
  const rl = srgbToLinear(r);
  const gl = srgbToLinear(g);
  const bl = srgbToLinear(b);

  // sRGB -> XYZ (D65)
  const X = (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) * 100;
  const Y = (rl * 0.2126729 + gl * 0.7151522 + bl * 0.0721750) * 100;
  const Z = (rl * 0.0193339 + gl * 0.1191920 + bl * 0.9503041) * 100;

  // Reference white D65
  const xn = 95.047;
  const yn = 100.0;
  const zn = 108.883;

  const eps = 216 / 24389;
  const kappa = 24389 / 27;
  const f = (t) => (t > eps ? Math.cbrt(t) : (kappa * t + 16) / 116);

  const fx = f(X / xn);
  const fy = f(Y / yn);
  const fz = f(Z / zn);

  return {
    L: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

// Exact Sharma, Wu, Dalal (2005) CIEDE2000 perceptual color difference (ΔE00)
export function ciede2000(lab1, lab2) {
  const L1 = lab1.L;
  const a1 = lab1.a;
  const b1 = lab1.b;
  const L2 = lab2.L;
  const a2 = lab2.a;
  const b2 = lab2.b;

  const kL = 1;
  const kC = 1;
  const kH = 1;

  const rad = Math.PI / 180;
  const deg = 180 / Math.PI;
  const pow25_7 = Math.pow(25, 7);

  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cbar = (C1 + C2) / 2;
  const Cbar7 = Math.pow(Cbar, 7);
  const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + pow25_7)));

  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);

  const hp = (a, b) => {
    if (a === 0 && b === 0) return 0;
    const h = Math.atan2(b, a) * deg;
    return h >= 0 ? h : h + 360;
  };
  const h1p = hp(a1p, b1);
  const h2p = hp(a2p, b2);

  const dLp = L2 - L1;
  const dCp = C2p - C1p;

  let dhp = 0;
  if (C1p * C2p !== 0) {
    const diff = h2p - h1p;
    if (Math.abs(diff) <= 180) dhp = diff;
    else if (diff > 180) dhp = diff - 360;
    else dhp = diff + 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * rad);

  const Lbarp = (L1 + L2) / 2;
  const Cbarp = (C1p + C2p) / 2;

  let hbarp = h1p + h2p;
  if (C1p * C2p === 0) {
    hbarp = h1p + h2p;
  } else if (Math.abs(h1p - h2p) <= 180) {
    hbarp = (h1p + h2p) / 2;
  } else if (h1p + h2p < 360) {
    hbarp = (h1p + h2p + 360) / 2;
  } else {
    hbarp = (h1p + h2p - 360) / 2;
  }

  const T =
    1 -
    0.17 * Math.cos((hbarp - 30) * rad) +
    0.24 * Math.cos(2 * hbarp * rad) +
    0.32 * Math.cos((3 * hbarp + 6) * rad) -
    0.20 * Math.cos((4 * hbarp - 63) * rad);

  const dTheta = 30 * Math.exp(-Math.pow((hbarp - 275) / 25, 2));
  const Cbarp7 = Math.pow(Cbarp, 7);
  const RC = 2 * Math.sqrt(Cbarp7 / (Cbarp7 + pow25_7));
  const Lm50 = Lbarp - 50;
  const SL = 1 + (0.015 * Lm50 * Lm50) / Math.sqrt(20 + Lm50 * Lm50);
  const SC = 1 + 0.045 * Cbarp;
  const SH = 1 + 0.015 * Cbarp * T;
  const RT = -Math.sin(2 * dTheta * rad) * RC;

  const tL = dLp / (kL * SL);
  const tC = dCp / (kC * SC);
  const tH = dHp / (kH * SH);

  const dE2 = tL * tL + tC * tC + tH * tH + RT * tC * tH;
  return dE2 <= 0 ? 0 : Math.sqrt(dE2);
}

export function scoreColorMatch(targetRgb, guessRgb) {
  const labTarget = rgbToLab(targetRgb.r, targetRgb.g, targetRgb.b);
  const labGuess = rgbToLab(guessRgb.r, guessRgb.g, guessRgb.b);
  const rawDelta = ciede2000(labTarget, labGuess);
  const deltaE = Math.round(rawDelta * 100) / 100;

  let accuracyPct;
  if (rawDelta < 0.05) {
    accuracyPct = 100.0;
  } else {
    accuracyPct = clamp(100 * Math.exp(-Math.pow(rawDelta / 36, 1.32)), 0, 100);
    accuracyPct = Number(accuracyPct.toFixed(1));
  }

  const roundPoints = Math.round(accuracyPct * 10);
  return { deltaE, accuracyPct, roundPoints };
}

export function getContrastInk(hex) {
  const { r, g, b } = hexToRgb(hex);
  const L = 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
  return L > 0.36 ? '#000000' : '#FFFFFF';
}

// Generate diverse, memorable, non-trivial colors across shuffled hue sectors
export function generateRoundColors(count = 5) {
  const bucketSize = 360 / count;
  const baseOffset = Math.random() * 360;
  const buckets = Array.from({ length: count }, (_, i) => i);
  // Fisher-Yates shuffle
  for (let i = buckets.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [buckets[i], buckets[j]] = [buckets[j], buckets[i]];
  }

  return buckets.map((bucketIdx) => {
    const jitter = (0.12 + Math.random() * 0.76) * bucketSize;
    const h = Math.round(((baseOffset + bucketIdx * bucketSize + jitter) % 360) * 10) / 10;
    const s = Math.round((32 + Math.random() * 64) * 10) / 10;
    const v = Math.round((34 + Math.random() * 61) * 10) / 10;
    const rgb = hsvToRgb(h, s, v);
    const hex = rgbToHex(rgb.r, rgb.g, rgb.b);
    return { h, s, v, r: rgb.r, g: rgb.g, b: rgb.b, hex };
  });
}
