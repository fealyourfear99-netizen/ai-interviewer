import { codingOutcome } from './codingOutcome';
import { ModalDialog } from '@/components/shared/ModalDialog';
import { X } from 'lucide-react';
import type { EnrichedInterviewRow } from '@/types/app';

interface CompareCandidatesModalProps {
  candidates: EnrichedInterviewRow[];
  onClose: () => void;
}

export function CompareCandidatesModal({ candidates, onClose }: CompareCandidatesModalProps) {
  if (candidates.length === 0) return null;

  const allSkills = Array.from(
    new Set(
      candidates.flatMap((c) => {
        const list = Array.isArray(c.skills)
          ? c.skills
          : Array.isArray(c.report?.skills)
            ? c.report.skills
            : [];
        return list.map((s) => s.skill || s.name || '').filter(Boolean);
      }),
    ),
  );

  return (
    <ModalDialog
      onCloseRequest={onClose}
      aria-label="Compare candidates"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-[1040px] overflow-y-auto rounded-[14px] border border-[var(--border-strong)] bg-[var(--surface)] p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="font-mono text-xs text-[var(--accent)]">Side-by-Side Calibration</p>
            <h2 className="mt-1 font-display text-[28px] leading-none text-[var(--text)]">
              Compare {candidates.length} Candidates
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison"
            className="inline-flex h-[36px] w-[36px] items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--bg)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-x-auto rounded-[10px] border border-[var(--border)]">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--bg)]">
                <th className="p-3 font-mono text-xs text-[var(--muted)]">Metric</th>
                {candidates.map((c) => (
                  <th
                    key={c.interview_id}
                    className="min-w-[180px] p-3 font-semibold text-[var(--text)]"
                  >
                    <div>{c.candidate_name}</div>
                    <div className="font-mono text-xs font-normal text-[var(--muted)]">
                      {c.job_title || c.candidate_email}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              <tr>
                <td className="p-3 font-mono text-xs text-[var(--muted)]">Overall Score</td>
                {candidates.map((c) => (
                  <td key={c.interview_id} className="p-3 font-display text-[26px] tabular-nums">
                    {typeof c.score === 'number' ? `${c.score}/100` : 'N/A'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-3 font-mono text-xs text-[var(--muted)]">Outcome / Verdict</td>
                {candidates.map((c) => (
                  <td key={c.interview_id} className="p-3 font-mono text-[12px] uppercase">
                    {c.manual_decision || c.verdict || c.category}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-3 font-mono text-xs text-[var(--muted)]">Duration</td>
                {candidates.map((c) => (
                  <td key={c.interview_id} className="p-3 font-mono text-[12px]">
                    {c.duration_seconds ? `${(c.duration_seconds / 60).toFixed(1)} min` : 'N/A'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-3 font-mono text-xs text-[var(--muted)]">Proctor Flags</td>
                {candidates.map((c) => (
                  <td key={c.interview_id} className="p-3 font-mono text-[12px]">
                    {c.proctor_warnings || 0} warning(s)
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-3 font-mono text-xs text-[var(--muted)]">Code Judge</td>
                {candidates.map((c) => (
                  <td key={c.interview_id} className="p-3 font-mono text-[12px]">
                    {c.dsa_result
                      ? codingOutcome(
                          c.dsa_result.verdict,
                          c.dsa_result.passedCount,
                          c.dsa_result.totalCount,
                        )
                      : 'Voice only'}
                  </td>
                ))}
              </tr>
              {allSkills.map((skillName) => (
                <tr key={skillName}>
                  <td className="p-3 font-mono text-xs text-[var(--muted)]">{skillName}</td>
                  {candidates.map((c) => {
                    const list = Array.isArray(c.skills)
                      ? c.skills
                      : Array.isArray(c.report?.skills)
                        ? c.report.skills
                        : [];
                    const found = list.find(
                      (s) => (s.skill || s.name || '').toLowerCase() === skillName.toLowerCase(),
                    );
                    return (
                      <td key={c.interview_id} className="p-3 font-mono text-[12px] tabular-nums">
                        {found && typeof found.score === 'number'
                          ? `${found.score}/${found.max_score || 5}`
                          : 'N/A'}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr>
                <td className="p-3 font-mono text-xs text-[var(--muted)]">AI Summary</td>
                {candidates.map((c) => (
                  <td
                    key={c.interview_id}
                    className="p-3 text-[12px] leading-[1.5] text-[var(--muted)]"
                  >
                    {c.summary || c.report?.hiring_clarification || 'No summary'}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </ModalDialog>
  );
}
