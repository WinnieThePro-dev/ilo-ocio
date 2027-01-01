import React, { useEffect, useState } from 'react';
import { getPlayerColor } from '../data/colors.js';
import { CrownIcon, MascotFace } from '../components/MascotFace.jsx';
import { audioEngine } from '../audio/audioEngine.js';

// Clean handoff screen shown when Start Game is pressed with 2+ players.
// Mini-games are intentionally NOT built yet until requested!
export function ReadyScreen({ roomState, t, onBackToLobby, onBackHome }) {
  const [focusIdx, setFocusIdx] = useState(0); // 0: Back to Lobby | 1: Home Screen
  const players = roomState?.players || [];
  const crownId = roomState?.crownPlayerId;

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        setFocusIdx(0);
        audioEngine.playSfx('hover');
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        setFocusIdx(1);
        audioEngine.playSfx('hover');
      } else if (e.key === 'Escape' || e.key === 'Backspace') {
        e.preventDefault();
        audioEngine.playSfx('click');
        onBackToLobby();
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        audioEngine.playSfx('click');
        if (focusIdx === 0) onBackToLobby();
        else onBackHome();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusIdx, onBackToLobby, onBackHome]);

  return (
    <main className="ready-screen">
      <div className="ready-card">
        <span className="ready-badge">{t('readyBadge')}</span>
        <MascotFace ringColor="#000000" eyeColor="#000000" style={{ width: 92, height: 92 }} />
        <h1 className="ready-title">{t('readyTitle')}</h1>
        <p className="ready-body">{t('readyBody')}</p>

        <div className="ready-squad">
          {players.map((p) => {
            const c = getPlayerColor(p.colorIndex);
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
                {p.id === crownId && <CrownIcon style={{ width: 20, height: 15 }} />}
              </div>
            );
          })}
        </div>

        <div className="ready-actions">
          <button
            type="button"
            className={`pill-btn ${focusIdx === 0 ? 'tv-focused' : ''}`}
            style={{ height: 54, padding: '0 26px', background: '#FFFFFF' }}
            onMouseEnter={() => setFocusIdx(0)}
            onClick={() => {
              audioEngine.playSfx('click');
              onBackToLobby();
            }}
          >
            ← {t('readyBackLobby')}
          </button>
          <button
            type="button"
            className={`pill-btn ${focusIdx === 1 ? 'tv-focused' : ''}`}
            style={{ height: 54, padding: '0 26px', background: '#000000', color: '#FFFFFF' }}
            onMouseEnter={() => setFocusIdx(1)}
            onClick={() => {
              audioEngine.playSfx('click');
              onBackHome();
            }}
          >
            {t('readyBackHome')}
          </button>
        </div>
      </div>
    </main>
  );
}
