import { questionCount } from '@/components/shared/QuestionCount';
import { RoleTemplates, templates } from '@/components/shared/RoleTemplates';
import { ModalDialog } from '@/components/shared/ModalDialog';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  PauseCircle,
  PlayCircle,
  Code2,
  Download,
  Edit3,
  Eye,
  FileText,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Share2,
  Trash2,
} from 'lucide-react';
import { QuestionPreviewModal } from '@/components/app/interviews/QuestionPreviewModal';
import { StudioModal } from '@/components/app/interviews/StudioFrame';
import { RoleWizardModal } from '@/components/app/interviews/RoleWizardModal';
import { ShareJobModal } from '@/components/app/interviews/ShareJobModal';
import { RecruiterShell } from '@/components/layout/RecruiterShell';
import MagicBento, { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import { ROLE_CATEGORIES } from '@/data/roleCatalog';
import { apiFetch, dashboardRead, authorizedDownload } from '@/lib/api';
import { useDocumentHead } from '@/lib/seo';
import type { JobRecord } from '@/types/app';

type StageFilter = 'all' | 'active' | 'scored' | 'blueprints';
type SortOption = 'newest' | 'oldest' | 'title' | 'duration';

export function InterviewsPage() {
  useDocumentHead({
    title: 'Interviews | FlexHire Workspace',
    description:
      'Create an interview role from a template, preview its questions, and invite candidates.',
  });

  const navigate = useNavigate();
  const [loadError, setLoadError] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();

  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [stage, setStage] = useState<StageFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [search, setSearch] = useState('');

  // Modals
  const [wizardOpen, setWizardOpen] = useState(() => searchParams.get('create') === '1');
  const [editingJob, setEditingJob] = useState<JobRecord | null>(null);
  const [presetRole, setPresetRole] = useState<{ title: string; category: string } | null>(null);
  const [shareJob, setShareJob] = useState<JobRecord | null>(null);
  const [reportJob, setReportJob] = useState<JobRecord | null>(null);
  const [previewJob, setPreviewJob] = useState<JobRecord | null>(null);
  const [catalogExpanded, setCatalogExpanded] = useState(true);

  const [closing, setClosing] = useState<JobRecord | null>(null);
  const [savingId, setSavingId] = useState('');
  const [hiringError, setHiringError] = useState('');
  const [hiringNotice, setHiringNotice] = useState('');

  const changeHiring = async (job: JobRecord, closed: boolean) => {
    if (savingId) return;
    setSavingId(job.id);
    setHiringError('');
    setHiringNotice('');
    try {
      const saved = await apiFetch<{ hiring_closed: number }>(
        '/jobs/' + encodeURIComponent(job.id) + '/hiring',
        {
          method: 'PATCH',
          body: JSON.stringify({ closed }),
        },
      );
      setJobs((current) =>
        current.map((item) =>
          item.id === job.id ? { ...item, hiring_closed: saved.hiring_closed } : item,
        ),
      );
      setClosing(null);
      setHiringNotice(
        closed
          ? 'Hiring stopped for ' +
              job.title +
              '. Links are paused. Your template and results are saved.'
          : 'Hiring restarted for ' + job.title + '. The same links are active again.',
      );
    } catch (error) {
      setHiringError(error instanceof Error ? error.message : 'Could not update hiring status.');
    } finally {
      setSavingId('');
    }
  };

  useEffect(() => {
    if (!hiringNotice) return;
    const timer = window.setTimeout(() => setHiringNotice(''), 5500);
    return () => window.clearTimeout(timer);
  }, [hiringNotice]);

  const readJobs = (fresh: boolean) => {
    setLoadError('');
    setLoading(true);
    dashboardRead<JobRecord[]>('/jobs', fresh)
      .then((res) => setJobs(Array.isArray(res) ? res : []))
      .catch((err) =>
        setLoadError(err instanceof Error ? err.message : 'Unable to load data. Please retry.'),
      )
      .finally(() => setLoading(false));
  };

  const loadJobs = () => readJobs(true);
  useEffect(() => {
    readJobs(false);
  }, []);

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = jobs.filter((job) => {
      if (categoryFilter && (job.category || 'Software & Tech') !== categoryFilter) {
        return false;
      }
      if (q) {
        const match =
          job.title.toLowerCase().includes(q) ||
          (job.skills || '').toLowerCase().includes(q) ||
          (job.category || '').toLowerCase().includes(q) ||
          (job.jd_text || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      if (stage === 'active')
        return (job.total_candidates ?? 0) > 0 && (job.pending_candidates ?? 0) > 0;
      if (stage === 'scored') return (job.completed_candidates ?? 0) > 0;
      if (stage === 'blueprints') return (job.total_candidates ?? 0) === 0;
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'oldest') {
        return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
      }
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'duration') return (b.max_minutes || 0) - (a.max_minutes || 0);
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });

    return list;
  }, [jobs, categoryFilter, search, stage, sortBy]);

  const catalogMatches = useMemo(
    () =>
      templates.filter(
        ({ category, title }) =>
          (!categoryFilter || category === categoryFilter) &&
          (title + ' ' + category).toLowerCase().includes(search.trim().toLowerCase()),
      ),
    [categoryFilter, search],
  );

  const handleDelete = async (jobId: string, jobTitle: string) => {
    if (!window.confirm(`Delete "${jobTitle}" and all its candidate sessions and reports?`)) return;
    try {
      await apiFetch(`/jobs/${encodeURIComponent(jobId)}`, { method: 'DELETE' });
      setJobs((prev) => prev.filter((j) => j.id !== jobId));
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleDownloadCsv = async (job: JobRecord) => {
    await authorizedDownload(
      `/jobs/${encodeURIComponent(job.id)}/export.csv`,
      `candidates_${job.title.replace(/[^a-z0-9]/gi, '_')}.csv`,
    );
  };

  return (
    <RecruiterShell
      title="Interviews"
      actions={
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={loadJobs}
            aria-label="Refresh interviews"
            className="r1-btn-secondary h-[38px] px-3 text-[13px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {!jobs.length && !loading && !loadError && (
            <button
              type="button"
              onClick={() => {
                setEditingJob(null);
                setPresetRole({
                  title: 'Junior Python / Backend Engineer',
                  category: 'Software & Tech',
                });
                setWizardOpen(true);
              }}
              className="r1-btn-secondary h-[38px] px-3 text-[13px]"
            >
              Try sample prompt
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setEditingJob(null);
              setPresetRole(null);
              setWizardOpen(true);
            }}
            className="r1-btn-primary h-[38px] px-4 text-[13px]"
          >
            <Plus className="h-4 w-4" />
            Create interview
          </button>
        </div>
      }
    >
      {loadError && (
        <div role="alert">
          {loadError}{' '}
          <button className="r1-btn-secondary" onClick={loadJobs}>
            Retry
          </button>
        </div>
      )}
      {/* Filters & Controls */}
      <div className="fh-role-filters">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'all', label: `All (${jobs.length})` },
              {
                id: 'blueprints',
                label: `No candidates (${jobs.filter((j) => (j.total_candidates ?? 0) === 0).length})`,
              },
              {
                id: 'active',
                label: `Active (${jobs.filter((j) => (j.total_candidates ?? 0) > 0 && (j.pending_candidates ?? 0) > 0).length})`,
              },
              {
                id: 'scored',
                label: `Scored (${jobs.filter((j) => (j.completed_candidates ?? 0) > 0).length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={stage === tab.id}
              onClick={() => setStage(tab.id)}
              className="rounded-[8px] border px-3 py-1.5 font-sans text-[12px]"
              style={{
                backgroundColor: stage === tab.id ? 'var(--accent-tint)' : 'var(--surface)',
                borderColor: stage === tab.id ? 'var(--accent)' : 'var(--border)',
                color: stage === tab.id ? 'var(--text)' : 'var(--muted)',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="h-[38px] rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[12px]"
          >
            <option value="">All industries</option>
            {ROLE_CATEGORIES.map((grp) => (
              <option key={grp.category} value={grp.category}>
                {grp.category}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label="Sort roles"
            className="h-[38px] rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[12px]"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="title">Title A–Z</option>
            <option value="duration">Longest first</option>
          </select>

          <div className="relative w-full sm:w-60">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search roles"
              placeholder="Search roles"
              className="h-[38px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--surface)] pr-3 pl-9 text-[13px]"
            />
          </div>
        </div>
      </div>

      {/* Configured Jobs Grid */}
      {loading ? (
        <p className="mt-8 font-sans text-[13px] text-[var(--muted)]">Loading interview roles…</p>
      ) : loadError && !jobs.length ? null : filteredJobs.length === 0 ? (
        <MagicBentoPanel className="mt-6" bodyClassName="p-8 text-center" radius={12}>
          <p className="text-[15px] text-[var(--muted)]">
            {jobs.length === 0
              ? 'Choose a template or describe your interview in a prompt.'
              : 'No interviews match these filters.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingJob(null);
              setPresetRole(
                search.trim()
                  ? { title: search.trim(), category: categoryFilter || 'Software & Tech' }
                  : null,
              );
              setWizardOpen(true);
            }}
            className="mt-4 r1-btn-primary text-[14px]"
          >
            {search.trim() ? `Create "${search.trim()}"` : 'Start from scratch'}
          </button>
          {jobs.length > 0 && (
            <button
              className="r1-btn-secondary mt-4 mx-2"
              type="button"
              onClick={() => {
                setStage('all');
                setCategoryFilter('');
                setSearch('');
              }}
            >
              Clear filters
            </button>
          )}
        </MagicBentoPanel>
      ) : (
        <MagicBento
          className="mt-6"
          columns={3}
          minCellWidth={270}
          rowHeight={280}
          autoHeight
          interactive
          intro={false}
          textAutoHide={false}
          gap={16}
          radius={14}
          items={filteredJobs.map((job) => {
            const skillList = (job.skills || '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
            return {
              id: job.id,
              title: job.title,
              content: (
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="mt-0.5 truncate font-sans text-[12px] text-[var(--muted)]">
                          <span className="text-[var(--accent)]">
                            {job.category || 'Software & Tech'}
                          </span>{' '}
                          · {job.purpose || 'job'} · {job.max_minutes ?? 15}m ·{' '}
                          {questionCount(job.max_questions)}Q
                        </p>
                        <h2 className="mt-1 truncate font-sans text-[18px] font-semibold text-[var(--text)]">
                          {job.title}
                        </h2>
                        {!!job.hiring_closed && (
                          <span className="text-xs font-medium text-[var(--status-red-text)]">
                            Hiring closed
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDelete(job.id, job.title)}
                        aria-label={`Delete ${job.title}`}
                        className="rounded-[6px] p-1.5 text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--status-red-text)]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {skillList.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1">
                        {skillList.slice(0, 4).map((sk) => (
                          <span
                            key={sk}
                            className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 font-sans text-[12px] text-[var(--muted)]"
                          >
                            {sk}
                          </span>
                        ))}
                        {skillList.length > 4 && (
                          <span className="font-sans text-[12px] text-[var(--muted)]">
                            +{skillList.length - 4}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="mt-2.5 flex flex-wrap gap-1.5 font-sans text-[12px]">
                      {Boolean(job.terminal_required) && (
                        <span className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5">
                          <Code2 className="h-3 w-3 text-[var(--accent)]" /> Compiler
                        </span>
                      )}
                      {Boolean(job.word_editor_required) && (
                        <span className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5">
                          <FileText className="h-3 w-3 text-[var(--accent)]" /> Scratchpad
                        </span>
                      )}
                      {job.leetcode_problem && (
                        <span className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5">
                          IDE #{job.leetcode_problem}
                        </span>
                      )}
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-2.5 font-sans text-[13px]">
                      <div>
                        <span className="block text-[var(--muted)]">Invited</span>
                        <span className="font-semibold text-[var(--text)]">
                          {job.total_candidates ?? 0}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[var(--muted)]">Scored</span>
                        <span className="font-semibold text-[var(--text)]">
                          {job.completed_candidates ?? 0}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[var(--muted)]">Avg. score</span>
                        <span className="font-semibold text-[var(--text)]">
                          {job.avg_score !== null && job.avg_score !== undefined
                            ? `${job.avg_score}%`
                            : 'N/A'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="fh-interview-actions mt-4 border-t border-[var(--border)] pt-3">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={!!job.hiring_closed}
                        onClick={() => setShareJob(job)}
                        className="fh-role-tool"
                      >
                        <Share2 className="h-3 w-3 text-[var(--accent)]" /> Share link
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewJob(job)}
                        className="fh-role-tool"
                      >
                        <Eye className="h-3 w-3" /> Questions
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingJob(job);
                          setPresetRole(null);
                          setWizardOpen(true);
                        }}
                        className="fh-role-tool"
                      >
                        <Edit3 className="h-3 w-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadCsv(job)}
                        className="fh-role-tool"
                      >
                        <Download className="h-3 w-3" /> Export CSV
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/app/interviews/${job.id}`}
                        className="r1-btn-secondary h-[36px] flex-1 px-3 text-[12px] no-underline"
                      >
                        Open interview
                      </Link>
                      {job.question_mode === 'prompt_studio' && (
                        <button
                          className="fh-role-tool"
                          type="button"
                          onClick={() => setReportJob(job)}
                        >
                          Performance review
                        </button>
                      )}
                      <Link
                        to={`/app/interviews/${job.id}/results`}
                        className="r1-btn-primary h-[36px] flex-1 px-3 text-[12px] no-underline"
                      >
                        Results <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                      <button
                        type="button"
                        disabled={!!savingId}
                        className="fh-hiring-toggle"
                        onClick={() => {
                          if (job.hiring_closed) void changeHiring(job, false);
                          else {
                            setHiringError('');
                            setClosing(job);
                          }
                        }}
                      >
                        {job.hiring_closed ? <PlayCircle size={15} /> : <PauseCircle size={15} />}
                        {savingId === job.id
                          ? 'Saving…'
                          : job.hiring_closed
                            ? 'Start hiring'
                            : 'Stop hiring'}
                      </button>
                    </div>
                  </div>
                </div>
              ),
            };
          })}
        />
      )}

      {/* 100+ Ready-to-Launch Role Library */}
      <MagicBentoPanel as="section" className="mt-8" bodyClassName="p-5" radius={12}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="inline-flex items-center gap-2 font-sans text-[16px] font-semibold text-[var(--text)]">
              <Layers className="h-4 w-4 text-[var(--accent)]" />
              Role templates ({catalogMatches.length})
            </h2>
            <p className="mt-0.5 text-[13px] text-[var(--muted)]">
              Pick a role to start the prompt with the position already filled in.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCatalogExpanded((p) => !p)}
            className="r1-btn-secondary h-[32px] px-3 text-[12px]"
          >
            {catalogExpanded ? 'Collapse' : 'Expand'}
          </button>
        </div>

        {catalogExpanded && (
          <div className="mt-4 space-y-4">
            <RoleTemplates
              items={catalogMatches.slice(0, 6)}
              onChoose={(item) => {
                setEditingJob(null);
                setPresetRole(item);
                setWizardOpen(true);
              }}
            />
            {catalogMatches.length > 6 && (
              <Link to="/app/templates" className="r1-btn-secondary">
                Browse all templates <ArrowRight size={16} />
              </Link>
            )}
          </div>
        )}
      </MagicBentoPanel>

      {closing && (
        <ModalDialog
          aria-labelledby="stop-title"
          onCloseRequest={() => {
            if (!savingId) {
              setClosing(null);
              setHiringError('');
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-xl">
            <h2 id="stop-title" className="break-words font-display text-2xl">
              Stop hiring for {closing.title}?
            </h2>
            <p className="mt-3 text-sm leading-6">
              All shared links and invitations will pause. Candidates won’t be able to start or
              continue this interview.
            </p>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
              Your interview template and results will stay saved. Choose Start hiring to reactivate
              the same links.
            </p>
            {hiringError && (
              <p role="alert" className="mt-3 text-sm text-[var(--status-red-text)]">
                {hiringError}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="r1-btn-secondary"
                disabled={!!savingId}
                onClick={() => {
                  setClosing(null);
                  setHiringError('');
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="r1-btn-primary"
                disabled={!!savingId}
                onClick={() => void changeHiring(closing, true)}
              >
                {savingId ? 'Stopping…' : 'Stop hiring'}
              </button>
            </div>
          </div>
        </ModalDialog>
      )}
      {(hiringNotice || (!closing && hiringError)) && (
        <div
          role={hiringError ? 'alert' : 'status'}
          className="fixed inset-x-4 bottom-6 z-50 mx-auto max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-sm shadow-xl"
        >
          <button
            type="button"
            aria-label="Dismiss"
            className="float-right ml-3"
            onClick={() => {
              setHiringNotice('');
              setHiringError('');
            }}
          >
            ×
          </button>
          {hiringError || hiringNotice}
        </div>
      )}

      {reportJob && (
        <StudioModal mode="reports" job={reportJob} onClose={() => setReportJob(null)} />
      )}
      <RoleWizardModal
        open={wizardOpen}
        editingJob={editingJob}
        initialPreset={presetRole}
        onClose={() => {
          setWizardOpen(false);
          setEditingJob(null);
          if (searchParams.has('create')) setSearchParams({}, { replace: true });
        }}
        onSaved={() => {
          loadJobs();
          if (!editingJob) {
            setStage('all');
            setCategoryFilter('');
            setSearch('');
            setSortBy('newest');
            navigate('/app/interviews', { replace: true });
          }
        }}
      />

      {shareJob && (
        <ShareJobModal job={shareJob} onClose={() => setShareJob(null)} onDispatched={loadJobs} />
      )}

      {previewJob && <QuestionPreviewModal job={previewJob} onClose={() => setPreviewJob(null)} />}
    </RecruiterShell>
  );
}
