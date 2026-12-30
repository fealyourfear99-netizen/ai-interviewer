import { PrivacyLink } from '@/components/layout/PrivacyLink';
import { Link } from 'react-router-dom';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import { CandidateScorecard } from '@/components/candidate/CandidateScorecard';
import type { CandidatePortalModel } from './useCandidatePortal';
export function Completion({ model }: { model: CandidatePortalModel }) {
  const {
    stage,
    session,
    turns,
    finalReport,
    errorMsg,
    finishing,
    completeInterviewSession,
    handleFeedbackSubmit,
    fbEmail,
    setFbEmail,
    fbRating,
    setFbRating,
    fbMessage,
    setFbMessage,
    fbStatus,
    fbBusy,
  } = model;
  const pending = stage === 'completed' && !finalReport && (finishing || !!errorMsg);
  return (
    <>
      {(stage === 'completed' || stage === 'disqualified') && (
        <div className="mx-auto max-w-2xl space-y-6">
          <MagicBentoPanel bodyClassName="p-7 sm:p-9" radius={12}>
            <div className="flex items-start gap-3">
              {stage === 'disqualified' || pending ? (
                <ShieldAlert className="mt-1 h-6 w-6 shrink-0 text-[var(--status-red-text)]" />
              ) : (
                <CheckCircle2 className="mt-1 h-6 w-6 shrink-0 text-[var(--status-green-text)]" />
              )}
              <div>
                <p className="font-mono text-xs text-[var(--muted)]">
                  {stage === 'disqualified'
                    ? 'Interview ended'
                    : pending
                      ? 'Submission pending'
                      : 'Interview submitted'}
                </p>
                <h1 className="mt-1.5 font-display text-[38px] leading-[1.06] tracking-[-0.02em]">
                  {stage === 'disqualified'
                    ? 'Interview ended due to integrity alert'
                    : pending
                      ? 'Check your submission'
                      : 'Thank you for your answers'}
                </h1>
                <p className="mt-3 text-[15px] leading-[1.6] text-[var(--muted)]">
                  {stage === 'disqualified'
                    ? session?.disqualified_reason ||
                      'Your session was closed by room integrity rules and flagged for hiring review.'
                    : pending
                      ? 'Keep this page open until your submission is confirmed.'
                      : 'Your hiring team makes the final decision. Find their feedback in My reports when they share it.'}
                </p>
                <Link className="r1-btn-secondary mt-4" to="/portal/profile">
                  My reports
                </Link>
              </div>
            </div>
          </MagicBentoPanel>

          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-[var(--muted)]">
            <strong>{session?.job_title || session?.jobTitle || 'Interview'}</strong>
            {finalReport?.assessment === 'studio' ? (
              <span>Questions in report · {finalReport.questions.length}</span>
            ) : (
              <span>Answers recorded · {turns.filter((t) => t.role === 'candidate').length}</span>
            )}
          </div>

          {stage === 'completed' && (
            <MagicBentoPanel
              as="section"
              bodyClassName="space-y-4 p-6"
              aria-label="Interview report"
            >
              <h2 className="font-display text-2xl">
                {finalReport?.assessment === 'studio' ? 'Interview report' : 'AI interview report'}
              </h2>
              {finalReport ? (
                <>
                  <CandidateScorecard report={finalReport} />
                </>
              ) : (
                <>
                  <p role="status">
                    {errorMsg || 'Request your report to see your score and answers.'}
                  </p>
                  <button
                    className="r1-btn-secondary"
                    disabled={finishing}
                    onClick={() => void completeInterviewSession()}
                  >
                    {finishing ? 'Submitting…' : pending ? 'Retry submission' : 'View final report'}
                  </button>
                </>
              )}
            </MagicBentoPanel>
          )}

          {/* Candidate Experience Feedback */}
          <MagicBentoPanel
            as="form"
            onSubmit={handleFeedbackSubmit}
            bodyClassName="p-6 sm:p-7"
            radius={12}
          >
            <h2 className="font-sans text-[17px] font-semibold">
              How was your screening experience?
            </h2>
            <p className="mt-1 text-[13px] text-[var(--muted)]">
              Your optional feedback goes to FlexHire and has no effect on your score.
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[12px] font-medium">Email</label>
                <input
                  type="email"
                  value={fbEmail}
                  onChange={(e) => setFbEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="h-10 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium">Audio & UX rating</label>
                <select
                  value={fbRating}
                  onChange={(e) => setFbRating(e.target.value)}
                  className="h-10 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
                >
                  <option value="5">5. Smooth session</option>
                  <option value="4">4. Good overall</option>
                  <option value="3">3. Minor issue</option>
                  <option value="2">2. Audio or screen delay</option>
                  <option value="1">1. Could not finish</option>
                </select>
              </div>
            </div>

            <textarea
              rows={3}
              value={fbMessage}
              onChange={(e) => setFbMessage(e.target.value)}
              placeholder="What worked well? What could we improve?"
              className="mt-3 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 text-[14px]"
            />

            {fbStatus && (
              <p
                className="mt-3 text-[13px]"
                style={{
                  color:
                    fbStatus.kind === 'ok' ? 'var(--status-green-text)' : 'var(--status-red-text)',
                }}
              >
                {fbStatus.text}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <PrivacyLink />
              <button type="submit" disabled={fbBusy} className="r1-btn-secondary h-10 text-[14px]">
                {fbBusy ? 'Sending…' : 'Send feedback'}
              </button>
            </div>
          </MagicBentoPanel>
        </div>
      )}
    </>
  );
}
