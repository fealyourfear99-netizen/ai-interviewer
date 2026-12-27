CREATE TABLE IF NOT EXISTS fh_devices (
 id TEXT PRIMARY KEY, principal TEXT NOT NULL, proof TEXT NOT NULL, credential TEXT NOT NULL,
 device TEXT NOT NULL, created BIGINT NOT NULL, expires BIGINT NOT NULL, persistent INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS fh_device_owner ON fh_devices(principal);
CREATE INDEX IF NOT EXISTS fh_device_expiry ON fh_devices(expires);
CREATE TABLE IF NOT EXISTS fh_preferences (
 principal TEXT PRIMARY KEY, preferences TEXT NOT NULL
);
ALTER TABLE fh_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE fh_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE fh_devices,fh_preferences FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE fh_devices,fh_preferences FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE fh_devices,fh_preferences FROM authenticated;
  END IF;
END $$;
