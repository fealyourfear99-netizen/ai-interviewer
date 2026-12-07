import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChartBarLineIcon, Share08Icon, ViewIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Activity,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  Plus,
  Share2,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  CandidateDossierModal,
  type LoadedDossierPayload,
} from '@/components/app/CandidateDossierModal';
import { RoleWizardModal } from '@/components/app/RoleWizardModal';
import { ShareJobModal } from '@/components/app/ShareJobModal';
import { RecruiterShell } from '@/components/layout/RecruiterShell';
import MagicBento, { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import SwipeRow from '@/components/reactbits/SwipeRow';
import { ROLE_CATEGORIES } from '@/data/roleCatalog';
import { apiFetch } from '@/lib/api';
import { useDocumentHead } from '@/lib/seo';
import type { EnrichedInterviewRow, JobRecord } from '@/types/app';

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

export function OverviewPage() {
  useDocumentHead({
    title: 'Overview — RoundOne AI Workspace',
    description: 'Overview of active role interviews, candidate scores, usage telemetry, and screening credits.',
  });

  const navigate = useNavigate();
  const [usage, setUsage] = useState<UsageResponse | null>(null);
  const [balance, setBalance] = useState<BillingBalanceResponse | null>(null);
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [responses, setResponses] = useState<EnrichedInterviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');

  // Quick interactive modals
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardPreset, setWizardPreset] = useState<{ title: string; category: string } | null>(null);
  const [shareJob, setShareJob] = useState<JobRecord | null>(null);
  const [activeDossier, setActiveDossier] = useState<LoadedDossierPayload | null>(null);
  const [sampleBusy, setSampleBusy] = useState(false);

  const loadOverview = () => {
    setLoading(true);
    Promise.all([
      apiFetch<UsageResponse>('/usage').catch(() => null),
      apiFetch<BillingBalanceResponse>('/billing/balance').catch(() => null),
      apiFetch<JobRecord[]>('/jobs').catch(() => []),
      apiFetch<EnrichedInterviewRow[]>('/org/responses').catch(() => []),
    ])
      .then(([u, b, j, r]) => {
        setUsage(u);
        setBalance(b);
        setJobs(Array.isArray(j) ? j : []);
        setResponses(Array.isArray(r) ? r : []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const selectedCount = responses.filter((r) => r.category === 'selected').length;
  const borderlineCount = responses.filter((r) => r.category === 'borderline').length;
  const rejectedCount = responses.filter((r) => r.category === 'rejected').length;
  const pendingCount = responses.filter((r) => r.category === 'pending').length;
  const completedCount =
    usage?.completedInterviews ??
    responses.filter((r) => r.state === 'completed' || r.state === 'report_ready').length;

  const scoredItems = responses.filter((r) => typeof r.score === 'number');
  const avgScore =
    scoredItems.length > 0
      ? Math.round(scoredItems.reduce((acc, r) => acc + (r.score || 0), 0) / scoredItems.length)
      : null;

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
        Math.max(0, (job.total_candidates || 0) - (job.selected_candidates || 0) - bord - (job.rejected_candidates || 0));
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

  const totalTokens =
    (usage?.stats?.total_input_tokens || 0) + (usage?.stats?.total_output_tokens || 0);

  return (
    <RecruiterShell
      title="Hiring overview"
      subtitle="Track active interviews, remaining credits, and recent scorecards."
      actions={
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={sampleBusy}
            onClick={handleQuickSampleRole}
            className="r1-btn-secondary h-[38px] px-3 text-[13px]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
            {sampleBusy ? 'Adding...' : 'Sample Role'}
          </button>
          <button
            type="button"
            onClick={() => {
              setWizardPreset(null);
              setWizardOpen(true);
            }}
            className="r1-btn-primary h-[38px] px-4 text-[13px]"
          >
            <Plus className="h-4 w-4" />
            New role screen
          </button>
        </div>
      }
    >
      {!loading && jobs.length === 0 && (
        <section className="r1-first-interview" aria-labelledby="first-interview-title">
          <div>
            <h2 id="first-interview-title">Set up your first interview</h2>
            <p>Choose a role template, review its questions, then send a candidate their invitation.</p>
          </div>
          <Link className="r1-btn-secondary" to="/app/templates">Browse templates</Link>
        </section>
      )}
      {notice && (
        <div
          className="mb-5 rounded-[8px] px-4 py-2.5 font-mono text-[12px]"
          style={{ color: 'var(--status-green-text)', backgroundColor: 'var(--status-green-bg)' }}
        >
          {notice}
        </div>
      )}

      {/* Top KPI Ledger */}
      <MagicBento
        columns={4}
        minCellWidth={190}
        rowHeight={152}
        autoHeight
        interactive
        enableTilt
        intro={false}
        textAutoHide={false}
        gap={14}
        radius={14}
        items={[
          {
            id: 'kpi-credits',
            title: 'Remaining Credits',
            content: (
              <div className="flex h-full flex-col justify-between">
                <div className="flex items-center justify-between font-mono text-[11px] uppercase text-[var(--muted)]">
                  <span>Remaining Credits</span>
                  <CreditCard className="h-4 w-4 text-[var(--accent)]" />
                </div>
                <p className="mt-2 font-display text-[38px] leading-none text-[var(--text)] tabular-nums">
                  {typeof balance?.creditsRemaining === 'number' ? balance.creditsRemaining : '—'}
                </p>
                <Link
                  to="/app/billing"
                  className="mt-2 inline-flex items-center gap-1 font-mono text-[12px] text-[var(--muted)] no-underline hover:text-[var(--text)]"
                >
                  {(balance?.plan || 'free_trial').replace(/_/g, ' ')} plan · Manage billing
                </Link>
              </div>
            ),
          },
          {
            id: 'kpi-roles',
            title: 'Role Screens',
            content: (
              <div className="flex h-full flex-col justify-between">
                <div className="flex items-center justify-between font-mono text-[11px] uppercase text-[var(--muted)]">
                  <span>Role Screens</span>
                  <Briefcase className="h-4 w-4 text-[var(--accent)]" />
                </div>
                <p className="mt-2 font-display text-[38px] leading-none text-[var(--text)] tabular-nums">
                  {jobs.length || usage?.totalJobs || 0}
                </p>
                <p className="mt-2 font-mono text-[12px] text-[var(--muted)]">
                  Active &amp; draft blueprints
                </p>
              </div>
            ),
          },
          {
            id: 'kpi-calls',
            title: 'Completed Calls',
            content: (
              <div className="flex h-full flex-col justify-between">
                <div className="flex items-center justify-between font-mono text-[11px] uppercase text-[var(--muted)]">
                  <span>Completed Calls</span>
                  <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" />
                </div>
                <p className="mt-2 font-display text-[38px] leading-none text-[var(--text)] tabular-nums">
                  {completedCount}
                </p>
                <p className="mt-2 font-mono text-[12px] text-[var(--muted)]">
                  Of {responses.length} invited · Avg {avgScore !== null ? `${avgScore}/100` : '—'}
                </p>
              </div>
            ),
          },
          {
            id: 'kpi-spend',
            title: 'AI Usage & Spend',
            content: (
              <div className="flex h-full flex-col justify-between">
                <div className="flex items-center justify-between font-mono text-[11px] uppercase text-[var(--muted)]">
                  <span>AI Usage &amp; Spend</span>
                  <Activity className="h-4 w-4 text-[var(--accent)]" />
                </div>
                <p className="mt-2 font-display text-[38px] leading-none text-[var(--text)] tabular-nums">
                  ₹{(usage?.stats?.total_est_cost_inr || 0).toFixed(2)}
                </p>
                <p className="mt-2 font-mono text-[12px] text-[var(--muted)]">
                  {totalTokens.toLocaleString()} tokens metered
                </p>
              </div>
            ),
          },
        ]}
      />

      {/* Candidate Outcome Distribution + Summary CSV */}
      <MagicBentoPanel className="mt-6" bodyClassName="p-5" radius={12}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-sans text-[15px] font-semibold text-[var(--text)]">
              Hiring Pipeline Funnel
            </h2>
            <p className="mt-0.5 font-mono text-[11px] text-[var(--muted)]">
              {selectedCount} Selected · {borderlineCount} Borderline · {rejectedCount} Rejected ·{' '}
              {pendingCount} Pending
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={jobs.length === 0}
              onClick={handleExportSummaryCsv}
              className="r1-btn-secondary h-[34px] px-3 text-[12px] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export All Rounds CSV
            </button>
            <Link to="/app/candidates" className="r1-btn-secondary h-[34px] px-3 text-[12px] no-underline">
              <Users className="h-3.5 w-3.5" />
              Full Roster
            </Link>
          </div>
        </div>

        {responses.length > 0 && (
          <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg)]">
            {selectedCount > 0 && (
              <div
                style={{
                  width: `${(selectedCount / responses.length) * 100}%`,
                  backgroundColor: 'var(--status-green-text)',
                }}
              />
            )}
            {borderlineCount > 0 && (
              <div
                style={{
                  width: `${(borderlineCount / responses.length) * 100}%`,
                  backgroundColor: 'var(--status-amber-text)',
                }}
              />
            )}
            {pendingCount > 0 && (
              <div
                style={{
                  width: `${(pendingCount / responses.length) * 100}%`,
                  backgroundColor: 'var(--border-strong)',
                }}
              />
            )}
            {rejectedCount > 0 && (
              <div
                style={{
                  width: `${(rejectedCount / responses.length) * 100}%`,
                  backgroundColor: 'var(--status-red-text)',
                }}
              />
            )}
          </div>
        )}
      </MagicBentoPanel>

      {loading ? (
        <div className="mt-8 font-mono text-[13px] text-[var(--muted)]">
          Loading workspace records...
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Active Role Screens */}
          <MagicBentoPanel as="section" className="xl:col-span-6" radius={12}>
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
              <h2 className="font-sans text-[16px] font-semibold text-[var(--text)]">
                Recent Role Screens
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
                No role interviews created yet.{' '}
                <button
                  type="button"
                  onClick={() => setWizardOpen(true)}
                  className="text-[var(--accent)] underline"
                >
                  Launch 7-step setup wizard
                </button>{' '}
                or pick a role below.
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
                        label: 'Merit',
                        dismiss: false,
                        icon: <HugeiconsIcon icon={ChartBarLineIcon} size={18} strokeWidth={2} />,
                        onSelect: () => navigate(`/app/interviews/${job.id}/results`),
                      },
                      {
                        id: 'share',
                        label: 'Share',
                        color: 'var(--code-surface)',
                        icon: <HugeiconsIcon icon={Share08Icon} size={18} strokeWidth={2} />,
                        onSelect: () => setShareJob(job),
                      },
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
                        <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--muted)]">
                          {job.category || 'Tech'} · {job.max_minutes ?? 15}m ·{' '}
                          {job.total_candidates ?? 0} candidates
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShareJob(job)}
                          title="Share link or dispatch"
                          aria-label={`Share ${job.title}`}
                          className="rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-1.5 text-[var(--muted)] hover:text-[var(--text)]"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                        </button>
                        <Link
                          to={`/app/interviews/${job.id}/results`}
                          className="rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono text-[11px] text-[var(--text)] no-underline hover:border-[var(--border-strong)]"
                        >
                          Merit ({job.completed_candidates ?? 0})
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
                Recent Candidate Dossiers
              </h2>
              <Link
                to="/app/candidates"
                className="inline-flex items-center gap-1 font-mono text-[12px] text-[var(--accent)] no-underline"
              >
                Roster <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {responses.length === 0 ? (
              <div className="p-6 text-[14px] text-[var(--muted)]">
                No candidates have been invited yet. Invite candidates inside any role blueprint.
              </div>
            ) : (
              <div className="space-y-2 p-3">
                {responses.slice(0, 6).map((row) => (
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
                        label: 'Dossier',
                        dismiss: false,
                        icon: <HugeiconsIcon icon={ViewIcon} size={18} strokeWidth={2} />,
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
                        <p className="truncate font-mono text-[11px] text-[var(--muted)]">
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
                          className="rounded-full px-2.5 py-0.5 font-mono text-[11px] uppercase"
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

      {/* Quick Launch Role Library */}
      <MagicBentoPanel as="section" className="mt-6" bodyClassName="p-5" radius={12}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-sans text-[16px] font-semibold text-[var(--text)]">
              Instant Role Library (11 Categories · 100+ Roles)
            </h2>
            <p className="mt-0.5 text-[13px] text-[var(--muted)]">
              Click any role to launch the pre-configured interview wizard with skills and rubric.
            </p>
          </div>
          <Link to="/app/interviews" className="font-mono text-[12px] text-[var(--accent)] no-underline">
            Browse all roles
          </Link>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {ROLE_CATEGORIES.slice(0, 6).flatMap((grp) =>
            grp.roles.slice(0, 3).map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => {
                  setWizardPreset({ title: role, category: grp.category });
                  setWizardOpen(true);
                }}
                className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 font-mono text-[11px] text-[var(--text)] hover:border-[var(--accent)]"
              >
                + {role}
              </button>
            )),
          )}
        </div>
      </MagicBentoPanel>

      <RoleWizardModal
        open={wizardOpen}
        initialPreset={wizardPreset}
        onClose={() => setWizardOpen(false)}
        onSaved={(savedJob) => {
          loadOverview();
          navigate(`/app/interviews/${savedJob.id}`);
        }}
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
