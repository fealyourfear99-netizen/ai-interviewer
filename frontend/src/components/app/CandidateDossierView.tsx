import { ModalDialog } from '@/components/ModalDialog';
import { useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  Cpu,
  FileCheck2,
  Lightbulb,
  Quote,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import MagicBento, { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import type { DsaSubmissionEntry } from '@/types/app';

export interface DossierEvidenceItem {
  quote?: string;
  turn?: number;
  verified_in_transcript?: boolean;
}

export interface DossierReportSkill {
  skill?: string;
  name?: string;
  score?: number;
  max_score?: number;
  confidence?: string | number;
  evidence?: string | DossierEvidenceItem | Array<string | DossierEvidenceItem>;
  quote?: string;
  notes?: string;
  gaps?: string[];
}

export interface QuestionEvaluationItem {
  question_turn?: number;
  skill?: string;
  question?: string;
  candidate_answer?: string;
  correctness?: string;
  correctness_level?: number;
  coverage_score?: number;
  covered_points?: string[];
  missing_points?: string[];
  technical_notes?: string;
}

export interface ResumeClaimItem {
  claim?: string;
  status?: string;
}

export interface ProctorViolationItem {
  time?: string;
  reason?: string;
  warningNumber?: number;
}

export interface DossierReportData {
  overall_score?: number;
  candidate_verdict?: string;
  recommendation?: string;
  summary?: string;
  overall_summary?: string;
  hiring_clarification?: string;
  strengths?: string[];
  concerns?: string[];
  red_flags?: string[];
  disqualified?: boolean;
  disqualified_reason?: string;
  proctor_violations?: ProctorViolationItem[];
  question_evaluations?: QuestionEvaluationItem[];
  resume_claims?: ResumeClaimItem[];
  dsa_evaluation?: {
    problem_id?: string;
    problem_title?: string;
    language?: string;
    question_mode?: string;
    verdict?: string;
    passed_tests?: number;
    total_tests?: number;
    runtime_ms?: number;
    time_limit_ms?: number;
    memory_mb?: number;
    memory_limit_mb?: number;
    submissions?: Record<string, DsaSubmissionEntry>;
  } | null;
  skills?: DossierReportSkill[];
  dimensions?: Record<string, number>;
}

export interface DossierTurn {
  idx?: number;
  role: string;
  text: string;
  skill?: string;
  level?: string;
  created_at?: string;
}

export interface ProctorSnapshotItem {
  id: string;
  reason: string;
  image_data: string;
  created_at?: string;
}

export interface CodeHistoryFrame {
  t?: string | number;
  code?: string;
  lang?: string;
  pasteDelta?: number;
}

export interface DossierInterview {
  id: string;
  candidate_id?: string;
  job_title?: string;
  company_name?: string;
  candidate_name?: string;
  candidate_email?: string;
  candidate_phone?: string;
  state?: string;
  started_at?: string;
  ended_at?: string;
  proctor_warnings?: number;
  disqualified_reason?: string | null;
  manual_decision?: string | null;
  reviewed_by?: string | null;
  reviewer_note?: string | null;
  dsa_result?: {
    problemTitle?: string;
    lang?: string;
    verdict?: string;
    passedCount?: number;
    totalCount?: number;
    runtimeMs?: number;
    timeLimitMs?: number;
    memoryMb?: number;
    memoryLimitMb?: number;
    code?: string;
    submissions?: Record<string, DsaSubmissionEntry>;
  } | null;
}

interface CandidateDossierViewProps {
  interview: DossierInterview;
  report: DossierReportData | null;
  turns: DossierTurn[];
  snapshots?: ProctorSnapshotItem[];
  codeHistory?: CodeHistoryFrame[];
  hidePii?: boolean;
}

function normalizeEvidenceList(
  item: DossierReportSkill,
): Array<{ quote: string; turn?: number; verified?: boolean }> {
  const out: Array<{ quote: string; turn?: number; verified?: boolean }> = [];
  const raw = item.evidence ?? item.quote ?? item.notes;
  if (!raw) return out;
  const list = Array.isArray(raw) ? raw : [raw];
  for (const entry of list) {
    if (typeof entry === 'string' && entry.trim()) {
      out.push({ quote: entry.trim() });
    } else if (entry && typeof entry === 'object' && 'quote' in entry && entry.quote) {
      out.push({
        quote: String(entry.quote).trim(),
        turn: typeof entry.turn === 'number' ? entry.turn : undefined,
        verified: Boolean(entry.verified_in_transcript),
      });
    }
  }
  return out;
}

function verdictStyle(verdict: string | undefined): { color: string; bg: string } {
  const v = (verdict || '').toLowerCase();
  if (v.includes('disqual') || v.includes('reject') || v.includes('not_recommended') || v === 'no') {
    return { color: 'var(--status-red-text)', bg: 'var(--status-red-bg)' };
  }
  if (v.includes('strong') || v.includes('select') || v.includes('recommend') || v.includes('advance') || v.includes('hire')) {
    if (v.includes('potential') || v.includes('border') || v.includes('maybe')) {
      return { color: 'var(--status-amber-text)', bg: 'var(--status-amber-bg)' };
    }
    return { color: 'var(--status-green-text)', bg: 'var(--status-green-bg)' };
  }
  if (v.includes('border') || v.includes('hold') || v.includes('maybe') || v.includes('potential')) {
    return { color: 'var(--status-amber-text)', bg: 'var(--status-amber-bg)' };
  }
  return { color: 'var(--muted)', bg: 'var(--surface-subtle)' };
}

function classifySnapshot(reason: string, idx: number): {
  kind: 'violation' | 'heartbeat';
  label: string;
} {
  const low = (reason || '').toLowerCase();
  const isViolation =
    low.includes('violation') ||
    low.includes('multiple') ||
    low.includes('phone') ||
    low.includes('tab') ||
    low.includes('away') ||
    low.includes('no_face') ||
    low.includes('no face');
  if (isViolation) {
    return { kind: 'violation', label: reason || 'Proctor Flag' };
  }
  if (idx === 0 || low.includes('baseline')) {
    return { kind: 'heartbeat', label: reason || 'Baseline Check' };
  }
  return { kind: 'heartbeat', label: reason || 'Heartbeat Check' };
}

export function CandidateDossierView({
  interview,
  report,
  turns,
  snapshots = [],
  codeHistory = [],
  hidePii = false,
}: CandidateDossierViewProps) {
  const [snapFilter, setSnapFilter] = useState<'all' | 'violation' | 'heartbeat'>('all');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [replayIdx, setReplayIdx] = useState<number>(Math.max(0, codeHistory.length - 1));

  const overallScore =
    typeof report?.overall_score === 'number'
      ? Math.round(report.overall_score)
      : interview.state === 'disqualified'
        ? 0
        : null;
  const verdictLabel =
    interview.state === 'disqualified' || report?.disqualified
      ? 'DISQUALIFIED'
      : report?.recommendation || report?.candidate_verdict || 'PENDING REVIEW';
  const badgeStyle = verdictStyle(verdictLabel);

  const skillEntries: DossierReportSkill[] =
    Array.isArray(report?.skills) && report.skills.length > 0
      ? report.skills
      : report?.dimensions
        ? Object.entries(report.dimensions).map(([k, val]) => ({
            skill: k,
            score: Number(val),
            max_score: 100,
          }))
        : [];

  const questionEvals = Array.isArray(report?.question_evaluations)
    ? report.question_evaluations
    : [];
  const redFlags = Array.isArray(report?.red_flags) ? report.red_flags : [];
  const proctorViolations = Array.isArray(report?.proctor_violations)
    ? report.proctor_violations
    : [];
  const resumeClaims = Array.isArray(report?.resume_claims) ? report.resume_claims : [];

  const classifiedSnaps = snapshots.map((s, idx) => ({
    ...s,
    idx,
    ...classifySnapshot(s.reason, idx),
  }));
  const filteredSnaps = classifiedSnaps.filter(
    (s) => snapFilter === 'all' || s.kind === snapFilter,
  );
  const violationsCount = classifiedSnaps.filter((s) => s.kind === 'violation').length;
  const heartbeatsCount = classifiedSnaps.filter((s) => s.kind === 'heartbeat').length;

  let integrityScore = 100;
  let integrityStatus = 'Verified Clean';
  if (interview.state === 'disqualified' || (interview.proctor_warnings || 0) >= 3) {
    integrityScore = 0;
    integrityStatus = 'Disqualified (Security Breach)';
  } else if ((interview.proctor_warnings || 0) === 2 || violationsCount >= 3) {
    integrityScore = 45;
    integrityStatus = 'High Risk';
  } else if ((interview.proctor_warnings || 0) === 1 || violationsCount > 0) {
    integrityScore = 75;
    integrityStatus = 'Moderate Caution';
  }

  const dsaEval = report?.dsa_evaluation;
  const dsaSubmissions = dsaEval?.submissions
    ? Object.values(dsaEval.submissions)
    : interview.dsa_result?.submissions
      ? Object.values(interview.dsa_result.submissions)
      : [];

  const activeFrame =
    codeHistory.length > 0
      ? codeHistory[Math.min(replayIdx, codeHistory.length - 1)]
      : null;

  return (
    <MagicBentoPanel radius={12}>
      {/* Docket Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.08em]"
        style={{ backgroundColor: 'var(--code-surface)', color: 'var(--code-muted)' }}
      >
        <span>Evaluation Dossier · {(interview.id || '').slice(0, 14)}</span>
        <span className="inline-flex flex-wrap items-center gap-3">
          {interview.company_name && <span>{interview.company_name}</span>}
          {interview.manual_decision && (
            <span className="rounded bg-white/10 px-2 py-0.5 text-white">
              Decision: {interview.manual_decision}
            </span>
          )}
          {interview.ended_at && (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {new Date(interview.ended_at).toLocaleDateString()}
            </span>
          )}
        </span>
      </div>

      {/* Candidate Identity Bar */}
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border)] bg-[var(--surface-subtle)] px-6 py-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-[32px] leading-none text-[var(--text)]">
            {interview.candidate_name || 'Candidate'}
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-[12px] text-[var(--muted)]">
            {interview.job_title && <span>{interview.job_title}</span>}
            {!hidePii && interview.candidate_email && <span>· {interview.candidate_email}</span>}
            {!hidePii && interview.candidate_phone && <span>· {interview.candidate_phone}</span>}
            {hidePii && <span>· PII masked</span>}
          </div>
          {interview.reviewer_note && (
            <p className="mt-2 font-mono text-[12px] text-[var(--text)]">
              Reviewer note ({interview.reviewed_by || 'Recruiter'}): {interview.reviewer_note}
            </p>
          )}
        </div>

        <div className="flex items-center gap-4">
          {overallScore !== null && (
            <div className="text-left sm:text-right">
              <span className="block font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--muted)]">
                Score
              </span>
              <span className="font-display text-[36px] leading-none text-[var(--text)] tabular-nums">
                {overallScore}
                <span className="font-mono text-[14px] text-[var(--muted)]"> / 100</span>
              </span>
            </div>
          )}
          <span
            className="inline-flex items-center rounded-full px-3.5 py-1.5 font-mono text-[12px] font-semibold uppercase tracking-[0.05em]"
            style={{ color: badgeStyle.color, backgroundColor: badgeStyle.bg }}
          >
            {verdictLabel}
          </span>
        </div>
      </div>

      {/* Security Breach / Disqualification Banner */}
      {(report?.disqualified || proctorViolations.length > 0 || interview.disqualified_reason) && (
        <div
          className="border-b border-[var(--border)] px-6 py-4"
          style={{
            backgroundColor: 'var(--status-red-bg)',
            color: 'var(--status-red-text)',
          }}
        >
          <p className="inline-flex items-center gap-2 font-mono text-[12px] font-semibold uppercase">
            <ShieldAlert className="h-4 w-4" />
            Proctoring Security Alert
          </p>
          {interview.disqualified_reason && (
            <p className="mt-1 text-[14px] font-semibold">{interview.disqualified_reason}</p>
          )}
          {proctorViolations.length > 0 && (
            <ul className="mt-2 list-disc space-y-0.5 pl-5 font-mono text-[12px]">
              {proctorViolations.map((v, i) => (
                <li key={i}>
                  [{v.time || 'Logged'}] Warning {v.warningNumber ?? i + 1}: {v.reason}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Red Flags Banner */}
      {redFlags.length > 0 && (
        <div
          className="border-b border-[var(--border)] px-6 py-3.5"
          style={{
            backgroundColor: 'var(--status-red-bg)',
            color: 'var(--status-red-text)',
          }}
        >
          <p className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase">
            <AlertTriangle className="h-3.5 w-3.5" /> Critical Red Flags ({redFlags.length})
          </p>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-[13px]">
            {redFlags.map((flag, i) => (
              <li key={i}>{flag}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Body Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Summary, Skills, Code Judge, Claims, Question Audits */}
        <div className="space-y-6 border-b border-[var(--border)] p-6 lg:col-span-6 lg:border-r lg:border-b-0">
          {report?.hiring_clarification && (
            <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-4">
              <p className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--accent)]">
                <Lightbulb className="h-3.5 w-3.5" />
                AI Hiring Clarification
              </p>
              <p className="mt-1.5 text-[14px] leading-[1.6] text-[var(--text)]">
                {report.hiring_clarification}
              </p>
            </div>
          )}

          <div>
            <h3 className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
              Evaluation Summary
            </h3>
            <p className="mt-2.5 text-[15px] leading-[1.65] text-[var(--text)]">
              {report?.overall_summary ||
                report?.summary ||
                report?.hiring_clarification ||
                'Automated AI rubric evaluation completed cleanly.'}
            </p>
          </div>

          {skillEntries.length > 0 && (
            <div className="space-y-3">
              <h3 className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
                Rubric Dimensions &amp; Verified Quotes
              </h3>
              <MagicBento
                columns={2}
                minCellWidth={190}
                rowHeight={112}
                autoHeight
                interactive
                enableTilt
                intro={false}
                textAutoHide={false}
                gap={12}
                radius={12}
                items={skillEntries.map((item, idx) => {
                  const rawScore = Number(item.score ?? 0);
                  const maxVal =
                    item.max_score || (rawScore <= 5 ? 5 : rawScore <= 10 ? 10 : 100);
                  const pct = Math.min(100, Math.max(0, Math.round((rawScore / maxVal) * 100)));
                  const quotes = normalizeEvidenceList(item);
                  return {
                    id: `${item.skill || item.name || idx}`,
                    title: item.skill || item.name || `Dimension ${idx + 1}`,
                    content: (
                      <div>
                        <div className="mb-1.5 flex items-center justify-between gap-2 text-[14px]">
                          <span className="font-semibold text-[var(--text)]">
                            {item.skill || item.name || `Dimension ${idx + 1}`}
                          </span>
                          <span className="font-mono text-[13px] font-semibold text-[var(--text)] tabular-nums">
                            {rawScore}
                            {maxVal <= 10 ? ` / ${maxVal}` : '%'}
                            {item.confidence ? ` · ${item.confidence}` : ''}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${pct}%`, backgroundColor: 'var(--accent)' }}
                          />
                        </div>
                        {quotes.map((ev, qIdx) => (
                          <p
                            key={qIdx}
                            className="mt-2 flex items-start gap-1.5 font-mono text-[12px] text-[var(--muted)]"
                          >
                            <Quote className="mt-0.5 h-3 w-3 shrink-0 text-[var(--accent)]" />
                            <span>
                              &ldquo;{ev.quote}&rdquo;
                              {ev.turn ? ` (Turn ${ev.turn})` : ''}
                              {ev.verified ? ' · Verified' : ''}
                            </span>
                          </p>
                        ))}
                        {Array.isArray(item.gaps) && item.gaps.length > 0 && (
                          <p className="mt-1.5 font-mono text-[11px] text-[var(--status-amber-text)]">
                            Gaps: {item.gaps.join('; ')}
                          </p>
                        )}
                      </div>
                    ),
                  };
                })}
              />
            </div>
          )}

          {/* Server Code Judge Evaluation */}
          {(dsaEval || interview.dsa_result) && (
            <div className="space-y-3 border-t border-[var(--border)] pt-5">
              <h3 className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
                <Cpu className="h-3.5 w-3.5 text-[var(--accent)]" />
                Server Code Judge Evaluation
              </h3>
              <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3.5 text-[13px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-[var(--text)]">
                    {dsaEval?.problem_title ||
                      interview.dsa_result?.problemTitle ||
                      'Coding Challenge'}{' '}
                    ({(dsaEval?.language || interview.dsa_result?.lang || 'code').toUpperCase()})
                  </strong>
                  <span
                    className="rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold"
                    style={{
                      color:
                        (dsaEval?.verdict || interview.dsa_result?.verdict) === 'ACCEPTED'
                          ? 'var(--status-green-text)'
                          : 'var(--status-amber-text)',
                      backgroundColor:
                        (dsaEval?.verdict || interview.dsa_result?.verdict) === 'ACCEPTED'
                          ? 'var(--status-green-bg)'
                          : 'var(--status-amber-bg)',
                    }}
                  >
                    {dsaEval?.verdict || interview.dsa_result?.verdict || 'SUBMITTED'} ·{' '}
                    {dsaEval?.passed_tests ?? interview.dsa_result?.passedCount ?? 0}/
                    {dsaEval?.total_tests ?? interview.dsa_result?.totalCount ?? 0} passed
                  </span>
                </div>
                {(dsaEval?.runtime_ms !== undefined || interview.dsa_result?.runtimeMs !== undefined) && (
                  <p className="mt-1.5 font-mono text-[11px] text-[var(--muted)]">
                    Runtime: {dsaEval?.runtime_ms ?? interview.dsa_result?.runtimeMs ?? 0} ms /{' '}
                    {dsaEval?.time_limit_ms ?? interview.dsa_result?.timeLimitMs ?? 2000} ms · Memory:{' '}
                    {dsaEval?.memory_mb ?? interview.dsa_result?.memoryMb ?? 0} MB /{' '}
                    {dsaEval?.memory_limit_mb ?? interview.dsa_result?.memoryLimitMb ?? 256} MB
                  </p>
                )}
                {dsaSubmissions.length > 1 && (
                  <div className="mt-2.5 space-y-1.5 border-t border-[var(--border)] pt-2">
                    {dsaSubmissions.map((sub, i) => (
                      <div
                        key={i}
                        className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[var(--muted)]"
                      >
                        <span className="text-[var(--text)]">
                          {sub.problemTitle || `Problem #${sub.problemId}`} ({sub.lang})
                        </span>
                        <span>
                          {sub.verdict} · {sub.passedCount ?? 0}/{sub.totalCount ?? 0} ·{' '}
                          {sub.runtimeMs ?? 0}ms
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Integrity & Proctoring Telemetry Summary */}
          <div className="space-y-3 border-t border-[var(--border)] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
                Proctoring Integrity Audit
              </h3>
              <span
                className="rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold"
                style={{
                  color:
                    integrityScore >= 75
                      ? 'var(--status-green-text)'
                      : integrityScore > 0
                        ? 'var(--status-amber-text)'
                        : 'var(--status-red-text)',
                  backgroundColor:
                    integrityScore >= 75
                      ? 'var(--status-green-bg)'
                      : integrityScore > 0
                        ? 'var(--status-amber-bg)'
                        : 'var(--status-red-bg)',
                }}
              >
                {integrityScore}/100 · {integrityStatus}
              </span>
            </div>

            <div className="divide-y divide-[var(--border)] rounded-[8px] border border-[var(--border)] bg-[var(--bg)] text-[13px]">
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                <span className="text-[var(--muted)]">Integrity warnings</span>
                <span
                  className="inline-flex items-center gap-1.5 font-mono font-semibold"
                  style={{
                    color:
                      (interview.proctor_warnings || 0) === 0
                        ? 'var(--status-green-text)'
                        : 'var(--status-amber-text)',
                  }}
                >
                  {(interview.proctor_warnings || 0) === 0 ? (
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {interview.proctor_warnings || 0} flagged
                </span>
              </div>
              {interview.disqualified_reason && (
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <span className="text-[var(--muted)]">Disqualification</span>
                  <span
                    className="inline-flex items-center gap-1.5 font-mono font-semibold"
                    style={{ color: 'var(--status-red-text)' }}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    {interview.disqualified_reason}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Resume Claim Verification */}
          {resumeClaims.length > 0 && (
            <div className="space-y-2.5 border-t border-[var(--border)] pt-5">
              <h3 className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
                <FileCheck2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                Resume Claim Verification
              </h3>
              <div className="divide-y divide-[var(--border)] rounded-[8px] border border-[var(--border)] bg-[var(--bg)] text-[13px]">
                {resumeClaims.map((c, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-3 px-3.5 py-2">
                    <span className="text-[var(--text)]">{c.claim}</span>
                    <span className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[10px] uppercase">
                      {c.status || 'checked'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Question-by-Question Correctness & Coverage */}
          {questionEvals.length > 0 && (
            <div className="space-y-3 border-t border-[var(--border)] pt-5">
              <h3 className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
                Question-by-Question Audit ({questionEvals.length})
              </h3>
              <div className="space-y-3">
                {questionEvals.map((q, idx) => {
                  const lvl = q.correctness_level ?? 2;
                  const good = lvl >= 3;
                  const partial = lvl === 2;
                  return (
                    <div
                      key={idx}
                      className="rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3.5 text-[13px]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold uppercase text-[var(--accent)]">
                          Q{q.question_turn ?? idx + 1} · {q.skill || 'Core'}
                        </span>
                        <span
                          className="rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase"
                          style={{
                            color: good
                              ? 'var(--status-green-text)'
                              : partial
                                ? 'var(--status-amber-text)'
                                : 'var(--status-red-text)',
                            backgroundColor: good
                              ? 'var(--status-green-bg)'
                              : partial
                                ? 'var(--status-amber-bg)'
                                : 'var(--status-red-bg)',
                          }}
                        >
                          {q.correctness || 'Evaluated'} · {q.coverage_score ?? 0}% coverage
                        </span>
                      </div>
                      <p className="mt-1.5 font-semibold text-[var(--text)]">{q.question}</p>
                      {q.candidate_answer && (
                        <p className="mt-1.5 border-l-2 border-[var(--border-strong)] pl-2.5 text-[12px] italic text-[var(--muted)]">
                          &ldquo;{q.candidate_answer}&rdquo;
                        </p>
                      )}
                      {((q.covered_points && q.covered_points.length > 0) ||
                        (q.missing_points && q.missing_points.length > 0)) && (
                        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <div className="rounded border border-[var(--border)] bg-[var(--surface)] p-2 text-[11px]">
                            <span className="font-mono font-semibold text-[var(--status-green-text)]">
                              Covered ({q.covered_points?.length || 0})
                            </span>
                            <ul className="mt-1 space-y-0.5 text-[var(--muted)]">
                              {(q.covered_points || []).map((pt, pIdx) => (
                                <li key={pIdx}>+ {pt}</li>
                              ))}
                            </ul>
                          </div>
                          <div className="rounded border border-[var(--border)] bg-[var(--surface)] p-2 text-[11px]">
                            <span className="font-mono font-semibold text-[var(--status-red-text)]">
                              Missing ({q.missing_points?.length || 0})
                            </span>
                            <ul className="mt-1 space-y-0.5 text-[var(--muted)]">
                              {(q.missing_points || []).length > 0 ? (
                                (q.missing_points || []).map((pt, pIdx) => <li key={pIdx}>- {pt}</li>)
                              ) : (
                                <li>All key requirements covered</li>
                              )}
                            </ul>
                          </div>
                        </div>
                      )}
                      {q.technical_notes && (
                        <p className="mt-2 font-mono text-[11px] text-[var(--muted)]">
                          Audit notes: {q.technical_notes}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Snapshots, Code Playback, Verbatim Transcript */}
        <div className="space-y-6 p-6 lg:col-span-6">
          {/* Forensic Webcam Snapshots Gallery */}
          {classifiedSnaps.length > 0 && (
            <div className="space-y-3 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--text)]">
                  <Camera className="h-3.5 w-3.5 text-[var(--accent)]" />
                  Webcam Evidence Timeline ({classifiedSnaps.length})
                </span>
                <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSnapFilter('all')}
                    className="rounded border px-2 py-0.5"
                    style={{
                      borderColor: snapFilter === 'all' ? 'var(--accent)' : 'var(--border)',
                      backgroundColor:
                        snapFilter === 'all' ? 'var(--accent-tint)' : 'var(--surface)',
                    }}
                  >
                    All ({classifiedSnaps.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSnapFilter('violation')}
                    className="rounded border px-2 py-0.5"
                    style={{
                      borderColor: snapFilter === 'violation' ? 'var(--accent)' : 'var(--border)',
                      backgroundColor:
                        snapFilter === 'violation' ? 'var(--accent-tint)' : 'var(--surface)',
                      color: violationsCount > 0 ? 'var(--status-red-text)' : undefined,
                    }}
                  >
                    Flags ({violationsCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSnapFilter('heartbeat')}
                    className="rounded border px-2 py-0.5"
                    style={{
                      borderColor: snapFilter === 'heartbeat' ? 'var(--accent)' : 'var(--border)',
                      backgroundColor:
                        snapFilter === 'heartbeat' ? 'var(--accent-tint)' : 'var(--surface)',
                    }}
                  >
                    Heartbeats ({heartbeatsCount})
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {filteredSnaps.slice(0, 18).map((snap) => (
                  <button
                    key={snap.id || snap.idx}
                    type="button"
                    onClick={() => setLightboxIdx(snap.idx)}
                    className="overflow-hidden rounded-[8px] border text-left transition-transform hover:-translate-y-0.5"
                    style={{
                      borderColor:
                        snap.kind === 'violation' ? 'var(--status-red-text)' : 'var(--border)',
                      backgroundColor: 'var(--surface)',
                    }}
                  >
                    <div className="h-[84px] w-full bg-black">
                      <img
                        src={snap.image_data}
                        alt={snap.label}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="px-2 py-1.5 font-mono text-[10px]">
                      <span
                        className="block truncate font-semibold"
                        style={{
                          color:
                            snap.kind === 'violation'
                              ? 'var(--status-red-text)'
                              : 'var(--text)',
                        }}
                      >
                        {snap.label}
                      </span>
                      {snap.created_at && (
                        <span className="text-[var(--muted)]">
                          {new Date(snap.created_at).toLocaleTimeString()}
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Code History Replay */}
          {codeHistory.length > 0 && activeFrame && (
            <div className="space-y-2.5 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--text)]">
                  <Code2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                  Code Playback ({codeHistory.length} frames)
                </span>
                <span className="font-mono text-[11px] text-[var(--muted)]">
                  Frame {Math.min(replayIdx, codeHistory.length - 1) + 1}/{codeHistory.length}
                  {(activeFrame.pasteDelta || 0) >= 120
                    ? ` · Paste +${activeFrame.pasteDelta} chars`
                    : ''}
                </span>
              </div>
              {codeHistory.length > 1 && (
                <input
                  type="range"
                  min={0}
                  max={codeHistory.length - 1}
                  value={Math.min(replayIdx, codeHistory.length - 1)}
                  onChange={(e) => setReplayIdx(Number(e.target.value))}
                  aria-label="Scrub candidate code playback frame"
                  className="w-full accent-[var(--accent)]"
                />
              )}
              <pre
                className="max-h-[200px] overflow-auto rounded-[8px] p-3 font-mono text-[12px]"
                style={{
                  backgroundColor: 'var(--code-surface)',
                  color: '#f5f2eb',
                }}
              >
                {activeFrame.code || '// Empty draft'}
              </pre>
            </div>
          )}

          {/* Verbatim Transcript */}
          <div>
            <h3 className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)]">
              Interview Transcript ({turns.length} turns)
            </h3>

            <div className="mt-3 max-h-[540px] space-y-3 overflow-y-auto pr-1">
              {turns.length === 0 ? (
                <p className="text-[14px] text-[var(--muted)]">
                  No transcript turns recorded for this session yet.
                </p>
              ) : (
                turns.map((turn, idx) => {
                  const isCandidate = turn.role === 'candidate' || turn.role === 'user';
                  return (
                    <div
                      key={`${turn.idx ?? idx}`}
                      className="rounded-[8px] border border-[var(--border)] p-3.5"
                      style={{
                        backgroundColor: isCandidate ? 'var(--bg)' : 'var(--surface-subtle)',
                      }}
                    >
                      <div className="mb-1 flex items-center justify-between font-mono text-[11px] text-[var(--muted)]">
                        <span className="font-semibold text-[var(--text)]">
                          {isCandidate ? interview.candidate_name || 'Candidate' : 'RoundOne AI'}
                        </span>
                        <span>
                          Turn {turn.idx ?? idx + 1}
                          {turn.skill ? ` · ${turn.skill}` : ''}
                        </span>
                      </div>
                      <p className="text-[14px] leading-[1.6] text-[var(--text)]">{turn.text}</p>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Snapshot Lightbox Modal */}
      {lightboxIdx !== null && classifiedSnaps[lightboxIdx] && (
        <ModalDialog
          onCloseRequest={() => setLightboxIdx(null)}
          aria-label="Proctoring snapshot"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightboxIdx(null)}
        >
          <div
            className="w-full max-w-[760px] rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface)] p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="font-mono text-[12px]">
                <strong>{classifiedSnaps[lightboxIdx].label}</strong>
                {classifiedSnaps[lightboxIdx].created_at && (
                  <span className="ml-2 text-[var(--muted)]">
                    {new Date(classifiedSnaps[lightboxIdx].created_at).toLocaleString()}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                aria-label="Close snapshot viewer"
                className="inline-flex h-8 w-8 items-center justify-center rounded border border-[var(--border)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-hidden rounded-[8px] bg-black">
              <img
                src={classifiedSnaps[lightboxIdx].image_data}
                alt={classifiedSnaps[lightboxIdx].label}
                className="mx-auto max-h-[65vh] object-contain"
              />
            </div>
            <div className="mt-3 flex items-center justify-between font-mono text-[12px]">
              <button
                type="button"
                disabled={lightboxIdx <= 0}
                onClick={() => setLightboxIdx((prev) => Math.max(0, (prev ?? 0) - 1))}
                className="inline-flex items-center gap-1 rounded border border-[var(--border)] px-3 py-1 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" /> Previous
              </button>
              <span className="text-[var(--muted)]">
                Frame {lightboxIdx + 1} / {classifiedSnaps.length}
              </span>
              <button
                type="button"
                disabled={lightboxIdx >= classifiedSnaps.length - 1}
                onClick={() =>
                  setLightboxIdx((prev) => Math.min(classifiedSnaps.length - 1, (prev ?? 0) + 1))
                }
                className="inline-flex items-center gap-1 rounded border border-[var(--border)] px-3 py-1 disabled:opacity-40"
              >
                Next <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </ModalDialog>
      )}
    </MagicBentoPanel>
  );
}
