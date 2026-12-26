import { Trash2 } from 'lucide-react';
import type { RoleWizardModel } from './useRoleWizard';
export function Review({ model }: { model: RoleWizardModel }) {
  const { selectedQuestions, questionMode, updateFinalQuestionText, removeFinalQuestion } = model;
  if (model.codingOnly)
    return (
      <section className="space-y-3">
        <h3 className="font-semibold">Coding problems ({model.selectedProblemIds.length})</h3>
        {!model.selectedProblemIds.length && <p>Choose at least one problem in step 6.</p>}
        {model.selectedProblemIds.map((id) => (
          <p key={id}>{selectedQuestions.find((q) => q.problemId === id)?.text || id}</p>
        ))}
      </section>
    );
  return (
    <>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] px-4 py-3">
          <div>
            <strong className="block text-[14px]">
              Final Selected Questions ({selectedQuestions.length})
            </strong>
            <span className="text-[12px] text-[var(--muted)]">
              Verify, edit/clarify wording, see which section each question came from, or delete any
              question before launch.
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5 font-mono text-xs">
            <span className="rounded bg-[var(--accent-tint)] px-2 py-0.5 text-[var(--accent)]">
              AI Dynamic: {selectedQuestions.filter((q) => q.source === 'ai_dynamic').length}
            </span>
            <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-500">
              Custom Bank: {selectedQuestions.filter((q) => q.source === 'custom_bank').length}
            </span>
            <span className="rounded bg-amber-500/15 px-2 py-0.5 text-amber-500">
              Top Co.: {selectedQuestions.filter((q) => q.source === 'top_companies').length}
            </span>
            <span className="rounded bg-[var(--accent-tint)] px-2 py-0.5 text-[var(--accent)]">
              LeetCode: {selectedQuestions.filter((q) => q.source === 'leetcode').length}
            </span>
          </div>
        </div>

        {selectedQuestions.length === 0 ? (
          <div className="rounded-[10px] border border-dashed border-[var(--border-strong)] bg-[var(--bg)] p-6 text-center">
            <p className="text-[13px] font-medium text-[var(--text)]">
              No specific questions ticked yet.
            </p>
            <p className="mt-1 text-[12px] text-[var(--muted)]">
              {questionMode === 'ai_adaptive'
                ? 'FlexHire will generate questions from the job description and skills. To choose your own questions, return to step 6.'
                : 'Go back to Step 6 to tick questions from AI Dynamic, Custom Bank, Top Companies, or LeetCode.'}
            </p>
          </div>
        ) : (
          <div className="max-h-[340px] space-y-2.5 overflow-y-auto pr-1">
            {selectedQuestions.map((item, idx) => {
              const badgeClass =
                item.source === 'ai_dynamic'
                  ? 'bg-[var(--accent-tint)] text-[var(--accent)]'
                  : item.source === 'custom_bank'
                    ? 'bg-emerald-500/15 text-emerald-500'
                    : item.source === 'top_companies'
                      ? 'bg-amber-500/15 text-amber-500'
                      : 'bg-[var(--accent-tint)] text-[var(--accent)]';
              return (
                <div
                  key={item.uid}
                  className="flex items-start justify-between gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-3"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[var(--muted)]">
                        Q{idx + 1}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-xs font-semibold ${badgeClass}`}
                      >
                        {item.sourceLabel}
                      </span>
                      {item.meta && (
                        <span className="font-mono text-xs text-[var(--muted)]">· {item.meta}</span>
                      )}
                    </div>
                    {item.source === 'leetcode' ? (
                      <p className="text-[13px] font-medium text-[var(--text)]">{item.text}</p>
                    ) : (
                      <input
                        type="text"
                        value={item.text}
                        onChange={(e) => updateFinalQuestionText(item.uid, e.target.value)}
                        aria-label={`Edit question ${idx + 1}`}
                        className="w-full rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[13px] text-[var(--text)]"
                      />
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFinalQuestion(item.uid)}
                    title="Delete this question"
                    aria-label={`Delete question ${idx + 1}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-[7px] border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 font-mono text-xs font-medium text-red-400 transition hover:bg-red-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
