'use client';

import React, { useEffect, useState } from 'react';
import { AnimatedThemeToggler } from '@/registry/magicui/animated-theme-toggler';

function readTheme(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

/**
 * Controlled Magic UI AnimatedThemeToggler synced with RoundOne's global data-theme store.
 */
export function AnimatedThemeTogglerDemo() {
  const [theme, setTheme] = useState<'light' | 'dark'>(readTheme);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const sync = () => setTheme(readTheme());
    sync();

    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme']
    });
    return () => observer.disconnect();
  }, []);

  const handleThemeChange = (next: 'light' | 'dark') => {
    setTheme(next);
    try {
      localStorage.setItem('ai_interviewer_theme', next);
      localStorage.setItem('roundone_theme', next);
    } catch (_) {}
    if (typeof window !== 'undefined' && typeof (window as any).setTheme === 'function') {
      (window as any).setTheme(next);
    } else if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', next);
      document.documentElement.classList.toggle('dark', next === 'dark');
    }
  };

  return (
    <div className="tw-reset-scope flex items-center justify-center">
      <AnimatedThemeToggler
        id="btn-animated-theme-toggle"
        theme={theme}
        onThemeChange={handleThemeChange}
        duration={420}
        variant="circle"
        showLabel
      />
    </div>
  );
}

export default AnimatedThemeTogglerDemo;
