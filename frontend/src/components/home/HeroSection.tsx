import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarX2,
  CheckCircle2,
  Clock,
  Link2,
  Pause,
  Play,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import PillNav from '@/components/reactbits/PillNav';

interface HeroSectionProps {
  onStartTrial: () => void;
}

type FocusMode = 'auto' | 'manual' | 'roundone';

export function HeroSection({ onStartTrial }: HeroSectionProps) {
  const [focusMode, setFocusMode] = useState<FocusMode>('auto');
  const [activeSide, setActiveSide] = useState<'manual' | 'roundone'>('manual');
  const armGroupRef = useRef<SVGGElement | null>(null);
  const trailArcRef = useRef<SVGPathElement | null>(null);
  const bobGlowRef = useRef<SVGCircleElement | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const applyAngle = (deg: number) => {
      if (armGroupRef.current) {
        armGroupRef.current.setAttribute('transform', `rotate(${deg.toFixed(2)} 180 18)`);
      }
      if (bobGlowRef.current) {
        // Positive deg swings rod clockwise (left = Manual HR); negative deg swings right (RoundOne AI)
        bobGlowRef.current.setAttribute('opacity', deg < 0 ? '0.95' : '0.45');
      }
      if (trailArcRef.current) {
        trailArcRef.current.setAttribute(
          'stroke',
          deg <= 0 ? 'var(--accent)' : 'var(--status-amber-text)',
        );
      }
    };

    if (prefersReduced || focusMode !== 'auto') {
      const targetAngle = focusMode === 'roundone' ? -24 : focusMode === 'manual' ? 24 : 0;
      applyAngle(targetAngle);
      setActiveSide(focusMode === 'roundone' ? 'roundone' : 'manual');
      return;
    }

    let rafId = 0;
    const startTime = performance.now();
    const cycleMs = 4600; // Calm, readable swing so visitors can watch both sides clearly
    let lastSide: 'manual' | 'roundone' = 'manual';
    setActiveSide('manual');

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const phase = ((elapsed % cycleMs) / cycleMs) * Math.PI * 2;
      // +25 deg puts bob physically on LEFT (Manual HR), -25 deg puts bob on RIGHT (RoundOne AI)
      const angle = 25 * Math.cos(phase);
      applyAngle(angle);

      const nextSide: 'manual' | 'roundone' = angle <= 0 ? 'roundone' : 'manual';
      if (nextSide !== lastSide) {
        lastSide = nextSide;
        setActiveSide(nextSide);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [focusMode]);

  const manualActive = focusMode === 'manual' || (focusMode === 'auto' && activeSide === 'manual');
  const roundOneActive =
    focusMode === 'roundone' || (focusMode === 'auto' && activeSide === 'roundone');

  return (
    <section
      id="top"
      className="relative overflow-hidden border-b border-[var(--border)] py-7 md:py-10"
      aria-labelledby="hero-heading"
    >
      {/* Subtle warm top tint */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px]"
        style={{
          background:
            'radial-gradient(60% 55% at 50% 0%, var(--hero-tint) 0%, transparent 100%)',
        }}
      />

      <div className="r1-container">
        {/* Centered Plain-English Hero Header */}
        <div className="mx-auto max-w-[780px] text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1 text-[12px] font-medium text-[var(--muted)]">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: 'var(--accent)' }}
              aria-hidden="true"
            />
            <span>Simple AI Hiring Assistant · Start Free</span>
          </div>

          <h1
            id="hero-heading"
            className="mt-3 font-display text-[38px] leading-[1.03] tracking-[-0.02em] text-[var(--text)] sm:text-[48px] lg:text-[56px]"
          >
            Stop struggling with manual{' '}
            <em className="italic" style={{ color: 'var(--accent)' }}>
              interviews.
            </em>
          </h1>

          <p className="mx-auto mt-3 max-w-[54ch] text-[16px] leading-[1.55] text-[var(--muted)]">
            Watch the difference. Instead of chasing calendars and drowning in interview notes,
            share one simple RoundOne link and get clear hiring recommendations automatically.
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button type="button" onClick={onStartTrial} className="r1-btn-primary">
              Try 10 interviews free
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <a href="#how-it-works" className="r1-btn-secondary no-underline">
              See how easy it is
            </a>
          </div>
        </div>

        {/* Swinging Hiring Pendulum Contrast Stage */}
        <MagicBentoPanel className="mt-7 shadow-sm" radius={14}>
          {/* Top Bar: Pendulum Mechanism + Controls */}
          <div className="border-b border-[var(--border)] bg-[var(--bg)] px-4 pt-3 pb-2 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[12px] font-medium text-[var(--muted)]">
                <span
                  className="inline-block h-2 w-2 rounded-full transition-colors duration-300"
                  style={{
                    backgroundColor: roundOneActive ? 'var(--status-green-text)' : 'var(--status-amber-text)',
                  }}
                />
                <span>
                  {roundOneActive
                    ? 'Swinging right: Using RoundOne (Fast & simple)'
                    : 'Swinging left: Manual HR screening (Stressful & slow)'}
                </span>
              </div>

              {/* Mode Switcher */}
              <PillNav
                ariaLabel="Pendulum playback controls"
                theme="auto"
                layout="joined"
                size="sm"
                surface="solid"
                itemStyle="text"
                hoverEffect="glide"
                indicator="pill"
                accent={focusMode === 'roundone'}
                intro={false}
                collapse="never"
                style={{ '--pn-shadow': 'inset 0 0 0 1px var(--border)' } as React.CSSProperties}
                activeValue={focusMode}
                items={[
                  { value: 'manual', label: 'Old Way' },
                  {
                    value: 'auto',
                    label: 'Swing',
                    icon:
                      focusMode === 'auto' ? (
                        <Pause className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Play className="h-3 w-3" aria-hidden="true" />
                      ),
                    ariaLabel: focusMode === 'auto' ? 'Pause pendulum' : 'Resume pendulum swing',
                  },
                  { value: 'roundone', label: 'RoundOne' },
                ]}
                onValueChange={(value) => {
                  if (value === 'manual') setFocusMode('manual');
                  else if (value === 'roundone') setFocusMode('roundone');
                  else setFocusMode((m) => (m === 'auto' ? 'roundone' : 'auto'));
                }}
              />
            </div>

            {/* Swinging SVG Pendulum */}
            <div className="mx-auto mt-1 max-w-[300px] sm:max-w-[350px]">
              <svg
                viewBox="0 0 360 112"
                className="h-[78px] w-full overflow-visible sm:h-[92px]"
                role="img"
                aria-label="Animated pendulum swinging between manual HR struggle and simple RoundOne workflow"
              >
                {/* Scale baseline marks */}
                <path
                  d="M 78 66 A 106 106 0 0 0 282 66"
                  fill="none"
                  stroke="var(--border)"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
                <path
                  ref={trailArcRef}
                  d="M 108 82 A 96 96 0 0 0 252 82"
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="2"
                  strokeOpacity="0.45"
                />

                {/* Labels on Left & Right ends of Arc */}
                <text
                  x="62"
                  y="44"
                  textAnchor="end"
                  fill={manualActive ? 'var(--status-amber-text)' : 'var(--muted)'}
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="var(--font-sans)"
                >
                  Manual HR
                </text>
                <text
                  x="298"
                  y="44"
                  textAnchor="start"
                  fill={roundOneActive ? 'var(--accent)' : 'var(--muted)'}
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="var(--font-sans)"
                >
                  RoundOne AI
                </text>

                {/* Fixed Pivot Mount */}
                <line
                  x1="140"
                  y1="18"
                  x2="220"
                  y2="18"
                  stroke="var(--border-strong)"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle cx="180" cy="18" r="5" fill="var(--text)" />

                {/* Swinging Pendulum Arm & Bob */}
                <g ref={armGroupRef} transform="rotate(25 180 18)">
                  <line
                    x1="180"
                    y1="18"
                    x2="180"
                    y2="82"
                    stroke="var(--text)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <circle
                    ref={bobGlowRef}
                    cx="180"
                    cy="86"
                    r="16"
                    fill="var(--accent-tint)"
                    opacity="0.6"
                  />
                  <circle
                    cx="180"
                    cy="86"
                    r="11"
                    fill="var(--accent)"
                    stroke="var(--surface)"
                    strokeWidth="2.5"
                  />
                  <circle cx="180" cy="86" r="3.5" fill="var(--accent-ink)" />
                </g>
              </svg>
            </div>
          </div>

          {/* Two Contrasting Side-by-Side Comparison Panels */}
          <div className="grid grid-cols-1 divide-y divide-[var(--border)] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            {/* LEFT PANEL: HR Struggling Manually */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => setFocusMode((m) => (m === 'manual' ? 'auto' : 'manual'))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setFocusMode((m) => (m === 'manual' ? 'auto' : 'manual'));
                }
              }}
              className="cursor-pointer p-5 text-left transition-all duration-300 sm:p-7"
              style={{
                backgroundColor: manualActive ? 'var(--bg)' : 'var(--surface)',
                opacity: manualActive ? 1 : 0.62,
                boxShadow: manualActive ? 'inset 0 3px 0 0 var(--status-amber-text)' : 'none',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold"
                  style={{
                    backgroundColor: 'var(--status-amber-bg)',
                    color: 'var(--status-amber-text)',
                  }}
                >
                  <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  The Old Way · HR Struggling
                </span>
                <span className="text-[12px] font-medium text-[var(--muted)]">
                  4+ hrs/day lost on calls
                </span>
              </div>

              <h2 className="mt-3 font-sans text-[20px] font-semibold text-[var(--text)] sm:text-[22px]">
                Drowning in reschedules, calls &amp; messy notes
              </h2>

              {/* Illustrated HR Struggle Scene */}
              <div className="mt-4 overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-4">
                <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-[160px_1fr]">
                  {/* Custom Animated SVG: Tired HR Person at Desk */}
                  <div className="mx-auto w-[150px] shrink-0">
                    <svg
                      viewBox="0 0 180 135"
                      className="h-auto w-full"
                      aria-hidden="true"
                    >
                      {/* Desk */}
                      <rect
                        x="12"
                        y="108"
                        width="156"
                        height="8"
                        rx="4"
                        fill="var(--border-strong)"
                      />
                      {/* Paper stack left (tilts slightly when active) */}
                      <g
                        style={{
                          transformOrigin: '36px 108px',
                          transform: manualActive ? 'rotate(-3deg)' : 'rotate(0deg)',
                          transition: 'transform 500ms ease',
                        }}
                      >
                        <rect x="20" y="74" width="30" height="34" rx="3" fill="var(--surface-subtle)" stroke="var(--border-strong)" strokeWidth="1.2" />
                        <line x1="25" y1="82" x2="44" y2="82" stroke="var(--muted)" strokeWidth="1.5" />
                        <line x1="25" y1="89" x2="41" y2="89" stroke="var(--muted)" strokeWidth="1.5" />
                        <line x1="25" y1="96" x2="45" y2="96" stroke="var(--muted)" strokeWidth="1.5" />
                      </g>

                      {/* HR Person Silhouette */}
                      <circle cx="92" cy="54" r="14" fill="var(--surface-subtle)" stroke="var(--text)" strokeWidth="1.8" />
                      {/* Hand on forehead (stressed posture) */}
                      <path
                        d="M72 95 C72 78, 112 78, 112 95 L112 108 L72 108 Z"
                        fill="var(--surface-subtle)"
                        stroke="var(--text)"
                        strokeWidth="1.8"
                      />
                      <path
                        d="M78 76 L85 52"
                        stroke="var(--text)"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />

                      {/* Floating Stress Badges */}
                      <g
                        style={{
                          transform: manualActive ? 'translateY(-3px)' : 'translateY(0px)',
                          transition: 'transform 600ms ease',
                        }}
                      >
                        <rect x="116" y="16" width="54" height="22" rx="11" fill="var(--status-red-bg)" stroke="var(--status-red-text)" strokeWidth="1" />
                        <text x="143" y="30" textAnchor="middle" fill="var(--status-red-text)" fontSize="9.5" fontWeight="600" fontFamily="var(--font-sans)">
                          No-show!
                        </text>
                      </g>

                      <g
                        style={{
                          transform: manualActive ? 'translateY(3px)' : 'translateY(0px)',
                          transition: 'transform 600ms ease',
                        }}
                      >
                        <rect x="14" y="20" width="60" height="22" rx="11" fill="var(--status-amber-bg)" stroke="var(--status-amber-text)" strokeWidth="1" />
                        <text x="44" y="34" textAnchor="middle" fill="var(--status-amber-text)" fontSize="9" fontWeight="600" fontFamily="var(--font-sans)">
                          12 calls left
                        </text>
                      </g>

                      {/* Coffee Cup */}
                      <rect x="132" y="88" width="16" height="20" rx="3" fill="var(--surface)" stroke="var(--text)" strokeWidth="1.5" />
                      <path d="M148 92 C154 92, 154 103, 148 103" fill="none" stroke="var(--text)" strokeWidth="1.5" />
                    </svg>
                  </div>

                  {/* Relatable Everyday HR Struggles */}
                  <div className="space-y-2.5 text-[13.5px]">
                    <div className="flex items-start gap-2.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 py-2">
                      <CalendarX2
                        className="mt-0.5 h-4 w-4 shrink-0"
                        style={{ color: 'var(--status-red-text)' }}
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-medium text-[var(--text)]">Endless calendar tag</p>
                        <p className="text-[12.5px] text-[var(--muted)]">
                          Back-and-forth emails just to book a 15-minute phone screen.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 py-2">
                      <Clock
                        className="mt-0.5 h-4 w-4 shrink-0"
                        style={{ color: 'var(--status-amber-text)' }}
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-medium text-[var(--text)]">Repeating the same questions</p>
                        <p className="text-[12.5px] text-[var(--muted)]">
                          Exhausted by call #8 and guessing later from rough notes.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT PANEL: Using RoundOne (Easy to Operate) */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => setFocusMode((m) => (m === 'roundone' ? 'auto' : 'roundone'))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setFocusMode((m) => (m === 'roundone' ? 'auto' : 'roundone'));
                }
              }}
              className="cursor-pointer p-5 text-left transition-all duration-300 sm:p-7"
              style={{
                backgroundColor: roundOneActive ? 'var(--bg)' : 'var(--surface)',
                opacity: roundOneActive ? 1 : 0.62,
                boxShadow: roundOneActive ? 'inset 0 3px 0 0 var(--accent)' : 'none',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold"
                  style={{
                    backgroundColor: 'var(--accent-tint)',
                    color: 'var(--accent)',
                  }}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  With RoundOne · Effortless
                </span>
                <span
                  className="text-[12px] font-semibold"
                  style={{ color: 'var(--status-green-text)' }}
                >
                  Ready in 2 minutes
                </span>
              </div>

              <h2 className="mt-3 font-sans text-[20px] font-semibold text-[var(--text)] sm:text-[22px]">
                Anyone can run interviews in 3 clicks
              </h2>

              {/* Clean, Friendly Mini Website Preview (No Code!) */}
              <div className="mt-4 overflow-hidden rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)]">
                {/* Browser Top Bar */}
                <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2 text-[11.5px] font-medium text-[var(--muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
                    RoundOne Simple Workspace
                  </span>
                  <span style={{ color: 'var(--status-green-text)' }}>No tech setup needed</span>
                </div>

                <div className="space-y-2.5 p-4">
                  {/* Step 1 */}
                  <div className="flex items-center justify-between rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold"
                        style={{
                          backgroundColor: 'var(--accent-tint)',
                          color: 'var(--accent)',
                        }}
                      >
                        1
                      </span>
                      <span className="text-[13.5px] font-medium text-[var(--text)]">
                        Pick a role &amp; press Create
                      </span>
                    </div>
                    <CheckCircle2
                      className="h-4 w-4 shrink-0"
                      style={{ color: 'var(--status-green-text)' }}
                      aria-hidden="true"
                    />
                  </div>

                  {/* Step 2 */}
                  <div className="flex items-center justify-between rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold"
                        style={{
                          backgroundColor: 'var(--accent-tint)',
                          color: 'var(--accent)',
                        }}
                      >
                        2
                      </span>
                      <span className="text-[13.5px] font-medium text-[var(--text)]">
                        Send one simple link to applicants
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[12px] text-[var(--muted)]">
                      <Link2 className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                      Copied
                    </span>
                  </div>

                  {/* Step 3: Clear Candidate Result */}
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border px-3.5 py-2.5 transition-colors"
                    style={{
                      borderColor: roundOneActive ? 'var(--accent)' : 'var(--border)',
                      backgroundColor: roundOneActive ? 'var(--accent-tint)' : 'var(--bg)',
                    }}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold"
                        style={{
                          backgroundColor: 'var(--status-green-bg)',
                          color: 'var(--status-green-text)',
                        }}
                      >
                        <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-[13.5px] font-semibold text-[var(--text)]">
                          Priya Nair · 92% Match
                        </p>
                        <p className="text-[12px] text-[var(--muted)]">
                          AI interviewed &amp; wrote clear summary
                        </p>
                      </div>
                    </div>
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                      style={{
                        backgroundColor: 'var(--status-green-bg)',
                        color: 'var(--status-green-text)',
                      }}
                    >
                      Top Pick
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </MagicBentoPanel>
      </div>
    </section>
  );
}
