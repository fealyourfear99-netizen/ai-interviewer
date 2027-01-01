import { getStoredToken } from '@/lib/api';
import { suggestions } from '@/lib/devices';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChartNoAxesColumn,
  ArrowRight,
  CreditCard,
  Download,
  Eye,
  Share2,
  Users,
} from 'lucide-react';
import {
  CandidateDossierModal,
  type LoadedDossierPayload,
} from '@/components/app/candidates/CandidateDossierModal';
import { RoleTemplates, templates } from '@/components/shared/RoleTemplates';
import { HiringWorkshop } from '@/components/app/interviews/HiringWorkshop';
import { RoleWizardModal } from '@/components/app/interviews/RoleWizardModal';
import { ShareJobModal } from '@/components/app/interviews/ShareJobModal';
import { RecruiterShell } from '@/components/layout/RecruiterShell';
import { WorkspaceSummary } from '@/components/shared/WorkspaceSummary';
import { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import SwipeRow from '@/components/reactbits/SwipeRow';
import { apiFetch, dashboardRead } from '@/lib/api';
import { useDocumentHead } from '@/lib/seo';
import type { EnrichedInterviewRow, JobRecord } from '@/types/app';

interface DashboardSummary {
  total: number;
  completed: number;
  average: number | null;
  counts: Record<string, number>;
  recent: Pick<
    EnrichedInterviewRow,
    'interview_id' | 'state' | 'candidate_name' | 'job_title' | 'score' | 'category'
  >[];
}

interface UsageResponse {
  totalJobs: number;
  completedInterviews: number;
  stats?: {
    total_interviews?: number;
    total_input_tokens?: number;
    total_output_tokens?: number;
    total_est_cost_inr?: number;
  };
}

interface BillingBalanceResponse {
  creditsRemaining: number;
  plan: string;
  subscriptionExpiresAt?: string | null;
}

const starterRoles = templates.filter((t) =>
  ['Data Analyst', 'UI/UX Designer', 'Sales Executive'].includes(t.title),
);

export function OverviewPage() {
  useDocumentHead({
    title: 'Hiring overview | FlexHire',
    description:
      'Set up a role, invite candidates, and review completed interviews in your hiring workspace.',
  });

  const navigate = useNavigate();
  const [usage, setUsage] = useState<UsageResponse | null>(null);
  const [balance, setBalance] = useState<BillingBalanceResponse | null>(null);
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const total = summary?.total ?? 0;
  const [loading, setLoading] = useState(true);
  const [rolesLoading, setRolesLoading] = useState(true);
  const requestNumber = useRef(0);
  const [rolesError, setRolesError] = useState('');
  const [notice, setNotice] = useState('');

  // Quick interactive modals
  const [wizardOpen, setWizardOpen] = useState(false);
  const [shareJob, setShareJob] = useState<JobRecord | null>(null);
  const [activeDossier, setActiveDossier] = useState<LoadedDossierPayload | null>(null);
  const [sampleBusy, setSampleBusy] = useState(false);

  const readOverview = (fresh: boolean) => {
    const request = ++requestNumber.current;
    setLoading(true);
    setRolesError('');
    dashboardRead<JobRecord[]>('/jobs', fresh)
      .then((rows) => {
        if (request === requestNumber.current) setJobs(rows);
      })
      .catch(() => {
        if (request === requestNumber.current) setRolesError('Your roles could not be loaded.');
      })
      .finally(() => {
        if (request === requestNumber.current) setRolesLoading(false);
      });

    Promise.all([
      dashboardRead<UsageResponse>('/usage', fresh).catch(() => null),
      dashboardRead<BillingBalanceResponse>('/billing/balance', fresh).catch(() => null),
      dashboardRead<DashboardSummary>('/org/responses?view=overview', fresh).catch(() => null),
    ]).then(([usage, balance, responses]) => {
      if (request !== requestNumber.current) return;
      setUsage(usage);
      setBalance(balance);
      setSummary(responses);
      setLoading(false);
    });
  };

  const loadOverview = () => readOverview(true);
  useEffect(() => {
    readOverview(false);
  }, []);

  const outcomes = [
    { key: 'selected', label: 'Selected', color: 'var(--status-green-text)' },
    { key: 'borderline', label: 'Borderline', color: 'var(--status-amber-text)' },
    { key: 'pending', label: 'Pending', color: 'var(--border-strong)' },
    { key: 'rejected', label: 'Rejected', color: 'var(--status-red-text)' },
  ].map((item) => ({ ...item, count: summary?.counts?.[item.key] ?? 0 }));
  const completedCount = usage?.completedInterviews ?? summary?.completed ?? 0;
  const avgScore = summary?.average ?? null;

  const openDossier = async (interviewId: string) => {
    const data = await apiFetch<LoadedDossierPayload>(
      `/interviews/${encodeURIComponent(interviewId)}/report`,
    );
    setActiveDossier(data);
  };

  const handleQuickSampleRole = async () => {
    setSampleBusy(true);
    setNotice('');
    try {
      const created = await apiFetch<{ job?: JobRecord } & JobRecord>('/jobs', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Junior Python / Backend Engineer',
          jd_text:
            'Seeking a junior software engineer proficient in Python, SQL databases, API integration, and Git.',
          skills: 'Python, SQL, REST APIs, Git, Algorithms',
          qualifications: 'B.Tech / B.E in CS / IT or equivalent experience',
          purpose: 'job',
          experience_required: '0-1 Yrs',
          assessment_rules:
            'Camera & Microphone Active\nBrowser Focus & Anti-Tab Switch\nVerified Code Execution',
          leetcode_problem: '1',
          compiler_languages: 'javascript,python,sql',
          level: 'junior',
          max_minutes: 15,
          interview_type: 'coding',
          question_mode: 'ai_adaptive',
          terminal_required: 1,
          resume_required: 1,
        }),
      });
      const job = 'job' in created && created.job ? created.job : created;
      setNotice(`Sample role created: ${job.title}`);
      loadOverview();
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Couldn't add the sample role. Try again.",
      );
    } finally {
      setSampleBusy(false);
    }
  };

  const handleExportSummaryCsv = () => {
    if (jobs.length === 0) return;
    const headers = [
      'Round Title',
      'Level',
      'Type',
      'Duration (min)',
      'Pass Cutoff',
      'Review Cutoff',
      'Total Candidates',
      'Selected',
      'Borderline',
      'Rejected',
      'Pending',
      'Avg Score',
    ];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    let csv = '\uFEFF' + headers.join(',') + '\n';
    for (const job of jobs) {
      const bord =
        job.borderline_candidates ??
        Math.max(
          0,
          (job.completed_candidates || 0) -
            (job.selected_candidates || 0) -
            (job.rejected_candidates || 0),
        );
      const pend =
        job.pending_candidates ??
        Math.max(
          0,
          (job.total_candidates || 0) -
            (job.selected_candidates || 0) -
            bord -
            (job.rejected_candidates || 0),
        );
      csv +=
        [
          job.title,
          job.level || job.experience_required || 'mid',
          job.interview_type || 'technical',
          job.max_minutes || 15,
          job.selected_threshold ?? 70,
          job.borderline_threshold ?? 50,
          job.total_candidates || 0,
          job.selected_candidates || 0,
          bord,
          job.rejected_candidates || 0,
          pend,
          job.avg_score ?? '',
        ]
          .map(esc)
          .join(',') + '\n';
    }
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pipeline_summary_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const firstVisit =
    !loading &&
    !rolesLoading &&
    !rolesError &&
    jobs.length === 0 &&
    total === 0 &&
    !usage?.totalJobs &&
    !completedCount;
  const totalTokens =
    (usage?.stats?.total_input_tokens || 0) + (usage?.stats?.total_output_tokens || 0);

  const handle = getStoredToken();
  const lastPage = handle && suggestions(handle) ? localStorage.getItem('fh.last.' + handle) : null;
  return (
    <RecruiterShell
      title="Hiring overview"
      actions={
        firstVisit && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={sampleBusy}
              onClick={handleQuickSampleRole}
              className="r1-btn-secondary h-[38px] px-3 text-[13px]"
            >
              {sampleBusy ? 'Adding…' : 'Add sample role'}
            </button>
          </div>
        )
      }
    >
      {lastPage && /^\/app\/(interviews|candidates|templates|billing|settings)$/.test(lastPage) && (
        <Link className="mb-3 inline-block text-sm underline" to={lastPage}>
          Continue to {lastPage.split('/').pop()} →
        </Link>
      )}
      <HiringWorkshop
        jobs={jobs}
        loading={rolesLoading}
        error={rolesError}
        onRetry={loadOverview}
        onInvite={setShareJob}
        onCreate={() => setWizardOpen(true)}
      />
      {notice && (
        <div
          role="status"
          className="mb-5 rounded-[12px] px-4 py-2.5 text-sm"
          style={{ color: 'var(--text)', backgroundColor: 'var(--surface)' }}
        >
          {notice}
        </div>
      )}

      {firstVisit ? (
        <section aria-labelledby="starter-heading" className="fh-starter">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 id="starter-heading">Start with a template</h2>
            <Link to="/app/billing" className="r1-btn-secondary">
              <CreditCard size={17} />
              {typeof balance?.creditsRemaining === 'number'
                ? balance.creditsRemaining + ' credits left'
                : 'Billing and credits'}
              <ArrowRight size={15} />
            </Link>
          </div>
          <RoleTemplates
            items={starterRoles}
            columns={3}
            action="View template"
            onChoose={(item) => navigate('/app/templates?role=' + encodeURIComponent(item.title))}
          />
          <Link className="fh-starter-link" to="/app/candidates">
            View candidates <ArrowRight size={16} />
          </Link>
        </section>
      ) : (
        <>
          <WorkspaceSummary
            items={[
              {
                label: 'Credits left',
                value: balance?.creditsRemaining ?? '—',
                detail: (
                  <Link to="/app/billing">
                    {(balance?.plan || 'free_trial').replace(/_/g, ' ')} · Manage billing
                  </Link>
                ),
              },
              {
                label: 'Interview roles',
                value: jobs.length || usage?.totalJobs || 0,
                detail: <Link to="/app/interviews">View interviews</Link>,
              },
              {
                label: 'Completed interviews',
                value: completedCount,
                detail: (
                  <>
                    {total} {total === 1 ? 'response' : 'responses'}
                    {avgScore !== null && ` · Average ${avgScore}/100`}
                  </>
                ),
              },
              {
                label: 'AI usage cost',
                value: (usage?.stats?.total_est_cost_inr ?? 0).toLocaleString('en-IN', {
                  style: 'currency',
                  currency: 'INR',
                }),
                detail: totalTokens.toLocaleString() + ' tokens used',
              },
            ]}
          />

          {/* Candidate Outcome Distribution + Summary CSV */}
          <MagicBentoPanel className="mt-6" bodyClassName="p-5" radius={12}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-sans text-[15px] font-semibold text-[var(--text)]">
                  Candidate outcomes
                </h2>
                <ul className="fh-outcomes">
                  {outcomes.map(({ key, label, count, color }) => (
                    <li key={key}>
                      <i style={{ backgroundColor: color }} />
                      <strong>{count}</strong> {label}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={jobs.length === 0}
                  onClick={handleExportSummaryCsv}
                  className="r1-btn-secondary h-[34px] px-3 text-[12px] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </button>
                <Link
                  to="/app/candidates"
                  className="r1-btn-secondary h-[34px] px-3 text-[12px] no-underline"
                >
                  <Users className="h-3.5 w-3.5" />
                  View candidates
                </Link>
              </div>
            </div>

            {total > 0 && (
              <div className="fh-outcome-track" aria-hidden="true">
                {outcomes.map(({ key, count, color }) => (
                  <i
                    key={key}
                    style={{
                      width: (count / total) * 100 + '%',
                      backgroundColor: color,
                    }}
                  />
                ))}
              </div>
            )}
          </MagicBentoPanel>

          {loading || rolesLoading ? (
            <div className="mt-8 font-mono text-[13px] text-[var(--muted)]">
              Loading interview activity…
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-12">
              {/* Active Interview roles */}
              <MagicBentoPanel as="section" className="xl:col-span-6" radius={12}>
                <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
                  <h2 className="font-sans text-[16px] font-semibold text-[var(--text)]">
                    Recent interview roles
                  </h2>
                  <Link
                    to="/app/interviews"
                    className="inline-flex items-center gap-1 font-mono text-[12px] text-[var(--accent)] no-underline"
                  >
                    View all <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {jobs.length === 0 ? (
                  <div className="p-6 text-[14px] text-[var(--muted)]">
                    No interviews yet.{' '}
                    <button
                      type="button"
                      onClick={() => setWizardOpen(true)}
                      className="text-[var(--accent)] underline"
                    >
                      Set up an interview
                    </button>{' '}
                    or{' '}
                    <Link className="underline" to="/app/templates">
                      browse templates
                    </Link>
                    .
                  </div>
                ) : (
                  <div className="space-y-2 p-3">
                    {jobs.slice(0, 6).map((job) => (
                      <SwipeRow
                        key={job.id}
                        height={66}
                        radius={9}
                        rowColor="var(--bg)"
                        drawerColor="var(--surface-subtle)"
                        actionColor="var(--accent)"
                        label={job.title}
                        actions={[
                          {
                            id: 'results',
                            label: 'Results',
                            dismiss: false,
                            icon: <ChartNoAxesColumn size={16} aria-hidden="true" />,
                            onSelect: () => navigate(`/app/interviews/${job.id}/results`),
                          },
                          ...(job.hiring_closed
                            ? []
                            : [
                                {
                                  id: 'share',
                                  label: 'Share',
                                  color: 'var(--code-surface)',
                                  icon: <Share2 size={16} aria-hidden="true" />,
                                  onSelect: () => setShareJob(job),
                                },
                              ]),
                        ]}
                        className="rounded-[9px] border border-[var(--border)]"
                      >
                        <div className="flex w-full min-w-0 items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <Link
                              to={`/app/interviews/${job.id}`}
                              className="block truncate text-[15px] font-semibold text-[var(--text)] no-underline hover:underline"
                            >
                              {job.title}
                            </Link>
                            <p className="mt-0.5 truncate font-mono text-xs text-[var(--muted)]">
                              {job.category || 'Tech'} · {job.max_minutes ?? 15}m ·{' '}
                              {job.total_candidates ?? 0} candidates
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {job.hiring_closed ? (
                              <span className="text-xs text-[var(--muted)]">Paused</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setShareJob(job)}
                                title="Invite candidates"
                                aria-label={`Share ${job.title}`}
                                className="rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-1.5 text-[var(--muted)] hover:text-[var(--text)]"
                              >
                                <Share2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <Link
                              to={`/app/interviews/${job.id}/results`}
                              className="rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono text-xs text-[var(--text)] no-underline hover:border-[var(--border-strong)]"
                            >
                              Results ({job.completed_candidates ?? 0})
                            </Link>
                          </div>
                        </div>
                      </SwipeRow>
                    ))}
                  </div>
                )}
              </MagicBentoPanel>

              {/* Recent Evaluations */}
              <MagicBentoPanel as="section" className="xl:col-span-6" radius={12}>
                <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
                  <h2 className="font-sans text-[16px] font-semibold text-[var(--text)]">
                    Recent candidate reports
                  </h2>
                  <Link
                    to="/app/candidates"
                    className="inline-flex items-center gap-1 font-mono text-[12px] text-[var(--accent)] no-underline"
                  >
                    View candidates <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {!summary ? (
                  <button className="r1-btn-secondary" onClick={loadOverview}>
                    Retry loading responses
                  </button>
                ) : total === 0 ? (
                  <div className="p-6 text-[14px] text-[var(--muted)]">
                    Open an interview role to invite your first candidate.
                  </div>
                ) : (
                  <div className="space-y-2 p-3">
                    {summary?.recent?.map((row) => (
                      <SwipeRow
                        key={row.interview_id}
                        height={66}
                        radius={9}
                        rowColor="var(--bg)"
                        drawerColor="var(--surface-subtle)"
                        actionColor="var(--accent)"
                        label={row.candidate_name}
                        actions={[
                          {
                            id: 'inspect',
                            label: 'View scorecard',
                            dismiss: false,
                            icon: <Eye size={16} aria-hidden="true" />,
                            onSelect: () => openDossier(row.interview_id),
                          },
                          {
                            id: 'roster',
                            label: 'Roster',
                            color: 'var(--code-surface)',
                            onSelect: () => navigate('/app/candidates'),
                          },
                        ]}
                        className="rounded-[9px] border border-[var(--border)]"
                      >
                        <div className="flex w-full min-w-0 items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[14px] font-semibold text-[var(--text)]">
                              {row.candidate_name}
                            </p>
                            <p className="truncate font-mono text-xs text-[var(--muted)]">
                              {row.job_title || 'Screen'} · {row.state}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {typeof row.score === 'number' && (
                              <span className="font-mono text-[14px] font-semibold text-[var(--text)] tabular-nums">
                                {row.score}/100
                              </span>
                            )}
                            <span
                              className="rounded-full px-2.5 py-0.5 font-mono text-xs uppercase"
                              style={{
                                color:
                                  row.category === 'selected'
                                    ? 'var(--status-green-text)'
                                    : row.category === 'borderline'
                                      ? 'var(--status-amber-text)'
                                      : row.category === 'rejected'
                                        ? 'var(--status-red-text)'
                                        : 'var(--muted)',
                                backgroundColor:
                                  row.category === 'selected'
                                    ? 'var(--status-green-bg)'
                                    : row.category === 'borderline'
                                      ? 'var(--status-amber-bg)'
                                      : row.category === 'rejected'
                                        ? 'var(--status-red-bg)'
                                        : 'var(--surface-subtle)',
                              }}
                            >
                              {row.category}
                            </span>
                            <button
                              type="button"
                              onClick={() => openDossier(row.interview_id)}
                              aria-label={`Inspect ${row.candidate_name}`}
                              className="rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-1.5 text-[var(--muted)] hover:text-[var(--text)]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </SwipeRow>
                    ))}
                  </div>
                )}
              </MagicBentoPanel>
            </div>
          )}
        </>
      )}
      <RoleWizardModal
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        onSaved={() => navigate('/app/interviews')}
      />

      {shareJob && (
        <ShareJobModal
          job={shareJob}
          onClose={() => setShareJob(null)}
          onDispatched={loadOverview}
        />
      )}

      {activeDossier && (
        <CandidateDossierModal
          data={activeDossier}
          onClose={() => setActiveDossier(null)}
          onUpdated={loadOverview}
        />
      )}
    </RecruiterShell>
  );
}
