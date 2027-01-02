import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { io } from 'socket.io-client';

import './styles/tokens.css';
import './styles/global.css';
import './styles/home.css';
import './styles/loading.css';
import './styles/lobby.css';
import './styles/controller.css';
import './styles/hub.css';
import './styles/colorGame.css';
import './styles/shapeGame.css';
import './styles/angleGame.css';
import './styles/beatGame.css';
import './styles/timeGame.css';

import { audioEngine, loadPrefs } from './audio/audioEngine.js';
import { createTranslator } from './i18n.js';
import { getPlayerColor } from './data/colors.js';
import { AnimatedBackground } from './components/AnimatedBackground.jsx';
import { LoadingScreen } from './components/LoadingScreen.jsx';
import { HomeScreen } from './screens/HomeScreen.jsx';
import { LobbyScreen } from './screens/LobbyScreen.jsx';
import { GameHubScreen } from './screens/GameHubScreen.jsx';
import { ColorGameHost } from './games/color/ColorGameHost.jsx';
import { ShapeGameHost } from './games/shape/ShapeGameHost.jsx';
import { AngleGameHost } from './games/angle/AngleGameHost.jsx';
import { BeatGameHost } from './games/beat/BeatGameHost.jsx';
import { TimeGameHost } from './games/time/TimeGameHost.jsx';
import { ControllerScreen } from './screens/ControllerScreen.jsx';
import { HostP2PManager } from './net/p2pCursor.js';

function HostApp() {
  const [prefs, setPrefs] = useState(() => loadPrefs());
  const [entered, setEntered] = useState(false);
  const [screen, setScreen] = useState('home'); // home | lobby | hub | game:color | game:shape | game:angle | game:beat | game:time
  const [loading, setLoading] = useState(false);
  const [loadingDuration, setLoadingDuration] = useState(2600);
  const [nextScreen, setNextScreen] = useState(null);

  const [roomState, setRoomState] = useState(null);
  const [timeRunSpec, setTimeRunSpec] = useState(null);
  const cursorTargetsRef = useRef({});
  const lastCursorSeqRef = useRef({});
  const lastClickTimeRef = useRef({});
  const clockOffsetRef = useRef(0);
  const beatLivePressRef = useRef({});
  const [tappedMap, setTappedMap] = useState({});
  const [lastClickEvent, setLastClickEvent] = useState(null);
  const [toast, setToast] = useState('');

  const socketRef = useRef(null);
  const langRef = useRef(prefs.lang);
  const screenRef = useRef(screen);
  const nextScreenRef = useRef(nextScreen);
  langRef.current = prefs.lang;
  screenRef.current = screen;
  nextScreenRef.current = nextScreen;

  const t = createTranslator(prefs.lang);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 2400);
  };

  const handleUpdatePrefs = (patch) => {
    setPrefs((prev) => {
      const merged = { ...prev, ...patch };
      audioEngine.applyPrefs(merged);
      return merged;
    });
  };

  // Create/maintain host room on Socket.IO + direct LAN WebRTC P2P DataChannels!
  useEffect(() => {
    const socket = io({ transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    const handleCursorMove = ({ playerId, seq = 0, x, y, vx, vy, moving, transport = 'net' }) => {
      if (typeof seq === 'number' && seq > 0) {
        const prevSeq = lastCursorSeqRef.current[playerId] || 0;
        if (seq < prevSeq && prevSeq - seq < 500) return;
        lastCursorSeqRef.current[playerId] = seq;
      }
      cursorTargetsRef.current[playerId] = {
        x,
        y,
        vx,
        vy,
        moving,
        transport,
        updatedAt: performance.now(),
      };
    };

    const handleCompactCursor = (arr) => {
      if (!Array.isArray(arr) || arr.length < 7) return;
      handleCursorMove({
        playerId: arr[0],
        seq: Number(arr[1]) || 0,
        x: Number(arr[2]) || 0.5,
        y: Number(arr[3]) || 0.5,
        vx: Number(arr[4]) || 0,
        vy: Number(arr[5]) || 0,
        moving: Boolean(arr[6]),
        transport: 'net',
      });
    };

    const handleCursorClick = ({ playerId, x, y }) => {
      const now = performance.now();
      const prev = lastClickTimeRef.current[playerId] || 0;
      if (now - prev < 80) return; // Deduplicate P2P + Socket.IO fallback
      lastClickTimeRef.current[playerId] = now;
      audioEngine.playSfx('trackpadTap');
      const ts = Date.now();
      setTappedMap((m) => ({ ...m, [playerId]: ts }));
      if (screenRef.current === 'lobby' || screenRef.current === 'hub') {
        setLastClickEvent({ playerId, x, y, ts });
      }
    };

    const p2p = new HostP2PManager({
      socket,
      onCursor: handleCursorMove,
      onClick: handleCursorClick,
    });

    const hostRoomCodeRef = { current: null };
    socket.on('connect', () => {
      socket.emit('host:create-room', { preferredCode: hostRoomCodeRef.current || undefined }, (res) => {
        if (res?.ok) {
          hostRoomCodeRef.current = res.state.code;
          if (res.state?.serverNow) {
            clockOffsetRef.current = res.state.serverNow - Date.now();
          }
          setRoomState(res.state);
          p2p.syncPlayers(res.state.players || []);
        }
      });
    });

    socket.on('room:state', (state) => {
      if (state?.serverNow) {
        clockOffsetRef.current = state.serverNow - Date.now();
      }
      if (state?.screen !== 'game:beat' || state?.game?.phase !== 'tap') {
        beatLivePressRef.current = {};
      }
      if (state?.screen !== 'game:time' || state?.game?.phase !== 'run') {
        setTimeRunSpec(null);
      }
      setRoomState(state);
      p2p.syncPlayers(state.players || []);
      if (
        state.screen === 'hub' ||
        state.screen === 'game:color' ||
        state.screen === 'game:shape' ||
        state.screen === 'game:angle' ||
        state.screen === 'game:beat' ||
        state.screen === 'game:time'
      ) {
        if (state.screen !== screenRef.current) setLastClickEvent(null);
        setScreen(state.screen);
      } else if (state.screen === 'lobby' && (screenRef.current !== 'home' || Boolean(state.crownPlayerId))) {
        if (screenRef.current !== 'lobby') setLastClickEvent(null);
        setScreen('lobby');
      }
    });

    socket.on('time:host-run-spec', (spec) => {
      if (spec && typeof spec.targetMs === 'number') {
        setTimeRunSpec(spec);
      }
    });

    socket.on('beat:player-press', ({ playerId, pressed }) => {
      if (!playerId) return;
      beatLivePressRef.current[playerId] = Boolean(pressed);
    });

    socket.on('player:joined', ({ player }) => {
      audioEngine.playSfx('playerJoin', player.number);
      showToast(
        langRef.current === 'ko'
          ? `${player.nickname} (P${player.number}) 입장!`
          : `${player.nickname} (P${player.number}) joined!`
      );
    });

    socket.on('player:reconnected', ({ nickname }) => {
      audioEngine.playSfx('click');
      showToast(
        langRef.current === 'ko'
          ? `${nickname}님이 다시 연결됐어요!`
          : `${nickname} reconnected!`
      );
    });

    socket.on('player:color-changed', ({ playerId, colorIndex }) => {
      audioEngine.playSfx('colorPick', colorIndex);
      setTappedMap((prev) => ({ ...prev, [playerId]: Date.now() }));
    });

    // ZERO-LAG: write directly to mutable ref — zero React re-renders!
    socket.on('c', handleCompactCursor);
    socket.on('cursor:move', handleCursorMove);
    socket.on('cursor:click', handleCursorClick);

    socket.on('crown:transferred', ({ toNickname }) => {
      audioEngine.playSfx('crownTransfer');
      showToast(langRef.current === 'ko' ? `새 방장: ${toNickname}` : `New Leader: ${toNickname}`);
    });

    socket.on('game:started', () => {
      audioEngine.playSfx('gameStartFanfare');
      setLastClickEvent(null);
      setScreen('hub');
    });

    return () => {
      p2p.destroy();
      socket.disconnect();
    };
  }, []);

  useEffect(() => {
    setLastClickEvent(null);
  }, [screen]);

  const navigateWithLoading = (targetScreen, durationMs = 2600) => {
    setLastClickEvent(null);
    setLoadingDuration(durationMs);
    setNextScreen(targetScreen);
    setLoading(true);
    setTimeout(() => {
      // Switch underneath while screen is still black!
      setLastClickEvent(null);
      setScreen(targetScreen);
      socketRef.current?.emit('host:set-screen', { screen: targetScreen });
    }, Math.round(durationMs * 0.65));
  };

  const handleLoadingDone = () => {
    const dest = nextScreenRef.current;
    setLoading(false);
    if (dest === 'lobby') {
      audioEngine.startBgm('lobby');
    } else if (dest === 'home') {
      audioEngine.startBgm('home');
    }
    setNextScreen(null);
  };

  const handleAssignColorFromHost = (playerId, colorIndex) => {
    const players = roomState?.players || [];
    const owner = players.find((p) => p.colorIndex === colorIndex);
    if (owner && owner.id !== playerId) {
      audioEngine.playSfx('colorTaken');
      return;
    }
    socketRef.current?.emit('host:assign-color', { playerId, colorIndex });
  };

  const handleStartGame = () => {
    socketRef.current?.emit('game:start', {}, (res) => {
      if (res && !res.ok) {
        audioEngine.playSfx('error');
        if (res.reason === 'need_colors') {
          const count = res.missingNames?.length || 1;
          showToast(
            langRef.current === 'ko'
              ? `모두 색상을 먼저 골라주세요! (${count}명 남음)`
              : `Everyone must pick a colour first! (${count} left)`
          );
        } else {
          showToast(
            langRef.current === 'ko'
              ? '최소 2명이 모여야 시작할 수 있어요!'
              : 'Need at least 2 players to start!'
          );
        }
      }
    });
  };

  const hasController = Boolean(roomState?.crownPlayerId);
  const crownName = (roomState?.players || []).find((p) => p.id === roomState?.crownPlayerId)?.nickname || '';

  return (
    <div className="app-stage">
      <AnimatedBackground calm={screen !== 'home'} />

      {toast && <div className="toast-pill">{toast}</div>}

      {screen === 'home' && (
        <HomeScreen
          entered={entered}
          onEnter={() => setEntered(true)}
          onStart={() => navigateWithLoading('lobby', 2600)}
          prefs={prefs}
          onUpdatePrefs={handleUpdatePrefs}
          t={t}
          hasController={hasController}
          crownName={crownName}
        />
      )}

      {screen === 'lobby' && (
        <LobbyScreen
          roomState={roomState}
          cursorTargetsRef={cursorTargetsRef}
          tappedMap={tappedMap}
          lastClickEvent={lastClickEvent}
          lang={prefs.lang}
          t={t}
          onBack={() => navigateWithLoading('home', 1900)}
          onStartGame={handleStartGame}
          onAssignColorFromHost={handleAssignColorFromHost}
          hasController={hasController}
        />
      )}

      {screen === 'hub' && (
        <GameHubScreen
          roomState={roomState}
          cursorTargetsRef={cursorTargetsRef}
          tappedMap={tappedMap}
          lastClickEvent={lastClickEvent}
          lang={prefs.lang}
          t={t}
          onBackToLobby={() => socketRef.current?.emit('game:back-to-lobby')}
          onToggleRandom={() => socketRef.current?.emit('hub:toggle-random')}
          onSelectCategory={(category) => socketRef.current?.emit('hub:select-category', { category })}
          onLaunchGame={(gameId) => socketRef.current?.emit('hub:launch-game', { gameId })}
          hasController={hasController}
        />
      )}

      {screen === 'game:color' && (
        <ColorGameHost
          roomState={roomState}
          clockOffsetMs={clockOffsetRef.current}
          t={t}
          lang={prefs.lang}
          onInstructionNav={(action) => socketRef.current?.emit('color:instruction-nav', { action })}
          onNextRound={() => socketRef.current?.emit('color:next-round')}
          onPlayAgain={() => socketRef.current?.emit('color:play-again')}
          onBackToHub={() => socketRef.current?.emit('game:back-to-hub')}
          onBackToLobby={() => socketRef.current?.emit('game:back-to-lobby')}
          hasController={hasController}
        />
      )}

      {screen === 'game:shape' && (
        <ShapeGameHost
          roomState={roomState}
          clockOffsetMs={clockOffsetRef.current}
          t={t}
          lang={prefs.lang}
          onInstructionNav={(action) => socketRef.current?.emit('shape:instruction-nav', { action })}
          onSkipSpotlight={() => socketRef.current?.emit('shape:skip-spotlight')}
          onNextRound={() => socketRef.current?.emit('shape:next-round')}
          onPlayAgain={() => socketRef.current?.emit('shape:play-again')}
          onBackToHub={() => socketRef.current?.emit('game:back-to-hub')}
          onBackToLobby={() => socketRef.current?.emit('game:back-to-lobby')}
          hasController={hasController}
        />
      )}

      {screen === 'game:angle' && (
        <AngleGameHost
          roomState={roomState}
          clockOffsetMs={clockOffsetRef.current}
          t={t}
          lang={prefs.lang}
          onInstructionNav={(action) => socketRef.current?.emit('angle:instruction-nav', { action })}
          onSkipSpotlight={() => socketRef.current?.emit('angle:skip-spotlight')}
          onNextRound={() => socketRef.current?.emit('angle:next-round')}
          onPlayAgain={() => socketRef.current?.emit('angle:play-again')}
          onBackToHub={() => socketRef.current?.emit('game:back-to-hub')}
          onBackToLobby={() => socketRef.current?.emit('game:back-to-lobby')}
          hasController={hasController}
        />
      )}

      {screen === 'game:beat' && (
        <BeatGameHost
          roomState={roomState}
          clockOffsetMs={clockOffsetRef.current}
          beatLivePressRef={beatLivePressRef}
          t={t}
          lang={prefs.lang}
          onInstructionNav={(action) => socketRef.current?.emit('beat:instruction-nav', { action })}
          onTriggerReplay={() => socketRef.current?.emit('beat:replay')}
          onNextRound={() => socketRef.current?.emit('beat:next-round')}
          onPlayAgain={() => socketRef.current?.emit('beat:play-again')}
          onBackToHub={() => socketRef.current?.emit('game:back-to-hub')}
          onBackToLobby={() => socketRef.current?.emit('game:back-to-lobby')}
          hasController={hasController}
        />
      )}

      {screen === 'game:time' && (
        <TimeGameHost
          roomState={roomState}
          timeRunSpec={timeRunSpec}
          clockOffsetMs={clockOffsetRef.current}
          t={t}
          lang={prefs.lang}
          onInstructionNav={(action) => socketRef.current?.emit('time:instruction-nav', { action })}
          onRunComplete={(completedRound) => socketRef.current?.emit('time:run-complete', { round: completedRound })}
          onNextRound={() => socketRef.current?.emit('time:next-round')}
          onPlayAgain={() => socketRef.current?.emit('time:play-again')}
          onBackToHub={() => socketRef.current?.emit('game:back-to-hub')}
          onBackToLobby={() => socketRef.current?.emit('game:back-to-lobby')}
          hasController={hasController}
        />
      )}

      <LoadingScreen visible={loading} durationMs={loadingDuration} onComplete={handleLoadingDone} />
    </div>
  );
}

function ControllerApp() {
  const [prefs] = useState(() => loadPrefs());
  const t = createTranslator(prefs.lang);
  return (
    <div className="app-stage app-stage--controller">
      <ControllerScreen t={t} lang={prefs.lang} />
    </div>
  );
}

function Root() {
  const isController = window.location.pathname.startsWith('/play');
  return isController ? <ControllerApp /> : <HostApp />;
}

createRoot(document.getElementById('root')).render(<Root />);
