import { PrivacyFooter } from '@/components/layout/PrivacyLink';
import { AgeGate } from '@/components/auth/AgeGate';
import { AccessHeader } from '@/components/auth/AccessHeader';
import { Assistant } from '@/components/support/Support';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Loader2,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Brand } from '@/components/layout/Brand';
import { MagicBentoGroup, MagicBentoPanel } from '@/components/reactbits/MagicBento';
import { formatSeconds } from './input';
import { Entry } from './Entry';
import { Registration } from './Registration';
import { Consent } from './Consent';
import { Preflight } from './Preflight';
import { StudioFrame } from '@/components/app/interviews/StudioFrame';
import { LiveInterview } from './LiveInterview';
import { Completion } from './Completion';
import { useCandidatePortal } from './useCandidatePortal';
export function CandidatePortalPage() {
  const model = useCandidatePortal();
  const {
    room,
    blocked,
    live,
    session,
    stage,
    warningsCount,
    remainingSeconds,
    stopAiAudio,
    setTtsMuted,
    ttsMuted,
    toggleTheme,
    isDark,
    errorMsg,
    setEntryInput,
    navigate,
  } = model;
  const studio = live && session?.question_mode === 'prompt_studio';

  return (
    <div
      ref={room.room}
      data-stage={live ? 'live' : stage}
      className="fh-interview flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text)] [&:fullscreen]:overflow-y-auto"
    >
      {blocked && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="room-title"
          className="fixed inset-0 z-[100] grid place-items-center overflow-auto bg-[var(--bg)] p-5"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-lg">
            <ShieldAlert className="mb-4 text-[var(--status-amber-text)]" />
            <h1 id="room-title" className="font-display text-2xl">
              {room.gate === 'saving' || room.gate === 'offline'
                ? 'Interview ended'
                : room.gate === 'interrupted'
                  ? 'Interruption detected'
                  : 'Return to fullscreen'}
            </h1>
            {room.gate === 'offline' || room.gate === 'saving' ? (
              <>
                <p className="my-4 text-sm">
                  Escape was detected.{' '}
                  {room.gate === 'saving'
                    ? 'Saving your interview status…'
                    : 'Reconnect to save the status.'}
                </p>
                {room.gate === 'offline' && (
                  <button className="r1-btn-primary" onClick={() => void room.recordExit()}>
                    Retry
                  </button>
                )}
              </>
            ) : (
              <>
                <p className="my-4 text-sm">
                  {room.gate === 'interrupted'
                    ? room.warning + ' This is a warning. You have not been disqualified. '
                    : ''}
                  Continue in fullscreen. Pressing Escape to leave ends the interview and
                  disqualifies you. The timer continues.
                </p>
                {room.gate === 'interrupted' && (
                  <label className="mb-4 block text-sm font-medium">
                    What interrupted you? (optional)
                    <select
                      value={room.reportedReason}
                      disabled={room.resuming}
                      onChange={(e) => room.setReportedReason(e.target.value)}
                      className="mt-2 block w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3"
                    >
                      <option value="">Prefer not to say</option>
                      <option value="call">Incoming call</option>
                      <option value="browser">Browser or system interruption</option>
                      <option value="other">Other interruption</option>
                    </select>
                    <span className="mt-2 block text-xs text-[var(--muted)]">
                      The hiring team can see your explanation as a self-reported reason.
                    </span>
                  </label>
                )}
                {room.error && (
                  <p role="alert" className="mb-3 text-sm">
                    {room.error}
                  </p>
                )}
                <button
                  className="r1-btn-primary"
                  disabled={room.resuming}
                  onClick={() => void room.resume()}
                >
                  Resume in fullscreen
                </button>
              </>
            )}
          </div>
        </div>
      )}
      {studio ? (
        <main inert={blocked} className="fixed inset-0 flex overflow-hidden bg-white">
          <StudioFrame
            key={model.resolvedToken}
            mode="candidate"
            token={model.resolvedToken}
            paused={blocked}
            onDone={() => {
              room.leave();
              void model.loadSession(model.resolvedToken);
            }}
          />
        </main>
      ) : (
        <>
          {stage === 'entry' ? (
            <AccessHeader candidate />
          ) : (
            <header
              inert={blocked}
              className="sticky top-0 z-30 border-b backdrop-blur-md"
              style={{ backgroundColor: 'var(--header-bg)', borderColor: 'var(--border)' }}
            >
              <div className="r1-container flex h-16 items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  {!live && (
                    <Link
                      to="/"
                      className="flex shrink-0 items-center gap-2 no-underline"
                      style={{ color: 'var(--text)' }}
                    >
                      <Brand />
                    </Link>
                  )}
                  {session?.job_title || session?.jobTitle ? (
                    <div className="hidden min-w-0 items-center gap-2 border-l border-[var(--border)] pl-3 sm:flex">
                      <span className="truncate text-[14px] font-medium text-[var(--text)]">
                        {session.job_title || session.jobTitle}
                      </span>
                      {(session.company_name || session.companyName) && (
                        <span className="font-mono text-[12px] text-[var(--muted)]">
                          · {session.company_name || session.companyName}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="hidden font-mono text-xs text-[var(--muted)] sm:inline">
                      Your interview
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  {stage === 'in_progress' && (
                    <>
                      <span
                        className="hidden items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[12px] sm:inline-flex"
                        style={{
                          borderColor: 'var(--border)',
                          backgroundColor: 'var(--surface)',
                          color:
                            warningsCount > 0
                              ? 'var(--status-amber-text)'
                              : 'var(--status-green-text)',
                        }}
                      >
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        {warningsCount > 0 ? `${warningsCount} notice` : 'Verified room'}
                      </span>
                      {(session?.show_timer === undefined || Boolean(session?.show_timer)) && (
                        <span
                          className="inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1 font-mono text-[12px] font-semibold"
                          style={{
                            borderColor: 'var(--border)',
                            backgroundColor: 'var(--surface)',
                            color:
                              remainingSeconds < 120 ? 'var(--status-red-text)' : 'var(--text)',
                          }}
                        >
                          {formatSeconds(remainingSeconds)}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          stopAiAudio();
                          setTtsMuted((v) => !v);
                        }}
                        aria-label={
                          ttsMuted ? 'Unmute interviewer voice' : 'Mute interviewer voice'
                        }
                        className="flex h-9 w-9 items-center justify-center rounded-[8px] border transition-colors"
                        style={{
                          borderColor: 'var(--border)',
                          backgroundColor: 'var(--surface)',
                          color: 'var(--muted)',
                        }}
                      >
                        {ttsMuted ? (
                          <VolumeX className="h-4 w-4" />
                        ) : (
                          <Volume2 className="h-4 w-4" />
                        )}
                      </button>
                    </>
                  )}

                  {!live && (
                    <button
                      type="button"
                      onClick={toggleTheme}
                      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                      className="flex h-9 w-9 items-center justify-center rounded-[8px] border transition-colors"
                      style={{
                        borderColor: 'var(--border)',
                        backgroundColor: 'var(--surface)',
                        color: 'var(--muted)',
                      }}
                    >
                      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                    </button>
                  )}
                </div>
              </div>
            </header>
          )}

          <main
            inert={blocked}
            className={
              live ? 'r1-container flex-1 pt-5 pb-20' : 'r1-container flex-1 py-10 md:py-12'
            }
          >
            {!live &&
              (['consent', 'preflight', 'in_progress'] as const).some((item) => item === stage) && (
                <ol aria-label="Interview progress" className="r1-interview-progress">
                  {(
                    [
                      ['consent', 'Consent'],
                      ['preflight', 'Device check'],
                      ['in_progress', 'Interview'],
                    ] as const
                  ).map(([key, label]) => (
                    <li key={key} aria-current={stage === key ? 'step' : undefined}>
                      {label}
                    </li>
                  ))}
                </ol>
              )}
            <MagicBentoGroup className="fh-room-pages" glowColor="31, 135, 95">
              {stage === 'loading' && (
                <MagicBentoPanel
                  className="mx-auto max-w-lg"
                  bodyClassName="flex flex-col items-center gap-3 p-10 text-center"
                  radius={12}
                >
                  <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" />
                  <p className="text-[15px] text-[var(--muted)]">Preparing your interview room…</p>
                </MagicBentoPanel>
              )}

              <Entry model={model} />

              {stage === 'hiring_closed' && (
                <MagicBentoPanel
                  className="mx-auto max-w-lg text-center"
                  bodyClassName="p-8"
                  radius={12}
                >
                  <h1 className="font-display text-[30px] leading-tight">
                    Hiring for this role is closed
                  </h1>
                  <p className="mt-3 text-[15px] text-[var(--muted)]">
                    Thank you for your interest. This interview is no longer accepting responses.
                  </p>
                  <Link className="r1-btn-secondary mt-5" to="/portal/profile">
                    My reports
                  </Link>
                </MagicBentoPanel>
              )}

              {stage === 'error' && (
                <MagicBentoPanel className="mx-auto max-w-lg" bodyClassName="p-8" radius={12}>
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-red-text)]" />
                    <div>
                      <h1 className="font-display text-[30px] leading-tight">
                        Session unavailable
                      </h1>
                      <p className="mt-2 text-[15px] text-[var(--muted)]">{errorMsg}</p>
                      <div className="mt-6 flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setEntryInput('');
                            navigate('/interview');
                          }}
                          className="r1-btn-primary"
                        >
                          Try another invitation
                        </button>
                        <Link to="/" className="r1-btn-secondary no-underline">
                          Back to FlexHire
                        </Link>
                      </div>
                    </div>
                  </div>
                </MagicBentoPanel>
              )}

              {stage === 'age_check' && (
                <AgeGate
                  key={model.resolvedToken}
                  kind="candidate"
                  invitation={model.resolvedToken}
                  onAllowed={() => void model.loadSession(model.resolvedToken)}
                />
              )}
              {stage === 'job_register' && session?.jobId && !model.ageNonce ? (
                <AgeGate
                  key={session.jobId}
                  kind="registration"
                  jobId={session.jobId}
                  onAllowed={(email, nonce) => {
                    model.setRegEmail(email);
                    model.setAgeNonce(nonce);
                  }}
                />
              ) : (
                <Registration model={model} />
              )}

              <Consent model={model} />

              <Preflight model={model} />

              <LiveInterview model={model} />

              <Completion model={model} />
            </MagicBentoGroup>
          </main>
          <PrivacyFooter />
          <Assistant
            key={live ? 'live' : 'candidate'}
            audience={live ? 'Interview' : 'Candidate'}
          />
        </>
      )}
    </div>
  );
}

export default CandidatePortalPage;
