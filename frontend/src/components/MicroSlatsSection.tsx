'use client';

import React from 'react';
import MicroSlats from '@/components/MicroSlats';

/**
 * Full-width interactive MicroSlats showcase section rendered below the Pendulum hero.
 * Preserves the exact warm amber-on-obsidian wave parameters with continuous swell motion.
 */
export function MicroSlatsSection() {
  const handleStartTrial = () => {
    if (typeof window !== 'undefined' && typeof (window as any).handleStartTrialClick === 'function') {
      (window as any).handleStartTrialClick();
    }
  };

  const handleOpenSignIn = () => {
    if (typeof window !== 'undefined' && typeof (window as any).openAuthModal === 'function') {
      (window as any).openAuthModal('login');
    }
  };

  return (
    <section
      id="microslats-showcase-band"
      aria-label="RoundOne AI Autonomous Technical Screening Showcase"
      style={{
        width: '100%',
        height: '600px',
        minHeight: '540px',
        position: 'relative',
        overflow: 'hidden',
        backgroundColor: '#000000'
      }}
    >
      <MicroSlats
        preset="swell"
        color="#a04600"
        glintColor="#ffffff"
        backgroundColor="#000000"
        slatWidth={2}
        slatHeight={25}
        gap={1}
        roundness={1}
        interactive
        cursorStrength={0.85}
        cursorSize={45}
        swirl={0}
        trail={2.1}
        lean={0}
        intro
        scale={0.3}
        direction={133}
        chop={0.3}
        stretch={0.95}
        glint={0.15}
        contrast={2.05}
        fog={0.3}
        introDuration={2.1}
        paused={false}
      />

      {/* Center radial vignette keeps overlaid typography sharp while slats illuminate the stage */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 1,
          pointerEvents: 'none',
          background:
            'radial-gradient(62% 58% at 50% 50%, rgba(0, 0, 0, 0.72) 0%, rgba(0, 0, 0, 0.34) 55%, rgba(0, 0, 0, 0.08) 100%)'
        }}
      />

      <div
        className="tw-reset-scope"
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 2,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          padding: '2rem clamp(1.25rem, 4vw, 3rem)',
          pointerEvents: 'none'
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.36rem 0.85rem',
            borderRadius: '999px',
            border: '1px solid rgba(255, 138, 76, 0.35)',
            background: 'rgba(20, 10, 4, 0.72)',
            backdropFilter: 'blur(8px)',
            color: '#ffb07d',
            fontSize: 'clamp(0.66rem, 2.4vw, 0.78rem)',
            fontWeight: 700,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            whiteSpace: 'nowrap',
            marginBottom: '1.15rem'
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              background: '#ff6a2b',
              boxShadow: '0 0 10px #ff6a2b',
              flexShrink: 0
            }}
          />
          <span>Autonomous Screening &middot; 4,111+ Problems</span>
        </div>

        <h2
          style={{
            margin: '0 0 1rem',
            maxWidth: '820px',
            color: '#ffffff',
            fontFamily: 'var(--pd-font, "Archivo", "Plus Jakarta Sans", system-ui, sans-serif)',
            fontSize: 'clamp(2rem, 4.3vw, 3.35rem)',
            fontWeight: 800,
            lineHeight: 1.08,
            letterSpacing: '-0.03em',
            textShadow: '0 8px 32px rgba(0, 0, 0, 0.65)'
          }}
        >
          Screen Engineers at Scale. Zero Scheduling Friction.
        </h2>

        <p
          style={{
            margin: '0 0 1.85rem',
            maxWidth: '640px',
            color: '#e7dcd4',
            fontSize: 'clamp(1rem, 1.35vw, 1.15rem)',
            lineHeight: 1.6,
            fontWeight: 400
          }}
        >
          Launch adaptive AI voice and live coding rounds in 60 seconds, backed by real code compilation and quote-verified hiring scorecards.
        </p>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            alignItems: 'center',
            gap: '0.85rem',
            pointerEvents: 'auto'
          }}
        >
          <button
            type="button"
            id="btn-microslats-trial"
            onClick={handleStartTrial}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              minHeight: '48px',
              padding: '0 1.55rem',
              borderRadius: '999px',
              border: 'none',
              background: 'linear-gradient(135deg, #ff6a2b 0%, #e8551a 100%)',
              color: '#ffffff',
              fontSize: '1rem',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 14px 32px -8px rgba(255, 106, 43, 0.55)'
            }}
          >
            <span>Start Free Trial</span>
            <i className="bi bi-arrow-right" />
          </button>

          <button
            type="button"
            id="btn-microslats-signin"
            onClick={handleOpenSignIn}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.45rem',
              minHeight: '48px',
              padding: '0 1.5rem',
              borderRadius: '999px',
              border: '1px solid rgba(255, 255, 255, 0.28)',
              background: 'rgba(18, 12, 8, 0.65)',
              backdropFilter: 'blur(10px)',
              color: '#ffffff',
              fontSize: '1rem',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            <i className="bi bi-person" />
            <span>Sign In</span>
          </button>
        </div>
      </div>
    </section>
  );
}

export default MicroSlatsSection;
