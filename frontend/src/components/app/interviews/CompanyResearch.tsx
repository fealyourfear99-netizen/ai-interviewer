import { useState } from 'react';
import { BookOpen, Check, ChevronDown } from 'lucide-react';
import { apiFetch } from '@/lib/api';

type Plan = {
  passages: string[];
  url: string | null;
  questions: { question: string; skill: string }[];
  origin: string;
  provider?: string;
};
type Research = {
  key: string;
  version: number;
  crawler: boolean;
  pendingUrl?: string;
  studio: boolean;
  source?: { provider?: string; url: string | null; time: number; passages: string[] };
  draft?: Plan;
  active?: Plan;
};

export function CompanyResearch({ id }: { id: string }) {
  const [data, setData] = useState<Research>();
  const [pending, setPending] = useState('');
  const [problem, setProblem] = useState('');
  const [url, setUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [selected, setSelected] = useState<number[]>([]);
  const [brief, setBrief] = useState('');
  const [result, setResult] = useState('');
  const [confirm, setConfirm] = useState(false);
  const endpoint = '/jobs/' + encodeURIComponent(id) + '/research';
  async function run(action: string, extra: Record<string, unknown> = {}) {
    if (pending) return;
    setPending(action);
    setProblem('');
    setConfirm(false);
    try {
      let imported;
      if (action === 'import') {
        try {
          const value = JSON.parse(result);
          imported = Array.isArray(value) ? value[0] : value;
        } catch {
          throw new Error('Paste the JSON output from Recruiter review.');
        }
      }
      const options =
        action === 'load'
          ? {}
          : {
              method: 'POST',
              body: JSON.stringify({
                action,
                key: data?.key,
                version: data?.version,
                selected,
                result: imported,
                ...extra,
              }),
            };
      if (action === 'brief') {
        const output = await apiFetch<{ brief: unknown }>(endpoint, options);
        setBrief(JSON.stringify(output.brief, null, 2));
        return;
      }
      let saved = await apiFetch<Research>(endpoint, options);
      if (
        action === 'source' &&
        extra.url &&
        saved.pendingUrl === new URL(String(extra.url)).href
      ) {
        setData(saved);
        setPending('collect');
        saved = await apiFetch<Research>(endpoint, {
          method: 'POST',
          body: JSON.stringify({ action: 'collect', key: saved.key, version: saved.version }),
        });
      }
      setData(saved);
      setBrief('');
      setResult('');
      if (['load', 'source', 'collect', 'upload', 'clear'].includes(action)) {
        setSelected([]);
        setNotes('');
        setUrl('');
      }
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'Could not load research.');
    } finally {
      setPending('');
    }
  }
  const plan = data?.draft || data?.active;
  return (
    <details
      className="group min-w-0 [overflow-wrap:anywhere] rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5"
      onToggle={(e) => {
        if (e.currentTarget.open && !data) void run('load');
      }}
    >
      <summary className="flex cursor-pointer items-center gap-3 font-semibold">
        <BookOpen size={19} />
        Company research <span className="text-xs font-normal text-[var(--muted)]">Optional</span>
        <ChevronDown className="ml-auto group-open:rotate-180" size={18} />
      </summary>
      <p className="my-3 text-sm">
        Use public company facts to tailor the saved role. Follow-ups use up to two of the six
        questions. Save any role edits first.
      </p>
      {data && (
        <fieldset disabled={!!pending} className="min-w-0 space-y-4 text-sm">
          {data.active && (
            <p className="font-semibold">
              Approved plan active for new interviews.{' '}
              {data.draft ? 'Review the replacement below.' : ''}
            </p>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <label className="block font-medium">
                Public company page
                <input
                  className="mt-2 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3"
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  disabled={!data.crawler}
                  placeholder="https://company.com/about"
                />
              </label>
              {data.crawler ? (
                <>
                  <p>
                    Only use pages you have permission to read. Scrapy Cloud receives only the URL
                    and stores the public page extract. We reuse the result for 24 hours.
                  </p>
                  <button
                    type="button"
                    className="r1-btn-secondary"
                    disabled={!url.trim()}
                    onClick={() => run('source', { url })}
                  >
                    Read one page
                  </button>
                </>
              ) : (
                <p>Cloud reading is off. Import a Scrapy file or paste public notes.</p>
              )}
              <details>
                <summary className="cursor-pointer underline">Import a Scrapy file</summary>
                <p className="my-2">
                  Choose a single-page JSON export. Check the facts before using them. Uploaded
                  files are unverified.
                </p>
                <input
                  className="max-w-full"
                  type="file"
                  accept=".json,application/json"
                  aria-label="Scrapy JSON export"
                  onChange={async (e) => {
                    const file = e.currentTarget.files?.[0];
                    e.currentTarget.value = '';
                    if (!file) return;
                    try {
                      if (file.size > 160000) throw Error();
                      const rows = JSON.parse(await file.text());
                      if (
                        !Array.isArray(rows) ||
                        rows.length !== 1 ||
                        typeof rows[0]?.text !== 'string' ||
                        typeof rows[0]?.url !== 'string'
                      )
                        throw Error();
                      await run('upload', { url: rows[0].url, notes: rows[0].text });
                    } catch {
                      setProblem(
                        'Choose one Scrapy JSON export with a URL and text, up to 160 KB.',
                      );
                    }
                  }}
                />
              </details>
            </div>
            <div className="space-y-2">
              <label className="block font-medium">
                Public company notes
                <textarea
                  className="mt-2 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3"
                  rows={3}
                  maxLength={6000}
                  placeholder="What does your team build? Leave out personal details and confidential information."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </label>
              <button
                type="button"
                className="r1-btn-secondary"
                disabled={!notes.trim()}
                onClick={() => run('source', { notes })}
              >
                Review notes
              </button>
            </div>
          </div>
          {data.pendingUrl && (
            <div className="space-y-2">
              <p>
                Checking {data.pendingUrl}. Your previous research stays in place until the page is
                ready.
              </p>
              <button type="button" className="r1-btn-secondary" onClick={() => run('collect')}>
                Check result
              </button>
              <button type="button" className="ml-3 underline" onClick={() => run('dismiss')}>
                Dismiss
              </button>
            </div>
          )}
          {data.source && (
            <>
              <h3 className="font-semibold">
                Choose up to 12 facts ·{' '}
                {data.source.provider === 'scrapy-import'
                  ? 'Unverified file · '
                  : data.source.provider === 'scrapy-cloud'
                    ? 'Scrapy Cloud · '
                    : ''}
                {data.source.url || 'Your notes'} ·{' '}
                {new Date(data.source.time).toLocaleDateString()}
              </h3>
              <div className="max-h-60 space-y-2 overflow-auto">
                {data.source.passages.map((text, i) => (
                  <label key={i} className="flex items-start gap-2 [overflow-wrap:anywhere]">
                    <input
                      type="checkbox"
                      className="mt-1 shrink-0"
                      checked={selected.includes(i)}
                      disabled={selected.length >= 12 && !selected.includes(i)}
                      onChange={(e) => {
                        setBrief('');
                        setSelected(
                          e.target.checked ? [...selected, i] : selected.filter((j) => j !== i),
                        );
                      }}
                    />
                    {text}
                  </label>
                ))}
              </div>
              <p>
                The selected facts and saved role guide the draft. Check the questions before
                approving. Candidates never see your notes directly.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="r1-btn-primary"
                  disabled={!selected.length}
                  onClick={() => run('gemini')}
                >
                  Draft with Gemini
                </button>
                {data.studio && (
                  <button
                    type="button"
                    className="r1-btn-secondary"
                    disabled={!selected.length}
                    onClick={() => run('studio')}
                  >
                    Draft with n8n
                  </button>
                )}
              </div>
              <details className="space-y-2">
                <summary className="cursor-pointer font-medium">
                  Use n8n Question Studio manually
                </summary>
                <p>
                  Copy the brief into Question Studio’s example, run the workflow and paste the
                  Recruiter review output below. Only ready reviews are accepted.
                </p>
                <button
                  type="button"
                  className="r1-btn-secondary"
                  disabled={!selected.length}
                  onClick={() => run('brief')}
                >
                  Show n8n brief
                </button>
                {brief && (
                  <textarea
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3"
                    readOnly
                    aria-label="n8n brief"
                    rows={6}
                    onFocus={(e) => e.target.select()}
                    value={brief}
                  />
                )}
                <textarea
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3"
                  rows={3}
                  aria-label="n8n review JSON"
                  placeholder="Paste Recruiter review JSON"
                  value={result}
                  onChange={(e) => setResult(e.target.value)}
                />
                <button
                  type="button"
                  className="r1-btn-secondary"
                  disabled={!selected.length || !result}
                  onClick={() => run('import')}
                >
                  Import six questions
                </button>
              </details>
            </>
          )}
          {plan && (
            <div className="space-y-3 border-t pt-4">
              <h3 className="font-semibold">
                {data.draft ? 'Review draft' : 'Approved questions'} ·{' '}
                {plan.origin === 'gemini'
                  ? 'Gemini'
                  : plan.origin === 'import'
                    ? 'Manual import'
                    : 'n8n'}
              </h3>
              <details>
                <summary className="cursor-pointer">Facts used for this plan</summary>
                {plan.passages.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </details>
              <ol className="list-decimal space-y-2 pl-5">
                {plan.questions.map((q) => (
                  <li key={q.question}>
                    <strong>{q.skill}</strong> · {q.question}
                  </li>
                ))}
              </ol>
              {data.draft && (
                <button type="button" className="r1-btn-primary" onClick={() => run('approve')}>
                  <Check size={16} /> Approve for new interviews
                </button>
              )}
            </div>
          )}
          {data.source &&
            (confirm ? (
              <div className="flex flex-wrap items-center gap-2">
                Remove research and return new interviews to standard questions?
                <button type="button" className="r1-btn-secondary" onClick={() => run('clear')}>
                  Confirm removal
                </button>
                <button type="button" onClick={() => setConfirm(false)}>
                  Cancel
                </button>
              </div>
            ) : (
              <button type="button" className="underline" onClick={() => setConfirm(true)}>
                Remove research
              </button>
            ))}
        </fieldset>
      )}
      <p role="status">
        {pending
          ? pending === 'collect'
            ? 'Checking Scrapy Cloud… You can reopen this role to check the result.'
            : pending === 'source'
              ? 'Reading source…'
              : pending === 'gemini' || pending === 'studio'
                ? 'Preparing six questions…'
                : 'Updating research…'
          : ''}
      </p>
      {problem && (
        <p role="alert">
          {problem}{' '}
          <button type="button" className="underline" onClick={() => run('load')}>
            Reload research
          </button>
        </p>
      )}
    </details>
  );
}
