'use client';

import React, { useMemo, useState } from 'react';
import {
  BellToggle,
  BranchedMenu,
  CallChip,
  CodeSlots,
  CometDial,
  DodgeField,
  FlipCard,
  FolderFloat,
  FuseButton,
  GlideSelect,
  HoldButton,
  JellyRadio,
  LatticeLoader,
  PaperCrumple,
  PeekRating,
  PromptBar,
  PulseHeart,
  RefineFrame,
  RubberSegment,
  ScrubField,
  Shredder,
  SlideCommit,
  SlingButton,
  SloshGauge,
  SpringCheck,
  SquishSwitch,
  StatusMark,
  SwipeRow,
  SwipeToast,
  TearTicket,
  ThoughtLine,
  VoicePill,
  WakeSlider,
  WarmTooltip,
  WarmTooltipGroup,
} from '@/components/micro';
import { useRoundOneTheme } from '@/components/micro/useRoundOneTheme';

type CategoryKey = 'all' | 'voice-ai' | 'screening' | 'controls' | 'physics';

interface ShredderTokenItem {
  id: string;
  label: string;
  scope: string;
}

const CATEGORY_META: { key: CategoryKey; label: string; count: number }[] = [
  { key: 'all', label: 'All Components', count: 34 },
  { key: 'voice-ai', label: 'Voice & AI Telemetry', count: 7 },
  { key: 'screening', label: 'Candidate Screening', count: 8 },
  { key: 'controls', label: 'Controls & Config', count: 9 },
  { key: 'physics', label: 'Physics & Commits', count: 10 },
];

const INITIAL_SHREDDER_ITEMS: ShredderTokenItem[] = [
  { id: 'tok-1', label: 'r1_sess_98a1', scope: 'Temp Interview Token · Expired' },
  { id: 'tok-2', label: 'pii_resume_402', scope: 'Candidate PII Cache · 30d Purge' },
  { id: 'tok-3', label: 'cam_snap_07c', scope: 'Session Frame Buffer · Clean' },
];

export function MicroSuiteSection() {
  const { isDark, isMobile, palette } = useRoundOneTheme();
  const [activeCat, setActiveCat] = useState<CategoryKey>('all');

  // Voice & AI state
  const [voiceNote, setVoiceNote] = useState('Tap mic to stream Voice AI probe');
  const [callStatus, setCallStatus] = useState<'idle' | 'running' | 'done' | 'error'>('running');
  const [promptLog, setPromptLog] = useState('Ready: @GitHub, /probe-complexity, or model selector');
  const [thoughtWorking, setThoughtWorking] = useState(true);
  const [refineStatus, setRefineStatus] = useState<'refining' | 'complete' | 'error'>('complete');
  const [latticeStatus, setLatticeStatus] = useState<'working' | 'done' | 'error'>('working');
  const [integrityStatus, setIntegrityStatus] = useState<'pending' | 'running' | 'done' | 'failed'>('done');

  // Candidate Screening state
  const [queueCandidates, setQueueCandidates] = useState([
    { id: 'c1', name: 'Priya Nair · Staff Backend', score: '94 / 100 · Strong Hire' },
    { id: 'c2', name: 'Arjun Mehta · Systems Eng', score: '88 / 100 · Hire' },
  ]);
  const [rating, setRating] = useState(4);
  const [shortlisted, setShortlisted] = useState(true);
  const [shortlistCount, setShortlistCount] = useState(28);
  const [checkQuotes, setCheckQuotes] = useState(true);
  const [checkTelemetry, setCheckTelemetry] = useState(false);
  const [menuTopic, setMenuTopic] = useState('sliding-window');
  const [toastOpen, setToastOpen] = useState(true);
  const [toastKey, setToastKey] = useState(0);

  // Controls & Config state
  const [currency, setCurrency] = useState('usd');
  const [runtime, setRuntime] = useState('python');
  const [seniority, setSeniority] = useState('senior');
  const [blindMode, setBlindMode] = useState(true);
  const [telemetryMode, setTelemetryMode] = useState(true);
  const [durationMins, setDurationMins] = useState(30);
  const [cutoffScore, setCutoffScore] = useState(76);
  const [confidenceDial, setConfidenceDial] = useState(84);
  const [quotaPct, setQuotaPct] = useState(72);
  const [bellOn, setBellOn] = useState(true);
  const [unreadCount, setUnreadCount] = useState(4);

  // Physics & Commitments state
  const [pinCode, setPinCode] = useState('4111');
  const [pinStatus, setPinStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [holdPublished, setHoldPublished] = useState(false);
  const [fuseResult, setFuseResult] = useState('Ready to archive cohort');
  const [slingCount, setSlingCount] = useState(0);
  const [ticketTorn, setTicketTorn] = useState(false);
  const [folderPicked, setFolderPicked] = useState('Scorecard.pdf');
  const [shredderItems, setShredderItems] = useState<ShredderTokenItem[]>(INITIAL_SHREDDER_ITEMS);
  const [shredderKey, setShredderKey] = useState(0);
  const [dodgeStatus, setDodgeStatus] = useState('Try clicking before it settles');

  const cardSurfaceStyle: React.CSSProperties = useMemo(
    () => ({
      background: palette.cardBg,
      border: `1px solid ${palette.border}`,
      backdropFilter: 'blur(14px)',
      WebkitBackdropFilter: 'blur(14px)',
      borderRadius: '18px',
      padding: isMobile ? '1rem' : '1.25rem',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      gap: '0.85rem',
      color: palette.ink,
      boxShadow: isDark
        ? '0 16px 38px -22px rgba(0,0,0,0.85), inset 0 1px 0 rgba(255,224,178,0.08)'
        : '0 14px 32px -20px rgba(130,62,26,0.14), inset 0 1px 0 rgba(255,255,255,0.8)',
      overflow: 'hidden',
      minWidth: 0,
    }),
    [palette, isDark, isMobile]
  );

  const badgeStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    padding: '0.18rem 0.55rem',
    borderRadius: '999px',
    fontSize: '0.68rem',
    fontWeight: 700,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    background: isDark ? 'rgba(255, 106, 43, 0.14)' : 'rgba(232, 85, 26, 0.1)',
    color: palette.accent,
    border: `1px solid ${isDark ? 'rgba(255, 179, 71, 0.28)' : 'rgba(232, 85, 26, 0.22)'}`,
  };

  const miniBtnStyle: React.CSSProperties = {
    padding: '0.32rem 0.65rem',
    borderRadius: '8px',
    border: `1px solid ${palette.border}`,
    background: palette.chipBg,
    color: palette.ink,
    fontSize: '0.72rem',
    fontWeight: 600,
    cursor: 'pointer',
  };

  const renderCardHeader = (indexNum: number, name: string, subtitle: string, groupTag: string) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
      <div>
        <div style={{ fontSize: '0.7rem', fontWeight: 700, color: palette.accent, fontFamily: 'var(--mpl-mono)' }}>
          #{String(indexNum).padStart(2, '0')} &middot; {groupTag}
        </div>
        <h3 style={{ margin: '0.15rem 0 0', fontSize: '0.98rem', fontWeight: 700, color: palette.ink }}>
          {name}
        </h3>
        <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', lineHeight: 1.45, color: palette.muted }}>
          {subtitle}
        </p>
      </div>
      <span style={badgeStyle}>Live</span>
    </div>
  );

  const stageStyle: React.CSSProperties = {
    minHeight: '116px',
    borderRadius: '12px',
    background: isDark ? 'rgba(12, 6, 3, 0.55)' : 'rgba(250, 240, 229, 0.55)',
    border: `1px solid ${palette.border}`,
    padding: '0.85rem',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.65rem',
    overflow: 'hidden',
    position: 'relative',
  };

  const handlePinChange = (next: string) => {
    setPinCode(next);
    if (next.length < 6) {
      setPinStatus('idle');
    }
  };

  const handlePinComplete = (code: string) => {
    setPinStatus(code === '411100' ? 'success' : 'error');
  };

  const showVoice = activeCat === 'all' || activeCat === 'voice-ai';
  const showScreening = activeCat === 'all' || activeCat === 'screening';
  const showControls = activeCat === 'all' || activeCat === 'controls';
  const showPhysics = activeCat === 'all' || activeCat === 'physics';

  const compactW = isMobile ? 268 : 310;
  const slotSz = isMobile ? 34 : 40;

  return (
    <section
      id="micro-suite-showcase"
      aria-label="React Bits Micro Interactive Suite"
      className="tw-reset-scope"
      style={{
        position: 'relative',
        zIndex: 1,
        width: '100%',
        maxWidth: '1240px',
        margin: '0 auto',
        padding: isMobile ? '2.5rem 0.95rem 3rem' : '3.75rem clamp(1.25rem, 3.5vw, 2.5rem) 4rem',
      }}
    >
      {/* Header */}
      <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.32rem 0.85rem',
            borderRadius: '999px',
            border: `1px solid ${palette.border}`,
            background: palette.chipBg,
            color: palette.accent,
            fontSize: '0.74rem',
            fontWeight: 700,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            marginBottom: '0.75rem',
            fontFamily: 'var(--mpl-mono)',
          }}
        >
          <span
            style={{
              width: '7px',
              height: '7px',
              borderRadius: '999px',
              background: palette.accent,
              boxShadow: `0 0 8px ${palette.accent}`,
            }}
          />
          <span>React Bits Micro Collection &middot; All 34 Components</span>
        </div>

        <h2
          style={{
            margin: 0,
            fontSize: 'clamp(1.65rem, 3.1vw, 2.45rem)',
            fontWeight: 800,
            letterSpacing: '-0.025em',
            lineHeight: 1.12,
            color: palette.ink,
          }}
        >
          Tactile Micro-Interactions Across Every Hiring Flow
        </h2>
        <p
          style={{
            margin: '0.75rem auto 0',
            maxWidth: '670px',
            fontSize: '0.96rem',
            lineHeight: 1.55,
            color: palette.muted,
          }}
        >
          Every voice probe, rubric toggle, quota dial, invite code slot, and compliance shredder on RoundOne AI is powered by spring-physics micro controls.
        </p>

        {/* Category filter bar */}
        <div
          role="tablist"
          aria-label="Filter Micro component groups"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '0.5rem',
            marginTop: '1.35rem',
          }}
        >
          {CATEGORY_META.map((cat) => {
            const active = activeCat === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                role="tab"
                aria-selected={active}
                data-micro-filter={cat.key}
                onClick={() => setActiveCat(cat.key)}
                style={{
                  padding: '0.45rem 0.9rem',
                  borderRadius: '999px',
                  border: `1px solid ${active ? palette.accent : palette.border}`,
                  background: active ? palette.accent : palette.cardBg,
                  color: active ? '#ffffff' : palette.ink,
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  transition: 'all 0.16s ease',
                }}
              >
                <span>{cat.label}</span>
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontFamily: 'var(--mpl-mono)',
                    opacity: active ? 0.95 : 0.72,
                  }}
                >
                  {cat.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Unified Grid rendering all 34 components cleanly */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(335px, 1fr))',
          gap: '1.15rem',
          alignItems: 'stretch',
        }}
      >
        {/* ==================== GROUP 1: VOICE & AI TELEMETRY (7) ==================== */}
        {showVoice && (
          <>
            <article className="micro-showcase-card" data-micro-card="VoicePill" style={cardSurfaceStyle}>
              {renderCardHeader(1, 'VoicePill', 'Interactive Alex Voice AI probe toggle & reactive waveform.', 'Voice & AI')}
              <div style={stageStyle}>
                <VoicePill
                  mode="toggle"
                  reactive="simulated"
                  waveform
                  showTime
                  accentColor={palette.accent}
                  iconColor={palette.muted}
                  background={palette.chipBg}
                  onStart={() => setVoiceNote('Streaming 44.1kHz interview audio...')}
                  onStop={({ reason, duration }) =>
                    setVoiceNote(`Captured ${(duration / 1000).toFixed(1)}s (${reason})`)
                  }
                />
                <span style={{ fontSize: '0.74rem', color: palette.muted }}>{voiceNote}</span>
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="CallChip" style={cardSurfaceStyle}>
              {renderCardHeader(2, 'CallChip', 'Live sandbox execution tool chip with timer & retry pulse.', 'Voice & AI')}
              <div style={stageStyle}>
                <CallChip
                  icon="terminal"
                  name="judge.runTests"
                  argument="two_sum.py"
                  status={callStatus}
                  showTimer
                  color={palette.ink}
                  surfaceColor={palette.chipBg}
                  progressColor={palette.accent}
                  doneColor={palette.success}
                  errorColor={palette.danger}
                  onRetry={() => setCallStatus('running')}
                />
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                  {(['running', 'done', 'error'] as const).map((st) => (
                    <button key={st} type="button" onClick={() => setCallStatus(st)} style={miniBtnStyle}>
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="PromptBar" style={cardSurfaceStyle}>
              {renderCardHeader(3, 'PromptBar', 'AI interviewer prompt composer with @sources & /commands.', 'Voice & AI')}
              <div style={stageStyle}>
                <PromptBar
                  width={compactW}
                  placeholder="Probe @Repo or /complexity..."
                  background={palette.chipBg}
                  menuBackground={palette.surface}
                  color={palette.ink}
                  sparkColor={palette.amber}
                  sources={[
                    { key: 'repo', name: 'GitHub Repo', description: 'Candidate commit tree' },
                    { key: 'dsa', name: 'LeetCode 4111', description: 'Algorithm edge cases' },
                  ]}
                  commands={[
                    { key: 'probe', name: '/probe-complexity', description: 'Ask Big-O follow-up' },
                    { key: 'rubric', name: '/generate-rubric', description: 'Synthesize hiring packet' },
                  ]}
                  models={[
                    { key: 'r1-voice', name: 'Alex Voice Pro', tag: '<450ms' },
                    { key: 'r1-judge', name: 'DeepJudge v4', tag: 'Strict' },
                  ]}
                  defaultModel="r1-voice"
                  onSend={(txt, detail) =>
                    setPromptLog(`Sent "${txt || 'prompt'}" via ${detail.model?.name ?? 'Alex'}`)
                  }
                />
                <span style={{ fontSize: '0.73rem', color: palette.muted, textAlign: 'center' }}>{promptLog}</span>
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="ThoughtLine" style={cardSurfaceStyle}>
              {renderCardHeader(4, 'ThoughtLine', 'Collapsible AI reasoning stream before rubric scoring.', 'Voice & AI')}
              <div style={{ ...stageStyle, alignItems: 'flex-start' }}>
                <ThoughtLine
                  label="Verifying quote evidence..."
                  doneLabel="Verified 12 rubric quotes"
                  glyph="sparkle"
                  working={thoughtWorking}
                  collapsible
                  showTimer
                  color={palette.ink}
                  glyphColor={palette.accent}
                  steps={[
                    'Aligned 44.1kHz audio diarization offsets',
                    'Verified O(n) hash map solution across 14 edge cases',
                    'Attached verbatim transcript citations to scorecard',
                  ]}
                />
                <button
                  type="button"
                  onClick={() => setThoughtWorking((w) => !w)}
                  style={miniBtnStyle}
                >
                  {thoughtWorking ? 'Mark Settled' : 'Replay Thinking'}
                </button>
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="RefineFrame" style={cardSurfaceStyle}>
              {renderCardHeader(5, 'RefineFrame', 'Progressive scorecard synthesis frame with light sweep.', 'Voice & AI')}
              <div style={stageStyle}>
                <RefineFrame
                  status={refineStatus}
                  width={isMobile ? 255 : 290}
                  aspectRatio="16 / 8"
                  background={palette.chipBg}
                  color={palette.ink}
                  labels={{ refining: 'Calibrating rubric...', complete: 'Dossier Calibrated' }}
                  onRetry={() => setRefineStatus('refining')}
                >
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      padding: '0.85rem',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      background: isDark
                        ? 'linear-gradient(135deg, #27130b 0%, #140905 100%)'
                        : 'linear-gradient(135deg, #fff6ec 0%, #f9e4d0 100%)',
                      color: palette.ink,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', fontWeight: 700 }}>
                      <span style={{ color: palette.accent }}>DOSSIER #419</span>
                      <span>SCORE: 93 / 100</span>
                    </div>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                      Strong Hire &middot; Distributed Cache Design
                    </div>
                    <div style={{ fontSize: '0.72rem', color: palette.muted }}>
                      4 verified quotes &middot; 14/14 unit tests passing
                    </div>
                  </div>
                </RefineFrame>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  {(['refining', 'complete', 'error'] as const).map((st) => (
                    <button key={st} type="button" onClick={() => setRefineStatus(st)} style={miniBtnStyle}>
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="LatticeLoader" style={cardSurfaceStyle}>
              {renderCardHeader(6, 'LatticeLoader', 'Dot-matrix runtime compiler loader with outcome morph.', 'Voice & AI')}
              <div style={stageStyle}>
                <LatticeLoader
                  label="Compiling sandbox container..."
                  doneLabel="14/14 Edge Tests Passed"
                  errorLabel="Timeout on Case #12"
                  status={latticeStatus}
                  showTimer
                  color={palette.accent}
                  doneColor={palette.success}
                  errorColor={palette.danger}
                />
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  {(['working', 'done', 'error'] as const).map((st) => (
                    <button key={st} type="button" onClick={() => setLatticeStatus(st)} style={miniBtnStyle}>
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="StatusMark" style={cardSurfaceStyle}>
              {renderCardHeader(7, 'StatusMark', 'Animated integrity verification mark with strike settle.', 'Voice & AI')}
              <div style={stageStyle}>
                <StatusMark
                  status={integrityStatus}
                  label={
                    integrityStatus === 'done'
                      ? 'Camera & keystroke verified'
                      : integrityStatus === 'running'
                        ? 'Checking focus telemetry...'
                        : integrityStatus === 'failed'
                          ? 'Multiple display flag raised'
                          : 'Awaiting session start'
                  }
                  color={palette.accent}
                  doneColor={palette.success}
                  errorColor={palette.danger}
                />
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                  {(['pending', 'running', 'done', 'failed'] as const).map((st) => (
                    <button key={st} type="button" onClick={() => setIntegrityStatus(st)} style={miniBtnStyle}>
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </article>
          </>
        )}

        {/* ==================== GROUP 2: CANDIDATE SCREENING (8) ==================== */}
        {showScreening && (
          <>
            <article className="micro-showcase-card" data-micro-card="SwipeRow" style={cardSurfaceStyle}>
              {renderCardHeader(8, 'SwipeRow', 'Drag left to reveal candidate shortlist or archive actions.', 'Screening')}
              <div style={{ ...stageStyle, alignItems: 'stretch', gap: '0.5rem' }}>
                {queueCandidates.map((cand) => (
                  <SwipeRow
                    key={cand.id}
                    height={54}
                    radius={10}
                    rowColor={palette.chipBg}
                    drawerColor={palette.subBg}
                    actionColor={palette.danger}
                    textColor={palette.ink}
                    actions={[
                      {
                        id: 'shortlist',
                        label: 'Star',
                        color: palette.accent,
                        onSelect: () => setShortlistCount((c) => c + 1),
                      },
                      {
                        id: 'archive',
                        label: 'Archive',
                        dismiss: true,
                      },
                    ]}
                    onCommit={() =>
                      setQueueCandidates((prev) => prev.filter((item) => item.id !== cand.id))
                    }
                  >
                    <div
                      style={{
                        height: '100%',
                        padding: '0 0.85rem',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                      }}
                    >
                      <span>{cand.name}</span>
                      <span style={{ color: palette.accent, fontSize: '0.72rem' }}>{cand.score}</span>
                    </div>
                  </SwipeRow>
                ))}
                {queueCandidates.length < 2 && (
                  <button
                    type="button"
                    onClick={() =>
                      setQueueCandidates([
                        { id: 'c1', name: 'Priya Nair · Staff Backend', score: '94 / 100 · Strong Hire' },
                        { id: 'c2', name: 'Arjun Mehta · Systems Eng', score: '88 / 100 · Hire' },
                      ])
                    }
                    style={{ ...miniBtnStyle, alignSelf: 'center' }}
                  >
                    Restore Candidate Queue
                  </button>
                )}
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="PeekRating" style={cardSurfaceStyle}>
              {renderCardHeader(9, 'PeekRating', 'Hover-peek hiring calibration rating with signal label.', 'Screening')}
              <div style={stageStyle}>
                <PeekRating
                  value={rating}
                  onChange={setRating}
                  activeColor={palette.amber}
                  idleColor={palette.muted}
                  tipColor={palette.accent}
                  tipTextColor="#ffffff"
                  labels={['No Hire', 'Leaning No', 'Borderline', 'Strong Hire', 'Exceptional']}
                />
                <span style={{ fontSize: '0.76rem', color: palette.muted }}>
                  Recruiter Calibration: <strong style={{ color: palette.ink }}>{rating} / 5</strong>
                </span>
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="PulseHeart" style={cardSurfaceStyle}>
              {renderCardHeader(10, 'PulseHeart', 'Spring burst favorite toggle for top candidate dossiers.', 'Screening')}
              <div style={stageStyle}>
                <PulseHeart
                  liked={shortlisted}
                  count={shortlistCount}
                  label="Shortlisted"
                  likedColor={palette.accent}
                  idleColor={palette.muted}
                  pillColor={palette.chipBg}
                  textColor={palette.ink}
                  onChange={(nextLiked, nextCount) => {
                    setShortlisted(nextLiked);
                    setShortlistCount(nextCount);
                  }}
                />
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="SpringCheck" style={cardSurfaceStyle}>
              {renderCardHeader(11, 'SpringCheck', 'Elastic strikethrough audit tasks before extending offer.', 'Screening')}
              <div style={{ ...stageStyle, alignItems: 'flex-start', paddingLeft: '1rem' }}>
                <SpringCheck
                  label="Verify transcript quotes against code diff"
                  checked={checkQuotes}
                  onChange={setCheckQuotes}
                  color={palette.ink}
                  fillColor={palette.accent}
                  checkColor="#ffffff"
                  strike="label"
                />
                <SpringCheck
                  label="Confirm blind grading stripped university"
                  checked={checkTelemetry}
                  onChange={setCheckTelemetry}
                  color={palette.ink}
                  fillColor={palette.accent}
                  checkColor="#ffffff"
                  strike="label"
                />
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="FlipCard" style={cardSurfaceStyle}>
              {renderCardHeader(12, 'FlipCard', 'Click or drag to flip blind candidate summary card.', 'Screening')}
              <div style={stageStyle}>
                <FlipCard
                  width={isMobile ? 248 : 280}
                  height={148}
                  background={palette.chipBg}
                  color={palette.ink}
                  shadowColor="#000000"
                  front={
                    <div
                      style={{
                        height: '100%',
                        padding: '1rem',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        borderRadius: 'inherit',
                        border: `1px solid ${palette.border}`,
                      }}
                    >
                      <span style={{ fontSize: '0.7rem', color: palette.accent, fontWeight: 700 }}>
                        BLIND ID #4812 &middot; CLICK TO FLIP
                      </span>
                      <strong style={{ fontSize: '1.05rem' }}>Staff Systems Screening</strong>
                      <span style={{ fontSize: '0.76rem', color: palette.muted }}>Voice + C++20 Judge &middot; 91/100</span>
                    </div>
                  }
                  back={
                    <div
                      style={{
                        height: '100%',
                        padding: '1rem',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        borderRadius: 'inherit',
                        border: `1px solid ${palette.accent}`,
                      }}
                    >
                      <span style={{ fontSize: '0.7rem', color: palette.amber, fontWeight: 700 }}>
                        VERIFIED EVIDENCE
                      </span>
                      <span style={{ fontSize: '0.8rem', lineHeight: 1.4 }}>
                        &ldquo;Implemented lock-free ring buffer with zero memory leaks in 14 min.&rdquo;
                      </span>
                      <span style={{ fontSize: '0.72rem', color: palette.success }}>100% Integrity Score</span>
                    </div>
                  }
                />
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="BranchedMenu" style={cardSurfaceStyle}>
              {renderCardHeader(13, 'BranchedMenu', 'Animated SVG-trunk interview rubric & topic taxonomy.', 'Screening')}
              <div style={{ ...stageStyle, alignItems: 'flex-start' }}>
                <BranchedMenu
                  width={isMobile ? 248 : 265}
                  defaultOpen={[0]}
                  defaultActive={menuTopic}
                  color={palette.ink}
                  accentColor={palette.accent}
                  lineColor={isDark ? 'rgba(255,179,71,0.34)' : 'rgba(232,85,26,0.32)'}
                  onSelect={(val) => setMenuTopic(val)}
                  items={[
                    {
                      label: 'DSA & Algorithms',
                      children: [
                        { value: 'sliding-window', label: 'Sliding Window' },
                        { value: 'graph-bfs', label: 'Graph Shortest Path' },
                      ],
                    },
                    {
                      label: 'System Design',
                      children: [
                        { value: 'rate-limiter', label: 'Distributed Rate Limiter' },
                        { value: 'sharding', label: 'Database Sharding' },
                      ],
                    },
                  ]}
                />
                <span style={{ fontSize: '0.72rem', color: palette.muted }}>Active Rubric Topic: {menuTopic}</span>
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="SwipeToast" style={cardSurfaceStyle}>
              {renderCardHeader(14, 'SwipeToast', 'Swipe-to-dismiss recruiter alert banner with fuse bar.', 'Screening')}
              <div style={stageStyle}>
                {toastOpen ? (
                  <SwipeToast
                    key={toastKey}
                    inline
                    open={toastOpen}
                    duration={0}
                    closeButton
                    width={compactW}
                    background={palette.chipBg}
                    color={palette.ink}
                    fuseColor={palette.accent}
                    title="Scorecard #419 Ready"
                    description="Priya Nair scored 94/100 in Python DSA."
                    actionLabel="View"
                    onAction={() => {
                      if (typeof window !== 'undefined' && typeof (window as any).openAuthModal === 'function') {
                        (window as any).openAuthModal('login');
                      }
                    }}
                    onClose={() => setToastOpen(false)}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setToastKey((k) => k + 1);
                      setToastOpen(true);
                    }}
                    style={miniBtnStyle}
                  >
                    Trigger Scorecard Toast
                  </button>
                )}
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="WarmTooltip" style={cardSurfaceStyle}>
              {renderCardHeader(15, 'WarmTooltip', 'Shared warm-group tooltips with zero re-entry delay.', 'Screening')}
              <div style={stageStyle}>
                <WarmTooltipGroup>
                  <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                    {[
                      { id: 'mic', icon: 'bi-mic-fill', tip: 'Alex Voice AI', key: 'V' },
                      { id: 'code', icon: 'bi-terminal-fill', tip: 'Multi-Lang Judge', key: 'C' },
                      { id: 'pdf', icon: 'bi-file-earmark-pdf-fill', tip: 'Export PDF Dossier', key: 'E' },
                      { id: 'shield', icon: 'bi-shield-check', tip: 'Anti-Cheat Audit', key: 'A' },
                    ].map((tool) => (
                      <WarmTooltip
                        key={tool.id}
                        content={tool.tip}
                        shortcut={tool.key}
                        surfaceColor={palette.ink}
                        inkColor={palette.inverseInk}
                      >
                        <button
                          type="button"
                          aria-label={tool.tip}
                          style={{
                            width: '40px',
                            height: '40px',
                            borderRadius: '10px',
                            border: `1px solid ${palette.border}`,
                            background: palette.chipBg,
                            color: palette.ink,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                          }}
                        >
                          <i className={`bi ${tool.icon}`} />
                        </button>
                      </WarmTooltip>
                    ))}
                  </div>
                </WarmTooltipGroup>
              </div>
            </article>
          </>
        )}

        {/* ==================== GROUP 3: CONTROLS & FORMS (9) ==================== */}
        {showControls && (
          <>
            <article className="micro-showcase-card" data-micro-card="RubberSegment" style={cardSurfaceStyle}>
              {renderCardHeader(16, 'RubberSegment', 'Draggable elastic thumb for currency & billing plan.', 'Controls')}
              <div style={stageStyle}>
                <RubberSegment
                  value={currency}
                  onChange={setCurrency}
                  trackColor={palette.trackBg}
                  thumbColor={palette.accent}
                  textColor={palette.ink}
                  activeTextColor="#ffffff"
                  items={[
                    { value: 'usd', label: 'USD ($)' },
                    { value: 'inr', label: 'INR (₹)' },
                    { value: 'ent', label: 'Enterprise' },
                  ]}
                />
                <span style={{ fontSize: '0.74rem', color: palette.muted }}>
                  Active Pricing Mode: {currency.toUpperCase()}
                </span>
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="GlideSelect" style={cardSurfaceStyle}>
              {renderCardHeader(17, 'GlideSelect', 'Gliding pill selector for sandbox judge language runtime.', 'Controls')}
              <div style={{ ...stageStyle, overflow: 'visible', zIndex: 4 }}>
                <GlideSelect
                  value={runtime}
                  onChange={setRuntime}
                  accentColor={palette.accent}
                  surfaceColor={palette.chipBg}
                  highlightColor={palette.subBg}
                  textColor={palette.ink}
                  options={[
                    { value: 'python', label: 'Python 3.12', tag: 'DSA' },
                    { value: 'cpp', label: 'C++ 20 GCC', tag: 'Fast' },
                    { value: 'node', label: 'Node.js 22', tag: 'Web' },
                    { value: 'sql', label: 'PostgreSQL 16', tag: 'Data' },
                  ]}
                />
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="JellyRadio" style={cardSurfaceStyle}>
              {renderCardHeader(18, 'JellyRadio', 'Squish-bouncing seniority level radio group.', 'Controls')}
              <div style={stageStyle}>
                <JellyRadio
                  value={seniority}
                  onChange={setSeniority}
                  chipColor={palette.chipBg}
                  activeColor={palette.accent}
                  textColor={palette.ink}
                  activeTextColor="#ffffff"
                  size="sm"
                  items={[
                    { value: 'junior', label: 'Junior' },
                    { value: 'senior', label: 'Senior' },
                    { value: 'staff', label: 'Staff' },
                  ]}
                />
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="SquishSwitch" style={cardSurfaceStyle}>
              {renderCardHeader(19, 'SquishSwitch', 'Velocity-stretching toggles for proctoring & blind mode.', 'Controls')}
              <div style={{ ...stageStyle, alignItems: 'flex-start', paddingLeft: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                  <SquishSwitch
                    checked={blindMode}
                    onChange={setBlindMode}
                    trackColor={palette.trackBg}
                    trackOnColor={palette.accent}
                    thumbColor={palette.ink}
                    thumbOnColor="#ffffff"
                    ariaLabel="Blind Grading"
                  />
                  <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>Blind Name &amp; School Masking</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                  <SquishSwitch
                    checked={telemetryMode}
                    onChange={setTelemetryMode}
                    trackColor={palette.trackBg}
                    trackOnColor={palette.amber}
                    thumbColor={palette.ink}
                    thumbOnColor="#18100a"
                    ariaLabel="Keystroke Telemetry"
                  />
                  <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>Keystroke &amp; Tab Telemetry</span>
                </div>
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="ScrubField" style={cardSurfaceStyle}>
              {renderCardHeader(20, 'ScrubField', 'Drag horizontally across chip to tune interview duration.', 'Controls')}
              <div style={stageStyle}>
                <ScrubField
                  label="Round Length"
                  suffix="min"
                  value={durationMins}
                  min={10}
                  max={60}
                  step={5}
                  onChange={setDurationMins}
                  accent={palette.accent}
                  chipColor={palette.chipBg}
                />
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="WakeSlider" style={cardSurfaceStyle}>
              {renderCardHeader(21, 'WakeSlider', 'Velocity-rippling bar slider for hiring pass threshold.', 'Controls')}
              <div style={stageStyle}>
                <WakeSlider
                  value={cutoffScore}
                  onChange={setCutoffScore}
                  min={40}
                  max={98}
                  bars={26}
                  fillColor={palette.accent}
                  trackColor={palette.trackBg}
                  crestColor={palette.amber}
                  showValue
                  formatValue={(v) => `${Math.round(v)}%`}
                  ariaLabel="Passing score cutoff"
                />
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="CometDial" style={cardSurfaceStyle}>
              {renderCardHeader(22, 'CometDial', 'Orbital comet dial setting minimum confidence bar.', 'Controls')}
              <div style={stageStyle}>
                <CometDial
                  value={confidenceDial}
                  onChange={setConfidenceDial}
                  min={0}
                  max={100}
                  unit="%"
                  label="AI Confidence"
                  size={128}
                  accent={palette.accent}
                  ink={palette.ink}
                />
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="SloshGauge" style={cardSurfaceStyle}>
              {renderCardHeader(23, 'SloshGauge', 'Interactive sloshing liquid tank for trial round balance.', 'Controls')}
              <div style={stageStyle}>
                <SloshGauge
                  value={quotaPct}
                  onChange={setQuotaPct}
                  interactive
                  showValue
                  width={84}
                  height={118}
                  liquidColor={palette.accent}
                  glassColor={palette.chipBg}
                  unit="%"
                  ariaLabel="Trial credits fill level"
                />
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="BellToggle" style={cardSurfaceStyle}>
              {renderCardHeader(24, 'BellToggle', 'Ringing clapper alert toggle for completed scorecards.', 'Controls')}
              <div style={stageStyle}>
                <BellToggle
                  pressed={bellOn}
                  count={unreadCount}
                  badge
                  offLabel="Alerts Muted"
                  onLabel="Scorecard Alerts On"
                  color={palette.ink}
                  background={palette.chipBg}
                  onColor="#ffffff"
                  onBackground={palette.accent}
                  badgeColor={palette.amber}
                  badgeTextColor="#1a0c05"
                  onChange={(next) => {
                    setBellOn(next);
                    if (next) setUnreadCount((n) => (n === 0 ? 4 : n));
                  }}
                />
              </div>
            </article>
          </>
        )}

        {/* ==================== GROUP 4: PHYSICS & COMMITMENTS (10) ==================== */}
        {showPhysics && (
          <>
            <article className="micro-showcase-card" data-micro-card="CodeSlots" style={cardSurfaceStyle}>
              {renderCardHeader(25, 'CodeSlots', '6-slot interview room OTP verifier (try PIN 411100).', 'Physics')}
              <div style={stageStyle}>
                <CodeSlots
                  length={6}
                  value={pinCode}
                  onChange={handlePinChange}
                  onComplete={handlePinComplete}
                  status={pinStatus}
                  autoFocus={false}
                  slotSize={slotSz}
                  gap={6}
                  accentColor={palette.accent}
                  inkColor={palette.ink}
                  slotColor={palette.chipBg}
                  digitColor={palette.ink}
                  dangerColor={palette.danger}
                />
                <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setPinCode('411100');
                      setPinStatus('success');
                    }}
                    style={miniBtnStyle}
                  >
                    Fill 411100
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPinCode('');
                      setPinStatus('idle');
                    }}
                    style={miniBtnStyle}
                  >
                    Reset
                  </button>
                </div>
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="HoldButton" style={cardSurfaceStyle}>
              {renderCardHeader(26, 'HoldButton', 'Press and hold wave confirmation to publish assessment.', 'Physics')}
              <div style={stageStyle}>
                <HoldButton
                  doneLabel="Role Published!"
                  backgroundColor={palette.chipBg}
                  fillColor={palette.accent}
                  textColor={palette.ink}
                  fillTextColor="#ffffff"
                  holdTime={900}
                  onHold={() => setHoldPublished(true)}
                >
                  Hold to Publish Job
                </HoldButton>
                <span style={{ fontSize: '0.73rem', color: palette.muted }}>
                  {holdPublished ? 'Assessment live for candidates' : 'Hold 0.9s to confirm'}
                </span>
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="FuseButton" style={cardSurfaceStyle}>
              {renderCardHeader(27, 'FuseButton', 'Timed safety fuse letting recruiters undo bulk archive.', 'Physics')}
              <div style={stageStyle}>
                <FuseButton
                  label="Archive Stale Leads"
                  undoLabel="Undo Archive"
                  doneLabel="Cohort Archived"
                  color={palette.ink}
                  background={palette.chipBg}
                  fuseColor={palette.amber}
                  undoWindow={2600}
                  onCommit={() => setFuseResult('Archived after fuse')}
                  onUndo={() => setFuseResult('Cancelled safely via Undo')}
                />
                <span style={{ fontSize: '0.73rem', color: palette.muted }}>{fuseResult}</span>
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="SlideCommit" style={cardSurfaceStyle}>
              {renderCardHeader(28, 'SlideCommit', 'Slide thumb across track to claim free trial interviews.', 'Physics')}
              <div style={stageStyle}>
                <SlideCommit
                  width={isMobile ? 250 : 276}
                  label="Slide to Claim 10 Free"
                  doneLabel="Trial Activated!"
                  trackColor={palette.trackBg}
                  handleColor={palette.accent}
                  successColor={palette.success}
                  dangerColor={palette.danger}
                />
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="SlingButton" style={cardSurfaceStyle}>
              {renderCardHeader(29, 'SlingButton', 'Pull back and release slingshot to dispatch invite.', 'Physics')}
              <div style={stageStyle}>
                <div style={{ width: '64px', height: '64px', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <SlingButton
                    padColor={palette.accent}
                    iconColor="#ffffff"
                    accentColor={palette.amber}
                    wellColor={palette.trackBg}
                    bandColor={palette.muted}
                    onSend={() => setSlingCount((c) => c + 1)}
                  />
                </div>
                <span style={{ fontSize: '0.74rem', color: palette.muted }}>
                  Invites Launched: <strong style={{ color: palette.ink }}>{slingCount}</strong>
                </span>
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="TearTicket" style={cardSurfaceStyle}>
              {renderCardHeader(30, 'TearTicket', 'Drag right stub to tear perforated 10-Free-Rounds voucher.', 'Physics')}
              <div style={stageStyle}>
                <TearTicket
                  width={isMobile ? 268 : 304}
                  height={98}
                  stubSize={78}
                  torn={ticketTorn}
                  onTear={() => setTicketTorn(true)}
                  background={palette.chipBg}
                  stubBackground={palette.accent}
                  color={palette.ink}
                  border
                  borderColor={palette.border}
                  stub={
                    <div
                      style={{
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#ffffff',
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        letterSpacing: '0.08em',
                      }}
                    >
                      <span>TEAR</span>
                      <span>10 FREE</span>
                    </div>
                  }
                >
                  <div style={{ padding: '0.7rem 0.9rem' }}>
                    <div style={{ fontSize: '0.68rem', color: palette.accent, fontWeight: 700 }}>
                      ROUNDONE PASS
                    </div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 800 }}>
                      {ticketTorn ? 'CLAIMED · FREE10' : '10 AI Screenings'}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: palette.muted }}>No card required</div>
                  </div>
                </TearTicket>
                {ticketTorn && (
                  <button type="button" onClick={() => setTicketTorn(false)} style={miniBtnStyle}>
                    Reset Voucher
                  </button>
                )}
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="FolderFloat" style={cardSurfaceStyle}>
              {renderCardHeader(31, 'FolderFloat', 'Matter.js physics folder floating candidate dossier docs.', 'Physics')}
              <div style={{ ...stageStyle, minHeight: '190px', paddingTop: '2.5rem' }}>
                <FolderFloat
                  label="Candidate #419"
                  sublabel={`Selected: ${folderPicked}`}
                  trigger="click"
                  width={186}
                  height={118}
                  folderColor={palette.subBg}
                  frontColor={palette.accent}
                  paperColor={palette.paper}
                  itemColor={palette.surface}
                  itemTextColor={palette.ink}
                  labelColor="#ffffff"
                  onSelect={(val) => setFolderPicked(val)}
                  items={[
                    { label: 'Scorecard.pdf', value: 'Scorecard.pdf' },
                    { label: 'Transcript.md', value: 'Transcript.md' },
                    { label: 'Solution.py', value: 'Solution.py' },
                  ]}
                />
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="PaperCrumple" style={cardSurfaceStyle}>
              {renderCardHeader(32, 'PaperCrumple', 'Three.js interactive 3D dossier sheet you can crumple.', 'Physics')}
              <div style={stageStyle}>
                <PaperCrumple
                  src="/img/mpl-editorial-feature.jpg"
                  alt="Interactive RoundOne Candidate Scorecard"
                  width={isMobile ? 220 : 250}
                  height={155}
                  sceneHeight={200}
                  paperColor={palette.paper}
                />
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="Shredder" style={cardSurfaceStyle}>
              {renderCardHeader(33, 'Shredder', 'Pull expired PII tokens down into the GDPR compliance shredder.', 'Physics')}
              <div style={stageStyle}>
                <Shredder
                  key={shredderKey}
                  items={shredderItems}
                  width={isMobile ? 256 : 292}
                  height={250}
                  fallHeight={84}
                  slitColor={palette.accent}
                  color={palette.ink}
                  loopAfterDelete
                  onShred={(item) =>
                    setShredderItems((prev) => prev.filter((it) => it.id !== item.id))
                  }
                  renderItem={(item) => (
                    <div
                      style={{
                        padding: '0.52rem 0.72rem',
                        borderRadius: '10px',
                        background: palette.chipBg,
                        border: `1px solid ${palette.border}`,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.65rem',
                        fontSize: '0.75rem',
                      }}
                    >
                      <strong style={{ fontFamily: 'var(--mpl-mono)' }}>{item.label}</strong>
                      <span style={{ color: palette.muted, fontSize: '0.68rem' }}>{item.scope}</span>
                    </div>
                  )}
                />
                {shredderItems.length === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setShredderItems(INITIAL_SHREDDER_ITEMS);
                      setShredderKey((k) => k + 1);
                    }}
                    style={miniBtnStyle}
                  >
                    Reload Demo Tokens
                  </button>
                )}
              </div>
            </article>

            <article className="micro-showcase-card" data-micro-card="DodgeField" style={cardSurfaceStyle}>
              {renderCardHeader(34, 'DodgeField', 'Anti-shortcut UX guard button dodging unverified clicks.', 'Physics')}
              <div style={{ ...stageStyle, width: '100%' }}>
                <DodgeField
                  fieldHeight={110}
                  reach={75}
                  patience={4}
                  inkColor={palette.accent}
                  contrastColor="#ffffff"
                  taunts={['Run rubric first!', 'Nice try!', 'Verify code diffs!', 'Almost got it...']}
                  onDodge={(n) => setDodgeStatus(`Dodged ${n}x — structured review enforced`)}
                  onCatch={() => setDodgeStatus('Override unlocked cleanly!')}
                >
                  <button
                    type="button"
                    style={{
                      padding: '0.52rem 0.95rem',
                      borderRadius: '999px',
                      background: palette.accent,
                      color: '#ffffff',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      border: 'none',
                      cursor: 'pointer',
                    }}
                  >
                    Skip Rubric Review
                  </button>
                </DodgeField>
                <span style={{ fontSize: '0.73rem', color: palette.muted }}>{dodgeStatus}</span>
              </div>
            </article>
          </>
        )}
      </div>
    </section>
  );
}

export default MicroSuiteSection;
