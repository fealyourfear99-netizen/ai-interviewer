import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckSquare,
  Copy,
  Download,
  Eye,
  Printer,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Square,
} from 'lucide-react';
import {
  CandidateDossierModal,
  type LoadedDossierPayload,
} from '@/components/app/CandidateDossierModal';
import { CompareCandidatesModal } from '@/components/app/CompareCandidatesModal';
import { RecruiterShell } from '@/components/layout/RecruiterShell';
import MagicBento, { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import PillNav from '@/components/reactbits/PillNav';
import { apiFetch, authorizedDownload } from '@/lib/api';
import { useDocumentHead } from '@/lib/seo';
import type { EnrichedInterviewRow, JobRecord } from '@/types/app';

type SortMode = 'score_desc' | 'score_asc' | 'name_asc' | 'recent';

export function InterviewResultsPage() {
  const { id = '' } = useParams<{ id: string }>();

  const [loadError, setLoadError] = useState('');
  const [job, setJob] = useState<JobRecord | null>(null);
  const [rows, setRows] = useState<EnrichedInterviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<
    'all' | 'selected' | 'borderline' | 'rejected' | 'pending'
  >('all');

  // Customize Drawer State (synced with PUT /jobs/:id/results-settings)
  const [showCustomize, setShowCustomize] = useState(false);
  const [selCutoff, setSelCutoff] = useState(70);
  const [brdCutoff, setBrdCutoff] = useState(50);
  const [sortBy, setSortBy] = useState<SortMode>('score_desc');
  const [showSections, setShowSections] = useState({
    selected: true,
    borderline: true,
    rejected: true,
    pending: true,
  });
  const [showFields, setShowFields] = useState({
    skills: true,
    summary: true,
    contact: true,
    proctor: true,
  });
  const [reportTitle, setReportTitle] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  // Compare & Dossier Modal
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [activeReport, setActiveReport] = useState<LoadedDossierPayload | null>(null);
  const [decisionBusyId, setDecisionBusyId] = useState('');
  const [toast, setToast] = useState('');

  useDocumentHead({
    title: job ? `${job.title} Merit Ranking — RoundOne AI` : 'Merit Ranking — RoundOne AI',
    description:
      'Grouped candidate ranking, customizable cutoffs, CSV/JSON/PDF exports, side-by-side comparison, and forensic dossiers.',
  });

  const loadData = () => {
    setLoadError('');
    setLoading(true);
    Promise.all([
      apiFetch<JobRecord>(`/jobs/${encodeURIComponent(id)}`),
      apiFetch<EnrichedInterviewRow[]>(`/jobs/${encodeURIComponent(id)}/interviews`),
    ])
      .then(([j, ivs]) => {
        setJob(j);
        setSelCutoff(j.selected_threshold ?? 70);
        setBrdCutoff(j.borderline_threshold ?? 50);
        if (j.results_config) {
          const cfg = j.results_config;
          if (cfg.sort_by) setSortBy(cfg.sort_by);
          setShowSections({
            selected: cfg.show_selected !== false,
            borderline: cfg.show_borderline !== false,
            rejected: cfg.show_rejected !== false,
            pending: cfg.show_pending !== false,
          });
          setShowFields({
            skills: cfg.show_skills !== false,
            summary: cfg.show_summary !== false,
            contact: cfg.show_contact !== false,
            proctor: cfg.show_proctor !== false,
          });
          if (cfg.report_title) setReportTitle(cfg.report_title);
        }
        setRows(Array.isArray(ivs) ? ivs : []);
      })
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'Unable to load data. Please retry.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Dynamic classification reacting live to cutoff sliders
  const classifyLive = (row: EnrichedInterviewRow): EnrichedInterviewRow['category'] => {
    if (row.state === 'disqualified') return 'rejected';
    const manual = (row.manual_decision || '').toLowerCase();
    if (manual === 'selected' || manual === 'borderline' || manual === 'rejected') {
      return manual as EnrichedInterviewRow['category'];
    }
    if (typeof row.score === 'number') {
      if (row.score >= selCutoff) return 'selected';
      if (row.score >= brdCutoff) return 'borderline';
      return 'rejected';
    }
    return row.category;
  };

  const processed = useMemo(() => {
    const q = search.trim().toLowerCase();
    const mapped = rows.map((r) => ({ ...r, category: classifyLive(r) }));
    const filteredList = mapped.filter((r) => {
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        (r.candidate_name || '').toLowerCase().includes(q) ||
        (r.candidate_email || '').toLowerCase().includes(q) ||
        (r.summary || '').toLowerCase().includes(q)
      );
    });

    filteredList.sort((a, b) => {
      if (sortBy === 'name_asc') return (a.candidate_name || '').localeCompare(b.candidate_name || '');
      if (sortBy === 'score_asc') return (a.score ?? 999) - (b.score ?? 999);
      if (sortBy === 'recent') {
        return (
          new Date(b.ended_at || b.started_at || 0).getTime() -
          new Date(a.ended_at || a.started_at || 0).getTime()
        );
      }
      return (b.score ?? -1) - (a.score ?? -1);
    });

    return filteredList;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, selCutoff, brdCutoff, search, categoryFilter, sortBy]);

  const buckets = useMemo(() => {
    const sel = processed.filter((r) => r.category === 'selected');
    const brd = processed.filter((r) => r.category === 'borderline');
    const rej = processed.filter((r) => r.category === 'rejected');
    const pen = processed.filter((r) => r.category === 'pending');
    const scored = rows.filter((r) => typeof r.score === 'number');
    const avg =
      scored.length > 0
        ? Math.round(scored.reduce((acc, r) => acc + (r.score || 0), 0) / scored.length)
        : null;
    return { sel, brd, rej, pen, tested: scored.length, avg };
  }, [processed, rows]);

  const handleSaveSettings = async () => {
    setSavingConfig(true);
    try {
      await apiFetch(`/jobs/${encodeURIComponent(id)}/results-settings`, {
        method: 'PUT',
        body: JSON.stringify({
          selected_threshold: selCutoff,
          borderline_threshold: brdCutoff,
          results_config: {
            selected_cutoff: selCutoff,
            borderline_cutoff: brdCutoff,
            sort_by: sortBy,
            show_selected: showSections.selected,
            show_borderline: showSections.borderline,
            show_rejected: showSections.rejected,
            show_pending: showSections.pending,
            show_skills: showFields.skills,
            show_summary: showFields.summary,
            show_contact: showFields.contact,
            show_proctor: showFields.proctor,
            report_title: reportTitle,
          },
        }),
      });
      setToast('Cutoffs & view customization saved cleanly.');
      setTimeout(() => setToast(''), 3000);
    } finally {
      setSavingConfig(false);
    }
  };

  const openReport = async (interviewId: string) => {
    const data = await apiFetch<LoadedDossierPayload>(
      `/interviews/${encodeURIComponent(interviewId)}/report`,
    );
    setActiveReport(data);
  };

  const handleDecisionChange = async (
    interviewId: string,
    manual_decision: 'auto' | 'selected' | 'borderline' | 'rejected',
  ) => {
    setDecisionBusyId(interviewId);
    try {
      await apiFetch(`/interviews/${encodeURIComponent(interviewId)}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({ manual_decision }),
      });
      loadData();
    } finally {
      setDecisionBusyId('');
    }
  };

  const exportAuthorized = async (ext: 'csv' | 'json', scopeCategory = categoryFilter) => {
    const params = new URLSearchParams({
      selectedCutoff: String(selCutoff),
      borderlineCutoff: String(brdCutoff),
      sort: sortBy,
    });
    if (scopeCategory && scopeCategory !== 'all') params.set('category', scopeCategory);
    if (search.trim()) params.set('search', search.trim());

    await authorizedDownload(
      `/jobs/${encodeURIComponent(id)}/export.${ext}?${params.toString()}`,
      `candidates_${String(job?.title || 'round').replace(/[^a-z0-9]/gi, '_')}.${ext}`,
    );
  };

  const toggleCompare = (interviewId: string) => {
    setCompareIds((prev) =>
      prev.includes(interviewId)
        ? prev.filter((x) => x !== interviewId)
        : prev.length >= 4
          ? [...prev.slice(1), interviewId]
          : [...prev, interviewId],
    );
  };

  const compareCandidates = processed.filter((r) => compareIds.includes(r.interview_id));

  const renderSection = (
    title: string,
    list: EnrichedInterviewRow[],
    toneColor: string,
    toneBg: string,
  ) => {
    if (list.length === 0) return null;
    return (
      <section className="space-y-3">
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
          <h2 className="font-sans text-[16px] font-semibold text-[var(--text)]">
            {title}{' '}
            <span
              className="ml-1.5 rounded-full px-2 py-0.5 font-mono text-[11px]"
              style={{ color: toneColor, backgroundColor: toneBg }}
            >
              {list.length}
            </span>
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3">
          {list.map((row) => {
            const checked = compareIds.includes(row.interview_id);
            const skillsArr = Array.isArray(row.skills)
              ? row.skills
              : Array.isArray(row.report?.skills)
                ? row.report.skills
                : [];
            return (
              <MagicBentoPanel
                key={row.interview_id}
                accentLeftColor={toneColor}
                bodyClassName="p-4 sm:p-5"
                radius={12}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleCompare(row.interview_id)}
                        aria-label={`Select ${row.candidate_name} to compare`}
                        className="text-[var(--muted)] hover:text-[var(--text)]"
                      >
                        {checked ? (
                          <CheckSquare className="h-4 w-4 text-[var(--accent)]" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                      </button>
                      <strong className="text-[16px] text-[var(--text)]">
                        {row.candidate_name}
                      </strong>
                      <span
                        className="rounded-full px-2 py-0.5 font-mono text-[10px] uppercase"
                        style={{ color: toneColor, backgroundColor: toneBg }}
                      >
                        {row.state}
                      </span>
                    </div>

                    {showFields.contact && (
                      <p className="mt-1 font-mono text-[12px] text-[var(--muted)]">
                        {row.candidate_email}
                        {row.candidate_phone ? ` · ${row.candidate_phone}` : ''}
                      </p>
                    )}

                    {showFields.skills && skillsArr.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {skillsArr.slice(0, 5).map((s, idx) => (
                          <span
                            key={idx}
                            className="rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 font-mono text-[11px]"
                          >
                            {s.skill || 'Skill'}: {s.score ?? 0}/{s.max_score ?? 5}
                          </span>
                        ))}
                      </div>
                    )}

                    {showFields.summary && (row.disqualified_reason || row.summary) && (
                      <p className="mt-2.5 text-[13px] leading-[1.55] text-[var(--muted)]">
                        {row.state === 'disqualified' && row.disqualified_reason
                          ? `Disqualified: ${row.disqualified_reason}`
                          : row.summary}
                      </p>
                    )}

                    {showFields.proctor && (
                      <div className="mt-2 flex flex-wrap gap-3 font-mono text-[11px] text-[var(--muted)]">
                        <span>Flags: {row.proctor_warnings || 0}</span>
                        {row.duration_seconds && (
                          <span>Duration: {(row.duration_seconds / 60).toFixed(1)}m</span>
                        )}
                        {row.reviewer_note && <span>Note: {row.reviewer_note}</span>}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    <div className="text-right">
                      <span
                        className="font-display text-[30px] leading-none tabular-nums"
                        style={{ color: toneColor }}
                      >
                        {typeof row.score === 'number'
                          ? row.score
                          : row.state === 'disqualified'
                            ? 0
                            : '—'}
                      </span>
                      <span className="font-mono text-[12px] text-[var(--muted)]"> / 100</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`Decision for ${row.candidate_name}`}
                        disabled={decisionBusyId === row.interview_id}
                        value={row.manual_decision || 'auto'}
                        onChange={(e) =>
                          handleDecisionChange(
                            row.interview_id,
                            e.target.value as 'auto' | 'selected' | 'borderline' | 'rejected',
                          )
                        }
                        className="h-[32px] rounded-[6px] border border-[var(--border)] bg-[var(--bg)] px-2 font-mono text-[11px]"
                      >
                        <option value="auto">AI Auto</option>
                        <option value="selected">Selected</option>
                        <option value="borderline">Borderline</option>
                        <option value="rejected">Rejected</option>
                      </select>

                      {row.category === 'pending' && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(
                              `${window.location.origin}/interview/${encodeURIComponent(row.interview_id)}`,
                            );
                            setToast(`Copied portal link for ${row.candidate_name}.`);
                            setTimeout(() => setToast(''), 2500);
                          }}
                          className="r1-btn-secondary h-[32px] px-2.5 text-[11px]"
                        >
                          <Copy className="h-3 w-3" /> Link
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => openReport(row.interview_id)}
                        className="r1-btn-primary h-[32px] px-3 text-[11px]"
                      >
                        <Eye className="h-3.5 w-3.5" /> Inspect
                      </button>
                    </div>
                  </div>
                </div>
              </MagicBentoPanel>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <RecruiterShell
      title={reportTitle || (job ? `${job.title} — Merit Ranking` : 'Merit Ranking')}
      subtitle="Compare scores and transcript evidence before recording a hiring decision."
      actions={
        <div className="flex flex-wrap gap-2">
          <Link to={`/app/interviews/${id}`} className="r1-btn-secondary h-[38px] text-[12px] no-underline">
            <ArrowLeft className="h-3.5 w-3.5" />
            Configure
          </Link>
          <button
            type="button"
            onClick={() => setShowCustomize((p) => !p)}
            className="r1-btn-secondary h-[38px] px-3 text-[12px]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent)]" />
            Customize
          </button>
          <button
            type="button"
            onClick={() => exportAuthorized('csv')}
            className="r1-btn-secondary h-[38px] px-3 text-[12px]"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={() => exportAuthorized('json')}
            className="r1-btn-secondary h-[38px] px-3 text-[12px]"
          >
            JSON
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="r1-btn-secondary h-[38px] px-3 text-[12px]"
          >
            <Printer className="h-3.5 w-3.5" /> PDF
          </button>
          <button
            type="button"
            disabled={compareIds.length < 2}
            onClick={() => setCompareOpen(true)}
            className="r1-btn-primary h-[38px] px-3.5 text-[12px] disabled:opacity-50"
          >
            Compare ({compareIds.length})
          </button>
        </div>
      }
    >
      {loadError && <div role="alert">{loadError} <button className="r1-btn-secondary" onClick={loadData}>Retry</button></div>}
      {toast && (
        <div
          className="mb-4 rounded-[8px] px-4 py-2.5 font-mono text-[12px]"
          style={{ color: 'var(--status-green-text)', backgroundColor: 'var(--status-green-bg)' }}
        >
          {toast}
        </div>
      )}

      {/* 5 Live KPI Tiles */}
      <MagicBento
        columns={5}
        minCellWidth={130}
        rowHeight={96}
        autoHeight
        interactive
        enableTilt
        intro={false}
        textAutoHide={false}
        gap={12}
        radius={12}
        items={[
          {
            id: 'res-tested',
            title: 'Total Tested',
            content: (
              <div>
                <span className="font-mono text-[10px] uppercase text-[var(--muted)]">Total Tested</span>
                <p className="mt-1 font-display text-[30px] leading-none tabular-nums">{buckets.tested}</p>
              </div>
            ),
          },
          {
            id: 'res-selected',
            title: 'Selected',
            content: (
              <div>
                <span className="font-mono text-[10px] uppercase text-[var(--muted)]">Selected</span>
                <p className="mt-1 font-display text-[30px] leading-none tabular-nums" style={{ color: 'var(--status-green-text)' }}>
                  {buckets.sel.length}
                </p>
              </div>
            ),
          },
          {
            id: 'res-borderline',
            title: 'Borderline',
            content: (
              <div>
                <span className="font-mono text-[10px] uppercase text-[var(--muted)]">Borderline</span>
                <p className="mt-1 font-display text-[30px] leading-none tabular-nums" style={{ color: 'var(--status-amber-text)' }}>
                  {buckets.brd.length}
                </p>
              </div>
            ),
          },
          {
            id: 'res-rejected',
            title: 'Rejected',
            content: (
              <div>
                <span className="font-mono text-[10px] uppercase text-[var(--muted)]">Rejected</span>
                <p className="mt-1 font-display text-[30px] leading-none tabular-nums" style={{ color: 'var(--status-red-text)' }}>
                  {buckets.rej.length}
                </p>
              </div>
            ),
          },
          {
            id: 'res-avg',
            title: 'Avg Score',
            content: (
              <div>
                <span className="font-mono text-[10px] uppercase text-[var(--muted)]">Avg Score</span>
                <p className="mt-1 font-display text-[30px] leading-none tabular-nums">
                  {buckets.avg !== null ? `${buckets.avg}%` : '—'}
                </p>
              </div>
            ),
          },
        ]}
      />

      {/* Collapsible Customize Panel */}
      {showCustomize && (
        <MagicBentoPanel className="mt-4" bodyClassName="p-5" radius={12} style={{ '--mb-edge': 'var(--accent)' } as CSSProperties}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
            <h2 className="font-sans text-[15px] font-semibold">
              Customize Thresholds, Fields &amp; Report Layout
            </h2>
            <button
              type="button"
              disabled={savingConfig}
              onClick={handleSaveSettings}
              className="r1-btn-primary h-[34px] px-4 text-[12px]"
            >
              {savingConfig ? 'Saving...' : 'Save customization'}
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-4">
            <div>
              <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">
                Selected Cutoff (pts)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={selCutoff}
                onChange={(e) => setSelCutoff(Number(e.target.value))}
                className="mt-1 h-[36px] w-full rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 font-mono text-[13px]"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">
                Borderline Cutoff (pts)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={brdCutoff}
                onChange={(e) => setBrdCutoff(Number(e.target.value))}
                className="mt-1 h-[36px] w-full rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 font-mono text-[13px]"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">
                Sort Order
              </label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortMode)}
                className="mt-1 h-[36px] w-full rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[12px]"
              >
                <option value="score_desc">Highest Score First</option>
                <option value="score_asc">Lowest Score First</option>
                <option value="name_asc">Name A-Z</option>
                <option value="recent">Most Recent</option>
              </select>
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">
                Custom Heading
              </label>
              <input
                type="text"
                value={reportTitle}
                onChange={(e) => setReportTitle(e.target.value)}
                placeholder="Official Merit Report"
                className="mt-1 h-[36px] w-full rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[12px]"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-5 font-mono text-[11px]">
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={showSections.selected}
                onChange={(e) => setShowSections((p) => ({ ...p, selected: e.target.checked }))}
              />
              Show Selected
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={showSections.borderline}
                onChange={(e) => setShowSections((p) => ({ ...p, borderline: e.target.checked }))}
              />
              Show Borderline
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={showSections.rejected}
                onChange={(e) => setShowSections((p) => ({ ...p, rejected: e.target.checked }))}
              />
              Show Rejected
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={showSections.pending}
                onChange={(e) => setShowSections((p) => ({ ...p, pending: e.target.checked }))}
              />
              Show Pending
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={showFields.skills}
                onChange={(e) => setShowFields((p) => ({ ...p, skills: e.target.checked }))}
              />
              Skill Chips
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={showFields.proctor}
                onChange={(e) => setShowFields((p) => ({ ...p, proctor: e.target.checked }))}
              />
              Proctoring Telemetry
            </label>
          </div>
        </MagicBentoPanel>
      )}

      {/* Search + Bucket Filter */}
      <div className="mt-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <PillNav
            tabs
            layout="joined"
            size="sm"
            surface="solid"
            itemStyle="text"
            hoverEffect="glide"
            indicator="pill"
            accent
            intro={false}
            collapse="auto"
            ariaLabel="Filter results by merit bucket"
            activeValue={categoryFilter}
            items={(['all', 'selected', 'borderline', 'rejected', 'pending'] as const).map(
              (cat) => ({
                value: cat,
                label: `${cat.toUpperCase()} (${
                  cat === 'all'
                    ? rows.length
                    : rows.filter((r) => classifyLive(r) === cat).length
                })`,
              }),
            )}
            onValueChange={(nextCat) =>
              setCategoryFilter(nextCat as typeof categoryFilter)
            }
          />
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search candidate or note..."
              className="h-[38px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--surface)] pr-3 pl-9 text-[13px]"
            />
          </div>
          <button
            type="button"
            onClick={loadData}
            aria-label="Refresh results"
            className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {loading ? (
        <p className="mt-6 font-mono text-[13px] text-[var(--muted)]">
          Loading candidate ranking...
        </p>
      ) : processed.length === 0 ? (
        <MagicBentoPanel className="mt-6" bodyClassName="p-8 text-center text-[14px] text-[var(--muted)]" radius={12}>
          No candidates in this ranking bucket yet.
        </MagicBentoPanel>
      ) : (
        <div className="mt-6 space-y-8">
          {showSections.selected &&
            renderSection(
              '1. Selected Candidates',
              buckets.sel,
              'var(--status-green-text)',
              'var(--status-green-bg)',
            )}
          {showSections.borderline &&
            renderSection(
              '2. Borderline / Panel Review',
              buckets.brd,
              'var(--status-amber-text)',
              'var(--status-amber-bg)',
            )}
          {showSections.rejected &&
            renderSection(
              '3. Rejected & Disqualified',
              buckets.rej,
              'var(--status-red-text)',
              'var(--status-red-bg)',
            )}
          {showSections.pending &&
            renderSection(
              '4. Pending Invitations',
              buckets.pen,
              'var(--muted)',
              'var(--surface-subtle)',
            )}
        </div>
      )}

      {activeReport && (
        <CandidateDossierModal
          data={activeReport}
          onClose={() => setActiveReport(null)}
          onUpdated={loadData}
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
