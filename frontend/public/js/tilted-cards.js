/**
 * Universal 3D TiltedCard Interaction Controller
 * Applies 12deg spring tilt, 1.05 hover scale, radial specular glare, and reactive depth shadow
 * across dynamic & HTML card templates (Blog, About telemetry surfaces, Workspace, Pricing/Careers pages).
 */
(function () {
  'use strict';

  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const SELECTORS = [
    '#front-tab-blog .front-blog-card',
    '#front-tab-about .front-surface-card',
    '#front-tab-pricing .front-surface-card',
    '.bolt-bottom-banner',
    '.configured-job-card',
    '.candidate-merit-card',
    '.metric-card',
    '.metric-box',
    '.kpi-card',
    '.stat-card',
    '.panel-card',
    '.tier-card',
    '.summary-card',
    '.legal-card',
    '.selection-card',
    '.plan-card',
    '.article-card',
    '.featured-card',
    '.job-card',
    '#register-screen',
    '#selection-screen',
    '.auth-card'
  ].join(', ');

  const CONFIG = {
    amplitude: 10,
    scaleOnHover: 1.03,
    glareStrength: 0.45,
    shadowStrength: 0.2
  };

  function injectStyles() {
    if (document.getElementById('tc-universal-styles')) return;
    const style = document.createElement('style');
    style.id = 'tc-universal-styles';
    style.textContent = [
      '.tc-vanilla-host { position: relative !important; transform-style: preserve-3d; transition: border-color 0.2s ease, box-shadow 0.2s ease !important; will-change: transform; }',
      '.tc-vanilla-glare { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; z-index: 4; opacity: 0; transition: opacity 0.22s ease; mix-blend-mode: screen; background: radial-gradient(farthest-corner circle at var(--tc-vx, 50%) var(--tc-vy, 50%), rgba(255, 195, 110, 0.28) 0%, rgba(255, 106, 43, 0.12) 34%, rgba(255, 255, 255, 0) 64%); }',
      '.tc-vanilla-host[data-tc-hover="1"] .tc-vanilla-glare { opacity: 1; }',
      '[data-theme="light"] .tc-vanilla-glare { mix-blend-mode: normal; background: radial-gradient(farthest-corner circle at var(--tc-vx, 50%) var(--tc-vy, 50%), rgba(255, 255, 255, 0.48) 0%, rgba(255, 179, 71, 0.14) 36%, rgba(255, 255, 255, 0) 64%); }'
    ].join('\n');
    document.head.appendChild(style);
  }

  function enhanceCard(el) {
    if (!el || el.dataset.tcBound === '1') return;
    if (el.closest('.tilted-card') || el.classList.contains('tilted-card')) return;
    if (el.closest('#interview-workspace') || el.querySelector('.monaco-editor, video')) return;
    el.dataset.tcBound = '1';
    el.classList.add('tc-vanilla-host');

    const glare = document.createElement('span');
    glare.className = 'tc-vanilla-glare';
    glare.setAttribute('aria-hidden', 'true');
    el.appendChild(glare);

    let rx = 0;
    let ry = 0;
    let tx = 0;
    let ty = 0;
    let scale = 1;
    let tScale = 1;
    let gx = 50;
    let gy = 50;
    let tGx = 50;
    let tGy = 50;
    let raf = 0;

    const tick = () => {
      raf = 0;
      const lerp = 0.16;
      rx += (tx - rx) * lerp;
      ry += (ty - ry) * lerp;
      scale += (tScale - scale) * lerp;
      gx += (tGx - gx) * lerp;
      gy += (tGy - gy) * lerp;

      el.style.setProperty('--tc-vx', gx.toFixed(1) + '%');
      el.style.setProperty('--tc-vy', gy.toFixed(1) + '%');

      const settled =
        Math.abs(tx - rx) < 0.03 &&
        Math.abs(ty - ry) < 0.03 &&
        Math.abs(tScale - scale) < 0.001 &&
        tScale === 1;

      if (settled) {
        el.style.transform = '';
        return;
      }

      el.style.transform =
        'perspective(950px) rotateX(' +
        rx.toFixed(2) +
        'deg) rotateY(' +
        ry.toFixed(2) +
        'deg) scale3d(' +
        scale.toFixed(4) +
        ',' +
        scale.toFixed(4) +
        ',1)';

      raf = requestAnimationFrame(tick);
    };

    const wake = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };

    el.addEventListener('pointerenter', () => {
      if (el.querySelector('input:focus, textarea:focus, select:focus')) return;
      el.dataset.tcHover = '1';
      tScale = CONFIG.scaleOnHover;
      wake();
    });

    el.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      if (el.querySelector('input:focus, textarea:focus, select:focus')) {
        tx = 0;
        ty = 0;
        tScale = 1;
        wake();
        return;
      }
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
      // Keep large wide banners gentler so copy stays super stable while reading
      const amp = rect.width > 560 ? CONFIG.amplitude * 0.45 : CONFIG.amplitude;
      tx = (0.5 - py) * 2 * amp;
      ty = (px - 0.5) * 2 * amp;
      tGx = px * 100;
      tGy = py * 100;
      tScale = CONFIG.scaleOnHover;
      el.dataset.tcHover = '1';
      wake();
    });

    el.addEventListener('pointerleave', () => {
      delete el.dataset.tcHover;
      tx = 0;
      ty = 0;
      tScale = 1;
      tGx = 50;
      tGy = 50;
      wake();
    });
  }

  function scanAll() {
    document.querySelectorAll(SELECTORS).forEach(enhanceCard);
  }

  function boot() {
    injectStyles();
    scanAll();

    const observer = new MutationObserver((mutations) => {
      for (let i = 0; i < mutations.length; i++) {
        if (mutations[i].addedNodes && mutations[i].addedNodes.length) {
          scanAll();
          break;
        }
      }
    });
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
