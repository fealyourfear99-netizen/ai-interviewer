import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { BriefcaseBusiness, ChevronDown, Mail, UserRound } from 'lucide-react';
import { Brand } from '@/components/layout/Brand';
import { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import { apiFetch, ApiError } from '@/lib/api';
import { useDocumentHead } from '@/lib/seo';

import { CandidateScorecard, type FinalReport } from '@/components/CandidateScorecard';

type Outcome = 'selected' | 'borderline' | 'rejected';
const outcomeLabels: Record<Outcome, string> = {
  selected: 'Selected', borderline: 'Under consideration', rejected: 'Not selected',
};
type Interview = {
  id: string; state: string; started_at: string | null; ended_at: string | null;
  title: string; company: string; outcome: Outcome | null; feedback: string | null;
  published_at: string | null; ai_score: number | null; scorecard: FinalReport | null;
};
interface Profile {
  profile: {name: string; email: string; phone: string};
  interviews: Interview[];
}
const sessionKey = 'roundone_candidate_profile';
const finished = (i: Interview) => ['completed', 'report_ready', 'disqualified'].includes(i.state);
const date = (value: string) => new Date(value).toLocaleDateString(undefined, {year: 'numeric', month: 'short', day: 'numeric'});

export function CandidateProfilePage() {
  useDocumentHead({title: 'My interview profile — FlexHire', description: 'Your interview history and feedback from hiring teams.'});
  const [token, setToken] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('session') || sessionStorage.getItem(sessionKey) || '');
  const [data, setData] = useState<Profile | null>(null);
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!token) return;
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname + window.location.search);
    sessionStorage.setItem(sessionKey, token);
    let active = true;
    setError('');
    apiFetch<Profile>('/api/candidate/profile', {skipAuth: true, headers: {Authorization: `Bearer ${token}`}, signal: AbortSignal.timeout(15000)})
      .then(result => { if (active) setData(result); })
      .catch(err => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          sessionStorage.removeItem(sessionKey); setToken(''); setData(null);
        }
        setError(err instanceof Error ? err.message : 'Unable to load your interviews.');
      });
    return () => { active = false; };
  }, [token, refresh]);

  async function sendLink(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError(''); setSentTo('');
    try {
      await apiFetch('/api/candidate/sign-in', {method: 'POST', skipAuth: true, body: JSON.stringify({email}), signal: AbortSignal.timeout(20000)});
      setSentTo(email.trim());
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to send the link.'); }
    finally { setBusy(false); }
  }

  return <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
    <header className="border-b border-[var(--border)] bg-[var(--surface)]">
      <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-5 py-4">
        <Link to="/" aria-label="FlexHire home"><Brand /></Link>
        {token && <button className="r1-btn-secondary" onClick={() => {
          sessionStorage.removeItem(sessionKey); setToken(''); setData(null); setError(''); setSentTo(''); setEmail('');
        }}>Sign out</button>}
      </div>
    </header>
    <main className="mx-auto max-w-4xl px-5 py-10 sm:py-16">
      <h1 className="font-display text-4xl tracking-tight">My interview profile</h1>
      {error && <div className="r1-card my-5 p-4" role="alert">{error} {token && <button className="underline" onClick={() => setRefresh(v => v + 1)}>Retry</button>}</div>}
      {!token ? <section className="mt-7 max-w-lg">
        <MagicBentoPanel bodyClassName="p-6" radius={14}>
          <Mail aria-hidden="true" className="mb-3 text-[var(--accent)]" />
          <h2 className="text-xl font-semibold">Sign in with your invitation email</h2>
          <p className="mt-2 text-sm text-[var(--muted)]">Get a private link to your interview history and reports from hiring teams.</p>
          <form onSubmit={sendLink} className="mt-5 grid gap-3">
            <label className="grid gap-1 text-sm">Email address<input type="email" required autoComplete="email" value={email}
              onChange={e => setEmail(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2" /></label>
            <button className="r1-btn-primary justify-self-start" disabled={busy}>{busy ? 'Sending…' : 'Email me a sign-in link'}</button>
          </form>
          {sentTo && <p role="status" className="mt-4 text-sm">Check {sentTo} for your private link. It expires in 30 minutes.</p>}
        </MagicBentoPanel>
      </section> : !data ? !error && <p role="status" className="mt-5">Loading your interviews…</p> : <>
        <MagicBentoPanel as="section" className="mt-6" bodyClassName="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex min-w-0 items-center gap-3"><UserRound aria-hidden="true" className="shrink-0 text-[var(--accent)]" />
            <div className="min-w-0"><h2 className="text-xl font-semibold">{data.profile.name || 'Candidate'}</h2>
            <p className="break-all text-sm text-[var(--muted)]">{data.profile.email}</p>{data.profile.phone && <p className="text-sm">{data.profile.phone}</p>}</div></div>
          <dl className="flex gap-6"><div><dt className="text-sm text-[var(--muted)]">Interviews taken</dt><dd className="text-2xl">{data.interviews.filter(finished).length}</dd></div>
            <div><dt className="text-sm text-[var(--muted)]">Hiring team reviews</dt><dd className="text-2xl">{data.interviews.filter(i => i.published_at).length}</dd></div></dl>
        </MagicBentoPanel>
        <h2 className="mb-3 mt-9 font-display text-2xl">Interview history</h2>
        {!data.interviews.length && <MagicBentoPanel bodyClassName="p-5">No interviews are linked to this email yet. Check the email address on your invitation.</MagicBentoPanel>}
        <div className="grid gap-3">{data.interviews.map(i => <MagicBentoPanel as="article" key={i.id} bodyClassName="p-5">
          <div className="flex flex-wrap items-start justify-between gap-2"><div>
            <span className="flex items-center gap-1.5 text-sm text-[var(--muted)]"><BriefcaseBusiness size={15} aria-hidden="true" />{i.company}</span>
            <h3 className="mt-1 text-lg font-semibold">{i.title}</h3>
          </div><span className="rounded-full bg-[var(--accent-tint)] px-3 py-1 text-sm">{i.outcome ? outcomeLabels[i.outcome] :
            finished(i) ? 'Awaiting hiring team review' : i.started_at ? 'In progress' : 'Invited'}</span></div>
          {(i.ended_at || i.started_at) && <p className="mt-2 text-sm text-[var(--muted)]">{i.ended_at ? 'Ended' : 'Started'} {date((i.ended_at || i.started_at)!)}</p>}
          {i.scorecard && <details className="mt-4 border-t border-[var(--border)] pt-3">
            <summary className="cursor-pointer font-semibold">View AI interview report</summary>
            <div className="mt-3 space-y-3"><CandidateScorecard report={i.scorecard} /></div>
          </details>}
          {i.published_at && <details className="mt-4 border-t border-[var(--border)] pt-3">
            <summary className="flex cursor-pointer items-center gap-2 font-semibold">Read hiring team decision <ChevronDown size={16} aria-hidden="true" /></summary>
            <p className="mt-4 text-sm text-[var(--muted)]">{i.outcome === 'rejected' ? 'Reason for the decision and feedback' : 'Hiring team feedback'} · {date(i.published_at)}</p>
            <p className="mt-1 whitespace-pre-wrap break-words">{i.feedback}</p>
            {i.ai_score != null && <p className="mt-3 text-sm">AI interview score <strong>{i.ai_score}/100</strong></p>}
          </details>}
        </MagicBentoPanel>)}</div>
      </>}
    </main>
  </div>;
}
