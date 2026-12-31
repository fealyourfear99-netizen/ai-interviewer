import { registerDevice, deviceRequest } from '@/lib/devices';
import { PrivacyPanel } from '@/components/PrivacyPanel';
import { PrivacyFooter } from '@/components/layout/PrivacyLink';
import { CandidateAccess } from '@/components/candidate/CandidateAccess';
import { CandidateNav } from '@/components/candidate/CandidateNav';
import { AccessHeader } from '@/components/auth/AccessHeader';
import { Assistant } from '@/components/support/Support';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BriefcaseBusiness, ChevronDown, UserRound } from 'lucide-react';
import { Brand } from '@/components/layout/Brand';
import { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import { apiFetch, ApiError } from '@/lib/api';
import { useDocumentHead } from '@/lib/seo';

import { CandidateScorecard, type FinalReport } from '@/components/candidate/CandidateScorecard';

type Outcome = 'selected' | 'borderline' | 'rejected';
const outcomeLabels: Record<Outcome, string> = {
  selected: 'Selected',
  borderline: 'Under consideration',
  rejected: 'Not selected',
};
type Interview = {
  id: string;
  state: string;
  started_at: string | null;
  ended_at: string | null;
  title: string;
  company: string;
  outcome: Outcome | null;
  feedback: string | null;
  published_at: string | null;
  ai_score: number | null;
  scorecard: FinalReport | null;
};
interface Profile {
  profile: { name: string; email: string; phone: string };
  interviews: Interview[];
}
const sessionKey = 'roundone_candidate_profile';
const finished = (i: Interview) => ['completed', 'report_ready', 'disqualified'].includes(i.state);
const date = (value: string) =>
  new Date(value).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

export function CandidateProfilePage() {
  useDocumentHead({
    title: 'My interviews | FlexHire',
    description: 'Your interview history and feedback from hiring teams.',
  });
  const { hash, pathname, search } = useLocation();
  const navigate = useNavigate();
  const linkSession = new URLSearchParams(hash.slice(1)).get('session');
  const [token, setToken] = useState(() => linkSession || localStorage.getItem(sessionKey) || '');
  const [data, setData] = useState<Profile | null>(null);
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [mailUnavailable, setMailUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === sessionKey) {
        setData(null);
        setToken(event.newValue || '');
      }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  // A private email link can also be opened in the already active reports tab.
  useEffect(() => {
    if (!linkSession) return;
    setMailUnavailable(false);
    if (linkSession !== token) {
      setData(null);
      setToken(linkSession);
    }
    navigate({ pathname, search }, { replace: true });
  }, [linkSession, token, navigate, pathname, search]);

  useEffect(() => {
    if (!token) return;
    sessionStorage.removeItem(sessionKey);
    let active = true;
    setError('');
    setRefreshing(true);
    (token.startsWith('fh-candidate-')
      ? Promise.resolve(token)
      : registerDevice('candidate', token, localStorage.getItem('fh.candidateTrust') === 'yes')
    )
      .then((handle) => {
        if (!active) return;
        if (token !== handle) {
          localStorage.setItem(sessionKey, handle);
          setToken(handle);
          return;
        }
        return apiFetch<Profile>('/api/candidate/profile', {
          skipAuth: true,
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(15000),
        });
      })
      .then((result) => {
        if (active && result) setData(result);
      })
      .catch((err) => {
        if (!active) return;
        if (!token.startsWith('fh-candidate-') || (err instanceof ApiError && err.status === 401)) {
          localStorage.removeItem(sessionKey);
          setToken('');
          setSentTo('');
          setData(null);
        }
        setError(err instanceof Error ? err.message : 'Unable to load your interviews.');
      })
      .finally(() => {
        if (active) setRefreshing(false);
      });
    return () => {
      active = false;
    };
  }, [token, refresh]);

  async function sendLink(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSentTo('');
    setMailUnavailable(false);
    try {
      await apiFetch('/api/candidate/sign-in', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ email }),
        signal: AbortSignal.timeout(20000),
      });
      setSentTo(email.trim());
    } catch (err) {
      if (err instanceof ApiError && err.status === 503) {
        setMailUnavailable(true);
        setError(
          'We couldn’t email your reports link. Try again later or contact the hiring team. You don’t need to retake your interview.',
        );
      } else {
        setError(err instanceof Error ? err.message : 'Unable to send the link.');
      }
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <div className="fh-candidate fh-guest min-h-screen">
        <AccessHeader candidate />
        <main className="r1-container">
          <CandidateAccess page="reports">
            {error && (
              <p role="alert" className="mt-4 text-[var(--status-red-text)]">
                {error}
              </p>
            )}
            {error && mailUnavailable && (
              <Link
                to="/interview"
                className="mt-2 inline-flex min-h-11 items-center font-semibold underline"
              >
                Open an interview with your invitation
              </Link>
            )}
            {sentTo ? (
              <div role="status">
                <h2 className="text-xl font-semibold">Check your inbox</h2>
                <p className="my-3 break-words text-sm">
                  Open the private link sent to <strong>{sentTo}</strong> within 30 minutes. Check
                  your spam folder if you can’t find it.
                </p>
                <button type="button" className="r1-btn-secondary" onClick={() => setSentTo('')}>
                  Change email or resend
                </button>
              </div>
            ) : (
              <>
                <p className="mt-3 text-[15px] text-[var(--muted)]">
                  Use your interview email to see your AI report and any feedback the hiring team
                  has shared.
                </p>
                <form onSubmit={sendLink} className="mt-5 grid gap-3">
                  <label className="grid gap-1 text-sm">
                    Email address
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
                    />
                  </label>
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1"
                      defaultChecked={localStorage.getItem('fh.candidateTrust') === 'yes'}
                      onChange={(e) =>
                        localStorage.setItem('fh.candidateTrust', e.target.checked ? 'yes' : 'no')
                      }
                    />
                    Keep my reports available for 7 days on this private device
                  </label>
                  <button className="r1-btn-primary w-full" disabled={busy}>
                    {busy ? 'Sending…' : 'Email me a sign-in link'}
                  </button>
                </form>
              </>
            )}
            <PrivacyFooter />
          </CandidateAccess>
        </main>
        <Assistant audience="Candidate" />
      </div>
    );
  }

  return (
    <div className="fh-candidate min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <header className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-5 py-4">
          <Link to="/" aria-label="FlexHire home">
            <Brand />
          </Link>
          <button
            className="r1-btn-secondary"
            onClick={async () => {
              await deviceRequest(token, 'DELETE').catch(() => {});
              localStorage.removeItem(sessionKey);
              setToken('');
              setData(null);
              setError('');
              setSentTo('');
              setEmail('');
            }}
          >
            Sign out
          </button>
        </div>
      </header>
      <main className="fh-reports mx-auto max-w-4xl px-5 pt-8 pb-24 sm:pt-12">
        <CandidateNav />
        {data && (
          <PrivacyPanel
            token={token}
            profile={data}
            email={data.profile.email}
            candidate
            onExit={() => {
              localStorage.removeItem(sessionKey);
              setData(null);
              setToken('');
            }}
          />
        )}
        <div className="fh-candidate-title">
          <h1 className="font-display text-4xl tracking-tight">My interview reports</h1>
        </div>
        {error && (
          <div className="r1-card my-5 p-4" role="alert">
            {error}{' '}
            <button className="underline" onClick={() => setRefresh((v) => v + 1)}>
              Retry
            </button>
          </div>
        )}
        {!data ? (
          !error && (
            <p role="status" className="mt-5">
              Loading your interviews…
            </p>
          )
        ) : (
          <>
            <MagicBentoPanel
              as="section"
              className="fh-report-owner mt-6"
              bodyClassName="flex flex-wrap items-center justify-between gap-4 p-5"
            >
              <div className="flex min-w-0 items-center gap-3">
                <UserRound aria-hidden="true" className="shrink-0 text-[var(--accent)]" />
                <div className="min-w-0">
                  <h2 className="text-xl font-semibold">{data.profile.name || 'Candidate'}</h2>
                  <p className="break-all text-sm text-[var(--muted)]">{data.profile.email}</p>
                  {data.profile.phone && <p className="text-sm">{data.profile.phone}</p>}
                </div>
              </div>
              <dl className="flex gap-6">
                <div>
                  <dt className="text-sm text-[var(--muted)]">Interviews taken</dt>
                  <dd className="text-2xl">{data.interviews.filter(finished).length}</dd>
                </div>
                <div>
                  <dt className="text-sm text-[var(--muted)]">Hiring team reviews</dt>
                  <dd className="text-2xl">
                    {data.interviews.filter((i) => i.published_at).length}
                  </dd>
                </div>
              </dl>
            </MagicBentoPanel>
            <div className="mb-3 mt-9 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-2xl">Interview history</h2>
              <button
                className="r1-btn-secondary"
                onClick={() => setRefresh((v) => v + 1)}
                disabled={refreshing}
              >
                {refreshing ? 'Checking…' : 'Check for updates'}
              </button>
            </div>
            {!data.interviews.length && (
              <MagicBentoPanel bodyClassName="p-5">
                <h3 className="text-lg font-semibold">No interviews yet</h3>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  Open your invitation link or enter the code from your hiring team. Use the email
                  address on your invitation to see your results here.
                </p>
                <Link to="/interview" className="r1-btn-primary mt-4">
                  Join with a code <span aria-hidden="true">→</span>
                </Link>
              </MagicBentoPanel>
            )}
            <div className="fh-report-list grid gap-4">
              {data.interviews.map((i) => (
                <MagicBentoPanel as="article" key={i.id} bodyClassName="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="flex items-center gap-1.5 text-sm text-[var(--muted)]">
                        <BriefcaseBusiness size={15} aria-hidden="true" />
                        {i.company}
                      </span>
                      <h3 className="mt-1 text-lg font-semibold">{i.title}</h3>
                    </div>
                    <span className="rounded-full bg-[var(--accent-tint)] px-3 py-1 text-sm">
                      {i.outcome
                        ? outcomeLabels[i.outcome]
                        : i.state === 'disqualified'
                          ? 'Disqualified'
                          : finished(i)
                            ? 'Awaiting hiring team review'
                            : i.started_at
                              ? 'In progress'
                              : 'Invited'}
                    </span>
                  </div>
                  {(i.ended_at || i.started_at) && (
                    <p className="mt-2 text-sm text-[var(--muted)]">
                      {i.ended_at ? 'Ended' : 'Started'} {date((i.ended_at || i.started_at)!)}
                    </p>
                  )}
                  {!finished(i) && !i.published_at && (
                    <Link
                      to="/interview"
                      className="mt-3 inline-block text-sm font-semibold text-[var(--accent)] underline"
                    >
                      Use your invitation
                    </Link>
                  )}
                  {i.scorecard && (
                    <details className="fh-assessment mt-4 border-t border-[var(--border)] pt-3">
                      <summary className="cursor-pointer font-semibold">
                        <span>
                          {i.scorecard.assessment === 'studio'
                            ? 'View interview report'
                            : 'View AI report'}
                          {i.scorecard.score != null && <> · {i.scorecard.score}/100</>}
                        </span>
                        <ChevronDown size={16} aria-hidden="true" />
                      </summary>
                      <div className="mt-3 space-y-3">
                        <CandidateScorecard report={i.scorecard} />
                      </div>
                    </details>
                  )}
                  {i.published_at && (
                    <details
                      open={i.outcome === 'rejected'}
                      className="fh-team-decision mt-4 border-t border-[var(--border)] pt-3"
                    >
                      <summary className="flex cursor-pointer items-center gap-2 font-semibold">
                        Hiring team decision <ChevronDown size={16} aria-hidden="true" />
                      </summary>
                      <p className="mt-4 text-sm text-[var(--muted)]">
                        {i.outcome === 'rejected'
                          ? 'Reason for the decision and feedback'
                          : 'Hiring team feedback'}{' '}
                        · {date(i.published_at)}
                      </p>
                      <p className="mt-1 whitespace-pre-wrap break-words">{i.feedback}</p>
                      {!i.scorecard && i.ai_score != null && (
                        <p className="mt-3 text-sm">
                          AI interview score <strong>{i.ai_score}/100</strong>
                        </p>
                      )}
                    </details>
                  )}
                </MagicBentoPanel>
              ))}
            </div>
          </>
        )}
        <Assistant audience="Candidate" />
      </main>
      <PrivacyFooter />
    </div>
  );
}
