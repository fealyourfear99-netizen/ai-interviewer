import { CandidateReportEditor } from './CandidateReportEditor';
import { ModalDialog } from '@/components/ModalDialog';
import { useState, type FormEvent } from 'react';
import { Check, Download, FileText, Share2, Trash2, X } from 'lucide-react';
import {
  CandidateDossierView,
  type CodeHistoryFrame,
  type DossierInterview,
  type DossierReportData,
  type DossierTurn,
  type ProctorSnapshotItem,
} from '@/components/app/CandidateDossierView';
import { apiFetch } from '@/lib/api';

export interface LoadedDossierPayload {
  interview: DossierInterview;
  report: DossierReportData | null;
  turns: DossierTurn[];
  snapshots?: ProctorSnapshotItem[];
  code_history?: CodeHistoryFrame[];
}

interface CandidateDossierModalProps {
  data: LoadedDossierPayload;
  onClose: () => void;
  onUpdated?: () => void;
}

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function triggerDownload(content: string, mime: string, filename: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function CandidateDossierModal({
  data,
  onClose,
  onUpdated,
}: CandidateDossierModalProps) {
  const { interview, report, turns, snapshots = [], code_history = [] } = data;
  const [hidePii, setHidePii] = useState(false);
  const [expiresHours, setExpiresHours] = useState(168);
  const [shareUrl, setShareUrl] = useState('');
  const [decision, setDecision] = useState<'auto' | 'selected' | 'borderline' | 'rejected'>(
    (interview.manual_decision as 'selected' | 'borderline' | 'rejected') || 'auto',
  );
  const [reviewerNote, setReviewerNote] = useState(interview.reviewer_note || '');
  const [savingDecision, setSavingDecision] = useState(false);
  const [notice, setNotice] = useState('');

  const handleShare = async () => {
    const res = await apiFetch<{ token: string }>(
      `/interviews/${encodeURIComponent(interview.id)}/share`,
      {
        method: 'POST',
        body: JSON.stringify({ expiresHours, hidePii }),
      },
    );
    const url = `${window.location.origin}/share/${encodeURIComponent(res.token)}`;
    setShareUrl(url);
    navigator.clipboard?.writeText(url);
    setNotice('Shareable link copied to clipboard.');
  };

  const handleSaveDecision = async (e: FormEvent) => {
    e.preventDefault();
    setSavingDecision(true);
    try {
      await apiFetch(`/interviews/${encodeURIComponent(interview.id)}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({
          manual_decision: decision,
          reviewer_note: reviewerNote,
        }),
      });
      setNotice('Reviewer decision & note saved.');
      onUpdated?.();
    } finally {
      setSavingDecision(false);
    }
  };

  const handleDownloadHtml = () => {
    const doc = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>${escapeHtml(interview.candidate_name || 'Candidate')} — Evaluation</title>
<style>body{font-family:system-ui,sans-serif;max-width:860px;margin:28px auto;padding:0 18px;color:#0f172a;line-height:1.55;}h1{margin-bottom:4px;}.box{border:1px solid #cbd5e1;border-radius:8px;padding:14px;margin:12px 0;background:#f8fafc;}.turn{border-bottom:1px dashed #cbd5e1;padding:6px 0;}</style>
</head><body>
<h1>${escapeHtml(interview.candidate_name || 'Candidate')} — AI Interview Audit</h1>
<p><strong>Role:</strong> ${escapeHtml(interview.job_title || '')} &middot; <strong>Email:</strong> ${escapeHtml(interview.candidate_email || '')} &middot; <strong>Score:</strong> ${report?.overall_score ?? '--'}/100 &middot; <strong>Verdict:</strong> ${escapeHtml(report?.candidate_verdict || interview.state || '')}</p>
<div class="box"><strong>Executive Summary</strong><p>${escapeHtml(report?.hiring_clarification || report?.overall_summary || report?.summary || '')}</p></div>
<div class="box"><strong>Proctoring &amp; Anti-Cheat Audit</strong><p>Warnings: ${interview.proctor_warnings || 0} &middot; Camera Evidence: ${snapshots.length} snapshot(s)</p></div>
<div class="box"><strong>Skills Breakdown</strong><ul>${(report?.skills || []).map((s) => `<li><strong>${escapeHtml(s.skill || s.name || 'Skill')}:</strong> ${s.score ?? 0}/${s.max_score ?? 5}</li>`).join('') || '<li>N/A</li>'}</ul></div>
<div class="box"><strong>Transcript</strong>${turns.map((t) => `<div class="turn"><strong>${t.role === 'ai' ? 'FlexHire AI' : escapeHtml(interview.candidate_name || 'Candidate')}:</strong> ${escapeHtml(t.text)}</div>`).join('')}</div>
</body></html>`;
    const safeName = String(interview.candidate_name || 'report').replace(/[^a-z0-9]/gi, '_');
    triggerDownload(doc, 'text/html;charset=utf-8', `candidate_${safeName}.html`);
  };

  const handleDownloadTxt = () => {
    const lines = [
      `Candidate: ${interview.candidate_name || 'Candidate'} (${interview.candidate_email || ''})`,
      `Role: ${interview.job_title || ''}`,
      `Score: ${report?.overall_score ?? '--'}/100 | Verdict: ${report?.candidate_verdict || interview.state || ''}`,
      '------------------------------------------------------------',
      ...turns.map(
        (t) =>
          `[${t.role === 'ai' ? 'Interviewer' : interview.candidate_name || 'Candidate'}] ${t.text}`,
      ),
    ];
    const safeName = String(interview.candidate_name || 'candidate').replace(/[^a-z0-9]/gi, '_');
    triggerDownload(lines.join('\n\n'), 'text/plain;charset=utf-8', `transcript_${safeName}.txt`);
  };

  const handleDpdpErase = async () => {
    if (!interview.candidate_id) return;
    if (
      !window.confirm(
        `Permanently erase "${interview.candidate_name || 'this candidate'}" under DPDP Act 2023? Personal name, email, and resume text will be anonymized.`,
      )
    ) {
      return;
    }
    await apiFetch(`/candidates/${encodeURIComponent(interview.candidate_id)}`, {
      method: 'DELETE',
    });
    onUpdated?.();
    onClose();
  };

  return (
    <ModalDialog
      onCloseRequest={onClose}
      aria-label="Candidate dossier"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="max-h-[92vh] w-full max-w-[1120px] overflow-y-auto rounded-[14px] border border-[var(--border-strong)] bg-[var(--bg)] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={expiresHours}
              onChange={(e) => setExpiresHours(Number(e.target.value))}
              aria-label="Share link expiration"
              className="h-[36px] rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-2.5 font-mono text-[12px]"
            >
              <option value={24}>24h expiry</option>
              <option value={72}>72h expiry</option>
              <option value={168}>7d expiry</option>
            </select>
            <label className="inline-flex h-[36px] items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-2.5 font-mono text-[11px]">
              <input
                type="checkbox"
                checked={hidePii}
                onChange={(e) => setHidePii(e.target.checked)}
              />
              Hide PII
            </label>
            <button
              type="button"
              onClick={handleShare}
              className="r1-btn-secondary h-[36px] px-3 text-[12px]"
            >
              <Share2 className="h-3.5 w-3.5 text-[var(--accent)]" />
              Share link
            </button>
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="r1-btn-secondary h-[36px] px-3 text-[12px]"
            >
              <Download className="h-3.5 w-3.5" />
              HTML
            </button>
            <button
              type="button"
              onClick={handleDownloadTxt}
              className="r1-btn-secondary h-[36px] px-3 text-[12px]"
            >
              <FileText className="h-3.5 w-3.5" />
              Transcript TXT
            </button>
            {interview.candidate_id && (
              <button
                type="button"
                onClick={handleDpdpErase}
                className="inline-flex h-[36px] items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-[12px] text-[var(--status-red-text)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                DPDP Erase
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close dossier modal"
            className="inline-flex h-[36px] w-[36px] items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {(shareUrl || notice) && (
          <div
            className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[8px] px-3.5 py-2 font-mono text-[12px]"
            style={{
              color: 'var(--status-green-text)',
              backgroundColor: 'var(--status-green-bg)',
            }}
          >
            <span className="inline-flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5" />
              {shareUrl ? `Share URL copied: ${shareUrl}` : notice}
            </span>
            {shareUrl && (
              <a
                href={shareUrl}
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                Open shared dossier
              </a>
            )}
          </div>
        )}

        <CandidateDossierView
          interview={interview}
          report={report}
          turns={turns || []}
          snapshots={snapshots}
          codeHistory={code_history}
        />

        {/* Inline Reviewer Decision & Note Bar */}
        <form
          onSubmit={handleSaveDecision}
          className="mt-4 flex flex-col gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row sm:items-end"
        >
          <div className="sm:w-44">
            <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
              Manual Decision
            </label>
            <select
              value={decision}
              onChange={(e) =>
                setDecision(e.target.value as 'auto' | 'selected' | 'borderline' | 'rejected')
              }
              className="mt-1 h-[38px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-2.5 font-mono text-[12px]"
            >
              <option value="auto">AI Auto</option>
              <option value="selected">Selected</option>
              <option value="borderline">Borderline</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
          <div className="flex-1">
            <label className="block font-mono text-[11px] uppercase text-[var(--muted)]">
              Recruiter / Reviewer Note
            </label>
            <input
              type="text"
              value={reviewerNote}
              onChange={(e) => setReviewerNote(e.target.value)}
              placeholder="Add panel feedback, compensation note, or next-round status..."
              className="mt-1 h-[38px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px]"
            />
          </div>
          <button
            type="submit"
            disabled={savingDecision}
            className="r1-btn-primary h-[38px] px-4 text-[13px]"
          >
            {savingDecision ? 'Saving...' : 'Save Review'}
          </button>
        </form>
        {['completed', 'report_ready', 'disqualified'].includes(interview.state || '') &&
          <CandidateReportEditor key={interview.id} interviewId={interview.id} />}

      </div>
    </ModalDialog>
  );
}
