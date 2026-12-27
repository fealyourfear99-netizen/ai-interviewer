CREATE TABLE IF NOT EXISTS flexhire_optouts (
 mailbox TEXT PRIMARY KEY, opted_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS flexhire_age (
 subject TEXT PRIMARY KEY, state TEXT NOT NULL, scope TEXT NOT NULL,
 request_id TEXT UNIQUE, parent_hash TEXT, link_hash TEXT UNIQUE, expires BIGINT,
 verification TEXT UNIQUE, updated BIGINT NOT NULL, consent_at BIGINT, version TEXT NOT NULL DEFAULT '1'
);
ALTER TABLE flexhire_optouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE flexhire_age ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE flexhire_optouts, flexhire_age FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE flexhire_optouts, flexhire_age FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE flexhire_optouts, flexhire_age FROM authenticated;
  END IF;
END $$;
