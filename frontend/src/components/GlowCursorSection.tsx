'use client';

import React from 'react';
import GlowCursor from '@/components/GlowCursor';
import TiltedCard, { TiltedCardLayer } from '@/components/TiltedCard';

const CAPABILITY_CARDS = [
  {
    id: 'voice-ai',
    icon: 'bi-mic-fill',
    badge: 'Real-Time Voice AI',
    caption: 'Click to inspect Voice AI specs',
    title: 'Adaptive Voice Interviewer',
    imageSrc: '/img/hero-bg-dark.jpg',
    description:
      'Probes architectural choices, edge cases, and debugging depth in real time with human-paced conversational flow.',
    specs: [
      'Sub-450ms speech-to-turn response latency',
      'Dynamic system-design & debugging follow-ups',
      '44.1kHz PCM stream + full diarized transcript'
    ]
  },
  {
    id: 'code-judge',
    icon: 'bi-terminal-fill',
    badge: '4,111+ Problems',
    caption: 'Click to inspect Compiler specs',
    title: 'Live Multi-Language Judge',
    imageSrc: '/img/mpl-hero-stage.jpg',
    description:
      'Compiles and benchmarks Python, C++, JavaScript, and SQL against hidden edge-case suites with keyframe replay.',
    specs: [
      'Blind grading with hints & company tags stripped',
      'Time-stamped code keyframe & paste telemetry',
      'Sandboxed execution across 4 core runtimes'
    ]
  },
  {
    id: 'scorecards',
    icon: 'bi-patch-check-fill',
    badge: '30s Dossiers',
    caption: 'Click to inspect Scorecard specs',
    title: 'Quote-Verified Scorecards',
    imageSrc: '/img/mpl-editorial-feature.jpg',
    description:
      'Delivers calibrated hiring packets tying every rubric score to exact transcript quotes and verified execution results.',
    specs: [
      'Anti-hallucination quote verification per score',
      'Camera + focus telemetry integrity summary',
      'Instant PDF export & expiring stakeholder links'
    ]
  }
];

/**
 * Full-width interactive GlowCursor showcase band rendered below MicroSlats.
 * Upgrades each capability card into an interactive 3D TiltedCard with depth parallax & flip details.
 */
export function GlowCursorSection() {
  const handleStartTrial = () => {
    if (typeof window !== 'undefined' && typeof (window as any).handleStartTrialClick === 'function') {
      (window as any).handleStartTrialClick();
    }
  };

  return (
    <section
      id="glowcursor-capabilities-band"
      aria-label="Platform Capabilities Showcase"
      style={{
        position: 'relative',
        width: '100%',
        minHeight: '500px',
        backgroundColor: '#060403',
        borderTop: '1px solid rgba(255, 179, 71, 0.16)',
        overflow: 'hidden'
      }}
    >
      <GlowCursor
        color="#ffb347"
        intensity={1.3}
        trailWidth={15}
        linger={1.5}
        glow={0.4}
        hotspot={0.28}
        clickBurst
        theme="dark"
      >
        <div
          className="tw-reset-scope"
          style={{
            minHeight: '500px',
            width: '100%',
            maxWidth: '1220px',
            margin: '0 auto',
            padding: '2.5rem clamp(1.25rem, 4vw, 2.5rem)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center'
          }}
        >
          <div style={{ textAlign: 'center', marginBottom: '1.85rem' }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.32rem 0.85rem',
                borderRadius: '999px',
                border: '1px solid rgba(255, 179, 71, 0.34)',
                background: 'rgba(255, 179, 71, 0.08)',
                color: '#ffb347',
                fontSize: '0.76rem',
                fontWeight: 700,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                marginBottom: '0.85rem'
              }}
            >
              <i className="bi bi-stars" aria-hidden="true" />
              <span>Platform Capabilities</span>
            </div>

            <h2
              style={{
                margin: 0,
                color: '#ffffff',
                fontFamily: 'var(--pd-font, "Archivo", "Plus Jakarta Sans", system-ui, sans-serif)',
                fontSize: 'clamp(1.65rem, 3vw, 2.45rem)',
                fontWeight: 800,
                letterSpacing: '-0.025em',
                lineHeight: 1.12
              }}
            >
              Everything Needed for High-Signal Technical Hiring
            </h2>
          </div>

          <div className="glow-capabilities-grid">
            {CAPABILITY_CARDS.map((card, idx) => (
              <TiltedCard
                key={card.id}
                imageSrc={card.imageSrc}
                altText={card.title}
                captionText={card.caption}
                containerHeight="264px"
                containerWidth="100%"
                imageHeight="264px"
                imageWidth="100%"
                rotateAmplitude={12}
                scaleOnHover={1.05}
                glare={0.5}
                glareColor="#ffb347"
                shadow={0.2}
                radius={18}
                introDelay={idx * 75}
                className="glow-capability-tilted"
                backContent={
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      borderRadius: 'inherit',
                      padding: '1.35rem 1.4rem',
                      background: 'linear-gradient(160deg, rgba(24, 15, 9, 0.96) 0%, rgba(10, 6, 4, 0.98) 100%)',
                      border: '1px solid rgba(255, 179, 71, 0.36)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      color: '#fff8f1'
                    }}
                  >
                    <div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: '0.7rem'
                        }}
                      >
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            letterSpacing: '0.08em',
                            textTransform: 'uppercase',
                            color: '#ffb347'
                          }}
                        >
                          {card.badge}
                        </span>
                        <span style={{ fontSize: '0.74rem', color: '#c9aba0' }}>
                          <i className="bi bi-arrow-repeat" /> Flip
                        </span>
                      </div>
                      <ul
                        style={{
                          listStyle: 'none',
                          margin: 0,
                          padding: 0,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.52rem',
                          fontSize: '0.86rem',
                          lineHeight: 1.4,
                          color: '#e7dcd4'
                        }}
                      >
                        {card.specs.map((spec) => (
                          <li key={spec} style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start' }}>
                            <i className="bi bi-check2-circle" style={{ color: '#ff6a2b', marginTop: '0.12rem' }} />
                            <span>{spec}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={handleStartTrial}
                      style={{
                        alignSelf: 'flex-start',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        padding: '0.5rem 0.95rem',
                        borderRadius: '999px',
                        border: 'none',
                        background: 'linear-gradient(135deg, #ff6a2b 0%, #e8551a 100%)',
                        color: '#ffffff',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      <span>Start Free Trial</span>
                      <i className="bi bi-arrow-right" />
                    </button>
                  </div>
                }
              >
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background:
                      'linear-gradient(160deg, rgba(16, 10, 7, 0.88) 0%, rgba(10, 6, 4, 0.94) 100%)',
                    backdropFilter: 'blur(8px)',
                    border: '1px solid rgba(255, 179, 71, 0.24)',
                    borderRadius: 'inherit'
                  }}
                />
                <TiltedCardLayer depth={28}>
                  <article
                    className="glow-capability-card"
                    style={{
                      height: '100%',
                      background: 'transparent',
                      border: 'none',
                      boxShadow: 'none',
                      backdropFilter: 'none',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between'
                    }}
                  >
                    <div>
                      <div className="glow-capability-top">
                        <span className="glow-capability-icon" aria-hidden="true">
                          <i className={`bi ${card.icon}`} />
                        </span>
                        <span className="glow-capability-badge">{card.badge}</span>
                      </div>
                      <h3 className="glow-capability-title">{card.title}</h3>
                      <p className="glow-capability-desc">{card.description}</p>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        color: '#ffb347',
                        marginTop: '0.65rem'
                      }}
                    >
                      <i className="bi bi-arrow-repeat" />
                      <span>Click card for technical specs</span>
                    </div>
                  </article>
                </TiltedCardLayer>
              </TiltedCard>
            ))}
          </div>
        </div>
      </GlowCursor>
    </section>
  );
}

export default GlowCursorSection;
