import React, { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { getPlayerColor } from '../data/colors.js';
import { MascotFace, CrownIcon } from '../components/MascotFace.jsx';
import { CrownTransferModal } from '../components/CrownTransferModal.jsx';
import { LandscapeGuard } from '../components/LandscapeGuard.jsx';
import { audioEngine } from '../audio/audioEngine.js';
import { PlayerP2PClient } from '../net/p2pCursor.js';
import { ColorGameController } from '../games/color/ColorGameController.jsx';
import { ShapeGameController } from '../games/shape/ShapeGameController.jsx';
import { AngleGameController } from '../games/angle/AngleGameController.jsx';
import { BeatGameController } from '../games/beat/BeatGameController.jsx';
import { TimeGameController } from '../games/time/TimeGameController.jsx';

const SESSION_KEY = 'ilo_ocio_sessions_v1';
const TAB_SESSION_KEY = 'ilo_ocio_tab_session_v1';
const SESSION_TTL_MS = 6 * 60 * 60 * 1000;

function readStore(storage, key) {
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function loadSavedSessions() {
  const now = Date.now();
  const rooms = {};
  const shared = readStore(localStorage, SESSION_KEY);
  for (const [code, entry] of Object.entries(shared?.rooms || {})) {
    if (entry && entry.token && now - (entry.savedAt || 0) < SESSION_TTL_MS) {
      rooms[code] = entry;
    }
  }
  // Per-tab sessionStorage overrides shared localStorage so multiple test-phone tabs stay isolated!
  const tab = readStore(sessionStorage, TAB_SESSION_KEY);
  if (tab && tab.roomCode && tab.token && now - (tab.savedAt || 0) < SESSION_TTL_MS) {
    rooms[tab.roomCode] = { token: tab.token, nickname: tab.nickname || '', savedAt: tab.savedAt };
  }
  return {
    rooms,
    lastNickname: typeof shared?.lastNickname === 'string' ? shared.lastNickname : '',
  };
}

function saveRoomSession(code, token, nickname) {
  if (!code || !token) return;
  const upper = code.toUpperCase();
  const savedAt = Date.now();
  try {
    sessionStorage.setItem(
      TAB_SESSION_KEY,
      JSON.stringify({ roomCode: upper, token, nickname: nickname || '', savedAt })
    );
  } catch {}
  try {
    const shared = readStore(localStorage, SESSION_KEY) || { rooms: {}, lastNickname: '' };
    const nextRooms = { ...(shared.rooms || {}) };
    nextRooms[upper] = { token, nickname: nickname || '', savedAt };
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ rooms: nextRooms, lastNickname: nickname || shared.lastNickname || '' })
    );
  } catch {}
}

function clearRoomSession(code) {
  if (!code) return;
  const upper = code.toUpperCase();
  try {
    const tab = readStore(sessionStorage, TAB_SESSION_KEY);
    if (tab?.roomCode === upper) sessionStorage.removeItem(TAB_SESSION_KEY);
  } catch {}
  try {
    const shared = readStore(localStorage, SESSION_KEY);
    if (shared?.rooms?.[upper]) {
      delete shared.rooms[upper];
      localStorage.setItem(SESSION_KEY, JSON.stringify(shared));
    }
  } catch {}
}

/**
 * Portrait-locked Phone Controller with Apple Magic Trackpad physics!
 *
 * Trackpad physics modeled after macOS Magic Trackpad:
 * - Pure relative deltas (lift finger & reposition with ZERO cursor jump)
 * - Non-linear velocity-based pointer acceleration curve:
 *     slow finger -> precise targeting
 *     fast flick  -> sweeping across the full TV screen
 * - Smooth exponential inertial momentum / coasting after flick release
 * - Tap-to-click detection (<220ms & <10px total movement) + tactile click bar
 * - Haptic pulses (navigator.vibrate) + crisp mechanical SFX on every action
 */
function appleAccelGain(speedPxPerMs) {
  const s = Math.max(0, speedPxPerMs);
  if (s < 0.16) return 0.48;
  if (s < 0.5) return 0.48 + ((s - 0.16) / 0.34) * 0.47;
  if (s < 1.15) return 0.95 + ((s - 0.5) / 0.65) * 0.48;
  return Math.min(1.65, 1.43 + (s - 1.15) * 0.22);
}

export function ControllerScreen({ t, lang }) {
  const params = new URLSearchParams(window.location.search);
  const initialRoom = (params.get('room') || '').toUpperCase();
  const initialStore = useRef(loadSavedSessions());
  const initialSavedForRoom = initialRoom ? initialStore.current.rooms[initialRoom] : null;

  const [roomCode, setRoomCode] = useState(initialRoom);
  const [nickname, setNickname] = useState(
    () => initialSavedForRoom?.nickname || initialStore.current.lastNickname || ''
  );
  const [error, setError] = useState('');
  const [joinedPlayer, setJoinedPlayer] = useState(null);
  const [roomState, setRoomState] = useState(null);
  const [connected, setConnected] = useState(false);
  const [autoReconnecting, setAutoReconnecting] = useState(Boolean(initialSavedForRoom));
  const [p2pActive, setP2pActive] = useState(false);
  const [toast, setToast] = useState('');
  const [crownModalOpen, setCrownModalOpen] = useState(false);
  const [hubConfirmOpen, setHubConfirmOpen] = useState(false);
  const [padPressed, setPadPressed] = useState(false);
  const [ripples, setRipples] = useState([]);
  const [myColorSubmission, setMyColorSubmission] = useState(null);
  const [myColorDraft, setMyColorDraft] = useState(null);

  const socketRef = useRef(null);
  const p2pRef = useRef(null);
  const p2pActiveRef = useRef(false);
  p2pActiveRef.current = p2pActive;
  const joinedPlayerRef = useRef(null);
  joinedPlayerRef.current = joinedPlayer;
  const roomCodeRef = useRef(roomCode);
  roomCodeRef.current = roomCode;
  const autoTriedRef = useRef(false);
  const clockOffsetRef = useRef(0);
  const cursorRef = useRef({ x: 0.5, y: 0.5, vx: 0, vy: 0 });
  const cursorSeqRef = useRef(0);
  const lastSentRef = useRef({ time: 0, x: -1, y: -1, moving: false });
  const padRectRef = useRef(null);
  const pendingEmitRef = useRef(null);
  const emitRafRef = useRef(null);
  const fingerDotRef = useRef(null);
  const touchRef = useRef({
    active: false,
    id: null,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    startX: 0,
    startY: 0,
    startTime: 0,
    moved: 0,
    emaVx: 0,
    emaVy: 0,
  });
  const coastRafRef = useRef(null);
  const padRef = useRef(null);
  const bumpCooldownRef = useRef(0);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 2400);
  };

  // Attempt native portrait orientation lock where supported (Android Chrome/PWA)
  useEffect(() => {
    try {
      if (screen.orientation && typeof screen.orientation.lock === 'function') {
        screen.orientation.lock('portrait').catch(() => {});
      }
    } catch {}
  }, []);

  // Keep trackpad bounding rect cached on resize so pointer moves NEVER cause layout thrash
  useEffect(() => {
    const updatePadRect = () => {
      if (padRef.current) {
        padRectRef.current = padRef.current.getBoundingClientRect();
      }
    };
    window.addEventListener('resize', updatePadRect);
    return () => window.removeEventListener('resize', updatePadRect);
  }, []);

  // Unified join / auto-reconnect helper
  const attemptJoin = ({ code, nick, token = null, isAuto = false }) => {
    const socket = socketRef.current;
    const upperCode = String(code || '').trim().toUpperCase();
    if (!socket || !upperCode) {
      if (isAuto) setAutoReconnecting(false);
      return;
    }

    socket.emit(
      'player:join',
      { roomCode: upperCode, nickname: nick, playerToken: token || undefined },
      (res) => {
        if (!res?.ok) {
          if (isAuto) {
            clearRoomSession(upperCode);
            setAutoReconnecting(false);
            return;
          }
          audioEngine.playSfx('error');
          audioEngine.vibrate([30, 30, 30]);
          if (res?.reason === 'room_not_found') setError(t('roomNotFound'));
          else if (res?.reason === 'room_full') setError(t('roomFull'));
          else if (res?.reason === 'english_only') setError(t('nicknameErrorEnglish'));
          else setError(t('roomNotFound'));
          return;
        }

        if (res.state?.serverNow) {
          clockOffsetRef.current = res.state.serverNow - Date.now();
        }
        const playerObj = {
          ...res.player,
          token: res.player.token || token,
        };
        saveRoomSession(upperCode, playerObj.token, playerObj.nickname);

        cursorRef.current.x = playerObj.x;
        cursorRef.current.y = playerObj.y;
        setJoinedPlayer(playerObj);
        joinedPlayerRef.current = playerObj;
        setRoomState(res.state);
        setMyColorSubmission(res.mySubmission || null);
        setMyColorDraft(res.myDraft || null);
        setAutoReconnecting(false);
        setError('');
        p2pRef.current?.requestHandshake();

        if (res.reconnected) {
          audioEngine.playSfx('click');
          audioEngine.vibrate([12, 20]);
          showToast(t('reconnectedToast', { name: playerObj.nickname }));
        } else {
          audioEngine.playSfx('playerJoin', playerObj.number);
          audioEngine.vibrate([18, 25, 32]);
        }
      }
    );
  };

  // Connect Socket.IO (WebSocket-first for ultra-low latency!) + Direct Wi-Fi WebRTC P2P!
  useEffect(() => {
    const socket = io({ transports: ['websocket', 'polling'], upgrade: true });
    socketRef.current = socket;

    const p2p = new PlayerP2PClient({
      socket,
      onStatusChange: (open) => setP2pActive(open),
    });
    p2pRef.current = p2p;

    socket.on('connect', () => {
      setConnected(true);
      const curPlayer = joinedPlayerRef.current;
      if (curPlayer && curPlayer.token) {
        // Re-bind socket.id on server right after phone unlock / network drop!
        attemptJoin({
          code: roomCodeRef.current,
          nick: curPlayer.nickname,
          token: curPlayer.token,
          isAuto: true,
        });
      } else if (initialRoom && !autoTriedRef.current) {
        const saved = loadSavedSessions().rooms[initialRoom];
        if (saved?.token) {
          autoTriedRef.current = true;
          attemptJoin({
            code: initialRoom,
            nick: saved.nickname || '',
            token: saved.token,
            isAuto: true,
          });
        } else {
          setAutoReconnecting(false);
        }
      }
    });
    socket.on('disconnect', () => {
      setConnected(false);
      setP2pActive(false);
    });

    socket.on('room:state', (state) => {
      if (state?.serverNow) {
        clockOffsetRef.current = state.serverNow - Date.now();
      }
      setRoomState(state);
      setJoinedPlayer((prev) => {
        if (!prev) return prev;
        const fresh = state.players.find((p) => p.id === prev.id);
        return fresh ? { ...prev, ...fresh, token: prev.token } : prev;
      });
    });

    socket.on('color:taken', ({ byNickname }) => {
      audioEngine.playSfx('colorTaken');
      audioEngine.vibrate([35, 35, 35]);
      showToast(t('colorTakenToast', { name: byNickname || '?' }));
    });

    socket.on('crown:transferred', ({ toId, toNickname }) => {
      audioEngine.playSfx('crownTransfer');
      setJoinedPlayer((prev) => {
        if (prev && prev.id === toId) {
          audioEngine.vibrate([20, 35, 45, 35, 60]);
          showToast(t('crownReceivedToast'));
        } else {
          audioEngine.vibrate(14);
          showToast(t('crownPassedToast', { name: toNickname }));
        }
        return prev;
      });
    });

    socket.on('game:started', () => {
      audioEngine.playSfx('gameStartFanfare');
      audioEngine.vibrate([30, 40, 60]);
      showToast(t('startedToast'));
    });

    const handleResume = () => {
      if (document.visibilityState === 'hidden') return;
      if (!socket.connected) {
        socket.connect();
      } else if (joinedPlayerRef.current) {
        p2pRef.current?.requestHandshake();
      }
    };
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('pageshow', handleResume);
    window.addEventListener('online', handleResume);

    return () => {
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('pageshow', handleResume);
      window.removeEventListener('online', handleResume);
      p2p.destroy();
      p2pRef.current = null;
      socket.disconnect();
      if (coastRafRef.current) cancelAnimationFrame(coastRafRef.current);
      if (emitRafRef.current) clearTimeout(emitRafRef.current);
    };
  }, []);

  const transmitCursor = (payload) => {
    const now = performance.now();
    const last = lastSentRef.current;
    if (
      !payload.immediate &&
      Math.abs(payload.x - last.x) < 0.00035 &&
      Math.abs(payload.y - last.y) < 0.00035 &&
      payload.moving === last.moving
    ) {
      return;
    }

    const seq = ++cursorSeqRef.current;
    lastSentRef.current = { time: now, x: payload.x, y: payload.y, moving: payload.moving };

    // Prefer direct Wi-Fi WebRTC binary DataChannel (~2-5ms!), fallback to uncompressed volatile Socket.IO!
    const sentP2P = p2pRef.current?.sendCursor(seq, payload.x, payload.y, payload.vx, payload.vy, payload.moving);
    if (!sentP2P) {
      socketRef.current.compress(false).volatile.emit('player:cursor', [
        seq,
        Number(payload.x.toFixed(4)),
        Number(payload.y.toFixed(4)),
        Number(payload.vx.toFixed(4)),
        Number(payload.vy.toFixed(4)),
        payload.moving ? 1 : 0,
      ]);
    }
  };

  const flushCursor = () => {
    emitRafRef.current = null;
    const payload = pendingEmitRef.current;
    pendingEmitRef.current = null;
    if (!payload || !socketRef.current || !joinedPlayerRef.current) return;
    transmitCursor(payload);
  };

  // Leading-edge synchronous send (0ms wait on first move!), 120Hz on P2P / 60Hz on NET
  const emitCursor = (moving, vx = 0, vy = 0, immediate = false) => {
    if (!socketRef.current || !joinedPlayerRef.current) return;
    const payload = {
      x: cursorRef.current.x,
      y: cursorRef.current.y,
      vx,
      vy,
      moving,
      immediate,
    };
    const now = performance.now();
    const minInterval = p2pActiveRef.current ? 8 : 16;
    const elapsed = now - lastSentRef.current.time;

    if (immediate || elapsed >= minInterval) {
      if (emitRafRef.current) {
        clearTimeout(emitRafRef.current);
        emitRafRef.current = null;
      }
      pendingEmitRef.current = null;
      transmitCursor(payload);
      return;
    }

    pendingEmitRef.current = payload;
    if (!emitRafRef.current) {
      emitRafRef.current = setTimeout(flushCursor, Math.max(1, Math.ceil(minInterval - elapsed)));
    }
  };

  const moveFingerDot = (clientX, clientY) => {
    const dot = fingerDotRef.current;
    if (!dot) return;
    const rect = padRectRef.current || padRef.current?.getBoundingClientRect();
    if (!rect) return;
    padRectRef.current = rect;
    dot.style.opacity = '1';
    dot.style.transform = `translate3d(${clientX - rect.left}px, ${clientY - rect.top}px, 0) translate(-50%, -50%)`;
  };

  const hideFingerDot = () => {
    const dot = fingerDotRef.current;
    if (dot) dot.style.opacity = '0';
  };

  const triggerRipple = (clientX, clientY) => {
    const rect = padRectRef.current || padRef.current?.getBoundingClientRect();
    if (!rect) return;
    const id = `${Date.now()}_${Math.random()}`;
    setRipples((prev) => [...prev.slice(-3), { id, x: clientX - rect.left, y: clientY - rect.top }]);
    setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 450);
  };

  const fireClick = (clientX, clientY) => {
    audioEngine.unlock();
    audioEngine.playSfx('trackpadTap');
    audioEngine.vibrate(12);
    if (clientX !== undefined && clientY !== undefined) {
      triggerRipple(clientX, clientY);
    }
    if (socketRef.current && joinedPlayerRef.current) {
      const cx = cursorRef.current.x;
      const cy = cursorRef.current.y;
      const sentP2P = p2pRef.current?.sendClick(cx, cy);
      if (!sentP2P) {
        socketRef.current.emit('player:click', { x: cx, y: cy });
      }
    }
  };

  const applyDelta = (rawDx, rawDy, dtMs) => {
    const dt = Math.max(4, Math.min(48, dtMs));
    const speed = Math.hypot(rawDx, rawDy) / dt;
    const gain = appleAccelGain(speed);

    const normScale = 1 / Math.max(480, window.innerWidth * 1.55);
    const nx = rawDx * gain * normScale;
    const ny = rawDy * gain * normScale * 1.12;

    let nextX = cursorRef.current.x + nx;
    let nextY = cursorRef.current.y + ny;

    const now = performance.now();
    if ((nextX < 0.02 || nextX > 0.98 || nextY < 0.03 || nextY > 0.97) && now - bumpCooldownRef.current > 260) {
      bumpCooldownRef.current = now;
      audioEngine.vibrate(8);
    }

    nextX = Math.max(0.02, Math.min(0.98, nextX));
    nextY = Math.max(0.03, Math.min(0.97, nextY));

    cursorRef.current.x = nextX;
    cursorRef.current.y = nextY;

    const tState = touchRef.current;
    tState.emaVx = tState.emaVx * 0.5 + nx * 0.5;
    tState.emaVy = tState.emaVy * 0.5 + ny * 0.5;

    emitCursor(true, tState.emaVx, tState.emaVy);
  };

  const startCoasting = () => {
    if (coastRafRef.current) cancelAnimationFrame(coastRafRef.current);
    let vx = touchRef.current.emaVx;
    let vy = touchRef.current.emaVy;
    let last = performance.now();

    const step = (now) => {
      const dt = Math.max(8, Math.min(40, now - last));
      last = now;
      const decay = Math.pow(0.84, dt / 16.67);
      vx *= decay;
      vy *= decay;

      const speed = Math.hypot(vx, vy);
      if (speed < 0.0012) {
        emitCursor(false, 0, 0, true);
        coastRafRef.current = null;
        return;
      }

      cursorRef.current.x = Math.max(0.02, Math.min(0.98, cursorRef.current.x + vx));
      cursorRef.current.y = Math.max(0.03, Math.min(0.97, cursorRef.current.y + vy));
      emitCursor(true, vx, vy);
      coastRafRef.current = requestAnimationFrame(step);
    };

    if (Math.hypot(vx, vy) > 0.006) {
      coastRafRef.current = requestAnimationFrame(step);
    } else {
      emitCursor(false, 0, 0, true);
    }
  };

  const onPadPointerDown = (e) => {
    e.preventDefault();
    audioEngine.unlock();
    if (coastRafRef.current) {
      cancelAnimationFrame(coastRafRef.current);
      coastRafRef.current = null;
    }
    if (padRef.current) {
      padRectRef.current = padRef.current.getBoundingClientRect();
    }
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {}
    const now = performance.now();
    touchRef.current = {
      active: true,
      id: e.pointerId,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTime: now,
      startX: e.clientX,
      startY: e.clientY,
      startTime: now,
      moved: 0,
      emaVx: 0,
      emaVy: 0,
    };
    setPadPressed(true);
    moveFingerDot(e.clientX, e.clientY);
  };

  const onPadPointerMove = (e) => {
    const tState = touchRef.current;
    if (!tState.active || tState.id !== e.pointerId) return;
    e.preventDefault();
    const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null;
    const list = events && events.length > 0 ? events : [e];
    for (let i = 0; i < list.length; i++) {
      const ev = list[i];
      const now = performance.now();
      const dx = ev.clientX - tState.lastX;
      const dy = ev.clientY - tState.lastY;
      const dt = now - tState.lastTime;

      tState.moved += Math.hypot(dx, dy);
      tState.lastX = ev.clientX;
      tState.lastY = ev.clientY;
      tState.lastTime = now;

      applyDelta(dx, dy, dt);
    }
    const lastEv = list[list.length - 1];
    moveFingerDot(lastEv.clientX, lastEv.clientY);
  };

  const onPadPointerUp = (e) => {
    const tState = touchRef.current;
    if (!tState.active || tState.id !== e.pointerId) return;
    e.preventDefault();
    const elapsed = performance.now() - tState.startTime;
    const totalMoved = tState.moved;
    tState.active = false;
    setPadPressed(false);
    hideFingerDot();

    if (elapsed < 220 && totalMoved < 11) {
      fireClick(e.clientX, e.clientY);
      emitCursor(false, 0, 0, true);
    } else {
      startCoasting();
    }
  };

  const handleJoin = (e) => {
    e.preventDefault();
    audioEngine.unlock();
    const clean = nickname.trim();
    if (!clean) {
      setError(t('nicknameErrorEmpty'));
      audioEngine.playSfx('error');
      audioEngine.vibrate([30, 30]);
      return;
    }
    if (clean.length > 12) {
      setError(t('nicknameErrorLong'));
      audioEngine.playSfx('error');
      return;
    }
    if (!/^[A-Za-z0-9 ]+$/.test(clean)) {
      setError(t('nicknameErrorEnglish'));
      audioEngine.playSfx('error');
      audioEngine.vibrate([30, 30]);
      return;
    }

    setError('');
    attemptJoin({ code: roomCode.trim().toUpperCase(), nick: clean, token: null, isAuto: false });
  };

  const handleTransferCrown = (targetPlayerId) => {
    socketRef.current?.emit('crown:transfer', { targetPlayerId });
  };

  const handleStartFromPhone = () => {
    audioEngine.unlock();
    socketRef.current?.emit('game:start', {}, (res) => {
      if (res && !res.ok) {
        audioEngine.playSfx('error');
        audioEngine.vibrate([30, 35, 30]);
        if (res.reason === 'need_colors') {
          showToast(t('needAllColors', { count: res.missingNames?.length || 1 }));
        } else {
          showToast(t('needMorePlayers'));
        }
        return;
      }
      audioEngine.vibrate([20, 30, 50]);
    });
  };

  const isCrown = joinedPlayer && roomState?.crownPlayerId === joinedPlayer.id;
  const color = joinedPlayer ? getPlayerColor(joinedPlayer.colorIndex) : null;
  const players = roomState?.players || [];
  const crownPlayer = players.find((p) => p.id === roomState?.crownPlayerId);
  const uncoloredPlayers = players.filter((p) => p.colorIndex === null || p.colorIndex === undefined);
  const allColored = players.length > 0 && uncoloredPlayers.length === 0;
  const canStart = players.length >= 2 && allColored;
  const activeScreen = roomState?.screen || 'lobby';

  return (
    <>
      <LandscapeGuard t={t} />

      <div className="ctrl-root">
        {toast && <div className="toast-pill">{toast}</div>}

        {!joinedPlayer ? (
          <div className="ctrl-join">
            {autoReconnecting ? (
              <div className="ctrl-join-card" id="ctrl-auto-reconnecting">
                <MascotFace
                  ringColor="#0F172A"
                  eyeColor="#0F172A"
                  className="ctrl-join-mascot"
                />
                <div className="ctrl-join-title">{t('autoReconnectingTitle')}</div>
                <div className="ctrl-join-room">{roomCode || '----'}</div>
                <p className="ctrl-hint">{t('autoReconnectingSub')}</p>
              </div>
            ) : (
            <form className="ctrl-join-card" onSubmit={handleJoin}>
              <MascotFace
                ringColor="#0F172A"
                eyeColor="#0F172A"
                className="ctrl-join-mascot"
              />
              <div className="ctrl-join-title">ilo ocio</div>
              <div className="ctrl-join-room">{roomCode || '----'}</div>

              {!initialRoom && (
                <div className="ctrl-field">
                  <label className="ctrl-label" htmlFor="ctrl-room-input">{t('roomCode')}</label>
                  <input
                    id="ctrl-room-input"
                    type="text"
                    className="ctrl-input"
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                    placeholder="OCIO"
                    autoCapitalize="characters"
                  />
                </div>
              )}

              <div className="ctrl-field">
                <label className="ctrl-label" htmlFor="ctrl-nickname-input">{t('nicknameLabel')}</label>
                <input
                  id="ctrl-nickname-input"
                  type="text"
                  className="ctrl-input"
                  value={nickname}
                  onChange={(e) => {
                    setNickname(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder={t('nicknamePlaceholder')}
                  maxLength={12}
                  autoComplete="off"
                  autoCapitalize="words"
                />
                <div className="ctrl-hint">{t('nicknameHint')}</div>
              </div>

              {error && <div className="ctrl-error">{error}</div>}

              <button
                type="submit"
                id="ctrl-join-btn"
                className="ctrl-join-btn"
                disabled={!connected}
              >
                {connected ? t('joinBtn') : t('reconnecting')}
              </button>
            </form>
            )}
          </div>
        ) : (
          <div className="ctrl-active">
            {/* Compact Matte Hardware HUD */}
            <div className="ctrl-hud">
              <div className="ctrl-player-info">
                <div
                  className="ctrl-num-badge"
                  style={{
                    background: color ? color.hex : '#0F172A',
                    color: color ? color.text : '#FFFFFF',
                  }}
                >
                  {joinedPlayer.number}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div className="ctrl-name">
                    {isCrown && <CrownIcon className="ctrl-inline-crown" />}
                    <span className="ctrl-name-text">{joinedPlayer.nickname}</span>
                    <button
                      type="button"
                      className={`ctrl-link-pill ${p2pActive ? 'ctrl-link-pill--p2p' : ''}`}
                      title={p2pActive ? 'Direct Wi-Fi P2P active' : 'Tap to retry direct P2P'}
                      onClick={() => {
                        if (!p2pActive) {
                          audioEngine.vibrate(10);
                          p2pRef.current?.requestHandshake();
                          showToast(lang === 'ko' ? '직접 연결(P2P) 다시 시도 중...' : 'Retrying direct P2P...');
                        }
                      }}
                    >
                      <span className="ctrl-link-dot" />
                      {p2pActive ? 'P2P' : 'NET'}
                    </button>
                  </div>
                  {isCrown && (
                    <div className="ctrl-crown-status">
                      {t('youAreCrown')}
                    </div>
                  )}
                </div>
              </div>

              {isCrown && (
                <div className="ctrl-hud-actions">
                  {['game:color', 'game:shape', 'game:angle', 'game:beat', 'game:time'].includes(activeScreen) && (
                    <button
                      type="button"
                      id="ctrl-midgame-hub-btn"
                      className="ctrl-hub-btn"
                      onClick={() => {
                        audioEngine.unlock();
                        audioEngine.playSfx('click');
                        audioEngine.vibrate(14);
                        const phase = roomState?.game?.phase || 'instructions';
                        if (phase === 'instructions' || phase === 'final') {
                          socketRef.current?.emit('game:back-to-hub');
                        } else {
                          setHubConfirmOpen(true);
                        }
                      }}
                    >
                      <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                        <rect x="1" y="1" width="6" height="6" rx="1.5" />
                        <rect x="9" y="1" width="6" height="6" rx="1.5" />
                        <rect x="1" y="9" width="6" height="6" rx="1.5" />
                        <rect x="9" y="9" width="6" height="6" rx="1.5" />
                      </svg>
                      <span>{t('midgameHubBtn')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    id="ctrl-give-crown-btn"
                    className="ctrl-give-crown-btn"
                    onClick={() => {
                      audioEngine.playSfx('modalOpen');
                      audioEngine.vibrate(14);
                      setCrownModalOpen(true);
                    }}
                  >
                    {t('giveCrown')}
                  </button>
                </div>
              )}
            </div>

            {activeScreen === 'game:color' ? (
              <ColorGameController
                socket={socketRef.current}
                roomState={roomState}
                joinedPlayer={joinedPlayer}
                isCrown={isCrown}
                initialSubmission={myColorSubmission}
                initialDraft={myColorDraft}
                clockOffsetMs={clockOffsetRef.current}
                t={t}
                lang={lang}
              />
            ) : activeScreen === 'game:shape' ? (
              <ShapeGameController
                socket={socketRef.current}
                roomState={roomState}
                joinedPlayer={joinedPlayer}
                isCrown={isCrown}
                initialDraft={myColorDraft}
                clockOffsetMs={clockOffsetRef.current}
                t={t}
              />
            ) : activeScreen === 'game:angle' ? (
              <AngleGameController
                socket={socketRef.current}
                roomState={roomState}
                joinedPlayer={joinedPlayer}
                isCrown={isCrown}
                initialDraft={myColorDraft}
                clockOffsetMs={clockOffsetRef.current}
                t={t}
              />
            ) : activeScreen === 'game:beat' ? (
              <BeatGameController
                socket={socketRef.current}
                roomState={roomState}
                joinedPlayer={joinedPlayer}
                isCrown={isCrown}
                clockOffsetMs={clockOffsetRef.current}
                t={t}
                lang={lang}
              />
            ) : activeScreen === 'game:time' ? (
              <TimeGameController
                socket={socketRef.current}
                roomState={roomState}
                joinedPlayer={joinedPlayer}
                isCrown={isCrown}
                clockOffsetMs={clockOffsetRef.current}
                t={t}
              />
            ) : (
              <>
                {/* Subtle full-width status strip */}
                <div
                  className={`ctrl-banner ${
                    activeScreen === 'lobby' && (!color || (isCrown && players.length >= 2 && !allColored))
                      ? 'ctrl-banner--warn'
                      : activeScreen === 'lobby' && isCrown && canStart
                      ? 'ctrl-banner--ok'
                      : ''
                  }`}
                >
                  {activeScreen === 'hub'
                    ? isCrown
                      ? t('hubBannerLeader')
                      : t('hubBannerPlayer', { name: crownPlayer?.nickname || 'Leader' })
                    : !color
                    ? t('pickColorPrompt')
                    : isCrown
                    ? players.length < 2
                      ? t('needMorePlayers')
                      : !allColored
                      ? t('needAllColors', { count: uncoloredPlayers.length })
                      : t('readyToStart')
                    : !allColored
                    ? t('needAllColors', { count: uncoloredPlayers.length })
                    : t('waitingLeader', { name: crownPlayer?.nickname || 'Leader' })}
                </div>

                {/* Sleek Anodized Space Black Magic Trackpad surface */}
                <div
                  ref={padRef}
                  id="mac-trackpad"
                  className={`mac-trackpad ${padPressed ? 'mac-trackpad--pressed' : ''}`}
                  onPointerDown={onPadPointerDown}
                  onPointerMove={onPadPointerMove}
                  onPointerUp={onPadPointerUp}
                  onPointerCancel={onPadPointerUp}
                  onContextMenu={(e) => e.preventDefault()}
                >
                  {color && (
                    <div
                      className="mac-trackpad-accent-bar"
                      style={{ background: color.hex }}
                      aria-hidden="true"
                    />
                  )}
                  <div className="mac-trackpad-subtle-grid" />

                  <div className="mac-trackpad-watermark">
                    <MascotFace
                      ringColor="#FFFFFF"
                      eyeColor="#FFFFFF"
                      className="mac-trackpad-watermark-face"
                    />
                    <div className="mac-trackpad-hint">{t('trackpadHint')}</div>
                  </div>

                  <div
                    ref={fingerDotRef}
                    className="pad-finger-dot"
                    style={{
                      top: 0,
                      left: 0,
                      opacity: 0,
                      borderColor: color ? color.hex : '#F3F5F9',
                      willChange: 'transform, opacity',
                    }}
                  />

                  {ripples.map((r) => (
                    <div
                      key={r.id}
                      className="pad-ripple"
                      style={{
                        left: r.x,
                        top: r.y,
                        borderColor: color ? color.hex : '#F3F5F9',
                      }}
                    />
                  ))}
                </div>

                {/* Bottom tactile Click bar + Leader Start / Lobby button */}
                <div className="ctrl-bottom-bar">
                  <button
                    type="button"
                    id="ctrl-click-btn"
                    className={`ctrl-click-pad ${color ? 'ctrl-click-pad--colored' : ''}`}
                    style={
                      color
                        ? { background: color.hex, color: color.text, borderColor: color.hex }
                        : undefined
                    }
                    onClick={() => fireClick()}
                  >
                    {t('clickBtn')}
                  </button>

                  {isCrown && activeScreen === 'home' && (
                    <button
                      type="button"
                      id="ctrl-open-lobby-btn"
                      className="ctrl-start-btn"
                      onClick={() => {
                        audioEngine.playSfx('click');
                        audioEngine.vibrate(14);
                        socketRef.current?.emit('player:open-lobby');
                      }}
                    >
                      {t('homeOpenLobbyBtn')}
                    </button>
                  )}

                  {isCrown && activeScreen === 'lobby' && (
                    <button
                      type="button"
                      id="ctrl-start-btn"
                      className="ctrl-start-btn"
                      disabled={!canStart}
                      onClick={handleStartFromPhone}
                    >
                      {t('startGame')}
                    </button>
                  )}

                  {isCrown && activeScreen === 'hub' && (
                    <button
                      type="button"
                      id="ctrl-hub-back-btn"
                      className="ctrl-click-pad"
                      style={{ flex: 0.72 }}
                      onClick={() => {
                        audioEngine.playSfx('click');
                        socketRef.current?.emit('game:back-to-lobby');
                      }}
                    >
                      ← {t('hubBackLobby')}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        <CrownTransferModal
          open={crownModalOpen}
          onClose={() => setCrownModalOpen(false)}
          players={players}
          myId={joinedPlayer?.id}
          onConfirmTransfer={handleTransferCrown}
          t={t}
        />

        {hubConfirmOpen && (
          <div id="ctrl-hub-confirm-modal" className="modal-backdrop" onClick={() => setHubConfirmOpen(false)}>
            <div className="modal-card ctrl-modal-card" onClick={(e) => e.stopPropagation()}>
              <h2 className="ctrl-modal-title">{t('midgameHubConfirmTitle')}</h2>
              <p className="ctrl-modal-sub">{t('midgameHubConfirmBody')}</p>
              <div className="ctrl-modal-actions">
                <button
                  type="button"
                  id="ctrl-hub-confirm-cancel"
                  className="ctrl-modal-btn"
                  onClick={() => setHubConfirmOpen(false)}
                >
                  {t('cancel')}
                </button>
                <button
                  type="button"
                  id="ctrl-hub-confirm-yes"
                  className="ctrl-modal-btn ctrl-modal-btn--confirm"
                  onClick={() => {
                    setHubConfirmOpen(false);
                    audioEngine.playSfx('click');
                    audioEngine.vibrate(18);
                    socketRef.current?.emit('game:back-to-hub');
                  }}
                >
                  {t('midgameHubConfirmYes')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
