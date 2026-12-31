import { PrivacyLink } from '@/components/layout/PrivacyLink';
import { CandidateAccess } from '@/components/candidate/CandidateAccess';
import { ArrowRight } from 'lucide-react';
import type { CandidatePortalModel } from './useCandidatePortal';
export function Entry({ model }: { model: CandidatePortalModel }) {
  const { stage, errorMsg, clearEntryError, handleEntrySubmit, entryInput, setEntryInput } = model;
  return (
    <>
      {stage === 'entry' && (
        <CandidateAccess page="join">
          <p className="mt-3 text-[15px] leading-[1.6] text-[var(--muted)]">
            Open the invitation from your recruiter. You’ll have time to check your device before
            you start.
          </p>
          <form onSubmit={handleEntrySubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="candidate-token-input"
                className="mb-1.5 block text-[13px] font-medium text-[var(--text)]"
              >
                Invitation link or code
              </label>
              <input
                id="candidate-token-input"
                type="text"
                required
                value={entryInput}
                autoCapitalize="none"
                spellCheck={false}
                autoCorrect="off"
                aria-invalid={!!errorMsg}
                aria-describedby={errorMsg ? 'invite-error' : undefined}
                onChange={(e) => {
                  setEntryInput(e.target.value);
                  clearEntryError();
                }}
                placeholder="Paste your invitation here"
                className="h-11 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[15px] text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </div>
            {errorMsg && (
              <p role="alert" id="invite-error" className="text-sm text-[var(--status-red-text)]">
                {errorMsg}
              </p>
            )}
            <button type="submit" className="r1-btn-primary w-full">
              Open interview
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <PrivacyLink />
          </form>

          <p className="mt-5 text-sm text-[var(--muted)]">
            Missing your invitation? Check your spam folder or ask your recruiter for a new link.
          </p>
        </CandidateAccess>
      )}
    </>
  );
}
