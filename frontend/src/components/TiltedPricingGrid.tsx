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

const PRICING_TIERS = [
  {
    id: 'payg',
    kicker: 'Pay-As-You-Go',
    name: 'Rapid Screening',
    subtitle: 'For startups & hiring on demand.',
    usd: '$0.50',
    inr: '₹42',
    unit: 'per completed interview • credits never expire',
    caption: 'Click card for unit specs',
    popular: false,
    ctaLabel: 'Claim 10 Free Rounds',
    ctaVariant: 'outline',
    imageSrc: '/img/hero-bg-light.jpg',
    darkImageSrc: '/img/hero-bg-dark.jpg',
    features: [
      '10 Free AI Interviews on sign up',
      '4,111+ LeetCode DSA challenge bank',
      'AI Tech Lead voice interviewer (Alex)',
      'Keystroke telemetry & camera anti-cheat',
      'Instant 0-100 rubric & PDF report'
    ],
    backSpecs: [
      'Zero monthly commitment or seat minimums',
      'Credits roll over indefinitely across billing cycles',
      'Instant INR (UPI) & USD (Stripe) top-ups',
      'PDF scorecard & transcript retention included'
    ]
  },
  {
    id: 'starter',
    kicker: 'Starter Plan',
    name: 'Growing Teams',
    subtitle: 'For teams screening 10-50 candidates monthly.',
    usd: '$49',
    inr: '₹4,100',
    unit: 'per month • 120 interviews (~$0.41 / ₹34 each)',
    caption: 'Most Popular • Click to flip',
    popular: true,
    ctaLabel: 'Start 14-Day Free Trial',
    ctaVariant: 'primary',
    imageSrc: '/img/wp-hero-stage.jpg',
    darkImageSrc: '/img/mpl-hero-stage.jpg',
    features: [
      '120 AI Interviews / month included',
      'Branded public careers portal',
      'Bulk candidate invite via CSV & email',
      'Custom role rubrics & question weighting',
      'Priority low-latency voice streaming'
    ],
    backSpecs: [
      'Includes custom domain branding for careers portal',
      'Multi-language sandbox execution (Python, C++, JS, SQL)',
      'Auto-proctored camera + keystroke telemetry logs',
      'Exportable CSV rosters & shareable candidate links'
    ]
  },
  {
    id: 'scale',
    kicker: 'Scale',
    name: 'High-Volume',
    subtitle: 'For staffing agencies & enterprise hiring.',
    usd: '$149',
    inr: '₹12,400',
    unit: 'per month • 450 interviews (~$0.33 / ₹27 each)',
    caption: 'Click card for SLA details',
    popular: false,
    ctaLabel: 'Start Enterprise Trial',
    ctaVariant: 'outline',
    imageSrc: '/img/mpl-editorial-feature.jpg',
    darkImageSrc: '/img/mpl-editorial-feature.jpg',
    features: [
      '450 AI Interviews / month included',
      'Multi-recruiter team seats & RBAC roles',
      'ATS integrations & HMAC-signed webhooks',
      'Custom DSA problems & test suites',
      '99.9% uptime SLA & compliance exports'
    ],
    backSpecs: [
      'Dedicated RBAC roles for Owners, Recruiters & Viewers',
      'SHA-256 HMAC outbound webhooks for ATS sync',
      'Custom private coding problem banks & hidden suites',
      'Priority support with 99.9% SLA guarantee'
    ]
  }
];

/**
 * Interactive 3D TiltedCard pricing tiers rendered in the Pricing tab.
 */
export function TiltedPricingGrid() {
  const isDark = useIsDarkTheme();

  const handleStartTrial = () => {
    if (typeof window !== 'undefined' && typeof (window as any).handleStartTrialClick === 'function') {
      (window as any).handleStartTrialClick();
    }
  };

  return (
    <div className="front-pricing-grid tilted-pricing-grid">
      {PRICING_TIERS.map((tier, idx) => {
        const bgOverlay = isDark
          ? tier.popular
            ? 'linear-gradient(160deg, rgba(44, 21, 10, 0.9) 0%, rgba(16, 9, 5, 0.94) 100%)'
            : 'linear-gradient(160deg, rgba(24, 15, 10, 0.88) 0%, rgba(12, 8, 5, 0.94) 100%)'
          : tier.popular
            ? 'linear-gradient(160deg, rgba(255, 248, 241, 0.92) 0%, rgba(255, 240, 226, 0.95) 100%)'
            : 'linear-gradient(160deg, rgba(255, 255, 255, 0.92) 0%, rgba(250, 244, 237, 0.95) 100%)';

        const cardBorder = tier.popular
          ? '1.5px solid var(--accent, #ff6a2b)'
          : isDark
            ? '1px solid rgba(255, 179, 71, 0.22)'
            : '1px solid rgba(58, 19, 6, 0.14)';

        return (
          <TiltedCard
            key={tier.id}
            imageSrc={isDark ? tier.darkImageSrc : tier.imageSrc}
            altText={`${tier.name} plan visual`}
            captionText={tier.caption}
            containerHeight="476px"
            containerWidth="100%"
            imageHeight="476px"
            imageWidth="100%"
            rotateAmplitude={12}
            scaleOnHover={1.05}
            glare={0.5}
            glareColor={isDark ? '#ffb347' : '#ff8a4c'}
            shadow={0.2}
            radius={18}
            introDelay={idx * 70}
            className={`pricing-tilted-item${tier.popular ? ' is-popular' : ''}`}
            backContent={
              <div
                style={{
                  position: 'relative',
                  width: '100%',
                  height: '100%',
                  background: isDark
                    ? 'linear-gradient(160deg, #1b0e07 0%, #0d0603 100%)'
                    : 'linear-gradient(160deg, #fff5eb 0%, #fde8d6 100%)',
                  border: cardBorder,
                  borderRadius: 'inherit',
                  padding: '1.6rem',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  color: isDark ? '#fff8f1' : '#241008'
                }}
              >
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '0.75rem'
                    }}
                  >
                    <span
                      style={{
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        letterSpacing: '0.08em',
                        textTransform: 'uppercase',
                        color: 'var(--accent, #ff6a2b)'
                      }}
                    >
                      {tier.kicker} • Specs
                    </span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      <i className="bi bi-arrow-repeat" /> Flip
                    </span>
                  </div>
                  <h3 style={{ fontSize: '1.22rem', fontWeight: 800, margin: '0 0 0.9rem' }}>
                    {tier.name} Breakdown
                  </h3>
                  <ul
                    style={{
                      listStyle: 'none',
                      margin: 0,
                      padding: 0,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.7rem',
                      fontSize: '0.9rem',
                      lineHeight: 1.5
                    }}
                  >
                    {tier.backSpecs.map((spec) => (
                      <li key={spec} style={{ display: 'flex', gap: '0.55rem', alignItems: 'flex-start' }}>
                        <i className="bi bi-stars" style={{ color: 'var(--accent, #ff6a2b)', marginTop: '0.15rem' }} />
                        <span>{spec}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  className={tier.ctaVariant === 'primary' ? 'btn btn-primary' : 'btn btn-outline'}
                  onClick={handleStartTrial}
                  style={{ width: '100%' }}
                >
                  {tier.ctaLabel}
                </button>
              </div>
            }
          >
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                background: bgOverlay,
                backdropFilter: 'blur(10px)',
                border: cardBorder,
                borderRadius: 'inherit'
              }}
            />
            <TiltedCardLayer depth={24} className="p-0">
              <div
                className={`front-pricing-card${tier.popular ? ' popular' : ''}`}
                style={{
                  height: '100%',
                  background: 'transparent',
                  border: 'none',
                  boxShadow: 'none',
                  justifyContent: 'space-between'
                }}
              >
                <div>
                  <div className="pricing-tier-top">
                    <span
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        color: tier.popular ? 'var(--accent)' : 'var(--text-muted)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em'
                      }}
                    >
                      {tier.kicker}
                    </span>
                    {tier.popular ? (
                      <span className="front-pricing-badge-popular">Most Popular</span>
                    ) : (
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                        <i className="bi bi-arrow-repeat" /> Specs
                      </span>
                    )}
                  </div>
                  <h3 style={{ fontSize: '1.16rem', fontWeight: 700, color: 'var(--text)', margin: '0.25rem 0' }}>
                    {tier.name}
                  </h3>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.6rem' }}>
                    {tier.subtitle}
                  </p>
                  <div className="front-price-row">
                    <span className="front-price-usd">{tier.usd}</span>
                    <span className="front-price-sep">/</span>
                    <span className="front-price-inr">{tier.inr}</span>
                  </div>
                  <div className="front-price-unit">{tier.unit}</div>
                  <ul className="front-pricing-features">
                    {tier.features.map((feat) => (
                      <li key={feat}>
                        <i className="bi bi-check2" /> <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  className={tier.ctaVariant === 'primary' ? 'btn btn-primary' : 'btn btn-outline'}
                  onClick={handleStartTrial}
                  style={{ width: '100%' }}
                >
                  {tier.ctaLabel}
                </button>
              </div>
            </TiltedCardLayer>
          </TiltedCard>
        );
      })}
    </div>
  );
}

export default TiltedPricingGrid;
