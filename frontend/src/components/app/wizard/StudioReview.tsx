import { useState } from 'react';
import { apiFetch } from '@/lib/api';
import { parsePlan } from './architect';

type Plan = {
  id: string;
  status: 'ready' | 'needs_review';
  score: number;
  breakdown: Record<string, number>;
  attempts: number;
  issues: string[];
  notes: string[];
  questions: {
    question: string;
    skill: string;
    sourceId: string;
    answer: string;
    alternative: string;
    mistake: string;
    anchors: Record<string, string>;
  }[];
};
const endpoint = '/api/questions/studio';
const primary =
  'rounded-lg bg-[var(--accent)] px-3 py-2 font-semibold text-[var(--button-ink)] disabled:opacity-60';
const secondary = 'rounded-lg border border-[var(--border)] px-3 py-2 disabled:opacity-60';
export function StudioReview({
  brief,
  exampleIds,
  onUse,
}: {
  brief: string;
  exampleIds: string[];
  onUse: (questions: string[]) => void;
}) {
  function downloadReview(result: Plan) {
    const { questions, score, breakdown, notes, issues, status, attempts } = result;
    const blob = new Blob(
      [JSON.stringify({ questions, score, breakdown, notes, issues, status, attempts }, null, 2)],
      { type: 'application/json' },
    );
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'flexhire-private-review.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  const [plan, setPlan] = useState<Plan>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function perform(decision?: 'use' | 'revise' | 'reject') {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      if (!decision) {
        const { role, level, skills, duties, companyContext } = JSON.parse(brief);
        const next = await apiFetch<Plan>(endpoint, {
          method: 'POST',
          body: JSON.stringify({ role, level, skills, duties, companyContext, exampleIds }),
        });
        setPlan(next);
      } else if (plan) {
        const spoken =
          decision === 'use'
            ? parsePlan(JSON.stringify({ custom_questions: plan.questions.map((q) => q.question) }))
            : null;
        await apiFetch(endpoint + '/' + plan.id + '/feedback', {
          method: 'POST',
          body: JSON.stringify({ decision }),
        });
        setPlan(undefined);
        if (spoken) onUse(spoken);
        else
          setMessage(
            decision === 'revise'
              ? 'Update your brief, then generate another draft.'
              : 'Draft discarded. Your interview is unchanged.',
          );
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Unable to connect. Try again later.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      aria-label="Question Studio"
      className="grid min-w-0 gap-3 break-words rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3"
    >
      <h3 className="font-semibold">Question Studio · Preview</h3>
      {!plan ? (
        <>
          <p>
            Generate sends this brief to Gemini and GPT via n8n. Each run uses trial credits. Check
            the brief first and keep it open while we review.
          </p>
          <button type="button" className={primary} disabled={busy} onClick={() => perform()}>
            {busy ? 'Writing and reviewing…' : 'Generate and review 6 questions'}
          </button>
        </>
      ) : (
        <>
          <p role="status">
            <strong>{plan.status === 'ready' ? 'Ready for your review' : 'Needs revision'}</strong>{' '}
            · AI estimate {plan.score}/100 · {plan.attempts === 2 ? 'Revised once' : 'First draft'}
          </p>
          <p className="text-xs">
            {Object.entries(plan.breakdown)
              .map(([key, value]) => key + ' ' + value)
              .join(' · ')}
          </p>
          {plan.issues.map((issue, i) => (
            <p key={i} className="font-medium">
              Fix before use — {issue}
            </p>
          ))}
          {plan.notes.length > 0 && (
            <details>
              <summary className="cursor-pointer">Reviewer notes ({plan.notes.length})</summary>
              <ul className="list-disc space-y-1 pl-5">
                {plan.notes.map((note, i) => (
                  <li key={i}>{note}</li>
                ))}
              </ul>
            </details>
          )}
          <ol className="divide-y divide-[var(--border)]">
            {plan.questions.map((q, i) => (
              <li className="space-y-2 py-3" key={i}>
                <p className="text-xs text-[var(--muted)]">
                  {i + 1} / 6 · {q.skill} ·{' '}
                  {q.sourceId === 'original' ? 'Original' : 'Example ' + q.sourceId}
                </p>
                <p className="font-medium">{q.question}</p>
                <details>
                  <summary className="cursor-pointer font-medium text-[var(--accent)]">
                    Private answer guide
                  </summary>
                  <div className="mt-2 grid gap-2">
                    <p>
                      <strong>Example answer</strong> — {q.answer}
                    </p>
                    <p>
                      <strong>Another approach</strong> — {q.alternative}
                    </p>
                    <p>
                      <strong>Common mistake</strong> — {q.mistake}
                    </p>
                    {Object.entries(q.anchors).map(([points, description]) => (
                      <p key={points}>
                        <strong>{points}/4</strong> — {description}
                      </p>
                    ))}
                  </div>
                </details>
              </li>
            ))}
          </ol>
          <p>
            Check each answer for accuracy. Approval replaces the spoken questions only. Guides are
            private. Download a copy now if you need it after this step.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondary} onClick={() => downloadReview(plan)}>
              Download private review
            </button>
            {plan.status === 'ready' && (
              <button
                className={primary}
                type="button"
                disabled={busy}
                onClick={() => perform('use')}
              >
                Approve and use 6 questions
              </button>
            )}
            <button
              className={secondary}
              type="button"
              disabled={busy}
              onClick={() => perform('revise')}
            >
              Revise brief
            </button>
            <button
              className={secondary}
              type="button"
              disabled={busy}
              onClick={() => perform('reject')}
            >
              Discard draft
            </button>
          </div>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
