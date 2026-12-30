import { questionCount } from '@/components/shared/QuestionCount';
import { ModalDialog } from '@/components/shared/ModalDialog';
import { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import type { JobRecord, PlannedQuestionItem } from '@/types/app';

interface QuestionPreviewModalProps {
  job: Pick<
    JobRecord,
    | 'id'
    | 'title'
    | 'category'
    | 'skills'
    | 'leetcode_problem'
    | 'max_questions'
    | 'custom_questions'
  >;
  onClose: () => void;
}

export function QuestionPreviewModal({ job, onClose }: QuestionPreviewModalProps) {
  const [questions, setQuestions] = useState<PlannedQuestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadPreview = () => {
    setLoading(true);
    setError('');
    apiFetch<{ questions?: PlannedQuestionItem[] }>('/api/questions/preview', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({
        role: job.title,
        category: job.category || 'Software & Tech',
        skills: job.skills || '',
        leetcode: job.leetcode_problem || '',
        max_questions: questionCount(job.max_questions),
        custom_questions: job.custom_questions || '',
      }),
    })
      .then((res) => setQuestions(res.questions || []))
      .catch((err) => setError(err instanceof Error ? err.message : 'Preview unavailable'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadPreview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.id, job.title]);

  return (
    <ModalDialog
      onCloseRequest={onClose}
      aria-label="Question preview"
      className="fixed inset-0 z-50 p-0"
    >
      <div className="flex h-dvh w-full flex-col bg-[var(--surface)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] p-4 sm:px-8">
          <div className="min-w-0 flex-1 basis-56 break-words">
            <p className="font-mono text-xs text-[var(--accent)]">Planned Interview Outline</p>
            <h2 className="mt-1 font-display text-[28px] leading-tight text-[var(--text)]">
              {job.title}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadPreview}
              disabled={loading}
              className="r1-btn-secondary h-[34px] px-3 text-[12px]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Regenerate
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close questions preview"
              className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--bg)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-8">
          {loading ? (
            <p className="font-mono text-[12px] text-[var(--muted)]">
              Generating planned interview questions...
            </p>
          ) : error ? (
            <p className="text-[13px]" style={{ color: 'var(--status-red-text)' }}>
              {error}
            </p>
          ) : questions.length === 0 ? (
            <p className="text-[13px] text-[var(--muted)]">
              Adaptive AI will generate dynamic follow-up questions live during the call.
            </p>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {questions.map((q, idx) => (
                <div
                  key={idx}
                  className="min-w-0 break-words rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-4"
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-xs text-[var(--muted)]">
                    <span>Question {idx + 1}</span>
                    <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-xs">
                      {q.type === 'dsa' ? 'Coding / DSA' : q.skill || q.type || 'Core'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[14px] leading-[1.55] text-[var(--text)]">
                    {q.question || q.text}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
