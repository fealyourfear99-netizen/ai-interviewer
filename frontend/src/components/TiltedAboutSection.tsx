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

const ABOUT_STATS = [
  {
    value: '4,111+',
    label: 'LeetCode DSA Bank',
    caption: 'Curated & Blind-Graded',
    imageSrc: '/img/hero-bg-dark.jpg',
    backText: 'Every round strips hints & company tags while verifying code against hidden edge-case suites.'
  },
  {
    value: '< 450ms',
    label: 'Voice AI Latency',
    caption: 'Low-Latency Turn Stream',
    imageSrc: '/img/mpl-hero-stage.jpg',
    backText: 'Natural adaptive follow-up questions with real-time PCM voice synthesis and diarized transcripts.'
  },
  {
    value: '99.8%',
    label: 'Anti-Cheat Precision',
    caption: 'Keystroke + Vision Telemetry',
    imageSrc: '/img/mpl-editorial-feature.jpg',
    backText: 'Detects tab switching, paste bursts, and suspicious activity with timestamped review snapshots.'
  },
  {
    value: '$0.50',
    label: 'Per Full Interview',
    caption: 'Transparent Unit Economics',
    imageSrc: '/img/wp-hero-stage.jpg',
    backText: 'Zero seat lock-in. Includes 10 free interviews on signup plus INR & USD instant billing.'
  }
];

const ABOUT_PILLARS = [
  {
    num: '01 / VERIFIABLE',
    title: 'Zero Black-Box Scores',
    caption: 'Evidence-Quote Checked',
    backText: 'Every rubric score cites exact spoken candidate quotes and verified compiler test-case outputs.'
  },
  {
    num: '02 / RIGOROUS',
    title: 'Live Compile + Voice',
    caption: 'Real Execution Harness',
    backText: 'Combines conversational architecture probes with isolated Python, C++, JS, and SQL judging.'
  },
  {
    num: '03 / TRANSPARENT',
    title: '$0.50 Pay-As-You-Go',
    caption: 'Credits Never Expire',
    backText: 'Start in 60 seconds with 10 free rounds and scale seamlessly without rigid annual contracts.'
  }
];

/**
 * Interactive 3D TiltedCard KPI stats strip inside About Us.
 */
export function TiltedAboutStats() {
  const isDark = useIsDarkTheme();

  return (
    <div className="grid-4 tilted-about-grid" style={{ marginBottom: '1.5rem' }}>
      {ABOUT_STATS.map((stat, idx) => (
        <TiltedCard
          key={stat.label}
          imageSrc={stat.imageSrc}
          altText={stat.label}
          captionText={stat.caption}
          containerHeight="156px"
          containerWidth="100%"
          imageHeight="156px"
          imageWidth="100%"
          rotateAmplitude={12}
          scaleOnHover={1.05}
          glare={0.5}
          glareColor={isDark ? '#ffb347' : '#ff8a4c'}
          shadow={0.2}
          radius={16}
          introDelay={idx * 60}
          backContent={
            <div
              style={{
                width: '100%',
                height: '100%',
                borderRadius: 'inherit',
                padding: '1.15rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                textAlign: 'center',
                background: isDark ? 'rgba(20, 12, 8, 0.96)' : 'rgba(255, 245, 236, 0.97)',
                border: isDark ? '1px solid rgba(255, 179, 71, 0.34)' : '1px solid rgba(232, 85, 26, 0.25)',
                color: isDark ? '#f5ebe2' : '#241008',
                fontSize: '0.84rem',
                lineHeight: 1.5
              }}
            >
              {stat.backText}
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
                ? 'linear-gradient(155deg, rgba(22, 13, 8, 0.88) 0%, rgba(10, 6, 4, 0.94) 100%)'
                : 'linear-gradient(155deg, rgba(255, 255, 255, 0.92) 0%, rgba(252, 243, 234, 0.95) 100%)',
              border: isDark ? '1px solid rgba(255, 179, 71, 0.22)' : '1px solid rgba(58, 19, 6, 0.12)'
            }}
          />
          <TiltedCardLayer depth={22}>
            <div
              className="front-stat-card"
              style={{
                height: '100%',
                background: 'transparent',
                border: 'none',
                boxShadow: 'none',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '1rem'
              }}
            >
              <div className="front-stat-val">{stat.value}</div>
              <div className="front-stat-lbl">{stat.label}</div>
            </div>
          </TiltedCardLayer>
        </TiltedCard>
      ))}
    </div>
  );
}

/**
 * Interactive 3D TiltedCard engineering pillar cards inside About Us.
 */
export function TiltedAboutPillars() {
  const isDark = useIsDarkTheme();

  return (
    <div className="grid-3 tilted-about-grid" style={{ marginBottom: '2rem' }}>
      {ABOUT_PILLARS.map((pillar, idx) => (
        <TiltedCard
          key={pillar.num}
          captionText={pillar.caption}
          containerHeight="132px"
          containerWidth="100%"
          imageHeight="132px"
          imageWidth="100%"
          rotateAmplitude={12}
          scaleOnHover={1.05}
          glare={0.5}
          glareColor={isDark ? '#ffb347' : '#ff8a4c'}
          shadow={0.2}
          radius={16}
          introDelay={idx * 60}
          backContent={
            <div
              style={{
                width: '100%',
                height: '100%',
                borderRadius: 'inherit',
                padding: '1.1rem 1.2rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                background: isDark ? 'rgba(20, 12, 8, 0.96)' : 'rgba(255, 245, 236, 0.97)',
                border: isDark ? '1px solid rgba(255, 179, 71, 0.34)' : '1px solid rgba(232, 85, 26, 0.25)',
                color: isDark ? '#f5ebe2' : '#241008',
                fontSize: '0.84rem',
                lineHeight: 1.48
              }}
            >
              {pillar.backText}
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
                ? 'rgba(24, 15, 10, 0.84)'
                : 'rgba(255, 255, 255, 0.86)',
              backdropFilter: 'blur(12px)',
              border: isDark ? '1px solid rgba(255, 179, 71, 0.22)' : '1px solid rgba(58, 19, 6, 0.12)'
            }}
          />
          <TiltedCardLayer depth={20}>
            <div
              style={{
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '1rem',
                textAlign: 'center'
              }}
            >
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--accent)', fontWeight: 700 }}>
                {pillar.num}
              </div>
              <div style={{ fontSize: '1.02rem', fontWeight: 700, color: 'var(--text)', marginTop: '0.3rem' }}>
                {pillar.title}
              </div>
            </div>
          </TiltedCardLayer>
        </TiltedCard>
      ))}
    </div>
  );
}
