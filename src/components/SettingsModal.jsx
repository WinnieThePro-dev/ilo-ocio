import React, { useEffect, useState } from 'react';
import { audioEngine } from '../audio/audioEngine.js';
import { GlobeIcon, MusicIcon, SfxIcon } from './GameIcons.jsx';

function SwitchToggle({ isOn, onToggle, labelOn, labelOff, ariaLabel }) {
  return (
    <button
      type="button"
      className={`switch-btn ${isOn ? 'switch-btn--on' : ''}`}
      onClick={onToggle}
      aria-pressed={isOn}
      aria-label={ariaLabel}
    >
      {isOn ? (
        <>
          <span className="switch-text">{labelOn}</span>
          <span className="switch-knob" />
        </>
      ) : (
        <>
          <span className="switch-knob" />
          <span className="switch-text">{labelOff}</span>
        </>
      )}
    </button>
  );
}

export function SettingsModal({ open, onClose, prefs, onUpdatePrefs, t }) {
  const [focusIdx, setFocusIdx] = useState(0); // 0: Language | 1: Music | 2: SFX | 3: Done

  const toggle = (key) => {
    const nextVal = !prefs[key];
    onUpdatePrefs({ [key]: nextVal });
    if (key === 'sfx') {
      if (nextVal) setTimeout(() => audioEngine.playSfx('toggle', true), 20);
    } else {
      audioEngine.playSfx('toggle', nextVal);
    }
  };

  const setLang = (lang) => {
    if (prefs.lang === lang) return;
    onUpdatePrefs({ lang });
    audioEngine.playSfx('click');
  };

  useEffect(() => {
    if (!open) return;
    setFocusIdx(0);
  }, [open]);

  // TV Remote / Arrow-key navigation inside Settings modal
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape' || e.key === 'Backspace') {
        e.preventDefault();
        audioEngine.playSfx('modalClose');
        onClose();
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setFocusIdx((i) => (i + 1) % 4);
        audioEngine.playSfx('hover');
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        setFocusIdx((i) => (i + 3) % 4);
        audioEngine.playSfx('hover');
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'a' || e.key === 'd') {
        e.preventDefault();
        if (focusIdx === 0) setLang(prefs.lang === 'en' ? 'ko' : 'en');
        else if (focusIdx === 1) toggle('music');
        else if (focusIdx === 2) toggle('sfx');
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (focusIdx === 0) setLang(prefs.lang === 'en' ? 'ko' : 'en');
        else if (focusIdx === 1) toggle('music');
        else if (focusIdx === 2) toggle('sfx');
        else {
          audioEngine.playSfx('click');
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, focusIdx, prefs]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t('settingsTitle')}
      onClick={() => {
        audioEngine.playSfx('modalClose');
        onClose();
      }}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">
            {t('settingsTitle')}
          </h2>
          <button
            type="button"
            className="icon-close-btn"
            aria-label={t('close')}
            onClick={() => {
              audioEngine.playSfx('modalClose');
              onClose();
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" stroke="#000" strokeWidth="3.5" strokeLinecap="round">
              <line x1="6" y1="6" x2="18" y2="18" />
              <line x1="18" y1="6" x2="6" y2="18" />
            </svg>
          </button>
        </div>

        <div className="settings-list">
          {/* Language: English / 한국어 */}
          <div
            className={`setting-row ${focusIdx === 0 ? 'tv-focused' : ''}`}
            onMouseEnter={() => setFocusIdx(0)}
          >
            <div className="setting-label">
              <span className="setting-icon" style={{ background: '#7AC79B' }}>
                <GlobeIcon size={22} />
              </span>
              {t('language')}
            </div>
            <div className="lang-segment" role="group" aria-label={t('language')}>
              <button
                type="button"
                id="lang-en-btn"
                className={`lang-opt ${prefs.lang === 'en' ? 'lang-opt--active' : ''}`}
                onClick={() => setLang('en')}
              >
                {t('english')}
              </button>
              <button
                type="button"
                id="lang-ko-btn"
                className={`lang-opt ${prefs.lang === 'ko' ? 'lang-opt--active' : ''}`}
                onClick={() => setLang('ko')}
              >
                {t('korean')}
              </button>
            </div>
          </div>

          {/* Music On / Off */}
          <div
            className={`setting-row ${focusIdx === 1 ? 'tv-focused' : ''}`}
            onMouseEnter={() => setFocusIdx(1)}
          >
            <div className="setting-label">
              <span className="setting-icon" style={{ background: '#F5831F' }}>
                <MusicIcon size={22} />
              </span>
              {t('music')}
            </div>
            <SwitchToggle
              isOn={prefs.music}
              onToggle={() => toggle('music')}
              labelOn={t('on')}
              labelOff={t('off')}
              ariaLabel={t('music')}
            />
          </div>

          {/* Sound Effects On / Off */}
          <div
            className={`setting-row ${focusIdx === 2 ? 'tv-focused' : ''}`}
            onMouseEnter={() => setFocusIdx(2)}
          >
            <div className="setting-label">
              <span className="setting-icon" style={{ background: '#4F66B0' }}>
                <SfxIcon size={22} />
              </span>
              {t('sfx')}
            </div>
            <SwitchToggle
              isOn={prefs.sfx}
              onToggle={() => toggle('sfx')}
              labelOn={t('on')}
              labelOff={t('off')}
              ariaLabel={t('sfx')}
            />
          </div>
        </div>

        <button
          type="button"
          id="settings-done-btn"
          className={`pill-btn modal-done-btn ${focusIdx === 3 ? 'tv-focused' : ''}`}
          onMouseEnter={() => setFocusIdx(3)}
          onClick={() => {
            audioEngine.playSfx('click');
            onClose();
          }}
        >
          {t('close')}
        </button>
      </div>
    </div>
  );
}
