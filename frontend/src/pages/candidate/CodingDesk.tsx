import { useRef } from 'react';
import { Check, Code2, Play, Save, Terminal } from 'lucide-react';
import { COMPILER_LANGUAGE_OPTIONS } from '@/data/roleCatalog';
import type { CandidatePortalModel } from './useCandidatePortal';

export function CodingDesk({ model }: { model: CandidatePortalModel }) {
  const {
    problems,
    activeProblem: problem,
    activeProbIdx: index,
    codeLang,
    codeText,
    allowedLanguages,
    editCode,
    changeEditor,
    judgeOutput: result,
    judgeBusy,
    draftSaving,
    draftNote,
    handleSaveDraft,
    handleRunCode,
    submissions,
    finishing,
    submittingAnswer,
  } = model;
  const split = model.codingReview || model.session?.interview_type === 'coding_only';
  const lines = useRef<HTMLDivElement>(null);
  const busy = judgeBusy || draftSaving || finishing || submittingAnswer;
  const submitted = submissions[index];
  const unchanged = submitted?.lang === codeLang && submitted.code === codeText;
  const button =
    'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] px-3 text-sm font-semibold disabled:opacity-50 hover:brightness-95';
  return (
    <section
      aria-label="Coding workspace"
      className={
        'min-w-0 self-start overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] ' +
        (split ? 'lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' : '')
      }
    >
      <div className="lg:col-span-2 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
        <strong className="flex items-center gap-2 text-sm">
          <Code2 size={18} />{' '}
          {problem ? 'Problem ' + (index + 1) + ' of ' + problems.length : 'Code editor'}
        </strong>
        {problems.length > 1 && (
          <nav aria-label="Coding problems" className="flex flex-wrap gap-1">
            {problems.map((p, i) => (
              <button
                key={i}
                type="button"
                title={p.title}
                aria-label={'Problem ' + (i + 1) + (submissions[i] ? ', submitted' : '')}
                aria-current={index === i ? 'step' : undefined}
                disabled={busy}
                onClick={() => changeEditor(i, codeLang)}
                className="flex min-h-9 min-w-9 items-center justify-center gap-1 rounded-lg border border-[var(--border)] font-mono text-sm aria-current:bg-[var(--accent)] aria-current:text-[var(--button-ink)]"
              >
                {i + 1}
                {submissions[i] && <Check size={13} />}
              </button>
            ))}
          </nav>
        )}
      </div>
      {problem && (
        <div className="max-h-64 lg:max-h-[60vh] overflow-auto p-4 text-sm leading-relaxed [overflow-wrap:anywhere]">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h2 className="text-xl font-semibold">{problem.title || problem.id}</h2>
            <span className="font-mono text-xs text-[var(--muted)]">{problem.difficulty}</span>
          </div>
          <p className="mt-2 whitespace-pre-wrap">
            {problem.description || problem.problem_statement}
          </p>
          {problem.examples?.map((example, i) => (
            <details key={i} className="mt-3">
              <summary className="cursor-pointer font-semibold">Example {i + 1}</summary>
              <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-[var(--bg)] p-3 text-xs">
                {[
                  'Input  ' +
                    String(
                      typeof example.input === 'string'
                        ? example.input
                        : JSON.stringify(example.input),
                    ),
                  'Output  ' +
                    String(
                      typeof example.output === 'string'
                        ? example.output
                        : JSON.stringify(example.output),
                    ),
                ].join('\n')}
              </pre>
              {example.explanation}
            </details>
          ))}
          {problem.constraints && (
            <details className="mt-3">
              <summary className="cursor-pointer font-semibold">Constraints</summary>
              <p className="whitespace-pre-wrap">{problem.constraints}</p>
            </details>
          )}
        </div>
      )}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[var(--border)] px-4 py-2">
          <select
            aria-label="Programming language"
            disabled={busy}
            value={codeLang}
            onChange={(e) => changeEditor(index, e.target.value)}
            className="max-w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-2 text-sm"
          >
            {COMPILER_LANGUAGE_OPTIONS.filter((l) => allowedLanguages.includes(l.id)).map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className={button}
            disabled={busy || !codeText.trim()}
            onClick={() => void handleSaveDraft()}
          >
            <Save size={15} />
            {draftSaving ? 'Saving…' : 'Save draft'}
          </button>
        </div>
        <div className="flex bg-[var(--code-surface)] font-mono text-[13px] leading-6 text-[var(--code-text)] focus-within:ring-2 focus-within:ring-inset focus-within:ring-[var(--accent)]">
          <div
            aria-hidden
            ref={lines}
            className="h-72 select-none overflow-hidden border-r border-white/10 px-3 py-4 text-right text-[var(--code-muted)]"
          >
            {codeText.split('\n').map((_, i) => (
              <div key={i}>{i + 1}</div>
            ))}
          </div>
          <textarea
            aria-label="Solution code"
            wrap="off"
            maxLength={20000}
            disabled={busy}
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            placeholder="Write your solution here"
            value={codeText}
            onChange={(e) => editCode(e.target.value)}
            onScroll={(e) => {
              if (lines.current) lines.current.scrollTop = e.currentTarget.scrollTop;
            }}
            className="h-72 min-w-0 flex-1 resize-none border-0 bg-transparent p-4 font-mono text-[13px] leading-6 text-inherit outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 p-3">
          <span className="text-xs text-[var(--muted)]" role="status">
            {draftNote || (unchanged ? 'Submitted' : submitted ? 'Changes not submitted' : '')}
          </span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={button}
              disabled={busy || !codeText.trim()}
              onClick={() => void handleRunCode(false)}
            >
              <Play size={14} />
              Run tests
            </button>
            <button
              type="button"
              className={button + ' bg-[var(--accent)] text-[var(--button-ink)]'}
              disabled={busy || !codeText.trim() || unchanged}
              onClick={() => void handleRunCode(true)}
            >
              Submit solution
            </button>
          </div>
        </div>
        <div
          aria-live="polite"
          className="border-t border-[var(--border)] bg-[var(--bg)] p-4 text-sm [overflow-wrap:anywhere]"
        >
          <div className="flex flex-wrap items-center gap-2 font-semibold">
            <Terminal size={16} />
            {judgeBusy ? 'Checking solution…' : result?.title || 'Test results'}
          </div>
          {result?.total != null && result.passed != null && (
            <div className="mt-2 font-mono text-xs">
              {result.passed}/{result.total} tests passed{' '}
              {result.runtime != null && ' · ' + result.runtime + ' ms'}
            </div>
          )}
          {result?.details && (
            <pre className="mt-2 whitespace-pre-wrap text-xs">{result.details}</pre>
          )}
          {!judgeBusy && !result && (
            <p className="mt-1 text-[var(--muted)]">
              Run tests to check your code. Submit to share this solution with the recruiter.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
