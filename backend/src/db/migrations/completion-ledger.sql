-- The receipt key includes the full interview ID plus the completion_ prefix.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='usage_events' AND column_name='id'
      AND character_maximum_length IS NOT NULL
  ) THEN
    ALTER TABLE public.usage_events ALTER COLUMN id TYPE TEXT;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS one_interview_completion
  ON public.usage_events (interview_id) WHERE kind='interview_completed';
