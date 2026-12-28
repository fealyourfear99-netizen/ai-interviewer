import { apiFetch } from '@/lib/api';
import { StudioReview } from './StudioReview';
import { useState, useEffect } from 'react';
import type { RoleWizardModel } from './useRoleWizard';
import { makeBrief, matchingExamples, parsePlan } from './architect';

export function ArchitectPanel({ model }: { model: RoleWizardModel }) {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    apiFetch<{ enabled: boolean }>('/api/questions/studio')
      .then((r) => setEnabled(r.enabled === true))
      .catch(() => setEnabled(false));
  }, []);
  const [company, setCompany] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [raw, setRaw] = useState('');
  const [message, setMessage] = useState('');
  const examples = matchingExamples(model.orgCustomQs, model.skills);
  const brief = makeBrief(
    model,
    company,
    examples.filter((q) => selected.includes(q.id)),
  );
  const existing = model.fixedQuestions.length;
  let plan: string[] = [];
  let error = '';
  if (raw.trim()) {
    try {
      plan = parsePlan(raw);
    } catch (e) {
      error = (e as Error).message;
    }
  }
  const field =
    'mt-1 block w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2 text-sm text-[var(--text)]';
  return (
    <details className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 text-sm">
      <summary className="cursor-pointer font-semibold text-[var(--accent)]">
        Use Interview Architect in n8n
      </summary>
      <div className="mt-3 grid min-w-0 gap-3">
        <p>
          Only share job details and examples you have permission to use. Remove personal or
          confidential information first.
        </p>
        <label>
          Company context
          <textarea
            rows={2}
            className={field}
            placeholder="e.g. A courier service tracking parcel deliveries"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
          />
        </label>
        {examples.length > 0 && (
          <fieldset className="grid min-w-0 gap-2">
            <legend className="mb-2">
              Approve up to four examples from your workspace for this brief
            </legend>
            {examples.map((q) => (
              <label key={q.id} className="flex items-start gap-2 break-words">
                <input
                  type="checkbox"
                  checked={selected.includes(q.id)}
                  disabled={selected.length >= 4 && !selected.includes(q.id)}
                  onChange={(e) =>
                    setSelected(
                      e.target.checked ? [...selected, q.id] : selected.filter((id) => id !== q.id),
                    )
                  }
                />
                <span className="min-w-0">
                  {q.skill} · {q.question}
                </span>
              </label>
            ))}
          </fieldset>
        )}
        <label>
          Review the brief
          <textarea className={field} readOnly rows={5} value={brief} />
        </label>
        {enabled && (
          <StudioReview
            key={brief}
            brief={brief}
            exampleIds={examples.filter((q) => selected.includes(q.id)).map((q) => q.id)}
            onUse={model.importArchitectPlan}
          />
        )}
        <p className="font-semibold">Manual import · Start a new n8n agent session for each role</p>
        <div>
          <button
            type="button"
            className="rounded-lg border border-[var(--border)] px-3 py-2 font-medium"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(brief);
                setMessage('Brief copied. Paste it into Interview Architect.');
              } catch {
                setMessage('Select the brief above and copy it manually.');
              }
            }}
          >
            Copy brief
          </button>{' '}
          <span role="status">{message}</span>
        </div>
        <p>Review the draft in n8n. Send “Approve” when ready, then use Copy on the final reply.</p>
        <label>
          Approved JSON from n8n
          <textarea
            value={raw}
            rows={3}
            className={field}
            onChange={(e) => setRaw(e.target.value)}
            spellCheck={false}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        {plan.length > 0 && (
          <>
            <ol className="list-decimal space-y-2 break-words pl-5">
              {plan.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ol>
            <p>
              Check that these questions match the role and contain no private notes. Coding tasks
              stay unchanged.
            </p>
            <button
              type="button"
              className="rounded-lg bg-[var(--accent)] px-3 py-2 font-semibold text-[var(--button-ink)]"
              onClick={() => model.importArchitectPlan(plan)}
            >
              {existing
                ? 'Replace ' +
                  existing +
                  ' spoken ' +
                  (existing === 1 ? 'question' : 'questions') +
                  ' with 6'
                : 'Use these 6 questions'}
            </button>
          </>
        )}
      </div>
    </details>
  );
}
