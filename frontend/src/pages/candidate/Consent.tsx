import { PrivacyLink, TermsLink } from '@/components/layout/PrivacyLink';
import notice from '../../../../backend/src/interview/notice.json';
import { questionCount } from '@/components/shared/QuestionCount';
import { ArrowRight, FileUp, Loader2 } from 'lucide-react';
import { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import type { CandidatePortalModel } from './useCandidatePortal';
export function Consent({ model }: { model: CandidatePortalModel }) {
  const {
    stage,
    session,
    needsResume,
    fileInputRef,
    handleResumeUpload,
    resumeBusy,
    resumeNote,
    consentChecked,
    setConsentChecked,
    errorMsg,
    consentSubmitting,
    handleConsentContinue,
  } = model;
  return (
    <>
      {stage === 'consent' && (
        <div className="mx-auto max-w-2xl space-y-6">
          <MagicBentoPanel bodyClassName="p-7 sm:p-9" radius={12}>
            <p className="font-mono text-xs text-[var(--muted)]">Instructions and consent</p>
            <h1 className="mt-2 font-display text-[38px] leading-[1.06] tracking-[-0.02em]">
              Before your interview
            </h1>
            <p className="mt-3 text-[15px] leading-[1.6] text-[var(--muted)]">
              {session?.candidate_name && <>{session.candidate_name} · </>}
              {session?.job_title || 'Interview'} ·{' '}
              {session?.interview_type === 'coding_only'
                ? model.problems.length +
                  ' coding ' +
                  (model.problems.length === 1 ? 'problem' : 'problems')
                : questionCount(session?.max_questions) + ' questions'}{' '}
              · Up to {session?.max_minutes || 15} minutes.
            </p>
            <section
              aria-label="How your interview works"
              className="mt-5 divide-y divide-[var(--border)]"
            >
              {notice.items.map((item) => (
                <div key={item.title} className="grid gap-1 py-3 sm:grid-cols-[145px_1fr] sm:gap-3">
                  <h2 className="text-sm font-semibold">{item.title}</h2>
                  <p className="text-sm leading-relaxed text-[var(--muted)]">{item.text}</p>
                </div>
              ))}
            </section>
            <PrivacyLink className="text-sm underline" /> · <TermsLink />
            <p className="mt-3 text-sm">
              Ask the hiring team how long they keep your interview. To request deletion, open
              Privacy &amp; security in My interview reports.
            </p>
            {/* Resume upload */}
            <div className="mt-6 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[14px] font-semibold">
                    {session?.resume_attached
                      ? 'Resume on file'
                      : needsResume
                        ? 'Attach resume (required)'
                        : 'Attach resume'}
                  </p>
                  <p className="text-[13px] text-[var(--muted)]">
                    Upload a PDF, TXT, MD or DOCX file. Your resume helps us ask follow-up questions
                    about your work.
                  </p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.txt,.md,.doc,.docx"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleResumeUpload(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={resumeBusy}
                  onClick={() => fileInputRef.current?.click()}
                  className="r1-btn-secondary h-9 px-3.5 text-[13px]"
                >
                  {resumeBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {resumeBusy
                    ? 'Uploading…'
                    : session?.resume_attached
                      ? 'Replace resume'
                      : 'Upload resume'}
                </button>
              </div>
              {resumeNote && (
                <p className="mt-2.5 font-mono text-[12px] text-[var(--status-green-text)]">
                  {resumeNote}
                </p>
              )}
            </div>
            {/* Consent Checkbox */}
            <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-[10px] border border-[var(--border)] p-4">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-1 size-5 shrink-0 accent-[var(--accent)]"
              />
              <span className="text-[14px] leading-[1.55] text-[var(--muted)]">
                I agree to the device checks, voice transcription if used, AI evaluation and
                fullscreen event logging described above for{' '}
                <strong className="font-medium text-[var(--text)]">
                  {session?.company_name || 'the hiring organization'}
                </strong>
                .
              </span>
            </label>
            {errorMsg && (
              <p className="mt-4 text-[13px] text-[var(--status-red-text)]">{errorMsg}</p>
            )}
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                disabled={!consentChecked || consentSubmitting || needsResume || resumeBusy}
                onClick={handleConsentContinue}
                className="r1-btn-primary disabled:cursor-not-allowed disabled:opacity-50"
              >
                {consentSubmitting ? 'Confirming…' : 'Agree & check devices'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </MagicBentoPanel>
        </div>
      )}
    </>
  );
}
