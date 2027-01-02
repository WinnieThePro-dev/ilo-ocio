import express from 'express';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';
import {
  clamp,
  generateRoundColors,
  hsvToRgb,
  rgbToHex,
  scoreColorMatch,
} from './src/games/color/colorMath.js';
import {
  SIZE_MAX,
  SIZE_MIN,
  generateShapeRounds,
  normalizeDeg,
  scoreShapeMatch,
} from './src/games/shape/shapeMath.js';
import {
  ANGLE_TOTAL_ROUNDS,
  clampAngle,
  generateAngleRounds,
  scoreAngleMatch,
} from './src/games/angle/angleMath.js';
import {
  BEAT_DURATION_MS,
  BEAT_TOTAL_ROUNDS,
  assignConcertCrowdSlots,
  generateBeatRounds,
  sanitizePlayerEvents,
  scoreBeatMatch,
} from './src/games/beat/beatMath.js';
import {
  TIME_COUNTDOWN_MS,
  TIME_DRUMROLL_MS,
  TIME_PICK_MS,
  TIME_TOTAL_ROUNDS,
  generateTimeRounds,
  sanitizeTimeGuessMs,
  scoreTimeMatch,
} from './src/games/time/timeMath.js';
import { buildSpotlightTimeline } from './src/games/shared/revealSpotlight.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_PLAYERS = 8;
const TOTAL_COLORS = 12;
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const PLAYER_DISCONNECT_GRACE_MS = 90_000;
const DISCONNECTED_SUBMIT_CAP_MS = 4000;
const COLOR_COUNTDOWN_MS = 3200;
const COLOR_SHOW_MS = 6000;
const COLOR_PICK_MS = 30000;
const COLOR_DRUMROLL_MS = 2800;
const COLOR_TOTAL_ROUNDS = 5;

const SHAPE_COUNTDOWN_MS = 3200;
const SHAPE_SHOW_MS = 7000;
const SHAPE_PICK_MS = 60000;
const SHAPE_TOTAL_ROUNDS = 3;

const ANGLE_COUNTDOWN_MS = 3200;
const ANGLE_R5_COUNTDOWN_MS = 3800;
const ANGLE_SHOW_MS = 5000;
const ANGLE_PICK_MS = 20000;

const BEAT_INTRO_MS = 1800;
const BEAT_LISTEN_GAP_MS = 1350;
const BEAT_READY_MS = 3600;
const BEAT_DRUMROLL_MS = 2500;
const BEAT_SUBMIT_GRACE_MS = 650;

const PLAYABLE_GAME_IDS = ['color', 'shape', 'angle', 'beat', 'time'];

const app = express();
app.use(express.json({ limit: '100kb' }));

const server = http.createServer(app);
server.on('connection', (tcpSocket) => {
  tcpSocket.setNoDelay(true);
});
const io = new Server(server, {
  perMessageDeflate: false,
  pingInterval: 15000,
  pingTimeout: 20000,
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

/** @type {Map<string, { code: string, hostSocketId: string|null, players: Array<any>, crownPlayerId: string|null, screen: string, createdAt: number }>} */
const rooms = new Map();

function getLocalIPs() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      const familyV4 = net.family === 'IPv4' || net.family === 4;
      if (familyV4 && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

function generateRoomCode() {
  for (let i = 0; i < 40; i++) {
    let code = '';
    for (let j = 0; j < 4; j++) {
      code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return String(Date.now()).slice(-4);
}

function sanitizeNickname(raw) {
  const trimmed = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!trimmed) return { ok: false, reason: 'empty' };
  if (trimmed.length > 12) return { ok: false, reason: 'too_long' };
  if (!/^[A-Za-z0-9 ]+$/.test(trimmed)) return { ok: false, reason: 'english_only' };
  return { ok: true, value: trimmed };
}

function getNextAvailableNumber(players) {
  const used = new Set(players.map((p) => p.number));
  for (let n = 1; n <= MAX_PLAYERS; n++) {
    if (!used.has(n)) return n;
  }
  return null;
}

function clearRoomGameTimer(room) {
  if (room?.gameTimer) {
    clearTimeout(room.gameTimer);
    room.gameTimer = null;
  }
}

function serializeGameState(room) {
  const gs = room.gameState;
  if (!gs) return null;
  if (gs.gameId === 'color') {
    const canShowTarget = gs.phase === 'show' || gs.phase === 'reveal' || gs.phase === 'final';
    return {
      gameId: 'color',
      phase: gs.phase,
      instructionPage: gs.instructionPage,
      round: gs.round,
      totalRounds: gs.totalRounds,
      phaseStartedAt: gs.phaseStartedAt,
      phaseEndsAt: gs.phaseEndsAt,
      revealAt: gs.revealAt,
      targetColor: canShowTarget ? gs.targetColor : null,
      submittedIds: gs.submittedIds.slice(),
      roundResults: gs.phase === 'reveal' || gs.phase === 'final' ? gs.roundResults.slice() : [],
      totals: { ...gs.totals },
      roundHistory: gs.roundHistory.slice(),
    };
  }
  if (gs.gameId === 'shape') {
    const canShowAll = gs.phase === 'show' || gs.phase === 'reveal' || gs.phase === 'final';
    const roundData = gs.rounds[gs.round - 1] || null;
    const targetShape = roundData ? roundData.shapes[roundData.missingIndex] : null;
    const remainingShapes = roundData
      ? roundData.shapes.filter((_, i) => i !== roundData.missingIndex)
      : [];
    const missingShapeSpec = targetShape
      ? {
          type: targetShape.type,
          stretchX: targetShape.stretchX,
          stretchY: targetShape.stretchY,
          color: targetShape.color,
        }
      : null;

    return {
      gameId: 'shape',
      phase: gs.phase,
      instructionPage: gs.instructionPage,
      round: gs.round,
      totalRounds: gs.totalRounds,
      phaseStartedAt: gs.phaseStartedAt,
      phaseEndsAt: gs.phaseEndsAt,
      revealAt: gs.revealAt,
      revealStartedAt: gs.revealStartedAt || null,
      revealOverviewAt: gs.revealOverviewAt || null,
      revealSkipped: Boolean(gs.revealSkipped),
      shapes: canShowAll && roundData ? roundData.shapes : null,
      missingIndex: roundData ? roundData.missingIndex : 0,
      targetShape: canShowAll ? targetShape : null,
      remainingShapes: gs.phase === 'pick' ? remainingShapes : [],
      missingShapeSpec: gs.phase === 'pick' ? missingShapeSpec : null,
      submittedIds: gs.submittedIds.slice(),
      roundResults: gs.phase === 'reveal' || gs.phase === 'final' ? gs.roundResults.slice() : [],
      totals: { ...gs.totals },
      roundHistory: gs.roundHistory.slice(),
    };
  }
  if (gs.gameId === 'angle') {
    const canShowTarget = gs.phase === 'show' || gs.phase === 'reveal' || gs.phase === 'final';
    const roundData = gs.rounds[gs.round - 1] || null;
    return {
      gameId: 'angle',
      phase: gs.phase,
      instructionPage: gs.instructionPage,
      round: gs.round,
      totalRounds: gs.totalRounds,
      phaseStartedAt: gs.phaseStartedAt,
      phaseEndsAt: gs.phaseEndsAt,
      revealStartedAt: gs.revealStartedAt || null,
      revealOverviewAt: gs.revealOverviewAt || null,
      revealSkipped: Boolean(gs.revealSkipped),
      baseTilt: roundData ? roundData.baseTilt : 0,
      rayColor: roundData ? roundData.color : '#EF477A',
      twist: roundData ? roundData.twist || 'normal' : 'normal',
      twistParams: roundData ? roundData.twistParams || null : null,
      round5Event: roundData ? roundData.round5Event || null : null,
      targetAngle: canShowTarget && roundData ? roundData.targetAngle : null,
      submittedIds: gs.submittedIds.slice(),
      roundResults: gs.phase === 'reveal' || gs.phase === 'final' ? gs.roundResults.slice() : [],
      totals: { ...gs.totals },
      roundHistory: gs.roundHistory.slice(),
    };
  }
  if (gs.gameId === 'beat') {
    const canShowNotes = gs.phase === 'listen' || gs.phase === 'listen_gap' || gs.phase === 'reveal' || gs.phase === 'final';
    const roundData = gs.rounds[gs.round - 1] || null;
    return {
      gameId: 'beat',
      phase: gs.phase,
      listenPass: gs.listenPass || 1,
      instructionPage: gs.instructionPage,
      round: gs.round,
      totalRounds: gs.totalRounds,
      phaseStartedAt: gs.phaseStartedAt,
      phaseEndsAt: gs.phaseEndsAt,
      revealAt: gs.revealAt || null,
      replaySeq: gs.replaySeq || 0,
      grooveId: roundData ? roundData.grooveId : 'royalpop',
      grooveName: roundData ? roundData.grooveName : 'Candy Crush Pop',
      grooveKoName: roundData ? roundData.grooveKoName : '캔디 팝',
      grooveColor: roundData ? roundData.grooveColor : '#EF477A',
      bpm: roundData ? roundData.bpm : 120,
      beatCount: roundData ? roundData.beatCount : 10,
      crowdSlots: gs.crowdSlots || {},
      targetNotes: canShowNotes && roundData ? roundData.notes : [],
      submittedIds: gs.submittedIds.slice(),
      roundResults: gs.phase === 'reveal' || gs.phase === 'final' ? gs.roundResults.slice() : [],
      totals: { ...gs.totals },
      roundHistory: gs.roundHistory.slice(),
    };
  }
  if (gs.gameId === 'time') {
    const canRevealTarget = gs.phase === 'reveal' || gs.phase === 'final';
    const roundData = gs.rounds[gs.round - 1] || null;
    return {
      gameId: 'time',
      phase: gs.phase,
      instructionPage: gs.instructionPage,
      round: gs.round,
      totalRounds: gs.totalRounds,
      phaseStartedAt: gs.phaseStartedAt,
      phaseEndsAt: gs.phaseEndsAt,
      revealAt: gs.revealAt || null,
      targetMs: canRevealTarget && roundData ? roundData.targetMs : null,
      submittedIds: gs.submittedIds.slice(),
      roundResults: canRevealTarget ? gs.roundResults.slice() : [],
      totals: { ...gs.totals },
      roundHistory: gs.roundHistory.slice(),
    };
  }
  return null;
}

function publicRoomState(room) {
  return {
    serverNow: Date.now(),
    code: room.code,
    crownPlayerId: room.crownPlayerId,
    screen: room.screen,
    maxPlayers: MAX_PLAYERS,
    allRandomMode: Boolean(room.allRandomMode),
    selectedCategory: room.selectedCategory || 'precision',
    game: serializeGameState(room),
    players: room.players
      .slice()
      .sort((a, b) => a.number - b.number)
      .map((p) => ({
        id: p.id,
        number: p.number,
        nickname: p.nickname,
        colorIndex: p.colorIndex,
        x: p.x,
        y: p.y,
        connected: p.connected,
        joinedAt: p.joinedAt,
      })),
  };
}

function emitRoomState(room) {
  io.to(room.code).emit('room:state', publicRoomState(room));
}

function ensurePlayerTotal(gs, playerId) {
  if (!gs.totals[playerId]) {
    gs.totals[playerId] = {
      points: 0,
      totalAccuracy: 0,
      roundsPlayed: 0,
      avgAccuracy: 0,
      wins: 0,
      bestDeltaE: null,
      totalSubmitMs: 0,
    };
  }
  return gs.totals[playerId];
}

function startColorGame(room, { skipInstructions = false } = {}) {
  clearRoomGameTimer(room);
  const totals = {};
  for (const p of room.players) {
    totals[p.id] = {
      points: 0,
      totalAccuracy: 0,
      roundsPlayed: 0,
      avgAccuracy: 0,
      wins: 0,
      bestDeltaE: null,
      totalSubmitMs: 0,
    };
  }
  const roundColors = generateRoundColors(COLOR_TOTAL_ROUNDS);
  room.screen = 'game:color';
  room.gameState = {
    gameId: 'color',
    phase: skipInstructions ? 'countdown' : 'instructions',
    instructionPage: 0,
    round: 1,
    totalRounds: COLOR_TOTAL_ROUNDS,
    roundColors,
    targetColor: roundColors[0],
    phaseStartedAt: Date.now(),
    phaseEndsAt: null,
    revealAt: null,
    submissions: new Map(),
    liveDrafts: new Map(),
    submittedIds: [],
    roundResults: [],
    totals,
    roundHistory: [],
  };

  if (skipInstructions) {
    beginColorCountdown(room);
  } else {
    emitRoomState(room);
  }
}

function beginColorCountdown(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'color') return;
  clearRoomGameTimer(room);
  const nowMs = Date.now();
  gs.phase = 'countdown';
  gs.targetColor = gs.roundColors[gs.round - 1] || generateRoundColors(1)[0];
  gs.phaseStartedAt = nowMs;
  gs.phaseEndsAt = nowMs + COLOR_COUNTDOWN_MS;
  gs.revealAt = null;
  gs.submissions = new Map();
  gs.liveDrafts = new Map();
  gs.submittedIds = [];
  gs.roundResults = [];
  emitRoomState(room);
  room.gameTimer = setTimeout(() => beginColorShow(room), COLOR_COUNTDOWN_MS);
}

function beginColorShow(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'color' || gs.phase !== 'countdown') return;
  clearRoomGameTimer(room);
  const nowMs = Date.now();
  gs.phase = 'show';
  gs.phaseStartedAt = nowMs;
  gs.phaseEndsAt = nowMs + COLOR_SHOW_MS;
  emitRoomState(room);
  room.gameTimer = setTimeout(() => beginColorPick(room), COLOR_SHOW_MS);
}

function beginColorPick(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'color' || gs.phase !== 'show') return;
  clearRoomGameTimer(room);
  const nowMs = Date.now();
  gs.phase = 'pick';
  gs.phaseStartedAt = nowMs;
  gs.phaseEndsAt = nowMs + COLOR_PICK_MS;
  emitRoomState(room);
  room.gameTimer = setTimeout(() => finalizeColorRound(room), COLOR_PICK_MS);
}

function checkColorPickComplete(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'color' || gs.phase !== 'pick') return;
  if (room.players.length === 0) return;

  const allSubmitted = room.players.every((p) => gs.submissions.has(p.id));
  if (allSubmitted) {
    clearRoomGameTimer(room);
    finalizeColorRound(room);
    return;
  }

  // If disconnected players remain and every connected player has submitted, cap wait to 4s
  const connected = room.players.filter((p) => p.connected);
  if (
    connected.length > 0 &&
    connected.length < room.players.length &&
    connected.every((p) => gs.submissions.has(p.id))
  ) {
    const remaining = (gs.phaseEndsAt || Date.now()) - Date.now();
    if (remaining > DISCONNECTED_SUBMIT_CAP_MS) {
      clearRoomGameTimer(room);
      gs.phaseEndsAt = Date.now() + DISCONNECTED_SUBMIT_CAP_MS;
      room.gameTimer = setTimeout(() => finalizeColorRound(room), DISCONNECTED_SUBMIT_CAP_MS);
      emitRoomState(room);
    }
  }
}

function finalizeColorRound(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'color' || gs.phase !== 'pick') return;
  clearRoomGameTimer(room);

  const target = gs.targetColor;
  const results = room.players.map((p) => {
    const saved = gs.submissions.get(p.id);
    const draft = gs.liveDrafts.get(p.id);
    let h = 0;
    let s = 0;
    let v = 55;
    let autoSubmitted = true;
    let submittedAt = Number.MAX_SAFE_INTEGER;

    if (saved) {
      h = saved.h;
      s = saved.s;
      v = saved.v;
      autoSubmitted = false;
      submittedAt = saved.submittedAt;
    } else if (draft) {
      h = draft.h;
      s = draft.s;
      v = draft.v;
      autoSubmitted = true;
    }

    const rgb = hsvToRgb(h, s, v);
    const hex = rgbToHex(rgb.r, rgb.g, rgb.b);
    const score = scoreColorMatch(target, rgb);

    return {
      playerId: p.id,
      number: p.number,
      nickname: p.nickname,
      colorIndex: p.colorIndex,
      submittedHsv: { h, s, v },
      submittedRgb: rgb,
      submittedHex: hex,
      autoSubmitted,
      submittedAt,
      deltaE: score.deltaE,
      accuracyPct: score.accuracyPct,
      roundPoints: score.roundPoints,
      rank: 1,
      totalPointsAfter: 0,
    };
  });

  results.sort((a, b) => {
    if (b.roundPoints !== a.roundPoints) return b.roundPoints - a.roundPoints;
    if (a.submittedAt !== b.submittedAt) return a.submittedAt - b.submittedAt;
    if (a.deltaE !== b.deltaE) return a.deltaE - b.deltaE;
    return a.number - b.number;
  });

  results.forEach((item, idx) => {
    item.rank = idx + 1;
    const tot = ensurePlayerTotal(gs, item.playerId);
    tot.points += item.roundPoints;
    tot.roundsPlayed += 1;
    tot.totalAccuracy += item.accuracyPct;
    tot.avgAccuracy = Number((tot.totalAccuracy / tot.roundsPlayed).toFixed(1));
    tot.totalSubmitMs = (tot.totalSubmitMs || 0) + (item.autoSubmitted ? COLOR_PICK_MS : Math.max(0, item.submittedAt - gs.phaseStartedAt));
    if (item.rank === 1) tot.wins += 1;
    if (tot.bestDeltaE === null || item.deltaE < tot.bestDeltaE) {
      tot.bestDeltaE = item.deltaE;
    }
    item.totalPointsAfter = tot.points;
  });

  const winner = results[0];
  gs.roundHistory.push({
    round: gs.round,
    targetHex: target.hex,
    winnerId: winner?.playerId || null,
    winnerNickname: winner?.nickname || '',
    winnerNumber: winner?.number || 1,
    winnerAccuracy: winner?.accuracyPct ?? 0,
    winnerHex: winner?.submittedHex || '#888888',
  });

  const nowMs = Date.now();
  gs.phase = 'reveal';
  gs.phaseStartedAt = nowMs;
  gs.phaseEndsAt = null;
  gs.revealAt = nowMs + COLOR_DRUMROLL_MS;
  gs.roundResults = results;
  emitRoomState(room);
}

// --- Shape Sensitivity Game ("Out of Shape!" / "대충 맞지 않아?!") ---
function startShapeGame(room, { skipInstructions = false } = {}) {
  clearRoomGameTimer(room);
  const totals = {};
  for (const p of room.players) {
    totals[p.id] = {
      points: 0,
      totalAccuracy: 0,
      roundsPlayed: 0,
      avgAccuracy: 0,
      wins: 0,
      bestDeltaE: null,
      totalSubmitMs: 0,
    };
  }
  const rounds = generateShapeRounds(SHAPE_TOTAL_ROUNDS);
  room.screen = 'game:shape';
  room.gameState = {
    gameId: 'shape',
    phase: skipInstructions ? 'countdown' : 'instructions',
    instructionPage: 0,
    round: 1,
    totalRounds: SHAPE_TOTAL_ROUNDS,
    rounds,
    phaseStartedAt: Date.now(),
    phaseEndsAt: null,
    revealAt: null,
    submissions: new Map(),
    liveDrafts: new Map(),
    submittedIds: [],
    roundResults: [],
    totals,
    roundHistory: [],
  };

  if (skipInstructions) {
    beginShapeCountdown(room);
  } else {
    emitRoomState(room);
  }
}

function beginShapeCountdown(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'shape') return;
  clearRoomGameTimer(room);
  const nowMs = Date.now();
  gs.phase = 'countdown';
  gs.phaseStartedAt = nowMs;
  gs.phaseEndsAt = nowMs + SHAPE_COUNTDOWN_MS;
  gs.revealAt = null;
  gs.submissions = new Map();
  gs.liveDrafts = new Map();
  gs.submittedIds = [];
  gs.roundResults = [];
  emitRoomState(room);
  room.gameTimer = setTimeout(() => beginShapeShow(room), SHAPE_COUNTDOWN_MS);
}

function beginShapeShow(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'shape' || gs.phase !== 'countdown') return;
  clearRoomGameTimer(room);
  const nowMs = Date.now();
  gs.phase = 'show';
  gs.phaseStartedAt = nowMs;
  gs.phaseEndsAt = nowMs + SHAPE_SHOW_MS;
  emitRoomState(room);
  room.gameTimer = setTimeout(() => beginShapePick(room), SHAPE_SHOW_MS);
}

function beginShapePick(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'shape' || gs.phase !== 'show') return;
  clearRoomGameTimer(room);
  const nowMs = Date.now();
  gs.phase = 'pick';
  gs.phaseStartedAt = nowMs;
  gs.phaseEndsAt = nowMs + SHAPE_PICK_MS;
  emitRoomState(room);
  room.gameTimer = setTimeout(() => finalizeShapeRound(room), SHAPE_PICK_MS);
}

function checkShapePickComplete(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'shape' || gs.phase !== 'pick') return;
  if (room.players.length === 0) return;

  const allSubmitted = room.players.every((p) => gs.submissions.has(p.id));
  if (allSubmitted) {
    clearRoomGameTimer(room);
    finalizeShapeRound(room);
    return;
  }

  const connected = room.players.filter((p) => p.connected);
  if (
    connected.length > 0 &&
    connected.length < room.players.length &&
    connected.every((p) => gs.submissions.has(p.id))
  ) {
    const remaining = (gs.phaseEndsAt || Date.now()) - Date.now();
    if (remaining > DISCONNECTED_SUBMIT_CAP_MS) {
      clearRoomGameTimer(room);
      gs.phaseEndsAt = Date.now() + DISCONNECTED_SUBMIT_CAP_MS;
      room.gameTimer = setTimeout(() => finalizeShapeRound(room), DISCONNECTED_SUBMIT_CAP_MS);
      emitRoomState(room);
    }
  }
}

function finalizeShapeRound(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'shape' || gs.phase !== 'pick') return;
  clearRoomGameTimer(room);

  const roundData = gs.rounds[gs.round - 1];
  const target = roundData.shapes[roundData.missingIndex];

  const results = room.players.map((p) => {
    const saved = gs.submissions.get(p.id);
    const draft = gs.liveDrafts.get(p.id);
    let x = 50;
    let y = 50;
    let size = 48;
    let rotation = 0;
    let autoSubmitted = true;
    let submittedAt = Number.MAX_SAFE_INTEGER;

    if (saved) {
      x = saved.x;
      y = saved.y;
      size = saved.size;
      rotation = saved.rotation;
      autoSubmitted = false;
      submittedAt = saved.submittedAt;
    } else if (draft) {
      x = draft.x;
      y = draft.y;
      size = draft.size;
      rotation = draft.rotation;
      autoSubmitted = true;
    }

    const guess = {
      type: target.type,
      stretchX: target.stretchX,
      stretchY: target.stretchY,
      x,
      y,
      size,
      rotation,
    };
    const score = scoreShapeMatch(target, guess);

    return {
      playerId: p.id,
      number: p.number,
      nickname: p.nickname,
      colorIndex: p.colorIndex,
      guess,
      autoSubmitted,
      submittedAt,
      iou: score.iou,
      accuracyPct: score.accuracyPct,
      roundPoints: score.roundPoints,
      rank: 1,
      totalPointsAfter: 0,
    };
  });

  results.sort((a, b) => {
    if (b.roundPoints !== a.roundPoints) return b.roundPoints - a.roundPoints;
    if (a.submittedAt !== b.submittedAt) return a.submittedAt - b.submittedAt;
    if (b.iou !== a.iou) return b.iou - a.iou;
    return a.number - b.number;
  });

  results.forEach((item, idx) => {
    item.rank = idx + 1;
    const tot = ensurePlayerTotal(gs, item.playerId);
    tot.points += item.roundPoints;
    tot.roundsPlayed += 1;
    tot.totalAccuracy += item.accuracyPct;
    tot.avgAccuracy = Number((tot.totalAccuracy / tot.roundsPlayed).toFixed(1));
    tot.totalSubmitMs = (tot.totalSubmitMs || 0) + (item.autoSubmitted ? SHAPE_PICK_MS : Math.max(0, item.submittedAt - gs.phaseStartedAt));
    if (item.rank === 1) tot.wins += 1;
    item.totalPointsAfter = tot.points;
  });

  const winner = results[0];
  gs.roundHistory.push({
    round: gs.round,
    targetShape: target,
    winnerId: winner?.playerId || null,
    winnerNickname: winner?.nickname || '',
    winnerNumber: winner?.number || 1,
    winnerAccuracy: winner?.accuracyPct ?? 0,
  });

  const nowMs = Date.now();
  const timeline = buildSpotlightTimeline(results, nowMs);
  gs.phase = 'reveal';
  gs.phaseStartedAt = nowMs;
  gs.phaseEndsAt = null;
  gs.revealStartedAt = nowMs;
  gs.revealAt = nowMs;
  gs.revealOverviewAt = timeline.overviewAt;
  gs.revealSkipped = false;
  gs.roundResults = results;
  emitRoomState(room);
}

// --- Angle Sensitivity Game ("Acute Crisis!") ---
function startAngleGame(room, { skipInstructions = false } = {}) {
  clearRoomGameTimer(room);
  const totals = {};
  for (const p of room.players) {
    totals[p.id] = {
      points: 0,
      totalAccuracy: 0,
      roundsPlayed: 0,
      avgAccuracy: 0,
      wins: 0,
      bestDeltaE: null,
      totalSubmitMs: 0,
    };
  }
  const rounds = generateAngleRounds(ANGLE_TOTAL_ROUNDS);
  room.screen = 'game:angle';
  room.gameState = {
    gameId: 'angle',
    phase: skipInstructions ? 'countdown' : 'instructions',
    instructionPage: 0,
    round: 1,
    totalRounds: ANGLE_TOTAL_ROUNDS,
    rounds,
    phaseStartedAt: Date.now(),
    phaseEndsAt: null,
    revealStartedAt: null,
    revealOverviewAt: null,
    revealSkipped: false,
    submissions: new Map(),
    liveDrafts: new Map(),
    submittedIds: [],
    roundResults: [],
    totals,
    roundHistory: [],
  };
  if (skipInstructions) beginAngleCountdown(room);
  else emitRoomState(room);
}

function beginAngleCountdown(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'angle') return;
  clearRoomGameTimer(room);
  const nowMs = Date.now();
  const roundData = gs.rounds[gs.round - 1] || null;
  const cdMs = roundData?.twist === 'round5_event' ? ANGLE_R5_COUNTDOWN_MS : ANGLE_COUNTDOWN_MS;
  gs.phase = 'countdown';
  gs.phaseStartedAt = nowMs;
  gs.phaseEndsAt = nowMs + cdMs;
  gs.revealStartedAt = null;
  gs.revealOverviewAt = null;
  gs.revealSkipped = false;
  gs.submissions = new Map();
  gs.liveDrafts = new Map();
  gs.submittedIds = [];
  gs.roundResults = [];
  emitRoomState(room);
  room.gameTimer = setTimeout(() => beginAngleShow(room), cdMs);
}

function beginAngleShow(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'angle') return;
  clearRoomGameTimer(room);
  const nowMs = Date.now();
  gs.phase = 'show';
  gs.phaseStartedAt = nowMs;
  gs.phaseEndsAt = nowMs + ANGLE_SHOW_MS;
  emitRoomState(room);
  room.gameTimer = setTimeout(() => beginAnglePick(room), ANGLE_SHOW_MS);
}

function beginAnglePick(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'angle') return;
  clearRoomGameTimer(room);
  const nowMs = Date.now();
  gs.phase = 'pick';
  gs.phaseStartedAt = nowMs;
  gs.phaseEndsAt = nowMs + ANGLE_PICK_MS;
  emitRoomState(room);
  room.gameTimer = setTimeout(() => finalizeAngleRound(room), ANGLE_PICK_MS);
}

function checkAnglePickComplete(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'angle' || gs.phase !== 'pick') return;
  if (room.players.length > 0 && room.players.every((p) => gs.submissions.has(p.id))) {
    finalizeAngleRound(room);
    return;
  }
  const connected = room.players.filter((p) => p.connected);
  if (
    connected.length > 0 &&
    connected.length < room.players.length &&
    connected.every((p) => gs.submissions.has(p.id))
  ) {
    const remaining = (gs.phaseEndsAt || Date.now()) - Date.now();
    if (remaining > DISCONNECTED_SUBMIT_CAP_MS) {
      clearRoomGameTimer(room);
      gs.phaseEndsAt = Date.now() + DISCONNECTED_SUBMIT_CAP_MS;
      room.gameTimer = setTimeout(() => finalizeAngleRound(room), DISCONNECTED_SUBMIT_CAP_MS);
      emitRoomState(room);
    }
  }
}

function finalizeAngleRound(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'angle' || gs.phase !== 'pick') return;
  clearRoomGameTimer(room);

  const roundData = gs.rounds[gs.round - 1];
  const results = room.players.map((p) => {
    const saved = gs.submissions.get(p.id);
    const draft = gs.liveDrafts.get(p.id);
    let guessAngle = 60;
    let autoSubmitted = true;
    let submittedAt = Number.MAX_SAFE_INTEGER;

    if (saved) {
      guessAngle = saved.angle;
      autoSubmitted = false;
      submittedAt = saved.submittedAt;
    } else if (draft) {
      guessAngle = draft.angle;
      autoSubmitted = true;
    }

    const score = scoreAngleMatch(roundData.targetAngle, guessAngle);
    return {
      playerId: p.id,
      number: p.number,
      nickname: p.nickname,
      colorIndex: p.colorIndex,
      guessAngle: Number(clampAngle(guessAngle).toFixed(1)),
      autoSubmitted,
      submittedAt,
      errDeg: score.errDeg,
      accuracyPct: score.accuracyPct,
      roundPoints: score.roundPoints,
      rank: 1,
      totalPointsAfter: 0,
    };
  });

  results.sort((a, b) => {
    if (b.roundPoints !== a.roundPoints) return b.roundPoints - a.roundPoints;
    if (a.submittedAt !== b.submittedAt) return a.submittedAt - b.submittedAt;
    if (a.errDeg !== b.errDeg) return a.errDeg - b.errDeg;
    return a.number - b.number;
  });

  results.forEach((item, idx) => {
    item.rank = idx + 1;
    const tot = ensurePlayerTotal(gs, item.playerId);
    tot.points += item.roundPoints;
    tot.roundsPlayed += 1;
    tot.totalAccuracy += item.accuracyPct;
    tot.avgAccuracy = Number((tot.totalAccuracy / tot.roundsPlayed).toFixed(1));
    tot.totalSubmitMs = (tot.totalSubmitMs || 0) + (item.autoSubmitted ? ANGLE_PICK_MS : Math.max(0, item.submittedAt - gs.phaseStartedAt));
    if (item.rank === 1) tot.wins += 1;
    item.totalPointsAfter = tot.points;
  });

  const winner = results[0];
  gs.roundHistory.push({
    round: gs.round,
    targetAngle: roundData.targetAngle,
    color: roundData.color,
    winnerId: winner?.playerId || null,
    winnerNickname: winner?.nickname || '',
    winnerNumber: winner?.number || 1,
    winnerAccuracy: winner?.accuracyPct ?? 0,
  });

  const nowMs = Date.now();
  const timeline = buildSpotlightTimeline(results, nowMs);
  gs.phase = 'reveal';
  gs.phaseStartedAt = nowMs;
  gs.phaseEndsAt = null;
  gs.revealStartedAt = nowMs;
  gs.revealOverviewAt = timeline.overviewAt;
  gs.revealSkipped = false;
  gs.roundResults = results;
  emitRoomState(room);
}

// --- Beat Matching Game ("Hey! You're Late!") ---
function startBeatGame(room, { skipInstructions = false } = {}) {
  clearRoomGameTimer(room);
  const totals = {};
  for (const p of room.players) {
    totals[p.id] = {
      points: 0,
      totalAccuracy: 0,
      roundsPlayed: 0,
      avgAccuracy: 0,
      wins: 0,
      bestDeltaE: null,
      totalSubmitMs: 0,
    };
  }
  const rounds = generateBeatRounds(BEAT_TOTAL_ROUNDS);
  room.screen = 'game:beat';
  room.gameState = {
    gameId: 'beat',
    phase: skipInstructions ? 'intro' : 'instructions',
    instructionPage: 0,
    round: 1,
    totalRounds: BEAT_TOTAL_ROUNDS,
    listenPass: 1,
    rounds,
    phaseStartedAt: Date.now(),
    phaseEndsAt: null,
    revealAt: null,
    replaySeq: 0,
    crowdSlots: assignConcertCrowdSlots(room.players),
    submissions: new Map(),
    liveDrafts: new Map(),
    submittedIds: [],
    roundResults: [],
    totals,
    roundHistory: [],
  };
  if (skipInstructions) beginBeatIntro(room);
  else emitRoomState(room);
}

function beginBeatIntro(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'beat') return;
  clearRoomGameTimer(room);
  const nowMs = Date.now();
  gs.phase = 'intro';
  gs.listenPass = 1;
  gs.phaseStartedAt = nowMs;
  gs.phaseEndsAt = nowMs + BEAT_INTRO_MS;
  gs.revealAt = null;
  gs.crowdSlots = assignConcertCrowdSlots(room.players);
  gs.submissions = new Map();
  gs.liveDrafts = new Map();
  gs.submittedIds = [];
  gs.roundResults = [];
  emitRoomState(room);
  room.gameTimer = setTimeout(() => beginBeatListen(room, 1), BEAT_INTRO_MS);
}

function beginBeatListen(room, pass = 1) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'beat') return;
  clearRoomGameTimer(room);
  const nowMs = Date.now();
  gs.phase = 'listen';
  gs.listenPass = pass;
  gs.phaseStartedAt = nowMs;
  gs.phaseEndsAt = nowMs + BEAT_DURATION_MS + 350;
  emitRoomState(room);
  if (pass < 2) {
    room.gameTimer = setTimeout(() => beginBeatListenGap(room), BEAT_DURATION_MS + 350);
  } else {
    room.gameTimer = setTimeout(() => beginBeatReady(room), BEAT_DURATION_MS + 350);
  }
}

function beginBeatListenGap(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'beat') return;
  clearRoomGameTimer(room);
  const nowMs = Date.now();
  gs.phase = 'listen_gap';
  gs.listenPass = 2;
  gs.phaseStartedAt = nowMs;
  gs.phaseEndsAt = nowMs + BEAT_LISTEN_GAP_MS;
  emitRoomState(room);
  room.gameTimer = setTimeout(() => beginBeatListen(room, 2), BEAT_LISTEN_GAP_MS);
}

function beginBeatReady(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'beat') return;
  clearRoomGameTimer(room);
  const nowMs = Date.now();
  gs.phase = 'ready';
  gs.phaseStartedAt = nowMs;
  gs.phaseEndsAt = nowMs + BEAT_READY_MS;
  emitRoomState(room);
  room.gameTimer = setTimeout(() => beginBeatTap(room), BEAT_READY_MS);
}

function beginBeatTap(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'beat') return;
  clearRoomGameTimer(room);
  const nowMs = Date.now();
  gs.phase = 'tap';
  gs.phaseStartedAt = nowMs;
  gs.phaseEndsAt = nowMs + BEAT_DURATION_MS;
  emitRoomState(room);
  room.gameTimer = setTimeout(() => finalizeBeatRound(room), BEAT_DURATION_MS + BEAT_SUBMIT_GRACE_MS);
}

function finalizeBeatRound(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'beat' || gs.phase !== 'tap') return;
  clearRoomGameTimer(room);

  const roundData = gs.rounds[gs.round - 1];
  const results = room.players.map((p) => {
    const raw = gs.submissions.get(p.id) || gs.liveDrafts.get(p.id) || [];
    const events = sanitizePlayerEvents(raw, BEAT_DURATION_MS);
    const score = scoreBeatMatch(roundData.notes, events);

    return {
      playerId: p.id,
      number: p.number,
      nickname: p.nickname,
      colorIndex: p.colorIndex,
      events,
      accuracyPct: score.accuracyPct,
      roundPoints: score.roundPoints,
      onsetScore: score.onsetScore,
      durationScore: score.durationScore,
      avgErrorMs: score.avgErrorMs,
      hitCount: score.hitCount,
      rank: 1,
      totalPointsAfter: 0,
    };
  });

  results.sort((a, b) => {
    if (b.roundPoints !== a.roundPoints) return b.roundPoints - a.roundPoints;
    if (a.avgErrorMs !== b.avgErrorMs) return a.avgErrorMs - b.avgErrorMs;
    return a.number - b.number;
  });

  results.forEach((item, idx) => {
    item.rank = idx + 1;
    const tot = ensurePlayerTotal(gs, item.playerId);
    tot.points += item.roundPoints;
    tot.roundsPlayed += 1;
    tot.totalAccuracy += item.accuracyPct;
    tot.avgAccuracy = Number((tot.totalAccuracy / tot.roundsPlayed).toFixed(1));
    if (item.rank === 1) tot.wins += 1;
    item.totalPointsAfter = tot.points;
  });

  const winner = results[0];
  gs.roundHistory.push({
    round: gs.round,
    grooveName: roundData.grooveName,
    grooveColor: roundData.grooveColor,
    winnerId: winner?.playerId || null,
    winnerNickname: winner?.nickname || '',
    winnerNumber: winner?.number || 1,
    winnerAccuracy: winner?.accuracyPct ?? 0,
  });

  const nowMs = Date.now();
  gs.phase = 'reveal';
  gs.phaseStartedAt = nowMs;
  gs.phaseEndsAt = null;
  gs.revealAt = nowMs + BEAT_DRUMROLL_MS;
  gs.roundResults = results;
  emitRoomState(room);
}

// --- Time Sensitivity Game ("Time's Up... Maybe" / "대충 5초 됐겠지") ---
function emitHostTimeRunSpec(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'time' || gs.phase !== 'run' || !room.hostSocketId) return;
  const roundData = gs.rounds[gs.round - 1];
  if (!roundData) return;
  io.to(room.hostSocketId).emit('time:host-run-spec', {
    round: gs.round,
    targetMs: roundData.targetMs,
    fadeStartMs: roundData.fadeStartMs,
    fadeEndMs: roundData.fadeEndMs,
  });
}

function startTimeGame(room, { skipInstructions = false } = {}) {
  clearRoomGameTimer(room);
  const totals = {};
  for (const p of room.players) {
    totals[p.id] = {
      points: 0,
      totalAccuracy: 0,
      roundsPlayed: 0,
      avgAccuracy: 0,
      wins: 0,
      bestDeltaE: null,
      totalSubmitMs: 0,
    };
  }
  const rounds = generateTimeRounds(TIME_TOTAL_ROUNDS);
  room.screen = 'game:time';
  room.gameState = {
    gameId: 'time',
    phase: skipInstructions ? 'countdown' : 'instructions',
    instructionPage: 0,
    round: 1,
    totalRounds: TIME_TOTAL_ROUNDS,
    rounds,
    phaseStartedAt: Date.now(),
    phaseEndsAt: null,
    revealAt: null,
    submissions: new Map(),
    liveDrafts: new Map(),
    submittedIds: [],
    roundResults: [],
    totals,
    roundHistory: [],
  };
  if (skipInstructions) beginTimeCountdown(room);
  else emitRoomState(room);
}

function beginTimeCountdown(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'time') return;
  clearRoomGameTimer(room);
  const nowMs = Date.now();
  gs.phase = 'countdown';
  gs.phaseStartedAt = nowMs;
  gs.phaseEndsAt = nowMs + TIME_COUNTDOWN_MS;
  gs.revealAt = null;
  gs.submissions = new Map();
  gs.liveDrafts = new Map();
  gs.submittedIds = [];
  gs.roundResults = [];
  emitRoomState(room);
  room.gameTimer = setTimeout(() => beginTimeRun(room), TIME_COUNTDOWN_MS);
}

function beginTimeRun(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'time') return;
  clearRoomGameTimer(room);
  const roundData = gs.rounds[gs.round - 1];
  if (!roundData) return;
  const nowMs = Date.now();
  gs.phase = 'run';
  gs.phaseStartedAt = nowMs;
  gs.phaseEndsAt = null; // never leak targetMs via phaseEndsAt!
  emitRoomState(room);
  emitHostTimeRunSpec(room);
  // Fallback auto-advance if host tab misses time:run-complete
  room.gameTimer = setTimeout(() => beginTimePick(room), roundData.targetMs + 2500);
}

function beginTimePick(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'time' || gs.phase !== 'run') return;
  clearRoomGameTimer(room);
  const nowMs = Date.now();
  gs.phase = 'pick';
  gs.phaseStartedAt = nowMs;
  gs.phaseEndsAt = nowMs + TIME_PICK_MS;
  gs.submissions = new Map();
  gs.liveDrafts = new Map();
  gs.submittedIds = [];
  emitRoomState(room);
  room.gameTimer = setTimeout(() => finalizeTimeRound(room), TIME_PICK_MS + 450);
}

function checkTimePickComplete(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'time' || gs.phase !== 'pick') return;
  const connected = room.players.filter((p) => p.connected);
  if (connected.length === 0) return;
  const allSubmitted = connected.every((p) => gs.submissions.has(p.id));
  if (allSubmitted) {
    finalizeTimeRound(room);
  }
}

function finalizeTimeRound(room) {
  const gs = room.gameState;
  if (!gs || gs.gameId !== 'time' || gs.phase !== 'pick') return;
  clearRoomGameTimer(room);

  const roundData = gs.rounds[gs.round - 1];
  const results = room.players.map((p) => {
    const sub = gs.submissions.get(p.id);
    const draft = gs.liveDrafts.get(p.id);
    const guessMs = sub ? sub.guessMs : draft !== undefined ? draft : null;
    const score = scoreTimeMatch(roundData.targetMs, guessMs);

    return {
      playerId: p.id,
      number: p.number,
      nickname: p.nickname,
      colorIndex: p.colorIndex,
      guessMs: score.guessMs,
      diffMs: score.diffMs,
      errMs: score.errMs,
      accuracyPct: score.accuracyPct,
      roundPoints: score.roundPoints,
      submittedAt: sub ? sub.submittedAt : Number.MAX_SAFE_INTEGER,
      autoSubmitted: !sub,
      rank: 1,
      totalPointsAfter: 0,
    };
  });

  results.sort((a, b) => {
    if (a.errMs !== b.errMs) return a.errMs - b.errMs;
    if (a.submittedAt !== b.submittedAt) return a.submittedAt - b.submittedAt;
    return a.number - b.number;
  });

  results.forEach((item, idx) => {
    item.rank = idx + 1;
    const tot = ensurePlayerTotal(gs, item.playerId);
    tot.points += item.roundPoints;
    tot.roundsPlayed += 1;
    tot.totalAccuracy += item.accuracyPct;
    tot.avgAccuracy = Number((tot.totalAccuracy / tot.roundsPlayed).toFixed(1));
    if (item.rank === 1) tot.wins += 1;
    item.totalPointsAfter = tot.points;
  });

  const winner = results[0];
  gs.roundHistory.push({
    round: gs.round,
    targetMs: roundData.targetMs,
    winnerId: winner?.playerId || null,
    winnerNickname: winner?.nickname || '',
    winnerNumber: winner?.number || 1,
    winnerAccuracy: winner?.accuracyPct ?? 0,
  });

  const nowMs = Date.now();
  gs.phase = 'reveal';
  gs.phaseStartedAt = nowMs;
  gs.phaseEndsAt = null;
  gs.revealAt = nowMs + TIME_DRUMROLL_MS;
  gs.roundResults = results;
  emitRoomState(room);
}

function getOrCreateRoom(code) {
  const normalized = String(code || '').trim().toUpperCase();
  if (normalized && rooms.has(normalized)) {
    return rooms.get(normalized);
  }
  const finalCode = normalized && /^[A-Z0-9]{4,6}$/.test(normalized) ? normalized : generateRoomCode();
  const room = {
    code: finalCode,
    hostSocketId: null,
    players: [],
    crownPlayerId: null,
    screen: 'lobby',
    allRandomMode: false,
    selectedCategory: 'precision',
    gameState: null,
    gameTimer: null,
    createdAt: Date.now(),
  };
  rooms.set(finalCode, room);
  return room;
}

// REST Endpoints
app.get('/api/info', (req, res) => {
  res.json({
    name: 'ilo ocio',
    port: PORT,
    localIps: getLocalIPs(),
    activeRooms: rooms.size,
  });
});

app.get('/api/rtc-config', (req, res) => {
  const iceServers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];
  if (process.env.TURN_URL) {
    const turn = { urls: process.env.TURN_URL };
    if (process.env.TURN_USER) turn.username = process.env.TURN_USER;
    if (process.env.TURN_PASS) turn.credential = process.env.TURN_PASS;
    iceServers.push(turn);
  }
  res.json({ iceServers });
});

app.post('/api/feedback', async (req, res) => {
  const { category = 'other', message = '', contact = '', lang = 'en' } = req.body || {};
  const cleanMsg = String(message).trim();
  if (!cleanMsg) {
    return res.status(400).json({ ok: false, error: 'Message is required.' });
  }

  const endpoint = process.env.FORMSPREE_ENDPOINT || process.env.FEEDBACK_WEBHOOK_URL;
  const payload = {
    app: 'ilo ocio',
    category: String(category).slice(0, 32),
    message: cleanMsg.slice(0, 2000),
    contact: String(contact).slice(0, 120),
    lang,
    timestamp: new Date().toISOString(),
  };

  if (endpoint) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
      });
      if (response.ok) {
        return res.json({ ok: true, delivered: true });
      }
      return res.status(502).json({ ok: false, delivered: false, error: 'Upstream rejected feedback.' });
    } catch (err) {
      console.error('Feedback forward error:', err.message);
      return res.status(502).json({ ok: false, delivered: false, error: 'Could not forward feedback.' });
    }
  }

  console.log('[ilo-ocio feedback]', JSON.stringify(payload));
  return res.json({ ok: true, delivered: false, reason: 'email_not_configured' });
});

// Socket.IO Multiplayer Logic
io.on('connection', (socket) => {
  let joinedRoomCode = null;
  let role = null; // 'host' | 'player'
  let playerId = null;

  socket.on('host:create-room', ({ preferredCode } = {}, ack) => {
    const room = getOrCreateRoom(preferredCode);
    room.hostSocketId = socket.id;
    joinedRoomCode = room.code;
    role = 'host';
    socket.join(room.code);
    const state = publicRoomState(room);
    if (typeof ack === 'function') ack({ ok: true, state });
    emitRoomState(room);
    if (room.gameState?.gameId === 'time' && room.gameState.phase === 'run') {
      emitHostTimeRunSpec(room);
    }
  });

  socket.on('host:set-screen', ({ screen } = {}) => {
    if (role !== 'host' || !joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room) return;
    room.screen = screen;
    emitRoomState(room);
  });

  socket.on('player:join', ({ roomCode, nickname, playerToken } = {}, ack) => {
    const code = String(roomCode || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      if (typeof ack === 'function') ack({ ok: false, reason: 'room_not_found' });
      return;
    }

    // Reconnect check by playerToken
    if (playerToken) {
      const existing = room.players.find((p) => p.token === playerToken);
      if (existing) {
        if (existing.disconnectTimer) {
          clearTimeout(existing.disconnectTimer);
          existing.disconnectTimer = null;
        }
        existing.socketId = socket.id;
        existing.connected = true;
        existing.disconnectedAt = null;
        joinedRoomCode = room.code;
        role = 'player';
        playerId = existing.id;
        socket.join(room.code);

        const safePlayer = {
          id: existing.id,
          token: existing.token,
          number: existing.number,
          nickname: existing.nickname,
          colorIndex: existing.colorIndex,
          x: existing.x,
          y: existing.y,
          connected: existing.connected,
          joinedAt: existing.joinedAt,
        };
        const gs = room.gameState;
        const mySubmission = gs?.submissions?.get(existing.id) || null;
        const myDraft = gs?.liveDrafts?.get(existing.id) || null;

        io.to(room.code).emit('player:reconnected', {
          playerId: existing.id,
          number: existing.number,
          nickname: existing.nickname,
        });
        emitRoomState(room);
        if (typeof ack === 'function') {
          ack({
            ok: true,
            reconnected: true,
            player: safePlayer,
            state: publicRoomState(room),
            mySubmission,
            myDraft,
          });
        }
        return;
      }
    }

    const check = sanitizeNickname(nickname);
    if (!check.ok) {
      if (typeof ack === 'function') ack({ ok: false, reason: check.reason });
      return;
    }

    const nextNum = getNextAvailableNumber(room.players);
    if (nextNum === null) {
      if (typeof ack === 'function') ack({ ok: false, reason: 'room_full' });
      return;
    }

    const id = `p_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const token = playerToken || `t_${Math.random().toString(36).slice(2)}${Date.now()}`;
    const startX = 0.56 + ((nextNum - 1) % 4) * 0.105;
    const startY = 0.36 + Math.floor((nextNum - 1) / 4) * 0.24;

    const newPlayer = {
      id,
      token,
      socketId: socket.id,
      number: nextNum,
      nickname: check.value,
      colorIndex: null,
      x: startX,
      y: startY,
      connected: true,
      joinedAt: Date.now(),
    };

    room.players.push(newPlayer);
    if (!room.crownPlayerId) {
      room.crownPlayerId = newPlayer.id;
    }

    joinedRoomCode = room.code;
    role = 'player';
    playerId = newPlayer.id;
    socket.join(room.code);

    io.to(room.code).emit('player:joined', {
      player: {
        id: newPlayer.id,
        number: newPlayer.number,
        nickname: newPlayer.nickname,
        colorIndex: newPlayer.colorIndex,
      },
      isCrown: room.crownPlayerId === newPlayer.id,
    });
    emitRoomState(room);

    if (typeof ack === 'function') {
      ack({
        ok: true,
        player: { ...newPlayer, token },
        state: publicRoomState(room),
      });
    }
  });

  socket.on('player:select-color', ({ colorIndex } = {}, ack) => {
    if (role !== 'player' || !joinedRoomCode || !playerId) return;
    const room = rooms.get(joinedRoomCode);
    if (!room) return;
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return;

    const idx = Number(colorIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= TOTAL_COLORS) {
      if (typeof ack === 'function') ack({ ok: false, reason: 'invalid_color' });
      return;
    }

    const takenBy = room.players.find((p) => p.id !== playerId && p.colorIndex === idx);
    if (takenBy) {
      socket.emit('color:taken', { colorIndex: idx, byNickname: takenBy.nickname });
      if (typeof ack === 'function') ack({ ok: false, reason: 'color_taken' });
      return;
    }

    player.colorIndex = idx;
    io.to(room.code).emit('player:color-changed', {
      playerId: player.id,
      number: player.number,
      colorIndex: idx,
    });
    emitRoomState(room);
    if (typeof ack === 'function') ack({ ok: true, colorIndex: idx });
  });

  socket.on('host:assign-color', ({ playerId: targetPlayerId, colorIndex } = {}, ack) => {
    if (role !== 'host' || !joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room) return;
    const player = room.players.find((p) => p.id === targetPlayerId);
    if (!player) return;

    const idx = Number(colorIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= TOTAL_COLORS) return;

    const takenBy = room.players.find((p) => p.id !== targetPlayerId && p.colorIndex === idx);
    if (takenBy) {
      io.to(player.socketId).emit('color:taken', { colorIndex: idx, byNickname: takenBy.nickname });
      if (typeof ack === 'function') ack({ ok: false, reason: 'color_taken' });
      return;
    }

    player.colorIndex = idx;
    io.to(room.code).emit('player:color-changed', {
      playerId: player.id,
      number: player.number,
      colorIndex: idx,
    });
    emitRoomState(room);
    if (typeof ack === 'function') ack({ ok: true, colorIndex: idx });
  });

  socket.on('player:cursor', (payload) => {
    if (role !== 'player' || !joinedRoomCode || !playerId || !payload) return;
    const room = rooms.get(joinedRoomCode);
    if (!room) return;
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return;

    let seq = 0;
    let rawX = 0.5;
    let rawY = 0.5;
    let vx = 0;
    let vy = 0;
    let moving = false;

    if (Array.isArray(payload) && payload.length >= 6) {
      seq = Number(payload[0]) || 0;
      rawX = Number(payload[1]);
      rawY = Number(payload[2]);
      vx = Number(payload[3]) || 0;
      vy = Number(payload[4]) || 0;
      moving = Boolean(payload[5]);
    } else if (typeof payload === 'object') {
      seq = Number(payload.seq) || 0;
      rawX = Number(payload.x);
      rawY = Number(payload.y);
      vx = Number(payload.vx) || 0;
      vy = Number(payload.vy) || 0;
      moving = Boolean(payload.moving);
    }

    const cx = Math.max(0.02, Math.min(0.98, Number.isFinite(rawX) ? rawX : 0.5));
    const cy = Math.max(0.03, Math.min(0.97, Number.isFinite(rawY) ? rawY : 0.5));
    player.x = cx;
    player.y = cy;

    if (room.hostSocketId) {
      io.compress(false).volatile.to(room.hostSocketId).emit('c', [
        playerId,
        seq,
        cx,
        cy,
        vx,
        vy,
        moving ? 1 : 0,
      ]);
    }
  });

  socket.on('player:click', ({ x, y } = {}) => {
    if (role !== 'player' || !joinedRoomCode || !playerId) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !room.hostSocketId) return;
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return;

    io.to(room.hostSocketId).emit('cursor:click', {
      playerId,
      x: typeof x === 'number' ? x : player.x,
      y: typeof y === 'number' ? y : player.y,
    });
  });

  // WebRTC signaling relay for direct LAN P2P cursor DataChannels (~2-5ms latency!)
  socket.on('rtc:ready', () => {
    if (role !== 'player' || !joinedRoomCode || !playerId) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !room.hostSocketId) return;
    io.to(room.hostSocketId).emit('rtc:player-ready', { playerId });
  });

  socket.on('rtc:offer', ({ targetPlayerId, sdp } = {}) => {
    if (role !== 'host' || !joinedRoomCode || !targetPlayerId || !sdp) return;
    const room = rooms.get(joinedRoomCode);
    if (!room) return;
    const target = room.players.find((p) => p.id === targetPlayerId);
    if (!target || !target.socketId) return;
    io.to(target.socketId).emit('rtc:offer', {
      fromSocketId: socket.id,
      sdp,
    });
  });

  socket.on('rtc:answer', ({ sdp } = {}) => {
    if (role !== 'player' || !joinedRoomCode || !playerId || !sdp) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !room.hostSocketId) return;
    io.to(room.hostSocketId).emit('rtc:answer', {
      playerId,
      sdp,
    });
  });

  socket.on('rtc:ice', ({ targetPlayerId, candidate } = {}) => {
    if (!joinedRoomCode || !candidate) return;
    const room = rooms.get(joinedRoomCode);
    if (!room) return;
    if (role === 'host' && targetPlayerId) {
      const target = room.players.find((p) => p.id === targetPlayerId);
      if (target && target.socketId) {
        io.to(target.socketId).emit('rtc:ice', { candidate });
      }
    } else if (role === 'player' && playerId && room.hostSocketId) {
      io.to(room.hostSocketId).emit('rtc:ice', {
        playerId,
        candidate,
      });
    }
  });

  socket.on('crown:transfer', ({ targetPlayerId } = {}, ack) => {
    if (role !== 'player' || !joinedRoomCode || !playerId) return;
    const room = rooms.get(joinedRoomCode);
    if (!room) return;
    if (room.crownPlayerId !== playerId) {
      if (typeof ack === 'function') ack({ ok: false, reason: 'not_crown_holder' });
      return;
    }
    const target = room.players.find((p) => p.id === targetPlayerId && p.id !== playerId);
    if (!target) {
      if (typeof ack === 'function') ack({ ok: false, reason: 'invalid_target' });
      return;
    }

    const fromPlayer = room.players.find((p) => p.id === playerId);
    room.crownPlayerId = target.id;
    io.to(room.code).emit('crown:transferred', {
      fromId: fromPlayer?.id,
      fromNickname: fromPlayer?.nickname,
      toId: target.id,
      toNickname: target.nickname,
      toNumber: target.number,
    });
    emitRoomState(room);
    if (typeof ack === 'function') ack({ ok: true, crownPlayerId: target.id });
  });

  function isLeaderOrHost(room) {
    return role === 'host' || (role === 'player' && room.crownPlayerId === playerId);
  }

  function isGameControllerAllowed(room) {
    if (room.crownPlayerId) {
      return role === 'player' && room.crownPlayerId === playerId;
    }
    return role === 'host';
  }

  socket.on('player:open-lobby', () => {
    if (role !== 'player' || !joinedRoomCode || !playerId) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || room.crownPlayerId !== playerId) return;
    room.screen = 'lobby';
    emitRoomState(room);
  });

  socket.on('game:start', (_, ack) => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room) return;
    if (!isLeaderOrHost(room)) {
      if (typeof ack === 'function') ack({ ok: false, reason: 'not_authorized' });
      return;
    }
    if (room.players.length < 2) {
      if (typeof ack === 'function') ack({ ok: false, reason: 'need_more_players' });
      return;
    }

    const uncolored = room.players.filter((p) => p.colorIndex === null || p.colorIndex === undefined);
    if (uncolored.length > 0) {
      if (typeof ack === 'function') {
        ack({
          ok: false,
          reason: 'need_colors',
          missingNames: uncolored.map((p) => p.nickname),
        });
      }
      return;
    }

    clearRoomGameTimer(room);
    room.gameState = null;
    room.screen = 'hub';
    io.to(room.code).emit('game:started', {
      startedBy: role === 'player' ? playerId : 'host',
      playerCount: room.players.length,
    });
    emitRoomState(room);
    if (typeof ack === 'function') ack({ ok: true });
  });

  // --- Game Select Hub ---
  socket.on('hub:toggle-random', ({ enabled } = {}, ack) => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !isLeaderOrHost(room)) {
      if (typeof ack === 'function') ack({ ok: false, reason: 'not_authorized' });
      return;
    }
    room.allRandomMode = typeof enabled === 'boolean' ? enabled : !room.allRandomMode;
    emitRoomState(room);
    if (typeof ack === 'function') ack({ ok: true, allRandomMode: room.allRandomMode });
  });

  socket.on('hub:select-category', ({ category } = {}, ack) => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !isLeaderOrHost(room)) {
      if (typeof ack === 'function') ack({ ok: false, reason: 'not_authorized' });
      return;
    }
    const allowed = ['precision', 'rhythm', '4d', 'mafia', 'reaction', 'drawing'];
    if (!allowed.includes(category)) {
      if (typeof ack === 'function') ack({ ok: false, reason: 'invalid_category' });
      return;
    }
    room.selectedCategory = category;
    emitRoomState(room);
    if (typeof ack === 'function') ack({ ok: true, selectedCategory: room.selectedCategory });
  });

  socket.on('hub:launch-game', ({ gameId, skipInstructions = false } = {}, ack) => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !isLeaderOrHost(room)) {
      if (typeof ack === 'function') ack({ ok: false, reason: 'not_authorized' });
      return;
    }
    const resolved =
      gameId === 'random'
        ? PLAYABLE_GAME_IDS[Math.floor(Math.random() * PLAYABLE_GAME_IDS.length)]
        : gameId;
    if (resolved === 'color') {
      startColorGame(room, { skipInstructions: Boolean(skipInstructions) });
      if (typeof ack === 'function') ack({ ok: true, gameId: 'color' });
      return;
    }
    if (resolved === 'shape') {
      startShapeGame(room, { skipInstructions: Boolean(skipInstructions) });
      if (typeof ack === 'function') ack({ ok: true, gameId: 'shape' });
      return;
    }
    if (resolved === 'angle') {
      startAngleGame(room, { skipInstructions: Boolean(skipInstructions) });
      if (typeof ack === 'function') ack({ ok: true, gameId: 'angle' });
      return;
    }
    if (resolved === 'beat') {
      startBeatGame(room, { skipInstructions: Boolean(skipInstructions) });
      if (typeof ack === 'function') ack({ ok: true, gameId: 'beat' });
      return;
    }
    if (resolved === 'time') {
      startTimeGame(room, { skipInstructions: Boolean(skipInstructions) });
      if (typeof ack === 'function') ack({ ok: true, gameId: 'time' });
      return;
    }
    if (typeof ack === 'function') ack({ ok: false, reason: 'coming_soon' });
  });

  socket.on('game:back-to-hub', () => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !isGameControllerAllowed(room)) return;
    clearRoomGameTimer(room);
    room.gameState = null;
    room.screen = 'hub';
    emitRoomState(room);
  });

  socket.on('game:back-to-lobby', () => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room) return;
    const inGame = ['game:color', 'game:shape', 'game:angle', 'game:beat', 'game:time'].includes(room.screen);
    if (inGame && !isGameControllerAllowed(room)) return;
    clearRoomGameTimer(room);
    room.gameState = null;
    room.screen = 'lobby';
    emitRoomState(room);
  });

  // --- Color Sensitivity Game ---
  socket.on('color:instruction-nav', ({ action } = {}) => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !isGameControllerAllowed(room)) return;
    const gs = room.gameState;
    if (!gs || gs.gameId !== 'color' || gs.phase !== 'instructions') return;

    if (action === 'skip') {
      beginColorCountdown(room);
    } else if (action === 'next') {
      if (gs.instructionPage < 2) {
        gs.instructionPage += 1;
        emitRoomState(room);
      } else {
        beginColorCountdown(room);
      }
    } else if (action === 'prev') {
      if (gs.instructionPage > 0) {
        gs.instructionPage -= 1;
        emitRoomState(room);
      }
    }
  });

  socket.on('color:draft', ({ h, s, v } = {}) => {
    if (role !== 'player' || !joinedRoomCode || !playerId) return;
    const room = rooms.get(joinedRoomCode);
    const gs = room?.gameState;
    if (!gs || gs.gameId !== 'color' || gs.phase !== 'pick') return;
    if (gs.submissions.has(playerId)) return;
    gs.liveDrafts.set(playerId, {
      h: clamp(h, 0, 360),
      s: clamp(s, 0, 100),
      v: clamp(v, 0, 100),
    });
  });

  socket.on('color:submit', ({ h, s, v } = {}, ack) => {
    if (role !== 'player' || !joinedRoomCode || !playerId) return;
    const room = rooms.get(joinedRoomCode);
    const gs = room?.gameState;
    if (!gs || gs.gameId !== 'color' || gs.phase !== 'pick') {
      if (typeof ack === 'function') ack({ ok: false, reason: 'not_pick_phase' });
      return;
    }
    if (gs.submissions.has(playerId)) {
      const existing = gs.submissions.get(playerId);
      if (typeof ack === 'function') ack({ ok: true, already: true, hex: existing.hex });
      return;
    }

    const ch = clamp(h, 0, 360);
    const cs = clamp(s, 0, 100);
    const cv = clamp(v, 0, 100);
    const rgb = hsvToRgb(ch, cs, cv);
    const hex = rgbToHex(rgb.r, rgb.g, rgb.b);
    const entry = {
      h: ch,
      s: cs,
      v: cv,
      rgb,
      hex,
      submittedAt: Date.now(),
      autoSubmitted: false,
    };

    gs.submissions.set(playerId, entry);
    if (!gs.submittedIds.includes(playerId)) {
      gs.submittedIds.push(playerId);
    }

    io.to(room.code).emit('color:player-submitted', {
      playerId,
      count: gs.submittedIds.length,
      total: room.players.length,
    });
    if (typeof ack === 'function') ack({ ok: true, hex, submission: entry });

    const allIn = room.players.length > 0 && room.players.every((p) => gs.submissions.has(p.id));
    if (allIn) {
      checkColorPickComplete(room);
    } else {
      emitRoomState(room);
      checkColorPickComplete(room);
    }
  });

  socket.on('color:next-round', () => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !isGameControllerAllowed(room)) return;
    const gs = room.gameState;
    if (!gs || gs.gameId !== 'color' || gs.phase !== 'reveal') return;
    if (gs.round < gs.totalRounds) {
      gs.round += 1;
      beginColorCountdown(room);
    } else {
      gs.phase = 'final';
      gs.phaseStartedAt = Date.now();
      gs.phaseEndsAt = null;
      emitRoomState(room);
    }
  });

  socket.on('color:play-again', () => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !isGameControllerAllowed(room)) return;
    const gs = room.gameState;
    if (!gs || gs.gameId !== 'color' || gs.phase !== 'final') return;
    startColorGame(room, { skipInstructions: true });
  });

  // --- Shape Sensitivity Game ("Out of Shape!") ---
  socket.on('shape:instruction-nav', ({ action } = {}) => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !isGameControllerAllowed(room)) return;
    const gs = room.gameState;
    if (!gs || gs.gameId !== 'shape' || gs.phase !== 'instructions') return;

    if (action === 'skip') {
      beginShapeCountdown(room);
    } else if (action === 'next') {
      if (gs.instructionPage < 2) {
        gs.instructionPage += 1;
        emitRoomState(room);
      } else {
        beginShapeCountdown(room);
      }
    } else if (action === 'prev') {
      if (gs.instructionPage > 0) {
        gs.instructionPage -= 1;
        emitRoomState(room);
      }
    }
  });

  socket.on('shape:draft', ({ x, y, size, rotation } = {}) => {
    if (role !== 'player' || !joinedRoomCode || !playerId) return;
    const room = rooms.get(joinedRoomCode);
    const gs = room?.gameState;
    if (!gs || gs.gameId !== 'shape' || gs.phase !== 'pick') return;
    if (gs.submissions.has(playerId)) return;
    gs.liveDrafts.set(playerId, {
      x: clamp(x, 0, 100),
      y: clamp(y, 0, 100),
      size: clamp(size, SIZE_MIN, SIZE_MAX),
      rotation: normalizeDeg(rotation),
    });
  });

  socket.on('shape:submit', ({ x, y, size, rotation } = {}, ack) => {
    if (role !== 'player' || !joinedRoomCode || !playerId) return;
    const room = rooms.get(joinedRoomCode);
    const gs = room?.gameState;
    if (!gs || gs.gameId !== 'shape' || gs.phase !== 'pick') {
      if (typeof ack === 'function') ack({ ok: false, reason: 'not_pick_phase' });
      return;
    }
    if (gs.submissions.has(playerId)) {
      if (typeof ack === 'function') ack({ ok: true, already: true });
      return;
    }

    const entry = {
      x: clamp(x, 0, 100),
      y: clamp(y, 0, 100),
      size: clamp(size, SIZE_MIN, SIZE_MAX),
      rotation: normalizeDeg(rotation),
      submittedAt: Date.now(),
      autoSubmitted: false,
    };

    gs.submissions.set(playerId, entry);
    if (!gs.submittedIds.includes(playerId)) {
      gs.submittedIds.push(playerId);
    }

    io.to(room.code).emit('shape:player-submitted', {
      playerId,
      count: gs.submittedIds.length,
      total: room.players.length,
    });
    if (typeof ack === 'function') ack({ ok: true });

    const allIn = room.players.length > 0 && room.players.every((p) => gs.submissions.has(p.id));
    if (allIn) {
      checkShapePickComplete(room);
    } else {
      emitRoomState(room);
      checkShapePickComplete(room);
    }
  });

  socket.on('shape:skip-spotlight', () => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !isGameControllerAllowed(room)) return;
    const gs = room.gameState;
    if (!gs || gs.gameId !== 'shape' || gs.phase !== 'reveal') return;
    gs.revealSkipped = true;
    emitRoomState(room);
  });

  socket.on('shape:next-round', () => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !isGameControllerAllowed(room)) return;
    const gs = room.gameState;
    if (!gs || gs.gameId !== 'shape' || gs.phase !== 'reveal') return;
    if (gs.round < gs.totalRounds) {
      gs.round += 1;
      beginShapeCountdown(room);
    } else {
      gs.phase = 'final';
      gs.phaseStartedAt = Date.now();
      gs.phaseEndsAt = null;
      emitRoomState(room);
    }
  });

  socket.on('shape:play-again', () => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !isGameControllerAllowed(room)) return;
    const gs = room.gameState;
    if (!gs || gs.gameId !== 'shape' || gs.phase !== 'final') return;
    startShapeGame(room, { skipInstructions: true });
  });

  // --- Angle Sensitivity Game ("Acute Crisis!") ---
  socket.on('angle:instruction-nav', ({ action } = {}) => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !isGameControllerAllowed(room)) return;
    const gs = room.gameState;
    if (!gs || gs.gameId !== 'angle' || gs.phase !== 'instructions') return;

    if (action === 'skip') {
      beginAngleCountdown(room);
    } else if (action === 'next') {
      if (gs.instructionPage < 2) {
        gs.instructionPage += 1;
        emitRoomState(room);
      } else {
        beginAngleCountdown(room);
      }
    } else if (action === 'prev') {
      if (gs.instructionPage > 0) {
        gs.instructionPage -= 1;
        emitRoomState(room);
      }
    }
  });

  socket.on('angle:draft', ({ angle } = {}) => {
    if (role !== 'player' || !joinedRoomCode || !playerId) return;
    const room = rooms.get(joinedRoomCode);
    const gs = room?.gameState;
    if (!gs || gs.gameId !== 'angle' || gs.phase !== 'pick') return;
    if (gs.submissions.has(playerId)) return;
    gs.liveDrafts.set(playerId, { angle: clampAngle(angle) });
  });

  socket.on('angle:submit', ({ angle } = {}, ack) => {
    if (role !== 'player' || !joinedRoomCode || !playerId) return;
    const room = rooms.get(joinedRoomCode);
    const gs = room?.gameState;
    if (!gs || gs.gameId !== 'angle' || gs.phase !== 'pick') {
      if (typeof ack === 'function') ack({ ok: false, reason: 'not_pick_phase' });
      return;
    }
    if (gs.submissions.has(playerId)) {
      if (typeof ack === 'function') ack({ ok: true, already: true });
      return;
    }

    gs.submissions.set(playerId, {
      angle: clampAngle(angle),
      submittedAt: Date.now(),
      autoSubmitted: false,
    });
    if (!gs.submittedIds.includes(playerId)) {
      gs.submittedIds.push(playerId);
    }

    if (typeof ack === 'function') ack({ ok: true });
    const allIn = room.players.length > 0 && room.players.every((p) => gs.submissions.has(p.id));
    if (allIn) {
      checkAnglePickComplete(room);
    } else {
      emitRoomState(room);
      checkAnglePickComplete(room);
    }
  });

  socket.on('angle:skip-spotlight', () => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !isGameControllerAllowed(room)) return;
    const gs = room.gameState;
    if (!gs || gs.gameId !== 'angle' || gs.phase !== 'reveal') return;
    gs.revealSkipped = true;
    emitRoomState(room);
  });

  socket.on('angle:next-round', () => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !isGameControllerAllowed(room)) return;
    const gs = room.gameState;
    if (!gs || gs.gameId !== 'angle' || gs.phase !== 'reveal') return;
    if (gs.round < gs.totalRounds) {
      gs.round += 1;
      beginAngleCountdown(room);
    } else {
      gs.phase = 'final';
      gs.phaseStartedAt = Date.now();
      gs.phaseEndsAt = null;
      emitRoomState(room);
    }
  });

  socket.on('angle:play-again', () => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !isGameControllerAllowed(room)) return;
    const gs = room.gameState;
    if (!gs || gs.gameId !== 'angle' || gs.phase !== 'final') return;
    startAngleGame(room, { skipInstructions: true });
  });

  // --- Beat Matching Game ("Hey! You're Late!") ---
  socket.on('beat:instruction-nav', ({ action } = {}) => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !isGameControllerAllowed(room)) return;
    const gs = room.gameState;
    if (!gs || gs.gameId !== 'beat' || gs.phase !== 'instructions') return;

    if (action === 'skip') {
      beginBeatIntro(room);
    } else if (action === 'next') {
      if (gs.instructionPage < 2) {
        gs.instructionPage += 1;
        emitRoomState(room);
      } else {
        beginBeatIntro(room);
      }
    } else if (action === 'prev') {
      if (gs.instructionPage > 0) {
        gs.instructionPage -= 1;
        emitRoomState(room);
      }
    }
  });

  socket.on('beat:live-press', ({ pressed } = {}) => {
    if (role !== 'player' || !joinedRoomCode || !playerId) return;
    const room = rooms.get(joinedRoomCode);
    const gs = room?.gameState;
    if (!gs || gs.gameId !== 'beat' || gs.phase !== 'tap' || !room.hostSocketId) return;
    io.compress(false).volatile.to(room.hostSocketId).emit('beat:player-press', {
      playerId,
      pressed: Boolean(pressed),
    });
  });

  socket.on('beat:draft', ({ events } = {}) => {
    if (role !== 'player' || !joinedRoomCode || !playerId) return;
    const room = rooms.get(joinedRoomCode);
    const gs = room?.gameState;
    if (!gs || gs.gameId !== 'beat' || gs.phase !== 'tap') return;
    gs.liveDrafts.set(playerId, sanitizePlayerEvents(events, BEAT_DURATION_MS));
  });

  socket.on('beat:submit', ({ events } = {}, ack) => {
    if (role !== 'player' || !joinedRoomCode || !playerId) return;
    const room = rooms.get(joinedRoomCode);
    const gs = room?.gameState;
    if (!gs || gs.gameId !== 'beat' || gs.phase !== 'tap') {
      if (typeof ack === 'function') ack({ ok: false, reason: 'not_tap_phase' });
      return;
    }
    const clean = sanitizePlayerEvents(events, BEAT_DURATION_MS);
    gs.submissions.set(playerId, clean);
    if (!gs.submittedIds.includes(playerId)) {
      gs.submittedIds.push(playerId);
    }
    if (typeof ack === 'function') ack({ ok: true });
    // Note: intentionally wait for the full 7s groove + grace timer so all players finish cleanly on beat!
  });

  socket.on('beat:replay', () => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !isGameControllerAllowed(room)) return;
    const gs = room.gameState;
    if (!gs || gs.gameId !== 'beat' || gs.phase !== 'reveal') return;
    gs.replaySeq = (gs.replaySeq || 0) + 1;
    emitRoomState(room);
  });

  socket.on('beat:next-round', () => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !isGameControllerAllowed(room)) return;
    const gs = room.gameState;
    if (!gs || gs.gameId !== 'beat' || gs.phase !== 'reveal') return;
    if (gs.round < gs.totalRounds) {
      gs.round += 1;
      beginBeatIntro(room);
    } else {
      gs.phase = 'final';
      gs.phaseStartedAt = Date.now();
      gs.phaseEndsAt = null;
      emitRoomState(room);
    }
  });

  socket.on('beat:play-again', () => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !isGameControllerAllowed(room)) return;
    const gs = room.gameState;
    if (!gs || gs.gameId !== 'beat' || gs.phase !== 'final') return;
    startBeatGame(room, { skipInstructions: true });
  });

  // --- Time Sensitivity Game ("Time's Up... Maybe") ---
  socket.on('time:instruction-nav', ({ action } = {}) => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !isGameControllerAllowed(room)) return;
    const gs = room.gameState;
    if (!gs || gs.gameId !== 'time' || gs.phase !== 'instructions') return;

    if (action === 'skip') {
      beginTimeCountdown(room);
    } else if (action === 'next') {
      if (gs.instructionPage < 2) {
        gs.instructionPage += 1;
        emitRoomState(room);
      } else {
        beginTimeCountdown(room);
      }
    } else if (action === 'prev') {
      if (gs.instructionPage > 0) {
        gs.instructionPage -= 1;
        emitRoomState(room);
      }
    }
  });

  socket.on('time:run-complete', ({ round } = {}) => {
    if (role !== 'host' || !joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    const gs = room?.gameState;
    if (!gs || gs.gameId !== 'time' || gs.phase !== 'run') return;
    if (round !== undefined && Number(round) !== gs.round) return;
    beginTimePick(room);
  });

  socket.on('time:draft', ({ guessMs } = {}) => {
    if (role !== 'player' || !joinedRoomCode || !playerId) return;
    const room = rooms.get(joinedRoomCode);
    const gs = room?.gameState;
    if (!gs || gs.gameId !== 'time' || gs.phase !== 'pick') return;
    if (gs.submissions.has(playerId)) return;
    const clean = sanitizeTimeGuessMs(guessMs !== undefined ? Number(guessMs) / 1000 : null);
    if (clean !== null) gs.liveDrafts.set(playerId, clean);
  });

  socket.on('time:submit', ({ guessMs } = {}, ack) => {
    if (role !== 'player' || !joinedRoomCode || !playerId) return;
    const room = rooms.get(joinedRoomCode);
    const gs = room?.gameState;
    if (!gs || gs.gameId !== 'time' || gs.phase !== 'pick') {
      if (typeof ack === 'function') ack({ ok: false, reason: 'not_pick_phase' });
      return;
    }
    if (gs.submissions.has(playerId)) {
      if (typeof ack === 'function') ack({ ok: true, already: true });
      return;
    }
    const clean = sanitizeTimeGuessMs(guessMs !== undefined ? Number(guessMs) / 1000 : null);
    if (clean === null) {
      if (typeof ack === 'function') ack({ ok: false, reason: 'invalid_guess' });
      return;
    }
    gs.submissions.set(playerId, {
      guessMs: clean,
      submittedAt: Date.now(),
    });
    if (!gs.submittedIds.includes(playerId)) {
      gs.submittedIds.push(playerId);
    }
    if (typeof ack === 'function') ack({ ok: true });
    const allIn = room.players.length > 0 && room.players.every((p) => gs.submissions.has(p.id));
    if (allIn) {
      checkTimePickComplete(room);
    } else {
      emitRoomState(room);
      checkTimePickComplete(room);
    }
  });

  socket.on('time:next-round', () => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !isGameControllerAllowed(room)) return;
    const gs = room.gameState;
    if (!gs || gs.gameId !== 'time' || gs.phase !== 'reveal') return;
    if (gs.round < gs.totalRounds) {
      gs.round += 1;
      beginTimeCountdown(room);
    } else {
      gs.phase = 'final';
      gs.phaseStartedAt = Date.now();
      gs.phaseEndsAt = null;
      emitRoomState(room);
    }
  });

  socket.on('time:play-again', () => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room || !isGameControllerAllowed(room)) return;
    const gs = room.gameState;
    if (!gs || gs.gameId !== 'time' || gs.phase !== 'final') return;
    startTimeGame(room, { skipInstructions: true });
  });

  socket.on('disconnect', () => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room) return;

    if (role === 'player' && playerId) {
      const player = room.players.find((p) => p.id === playerId);
      // Race guard: ignore old socket closing after player already reconnected on a new socket!
      if (!player || player.socketId !== socket.id) return;

      player.connected = false;
      player.socketId = null;
      player.disconnectedAt = Date.now();
      emitRoomState(room);

      if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
      player.disconnectTimer = setTimeout(() => {
        const liveRoom = rooms.get(room.code);
        if (!liveRoom) return;
        const idx = liveRoom.players.findIndex((p) => p.id === playerId);
        if (idx === -1) return;
        const target = liveRoom.players[idx];
        if (target.connected) return;

        const [removed] = liveRoom.players.splice(idx, 1);
        io.to(liveRoom.code).emit('player:left', {
          playerId: removed.id,
          number: removed.number,
          nickname: removed.nickname,
        });
        if (liveRoom.crownPlayerId === removed.id) {
          const connectedPool = liveRoom.players
            .filter((p) => p.connected)
            .sort((a, b) => a.joinedAt - b.joinedAt);
          const fallbackPool = liveRoom.players.slice().sort((a, b) => a.joinedAt - b.joinedAt);
          const next = connectedPool[0] || fallbackPool[0] || null;
          liveRoom.crownPlayerId = next ? next.id : null;
          if (next) {
            io.to(liveRoom.code).emit('crown:transferred', {
              fromId: removed.id,
              fromNickname: removed.nickname,
              toId: next.id,
              toNickname: next.nickname,
              toNumber: next.number,
              auto: true,
            });
          }
        }
        checkColorPickComplete(liveRoom);
        checkShapePickComplete(liveRoom);
        checkAnglePickComplete(liveRoom);
        checkTimePickComplete(liveRoom);
        emitRoomState(liveRoom);
      }, PLAYER_DISCONNECT_GRACE_MS);

      checkColorPickComplete(room);
      checkShapePickComplete(room);
      checkAnglePickComplete(room);
      checkTimePickComplete(room);
    } else if (role === 'host' && room.hostSocketId === socket.id) {
      room.hostSocketId = null;
      // Keep room alive for 10 minutes so refreshes/reconnects stay smooth
      setTimeout(() => {
        const checkRoom = rooms.get(room.code);
        if (checkRoom && !checkRoom.hostSocketId && checkRoom.players.length === 0) {
          clearRoomGameTimer(checkRoom);
          rooms.delete(room.code);
        }
      }, 10 * 60 * 1000);
    }
  });
});

// Serve built Vite frontend
const distPath = path.join(__dirname, 'dist');
app.use(express.static(distPath));

app.get('/{*splat}', (req, res) => {
  res.sendFile(path.join(distPath, 'index.html'));
});

server.listen(PORT, '0.0.0.0', () => {
  const ips = getLocalIPs();
  console.log(`\n🎉 ilo ocio server running!`);
  console.log(`   Local:   http://localhost:${PORT}`);
  for (const ip of ips) {
    console.log(`   Wi-Fi:   http://${ip}:${PORT}  (phones can scan this QR code!)`);
  }
  console.log('');
});
