import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { EXACT_VECTORS } from '../../data/exactVectors.js';
import { getPlayerColor } from '../../data/colors.js';

const NUM_ROWS = 12;
const NUM_COLS = 25;
const ARENA_WIDTH = 28;
const CROWD_Z_FRONT = 1.45;
const CROWD_Z_BACK = 14.8;

function seededRand(seed) {
  let s = (Math.abs(seed | 0) || 4242) % 2147483647;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createMascotGlowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Soft inner crystal bulb background glow
  const rad = ctx.createRadialGradient(128, 128, 18, 128, 128, 122);
  rad.addColorStop(0, 'rgba(255,255,255,1)');
  rad.addColorStop(0.68, 'rgba(255,255,255,0.92)');
  rad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 256, 256);

  // Draw Win Kim's exact ilo ocio mascot face from exactVectors.js centered cleanly inside the ARMY-bomb globe!
  const m = EXACT_VECTORS.mascot;
  const vb = m.viewBox.split(/\s+/).map(Number);
  const scale = 142 / Math.max(vb[2] || 100, vb[3] || 100);
  ctx.save();
  ctx.translate(128 - (vb[0] + vb[2] / 2) * scale, 128 - (vb[1] + vb[3] / 2) * scale);
  ctx.scale(scale, scale);
  const ring = new Path2D(m.paths[0].d);
  const eye1 = new Path2D(m.paths[1].d);
  const eye2 = new Path2D(m.paths[2].d);
  ctx.fillStyle = '#0F172A';
  ctx.fill(ring, 'evenodd');
  ctx.fill(eye1);
  ctx.fill(eye2);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createHaloSpriteTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.68)');
  g.addColorStop(0.62, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createLedBackdropTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return { canvas, ctx, tex };
}

function isTimeInsideEvents(events, elapsedMs) {
  if (!Array.isArray(events) || elapsedMs < 0) return false;
  for (let i = 0; i < events.length; i++) {
    if (elapsedMs >= events[i].startMs && elapsedMs <= events[i].endMs) return true;
  }
  return false;
}

function ConcertFallback2D({ players, crowdSlots, phase, songColor, targetNotes, roundResults, playbackElapsedRef, beatLivePressRef }) {
  const cRef = useRef(null);
  useEffect(() => {
    const canvas = cRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let raf = null;
    const tick = () => {
      const w = canvas.width;
      const h = canvas.height;
      const t = performance.now() / 1000;
      const elapsed = playbackElapsedRef?.current ?? -1;
      const crowdHot = (phase === 'listen' || phase === 'reveal') && isTimeInsideEvents(targetNotes, elapsed);

      ctx.fillStyle = '#070914';
      ctx.fillRect(0, 0, w, h);

      // Glowing stage top half
      const sg = ctx.createRadialGradient(w * 0.5, h * 0.22, 30, w * 0.5, h * 0.22, w * 0.45);
      sg.addColorStop(0, songColor || '#EF477A');
      sg.addColorStop(1, 'rgba(7,9,20,0)');
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, w, h * 0.52);
      ctx.globalAlpha = 1;

      ctx.fillStyle = '#141B2D';
      ctx.fillRect(w * 0.14, h * 0.34, w * 0.72, 24);

      // K-pop idol silhouettes on stage
      const pList = players || [];
      pList.forEach((_, i) => {
        const ix = w * (0.28 + ((i + 0.5) / Math.max(1, pList.length)) * 0.44);
        const iy = h * 0.34 - 28 - Math.abs(Math.sin(t * 4.5 + i)) * 12;
        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.arc(ix, iy - 22, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(ix - 9, iy - 8, 18, 34);
      });

      // 300 crowd lightsticks
      for (let r = 0; r < NUM_ROWS; r++) {
        for (let c = 0; c < NUM_COLS; c++) {
          const x = w * (0.04 + ((c + 0.5) / NUM_COLS) * 0.92);
          const y = h * (0.44 + (r / NUM_ROWS) * 0.5) - (crowdHot ? 14 : 0);
          ctx.fillStyle = crowdHot ? '#FFFFFF' : 'rgba(226,232,240,0.28)';
          ctx.beginPath();
          ctx.arc(x, y, crowdHot ? 7 : 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Highlight player lightsticks in their exact colors
      pList.forEach((p) => {
        const slot = crowdSlots?.[p.id];
        if (!slot) return;
        const hex = getPlayerColor(p.colorIndex)?.hex || '#EF477A';
        const res = roundResults?.find((rr) => rr.playerId === p.id);
        let active = false;
        if (phase === 'listen') active = crowdHot;
        else if (phase === 'tap') active = Boolean(beatLivePressRef?.current?.[p.id]);
        else if (phase === 'reveal') active = isTimeInsideEvents(res?.events || [], elapsed);

        const x = w * (0.04 + slot.xNorm * 0.92);
        const y = h * (0.44 + (slot.row / NUM_ROWS) * 0.5) - (active ? 26 : 0);
        ctx.save();
        ctx.fillStyle = hex;
        ctx.shadowColor = hex;
        ctx.shadowBlur = active ? 28 : 10;
        ctx.beginPath();
        ctx.arc(x, y, active ? 13 : 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [players, crowdSlots, phase, songColor, targetNotes, roundResults, playbackElapsedRef, beatLivePressRef]);

  return <canvas ref={cRef} width={1280} height={720} className="bg-concert-canvas" data-renderer="fallback2d" />;
}

export default function ConcertStage3D({
  players = [],
  crowdSlots = {},
  phase = 'intro',
  isDrumrolling = false,
  songColor = '#EF477A',
  bpm = 132,
  targetNotes = [],
  roundResults = [],
  playbackElapsedRef,
  beatLivePressRef,
}) {
  const containerRef = useRef(null);
  const [webglFailed, setWebglFailed] = useState(false);

  // Keep fresh props accessible inside the continuous 60fps Three.js RAF loop without rebuilding the scene!
  const liveRef = useRef({});
  liveRef.current = {
    players,
    crowdSlots,
    phase,
    isDrumrolling,
    songColor,
    bpm,
    targetNotes,
    roundResults,
    playbackElapsedRef,
    beatLivePressRef,
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
        alpha: false,
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.domElement.className = 'bg-concert-canvas';
    renderer.domElement.setAttribute('data-renderer', 'threejs');
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#060812');
    scene.fog = new THREE.FogExp2('#070A16', 0.022);

    const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.2, 120);
    camera.position.set(0, 13.8, 25.8);
    camera.lookAt(0, 1.4, 2.9);

    // Arena Ambient & Key Lighting
    const hemi = new THREE.HemisphereLight('#818CF8', '#090D16', 0.72);
    scene.add(hemi);
    const stageSpot = new THREE.DirectionalLight('#FFFFFF', 1.45);
    stageSpot.position.set(0, 18, 8);
    scene.add(stageSpot);
    const stageRim = new THREE.PointLight('#EF477A', 28, 36, 1.6);
    stageRim.position.set(0, 7, -5.5);
    scene.add(stageRim);

    // Dark Reflective Arena Floor
    const floorGeo = new THREE.PlaneGeometry(80, 60);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#0A0E1B',
      roughness: 0.34,
      metalness: 0.52,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    scene.add(floor);

    // Elevated Multi-Tier Concert Stage (Top Half of Viewport)
    const stageGroup = new THREE.Group();
    const deckMat = new THREE.MeshStandardMaterial({
      color: '#141B30',
      roughness: 0.25,
      metalness: 0.7,
    });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(20, 1.6, 8.2), deckMat);
    deck.position.set(0, 0.8, -6.2);
    stageGroup.add(deck);

    // Glowing front runway edge strip
    const edgeMat = new THREE.MeshBasicMaterial({ color: songColor });
    const edgeStrip = new THREE.Mesh(new THREE.BoxGeometry(20.1, 0.22, 0.25), edgeMat);
    edgeStrip.position.set(0, 1.54, -2.05);
    stageGroup.add(edgeStrip);

    // Short T-thrust runway jutting toward the audience
    const thrust = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.45, 3.6), deckMat);
    thrust.position.set(0, 0.725, -1.6);
    stageGroup.add(thrust);
    const thrustEdge = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.2, 0.2), edgeMat);
    thrustEdge.position.set(0, 1.38, 0.25);
    stageGroup.add(thrustEdge);

    // Animated LED Screen Backdrop
    const led = createLedBackdropTexture();
    const ledMat = new THREE.MeshBasicMaterial({ map: led.tex });
    const ledScreen = new THREE.Mesh(new THREE.PlaneGeometry(19.6, 7.6), ledMat);
    ledScreen.position.set(0, 5.4, -10.1);
    stageGroup.add(ledScreen);

    // LED side pillar wings
    const wingMat = new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.8, roughness: 0.3 });
    [-10.4, 10.4].forEach((px) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 9.2, 1.2), wingMat);
      pillar.position.set(px, 4.6, -9.8);
      stageGroup.add(pillar);
    });

    // Overhead Metallic Lighting Truss
    const truss = new THREE.Mesh(new THREE.BoxGeometry(23, 0.55, 0.8), wingMat);
    truss.position.set(0, 10.4, -6.4);
    stageGroup.add(truss);

    // 6 Volumetric Sweeping Concert Spotlight Cones
    const beamCones = [];
    const beamGeo = new THREE.ConeGeometry(3.4, 15, 18, 1, true);
    beamGeo.translate(0, -7.5, 0);
    const beamColors = ['#EF477A', '#F5831F', '#FFC82C', '#7AC79B', '#4F66B0', '#EF477A'];
    for (let b = 0; b < 6; b++) {
      const bm = new THREE.MeshBasicMaterial({
        color: beamColors[b % beamColors.length],
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const cone = new THREE.Mesh(beamGeo, bm);
      cone.position.set(-9.5 + b * 3.8, 10.3, -6.2);
      stageGroup.add(cone);
      beamCones.push(cone);
    }
    scene.add(stageGroup);

    // Stylized 3D K-Pop Idol Members on Stage (count === players.length!)
    const idolGroup = new THREE.Group();
    const idolMeshes = [];
    const orderedPlayers = (players || []).slice().sort((a, b) => (a.number || 0) - (b.number || 0));
    const idolCount = Math.max(1, orderedPlayers.length);
    const idolMatBody = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.35, metalness: 0.25 });
    const idolMatHead = new THREE.MeshStandardMaterial({ color: '#FFE4E6', roughness: 0.5 });

    for (let i = 0; i < idolCount; i++) {
      const p = orderedPlayers[i];
      const accent = new THREE.Color(getPlayerColor(p?.colorIndex)?.hex || '#EF477A');
      const m = new THREE.Group();
      const spread = Math.min(13.5, idolCount * 2.2);
      const ix = idolCount === 1 ? 0 : -spread / 2 + (i / (idolCount - 1)) * spread;
      m.position.set(ix, 1.62, -5.6 + (i % 2 === 0 ? 0.55 : -0.35));

      // Torso jacket with subtle player accent sash
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 1.35, 10), idolMatBody);
      torso.position.y = 1.48;
      m.add(torso);
      const jacket = new THREE.Mesh(
        new THREE.BoxGeometry(0.84, 0.28, 0.52),
        new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.45 })
      );
      jacket.position.y = 1.9;
      m.add(jacket);

      // Legs
      [-0.18, 0.18].forEach((lx) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.85, 8), wingMat);
        leg.position.set(lx, 0.44, 0);
        m.add(leg);
      });

      // Head + mic headset highlight
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), idolMatHead);
      head.position.y = 2.52;
      m.add(head);

      // Dancing arms
      const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.85, 8), idolMatBody);
      armL.position.set(-0.52, 2.02, 0.12);
      m.add(armL);
      const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.85, 8), idolMatBody);
      armR.position.set(0.52, 2.02, 0.12);
      m.add(armR);

      idolGroup.add(m);
      idolMeshes.push({ group: m, armL, armR, baseY: 1.62, phaseOffset: i * 0.72 });
    }
    scene.add(idolGroup);

    // --- Shared Textures for ARMY-Bomb Lightsticks featuring Win Kim's EXACT mascot face! ---
    const mascotTex = createMascotGlowTexture();
    const haloTex = createHaloSpriteTexture();

    // --- Build 300-Person Audience Grid (12 rows × 25 cols), replacing player slots with Hero meshes! ---
    const rng = seededRand(8881);
    const playerSlotLookup = new Map();
    orderedPlayers.forEach((p) => {
      const slot = crowdSlots?.[p.id];
      if (slot) {
        let key = `${slot.row}_${slot.col}`;
        // Guarantee no two players share the exact same grid cell
        while (playerSlotLookup.has(key)) {
          key = `${slot.row}_${(slot.col + 1) % NUM_COLS}`;
        }
        playerSlotLookup.set(key, p);
      }
    });

    const npcMeta = [];
    const playerHeroes = [];

    const bodyGeo = new THREE.CylinderGeometry(0.28, 0.36, 1.05, 8);
    const headGeo = new THREE.SphereGeometry(0.25, 10, 8);
    const handleGeo = new THREE.CylinderGeometry(0.042, 0.052, 0.42, 8);
    const collarGeo = new THREE.CylinderGeometry(0.085, 0.072, 0.08, 10);
    const globeGeo = new THREE.SphereGeometry(0.185, 12, 10);
    const mascotPlaneGeo = new THREE.PlaneGeometry(0.26, 0.26);

    const silhouetteMat = new THREE.MeshStandardMaterial({ color: '#111624', roughness: 0.85, metalness: 0.1 });
    const collarMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', metalness: 0.88, roughness: 0.22 });
    const handleMat = new THREE.MeshStandardMaterial({ color: '#090D16', roughness: 0.4 });
    const npcGlobeMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.36,
    });
    const npcFaceMat = new THREE.MeshBasicMaterial({
      map: mascotTex,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });

    const seatCoords = [];
    for (let r = 0; r < NUM_ROWS; r++) {
      const z = CROWD_Z_FRONT + (r / (NUM_ROWS - 1)) * (CROWD_Z_BACK - CROWD_Z_FRONT);
      for (let c = 0; c < NUM_COLS; c++) {
        const xNorm = (c + 0.5) / NUM_COLS;
        const x = (xNorm - 0.5) * ARENA_WIDTH + (rng() - 0.5) * 0.48;
        const zr = z + (rng() - 0.5) * 0.46;
        const hScale = 0.92 + rng() * 0.2;
        const key = `${r}_${c}`;
        const owner = playerSlotLookup.get(key) || null;
        if (owner) {
          seatCoords.push({ x, z: zr, hScale, owner });
        } else {
          npcMeta.push({
            x,
            z: zr,
            hScale,
            phase: rng() * Math.PI * 2,
            amp: 0.85 + rng() * 0.35,
            jump: 0,
          });
        }
      }
    }

    // Build NPC InstancedMeshes (~292-298 audience members in one crisp GPU draw call!)
    const npcCount = npcMeta.length;
    const npcBodies = new THREE.InstancedMesh(bodyGeo, silhouetteMat, npcCount);
    const npcHeads = new THREE.InstancedMesh(headGeo, silhouetteMat, npcCount);
    const npcHandles = new THREE.InstancedMesh(handleGeo, handleMat, npcCount);
    const npcCollars = new THREE.InstancedMesh(collarGeo, collarMat, npcCount);
    const npcGlobes = new THREE.InstancedMesh(globeGeo, npcGlobeMat, npcCount);
    const npcFaces = new THREE.InstancedMesh(mascotPlaneGeo, npcFaceMat, npcCount);
    scene.add(npcBodies, npcHeads, npcHandles, npcCollars, npcGlobes, npcFaces);

    // Subtle white glow halo instanced sprites for crisp stadium white-sea wave
    const npcHaloGeo = new THREE.PlaneGeometry(0.95, 0.95);
    const npcHaloMat = new THREE.MeshBasicMaterial({
      map: haloTex,
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const npcHalos = new THREE.InstancedMesh(npcHaloGeo, npcHaloMat, npcCount);
    scene.add(npcHalos);

    // Build Dedicated Hero Player Lightsticks (BTS ARMY-bomb globe + exact ilo ocio mascot face + player color!)
    const playerHaloMatBase = {
      map: haloTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    };

    seatCoords.forEach(({ x, z, hScale, owner }) => {
      const pc = getPlayerColor(owner.colorIndex);
      const hex = pc ? pc.hex : '#EF477A';
      const pColor = new THREE.Color(hex);

      const g = new THREE.Group();
      g.position.set(x, 0, z);

      // Slightly larger recognizable player silhouette with subtle colored shoulder ring
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.42, 1.24 * hScale, 10),
        new THREE.MeshStandardMaterial({ color: '#1E293B', emissive: pColor, emissiveIntensity: 0.18 })
      );
      body.position.y = 0.62 * hScale;
      g.add(body);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), new THREE.MeshStandardMaterial({ color: '#0F172A' }));
      head.position.y = 1.48 * hScale;
      g.add(head);

      // BTS ARMY-Bomb-style hero lightstick raised overhead!
      const stick = new THREE.Group();
      stick.position.set(0.36, 1.98 * hScale, -0.05);

      const hMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.62, 10), handleMat);
      hMesh.position.y = 0.0;
      stick.add(hMesh);

      const cMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.11, 0.12, 12), collarMat);
      cMesh.position.y = 0.34;
      stick.add(cMesh);

      // Outer crystal dome glowing in EXACT player color!
      const globeMat = new THREE.MeshBasicMaterial({
        color: pColor,
        transparent: true,
        opacity: 0.92,
      });
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.31, 16, 14), globeMat);
      globe.position.y = 0.65;
      stick.add(globe);

      // Inner crisp ilo ocio mascot face facing the camera!
      const faceMat = new THREE.MeshBasicMaterial({
        map: mascotTex,
        color: pColor,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.46), faceMat);
      face.position.set(0, 0.65, 0.32);
      stick.add(face);

      // Huge radiant colored bloom halo
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ ...playerHaloMatBase, color: pColor, opacity: 0.48 }));
      halo.position.set(0, 0.65, 0);
      halo.scale.set(1.7, 1.7, 1);
      stick.add(halo);

      // Real local point light illuminating nearby dark fans in the player's color!
      const pLight = new THREE.PointLight(pColor, 2.8, 5.2, 1.8);
      pLight.position.set(0, 0.72, 0.1);
      stick.add(pLight);

      g.add(stick);
      scene.add(g);

      playerHeroes.push({
        playerId: owner.id,
        group: g,
        stick,
        globeMat,
        face,
        halo,
        pLight,
        jump: 0,
      });
    });

    // ResizeObserver for crisp full-stage fit
    const setSize = () => {
      const w = container.clientWidth || 1280;
      const h = container.clientHeight || 720;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    setSize();
    const ro = new ResizeObserver(setSize);
    ro.observe(container);

    const dummy = new THREE.Object3D();
    const globeWorld = new THREE.Vector3();
    const toCam = new THREE.Vector3();
    let rafId = null;
    let lastTime = performance.now();
    let ledDrawAccum = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;
      const tSec = now / 1000;

      const cur = liveRef.current;
      const curPhase = cur.phase;
      const elapsed = cur.playbackElapsedRef?.current ?? -1;
      const beatFreq = (cur.bpm || 132) / 60;
      const beatPulse = Math.pow(0.5 + 0.5 * Math.sin(tSec * beatFreq * Math.PI * 2), 2.2);

      // Update stage accent color & animated LED backdrop
      const sCol = new THREE.Color(cur.songColor || '#EF477A');
      edgeMat.color.lerp(sCol, 0.12);
      stageRim.color.lerp(sCol, 0.12);
      stageRim.intensity = 22 + beatPulse * 18;

      ledDrawAccum += dt;
      if (ledDrawAccum > 0.045) {
        ledDrawAccum = 0;
        const { ctx: lc, canvas: lcv } = led;
        const bg = lc.createLinearGradient(0, 0, 0, lcv.height);
        bg.addColorStop(0, '#0F172A');
        bg.addColorStop(1, '#1E1B4B');
        lc.fillStyle = bg;
        lc.fillRect(0, 0, lcv.width, lcv.height);

        const bars = 32;
        const bw = lcv.width / bars;
        for (let i = 0; i < bars; i++) {
          const wave = 0.25 + 0.65 * Math.abs(Math.sin(tSec * beatFreq * 2.5 + i * 0.42)) * (0.65 + beatPulse * 0.55);
          const bh = wave * lcv.height * 0.85;
          lc.fillStyle = i % 3 === 0 ? '#FFC82C' : cur.songColor || '#EF477A';
          lc.globalAlpha = 0.72;
          lc.fillRect(i * bw + 3, lcv.height - bh, bw - 6, bh);
        }
        lc.globalAlpha = 1;
        led.tex.needsUpdate = true;
      }

      // Sweep spotlights smoothly to BPM
      beamCones.forEach((cone, idx) => {
        cone.rotation.z = Math.sin(tSec * (0.75 + (idx % 3) * 0.18) + idx * 1.1) * 0.42;
        cone.rotation.x = 0.36 + Math.cos(tSec * 0.9 + idx) * 0.12;
        cone.material.opacity = 0.09 + beatPulse * 0.11;
      });

      // Animate K-pop Idol members on stage!
      idolMeshes.forEach(({ group, armL, armR, baseY, phaseOffset }) => {
        const bounce = Math.abs(Math.sin(tSec * beatFreq * Math.PI + phaseOffset));
        group.position.y = baseY + bounce * 0.28;
        group.rotation.y = Math.sin(tSec * 1.6 + phaseOffset) * 0.22;
        armL.rotation.z = 0.35 + Math.sin(tSec * beatFreq * Math.PI + phaseOffset) * 0.95;
        armR.rotation.z = -0.35 - Math.cos(tSec * beatFreq * Math.PI + phaseOffset) * 0.95;
      });

      // Determine NPC cheering state strictly per phase rules!
      let npcTarget = 0;
      if (curPhase === 'listen' || (curPhase === 'reveal' && !cur.isDrumrolling)) {
        npcTarget = isTimeInsideEvents(cur.targetNotes, elapsed) ? 1 : 0;
      } else if (curPhase === 'tap') {
        npcTarget = 0; // NPCs stay 100% still during silent Tap!
      }

      const targetNpcGlow = npcTarget > 0.5 ? 1.0 : 0.26;
      npcGlobeMat.opacity += (targetNpcGlow - npcGlobeMat.opacity) * Math.min(1, dt * 20);
      npcFaceMat.opacity += ((npcTarget > 0.5 ? 0.96 : 0.42) - npcFaceMat.opacity) * Math.min(1, dt * 20);
      npcHaloMat.opacity += ((npcTarget > 0.5 ? 0.72 : 0.06) - npcHaloMat.opacity) * Math.min(1, dt * 20);

      // Update all ~295 NPC crowd InstancedMeshes smoothly
      for (let i = 0; i < npcCount; i++) {
        const nm = npcMeta[i];
        nm.jump += (npcTarget - nm.jump) * Math.min(1, dt * (npcTarget > nm.jump ? 26 : 12));
        const lift = nm.jump * 0.72 * nm.amp;
        const bob = curPhase === 'tap' ? 0 : Math.sin(tSec * 2.2 + nm.phase) * 0.04;
        const by = 0.525 * nm.hScale + lift * 0.45 + bob;

        dummy.position.set(nm.x, by, nm.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, nm.hScale, 1);
        dummy.updateMatrix();
        npcBodies.setMatrixAt(i, dummy.matrix);

        dummy.position.set(nm.x, 1.24 * nm.hScale + lift * 0.55 + bob, nm.z);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        npcHeads.setMatrixAt(i, dummy.matrix);

        const armY = 1.66 * nm.hScale + lift * 1.15 + bob;
        const sway = curPhase === 'tap' ? 0 : Math.sin(tSec * 3.1 + nm.phase) * 0.08;
        dummy.position.set(nm.x + 0.25 + sway, armY, nm.z);
        dummy.rotation.set(0, 0, sway * 1.4);
        dummy.updateMatrix();
        npcHandles.setMatrixAt(i, dummy.matrix);

        dummy.position.set(nm.x + 0.25 + sway, armY + 0.22, nm.z);
        dummy.updateMatrix();
        npcCollars.setMatrixAt(i, dummy.matrix);

        const globeScale = 1 + nm.jump * 0.34;
        dummy.position.set(nm.x + 0.25 + sway, armY + 0.42, nm.z);
        dummy.scale.set(globeScale, globeScale, globeScale);
        dummy.updateMatrix();
        npcGlobes.setMatrixAt(i, dummy.matrix);

        // Billboard mascot face + halo cleanly toward camera
        dummy.position.set(nm.x + 0.25 + sway, armY + 0.42 + 0.11 * globeScale, nm.z + 0.19 * globeScale);
        dummy.rotation.copy(camera.rotation);
        dummy.scale.set(globeScale, globeScale, 1);
        dummy.updateMatrix();
        npcFaces.setMatrixAt(i, dummy.matrix);

        const hScaleS = 0.72 + nm.jump * 1.18;
        dummy.position.set(nm.x + 0.25 + sway, armY + 0.42, nm.z + 0.04);
        dummy.scale.set(hScaleS, hScaleS, 1);
        dummy.updateMatrix();
        npcHalos.setMatrixAt(i, dummy.matrix);
      }
      npcBodies.instanceMatrix.needsUpdate = true;
      npcHeads.instanceMatrix.needsUpdate = true;
      npcHandles.instanceMatrix.needsUpdate = true;
      npcCollars.instanceMatrix.needsUpdate = true;
      npcGlobes.instanceMatrix.needsUpdate = true;
      npcFaces.instanceMatrix.needsUpdate = true;
      npcHalos.instanceMatrix.needsUpdate = true;

      // Update Hero Player Lightsticks — ALWAYS glowing in their color, jumping big on active cheers!
      for (let i = 0; i < playerHeroes.length; i++) {
        const ph = playerHeroes[i];
        let active = 0;
        if (curPhase === 'listen') {
          active = isTimeInsideEvents(cur.targetNotes, elapsed) ? 1 : 0;
        } else if (curPhase === 'tap') {
          active = cur.beatLivePressRef?.current?.[ph.playerId] ? 1 : 0;
        } else if (curPhase === 'reveal' && !cur.isDrumrolling) {
          const res = (cur.roundResults || []).find((rr) => rr.playerId === ph.playerId);
          active = isTimeInsideEvents(res?.events || [], elapsed) ? 1 : 0;
        }

        ph.jump += (active - ph.jump) * Math.min(1, dt * (active > ph.jump ? 30 : 12));
        ph.group.position.y = ph.jump * 1.18;
        const gs = 1 + ph.jump * 0.45;
        ph.stick.scale.set(gs, gs, gs);
        ph.group.updateMatrixWorld(true);
        ph.halo.scale.set(1.55 + ph.jump * 1.75, 1.55 + ph.jump * 1.75, 1);
        ph.halo.material.opacity = 0.42 + ph.jump * 0.48;
        ph.pLight.intensity = 2.2 + ph.jump * 15.5;
        globeWorld.set(0, 0.65, 0);
        ph.stick.localToWorld(globeWorld);
        toCam.subVectors(camera.position, globeWorld).normalize().multiplyScalar(0.35);
        ph.face.position.set(toCam.x, 0.65 + toCam.y, toCam.z);
        ph.face.lookAt(camera.position);
      }

      // Gentle living camera sway (pulled slightly back/up for clean bottom split-podium headroom!)
      const swayAmt = curPhase === 'tap' ? 0.15 : 0.65;
      camera.position.x = Math.sin(tSec * 0.34) * swayAmt;
      camera.position.y = 13.8 + Math.cos(tSec * 0.27) * (swayAmt * 0.22);
      camera.position.z = 25.8;
      camera.lookAt(0, 1.4, 2.9);

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      mascotTex.dispose();
      haloTex.dispose();
      led.tex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [players.map((p) => `${p.id}:${p.colorIndex}`).join(','), JSON.stringify(crowdSlots)]);

  if (webglFailed) {
    return (
      <ConcertFallback2D
        players={players}
        crowdSlots={crowdSlots}
        phase={phase}
        songColor={songColor}
        targetNotes={targetNotes}
        roundResults={roundResults}
        playbackElapsedRef={playbackElapsedRef}
        beatLivePressRef={beatLivePressRef}
      />
    );
  }

  return <div ref={containerRef} className="bg-concert-mount" aria-label="3D K-pop concert arena" />;
}
