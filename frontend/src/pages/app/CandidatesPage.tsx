import { InvitationOptions } from '@/components/app/interviews/InvitationOptions';
import { CandidatePipeline } from '@/components/app/candidates/CandidatePipeline';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CheckSquare,
  Download,
  Eye,
  LayoutGrid,
  MessageSquare,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Square,
  Table2,
  Trash2,
} from 'lucide-react';
import {
  CandidateDossierModal,
  type LoadedDossierPayload,
} from '@/components/app/candidates/CandidateDossierModal';
import { CompareCandidatesModal } from '@/components/app/candidates/CompareCandidatesModal';
import { RecruiterShell } from '@/components/layout/RecruiterShell';
import MagicBento, { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import PillNav from '@/components/reactbits/PillNav';
import { apiFetch, dashboardRead, authorizedDownload } from '@/lib/api';
import { useDocumentHead } from '@/lib/seo';
import type { EnrichedInterviewRow, JobRecord } from '@/types/app';

const TIER_ORDER: Record<string, number> = {
  selected: 1,
  borderline: 2,
  pending: 3,
  rejected: 4,
};

export function CandidatesPage() {
  useDocumentHead({
    title: 'Candidates and results | FlexHire Workspace',
    description:
      'Find candidates by role, compare their interviews, and open their scorecards and transcripts.',
  });

  const [params] = useSearchParams();
  const [subtab, setSubtab] = useState<'pipeline' | 'roster' | 'rounds'>(
    params.has('round1') || params.has('round2') ? 'pipeline' : 'roster',
  );
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [rows, setRows] = useState<EnrichedInterviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'selected' | 'borderline' | 'rejected' | 'pending'>(
    'all',
  );

  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [reportError, setReportError] = useState(false);
  const [activeReport, setActiveReport] = useState<LoadedDossierPayload | null>(null);

  const [loadError, setLoadError] = useState(false);
  const latestRequest = useRef(0);
  const loadJobsAndResponses = (jobId = selectedJobId) => {
    const request = ++latestRequest.current;
    setLoadError(false);
    setLoading(true);
    const endpoint = jobId ? `/jobs/${encodeURIComponent(jobId)}/interviews` : '/org/responses';
    Promise.all([dashboardRead<JobRecord[]>('/jobs'), apiFetch<EnrichedInterviewRow[]>(endpoint)])
      .then(([j, r]) => {
        if (request !== latestRequest.current) return;
        if (!Array.isArray(j) || !Array.isArray(r)) throw new Error('Invalid candidate response');
        const jobList = j;
        setJobs(jobList);
        const list = r.map((row) => ({
          ...row,
          job_title:
            row.job_title ||
            jobList.find((jb) => jb.id === (row.job_id || jobId))?.title ||
            'Screen',
        }));
        setRows(list);
      })
      .catch(() => {
        if (request === latestRequest.current) setLoadError(true);
      })
      .finally(() => {
        if (request === latestRequest.current) setLoading(false);
      });
  };

  useEffect(() => {
    loadJobsAndResponses('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRoundChange = (nextJobId: string) => {
    setCompareIds([]);
    setSearch('');
    setFilter('all');
    setRows([]);
    setSelectedJobId(nextJobId);
    setSubtab('roster');
    loadJobsAndResponses(nextJobId);
  };

  // Point-wise strict sorting (Selected -> Borderline -> Pending -> Rejected, score desc)
  const sortedRows = useMemo(() => {
    return [...rows].sort((a, b) => {
      const tierA = TIER_ORDER[a.category] ?? 3;
      const tierB = TIER_ORDER[b.category] ?? 3;
      if (tierA !== tierB) return tierA - tierB;
      const sA = typeof a.score === 'number' ? a.score : a.state === 'disqualified' ? 0 : -1;
      const sB = typeof b.score === 'number' ? b.score : b.state === 'disqualified' ? 0 : -1;
      if (sB !== sA) return sB - sA;
      return (b.interview_id || '').localeCompare(a.interview_id || '');
    });
  }, [rows]);

  const counts = useMemo(
    () => ({
      all: sortedRows.length,
      selected: sortedRows.filter((r) => r.category === 'selected').length,
      borderline: sortedRows.filter((r) => r.category === 'borderline').length,
      rejected: sortedRows.filter((r) => r.category === 'rejected').length,
      pending: sortedRows.filter((r) => r.category === 'pending').length,
    }),
    [sortedRows],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedRows.filter((r) => {
      if (filter !== 'all' && r.category !== filter) return false;
      if (!q) return true;
      const skillsStr = Array.isArray(r.skills)
        ? r.skills
            .map((s) => s.skill || s.name || '')
            .join(' ')
            .toLowerCase()
        : '';
      return (
        (r.candidate_name || '').toLowerCase().includes(q) ||
        (r.candidate_email || '').toLowerCase().includes(q) ||
        (r.candidate_phone || '').toLowerCase().includes(q) ||
        (r.job_title || '').toLowerCase().includes(q) ||
        skillsStr.includes(q)
      );
    });
  }, [sortedRows, filter, search]);

  const inspectDossier = async (interviewId: string) => {
    setReportError(false);
    try {
      const data = await apiFetch<LoadedDossierPayload>(
        `/interviews/${encodeURIComponent(interviewId)}/report`,
      );
      setActiveReport(data);
    } catch {
      setReportError(true);
    }
  };

  const handleDpdpErase = async (candidateId: string, candidateName: string) => {
    if (
      !window.confirm(
        `Permanently erase "${candidateName}" under DPDP Act 2023? Personal name, email, and resume text will be anonymized.`,
      )
    ) {
      return;
    }
    await apiFetch(`/candidates/${encodeURIComponent(candidateId)}`, { method: 'DELETE' });
    loadJobsAndResponses(selectedJobId);
  };

  const toggleCompare = (interviewId: string) => {
    setCompareIds((prev) =>
      prev.includes(interviewId)
        ? prev.filter((id) => id !== interviewId)
        : prev.length >= 4
          ? [...prev.slice(1), interviewId]
          : [...prev, interviewId],
    );
  };

  const downloadRoundCsv = async (jobId: string, title?: string) => {
    await authorizedDownload(
      `/jobs/${encodeURIComponent(jobId)}/export.csv`,
      `candidates_${String(title || 'round').replace(/[^a-z0-9]/gi, '_')}.csv`,
    );
  };

  const compareCandidates = sortedRows.filter((r) => compareIds.includes(r.interview_id));

  return (
    <RecruiterShell
      title="Candidates"
      actions={
        subtab !== 'roster' || (!rows.length && !selectedJobId) ? undefined : (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => loadJobsAndResponses(selectedJobId)}
              aria-label="Refresh candidates"
              className="r1-btn-secondary h-[38px] px-3 text-[13px]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            {selectedJobId && (
              <button
                type="button"
                onClick={() =>
                  downloadRoundCsv(selectedJobId, jobs.find((j) => j.id === selectedJobId)?.title)
                }
                className="r1-btn-secondary h-[38px] px-3 text-[13px]"
              >
                <Download className="h-3.5 w-3.5" />
                Export role as CSV
              </button>
            )}
            <button
              type="button"
              disabled={loadError || loading || compareIds.length < 2}
              onClick={() => setCompareOpen(true)}
              className="r1-btn-primary h-[38px] px-3.5 text-[13px] disabled:opacity-50"
            >
              Compare ({compareIds.length})
            </button>
          </div>
        )
      }
    >
      {/* Subtab Bar + Round Filter */}
      <div className="flex flex-col gap-3 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <PillNav
            tabs
            layout="joined"
            size="sm"
            surface="solid"
            itemStyle="text"
            hoverEffect="none"
            indicator="pill"
            accent
            intro={false}
            collapse="auto"
            ariaLabel="Candidates view mode"
            activeValue={subtab}
            items={[
              { value: 'roster', label: `Candidate list (${rows.length})` },
              { value: 'rounds', label: `By role (${jobs.length})` },
              { value: 'pipeline', label: 'Next round' },
            ]}
            onValueChange={(nextSubtab) => setSubtab(nextSubtab as typeof subtab)}
          />
        </div>

        {subtab !== 'pipeline' && (
          <select
            value={selectedJobId}
            onChange={(e) => handleRoundChange(e.target.value)}
            aria-label="Filter by interview round"
            className="h-[38px] rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] sm:w-72"
          >
            <option value="">All interview roles</option>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title} ({j.total_candidates ?? 0})
              </option>
            ))}
          </select>
        )}
      </div>

      {reportError && (
        <p className="my-3 text-sm text-[var(--status-red-text)]" role="alert">
          We couldn’t open this report. Try opening it again in a moment.
        </p>
      )}
      {loadError ? (
        <div role="alert" className="my-6 space-y-3">
          <p>We couldn’t load your candidates. Check your connection and try again.</p>
          <button className="r1-btn-secondary" onClick={() => loadJobsAndResponses()}>
            Try again
          </button>
        </div>
      ) : subtab === 'rounds' && !jobs.length && !loading ? (
        <Link className="r1-btn-primary mt-6" to="/app/interviews?create=1">
          Create your first interview
        </Link>
      ) : subtab === 'pipeline' ? (
        loading && !jobs.length ? (
          <p role="status">Loading assessments…</p>
        ) : (
          <CandidatePipeline
            jobs={jobs}
            onInspect={inspectDossier}
            onAssessmentSaved={(job) => setJobs((previous) => [...previous, job])}
          />
        )
      ) : subtab === 'rounds' ? (
        <MagicBento
          className="mt-6"
          columns={3}
          minCellWidth={260}
          rowHeight={224}
          autoHeight
          interactive
          intro={false}
          textAutoHide={false}
          gap={16}
          radius={14}
          items={jobs.map((job) => {
            const total = job.total_candidates ?? 0;
            const sel = job.selected_candidates ?? 0;
            const rej = job.rejected_candidates ?? 0;
            const bord =
              job.borderline_candidates ?? Math.max(0, (job.completed_candidates ?? 0) - sel - rej);
            return {
              id: job.id,
              title: job.title,
              content: (
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <p className="font-mono text-xs text-[var(--accent)]">
                      {job.level} · {job.max_minutes}m · Pass ≥ {job.selected_threshold ?? 70}%
                    </p>
                    <h3 className="mt-1 font-sans text-[17px] font-semibold text-[var(--text)]">
                      {job.title}
                    </h3>
                    <div className="mt-4 grid grid-cols-4 gap-1.5 text-center font-mono text-xs">
                      <div className="rounded-[6px] border border-[var(--border)] bg-[var(--bg)] p-2">
                        <div className="text-[15px] font-semibold">{total}</div>
                        <div className="text-xs text-[var(--muted)]">Total</div>
                      </div>
                      <div className="rounded-[6px] border border-[var(--border)] bg-[var(--bg)] p-2">
                        <div
                          className="text-[15px] font-semibold"
                          style={{ color: 'var(--status-green-text)' }}
                        >
                          {sel}
                        </div>
                        <div className="text-xs text-[var(--muted)]">Sel</div>
                      </div>
                      <div className="rounded-[6px] border border-[var(--border)] bg-[var(--bg)] p-2">
                        <div
                          className="text-[15px] font-semibold"
                          style={{ color: 'var(--status-amber-text)' }}
                        >
                          {bord}
                        </div>
                        <div className="text-xs text-[var(--muted)]">Rev</div>
                      </div>
                      <div className="rounded-[6px] border border-[var(--border)] bg-[var(--bg)] p-2">
                        <div
                          className="text-[15px] font-semibold"
                          style={{ color: 'var(--status-red-text)' }}
                        >
                          {rej}
                        </div>
                        <div className="text-xs text-[var(--muted)]">Rej</div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3">
                    <button
                      type="button"
                      onClick={() => downloadRoundCsv(job.id, job.title)}
                      className="r1-btn-secondary h-[34px] px-2.5 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" /> CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRoundChange(job.id)}
                      className="r1-btn-primary h-[34px] flex-1 px-3 text-[12px]"
                    >
                      View candidates
                    </button>
                    <Link
                      to={`/app/interviews/${job.id}/results`}
                      className="r1-btn-secondary h-[34px] px-2.5 text-xs no-underline"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" /> Results
                    </Link>
                  </div>
                </div>
              ),
            };
          })}
        />
      ) : !loading && !rows.length ? (
        <MagicBentoPanel className="mt-6" bodyClassName="p-7" radius={12}>
          <h2 className="text-xl font-semibold">
            {selectedJobId ? 'No candidates for this role yet' : 'Invite your first candidate'}
          </h2>
          <p className="mt-2 text-sm text-[var(--muted)]">
            {jobs.length
              ? 'Open an interview to send an invitation or copy a link.'
              : 'Set up an interview to start collecting applications and reviewing answers.'}
          </p>
          <Link
            className="r1-btn-primary mt-4"
            to={
              selectedJobId
                ? '/app/interviews/' + encodeURIComponent(selectedJobId)
                : jobs.length
                  ? '/app/interviews'
                  : '/app/interviews?create=1'
            }
          >
            {selectedJobId
              ? 'Open interview'
              : jobs.length
                ? 'Go to interviews'
                : 'Create your first interview'}
          </Link>
        </MagicBentoPanel>
      ) : (
        <>
          <div className="mt-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <PillNav
                tabs
                layout="joined"
                size="sm"
                surface="solid"
                itemStyle="text"
                hoverEffect="none"
                indicator="pill"
                accent
                intro={false}
                collapse="auto"
                ariaLabel="Filter candidates by status"
                activeValue={filter}
                items={(['all', 'selected', 'borderline', 'rejected', 'pending'] as const).map(
                  (cat) => ({
                    value: cat,
                    label: `${cat.charAt(0).toUpperCase() + cat.slice(1)} (${counts[cat]})`,
                  }),
                )}
                onValueChange={(nextFilter) => setFilter(nextFilter as typeof filter)}
              />
            </div>

            <div className="flex items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Search candidates"
                  placeholder="Name, email, phone or skill"
                  className="h-[38px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--surface)] pr-3 pl-9 text-[13px]"
                />
              </div>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                aria-label="Card view"
                className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-[8px] border"
                style={{
                  backgroundColor: viewMode === 'cards' ? 'var(--accent-tint)' : 'var(--surface)',
                  borderColor: viewMode === 'cards' ? 'var(--accent)' : 'var(--border)',
                }}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-label="Table view"
                className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-[8px] border"
                style={{
                  backgroundColor: viewMode === 'table' ? 'var(--accent-tint)' : 'var(--surface)',
                  borderColor: viewMode === 'table' ? 'var(--accent)' : 'var(--border)',
                }}
              >
                <Table2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          {loading ? (
            <p className="mt-6 font-mono text-[13px] text-[var(--muted)]">Loading candidates…</p>
          ) : filtered.length === 0 ? (
            <MagicBentoPanel
              className="mt-6"
              bodyClassName="p-8 text-center text-[14px] text-[var(--muted)]"
              radius={12}
            >
              <p>No candidates match your filters.</p>
              <button
                type="button"
                className="r1-btn-secondary mt-4"
                onClick={() => {
                  setSearch('');
                  setFilter('all');
                }}
              >
                Clear filters
              </button>
            </MagicBentoPanel>
          ) : viewMode === 'cards' ? (
            <div className="mt-6 space-y-4">
              {filtered.map((row, idx) => {
                const isSelected = row.category === 'selected';
                const isBorderline = row.category === 'borderline';
                const isRejected = row.category === 'rejected';
                const toneColor = isSelected
                  ? 'var(--status-green-text)'
                  : isBorderline
                    ? 'var(--status-amber-text)'
                    : isRejected
                      ? 'var(--status-red-text)'
                      : 'var(--muted)';
                const toneBg = isSelected
                  ? 'var(--status-green-bg)'
                  : isBorderline
                    ? 'var(--status-amber-bg)'
                    : isRejected
                      ? 'var(--status-red-bg)'
                      : 'var(--bg)';
                const isDone =
                  Boolean(row.report_id) ||
                  row.state === 'completed' ||
                  row.state === 'report_ready' ||
                  row.state === 'disqualified';
                const skillList = Array.isArray(row.skills)
                  ? row.skills
                  : Array.isArray(row.report?.skills)
                    ? row.report.skills
                    : [];
                const checked = compareIds.includes(row.interview_id);

                return (
                  <MagicBentoPanel
                    key={row.interview_id}
                    as="article"
                    accentLeftColor={toneColor}
                    bodyClassName="p-5"
                    radius={12}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0 w-full sm:flex-1 [overflow-wrap:anywhere]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="rounded-full px-2 py-0.5 font-mono text-xs font-semibold"
                            style={{ color: toneColor, backgroundColor: toneBg }}
                          >
                            #{idx + 1} · {row.category.toUpperCase()}
                          </span>
                          <h3 className="text-[17px] font-semibold text-[var(--text)]">
                            {row.candidate_name}
                          </h3>
                          {(row.interview_source || row.candidate_source) && (
                            <span className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 font-mono text-xs text-[var(--muted)]">
                              {row.interview_source || row.candidate_source}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-3 font-mono text-[12px] text-[var(--muted)]">
                          <span>{row.job_title || 'Screen'}</span>
                          {row.candidate_email && <span>{row.candidate_email}</span>}
                          {row.candidate_phone && (
                            <a
                              href={`https://wa.me/${row.candidate_phone.replace(/[^0-9]/g, '')}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 no-underline"
                              style={{ color: 'var(--status-green-text)' }}
                            >
                              <MessageSquare className="h-3 w-3" /> {row.candidate_phone}
                            </a>
                          )}
                        </div>
                      </div>

                      {!isDone ? (
                        <span className="text-sm text-[var(--muted)]">
                          {row.state === 'in_progress' ? 'In progress' : 'Awaiting answers'}
                        </span>
                      ) : (
                        <div className="text-right">
                          <span
                            className="font-display text-[32px] leading-none tabular-nums"
                            style={{ color: toneColor }}
                          >
                            {typeof row.score === 'number'
                              ? `${row.score}`
                              : row.state === 'disqualified'
                                ? '0'
                                : 'N/A'}
                          </span>
                          <span className="font-mono text-[12px] text-[var(--muted)]"> / 100</span>
                        </div>
                      )}
                    </div>

                    {skillList.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {skillList.slice(0, 5).map((s, sIdx) => (
                          <span
                            key={sIdx}
                            className="rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 font-mono text-xs"
                          >
                            {s.skill || 'Skill'}: {s.score ?? 0}/{s.max_score ?? 5}
                          </span>
                        ))}
                      </div>
                    )}

                    {(row.disqualified_reason || row.summary) && (
                      <p className="mt-3 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 text-[13px] leading-[1.55] text-[var(--text)]">
                        {row.state === 'disqualified' && row.disqualified_reason
                          ? `Disqualified: ${row.disqualified_reason}`
                          : row.summary}
                      </p>
                    )}

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                      <button
                        type="button"
                        onClick={() => toggleCompare(row.interview_id)}
                        className="inline-flex items-center gap-1.5 font-mono text-[12px] text-[var(--muted)] hover:text-[var(--text)]"
                      >
                        {checked ? (
                          <CheckSquare className="h-4 w-4 text-[var(--accent)]" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                        Compare
                      </button>

                      <div className="flex flex-wrap items-center gap-2">
                        {isDone ? (
                          <button
                            type="button"
                            onClick={() => inspectDossier(row.interview_id)}
                            className="r1-btn-primary h-[34px] px-3 text-[12px]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Report and transcript
                          </button>
                        ) : (
                          <InvitationOptions jobId={row.job_id} />
                        )}
                        <button
                          type="button"
                          onClick={() => handleDpdpErase(row.candidate_id, row.candidate_name)}
                          title="DPDP Right to Erasure"
                          aria-label={`Erase ${row.candidate_name}`}
                          className="rounded-[6px] border border-[var(--border)] bg-[var(--bg)] p-2 text-[var(--muted)] hover:text-[var(--status-red-text)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </MagicBentoPanel>
                );
              })}
            </div>
          ) : (
            <MagicBentoPanel className="mt-6" bodyClassName="overflow-x-auto" radius={12}>
              <table className="w-full border-collapse text-left text-[14px]">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--bg)] font-mono text-xs text-[var(--muted)]">
                    <th className="px-4 py-3">Rank / Candidate</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Score</th>
                    <th className="px-4 py-3">Outcome</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filtered.map((row, idx) => (
                    <tr key={row.interview_id}>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-[var(--muted)]">#{idx + 1}</span>
                          <div>
                            <p className="font-semibold text-[var(--text)]">{row.candidate_name}</p>
                            <p className="font-mono text-xs text-[var(--muted)]">
                              {row.candidate_email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-[13px] text-[var(--text)]">
                        {row.job_title || 'Screen'}
                      </td>
                      <td className="px-4 py-3.5 font-mono font-semibold tabular-nums">
                        {typeof row.score === 'number' ? `${row.score}/100` : 'N/A'}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs uppercase">
                        <span className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-0.5">
                          {row.category} · {row.state}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => inspectDossier(row.interview_id)}
                            className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-[12px] hover:border-[var(--border-strong)]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View scorecard
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDpdpErase(row.candidate_id, row.candidate_name)}
                            title="DPDP Right to Erasure"
                            aria-label={`Erase ${row.candidate_name}`}
                            className="rounded-[6px] border border-[var(--border)] bg-[var(--bg)] p-1.5 text-[var(--muted)] hover:text-[var(--status-red-text)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </MagicBentoPanel>
          )}
        </>
      )}

      {activeReport && (
        <CandidateDossierModal
          data={activeReport}
          onClose={() => setActiveReport(null)}
          onUpdated={() => loadJobsAndResponses(selectedJobId)}
        />
      )}

      {compareOpen && (
        <CompareCandidatesModal
          candidates={compareCandidates}
          onClose={() => setCompareOpen(false)}
        />
      )}
    </RecruiterShell>
  );
}
