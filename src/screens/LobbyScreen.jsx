import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { PLAYER_COLORS, getPlayerColor } from '../data/colors.js';
import { MascotFace, CrownIcon } from '../components/MascotFace.jsx';
import { PlayerCursor } from '../components/PlayerCursor.jsx';
import { audioEngine } from '../audio/audioEngine.js';

export function LobbyScreen({
  roomState,
  cursors,
  tappedMap,
  lastClickEvent,
  lang,
  t,
  onBack,
  onStartGame,
  onAssignColorFromHost,
}) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [joinUrl, setJoinUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [hoveredColorMap, setHoveredColorMap] = useState({});
  const swatchRefs = useRef({});
  const startBtnRef = useRef(null);

  const roomCode = roomState?.code || '----';
  const players = roomState?.players || [];
  const crownId = roomState?.crownPlayerId;
  const canStart = players.length >= 2;

  // Build real scannable QR code using detected LAN IP if running on localhost!
  useEffect(() => {
    if (!roomCode || roomCode === '----') return;
    let active = true;

    async function buildQr() {
      let baseOrigin = window.location.origin;
      const host = window.location.hostname;
      if (host === 'localhost' || host === '127.0.0.1') {
        try {
          const res = await fetch('/api/info');
          const info = await res.json();
          if (info.localIps && info.localIps.length > 0 && window.location.port === String(info.port)) {
            baseOrigin = `${window.location.protocol}//${info.localIps[0]}:${info.port}`;
          }
        } catch {}
      }
      const url = `${baseOrigin}/play?room=${encodeURIComponent(roomCode)}`;
      if (!active) return;
      setJoinUrl(url);
      try {
        const dataUrl = await QRCode.toDataURL(url, {
          width: 420,
          margin: 1,
          errorCorrectionLevel: 'M',
          color: {
            dark: '#000000',
            light: '#FFFFFF',
          },
        });
        if (active) setQrDataUrl(dataUrl);
      } catch (err) {
        console.error('QR generation failed:', err);
      }
    }

    buildQr();
    return () => {
      active = false;
    };
  }, [roomCode]);

  // Highlight swatches when a player's trackpad cursor hovers over them!
  useEffect(() => {
    const nextHover = {};
    players.forEach((p) => {
      const m = cursors[p.id];
      const cx = (m?.x ?? p.x ?? -1) * window.innerWidth;
      const cy = (m?.y ?? p.y ?? -1) * window.innerHeight;
      for (const c of PLAYER_COLORS) {
        const el = swatchRefs.current[c.index];
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (cx >= r.left - 8 && cx <= r.right + 8 && cy >= r.top - 8 && cy <= r.bottom + 8) {
          nextHover[c.index] = true;
        }
      }
    });
    setHoveredColorMap(nextHover);
  }, [cursors, players]);

  // Hit-test remote phone trackpad taps/clicks against the 12 color swatches & Start Game button!
  useEffect(() => {
    if (!lastClickEvent) return;
    const { playerId, x, y } = lastClickEvent;
    const cx = x * window.innerWidth;
    const cy = y * window.innerHeight;

    // 1. Check color swatches
    for (const c of PLAYER_COLORS) {
      const el = swatchRefs.current[c.index];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (cx >= r.left - 10 && cx <= r.right + 10 && cy >= r.top - 10 && cy <= r.bottom + 10) {
        onAssignColorFromHost(playerId, c.index);
        return;
      }
    }

    // 2. Check Start Game button (only if this player holds the crown & >=2 joined!)
    if (playerId === crownId && canStart && startBtnRef.current) {
      const r = startBtnRef.current.getBoundingClientRect();
      if (cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom) {
        onStartGame();
      }
    }
  }, [lastClickEvent]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl || `${window.location.origin}/play?room=${roomCode}`);
      setCopied(true);
      audioEngine.playSfx('click');
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  const handleOpenTestPhone = () => {
    audioEngine.playSfx('click');
    const url = `${window.location.origin}/play?room=${encodeURIComponent(roomCode)}`;
    window.open(url, `ilo_ocio_phone_${Date.now()}`, 'width=410,height=780,menubar=no,toolbar=no');
  };

  return (
    <div className="lobby-screen">
      {/* Top Header */}
      <header className="lobby-header">
        <div className="lobby-header-left">
          <button
            type="button"
            id="lobby-back-btn"
            className="lobby-back-btn"
            onClick={() => {
              audioEngine.playSfx('click');
              onBack();
            }}
          >
            ← {t('back')}
          </button>
          <h1 className="lobby-title-badge">
            <MascotFace fill="#F5831F" ringWidth={8} style={{ width: 42, height: 42 }} />
            {t('lobbyTitle')}
          </h1>
        </div>
        <div className="lobby-count-pill">
          <span aria-hidden="true">👥</span>
          {t('playersJoined')}: {players.length} / 8
        </div>
      </header>

      {/* Main Two-Column Grid: BIG QR LEFT | 12 COLOR CHOICES RIGHT */}
      <section className="lobby-main">
        {/* Left: QR Code */}
        <div className="qr-panel">
          <div className="qr-heading">{t('scanTitle')}</div>
          <p className="qr-sub">{t('scanSub')}</p>

          <div className="qr-frame">
            {qrDataUrl ? (
              <img src={qrDataUrl} alt={`QR code to join room ${roomCode}`} />
            ) : (
              <MascotFace fill="#7AC79B" ringWidth={8} style={{ width: 88, height: 88 }} />
            )}
          </div>

          <div className="room-code-bar">
            <span className="room-code-label">{t('roomCode')}</span>
            <span className="room-code-value">{roomCode}</span>
          </div>

          <div className="qr-helper-row">
            <button type="button" className="qr-mini-btn" onClick={handleCopyLink}>
              🔗 {copied ? t('linkCopied') : t('copyLink')}
            </button>
            <button type="button" id="open-test-phone-btn" className="qr-mini-btn" onClick={handleOpenTestPhone}>
              📱 {t('openTestPhone')}
            </button>
          </div>
        </div>

        {/* Right: 12 Color Choices (3 × 4 grid matching ilo_ocio.pdf!) */}
        <div className="colors-panel">
          <div className="colors-header">
            <div className="colors-title">{t('colorsTitle')}</div>
            <p className="colors-sub">{t('colorsSub')}</p>
          </div>

          <div className="color-grid">
            {PLAYER_COLORS.map((color) => {
              const owner = players.find((p) => p.colorIndex === color.index);
              const isChosen = Boolean(owner);
              const isHovered = Boolean(hoveredColorMap[color.index]);

              return (
                <button
                  key={color.id}
                  ref={(el) => (swatchRefs.current[color.index] = el)}
                  type="button"
                  id={`color-swatch-${color.index}`}
                  aria-label={`${lang === 'ko' ? color.ko : color.en}${isChosen ? ` (${t('taken')})` : ''}`}
                  className={`color-swatch-btn ${isChosen ? 'color-swatch-btn--chosen' : ''} ${
                    isHovered && !isChosen ? 'color-swatch-btn--hovered' : ''
                  }`}
                  onClick={() => {
                    // Also allow clicking directly on host screen to assign first uncolored player for quick demos
                    const uncolored = players.find((p) => p.colorIndex === null);
                    if (owner) {
                      audioEngine.playSfx('colorTaken');
                    } else if (uncolored) {
                      onAssignColorFromHost(uncolored.id, color.index);
                    } else {
                      audioEngine.playSfx('hover');
                    }
                  }}
                >
                  <div className="color-swatch-inner" style={{ background: color.hex }}>
                    <MascotFace
                      fill={color.hex}
                      ringColor="transparent"
                      eyeColor={color.eye || '#000000'}
                      ringWidth={0}
                      eyeTilt={color.eyeTilt}
                      style={{ width: '100%', height: '100%' }}
                    />
                  </div>
                  {owner && (
                    <span className="color-swatch-badge" title={owner.nickname}>
                      {owner.number}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bottom Roster Strip + Start Game Button */}
      <footer className="lobby-footer">
        <div className="roster-strip">
          {players.length === 0 ? (
            <span className="roster-empty">{t('waitingPlayers')}</span>
          ) : (
            players.map((p) => {
              const c = getPlayerColor(p.colorIndex);
              const isCrown = p.id === crownId;
              return (
                <div key={p.id} className="player-chip">
                  <span
                    className="player-chip-num"
                    style={{
                      background: c ? c.hex : '#FFFFFF',
                      color: c ? c.text : '#000000',
                    }}
                  >
                    {p.number}
                  </span>
                  <span>{p.nickname}</span>
                  {isCrown && <CrownIcon style={{ width: 22, height: 17 }} />}
                </div>
              );
            })
          )}
        </div>

        <div className="lobby-start-wrap">
          <span className="lobby-start-hint">
            {canStart ? t('readyToStart') : t('needMorePlayers')}
          </span>
          <button
            ref={startBtnRef}
            type="button"
            id="lobby-start-game-btn"
            className="pill-btn lobby-start-btn"
            disabled={!canStart}
            onClick={() => {
              audioEngine.playSfx('gameStartFanfare');
              audioEngine.say('gameStart');
              onStartGame();
            }}
          >
            {t('startGame')} →
          </button>
        </div>
      </footer>

      {/* Live Trackpad Cursors for all joined players! */}
      <div className="cursors-layer" aria-hidden="true">
        {players.map((p) => (
          <PlayerCursor
            key={p.id}
            player={p}
            motion={cursors[p.id]}
            isCrown={p.id === crownId}
            tappedAt={tappedMap[p.id]}
          />
        ))}
      </div>
    </div>
  );
}
