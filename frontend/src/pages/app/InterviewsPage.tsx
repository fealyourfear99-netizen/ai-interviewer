import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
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
  Sparkles,
  Trash2,
} from 'lucide-react';
import { QuestionPreviewModal } from '@/components/app/QuestionPreviewModal';
import { RoleWizardModal } from '@/components/app/RoleWizardModal';
import { ShareJobModal } from '@/components/app/ShareJobModal';
import { RecruiterShell } from '@/components/layout/RecruiterShell';
import MagicBento, { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import { ROLE_CATEGORIES } from '@/data/roleCatalog';
import { apiFetch, authorizedDownload } from '@/lib/api';
import { useDocumentHead } from '@/lib/seo';
import type { JobRecord } from '@/types/app';

type StageFilter = 'all' | 'active' | 'scored' | 'blueprints';
type SortOption = 'newest' | 'oldest' | 'title' | 'duration';

export function InterviewsPage() {
  useDocumentHead({
    title: 'Interviews — RoundOne AI Workspace',
    description:
      'Create multi-step screening blueprints, browse 100+ role templates, preview AI questions, and share apply links.',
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
  const [previewJob, setPreviewJob] = useState<JobRecord | null>(null);
  const [catalogExpanded, setCatalogExpanded] = useState(true);
  const [sampleBusy, setSampleBusy] = useState(false);

  const loadJobs = () => {
    setLoadError('');
    setLoading(true);
    apiFetch<JobRecord[]>('/jobs')
      .then((res) => setJobs(Array.isArray(res) ? res : []))
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'Unable to load data. Please retry.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadJobs();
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
      if (stage === 'active') return (job.total_candidates ?? 0) > 0 && (job.pending_candidates ?? 0) > 0;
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

  const catalogMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    const out: Array<{ title: string; category: string }> = [];
    for (const grp of ROLE_CATEGORIES) {
      if (categoryFilter && grp.category !== categoryFilter) continue;
      for (const role of grp.roles) {
        if (!q || role.toLowerCase().includes(q) || grp.category.toLowerCase().includes(q)) {
          out.push({ title: role, category: grp.category });
        }
      }
    }
    return out;
  }, [categoryFilter, search]);

  const handleDelete = async (jobId: string, jobTitle: string) => {
    if (!window.confirm(`Delete "${jobTitle}" and all its candidate sessions and reports?`)) return;
    try {
      await apiFetch(`/jobs/${encodeURIComponent(jobId)}`, { method: 'DELETE' });
      setJobs((prev) => prev.filter((j) => j.id !== jobId));
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleQuickSample = async () => {
    setSampleBusy(true);
    try {
      const created = await apiFetch<{ job?: JobRecord } & JobRecord>('/jobs', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Junior Python / Backend Engineer',
          jd_text:
            'Seeking a junior software engineer proficient in Python, SQL databases, API integration, and Git.',
          skills: 'Python, SQL, REST APIs, Git, Algorithms',
          purpose: 'job',
          experience_required: '0-1 Yrs',
          leetcode_problem: '1',
          compiler_languages: 'javascript,python,sql',
          terminal_required: 1,
          resume_required: 1,
          max_minutes: 15,
          interview_type: 'coding',
        }),
      });
      loadJobs();
      const job = 'job' in created && created.job ? created.job : created;
      if (job?.id) setShareJob(job);
    } finally {
      setSampleBusy(false);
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
      title="Role interviews"
      subtitle="Create an interview, preview its questions, and invite candidates."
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
          <button
            type="button"
            disabled={sampleBusy}
            onClick={handleQuickSample}
            className="r1-btn-secondary h-[38px] px-3 text-[13px]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
            {sampleBusy ? 'Adding...' : 'Sample Role'}
          </button>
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
            New role screen
          </button>
        </div>
      }
    >
      {loadError && <div role="alert">{loadError} <button className="r1-btn-secondary" onClick={loadJobs}>Retry</button></div>}
      {/* Filters & Controls */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'all', label: `All (${jobs.length})` },
              {
                id: 'blueprints',
                label: `Blueprints (${jobs.filter((j) => (j.total_candidates ?? 0) === 0).length})`,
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
              onClick={() => setStage(tab.id)}
              className="rounded-[8px] border px-3 py-1.5 font-mono text-[12px]"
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
            <option value="">All Categories (11)</option>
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
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="title">Title A-Z</option>
            <option value="duration">Duration Desc</option>
          </select>

          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search role or 100+ catalog..."
              className="h-[38px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--surface)] pr-3 pl-9 text-[13px]"
            />
          </div>
        </div>
      </div>

      {/* Configured Jobs Grid */}
      {loading ? (
        <p className="mt-8 font-mono text-[13px] text-[var(--muted)]">Loading role screens...</p>
      ) : filteredJobs.length === 0 ? (
        <MagicBentoPanel className="mt-6" bodyClassName="p-8 text-center" radius={12}>
          <p className="text-[15px] text-[var(--muted)]">
            {jobs.length === 0
              ? 'No configured interviews yet. Pick any role from the 100+ Role Library below or launch the wizard.'
              : 'No configured interviews match your current filter.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingJob(null);
              setPresetRole(search.trim() ? { title: search.trim(), category: categoryFilter || 'Software & Tech' } : null);
              setWizardOpen(true);
            }}
            className="mt-4 r1-btn-primary text-[14px]"
          >
            {search.trim() ? `Create "${search.trim()}" Screen` : 'Launch 7-Step Wizard'}
          </button>
        </MagicBentoPanel>
      ) : (
        <MagicBento
          className="mt-6"
          columns={3}
          minCellWidth={270}
          rowHeight={280}
          autoHeight
          interactive
          enableTilt={false}
          intro={false}
          textAutoHide={false}
          gap={14}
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
                        <p className="mt-0.5 truncate font-mono text-[10px] uppercase text-[var(--muted)]">
                          <span className="text-[var(--accent)]">
                            {job.category || 'Software & Tech'}
                          </span>{' '}
                          · {job.purpose || 'job'} · {job.max_minutes ?? 15}m · {job.max_questions || 6}Q
                        </p>
                        <h2 className="mt-1 truncate font-sans text-[18px] font-semibold text-[var(--text)]">
                          {job.title}
                        </h2>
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
                            className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 font-mono text-[10px] text-[var(--muted)]"
                          >
                            {sk}
                          </span>
                        ))}
                        {skillList.length > 4 && (
                          <span className="font-mono text-[10px] text-[var(--muted)]">
                            +{skillList.length - 4}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="mt-2.5 flex flex-wrap gap-1.5 font-mono text-[10px]">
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

                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-2.5 font-mono text-[11px]">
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
                        <span className="block text-[var(--muted)]">Avg</span>
                        <span className="font-semibold text-[var(--text)]">
                          {job.avg_score !== null && job.avg_score !== undefined
                            ? `${job.avg_score}%`
                            : '—'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2 border-t border-[var(--border)] pt-3.5">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShareJob(job)}
                        className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 font-mono text-[11px] hover:border-[var(--border-strong)]"
                      >
                        <Share2 className="h-3 w-3 text-[var(--accent)]" /> Share Link
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewJob(job)}
                        className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 font-mono text-[11px] hover:border-[var(--border-strong)]"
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
                        className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 font-mono text-[11px] hover:border-[var(--border-strong)]"
                      >
                        <Edit3 className="h-3 w-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadCsv(job)}
                        className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 font-mono text-[11px] hover:border-[var(--border-strong)]"
                      >
                        <Download className="h-3 w-3" /> CSV
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        to={`/app/interviews/${job.id}`}
                        className="r1-btn-secondary h-[36px] flex-1 px-3 text-[12px] no-underline"
                      >
                        Configure &amp; Invite
                      </Link>
                      <Link
                        to={`/app/interviews/${job.id}/results`}
                        className="r1-btn-primary h-[36px] flex-1 px-3 text-[12px] no-underline"
                      >
                        Results <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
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
              Role Library — Instant Setup ({catalogMatches.length} Roles)
            </h2>
            <p className="mt-0.5 text-[13px] text-[var(--muted)]">
              Pick any role across 11 industries to pre-fill skills, JD, and tools cleanly.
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
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setCategoryFilter('')}
                className="rounded-full border px-2.5 py-1 font-mono text-[11px]"
                style={{
                  backgroundColor: !categoryFilter ? 'var(--accent)' : 'var(--bg)',
                  borderColor: !categoryFilter ? 'var(--accent)' : 'var(--border)',
                  color: !categoryFilter ? 'var(--accent-ink)' : 'var(--text)',
                }}
              >
                All Categories
              </button>
              {ROLE_CATEGORIES.map((grp) => {
                const active = categoryFilter === grp.category;
                return (
                  <button
                    key={grp.category}
                    type="button"
                    onClick={() => setCategoryFilter(active ? '' : grp.category)}
                    className="rounded-full border px-2.5 py-1 font-mono text-[11px]"
                    style={{
                      backgroundColor: active ? 'var(--accent)' : 'var(--bg)',
                      borderColor: active ? 'var(--accent)' : 'var(--border)',
                      color: active ? 'var(--accent-ink)' : 'var(--text)',
                    }}
                  >
                    {grp.category} ({grp.roles.length})
                  </button>
                );
              })}
            </div>

            <MagicBento
              columns={3}
              minCellWidth={220}
              rowHeight={72}
              autoHeight
              interactive
              enableTilt={false}
              intro={false}
              textAutoHide={false}
              gap={10}
              radius={10}
              items={catalogMatches.slice(0, 24).map((item) => ({
                id: `${item.category}-${item.title}`,
                title: item.title,
                content: (
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-[var(--text)]">
                        {item.title}
                      </p>
                      <p className="truncate font-mono text-[10px] text-[var(--muted)]">
                        {item.category}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingJob(null);
                        setPresetRole(item);
                        setWizardOpen(true);
                      }}
                      className="r1-btn-secondary h-[30px] shrink-0 px-2.5 text-[11px]"
                    >
                      + Use
                    </button>
                  </div>
                ),
              }))}
            />
          </div>
        )}
      </MagicBentoPanel>

      <RoleWizardModal
        open={wizardOpen}
        editingJob={editingJob}
        initialPreset={presetRole}
        onClose={() => {
          setWizardOpen(false);
          setEditingJob(null);
          setSearchParams({});
        }}
        onSaved={(savedJob) => {
          loadJobs();
          if (!editingJob && savedJob?.id) {
            navigate(`/app/interviews/${savedJob.id}`);
          }
        }}
      />

      {shareJob && (
        <ShareJobModal
          job={shareJob}
          onClose={() => setShareJob(null)}
          onDispatched={loadJobs}
        />
      )}

      {previewJob && (
        <QuestionPreviewModal job={previewJob} onClose={() => setPreviewJob(null)} />
      )}
    </RecruiterShell>
  );
}
