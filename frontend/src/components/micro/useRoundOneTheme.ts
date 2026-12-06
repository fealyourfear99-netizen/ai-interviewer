'use client';

import { useEffect, useState } from 'react';

export interface RoundOnePalette {
  accent: string;
  amber: string;
  surface: string;
  cardBg: string;
  chipBg: string;
  subBg: string;
  trackBg: string;
  ink: string;
  muted: string;
  inverseInk: string;
  border: string;
  success: string;
  danger: string;
  paper: string;
}

const DARK_PALETTE: RoundOnePalette = {
  accent: '#ff6a2b',
  amber: '#f59e0b',
  surface: '#111114',
  cardBg: 'rgba(17, 17, 20, 0.84)',
  chipBg: '#18181b',
  subBg: '#27272a',
  trackBg: '#27272a',
  ink: '#fafafa',
  muted: '#a1a1aa',
  inverseInk: '#09090b',
  border: 'rgba(255, 255, 255, 0.1)',
  success: '#22c55e',
  danger: '#ef4444',
  paper: '#18181b',
};

const LIGHT_PALETTE: RoundOnePalette = {
  accent: '#e8551a',
  amber: '#d97706',
  surface: '#ffffff',
  cardBg: 'rgba(255, 255, 255, 0.88)',
  chipBg: '#f4f4f5',
  subBg: '#e4e4e7',
  trackBg: '#e4e4e7',
  ink: '#09090b',
  muted: '#52525b',
  inverseInk: '#ffffff',
  border: 'rgba(9, 9, 11, 0.09)',
  success: '#16a34a',
  danger: '#dc2626',
  paper: '#fafafa',
};

function readIsDark(): boolean {
  if (typeof document === 'undefined') return true;
  return (
    document.documentElement.getAttribute('data-theme') === 'dark' ||
    document.documentElement.classList.contains('dark')
  );
}

export function useRoundOneTheme() {
  const [isDark, setIsDark] = useState<boolean>(readIsDark);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1200
  );

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const syncTheme = () => setIsDark(readIsDark());
    syncTheme();
    const obs = new MutationObserver(syncTheme);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'class'],
    });

    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      obs.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return {
    isDark,
    viewportWidth,
    isMobile: viewportWidth <= 560,
    palette: isDark ? DARK_PALETTE : LIGHT_PALETTE,
  };
}
