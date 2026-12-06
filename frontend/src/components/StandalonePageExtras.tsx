'use client';

import React, { useState } from 'react';
import {
  BellToggle,
  BranchedMenu,
  CallChip,
  CometDial,
  FuseButton,
  LatticeLoader,
  PeekRating,
  PulseHeart,
  StatusMark,
  ThoughtLine,
  VoicePill,
  WakeSlider,
  WarmTooltip,
  WarmTooltipGroup,
} from '@/components/micro';
import { useRoundOneTheme } from '@/components/micro/useRoundOneTheme';

export function SiteFooter() {
  return (
    <footer className="site-footer" aria-label="Site Footer">
      <div className="site-footer-inner">
        <div className="site-footer-grid">
          <div className="site-footer-brand-col">
            <div className="site-footer-brand-row">
              <span className="site-footer-brand-mark">
                <i className="bi bi-cpu-fill" aria-hidden="true" />
              </span>
              <strong>RoundOne AI</strong>
              <span className="site-footer-pill">Autonomous</span>
            </div>
            <p className="site-footer-tagline">
              Autonomous technical screening powered by real-time voice AI, multi-language code execution, and quote-verified scorecards.
            </p>
            <div className="site-footer-status">
              <span className="site-footer-status-dot" aria-hidden="true" />
              <span>Voice AI &amp; Code Sandbox Operational &middot; 99.9% SLA</span>
            </div>
            <a href="/?trial=1" className="site-footer-cta-btn">
              <span>Claim 10 Free Rounds</span>
              <i className="bi bi-arrow-up-right" aria-hidden="true" />
            </a>
          </div>

          <div className="site-footer-col">
            <h4 className="site-footer-col-title">Platform</h4>
            <ul className="site-footer-links">
              <li><a href="/">Home Overview</a></li>
              <li><a href="/pricing.html">Pricing &amp; Trials</a></li>
              <li><a href="/results.html">Merit Rankings</a></li>
              <li><a href="/careers.html">Public Careers Portal</a></li>
            </ul>
          </div>

          <div className="site-footer-col">
            <h4 className="site-footer-col-title">Resources</h4>
            <ul className="site-footer-links">
              <li><a href="/blog.html">Guides &amp; Benchmarks</a></li>
              <li><a href="/?tab=blog">Hiring Playbooks</a></li>
              <li><a href="/?tab=about">Engineering Architecture</a></li>
              <li><a href="/admin.html">Operations Console</a></li>
            </ul>
          </div>

          <div className="site-footer-col">
            <h4 className="site-footer-col-title">Company &amp; Legal</h4>
            <ul className="site-footer-links">
              <li><a href="/?auth=1">Recruiter Sign In</a></li>
              <li><a href="/privacy.html">Privacy Policy</a></li>
              <li><a href="/terms.html">Terms of Service</a></li>
            </ul>
          </div>
        </div>

        <div className="site-footer-bottom">
          <div>&copy; 2026 RoundOne AI &middot; All Rights Reserved &middot; AES-256-GCM Encrypted</div>
          <div>4,111+ LeetCode Bank &middot; USD &amp; INR</div>
        </div>
      </div>
    </footer>
  );
}

export function BlogMicroStrip() {
  const { isDark, isMobile, palette } = useRoundOneTheme();
  const [rating, setRating] = useState(5);
  const [helpful, setHelpful] = useState(true);
  const [likesCount, setLikesCount] = useState(148);
  const [digestOn, setDigestOn] = useState(true);
  const [topic, setTopic] = useState('all');

  const cardStyle: React.CSSProperties = {
    maxWidth: '1120px',
    margin: '0 auto 2rem',
    padding: isMobile ? '1rem' : '1.2rem 1.45rem',
    borderRadius: '18px',
    background: palette.cardBg,
    border: `1px solid ${palette.border}`,
    backdropFilter: 'blur(14px)',
    WebkitBackdropFilter: 'blur(14px)',
    color: palette.ink,
    display: 'grid',
    gridTemplateColumns: isMobile ? '1fr' : 'auto 1fr auto',
    gap: '1.15rem',
    alignItems: 'center',
  };

  return (
    <div className="tw-reset-scope" style={{ padding: '0 1rem' }}>
      <div style={cardStyle}>
        <BranchedMenu
          width={isMobile ? 255 : 265}
          defaultOpen={[0]}
          defaultActive={topic}
          color={palette.ink}
          accentColor={palette.accent}
          lineColor={isDark ? 'rgba(255,179,71,0.34)' : 'rgba(232,85,26,0.28)'}
          onSelect={(val) => {
            setTopic(val);
            if (typeof window !== 'undefined' && typeof (window as any).selectCategoryFilter === 'function') {
              (window as any).selectCategoryFilter(val);
            }
          }}
          items={[
            {
              label: 'Research Topics',
              children: [
                { value: 'all', label: 'All Publications' },
                { value: 'guides', label: 'Screening Guides' },
                { value: 'comparisons', label: 'Benchmark Audits' },
                { value: 'engineering', label: 'Engineering Deep-Dives' },
              ],
            },
          ]}
        />

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', alignItems: isMobile ? 'flex-start' : 'center' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: palette.accent }}>
            Reader Signal &amp; Digest Controls
          </span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', alignItems: 'center' }}>
            <PeekRating
              value={rating}
              onChange={setRating}
              activeColor={palette.amber}
              idleColor={palette.muted}
              tipColor={palette.accent}
              tipTextColor="#ffffff"
              labels={['Low', 'Fair', 'Useful', 'Insightful', 'Essential']}
            />
            <PulseHeart
              liked={helpful}
              count={likesCount}
              label="Helpful"
              likedColor={palette.accent}
              idleColor={palette.muted}
              pillColor={palette.chipBg}
              textColor={palette.ink}
              onChange={(l, c) => {
                setHelpful(l);
                setLikesCount(c);
              }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center' }}>
          <WarmTooltipGroup>
            <WarmTooltip content="Subscribe to weekly hiring benchmarks" shortcut="R" surfaceColor={palette.ink} inkColor={palette.inverseInk}>
              <div>
                <BellToggle
                  pressed={digestOn}
                  count={3}
                  badge
                  offLabel="Digest Off"
                  onLabel="Research Alerts"
                  color={palette.ink}
                  background={palette.chipBg}
                  onColor="#ffffff"
                  onBackground={palette.accent}
                  badgeColor={palette.amber}
                  badgeTextColor="#1a0c05"
                  onChange={setDigestOn}
                />
              </div>
            </WarmTooltip>
          </WarmTooltipGroup>
        </div>
      </div>
    </div>
  );
}

export function CareersMicroStrip() {
  const { isMobile, palette } = useRoundOneTheme();
  const [micNote, setMicNote] = useState('Test microphone before starting');

  return (
    <div className="tw-reset-scope" style={{ maxWidth: '980px', margin: '0.5rem auto 0', padding: '0 0.25rem' }}>
      <div
        style={{
          padding: isMobile ? '0.95rem' : '1rem 1.35rem',
          borderRadius: '14px',
          background: palette.cardBg,
          border: `1px solid ${palette.border}`,
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          color: palette.ink,
          display: 'flex',
          flexDirection: isMobile ? 'column' : 'row',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          gap: '0.85rem 1.25rem',
          alignItems: isMobile ? 'flex-start' : 'center',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
          <VoicePill
            mode="toggle"
            reactive="simulated"
            waveform
            showTime
            accentColor={palette.accent}
            iconColor={palette.muted}
            background={palette.chipBg}
            onStart={() => setMicNote('Audio check streaming...')}
            onStop={({ duration }) => setMicNote(`Mic OK (${(duration / 1000).toFixed(1)}s)`)}
          />
          <div>
            <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>24/7 Candidate Voice Pre-Check</div>
            <div style={{ fontSize: '0.75rem', color: palette.muted }}>{micNote}</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <CallChip
            icon="check"
            name="format"
            argument="Voice AI + Live IDE"
            status="done"
            showTimer={false}
            color={palette.ink}
            surfaceColor={palette.chipBg}
            doneColor={palette.success}
          />
          <StatusMark
            status="done"
            strike={false}
            label="Instant 24/7 Access"
            color={palette.accent}
            doneColor={palette.success}
          />
        </div>
      </div>
    </div>
  );
}

export function ResultsMicroStrip() {
  const { isMobile, palette } = useRoundOneTheme();
  const [cutoff, setCutoff] = useState(72);
  const [dial, setDial] = useState(88);

  return (
    <div className="tw-reset-scope" style={{ marginBottom: '1.25rem' }}>
      <div
        style={{
          padding: isMobile ? '1rem' : '1.15rem 1.35rem',
          borderRadius: '14px',
          background: palette.cardBg,
          border: `1px solid ${palette.border}`,
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
          color: palette.ink,
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : 'auto 1fr auto auto',
          gap: '1rem',
          alignItems: 'center',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <StatusMark status="done" strike={false} label="Quotes Verified" color={palette.accent} doneColor={palette.success} />
          <CallChip
            icon="search"
            name="integrity.audit"
            argument="scorecards"
            status="done"
            showTimer={false}
            color={palette.ink}
            surfaceColor={palette.chipBg}
            doneColor={palette.success}
          />
        </div>

        <div style={{ minWidth: '180px' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: palette.accent, marginBottom: '0.25rem' }}>
            Target Shortlist Bar ({Math.round(cutoff)}%)
          </div>
          <WakeSlider
            value={cutoff}
            onChange={setCutoff}
            min={40}
            max={98}
            bars={22}
            fillColor={palette.accent}
            trackColor={palette.trackBg}
            crestColor={palette.amber}
            showValue
            formatValue={(v) => `${Math.round(v)}%`}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <CometDial
            value={dial}
            onChange={setDial}
            min={0}
            max={100}
            unit="%"
            label="Confidence"
            size={92}
            accent={palette.accent}
            ink={palette.ink}
          />
        </div>
      </div>
    </div>
  );
}

export function ShareMicroStrip() {
  const { isMobile, palette } = useRoundOneTheme();
  const [endorsed, setEndorsed] = useState(false);
  const [count, setCount] = useState(1);

  return (
    <div className="tw-reset-scope" style={{ marginBottom: '1rem' }}>
      <div
        style={{
          padding: '0.9rem 1.15rem',
          borderRadius: '14px',
          background: palette.cardBg,
          border: `1px solid ${palette.border}`,
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
          color: palette.ink,
          display: 'flex',
          flexDirection: isMobile ? 'column' : 'row',
          alignItems: isMobile ? 'flex-start' : 'center',
          justifyContent: 'space-between',
          gap: '0.85rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
          <StatusMark status="done" strike={false} label="Verified Dossier" color={palette.accent} doneColor={palette.success} />
          <ThoughtLine
            label="Verifying citations..."
            doneLabel="Every score backed by transcript quotes"
            glyph="sparkle"
            working={false}
            color={palette.ink}
            glyphColor={palette.accent}
          />
        </div>
        <PulseHeart
          liked={endorsed}
          count={count}
          label="Endorse"
          likedColor={palette.accent}
          idleColor={palette.muted}
          pillColor={palette.chipBg}
          textColor={palette.ink}
          onChange={(l, c) => {
            setEndorsed(l);
            setCount(c);
          }}
        />
      </div>
    </div>
  );
}

export function InterviewMicroStatus() {
  const { palette } = useRoundOneTheme();
  return (
    <div
      className="tw-reset-scope"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.75rem',
        padding: '0.65rem 0.9rem',
        marginBottom: '0.9rem',
        borderRadius: '10px',
        background: palette.cardBg,
        border: `1px solid ${palette.border}`,
        color: palette.ink,
      }}
    >
      <StatusMark status="done" strike={false} label="Secure Room Ready" color={palette.accent} doneColor={palette.success} />
      <LatticeLoader status="done" doneLabel="Sandbox Judge Online" showTimer={false} color={palette.accent} doneColor={palette.success} />
    </div>
  );
}

export function AdminMicroTools() {
  const { isDark, palette } = useRoundOneTheme();
  const [alertsOn, setAlertsOn] = useState(true);
  const [telemetryStatus, setTelemetryStatus] = useState<'running' | 'done' | 'error'>('done');

  return (
    <div
      className="tw-reset-scope"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '0.65rem',
        marginBottom: '1rem',
        padding: '0.75rem 1rem',
        borderRadius: '12px',
        background: isDark ? 'rgba(26, 26, 28, 0.86)' : 'rgba(255, 255, 255, 0.9)',
        border: `1px solid ${palette.border}`,
        backdropFilter: 'blur(12px)',
        color: palette.ink,
      }}
    >
      <CallChip
        icon="terminal"
        name="ops.telemetry"
        argument="syncAll()"
        status={telemetryStatus}
        showTimer={false}
        color={palette.ink}
        surfaceColor={palette.chipBg}
        progressColor={palette.accent}
        doneColor={palette.success}
        onRetry={() => {
          setTelemetryStatus('running');
          if (typeof (window as any).syncAllAdminData === 'function') {
            (window as any).syncAllAdminData();
          }
          setTimeout(() => setTelemetryStatus('done'), 900);
        }}
      />
      <StatusMark status="done" strike={false} label="Platform Healthy" color={palette.accent} doneColor={palette.success} />
      <BellToggle
        pressed={alertsOn}
        count={2}
        badge
        offLabel="Alert Watch Paused"
        onLabel="Ops Alerts Live"
        color={palette.ink}
        background={palette.chipBg}
        onColor="#ffffff"
        onBackground={palette.accent}
        badgeColor={palette.amber}
        badgeTextColor="#1a0c05"
        onChange={setAlertsOn}
      />
      <FuseButton
        label="Force Telemetry Sync"
        undoLabel="Cancel Sync"
        doneLabel="Synced"
        size="sm"
        color={palette.ink}
        background={palette.chipBg}
        fuseColor={palette.amber}
        undoWindow={1500}
        onCommit={() => {
          if (typeof (window as any).syncAllAdminData === 'function') {
            (window as any).syncAllAdminData();
          }
        }}
      />
    </div>
  );
}
