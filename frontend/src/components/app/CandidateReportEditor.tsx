import { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import { useEffect, useState, type FormEvent } from 'react';
import { apiFetch } from '@/lib/api';

type Outcome = 'selected' | 'borderline' | 'rejected';
interface PublishedReview {
  outcome: Outcome | null;
  feedback: string | null;
  published_at: string | null;
  availableScore: number | null;
  ai_score: number | null;
}
export function CandidateReportEditor({interviewId}: {interviewId: string}) {
  const [outcome, setOutcome] = useState<Outcome | ''>('');
  const [feedback, setFeedback] = useState('');
  const [includeScore, setIncludeScore] = useState(false);
  const [availableScore, setAvailableScore] = useState<number | null>(null);
  const [published, setPublished] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const url = `/api/candidate/reviews/${encodeURIComponent(interviewId)}`;
  useEffect(() => {
    let active = true;
    setReady(false); setError(''); setMessage('');
    apiFetch<PublishedReview>(url, {signal: AbortSignal.timeout(15000)}).then(review => {
      if (!active) return;
      setOutcome(review.outcome || ''); setFeedback(review.feedback || '');
      setAvailableScore(review.availableScore); setIncludeScore(review.ai_score != null);
      setPublished(Boolean(review.published_at)); setReady(true);
    }).catch(err => { if (active) setError(err instanceof Error ? err.message : 'Could not load candidate report.'); });
    return () => { active = false; };
  }, [url, retry]);

  async function publish(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setMessage(''); setError('');
    try {
      await apiFetch(url, {method: 'PUT', body: JSON.stringify({outcome, feedback, includeScore}), signal: AbortSignal.timeout(15000)});
      setPublished(true); setMessage('Published to the candidate’s interview profile.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not publish the report.'); }
    finally { setBusy(false); }
  }
  return <MagicBentoPanel as="section" className="mt-4" bodyClassName="p-5">
    <h3 className="font-display text-xl">Candidate report</h3>
    <p className="mt-1 text-sm text-[var(--muted)]">Publish your hiring decision to the candidate’s profile. Describe the answer that informed your decision and what the candidate can work on next.</p>
    {error && <p role="alert" className="mt-3">{error} {!ready && <button className="underline" onClick={() => setRetry(v => v + 1)}>Retry</button>}</p>}
    {!ready ? !error && <p className="mt-3 text-sm" role="status">Loading report…</p> :
      <form className="mt-4 grid gap-4" onSubmit={publish}>
        <label className="grid gap-1.5 text-sm font-medium">Result
          <select required value={outcome} onChange={e => setOutcome(e.target.value as Outcome)}
            className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2">
            <option value="">Choose a result</option><option value="selected">Selected</option>
            <option value="borderline">Under consideration</option><option value="rejected">Not selected</option>
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-medium">{outcome === 'rejected' ? 'Why was the candidate not selected, and what could they improve?' : 'Feedback for the candidate'}
          <textarea required minLength={10} maxLength={4000} rows={3} value={feedback}
            onChange={e => setFeedback(e.target.value)} placeholder="Describe an answer or skill you observed and a specific next step."
            className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 text-sm" />
        </label>
        {availableScore != null && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeScore}
          onChange={e => setIncludeScore(e.target.checked)} /> Repeat the AI score in this hiring team review ({availableScore}/100)</label>}
        <button disabled={busy} className="r1-btn-primary justify-self-start">{busy ? 'Publishing…' : published ? 'Update published report' : 'Publish to candidate'}</button>
        {message && <p role="status" className="text-sm">{message}</p>}
      </form>}
  </MagicBentoPanel>;
}
