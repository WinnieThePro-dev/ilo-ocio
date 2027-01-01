import React from 'react';
import { audioEngine } from '../audio/audioEngine.js';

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
  if (!open) return null;

  const toggle = (key) => {
    const nextVal = !prefs[key];
    onUpdatePrefs({ [key]: nextVal });
    // Play toggle SFX (if turning SFX on, unlock & play immediately!)
    if (key === 'sfx') {
      if (nextVal) setTimeout(() => audioEngine.playSfx('toggle', true), 20);
    } else {
      audioEngine.playSfx('toggle', nextVal);
    }
    if (key === 'voice' && nextVal) {
      setTimeout(() => audioEngine.say('ready'), 80);
    }
  };

  const setLang = (lang) => {
    if (prefs.lang === lang) return;
    onUpdatePrefs({ lang });
    audioEngine.playSfx('click');
    setTimeout(() => audioEngine.say('welcome'), 90);
  };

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
            <span aria-hidden="true">⚙️</span>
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
          <div className="setting-row">
            <div className="setting-label">
              <span className="setting-icon" style={{ background: '#7AC79B' }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.4">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
                </svg>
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
          <div className="setting-row">
            <div className="setting-label">
              <span className="setting-icon" style={{ background: '#F5831F' }}>
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 18V5l12-2v13" />
                  <circle cx="6" cy="18" r="3" />
                  <circle cx="18" cy="16" r="3" />
                </svg>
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

          {/* Voice On / Off */}
          <div className="setting-row">
            <div className="setting-label">
              <span className="setting-icon" style={{ background: '#EF477A' }}>
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="9" y="2" width="6" height="12" rx="3" />
                  <path d="M5 10a7 7 0 0 0 14 0M12 17v4M8 21h8" />
                </svg>
              </span>
              {t('voice')}
            </div>
            <SwitchToggle
              isOn={prefs.voice}
              onToggle={() => toggle('voice')}
              labelOn={t('on')}
              labelOff={t('off')}
              ariaLabel={t('voice')}
            />
          </div>

          {/* Sound Effects On / Off */}
          <div className="setting-row">
            <div className="setting-label">
              <span className="setting-icon" style={{ background: '#4F66B0' }}>
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                  <path d="M19 5a9.5 9.5 0 0 1 0 14" />
                </svg>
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
          className="pill-btn modal-done-btn"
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
