-- Recruiter membership is checked by Express. Browser database roles must
-- never read tenant data directly, even if they inherit table privileges.
DO $$
DECLARE
  relation_name text;
  browser_role text;
BEGIN
  FOREACH relation_name IN ARRAY ARRAY[
    'organizations', 'users', 'jobs', 'candidates', 'interviews', 'turns',
    'reports', 'candidate_reports', 'report_shares', 'proctor_snapshots',
    'usage_events', 'org_custom_problems', 'org_question_bank'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', relation_name);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC', relation_name);
    FOR browser_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated')
    LOOP
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', relation_name, browser_role);
    END LOOP;
  END LOOP;
END $$;
