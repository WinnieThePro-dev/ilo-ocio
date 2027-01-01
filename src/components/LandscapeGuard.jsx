import React from 'react';
import { MascotFace } from './MascotFace.jsx';

// Friendly portrait-lock overlay so phone controller never plays sideways!
export function LandscapeGuard({ t }) {
  return (
    <div className="landscape-guard" role="alert">
      <div className="landscape-phone-icon">
        <MascotFace fill="#F5831F" ringWidth={8} style={{ width: 38, height: 38 }} />
      </div>
      <div className="landscape-title">{t('portraitTitle')}</div>
      <p className="landscape-sub">{t('portraitSub')}</p>
    </div>
  );
}
