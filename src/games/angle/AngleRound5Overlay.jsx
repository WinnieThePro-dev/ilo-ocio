import React, { useEffect, useRef } from 'react';
import { ANGLE_STAGE_H, ANGLE_STAGE_W, RAY_LEN, VERTEX_X, VERTEX_Y } from './angleMath.js';

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeInOutQuad(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function seededRand(seed) {
  let s = (Math.abs(seed | 0) || 1337) % 2147483647;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// --- 1. Realistic Translucent Glossy Goo Splatter + Blinking Iconic Eyes ---
const GOO_PALETTES = {
  lime: { light: '#BEF264', mid: '#65A30D', deep: '#1A2E05', sub: '#D9F99D', rim: '#ECFCCB' },
  tangerine: { light: '#FDBA74', mid: '#EA580C', deep: '#7C2D12', sub: '#FED7AA', rim: '#FFF7ED' },
  berry: { light: '#F472B6', mid: '#BE185D', deep: '#500724', sub: '#FBCFE8', rim: '#FDF2F8' },
};

function drawGoo(ctx, event, phase, phaseSec, totalCountdownSec, nowSec) {
  const pal = GOO_PALETTES[event.colorVariant] || GOO_PALETTES.lime;
  const rng = seededRand(event.seed || 42);

  let enterP = 1;
  let slideY = 0;
  let stretchY = 1;
  let alpha = 1;

  if (phase === 'countdown') {
    enterP = clamp01((phaseSec - 0.55) / 0.65);
    if (enterP <= 0) return;
  } else if (phase === 'pick') {
    const p = clamp01(phaseSec / 1.45);
    slideY = Math.pow(p, 2.05) * 980;
    stretchY = 1 + p * 0.48;
    alpha = 1 - clamp01((p - 0.72) / 0.28);
    if (alpha <= 0.01) return;
  }

  const splashScale = phase === 'countdown' ? easeOutBack(enterP) : 1;
  const wobble = phase === 'countdown' ? Math.sin(phaseSec * 14) * (1 - enterP) * 0.14 : Math.sin(nowSec * 2.2) * 0.014;
  const cx = VERTEX_X;
  const cy = VERTEX_Y - 108;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy + slideY);
  ctx.scale(splashScale * (1 + wobble), splashScale * stretchY * (1 - wobble * 0.55));

  // Build enlarged organic multi-lobe viscous splash path covering ~70-75% of rays while preserving outer tips
  const lobes = 22;
  const pts = [];
  const dripPhase = phase === 'show' ? Math.min(1, phaseSec / 5) : phase === 'pick' ? 1 : 0;
  for (let i = 0; i < lobes; i++) {
    const a = (i / lobes) * Math.PI * 2;
    const isBottom = Math.sin(a) > 0.28;
    const isTendril = i % 3 === 1;
    const baseR = 304 + (rng() - 0.42) * 84 + (isTendril ? 38 : -10) + (isBottom ? 26 : 0);
    let px = Math.cos(a) * (baseR * 1.24);
    let py = Math.sin(a) * (baseR * 1.03) + (isBottom && i % 2 === 0 ? (34 + rng() * 76) * dripPhase : 0);
    // Clamp upper/side reach from true vertex so outer ray tips remain visible!
    if (py < 180) {
      const distV = Math.hypot(px, py - 108);
      if (distV > 438) {
        const s = 438 / distV;
        px *= s;
        py = 108 + (py - 108) * s;
      }
    }
    pts.push({ x: px, y: py });
  }

  const traceBlob = () => {
    ctx.beginPath();
    const len = pts.length;
    for (let i = 0; i < len; i++) {
      const p0 = pts[i];
      const p1 = pts[(i + 1) % len];
      const mx = (p0.x + p1.x) * 0.5;
      const my = (p0.y + p1.y) * 0.5;
      if (i === 0) {
        const last = pts[len - 1];
        ctx.moveTo((last.x + p0.x) * 0.5, (last.y + p0.y) * 0.5);
      }
      ctx.quadraticCurveTo(p0.x, p0.y, mx, my);
    }
    ctx.closePath();
  };

  // Contact shadow + colored caustic transmission beneath translucent gel
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.38)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 22;

  const grad = ctx.createRadialGradient(-112, -128, 28, 12, 38, 430);
  grad.addColorStop(0, pal.rim);
  grad.addColorStop(0.22, pal.light);
  grad.addColorStop(0.66, pal.mid);
  grad.addColorStop(1, pal.deep);
  traceBlob();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  // Inner refraction swirls, subsurface rim, air bubbles & sharp wet speculars
  ctx.save();
  traceBlob();
  ctx.clip();

  // Translucent inner core glow simulating light bending through thick gelatin
  const coreG = ctx.createRadialGradient(34, 88, 22, 0, 24, 330);
  coreG.addColorStop(0, pal.sub);
  coreG.addColorStop(0.5, 'rgba(255,255,255,0.06)');
  coreG.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.globalAlpha = alpha * 0.45;
  ctx.fillStyle = coreG;
  ctx.fillRect(-560, -560, 1120, 1160);
  ctx.globalAlpha = alpha;

  // Inner bevel wet rim
  const rimGrad = ctx.createRadialGradient(32, 140, 155, 0, 0, 445);
  rimGrad.addColorStop(0, 'rgba(255,255,255,0)');
  rimGrad.addColorStop(0.84, 'rgba(255,255,255,0.08)');
  rimGrad.addColorStop(1, 'rgba(255,255,255,0.46)');
  ctx.fillStyle = rimGrad;
  ctx.fillRect(-560, -560, 1120, 1160);

  // Subtle internal refraction folds
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-22, 54, 248, Math.PI * 0.16, Math.PI * 0.46);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(44, 16, 212, Math.PI * 0.56, Math.PI * 0.85);
  ctx.stroke();

  // Trapped micro air bubbles with crisp crescent catchlights
  for (let b = 0; b < 22; b++) {
    const bx = (rng() - 0.5) * 520;
    const by = (rng() - 0.5) * 390 + 18;
    const br = 5 + rng() * 16;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(bx - br * 0.3, by - br * 0.3, br * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fill();
  }

  // Glossy curved studio softbox reflections
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.lineWidth = 24;
  ctx.beginPath();
  ctx.arc(-62, -64, 212, Math.PI * 1.07, Math.PI * 1.44);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.arc(74, -32, 224, Math.PI * 1.66, Math.PI * 1.88);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-152, -148, 40, 20, -0.58, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.fill();
  ctx.restore();

  // Outer flying droplets & glistening wet splatter beads
  for (let d = 0; d < 22; d++) {
    const a = rng() * Math.PI * 2;
    const dist = 345 + rng() * 145;
    const r = 5 + rng() * 16;
    const dx = Math.cos(a) * dist * 1.15;
    const dy = Math.sin(a) * dist * 0.86 + (phase === 'show' && Math.sin(a) > 0 ? phaseSec * 14 : 0);
    ctx.save();
    ctx.shadowColor = 'rgba(15,23,42,0.24)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 6;
    const dg = ctx.createRadialGradient(dx - r * 0.3, dy - r * 0.3, r * 0.1, dx, dy, r);
    dg.addColorStop(0, pal.rim);
    dg.addColorStop(0.5, pal.light);
    dg.addColorStop(1, pal.deep);
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.arc(dx, dy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.arc(dx - r * 0.32, dy - r * 0.32, Math.max(1.8, r * 0.22), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Iconic ilo ocio TWO TILTED #000000 EYES blinking naturally!
  const blinkCycle = nowSec % 2.15;
  let eyeScaleY = 1;
  if (blinkCycle > 1.72 && blinkCycle < 1.84) {
    eyeScaleY = 0.08 + Math.abs((blinkCycle - 1.78) / 0.06) * 0.92;
  } else if (blinkCycle > 1.9 && blinkCycle < 2.0) {
    eyeScaleY = 0.08 + Math.abs((blinkCycle - 1.95) / 0.05) * 0.92;
  }
  const eyes = [
    { x: -68, y: -14, r: 26 },
    { x: 64, y: -28, r: 26 },
  ];
  for (const e of eyes) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(1, Math.max(0.08, eyeScaleY));
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(0, 0, e.r, 0, Math.PI * 2);
    ctx.fill();
    if (eyeScaleY > 0.35) {
      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      ctx.beginPath();
      ctx.arc(-6, -6, 5.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
}

// Module-level cached offscreen canvas so projector shadows have ZERO dark waist/joint overlap seams!
let shadowOffscreenCanvas = null;
function getShadowOffscreen() {
  if (!shadowOffscreenCanvas) {
    shadowOffscreenCanvas = document.createElement('canvas');
    shadowOffscreenCanvas.width = ANGLE_STAGE_W;
    shadowOffscreenCanvas.height = ANGLE_STAGE_H;
  }
  return shadowOffscreenCanvas;
}

// --- 2. Realistic Cinema Projector Human Silhouettes (4 Sculpted Bézier Episodes!) ---
function drawSculptedHuman(ctx, ep, bow, armWave, phoneGlow, nowSec, scoopArm) {
  const waveL = Math.sin(nowSec * 14) * 38;
  const waveR = Math.cos(nowSec * 13) * 38;
  const isWaving = Math.abs(armWave) > 0.15;
  const scaleEp = ep === 'kid_balloon' ? 1.16 : ep === 'grandpa_hat' ? 1.32 : ep === 'auntie_umbrella' ? 1.35 : 1.36;

  ctx.scale(scaleEp, scaleEp);

  // Realistic tapered trousers / skirt base anchored below bottom frame
  if (ep === 'auntie_umbrella') {
    ctx.beginPath();
    ctx.moveTo(-116, -220);
    ctx.quadraticCurveTo(-150, -90, -172, 35);
    ctx.lineTo(172, 35);
    ctx.quadraticCurveTo(150, -90, 116, -220);
    ctx.closePath();
    ctx.fill();
  } else {
    const stride = Math.sin(nowSec * 10) * 6;
    ctx.beginPath();
    ctx.moveTo(-108, -245);
    ctx.lineTo(-10, -245);
    ctx.lineTo(-22, 35);
    ctx.lineTo(-96 + stride * 0.3, 35);
    ctx.quadraticCurveTo(-118, -95, -108, -245);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(8, -245);
    ctx.lineTo(106, -245);
    ctx.quadraticCurveTo(118, -95, 96 - stride * 0.3, 35);
    ctx.lineTo(22, 35);
    ctx.closePath();
    ctx.fill();

    // Smooth pelvis / coat-hem bridge joining both upper thighs so the angle vertex never peeks through!
    ctx.beginPath();
    ctx.moveTo(-108, -252);
    ctx.lineTo(108, -252);
    ctx.lineTo(104, -148);
    ctx.quadraticCurveTo(0, -134, -104, -148);
    ctx.closePath();
    ctx.fill();
  }

  // Upper body pivoting smoothly from hips (for polite bowing/apology!)
  ctx.save();
  ctx.translate(0, -225);
  ctx.rotate(bow * 0.24);

  // Anatomical sculpted torso: wider shoulders covering inner ~70% of angle while leaving tips outside!
  ctx.beginPath();
  ctx.moveTo(-104, 12);
  ctx.bezierCurveTo(-118, -68, -132, -158, -142, -228);
  ctx.bezierCurveTo(-142, -264, -84, -284, -38, -296);
  ctx.lineTo(38, -296);
  ctx.bezierCurveTo(84, -284, 142, -264, 142, -228);
  ctx.bezierCurveTo(132, -158, 118, -68, 104, 12);
  ctx.closePath();
  ctx.fill();

  // Hood / collar / backpack contours
  if (ep === 'teen_phone') {
    ctx.beginPath();
    ctx.moveTo(-58, -288);
    ctx.bezierCurveTo(-78, -326, -34, -346, 0, -338);
    ctx.bezierCurveTo(36, -346, 78, -326, 58, -288);
    ctx.closePath();
    ctx.fill();
  } else if (ep === 'grandpa_hat') {
    ctx.beginPath();
    ctx.moveTo(-66, -278);
    ctx.quadraticCurveTo(-52, -322, -24, -312);
    ctx.lineTo(24, -312);
    ctx.quadraticCurveTo(52, -322, 66, -278);
    ctx.closePath();
    ctx.fill();
  } else if (ep === 'kid_balloon') {
    ctx.beginPath();
    ctx.roundRect(-126, -218, 48, 146, 22);
    ctx.fill();
  }

  // Sculpted natural arms + elbows + wrists + cupped hands!
  const drawTaperedArm = (sx, sy, ex, ey, hx, hy, upperW = 36, lowerW = 28) => {
    const drawSeg = (x1, y1, x2, y2, w1, w2) => {
      const ang = Math.atan2(y2 - y1, x2 - x1) + Math.PI / 2;
      const dx1 = Math.cos(ang) * (w1 * 0.5);
      const dy1 = Math.sin(ang) * (w1 * 0.5);
      const dx2 = Math.cos(ang) * (w2 * 0.5);
      const dy2 = Math.sin(ang) * (w2 * 0.5);
      ctx.beginPath();
      ctx.moveTo(x1 + dx1, y1 + dy1);
      ctx.lineTo(x2 + dx2, y2 + dy2);
      ctx.lineTo(x2 - dx2, y2 - dy2);
      ctx.lineTo(x1 - dx1, y1 - dy1);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x1, y1, w1 * 0.5, 0, Math.PI * 2);
      ctx.arc(x2, y2, w2 * 0.5, 0, Math.PI * 2);
      ctx.fill();
    };
    drawSeg(sx, sy, ex, ey, upperW, lowerW);
    drawSeg(ex, ey, hx, hy, lowerW, lowerW * 0.72);
    ctx.beginPath();
    ctx.ellipse(hx, hy, 14, 18, Math.atan2(hy - ey, hx - ex) + Math.PI * 0.5, 0, Math.PI * 2);
    ctx.fill();
  };

  if (ep === 'teen_phone') {
    if (isWaving) {
      const rHandX = 184;
      const rHandY = -304 + waveR * 0.65;
      drawTaperedArm(-108, -242, -168, -196, -184, -304 - waveL * 0.65, 38, 28);
      drawTaperedArm(108, -242, 168, -196, rHandX, rHandY, 38, 28);
      // Smartphone stays clutched awkwardly in raised right hand while apologizing!
      ctx.save();
      ctx.translate(rHandX + 14, rHandY - 24);
      ctx.rotate(0.28 + Math.sin(nowSec * 13) * 0.14);
      ctx.beginPath();
      ctx.roundRect(-18, -28, 36, 56, 6);
      ctx.fill();
      ctx.restore();
    } else {
      // Calmly looking down and texting with both thumbs on glowing smartphone
      drawTaperedArm(-106, -242, -118, -142, -28, -126, 38, 28);
      drawTaperedArm(106, -242, 118, -142, 32, -128, 38, 28);
      ctx.save();
      ctx.translate(4, -146);
      ctx.rotate(-0.18);
      ctx.beginPath();
      ctx.roundRect(-22, -32, 44, 62, 6);
      ctx.fill();
      ctx.restore();
    }
  } else if (ep === 'auntie_umbrella') {
    // Shopping tote hangs off left wrist & folded umbrella stays tucked under right arm even while waving!
    const lEx = isWaving ? -168 : -138;
    const lEy = isWaving ? -196 : -138;
    const lHx = isWaving ? -186 : -136;
    const lHy = isWaving ? -298 - waveL * 0.55 : -68;
    drawTaperedArm(-106, -242, lEx, lEy, lHx, lHy, 36, 26);

    const bagX = isWaving ? lEx - 18 : -137;
    const bagY = isWaving ? lEy + 86 : 20;
    ctx.beginPath();
    ctx.roundRect(bagX - 49, bagY - 62, 98, 124, 12);
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(bagX, bagY - 64, 30, Math.PI, 0);
    ctx.stroke();

    const rEx = isWaving ? 168 : 146;
    const rEy = isWaving ? -196 : -142;
    const rHx = isWaving ? 182 : 122;
    const rHy = isWaving ? -298 + waveR * 0.55 : -96;
    drawTaperedArm(106, -242, rEx, rEy, rHx, rHy, 36, 26);

    // Classic cinema popcorn bucket tucked under right forearm during apology or held still
    const popX = isWaving ? 148 : 124;
    const popY = isWaving ? -112 : -50;
    ctx.beginPath();
    ctx.moveTo(popX - 32, popY - 38);
    ctx.lineTo(popX + 32, popY - 38);
    ctx.lineTo(popX + 22, popY + 40);
    ctx.lineTo(popX - 22, popY + 40);
    ctx.closePath();
    ctx.fill();
    [popX - 20, popX, popX + 20].forEach((px, i) => {
      ctx.beginPath();
      ctx.arc(px, popY - 46 - (i === 1 ? 8 : 0), 17, 0, Math.PI * 2);
      ctx.fill();
    });

    // Folded umbrella tucked diagonally under arm at all times!
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.moveTo(rEx - 18, rEy + 22);
    ctx.lineTo(rEx + 52, rEy + 275);
    ctx.stroke();
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(rEx + 2, rEy + 12, 18, Math.PI, 0, false);
    ctx.stroke();
  } else if (ep === 'grandpa_hat') {
    // Left arm waves apologetically while right arm keeps wooden cane planted firmly!
    if (isWaving) {
      drawTaperedArm(-106, -242, -168, -196, -184, -304 - waveL * 0.65, 38, 28);
    } else {
      drawTaperedArm(-104, -240, -124, -142, -112, -52, 38, 28);
    }
    drawTaperedArm(104, -240, 134, -158, 146, -68, 38, 28);
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(148, -68);
    ctx.lineTo(136, 210);
    ctx.moveTo(148, -68);
    ctx.arc(128, -68, 20, 0, Math.PI, true);
    ctx.stroke();
  } else {
    // Kid waves left arm if apologizing, right wrist ALWAYS stays tied to floating helium balloon!
    if (isWaving) {
      drawTaperedArm(-96, -240, -146, -210, -162, -296 - waveL * 0.55, 30, 22);
    } else {
      drawTaperedArm(-96, -240, -128, -154, -118, -62, 30, 22);
    }
    const rHx = 154 + (isWaving ? Math.sin(nowSec * 11) * 14 : 0);
    const rHy = -392 + (isWaving ? Math.cos(nowSec * 11) * 12 : 0);
    drawTaperedArm(96, -240, 148, -328, rHx, rHy, 30, 22);
    const bx = 182 + Math.sin(nowSec * 2.8) * 18;
    const by = -558 + Math.cos(nowSec * 2.2) * 14;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(rHx, rHy);
    ctx.quadraticCurveTo(rHx + 14, -475, bx, by + 56);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(bx, by, 52, 64, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(bx - 6, by + 62);
    ctx.lineTo(bx + 6, by + 62);
    ctx.lineTo(bx, by + 72);
    ctx.closePath();
    ctx.fill();
  }

  // Natural cylindrical neck
  ctx.beginPath();
  ctx.moveTo(-25, -288);
  ctx.lineTo(-22, -334);
  ctx.lineTo(22, -334);
  ctx.lineTo(25, -288);
  ctx.closePath();
  ctx.fill();

  // Sculpted anatomical head profile (jawline, ears, hair/hat/cap!)
  ctx.save();
  ctx.translate(0, -390);
  const headTilt = ep === 'teen_phone' ? (isWaving ? 0.14 : 0.34) : 0.1 + bow * 0.18;
  ctx.rotate(headTilt);

  ctx.beginPath();
  ctx.ellipse(-52, 8, 9, 16, -0.1, 0, Math.PI * 2);
  ctx.ellipse(52, 8, 9, 16, 0.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-50, -6);
  ctx.bezierCurveTo(-56, -54, -34, -76, 0, -76);
  ctx.bezierCurveTo(34, -76, 56, -54, 50, -6);
  ctx.bezierCurveTo(46, 36, 26, 66, 0, 68);
  ctx.bezierCurveTo(-26, 66, -46, 36, -50, -6);
  ctx.closePath();
  ctx.fill();

  if (ep === 'teen_phone') {
    ctx.beginPath();
    ctx.moveTo(-54, -10);
    ctx.bezierCurveTo(-66, -68, -28, -90, 8, -86);
    ctx.bezierCurveTo(42, -88, 66, -64, 54, -12);
    ctx.lineTo(44, -40);
    ctx.quadraticCurveTo(22, -62, -2, -52);
    ctx.quadraticCurveTo(-28, -60, -44, -34);
    ctx.closePath();
    ctx.fill();
  } else if (ep === 'auntie_umbrella') {
    ctx.beginPath();
    ctx.moveTo(-64, 18);
    ctx.bezierCurveTo(-80, -34, -62, -88, 0, -90);
    ctx.bezierCurveTo(62, -88, 80, -34, 64, 18);
    ctx.quadraticCurveTo(50, -42, 0, -44);
    ctx.quadraticCurveTo(-50, -42, -64, 18);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-58, -58, 28, 0, Math.PI * 2);
    ctx.fill();
  } else if (ep === 'grandpa_hat') {
    ctx.beginPath();
    ctx.ellipse(0, -38, 102, 16, -0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-58, -40);
    ctx.bezierCurveTo(-54, -92, -32, -104, 0, -98);
    ctx.bezierCurveTo(32, -104, 54, -92, 58, -40);
    ctx.closePath();
    ctx.fill();
  } else if (ep === 'kid_balloon') {
    ctx.beginPath();
    ctx.arc(0, -30, 56, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(22, -30);
    ctx.quadraticCurveTo(78, -28, 86, -12);
    ctx.lineTo(18, -16);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
  ctx.restore();

  if (ep === 'kid_balloon' && scoopArm > 0.05) {
    ctx.lineWidth = 58;
    ctx.beginPath();
    ctx.moveTo(-360 + scoopArm * 255, -340);
    ctx.quadraticCurveTo(-220 + scoopArm * 150, -300, -105 + scoopArm * 75, -245);
    ctx.stroke();
  }
}

function drawShadowEpisode(ctx, event, phase, phaseSec, totalCountdownSec, nowSec) {
  const dir = event.enterFrom === 'right' ? -1 : 1;
  const ep = event.episode || 'teen_phone';
  const rng = seededRand(event.seed || 77);

  let personX = VERTEX_X;
  const personY = ANGLE_STAGE_H + 10;
  let bow = 0;
  let armWave = 0;
  let crouch = 0;
  let phoneGlow = 0;
  let walkBob = 0;
  let alpha = 1;
  let scoopArm = 0;

  if (phase === 'countdown') {
    const walkP = clamp01(phaseSec / Math.max(1.2, totalCountdownSec - 0.5));
    const eased = easeInOutQuad(walkP);
    const startX = dir > 0 ? -260 : ANGLE_STAGE_W + 260;
    personX = startX + (VERTEX_X - startX) * eased;
    walkBob = Math.abs(Math.sin(phaseSec * 7.5)) * 16 * (1 - walkP * 0.85);
    phoneGlow = ep === 'teen_phone' ? 0.95 : 0;
  } else if (phase === 'show') {
    const p = clamp01(phaseSec / 5);
    const calmCutoff = ep === 'teen_phone' ? 0.42 : 0.34;
    if (p < calmCutoff) {
      personX = VERTEX_X + Math.sin(nowSec * 1.4) * 10;
      phoneGlow = ep === 'teen_phone' ? 1 : 0;
      bow = 0.08 + Math.sin(nowSec * 2.5) * 0.03;
    } else if (p < 0.56) {
      const sp = (p - calmCutoff) / Math.max(0.08, 0.56 - calmCutoff);
      personX = VERTEX_X + Math.sin(sp * Math.PI) * 28 * dir;
      walkBob = Math.sin(sp * Math.PI) * 28;
      armWave = Math.sin(nowSec * 16) * 0.9;
      bow = 0.22;
      phoneGlow = ep === 'teen_phone' ? 0.55 : 0;
    } else {
      personX = VERTEX_X + Math.sin(nowSec * 4.5) * 24;
      bow = 0.28 + Math.abs(Math.sin(nowSec * 7.5)) * 0.34;
      armWave = Math.sin(nowSec * 14) * 1.0;
      phoneGlow = ep === 'teen_phone' ? 0.45 : 0;
      if (ep === 'kid_balloon') scoopArm = clamp01((p - 0.6) / 0.4);
    }
  } else if (phase === 'pick') {
    const p = clamp01(phaseSec / 1.35);
    const exitX = dir > 0 ? ANGLE_STAGE_W + 340 : -340;
    personX = VERTEX_X + (exitX - VERTEX_X) * Math.pow(p, 1.35);
    crouch = 0.32;
    walkBob = Math.abs(Math.sin(phaseSec * 17)) * 22;
    bow = 0.26;
    alpha = 1 - clamp01((p - 0.72) / 0.28);
    if (alpha <= 0.01) return;
  }

  // Subtle warm cinema projector light cone + vignette + drifting bokeh dust motes
  ctx.save();
  ctx.globalAlpha = alpha * 0.42;
  const beam = ctx.createRadialGradient(VERTEX_X, 120, 40, VERTEX_X, 540, 820);
  beam.addColorStop(0, 'rgba(255, 245, 220, 0.38)');
  beam.addColorStop(0.55, 'rgba(255, 236, 200, 0.08)');
  beam.addColorStop(1, 'rgba(15, 23, 42, 0.3)');
  ctx.fillStyle = beam;
  ctx.fillRect(0, 0, ANGLE_STAGE_W, ANGLE_STAGE_H);

  ctx.fillStyle = 'rgba(255, 250, 232, 0.58)';
  for (let i = 0; i < 30; i++) {
    const mx = ((rng() * ANGLE_STAGE_W) + nowSec * (12 + (i % 5) * 4)) % ANGLE_STAGE_W;
    const my = ((rng() * ANGLE_STAGE_H) + Math.sin(nowSec * 0.8 + i) * 28 + ANGLE_STAGE_H) % ANGLE_STAGE_H;
    const mr = 1.4 + rng() * 3.2;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Draw complete solid silhouette ONCE onto offscreen canvas to eliminate ALL joint/waist overlap seams!
  const off = getShadowOffscreen();
  const octx = off.getContext('2d');
  octx.clearRect(0, 0, ANGLE_STAGE_W, ANGLE_STAGE_H);
  octx.save();
  octx.globalAlpha = 1;
  octx.translate(personX, personY - walkBob);
  octx.scale(dir > 0 ? 1 : -1, 1 - crouch * 0.12);
  octx.fillStyle = '#050810';
  octx.strokeStyle = '#050810';
  octx.lineCap = 'round';
  octx.lineJoin = 'round';
  drawSculptedHuman(octx, ep, bow, armWave, phoneGlow, nowSec, scoopArm);
  octx.restore();

  // Composite 3 smooth optical projector penumbra passes cleanly from the unified silhouette!
  ctx.save();
  ctx.globalAlpha = alpha * 0.38;
  ctx.filter = 'blur(16px)';
  ctx.drawImage(off, 0, 0);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = alpha * 0.55;
  ctx.filter = 'blur(5px)';
  ctx.drawImage(off, 0, 0);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = alpha * 0.90;
  ctx.filter = 'blur(1.8px)';
  ctx.drawImage(off, 0, 0);
  ctx.restore();

  // Faint blue smartphone glow spilling upward onto teen's face & hoodie (or raised hand when waving!)
  if (phoneGlow > 0.05) {
    ctx.save();
    ctx.globalAlpha = alpha * phoneGlow * 0.72;
    const isWave = Math.abs(armWave) > 0.15;
    const gx = personX + (isWave ? 198 * dir : 12 * dir);
    const gy = personY - (isWave ? 575 : 465) - walkBob;
    const pg = ctx.createRadialGradient(gx, gy, 8, gx, gy, 132);
    pg.addColorStop(0, 'rgba(125, 211, 252, 0.96)');
    pg.addColorStop(0.45, 'rgba(56, 189, 248, 0.36)');
    pg.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(gx, gy, 132, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// --- 3. Realistic Punched IPS/LCD Monitor Fracture (Vertical Tear Columns + Dead Blocks + Spiderweb!) ---
function drawBrokenLcd(ctx, event, phase, phaseSec, totalCountdownSec, nowSec) {
  const rng = seededRand(event.seed || 999);
  let alpha = 1;
  let glitchShift = 0;

  if (phase === 'countdown') {
    if (phaseSec < 0.85) return;
    alpha = 1;
    glitchShift = phaseSec < 1.25 ? Math.sin(phaseSec * 90) * 18 : 0;
  } else if (phase === 'pick') {
    const p = clamp01(phaseSec / 0.85);
    glitchShift = Math.sin(phaseSec * 120) * 28 * (1 - p);
    alpha = 1 - p;
    if (alpha <= 0.02) return;
  }

  const flicker = 0.84 + Math.sin(nowSec * 31) * 0.1 + (Math.random() < 0.08 ? 0.14 : 0);
  const cx = VERTEX_X;
  const cy = VERTEX_Y - 14;
  const bRad = typeof event.bRad === 'number' ? event.bRad : 0;
  const tRad = typeof event.tRad === 'number' ? event.tRad : -Math.PI * 0.38;
  const midRad = typeof event.damageBisectorRad === 'number' ? event.damageBisectorRad : (bRad + tRad) * 0.5;
  const maxR = RAY_LEN * 0.74;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(glitchShift, 0);

  // Build enlarged organic jagged shatter polygon aligned along the two rays (leaving outer ~26% tips CRISP!)
  const traceJagged = (scaleR = 1) => {
    const sRng = seededRand((event.seed || 999) + 17);
    const pts = [];
    const n = 28;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const align = Math.max(0, Math.cos(a - bRad), Math.cos(a - tRad), Math.cos(a - midRad));
      const spike = i % 3 === 0 ? 1.1 : i % 2 === 0 ? 0.85 : 0.98;
      const r = Math.min(maxR, (232 + align * 192 + (sRng() - 0.35) * 62) * spike) * scaleR;
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
  };

  // Soft green/magenta backlight bleed clipped to jagged fracture polygon (zero round halo!)
  ctx.save();
  traceJagged(1.04);
  ctx.clip();
  const bleed = ctx.createRadialGradient(cx, cy, 32, cx, cy, maxR * 1.04);
  bleed.addColorStop(0, 'rgba(0, 0, 0, 0.94)');
  bleed.addColorStop(0.55, `rgba(16, 185, 129, ${0.42 * flicker})`);
  bleed.addColorStop(0.8, `rgba(217, 70, 239, ${0.24 * flicker})`);
  bleed.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = bleed;
  ctx.fillRect(cx - maxR * 1.15, cy - maxR * 1.15, maxR * 2.3, maxR * 2.3);
  ctx.restore();

  // Sharp vertical torn gate-driver dead-pixel columns rising cleanly from cracked area (classic smashed TV!)
  const stripeColors = ['#00FF6A', '#22D3EE', '#D946EF', '#10B981', '#020617', '#FFFFFF', '#4ADE80', '#38BDF8'];
  ctx.save();
  for (let i = 0; i < 52; i++) {
    const colW = 2 + Math.floor(rng() * 12);
    const x = cx + (rng() - 0.5) * 680;
    const distX = Math.abs(x - cx);
    if (distX > 335) continue;
    const upLen = Math.max(120, (410 - distX * 0.72) * (0.68 + rng() * 0.46));
    const downLen = Math.min(ANGLE_STAGE_H - cy - 8, 150 + rng() * 110);
    const col = stripeColors[Math.floor(rng() * stripeColors.length)];
    ctx.fillStyle = col;
    ctx.globalAlpha = alpha * (0.34 + rng() * 0.58) * flicker;
    ctx.fillRect(x, cy - upLen, colW, upLen + downLen);
  }
  ctx.restore();

  // Jagged stepped rectangular dead-LCD corrupted blocks around vertex
  ctx.save();
  for (let i = 0; i < 28; i++) {
    const bw = 22 + rng() * 88;
    const bh = 10 + rng() * 32;
    const bx = cx + (rng() - 0.5) * 520 - bw * 0.5;
    const by = cy + (rng() - 0.5) * 410 - bh * 0.5;
    if (Math.hypot(bx + bw / 2 - cx, by + bh / 2 - cy) > maxR * 0.88) continue;
    ctx.fillStyle = stripeColors[Math.floor(rng() * stripeColors.length)];
    ctx.globalAlpha = alpha * (0.55 + rng() * 0.42);
    ctx.fillRect(bx, by, bw, bh);
  }
  ctx.restore();

  // Clipped interior high-density broken RGB subpixel mesh & leaking black liquid-crystal ink pool!
  ctx.save();
  traceJagged(0.95);
  ctx.clip();

  for (let x = cx - 440; x < cx + 440; x += 3) {
    const c = stripeColors[Math.floor(rng() * stripeColors.length)];
    ctx.fillStyle = c;
    ctx.globalAlpha = alpha * (0.32 + rng() * 0.48) * flicker;
    ctx.fillRect(x, cy - 420, 2, 840);
  }

  // Deep organic leaking black LCD liquid crystal pool
  ctx.globalAlpha = alpha * 0.98;
  const inkPts = 16;
  ctx.beginPath();
  for (let i = 0; i < inkPts; i++) {
    const a = (i / inkPts) * Math.PI * 2;
    const r = Math.min(410, 180 + (rng() - 0.4) * 54 + (Math.cos(a - midRad) > 0 ? 52 : 0));
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const inkG = ctx.createRadialGradient(cx, cy, 18, cx, cy, 270);
  inkG.addColorStop(0, '#000000');
  inkG.addColorStop(0.76, '#020617');
  inkG.addColorStop(0.92, 'rgba(16, 185, 129, 0.9)');
  inkG.addColorStop(1, 'rgba(34, 211, 238, 0.4)');
  ctx.fillStyle = inkG;
  ctx.fill();

  // Subtle horizontal LCD scanlines
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  for (let y = cy - 430; y < cy + 430; y += 5) {
    ctx.fillRect(cx - 440, y, 880, 1.5);
  }
  ctx.restore();

  // Crisp glowing spiderweb fracture cracks + concentric shock rings radiating off impact point
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.shadowColor = 'rgba(0, 255, 150, 0.85)';
  ctx.shadowBlur = 9;
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + (rng() - 0.5) * 0.32;
    const len = Math.min(maxR * 0.98, 220 + rng() * 140);
    ctx.lineWidth = i % 3 === 0 ? 3.2 : 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 1; s <= 4; s++) {
      const f = s / 4;
      const jit = (rng() - 0.5) * 28;
      ctx.lineTo(
        cx + Math.cos(a) * len * f - Math.sin(a) * jit,
        cy + Math.sin(a) * len * f + Math.cos(a) * jit
      );
    }
    ctx.stroke();
  }
  // Concentric fractured glass arcs
  [30, 68, 124].forEach((rr, idx) => {
    ctx.lineWidth = idx === 0 ? 3.5 : 1.7;
    ctx.beginPath();
    ctx.arc(cx, cy, rr, rng() * 0.5, Math.PI * 2 - rng() * 0.4);
    ctx.stroke();
  });
  ctx.restore();

  ctx.restore();
}

// --- 4. Realistic Backlit Fuzzy House Cat Sitting Over Vertex ---
function drawCat(ctx, event, phase, phaseSec, totalCountdownSec, nowSec) {
  const dir = event.enterFrom === 'right' ? -1 : 1;
  let yOff = 0;
  let xOff = 0;
  let alpha = 1;

  if (phase === 'countdown') {
    const p = clamp01((phaseSec - 0.6) / 0.72);
    if (p <= 0) return;
    yOff = (1 - easeOutBack(p)) * 410;
    xOff = (1 - p) * -190 * dir;
  } else if (phase === 'pick') {
    const p = clamp01(phaseSec / 0.95);
    yOff = Math.pow(p, 1.8) * 440;
    xOff = p * 220 * dir;
    alpha = 1 - clamp01((p - 0.65) / 0.35);
    if (alpha <= 0.01) return;
  }

  const isTabby = event.coat === 'tabby';
  const furBase = isTabby ? '#281E17' : '#0F131E';
  const furMid = isTabby ? '#5C402C' : '#1E293B';
  const furRim = isTabby ? '#E3B07A' : '#CBD5E1';
  const breathe = Math.sin(nowSec * 2.4) * 5;
  const tailWag = Math.sin(nowSec * 2.6) * 46;
  const earTwitch = Math.sin(nowSec * 7.5) > 0.96 ? 0.22 : 0;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(VERTEX_X + xOff, VERTEX_Y + 245 + yOff);
  ctx.scale(1.34, 1.34);

  // Soft studio contact shadow underneath paws
  ctx.save();
  ctx.filter = 'blur(8px)';
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 195, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Softly swaying furry curved tail
  ctx.save();
  ctx.strokeStyle = furBase;
  ctx.lineWidth = 46;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(118, -36);
  ctx.bezierCurveTo(248, -68, 282 + tailWag, -252, 224 + tailWag * 1.15, -372);
  ctx.stroke();
  ctx.strokeStyle = furRim;
  ctx.globalAlpha = alpha * 0.28;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(135, -52);
  ctx.bezierCurveTo(248, -82, 268 + tailWag, -252, 212 + tailWag * 1.15, -370);
  ctx.stroke();
  ctx.restore();

  // Sculpted organic sitting cat body (rounded haunches, sloped chest, tucked neck!)
  const traceCatBody = () => {
    ctx.beginPath();
    ctx.moveTo(-155, 8);
    ctx.bezierCurveTo(-195, -88, -162, -218, -96, -296 + breathe * 0.6); // left haunch -> shoulder
    ctx.bezierCurveTo(-68, -328 + breathe, -44, -346 + breathe, -44, -352 + breathe);
    ctx.lineTo(44, -352 + breathe);
    ctx.bezierCurveTo(44, -346 + breathe, 68, -328 + breathe, 96, -296 + breathe * 0.6); // right shoulder -> haunch
    ctx.bezierCurveTo(162, -218, 195, -88, 155, 8);
    ctx.closePath();
  };

  // Backlit rim halo glow around fur silhouette
  ctx.save();
  ctx.shadowColor = furRim;
  ctx.shadowBlur = 16;
  traceCatBody();
  ctx.fillStyle = furBase;
  ctx.fill();
  ctx.restore();

  // Soft fur gradient shading
  const bodyG = ctx.createRadialGradient(-24, -220, 28, 0, -140, 235);
  bodyG.addColorStop(0, furMid);
  bodyG.addColorStop(1, furBase);
  traceCatBody();
  ctx.fillStyle = bodyG;
  ctx.fill();

  // Fluffy tuxedo chest ruff
  if (!isTabby) {
    ctx.fillStyle = 'rgba(241, 245, 249, 0.9)';
    ctx.beginPath();
    ctx.moveTo(-48, -285 + breathe);
    ctx.quadraticCurveTo(0, -305 + breathe, 48, -285 + breathe);
    ctx.quadraticCurveTo(64, -195, 0, -160);
    ctx.quadraticCurveTo(-64, -195, -48, -285 + breathe);
    ctx.fill();
  }

  // Sculpted cat paws tucked cleanly at base
  [-48, 48].forEach((px) => {
    ctx.fillStyle = isTabby ? furBase : '#F1F5F9';
    ctx.beginPath();
    ctx.ellipse(px, -4, 34, 22, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // Sculpted cat head with cheek fluff + natural ears
  ctx.save();
  ctx.translate(0, -396 + breathe);
  ctx.shadowColor = furRim;
  ctx.shadowBlur = 12;
  ctx.fillStyle = furBase;
  ctx.beginPath();
  ctx.moveTo(-108, -10);
  ctx.bezierCurveTo(-114, -68, -66, -104, 0, -102);
  ctx.bezierCurveTo(66, -104, 114, -68, 108, -10);
  ctx.bezierCurveTo(106, 48, 52, 82, 0, 82);
  ctx.bezierCurveTo(-52, 82, -106, 48, -108, -10);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;

  // Pointed curved fur ears
  const drawEar = (side, rot) => {
    ctx.save();
    ctx.translate(side * 66, -68);
    ctx.rotate(rot);
    ctx.fillStyle = furBase;
    ctx.beginPath();
    ctx.moveTo(side * -38, 22);
    ctx.quadraticCurveTo(side * 10, -76, side * 32, -68);
    ctx.quadraticCurveTo(side * 52, -10, side * 28, 36);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = isTabby ? 'rgba(227,176,122,0.22)' : 'rgba(203,213,225,0.16)';
    ctx.beginPath();
    ctx.moveTo(side * -14, 12);
    ctx.lineTo(side * 22, -46);
    ctx.lineTo(side * 16, 20);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawEar(-1, -0.06 - earTwitch);
  drawEar(1, 0.06);

  // Subtle rim-lit whiskers!
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.56)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  [-1, 1].forEach((s) => {
    [[8, 152, 0], [18, 168, 14], [28, 148, 30]].forEach(([y0, len, drop]) => {
      ctx.beginPath();
      ctx.moveTo(s * 68, y0);
      ctx.quadraticCurveTo(s * (68 + len * 0.5), y0 - 4 + drop * 0.3, s * (68 + len), y0 + drop);
      ctx.stroke();
    });
  });

  // Blinking luminous amber-green glass eyes with window catchlights!
  const bc = nowSec % 2.9;
  const eyeH = bc > 2.65 && bc < 2.82 ? 0.1 : 1;
  [-44, 44].forEach((ex) => {
    ctx.save();
    ctx.translate(ex, -8);
    ctx.scale(1, eyeH);
    const eg = ctx.createRadialGradient(0, -4, 3, 0, 0, 24);
    eg.addColorStop(0, '#FEF08A');
    eg.addColorStop(0.58, '#F59E0B');
    eg.addColorStop(1, '#78350F');
    ctx.fillStyle = eg;
    ctx.shadowColor = 'rgba(251, 191, 36, 0.72)';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.ellipse(0, 0, 24, 19, ex < 0 ? 0.08 : -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#090D16';
    ctx.beginPath();
    ctx.ellipse(0, 0, 6, 15.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(-6, -6, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  ctx.restore(); // head
  ctx.restore();
}

// --- 5. Textured Curled Sticky Note + Scotch Tape + Visible Buzzing Fly ---
const NOTE_TONES = {
  yellow: { bg: '#FEF08A', fold: '#CA8A04', ink: '#713F12' },
  pink: { bg: '#FBCFE8', fold: '#DB2777', ink: '#831843' },
  mint: { bg: '#BBF7D0', fold: '#16A34A', ink: '#14532D' },
};

function drawStickyNote(ctx, event, phase, phaseSec, totalCountdownSec, nowSec) {
  const tone = NOTE_TONES[event.noteTone] || NOTE_TONES.yellow;
  let scale = 1;
  let rot = -0.075;
  let offX = 0;
  let offY = 0;
  let alpha = 1;

  if (phase === 'countdown') {
    const p = clamp01((phaseSec - 0.75) / 0.36);
    if (p <= 0) return;
    scale = 1.65 - 0.65 * easeOutBack(p);
    rot = -0.22 + 0.145 * p;
  } else if (phase === 'pick') {
    const p = clamp01(phaseSec / 1.05);
    offX = Math.pow(p, 1.7) * 420;
    offY = -Math.pow(p, 1.4) * 320;
    rot = -0.075 + p * 0.95;
    alpha = 1 - clamp01((p - 0.55) / 0.45);
    if (alpha <= 0.01) return;
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(VERTEX_X + offX, VERTEX_Y - 122 + offY);
  ctx.rotate(rot);
  ctx.scale(scale, scale);

  const w = 620;
  const h = 556;

  // Curled realistic paper drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.38)';
  ctx.shadowBlur = 36;
  ctx.shadowOffsetX = 16;
  ctx.shadowOffsetY = 26;

  const pg = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  pg.addColorStop(0, '#FFFBEB');
  pg.addColorStop(0.18, tone.bg);
  pg.addColorStop(1, tone.bg);
  ctx.fillStyle = pg;
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2);
  ctx.lineTo(w / 2, -h / 2);
  ctx.lineTo(w / 2, h / 2 - 58);
  ctx.quadraticCurveTo(w / 2 - 32, h / 2 - 10, w / 2 - 80, h / 2 + 10);
  ctx.lineTo(-w / 2, h / 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Top adhesive band shading + translucent matte Scotch tape strip
  ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
  ctx.fillRect(-w / 2, -h / 2, w, 78);
  ctx.save();
  ctx.translate(0, -h / 2 - 6);
  ctx.rotate(0.045);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.54)';
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.lineWidth = 2;
  ctx.fillRect(-105, -31, 210, 62);
  ctx.strokeRect(-105, -31, 210, 62);
  ctx.restore();

  // Curled bottom-right dog-ear corner shadow
  const cg = ctx.createLinearGradient(w / 2 - 115, h / 2 - 96, w / 2, h / 2);
  cg.addColorStop(0, 'rgba(255,255,255,0)');
  cg.addColorStop(1, tone.fold);
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 115, h / 2);
  ctx.lineTo(w / 2, h / 2 - 92);
  ctx.lineTo(w / 2, h / 2 - 58);
  ctx.quadraticCurveTo(w / 2 - 32, h / 2 - 10, w / 2 - 80, h / 2 + 10);
  ctx.closePath();
  ctx.fill();

  // Coffee mug stain ring + subtle paper grain specks
  ctx.strokeStyle = 'rgba(120, 53, 15, 0.16)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(135, 118, 92, 0, Math.PI * 2);
  ctx.stroke();

  const grng = seededRand(event.seed || 515);
  ctx.fillStyle = 'rgba(120, 53, 15, 0.08)';
  for (let i = 0; i < 85; i++) {
    ctx.fillRect((grng() - 0.5) * (w - 38), (grng() - 0.5) * (h - 38), 2.5, 2.5);
  }

  // Clean non-overlapping scribbles tucked beneath "OOPS!"
  ctx.strokeStyle = tone.ink;
  ctx.globalAlpha = alpha * 0.45;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-195, 92);
  ctx.lineTo(90, 84);
  ctx.moveTo(-195, 142);
  ctx.lineTo(28, 136);
  ctx.stroke();
  ctx.globalAlpha = alpha;

  // Bold handwritten "OOPS!" marker stamp
  ctx.fillStyle = tone.ink;
  ctx.font = '900 142px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('OOPS!', 0, -32);

  ctx.restore();

  // Always-visible buzzing fly with fluttering translucent wings & motion loop!
  if (phase === 'show') {
    const tFly = nowSec + (phaseSec || 0);
    const fx = VERTEX_X + 310 + Math.sin(tFly * 3.4) * 110;
    const fy = VERTEX_Y - 255 + Math.cos(tFly * 4.8) * 95;

    ctx.save();
    // Faint flight path dashes
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.arc(VERTEX_X + 310, VERTEX_Y - 255, 98, tFly * 2 - 1.4, tFly * 2 - 0.25);
    ctx.stroke();
    ctx.setLineDash([]);

    // Translucent fluttering wings
    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.lineWidth = 1.5;
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.ellipse(fx + side * 12, fy - 12, 18, 8, side * (0.52 + Math.sin(tFly * 58) * 0.28), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    // Fly body
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.ellipse(fx, fy, 15, 9, Math.sin(tFly * 12) * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7F1D1D';
    ctx.beginPath();
    ctx.arc(fx + 10, fy - 2, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function AngleRound5Overlay({
  event,
  phase,
  phaseStartedAt,
  countdownMs = 3800,
  clockOffsetMs = 0,
  demoElapsedMs = null,
}) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!event) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = null;
    const draw = () => {
      const nowMs = Date.now() + clockOffsetMs;
      const nowSec = performance.now() / 1000;
      const phaseSec = demoElapsedMs !== null
        ? demoElapsedMs / 1000
        : Math.max(0, (nowMs - (phaseStartedAt || nowMs)) / 1000);
      const totalCountdownSec = countdownMs / 1000;

      ctx.clearRect(0, 0, ANGLE_STAGE_W, ANGLE_STAGE_H);

      if (event.type === 'goo') {
        drawGoo(ctx, event, phase, phaseSec, totalCountdownSec, nowSec);
      } else if (event.type === 'shadow') {
        drawShadowEpisode(ctx, event, phase, phaseSec, totalCountdownSec, nowSec);
      } else if (event.type === 'broken_lcd') {
        drawBrokenLcd(ctx, event, phase, phaseSec, totalCountdownSec, nowSec);
      } else if (event.type === 'cat') {
        drawCat(ctx, event, phase, phaseSec, totalCountdownSec, nowSec);
      } else if (event.type === 'sticky_note') {
        drawStickyNote(ctx, event, phase, phaseSec, totalCountdownSec, nowSec);
      }

      if (demoElapsedMs === null) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [event, phase, phaseStartedAt, countdownMs, clockOffsetMs, demoElapsedMs]);

  if (!event) return null;

  return (
    <canvas
      ref={canvasRef}
      width={ANGLE_STAGE_W}
      height={ANGLE_STAGE_H}
      className="ag-round5-canvas"
      data-event-type={event.type}
      aria-hidden="true"
    />
  );
}
