import React, { useState } from 'react';
import { getPlayerColor } from '../data/colors.js';
import { CrownIcon } from './MascotFace.jsx';
import { audioEngine } from '../audio/audioEngine.js';

export function CrownTransferModal({ open, onClose, players, myId, onConfirmTransfer, t }) {
  const [selected, setSelected] = useState(null);

  if (!open) return null;

  const others = players.filter((p) => p.id !== myId).sort((a, b) => a.number - b.number);

  const handleClose = () => {
    setSelected(null);
    audioEngine.playSfx('modalClose');
    onClose();
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={handleClose}>
      <div className="modal-card" style={{ maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title" style={{ fontSize: '1.42rem' }}>
            <CrownIcon style={{ width: 28, height: 22 }} />
            {selected ? t('crownConfirmTitle') : t('crownModalTitle')}
          </h2>
          <button type="button" className="icon-close-btn" onClick={handleClose} aria-label={t('close')}>
            <svg width="18" height="18" viewBox="0 0 24 24" stroke="#000" strokeWidth="3.5" strokeLinecap="round">
              <line x1="6" y1="6" x2="18" y2="18" />
              <line x1="18" y1="6" x2="6" y2="18" />
            </svg>
          </button>
        </div>

        {!selected ? (
          <>
            <p className="about-text">{others.length ? t('crownModalSub') : t('crownNoOthers')}</p>
            <div className="crown-list">
              {others.map((p) => {
                const c = getPlayerColor(p.colorIndex);
                return (
                  <button
                    key={p.id}
                    type="button"
                    className="crown-player-row"
                    onClick={() => {
                      audioEngine.playSfx('click');
                      audioEngine.vibrate(14);
                      setSelected(p);
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span
                        className="player-chip-num"
                        style={{
                          width: 36,
                          height: 36,
                          background: c ? c.hex : '#FFFFFF',
                          color: c ? c.text : '#000000',
                          fontSize: '1rem',
                        }}
                      >
                        {p.number}
                      </span>
                      <span>{p.nickname}</span>
                    </div>
                    <CrownIcon style={{ width: 24, height: 18, opacity: 0.55 }} />
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <div className="crown-confirm-box">
            <CrownIcon style={{ width: 58, height: 44 }} />
            <p style={{ fontFamily: 'var(--font-display)', fontSize: '1.2rem', fontWeight: 700 }}>
              {t('crownConfirmBody', { name: selected.nickname })}
            </p>
            <div className="crown-confirm-actions">
              <button
                type="button"
                className="pill-btn"
                style={{ height: 50, background: '#FFFFFF' }}
                onClick={() => {
                  audioEngine.playSfx('click');
                  setSelected(null);
                }}
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                className="pill-btn"
                style={{ height: 50, background: 'var(--crown-gold)', color: '#000000' }}
                onClick={() => {
                  audioEngine.vibrate([18, 30, 26]);
                  onConfirmTransfer(selected.id);
                  setSelected(null);
                  onClose();
                }}
              >
                {t('confirm')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
