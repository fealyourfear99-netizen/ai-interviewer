'use client';

import React, { useEffect, useState } from 'react';
import GlowCursor from '@/components/GlowCursor';

function readIsDarkTheme(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.getAttribute('data-theme') === 'dark';
}

/**
 * Global interactive GlowCursor + ambient warm glow backdrop shared across all public
 * and workspace tabs, dynamically adapting between Light and Dark themes.
 */
export function GlobalGlowBackdrop() {
  const [isDark, setIsDark] = useState<boolean>(readIsDarkTheme);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const sync = () => setIsDark(readIsDarkTheme());
    sync();

    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme']
    });
    window.addEventListener('storage', sync);

    return () => {
      observer.disconnect();
      window.removeEventListener('storage', sync);
    };
  }, []);

  const ambientBackdrop = isDark
    ? 'radial-gradient(60% 42% at 50% 0%, rgba(255, 106, 43, 0.09) 0%, transparent 70%), radial-gradient(45% 40% at 85% 90%, rgba(255, 106, 43, 0.05) 0%, transparent 72%)'
    : 'radial-gradient(60% 42% at 50% 0%, rgba(232, 85, 26, 0.055) 0%, transparent 70%), radial-gradient(45% 40% at 85% 90%, rgba(232, 85, 26, 0.035) 0%, transparent 72%)';

  return (
    <div
      className="global-glow-layer"
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        backgroundImage: ambientBackdrop
      }}
    >
      <GlowCursor
        color={isDark ? '#ff6a2b' : '#ea580b'}
        secondaryColor={isDark ? '#fb923c' : '#fdba74'}
        intensity={isDark ? 0.36 : 0.24}
        trailWidth={12}
        linger={1.15}
        glow={isDark ? 0.14 : 0.09}
        hotspot={0.08}
        clickBurst={false}
        theme={isDark ? 'dark' : 'light'}
      />
    </div>
  );
}

export default GlobalGlowBackdrop;
