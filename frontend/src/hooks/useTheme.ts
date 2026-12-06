import { useCallback, useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark';

function readDomTheme(): ThemeMode {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

export function applyTheme(next: ThemeMode) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', next);
  root.classList.toggle('dark', next === 'dark');
  root.style.colorScheme = next;
  try {
    localStorage.setItem('roundone_theme', next);
    localStorage.setItem('ai_interviewer_theme', next);
  } catch {
    // Ignore storage errors in restricted browsing contexts
  }
}

export function useTheme() {
  const [theme, setThemeState] = useState<ThemeMode>(readDomTheme);

  useEffect(() => {
    const sync = () => setThemeState(readDomTheme());
    sync();

    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    window.addEventListener('storage', sync);
    return () => {
      observer.disconnect();
      window.removeEventListener('storage', sync);
    };
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    applyTheme(next);
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = readDomTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    setThemeState(next);
  }, []);

  return { theme, isDark: theme === 'dark', setTheme, toggleTheme };
}
