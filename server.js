import express from 'express';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_PLAYERS = 8;
const TOTAL_COLORS = 12;
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const app = express();
app.use(express.json({ limit: '100kb' }));

const server = http.createServer(app);
server.on('connection', (tcpSocket) => {
  tcpSocket.setNoDelay(true);
});
const io = new Server(server, {
  perMessageDeflate: false,
  pingInterval: 10000,
  pingTimeout: 5000,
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

function publicRoomState(room) {
  return {
    code: room.code,
    crownPlayerId: room.crownPlayerId,
    screen: room.screen,
    maxPlayers: MAX_PLAYERS,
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
        existing.socketId = socket.id;
        existing.connected = true;
        joinedRoomCode = room.code;
        role = 'player';
        playerId = existing.id;
        socket.join(room.code);
        if (typeof ack === 'function') {
          ack({ ok: true, player: existing, state: publicRoomState(room) });
        }
        emitRoomState(room);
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
    const startX = 0.28 + ((nextNum - 1) % 4) * 0.14;
    const startY = 0.34 + Math.floor((nextNum - 1) / 4) * 0.22;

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

  socket.on('game:start', (_, ack) => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room) return;
    const isHost = role === 'host';
    const isCrown = role === 'player' && room.crownPlayerId === playerId;
    if (!isHost && !isCrown) {
      if (typeof ack === 'function') ack({ ok: false, reason: 'not_authorized' });
      return;
    }
    if (room.players.length < 2) {
      if (typeof ack === 'function') ack({ ok: false, reason: 'need_more_players' });
      return;
    }

    room.screen = 'ready';
    io.to(room.code).emit('game:started', {
      startedBy: isCrown ? playerId : 'host',
      playerCount: room.players.length,
    });
    emitRoomState(room);
    if (typeof ack === 'function') ack({ ok: true });
  });

  socket.on('game:back-to-lobby', () => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room) return;
    room.screen = 'lobby';
    emitRoomState(room);
  });

  socket.on('disconnect', () => {
    if (!joinedRoomCode) return;
    const room = rooms.get(joinedRoomCode);
    if (!room) return;

    if (role === 'player' && playerId) {
      const idx = room.players.findIndex((p) => p.id === playerId);
      if (idx !== -1) {
        const [removed] = room.players.splice(idx, 1);
        io.to(room.code).emit('player:left', {
          playerId: removed.id,
          number: removed.number,
          nickname: removed.nickname,
        });
        if (room.crownPlayerId === removed.id) {
          const next = room.players.slice().sort((a, b) => a.joinedAt - b.joinedAt)[0];
          room.crownPlayerId = next ? next.id : null;
          if (next) {
            io.to(room.code).emit('crown:transferred', {
              fromId: removed.id,
              fromNickname: removed.nickname,
              toId: next.id,
              toNickname: next.nickname,
              toNumber: next.number,
              auto: true,
            });
          }
        }
        emitRoomState(room);
      }
    } else if (role === 'host' && room.hostSocketId === socket.id) {
      room.hostSocketId = null;
      // Keep room alive for 10 minutes so refreshes/reconnects stay smooth
      setTimeout(() => {
        const checkRoom = rooms.get(room.code);
        if (checkRoom && !checkRoom.hostSocketId && checkRoom.players.length === 0) {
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
