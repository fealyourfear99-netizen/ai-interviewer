'use client';

import React, { useEffect, useState } from 'react';
import TiltedCard, { TiltedCardLayer } from '@/components/TiltedCard';

function useIsDarkTheme() {
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.getAttribute('data-theme') === 'dark' : false
  );

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const sync = () => setIsDark(document.documentElement.getAttribute('data-theme') === 'dark');
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);

  return isDark;
}

const AUTH_HIGHLIGHTS = [
  {
    icon: 'bi-lightning-charge-fill',
    title: 'Instant 10 Free Rounds',
    subtitle: 'Start interviewing immediately — no credit card required.',
    caption: 'Zero Card Required',
    backText: 'Provisioned automatically on Google, GitHub, or email workspace signup.'
  },
  {
    icon: 'bi-code-slash',
    title: '4,111+ LeetCode & Voice AI',
    subtitle: 'Live adaptive voice rounds paired with verified code compilation.',
    caption: 'Python • C++ • JS • SQL',
    backText: 'Isolated multi-language judging paired with real-time architectural follow-ups.'
  },
  {
    icon: 'bi-shield-check',
    title: 'Quote-Backed Scorecards',
    subtitle: 'Audited hiring dossiers and anti-cheat signals delivered in 30 seconds.',
    caption: 'Transcript + Keyframe Replay',
    backText: 'Inspect camera warnings, paste events, and code keyframes in one shareable report.'
  }
];

/**
 * Interactive 3D TiltedCard value highlights displayed alongside Sign In / Create Account.
 */
export function TiltedAuthHighlights() {
  const isDark = useIsDarkTheme();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {AUTH_HIGHLIGHTS.map((item, idx) => (
        <TiltedCard
          key={item.title}
          captionText={item.caption}
          containerHeight="104px"
          containerWidth="100%"
          imageHeight="104px"
          imageWidth="100%"
          rotateAmplitude={10}
          scaleOnHover={1.03}
          glare={0.45}
          glareColor={isDark ? '#ffb347' : '#ff8a4c'}
          shadow={0.18}
          radius={14}
          introDelay={idx * 65}
          className="auth-tilted-highlight"
          backContent={
            <div
              style={{
                width: '100%',
                height: '100%',
                borderRadius: 'inherit',
                padding: '0.9rem 1.15rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.8rem',
                background: isDark ? 'rgba(24, 15, 10, 0.96)' : 'rgba(255, 245, 236, 0.97)',
                border: isDark ? '1px solid rgba(255, 179, 71, 0.34)' : '1px solid rgba(232, 85, 26, 0.25)',
                color: isDark ? '#f5ebe2' : '#241008',
                fontSize: '0.88rem',
                lineHeight: 1.45
              }}
            >
              <span className="auth-check-icon">
                <i className={`bi ${item.icon}`} />
              </span>
              <span>{item.backText}</span>
            </div>
          }
        >
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: 'inherit',
              background: isDark
                ? 'rgba(24, 15, 10, 0.82)'
                : 'rgba(255, 255, 255, 0.86)',
              backdropFilter: 'blur(14px)',
              border: isDark ? '1px solid rgba(255, 179, 71, 0.2)' : '1px solid rgba(58, 19, 6, 0.1)'
            }}
          />
          <TiltedCardLayer depth={18}>
            <div
              style={{
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: '0.9rem',
                padding: '0.85rem 1.1rem'
              }}
            >
              <span className="auth-check-icon">
                <i className={`bi ${item.icon}`} />
              </span>
              <div style={{ minWidth: 0 }}>
                <strong
                  style={{
                    display: 'block',
                    fontSize: '1.02rem',
                    fontWeight: 700,
                    color: 'var(--mpl-ink-strong, var(--text))',
                    marginBottom: '0.12rem'
                  }}
                >
                  {item.title}
                </strong>
                <span
                  style={{
                    display: 'block',
                    fontSize: '0.9rem',
                    lineHeight: 1.4,
                    color: 'var(--mpl-muted, var(--text-muted))'
                  }}
                >
                  {item.subtitle}
                </span>
              </div>
            </div>
          </TiltedCardLayer>
        </TiltedCard>
      ))}
    </div>
  );
}

export default TiltedAuthHighlights;
