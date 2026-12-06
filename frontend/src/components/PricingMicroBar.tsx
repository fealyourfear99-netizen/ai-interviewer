'use client';

import React, { useState } from 'react';
import {
  RubberSegment,
  ScrubField,
  SlideCommit,
  SloshGauge,
} from '@/components/micro';
import { useRoundOneTheme } from '@/components/micro/useRoundOneTheme';

export function PricingMicroBar() {
  const { isDark, isMobile, palette } = useRoundOneTheme();
  const [currency, setCurrency] = useState<'usd' | 'inr'>('usd');
  const [monthlyRounds, setMonthlyRounds] = useState<number>(60);

  const billableRounds = Math.max(0, monthlyRounds - 10);
  const perRoundUsd = monthlyRounds >= 300 ? 0.33 : monthlyRounds >= 100 ? 0.41 : 0.5;
  const estUsd = (billableRounds * perRoundUsd).toFixed(2);
  const estInr = Math.round(billableRounds * perRoundUsd * 84).toLocaleString('en-IN');
  const gaugePct = Math.min(100, Math.round((monthlyRounds / 500) * 100));

  const openTrial = () => {
    if (typeof window !== 'undefined') {
      if (typeof (window as any).handleStartTrialClick === 'function') {
        (window as any).handleStartTrialClick();
      } else {
        window.location.href = '/?trial=1';
      }
    }
  };

  return (
    <div
      className="tw-reset-scope"
      style={{
        maxWidth: '1120px',
        margin: '0 auto 2.25rem',
        padding: isMobile ? '1.15rem' : '1.45rem 1.75rem',
        borderRadius: '18px',
        background: palette.cardBg,
        border: `1px solid ${palette.border}`,
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        color: palette.ink,
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr' : '1.2fr auto auto',
        gap: '1.25rem',
        alignItems: 'center',
        boxShadow: isDark
          ? '0 18px 42px -24px rgba(0,0,0,0.85)'
          : '0 16px 34px -22px rgba(130,62,26,0.14)',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.6rem' }}>
          <span
            style={{
              fontSize: '0.72rem',
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: palette.accent,
              fontFamily: 'var(--mpl-mono)',
            }}
          >
            Interactive Quota Estimator
          </span>
          <RubberSegment
            size="sm"
            value={currency}
            onChange={(val) => setCurrency(val as 'usd' | 'inr')}
            trackColor={palette.trackBg}
            thumbColor={palette.accent}
            textColor={palette.ink}
            activeTextColor="#ffffff"
            items={[
              { value: 'usd', label: 'USD ($)' },
              { value: 'inr', label: 'INR (₹)' },
            ]}
          />
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.85rem' }}>
          <ScrubField
            label="Monthly Rounds"
            suffix="/mo"
            value={monthlyRounds}
            min={10}
            max={500}
            step={10}
            onChange={setMonthlyRounds}
            accent={palette.accent}
            chipColor={palette.chipBg}
          />
          <div>
            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: palette.ink }}>
              {currency === 'usd' ? `$${estUsd}` : `₹${estInr}`}
              <span style={{ fontSize: '0.78rem', fontWeight: 500, color: palette.muted }}> / mo est.</span>
            </div>
            <div style={{ fontSize: '0.73rem', color: palette.muted }}>
              First 10 screenings included free &middot; zero lock-in
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <SloshGauge
          value={gaugePct}
          onChange={(pct) => setMonthlyRounds(Math.max(10, Math.round((pct / 100) * 50) * 10))}
          interactive
          showValue
          width={76}
          height={96}
          liquidColor={palette.accent}
          glassColor={palette.chipBg}
          unit="%"
          ariaLabel="Monthly capacity gauge"
        />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: isMobile ? 'stretch' : 'flex-end', gap: '0.45rem' }}>
        <SlideCommit
          width={isMobile ? 256 : 264}
          label="Slide to Claim 10 Free"
          doneLabel="Opening Sign Up..."
          trackColor={palette.trackBg}
          handleColor={palette.accent}
          successColor={palette.success}
          dangerColor={palette.danger}
          onConfirm={openTrial}
        />
      </div>
    </div>
  );
}

export default PricingMicroBar;
