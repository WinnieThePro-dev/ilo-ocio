import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { io } from 'socket.io-client';

import './styles/tokens.css';
import './styles/global.css';
import './styles/home.css';
import './styles/loading.css';
import './styles/lobby.css';
import './styles/controller.css';

import { audioEngine, loadPrefs } from './audio/audioEngine.js';
import { createTranslator } from './i18n.js';
import { getPlayerColor } from './data/colors.js';
import { AnimatedBackground } from './components/AnimatedBackground.jsx';
import { LoadingScreen } from './components/LoadingScreen.jsx';
import { HomeScreen } from './screens/HomeScreen.jsx';
import { LobbyScreen } from './screens/LobbyScreen.jsx';
import { ReadyScreen } from './screens/ReadyScreen.jsx';
import { ControllerScreen } from './screens/ControllerScreen.jsx';

function HostApp() {
  const [prefs, setPrefs] = useState(() => loadPrefs());
  const [entered, setEntered] = useState(false);
  const [screen, setScreen] = useState('home'); // home | lobby | ready
  const [loading, setLoading] = useState(false);
  const [loadingDuration, setLoadingDuration] = useState(2600);
  const [nextScreen, setNextScreen] = useState(null);

  const [roomState, setRoomState] = useState(null);
  const cursorTargetsRef = useRef({});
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

  // Create/maintain host room on Socket.IO
  useEffect(() => {
    const socket = io({ transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('host:create-room', {}, (res) => {
        if (res?.ok) setRoomState(res.state);
      });
    });

    socket.on('room:state', (state) => {
      setRoomState(state);
      if (state.screen === 'ready') {
        setScreen('ready');
      } else if (state.screen === 'lobby' && screenRef.current === 'ready') {
        setScreen('lobby');
      }
    });

    socket.on('player:joined', ({ player }) => {
      audioEngine.playSfx('playerJoin', player.number);
      audioEngine.say('playerJoin', { number: player.number });
      showToast(
        langRef.current === 'ko'
          ? `${player.nickname} (P${player.number}) 입장!`
          : `${player.nickname} (P${player.number}) joined!`
      );
    });

    socket.on('player:color-changed', ({ playerId, colorIndex }) => {
      const color = getPlayerColor(colorIndex);
      audioEngine.playSfx('colorPick', colorIndex);
      if (color) {
        audioEngine.say('colorPick', { colorName: langRef.current === 'ko' ? color.ko : color.en });
      }
      setTappedMap((prev) => ({ ...prev, [playerId]: Date.now() }));
    });

    // ZERO-LAG: write directly to mutable ref — zero React re-renders!
    socket.on('cursor:move', ({ playerId, x, y, vx, vy, moving }) => {
      cursorTargetsRef.current[playerId] = { x, y, vx, vy, moving, updatedAt: performance.now() };
    });

    socket.on('cursor:click', ({ playerId, x, y }) => {
      audioEngine.playSfx('trackpadTap');
      const ts = Date.now();
      setTappedMap((prev) => ({ ...prev, [playerId]: ts }));
      setLastClickEvent({ playerId, x, y, ts });
    });

    socket.on('crown:transferred', ({ toNickname }) => {
      audioEngine.playSfx('crownTransfer');
      audioEngine.say('crown');
      showToast(`👑 ${toNickname}`);
    });

    socket.on('game:started', () => {
      audioEngine.playSfx('gameStartFanfare');
      audioEngine.say('gameStart');
      setScreen('ready');
    });

    return () => socket.disconnect();
  }, []);

  const navigateWithLoading = (targetScreen, durationMs = 2600) => {
    setLoadingDuration(durationMs);
    setNextScreen(targetScreen);
    setLoading(true);
    setTimeout(() => {
      // Switch underneath while screen is still black!
      setScreen(targetScreen);
      socketRef.current?.emit('host:set-screen', { screen: targetScreen });
    }, Math.round(durationMs * 0.65));
  };

  const handleLoadingDone = () => {
    const dest = nextScreenRef.current;
    setLoading(false);
    if (dest === 'lobby') {
      audioEngine.startBgm('lobby');
      audioEngine.say('ready');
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
          onStartGame={() => socketRef.current?.emit('game:start')}
          onAssignColorFromHost={handleAssignColorFromHost}
        />
      )}

      {screen === 'ready' && (
        <ReadyScreen
          roomState={roomState}
          t={t}
          onBackToLobby={() => {
            socketRef.current?.emit('game:back-to-lobby');
            setScreen('lobby');
          }}
          onBackHome={() => navigateWithLoading('home', 1900)}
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
    <div className="app-stage">
      <AnimatedBackground calm />
      <ControllerScreen t={t} lang={prefs.lang} />
    </div>
  );
}

function Root() {
  const isController = window.location.pathname.startsWith('/play');
  return isController ? <ControllerApp /> : <HostApp />;
}

createRoot(document.getElementById('root')).render(<Root />);
