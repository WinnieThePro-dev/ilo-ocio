import React from 'react';
import { getPlayerColor } from '../data/colors.js';
import { CrownIcon, MascotFace } from '../components/MascotFace.jsx';
import { audioEngine } from '../audio/audioEngine.js';

// Clean handoff screen shown when Start Game is pressed with 2+ players.
// Mini-games are intentionally NOT built yet until requested!
export function ReadyScreen({ roomState, t, onBackToLobby, onBackHome }) {
  const players = roomState?.players || [];
  const crownId = roomState?.crownPlayerId;

  return (
    <main className="ready-screen">
      <div className="ready-card">
        <span className="ready-badge">{t('readyBadge')}</span>
        <MascotFace fill="#F5831F" ringWidth={8} style={{ width: 92, height: 92 }} />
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
            className="pill-btn"
            style={{ height: 54, padding: '0 26px', background: '#FFFFFF' }}
            onClick={() => {
              audioEngine.playSfx('click');
              onBackToLobby();
            }}
          >
            ← {t('readyBackLobby')}
          </button>
          <button
            type="button"
            className="pill-btn"
            style={{ height: 54, padding: '0 26px', background: '#000000', color: '#FFFFFF' }}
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
