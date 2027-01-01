-- Run outside a transaction on existing databases. Fresh databases use schema.postgres.sql.
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS selected_threshold INTEGER DEFAULT 70;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS borderline_threshold INTEGER DEFAULT 50;
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_fh_jobs_org_created ON jobs(org_id, created_at DESC);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_fh_interviews_job_candidate ON interviews(job_id, candidate_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_fh_interviews_candidate ON interviews(candidate_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_fh_turns_ordered ON turns(interview_id, idx);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_fh_usage_org ON usage_events(org_id);
