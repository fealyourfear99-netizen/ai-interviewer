import { ModalDialog } from '@/components/ModalDialog';
import { useEffect, useState } from 'react';
import { RefreshCw, Search, ShieldAlert, X } from 'lucide-react';
import {
  CandidateDossierModal,
  type LoadedDossierPayload,
} from '@/components/app/CandidateDossierModal';
import { apiFetch } from '@/lib/api';
import type { EnrichedInterviewRow } from '@/types/app';

interface ResponsesDrawerProps {
  open: boolean;
  onClose: () => void;
  onCountChange?: (count: number) => void;
}

function resolveVerdictKey(row: EnrichedInterviewRow): string {
  if (row.state === 'disqualified' || row.report?.disqualified) return 'DISQUALIFIED';
  if (row.report?.candidate_verdict) return row.report.candidate_verdict;
  if (row.report?.recommendation === 'advance') return 'RECOMMENDED_HIRE';
  if (row.report?.recommendation === 'reject') return 'NOT_RECOMMENDED';
  if (row.report?.recommendation === 'maybe') return 'POTENTIAL_HIRE';
  if (row.state === 'completed' || row.state === 'report_ready') return 'POTENTIAL_HIRE';
  return 'PENDING';
}

export function ResponsesDrawer({ open, onClose, onCountChange }: ResponsesDrawerProps) {
  const [rows, setRows] = useState<EnrichedInterviewRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [verdictFilter, setVerdictFilter] = useState('all');
  const [activeDossier, setActiveDossier] = useState<LoadedDossierPayload | null>(null);

  const loadResponses = () => {
    setLoading(true);
    apiFetch<EnrichedInterviewRow[]>('/org/responses')
      .then((res) => {
        const list = Array.isArray(res) ? res : [];
        setRows(list);
        onCountChange?.(list.length);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (open) loadResponses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const q = search.trim().toLowerCase();
  const filtered = rows.filter((item) => {
    const matchQ =
      !q ||
      (item.candidate_name || '').toLowerCase().includes(q) ||
      (item.candidate_email || '').toLowerCase().includes(q) ||
      (item.job_title || '').toLowerCase().includes(q);
    if (!matchQ) return false;
    if (verdictFilter === 'all') return true;
    return resolveVerdictKey(item) === verdictFilter;
  });

  const openReport = async (interviewId: string) => {
    const data = await apiFetch<LoadedDossierPayload>(
      `/interviews/${encodeURIComponent(interviewId)}/report`,
    );
    setActiveDossier(data);
  };

  return (
    <>
      <ModalDialog
        onCloseRequest={onClose}
        
        aria-label="Candidate responses and scores drawer"
        className="fixed inset-0 z-50 flex justify-end bg-black/50"
        onClick={onClose}
      >
        <div
          className="flex h-full w-full max-w-[540px] flex-col border-l border-[var(--border-strong)] bg-[var(--bg)] shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-5 py-4">
            <div>
              <h2 className="font-display text-[24px] leading-none text-[var(--text)]">
                Responses &amp; Scores
              </h2>
              <p className="mt-1 font-mono text-[11px] text-[var(--muted)]">
                {rows.length} candidate session(s) across workspace
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadResponses}
                disabled={loading}
                aria-label="Refresh candidate responses"
                className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--bg)]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close responses drawer"
                className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--bg)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 border-b border-[var(--border)] bg-[var(--surface-subtle)] px-5 py-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search candidate or role..."
                className="h-[34px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--surface)] pr-3 pl-8 text-[12px]"
              />
            </div>
            <select
              value={verdictFilter}
              onChange={(e) => setVerdictFilter(e.target.value)}
              aria-label="Filter responses by verdict"
              className="h-[34px] rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-2.5 font-mono text-[11px]"
            >
              <option value="all">All Verdicts</option>
              <option value="RECOMMENDED_HIRE">Recommended Hire</option>
              <option value="POTENTIAL_HIRE">Potential Hire</option>
              <option value="NOT_RECOMMENDED">Not Recommended</option>
              <option value="DISQUALIFIED">Disqualified</option>
              <option value="PENDING">Pending</option>
            </select>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-5">
            {loading && rows.length === 0 ? (
              <p className="font-mono text-[12px] text-[var(--muted)]">
                Loading candidate responses and AI scores...
              </p>
            ) : filtered.length === 0 ? (
              <p className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-[13px] text-[var(--muted)]">
                No candidate responses match the current filter.
              </p>
            ) : (
              filtered.map((item) => {
                const verdictKey = resolveVerdictKey(item);
                const isDisq = verdictKey === 'DISQUALIFIED';
                const isRec = verdictKey === 'RECOMMENDED_HIRE';
                const isPot = verdictKey === 'POTENTIAL_HIRE';
                const isDone =
                  item.state === 'completed' ||
                  item.state === 'report_ready' ||
                  isDisq ||
                  Boolean(item.report_id);

                const toneColor = isDisq || verdictKey === 'NOT_RECOMMENDED'
                  ? 'var(--status-red-text)'
                  : isRec
                    ? 'var(--status-green-text)'
                    : isPot
                      ? 'var(--status-amber-text)'
                      : 'var(--muted)';

                const clarification = isDisq
                  ? item.disqualified_reason || 'Security termination triggered by proctoring.'
                  : item.summary ||
                    item.report?.hiring_clarification ||
                    item.report?.overall_summary ||
                    (isDone ? 'Evaluation dossier ready for review.' : 'Invite active · awaiting completion.');

                return (
                  <div
                    key={item.interview_id}
                    className="rounded-[10px] border border-[var(--border)] border-l-4 bg-[var(--surface)] p-4"
                    style={{ borderLeftColor: toneColor }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-semibold text-[var(--text)]">
                          {item.candidate_name}
                        </p>
                        <p className="truncate font-mono text-[11px] text-[var(--muted)]">
                          {item.candidate_email} · {item.job_title || 'Screen'}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-display text-[22px] leading-none tabular-nums" style={{ color: toneColor }}>
                          {typeof item.score === 'number' ? `${item.score}/100` : isDisq ? '0/100' : '—'}
                        </p>
                        <span className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] uppercase" style={{ color: toneColor }}>
                          {isDisq && <ShieldAlert className="h-3 w-3" />}
                          {verdictKey.replace(/_/g, ' ')}
                        </span>
                      </div>
                    </div>

                    <p className="mt-2.5 rounded-[6px] border border-[var(--border)] bg-[var(--bg)] p-2.5 text-[12px] leading-[1.5] text-[var(--text)]">
                      {clarification}
                    </p>

                    <div className="mt-3 flex items-center justify-between gap-2 font-mono text-[11px] text-[var(--muted)]">
                      <span>
                        {item.ended_at
                          ? `Completed ${new Date(item.ended_at).toLocaleDateString()}`
                          : 'Awaiting candidate'}
                      </span>
                      {isDone ? (
                        <button
                          type="button"
                          onClick={() => openReport(item.interview_id)}
                          className="r1-btn-primary h-[30px] px-3 text-[11px]"
                        >
                          Full Analysis
                        </button>
                      ) : (
                        <a
                          href={`/interview/${encodeURIComponent(item.interview_id)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="r1-btn-secondary h-[30px] px-3 text-[11px] no-underline"
                        >
                          Open Room
                        </a>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </ModalDialog>

      {activeDossier && (
        <CandidateDossierModal
          data={activeDossier}
          onClose={() => setActiveDossier(null)}
          onUpdated={loadResponses}
        />
      )}
    </>
  );
}
