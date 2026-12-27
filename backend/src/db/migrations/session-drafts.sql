-- An interview has at most one unsubmitted answer. Writes lock its parent row.
ALTER TABLE public.interviews
  ADD COLUMN IF NOT EXISTS answer_draft TEXT,
  ADD COLUMN IF NOT EXISTS draft_version INTEGER NOT NULL DEFAULT 0;
