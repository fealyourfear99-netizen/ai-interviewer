import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

// Strict isolation: never touch production DATABASE_URL or Supabase.
process.env.NODE_ENV = 'test';
process.env.SQLITE_TEST_PATH = ':memory:';
process.env.DATABASE_URL = '';
process.env.PGPASSWORD = '';
process.env.SUPABASE_URL = '';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbDir = path.resolve(__dirname, '../backend/src/db');

const { db, initDatabase, eraseLocalCandidate } = await import('../backend/src/db/database.js');
const { ready } = await import('../backend/src/privacy/store.js');

initDatabase();
ready();
db.exec(fs.readFileSync(path.resolve(__dirname, '../backend/src/support/schema.sql'), 'utf8'));

// ---------------------------------------------------------------------------
// 1. SQLITE SCHEMA, INTEGRITY, TRANSACTIONS & TENANT ISOLATION (always runs)
// ---------------------------------------------------------------------------

test('sqlite: fresh database contains all core, admin, privacy, billing, and support tables', () => {
  const rows = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
  const tables = new Set(rows.map((r) => r.name));
  const required = [
    'organizations',
    'users',
    'jobs',
    'candidates',
    'interviews',
    'turns',
    'reports',
    'admin_team',
    'admin_mfa',
    'admin_access',
    'admin_invites',
    'admin_otps',
    'platform_activities',
    'audit_logs',
    'billing_orders',
    'billing_events',
    'support_tickets',
    'flexhire_age',
    'flexhire_optouts',
  ];
  for (const name of required) {
    assert.ok(tables.has(name), `Missing required table: ${name}`);
  }
});

test('sqlite: uniqueness constraints protect users, interview tokens, and reports', () => {
  db.prepare(
    "INSERT INTO organizations (id, name, plan, included_interviews) VALUES ('org_u1', 'Org U1', 'free_trial', 10)",
  ).run();
  db.prepare(
    `INSERT INTO users (id, org_id, email, password_hash, role, org_role)
     VALUES ('usr_u1', 'org_u1', 'unique@example.test', 'hash', 'recruiter', 'owner')`,
  ).run();

  assert.throws(
    () =>
      db
        .prepare(
          `INSERT INTO users (id, org_id, email, password_hash, role, org_role)
           VALUES ('usr_u2', 'org_u1', 'unique@example.test', 'hash', 'recruiter', 'member')`,
        )
        .run(),
    /UNIQUE constraint failed: users\.email/,
  );

  db.prepare(
    `INSERT INTO jobs (id, org_id, title, jd_text, skills) VALUES ('job_u1', 'org_u1', 'Role', 'JD', 'JS')`,
  ).run();
  db.prepare(
    `INSERT INTO candidates (id, org_id, name, email) VALUES ('cand_u1', 'org_u1', 'Cand', 'cand@example.test')`,
  ).run();
  db.prepare(
    `INSERT INTO interviews (id, job_id, candidate_id, token_hash) VALUES ('int_u1', 'job_u1', 'cand_u1', 'tok_unique_hash')`,
  ).run();

  assert.throws(
    () =>
      db
        .prepare(
          `INSERT INTO interviews (id, job_id, candidate_id, token_hash) VALUES ('int_u2', 'job_u1', 'cand_u1', 'tok_unique_hash')`,
        )
        .run(),
    /UNIQUE constraint failed: interviews\.token_hash/,
  );

  db.prepare(
    `INSERT INTO reports (id, interview_id, json, model) VALUES ('rep_u1', 'int_u1', '{}', 'test')`,
  ).run();
  assert.throws(
    () =>
      db
        .prepare(
          `INSERT INTO reports (id, interview_id, json, model) VALUES ('rep_u2', 'int_u1', '{}', 'test')`,
        )
        .run(),
    /UNIQUE constraint failed: reports\.interview_id/,
  );
});

test('sqlite: transaction rollback leaves zero partial rows on failure', () => {
  const before = db.prepare('SELECT COUNT(*) AS n FROM organizations').get().n;
  const tx = db.transaction(() => {
    db.prepare("INSERT INTO organizations (id, name) VALUES ('org_rollback', 'Temp')").run();
    throw new Error('Simulated mid-transaction failure');
  });
  assert.throws(() => tx(), /Simulated mid-transaction failure/);
  const after = db.prepare('SELECT COUNT(*) AS n FROM organizations').get().n;
  assert.equal(after, before);
  assert.equal(
    db.prepare("SELECT id FROM organizations WHERE id = 'org_rollback'").get(),
    undefined,
  );
});

test('sqlite: tenant isolation prevents cross-org erasure and DPDP erasure scopes cleanly', () => {
  db.prepare("INSERT INTO organizations (id, name) VALUES ('org_iso_a', 'Tenant A')").run();
  db.prepare("INSERT INTO organizations (id, name) VALUES ('org_iso_b', 'Tenant B')").run();
  db.prepare(
    "INSERT INTO jobs (id, org_id, title, jd_text, skills) VALUES ('job_iso_a', 'org_iso_a', 'Role A', 'JD', 'JS')",
  ).run();
  db.prepare(
    "INSERT INTO candidates (id, org_id, name, email, resume_text) VALUES ('cand_iso_a', 'org_iso_a', 'Alice', 'alice@a.test', 'Resume A')",
  ).run();
  db.prepare(
    "INSERT INTO interviews (id, job_id, candidate_id, token_hash) VALUES ('int_iso_a', 'job_iso_a', 'cand_iso_a', 'hash_iso_a')",
  ).run();
  db.prepare(
    "INSERT INTO turns (id, interview_id, idx, role, text, skill, level) VALUES ('turn_iso_a', 'int_iso_a', 1, 'ai', 'Q1?', 'JS', 1)",
  ).run();
  db.prepare(
    "INSERT INTO reports (id, interview_id, json, model) VALUES ('rep_iso_a', 'int_iso_a', '{}', 'test')",
  ).run();

  // Tenant B must not be able to erase Tenant A's candidate.
  assert.equal(eraseLocalCandidate('cand_iso_a', 'org_iso_b'), false);
  assert.equal(
    db.prepare("SELECT name FROM candidates WHERE id = 'cand_iso_a'").get().name,
    'Alice',
  );
  assert.equal(
    db.prepare("SELECT id FROM interviews WHERE id = 'int_iso_a'").get()?.id,
    'int_iso_a',
  );

  // Tenant A erases its own candidate cleanly.
  assert.equal(eraseLocalCandidate('cand_iso_a', 'org_iso_a'), true);
  const erased = db
    .prepare("SELECT name, email, resume_text, deleted_at FROM candidates WHERE id = 'cand_iso_a'")
    .get();
  assert.equal(erased.name, '[DELETED_DPDP]');
  assert.equal(erased.email, '');
  assert.equal(erased.resume_text, null);
  assert.ok(erased.deleted_at);
  assert.equal(db.prepare("SELECT id FROM interviews WHERE id = 'int_iso_a'").get(), undefined);
  assert.equal(db.prepare("SELECT id FROM reports WHERE id = 'rep_iso_a'").get(), undefined);
});

// ---------------------------------------------------------------------------
// 2. ISOLATED POSTGRESQL SCHEMA, MIGRATION & SAFETY TESTS (CI service container)
// ---------------------------------------------------------------------------

const pgUrl = process.env.TEST_POSTGRES_URL || '';
const requirePg = process.env.REQUIRE_POSTGRES === '1';

test(
  'postgres: fresh schema, upgrade from legacy schema, idempotent migrations, FKs, rollback, RLS, and restricted-role tenant isolation',
  {
    skip:
      !pgUrl && !requirePg
        ? 'TEST_POSTGRES_URL not set (runs strictly in CI postgres:16 service container)'
        : false,
  },
  async () => {
    assert.ok(pgUrl, 'REQUIRE_POSTGRES=1 is set but TEST_POSTGRES_URL is missing');
    const parsed = new URL(pgUrl);
    const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
    assert.ok(
      isLocal || process.env.ALLOW_NON_LOCAL_TEST_DB === '1',
      'Refusing to run DB safety tests against a non-localhost PostgreSQL URL',
    );

    const client = new pg.Client({ connectionString: pgUrl, ssl: false });
    await client.connect();
    try {
      const legacySchemaPath = path.resolve(__dirname, '../scripts/schema.postgres.sql');
      if (fs.existsSync(legacySchemaPath)) {
        // Test upgrade path from earlier legacy schema before applying authoritative schema.
        await client.query(fs.readFileSync(legacySchemaPath, 'utf8'));
      }

      const schemaSql = fs.readFileSync(path.join(dbDir, 'schema.postgres.sql'), 'utf8');
      const migrationFiles = fs
        .readdirSync(path.join(dbDir, 'migrations'))
        .filter((f) => f.endsWith('.sql'))
        .sort();

      // Apply authoritative schema + all migrations
      await client.query(schemaSql);
      for (const file of migrationFiles) {
        await client.query(fs.readFileSync(path.join(dbDir, 'migrations', file), 'utf8'));
      }

      // Idempotent re-apply (upgrade safety)
      await client.query(schemaSql);
      for (const file of migrationFiles) {
        await client.query(fs.readFileSync(path.join(dbDir, 'migrations', file), 'utf8'));
      }

      // Verify FK enforcement rejects orphan user
      await assert.rejects(
        () =>
          client.query(
            `INSERT INTO users (id, org_id, email, password_hash) VALUES ('u_orphan', 'org_missing', 'orphan@test.local', 'h')`,
          ),
        (err) => err.code === '23503',
      );

      // Verify transaction rollback leaves no rows
      await client.query('BEGIN');
      await client.query(`INSERT INTO organizations (id, name) VALUES ('org_pg_rb', 'Rollback')`);
      await client.query('ROLLBACK');
      const rbCheck = await client.query(`SELECT id FROM organizations WHERE id = 'org_pg_rb'`);
      assert.equal(rbCheck.rowCount, 0);

      // Verify uniqueness + two synthetic orgs for tenant isolation
      await client.query(`INSERT INTO organizations (id, name) VALUES ('org_pg_1', 'PG Org 1')`);
      await client.query(`INSERT INTO organizations (id, name) VALUES ('org_pg_2', 'PG Org 2')`);
      await client.query(
        `INSERT INTO users (id, org_id, email, password_hash) VALUES ('u_pg_1', 'org_pg_1', 'pg1@test.local', 'h')`,
      );
      await assert.rejects(
        () =>
          client.query(
            `INSERT INTO users (id, org_id, email, password_hash) VALUES ('u_pg_2', 'org_pg_1', 'pg1@test.local', 'h')`,
          ),
        (err) => err.code === '23505',
      );

      await client.query(
        `INSERT INTO fh_devices (id, principal, proof, credential, device, created, expires, persistent)
         VALUES ('dev_pg_1', 'workspace:u_pg_1', 'proof1', 'cred1', 'test', 1, 9999999999999, 0)`,
      );

      // Verify RLS is enabled on sensitive admin, session, privacy, and support tables
      const rlsRows = await client.query(`
        SELECT tablename, rowsecurity
        FROM pg_tables
        WHERE schemaname = 'public'
          AND tablename IN (
            'admin_team', 'admin_mfa', 'admin_access', 'admin_invites', 'admin_otps',
            'platform_activities', 'support_tickets', 'candidate_reports',
            'fh_devices', 'fh_preferences', 'flexhire_age', 'flexhire_optouts'
          )
      `);
      assert.equal(rlsRows.rowCount, 12);
      for (const row of rlsRows.rows) {
        assert.equal(row.rowsecurity, true, `RLS must be enabled on ${row.tablename}`);
      }

      // Verify restricted non-superuser role cannot read RLS-protected device/session tables.
      await client.query(`
        DO $$
        BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ci_restricted_role') THEN
            CREATE ROLE ci_restricted_role NOLOGIN NOSUPERUSER NOBYPASSRLS;
          END IF;
        END $$;
      `);
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE ci_restricted_role');
      await assert.rejects(
        () => client.query('SELECT * FROM fh_devices'),
        (err) => err.code === '42501',
      );
      await assert.rejects(
        () => client.query('SELECT * FROM admin_mfa'),
        (err) => err.code === '42501',
      );
      await client.query('ROLLBACK');
    } finally {
      await client.end();
    }
  },
);
