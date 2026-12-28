import { QuestionCount } from '@/components/shared/QuestionCount';
import { Eye } from 'lucide-react';
import type { RoleWizardModel } from './useRoleWizard';
export function Launch({ model }: { model: RoleWizardModel }) {
  const {
    maxQuestions,
    setMaxQuestions,
    maxMinutes,
    showTimer,
    title,
    category,
    purpose,
    experienceRequired,
    skills,
    dsaEnabled,
    selectedProblemIds,
    dsaMode,
    dsaTimeLimit,
    runPreview,
    loadingPreview,
    previewQs,
    fixedQuestions,
  } = model;
  const preview: typeof previewQs = fixedQuestions.length
    ? fixedQuestions.map((q) => ({ question: q.text, skill: q.sourceLabel }))
    : previewQs;
  return (
    <>
      <div className="space-y-5">
        {!model.editingJob && (
          <label className="flex items-start gap-2 text-sm">
            <input
              className="mt-1"
              type="checkbox"
              checked={model.startPaused}
              onChange={(e) => model.setStartPaused(e.target.checked)}
            />
            <span>
              <strong>Save with hiring paused</strong>
              <span className="block text-[var(--muted)]">
                Keep this role off the careers page and block new interviews until you resume
                hiring.
              </span>
            </span>
          </label>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <QuestionCount value={maxQuestions} onChange={setMaxQuestions} />
          </div>
          <div>
            <label className="block font-mono text-xs text-[var(--muted)]">Duration</label>
            <div className="mt-1 flex h-[40px] items-center rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-[13px]">
              {maxMinutes} mins · {showTimer ? 'Timed' : 'Untimed'}
            </div>
          </div>
        </div>

        <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-4 text-[13px]">
          <p className="font-mono text-xs text-[var(--accent)]">Summary</p>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <span className="text-[var(--muted)]">Role:</span>{' '}
              <strong>{title || 'Untitled role'}</strong>
            </div>
            <div>
              <span className="text-[var(--muted)]">Category:</span> <strong>{category}</strong>
            </div>
            <div>
              <span className="text-[var(--muted)]">Purpose:</span> <strong>{purpose}</strong>
            </div>
            <div>
              <span className="text-[var(--muted)]">Experience:</span>{' '}
              <strong>{experienceRequired}</strong>
            </div>
            <div className="sm:col-span-2">
              <span className="text-[var(--muted)]">Skills:</span>{' '}
              {skills || 'Auto-detected from JD'}
            </div>
            <div className="sm:col-span-2">
              <span className="text-[var(--muted)]">Coding tasks:</span>{' '}
              {dsaEnabled && selectedProblemIds.length > 0
                ? `${selectedProblemIds.join(', ')} (${dsaMode}, ${dsaTimeLimit}ms)`
                : 'Voice-only screening'}
            </div>
          </div>
        </div>

        <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs text-[var(--muted)]">
              {fixedQuestions.length ? 'Selected spoken questions' : 'AI Planned Questions Preview'}
            </span>
            {!fixedQuestions.length && (
              <button
                type="button"
                onClick={runPreview}
                disabled={loadingPreview}
                className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono text-xs"
              >
                <Eye className="h-3 w-3" />
                {loadingPreview ? 'Generating...' : 'Refresh Preview'}
              </button>
            )}
          </div>
          <div className="mt-2.5 space-y-2 text-[13px]">
            {preview.slice(0, maxQuestions).map((q, i) => (
              <div
                key={i}
                className="rounded border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
              >
                <span className="font-mono text-xs text-[var(--accent)]">
                  Q{i + 1} · {q.skill || q.type || 'Core'}:
                </span>{' '}
                {q.question || q.text}
              </div>
            ))}
            {preview.length === 0 && !loadingPreview && (
              <p className="text-[12px] text-[var(--muted)]">
                Click Refresh Preview to inspect planned questions for this role.
              </p>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
