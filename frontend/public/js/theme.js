// Unified Theme Manager for Dark & Light Mode with View Transition Support
(function initTheme() {
  const saved = localStorage.getItem('ai_interviewer_theme') || localStorage.getItem('roundone_theme') || 'light';
  document.documentElement.setAttribute('data-theme', saved);
  document.documentElement.classList.toggle('dark', saved === 'dark');
})();

function ensureViewTransitionStyles() {
  if (typeof document === 'undefined' || !document.head) return;
  if (document.getElementById('magicui-theme-vt-style')) return;
  const style = document.createElement('style');
  style.id = 'magicui-theme-vt-style';
  style.textContent = [
    '[data-magicui-theme-vt="active"]::view-transition-old(root),',
    '[data-magicui-theme-vt="active"]::view-transition-new(root) { animation: none; mix-blend-mode: normal; }',
    '[data-magicui-theme-vt="active"]::view-transition-old(root) { z-index: 1; }',
    '[data-magicui-theme-vt="active"]::view-transition-new(root) { z-index: 9999; clip-path: var(--magicui-theme-toggle-vt-clip-from, circle(0% at 50% 50%)); }'
  ].join('\n');
  document.head.appendChild(style);
}

window.setTheme = function(theme) {
  const next = theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  document.documentElement.classList.toggle('dark', next === 'dark');
  localStorage.setItem('ai_interviewer_theme', next);
  localStorage.setItem('roundone_theme', next);
  window.syncThemeUI(next);
};

let __activeThemeVt = null;
let __activeThemeVtId = 0;

function cleanupThemeVtDom() {
  const root = document.documentElement;
  delete root.dataset.magicuiThemeVt;
  root.style.removeProperty('--magicui-theme-toggle-vt-duration');
  root.style.removeProperty('--magicui-theme-toggle-vt-clip-from');
}

window.toggleTheme = function(originEvent) {
  const myId = ++__activeThemeVtId;
  if (__activeThemeVt) {
    try { __activeThemeVt.skipTransition && __activeThemeVt.skipTransition(); } catch {}
    __activeThemeVt = null;
    cleanupThemeVtDom();
  }

  const current = document.documentElement.getAttribute('data-theme') || 'dark';
  const next = current === 'dark' ? 'light' : 'dark';
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const triggerEl = (originEvent && originEvent.currentTarget) || (typeof window !== 'undefined' && window.event && window.event.target && window.event.target.closest && window.event.target.closest('button'));

  if (reducedMotion || typeof document.startViewTransition !== 'function') {
    window.setTheme(next);
    return;
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let cx = vw / 2;
  let cy = vh / 2;
  if (triggerEl && typeof triggerEl.getBoundingClientRect === 'function') {
    const r = triggerEl.getBoundingClientRect();
    if (r.width && r.height) {
      cx = r.left + r.width / 2;
      cy = r.top + r.height / 2;
    }
  }
  const maxRadius = Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy));
  const diag = Math.hypot(vw, vh) / Math.SQRT2;
  const px = `${(cx / vw) * 100}%`;
  const py = `${(cy / vh) * 100}%`;
  const endPct = `${(maxRadius / diag) * 100}%`;
  const clipPath = [`circle(0% at ${px} ${py})`, `circle(${endPct} at ${px} ${py})`];

  const root = document.documentElement;
  ensureViewTransitionStyles();
  root.dataset.magicuiThemeVt = 'active';
  root.style.setProperty('--magicui-theme-toggle-vt-duration', '450ms');
  root.style.setProperty('--magicui-theme-toggle-vt-clip-from', clipPath[0]);

  const finishIfCurrent = () => {
    if (__activeThemeVtId === myId) {
      __activeThemeVt = null;
      cleanupThemeVtDom();
    }
  };

  let transition;
  try {
    transition = document.startViewTransition(() => {
      window.setTheme(next);
    });
  } catch {
    cleanupThemeVtDom();
    window.setTheme(next);
    return;
  }
  __activeThemeVt = transition;
  if (transition && transition.finished && typeof transition.finished.finally === 'function') {
    transition.finished.finally(finishIfCurrent).catch(() => {});
  } else {
    setTimeout(finishIfCurrent, 700);
  }
  if (transition && transition.ready && typeof transition.ready.then === 'function') {
    transition.ready.then(() => {
      if (__activeThemeVtId !== myId) return;
      document.documentElement.animate(
        { clipPath },
        { duration: 450, easing: 'ease-in-out', fill: 'forwards', pseudoElement: '::view-transition-new(root)' }
      );
    }).catch(() => {});
  }
};

window.syncThemeUI = function(theme) {
  const currentTheme = theme || document.documentElement.getAttribute('data-theme') || 'dark';
  const isDark = currentTheme === 'dark';

  document.querySelectorAll('.theme-toggle-icon').forEach(icon => {
    icon.className = isDark ? 'bi bi-sun-fill theme-toggle-icon' : 'bi bi-moon-stars-fill theme-toggle-icon';
  });

  document.querySelectorAll('.theme-toggle-btn').forEach(btn => {
    btn.setAttribute('title', isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode');
    btn.setAttribute('aria-label', isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode');
  });

  document.querySelectorAll('.theme-seg-btn').forEach(btn => {
    const choice = btn.getAttribute('data-theme-choice');
    const active = choice === currentTheme;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => window.syncThemeUI());
} else {
  window.syncThemeUI();
}
