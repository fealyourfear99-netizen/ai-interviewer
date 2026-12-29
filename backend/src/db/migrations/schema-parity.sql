-- Additive upgrade for the original scripts/schema.postgres.sql and existing installations.
-- Keep existing column types, including legacy plain-text question settings.
ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS extra_hr_seats INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS preferred_language TEXT DEFAULT 'en',
  ADD COLUMN IF NOT EXISTS website VARCHAR(512),
  ADD COLUMN IF NOT EXISTS industry VARCHAR(128),
  ADD COLUMN IF NOT EXISTS company_size VARCHAR(64),
  ADD COLUMN IF NOT EXISTS country VARCHAR(128),
  ADD COLUMN IF NOT EXISTS subscription_plan_id VARCHAR(64),
  ADD COLUMN IF NOT EXISTS subscription_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS stripe_customer_id VARCHAR(128),
  ADD COLUMN IF NOT EXISTS stripe_subscription_id VARCHAR(128),
  ADD COLUMN IF NOT EXISTS stripe_subscription_status VARCHAR(64);

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS full_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS phone VARCHAR(64),
  ADD COLUMN IF NOT EXISTS job_title VARCHAR(128),
  ADD COLUMN IF NOT EXISTS org_role VARCHAR(64) DEFAULT 'owner',
  ADD COLUMN IF NOT EXISTS is_verified INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS verification_code VARCHAR(32),
  ADD COLUMN IF NOT EXISTS approval_status VARCHAR(64) DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS admin_notes TEXT,
  ADD COLUMN IF NOT EXISTS admin_uid VARCHAR(64) UNIQUE;

ALTER TABLE jobs
  ADD COLUMN IF NOT EXISTS qualifications TEXT,
  ADD COLUMN IF NOT EXISTS interview_type VARCHAR(64) DEFAULT 'technical',
  ADD COLUMN IF NOT EXISTS question_mode VARCHAR(64) DEFAULT 'ai_adaptive',
  ADD COLUMN IF NOT EXISTS custom_questions JSONB,
  ADD COLUMN IF NOT EXISTS terminal_required INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS word_editor_required INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS hiring_closed INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS resume_required INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS purpose VARCHAR(64) DEFAULT 'job',
  ADD COLUMN IF NOT EXISTS experience_required VARCHAR(64) DEFAULT '0-2 Yrs',
  ADD COLUMN IF NOT EXISTS assessment_rules JSONB,
  ADD COLUMN IF NOT EXISTS leetcode_problem TEXT,
  ADD COLUMN IF NOT EXISTS compiler_languages VARCHAR(255) DEFAULT 'javascript,python,sql',
  ADD COLUMN IF NOT EXISTS category VARCHAR(128) DEFAULT 'Software & Tech',
  ADD COLUMN IF NOT EXISTS show_timer INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS auto_submit_timer INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS dsa_time_limit_ms INTEGER DEFAULT 2000,
  ADD COLUMN IF NOT EXISTS dsa_memory_limit_mb INTEGER DEFAULT 256,
  ADD COLUMN IF NOT EXISTS dsa_question_mode VARCHAR(32) DEFAULT 'solve',
  ADD COLUMN IF NOT EXISTS dsa_questions_count INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS dsa_blind_mode INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS selected_threshold INTEGER DEFAULT 70,
  ADD COLUMN IF NOT EXISTS borderline_threshold INTEGER DEFAULT 50,
  ADD COLUMN IF NOT EXISTS results_config TEXT;

ALTER TABLE candidates
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS phone VARCHAR(64),
  ADD COLUMN IF NOT EXISTS source VARCHAR(64) DEFAULT 'direct';

ALTER TABLE interviews
  ADD COLUMN IF NOT EXISTS link_timer_minutes INTEGER DEFAULT 60,
  ADD COLUMN IF NOT EXISTS show_timer INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS auto_submit_timer INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS proctor_warnings INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS disqualified_reason TEXT,
  ADD COLUMN IF NOT EXISTS proctor_logs JSONB,
  ADD COLUMN IF NOT EXISTS dispatch_status VARCHAR(64) DEFAULT 'created',
  ADD COLUMN IF NOT EXISTS dispatch_channel VARCHAR(64) DEFAULT 'link',
  ADD COLUMN IF NOT EXISTS source VARCHAR(64) DEFAULT 'direct',
  ADD COLUMN IF NOT EXISTS dsa_result JSONB,
  ADD COLUMN IF NOT EXISTS code_draft TEXT,
  ADD COLUMN IF NOT EXISTS code_lang VARCHAR(64) DEFAULT 'javascript',
  ADD COLUMN IF NOT EXISTS code_history JSONB;

-- These tables were previously created by the first request to each route.
CREATE TABLE IF NOT EXISTS admin_project_board (
  id INTEGER PRIMARY KEY CHECK (id = 1), revision INTEGER NOT NULL, payload TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS login_history (
  id BIGSERIAL PRIMARY KEY,
  event_key TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  portal TEXT NOT NULL,
  device TEXT NOT NULL,
  os TEXT NOT NULL,
  browser TEXT NOT NULL,
  logged_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS flexhire_incidents (
  id TEXT PRIMARY KEY, opened TEXT NOT NULL, updated TEXT NOT NULL,
  kind TEXT NOT NULL, area TEXT NOT NULL, route TEXT NOT NULL, http INTEGER,
  org_id TEXT, location TEXT, state TEXT NOT NULL, action TEXT, scope TEXT,
  actor TEXT, release_id TEXT, email TEXT NOT NULL, whatsapp TEXT NOT NULL
);
ALTER TABLE flexhire_incidents ADD COLUMN IF NOT EXISTS telegram TEXT NOT NULL DEFAULT 'unconfigured';
CREATE INDEX IF NOT EXISTS incidents_opened_idx ON flexhire_incidents(opened DESC, id DESC);
CREATE TABLE IF NOT EXISTS flexhire_telegram (
  bot TEXT PRIMARY KEY, chat TEXT NOT NULL, title TEXT NOT NULL
);
ALTER TABLE admin_project_board ENABLE ROW LEVEL SECURITY;
ALTER TABLE login_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE flexhire_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE flexhire_telegram ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE admin_project_board, login_history, flexhire_incidents, flexhire_telegram FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE admin_project_board, login_history, flexhire_incidents, flexhire_telegram FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE admin_project_board, login_history, flexhire_incidents, flexhire_telegram FROM authenticated;
  END IF;
END $$;
