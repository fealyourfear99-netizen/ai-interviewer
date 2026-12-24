import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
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

  assert.equal(eraseLocalCandidate('cand_iso_a', 'org_iso_b'), false);
  assert.equal(
    db.prepare("SELECT name FROM candidates WHERE id = 'cand_iso_a'").get().name,
    'Alice',
  );
  assert.equal(
    db.prepare("SELECT id FROM interviews WHERE id = 'int_iso_a'").get()?.id,
    'int_iso_a',
  );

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
// 2. ISOLATED POSTGRESQL 16 SCENARIOS (independent disposable databases)
// ---------------------------------------------------------------------------

const pgUrl = process.env.TEST_POSTGRES_URL || '';
const requirePg = process.env.REQUIRE_POSTGRES === '1';
const pgSkip =
  !pgUrl && !requirePg
    ? 'TEST_POSTGRES_URL not set (runs strictly in CI postgres:16 service container)'
    : false;

function assertSafeLocalPgUrl(url) {
  assert.ok(url, 'REQUIRE_POSTGRES=1 is set but TEST_POSTGRES_URL is missing');
  const parsed = new URL(url);
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
  assert.ok(
    isLocal || process.env.ALLOW_NON_LOCAL_TEST_DB === '1',
    'Refusing to run DB safety tests against a non-localhost PostgreSQL URL',
  );
  return parsed;
}

const schemaSql = () => fs.readFileSync(path.join(dbDir, 'schema.postgres.sql'), 'utf8');
const legacySchemaSql = () =>
  fs.readFileSync(path.resolve(__dirname, '../scripts/schema.postgres.sql'), 'utf8');
const migrationFiles = () =>
  fs
    .readdirSync(path.join(dbDir, 'migrations'))
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => ({ name: f, sql: fs.readFileSync(path.join(dbDir, 'migrations', f), 'utf8') }));

/**
 * Test-only Supabase role simulation for standard PostgreSQL 16 instances.
 * Strictly guarded by assertSafeLocalPgUrl() inside withDisposableDb() so it
 * can never execute against production Supabase or customer databases.
 */
async function ensureTestSupabaseRoles(client) {
  await client.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        CREATE ROLE anon NOLOGIN NOSUPERUSER NOBYPASSRLS;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        CREATE ROLE authenticated NOLOGIN NOSUPERUSER NOBYPASSRLS;
      END IF;
    END $$;
  `);
}

function reportCleanupErrors(context, errors, hadBodyError) {
  if (!errors.length) return;
  for (const err of errors) {
    console.error(`[db-safety cleanup failed: ${context}]`, err.message);
  }
  if (!hadBodyError) {
    throw new Error(`Cleanup failed in ${context}: ${errors.map((e) => e.message).join('; ')}`);
  }
}

async function withDisposableDb(scenario, fn) {
  const base = assertSafeLocalPgUrl(pgUrl);
  const dbName = `fh_qa_${scenario}_${crypto.randomBytes(4).toString('hex')}`;
  const adminClient = new pg.Client({ connectionString: pgUrl, ssl: false });
  await adminClient.connect();
  let client;
  let bodyError = null;
  const cleanupErrors = [];
  try {
    await adminClient.query(`CREATE DATABASE "${dbName}"`);
    const targetUrl = new URL(base.toString());
    targetUrl.pathname = `/${dbName}`;
    client = new pg.Client({ connectionString: targetUrl.toString(), ssl: false });
    await client.connect();
    await ensureTestSupabaseRoles(client);
    await fn(client);
  } catch (err) {
    bodyError = err;
    throw err;
  } finally {
    if (client) {
      await client.end().catch((e) => cleanupErrors.push(e));
    }
    await adminClient
      .query(
        `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
        [dbName],
      )
      .catch((e) => cleanupErrors.push(e));
    await adminClient
      .query(`DROP DATABASE IF EXISTS "${dbName}"`)
      .catch((e) => cleanupErrors.push(e));
    await adminClient.end().catch((e) => cleanupErrors.push(e));
    reportCleanupErrors(`db:${dbName}`, cleanupErrors, Boolean(bodyError));
  }
}

async function applySchemaAndMigrations(client) {
  await client.query(schemaSql());
  for (const mig of migrationFiles()) {
    await client.query(mig.sql);
  }
}

test(
  'postgres A: empty database initializes authoritative schema and migrations cleanly',
  { skip: pgSkip },
  async () => {
    await withDisposableDb('fresh', async (client) => {
      await applySchemaAndMigrations(client);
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
    });
  },
);

test(
  'postgres B: legacy schema upgrades cleanly to authoritative schema',
  { skip: pgSkip },
  async () => {
    await withDisposableDb('upgrade', async (client) => {
      await client.query(legacySchemaSql());
      await applySchemaAndMigrations(client);
      const check = await client.query(`SELECT to_regclass('public.fh_devices') AS tbl`);
      assert.equal(check.rows[0].tbl, 'fh_devices');
    });
  },
);

test('postgres C: repeated migration execution is idempotent', { skip: pgSkip }, async () => {
  await withDisposableDb('idempotent', async (client) => {
    await applySchemaAndMigrations(client);
    await applySchemaAndMigrations(client);
    const check = await client.query(`SELECT to_regclass('public.admin_mfa') AS tbl`);
    assert.equal(check.rows[0].tbl, 'admin_mfa');
  });
});

test(
  'postgres D: re-running migrations preserves existing synthetic records',
  { skip: pgSkip },
  async () => {
    await withDisposableDb('preserve', async (client) => {
      await applySchemaAndMigrations(client);
      await client.query(`INSERT INTO organizations (id, name) VALUES ('org_keep', 'Keep Co')`);
      await client.query(
        `INSERT INTO users (id, org_id, email, password_hash) VALUES ('u_keep', 'org_keep', 'keep@test.local', 'h')`,
      );
      await client.query(
        `INSERT INTO jobs (id, org_id, title, jd_text, skills) VALUES ('job_keep', 'org_keep', 'Role', 'JD', 'SQL')`,
      );
      await client.query(
        `INSERT INTO candidates (id, org_id, name, email) VALUES ('c_keep', 'org_keep', 'Maya', 'maya@test.local')`,
      );
      await client.query(
        `INSERT INTO interviews (id, job_id, candidate_id, token_hash) VALUES ('i_keep', 'job_keep', 'c_keep', 'tok_keep')`,
      );
      await client.query(
        `INSERT INTO reports (id, interview_id, json, model) VALUES ('r_keep', 'i_keep', '{"overall_score":91}'::jsonb, 'test')`,
      );

      await applySchemaAndMigrations(client);

      const preserved = await client.query(
        `SELECT r.json->>'overall_score' AS score, o.name AS org_name
       FROM reports r
       JOIN interviews i ON i.id = r.interview_id
       JOIN jobs j ON j.id = i.job_id
       JOIN organizations o ON o.id = j.org_id
       WHERE r.id = 'r_keep'`,
      );
      assert.equal(preserved.rowCount, 1);
      assert.equal(preserved.rows[0].score, '91');
      assert.equal(preserved.rows[0].org_name, 'Keep Co');
    });
  },
);

test(
  'postgres E: foreign keys and uniqueness constraints are enforced',
  { skip: pgSkip },
  async () => {
    await withDisposableDb('fks', async (client) => {
      await applySchemaAndMigrations(client);
      await assert.rejects(
        () =>
          client.query(
            `INSERT INTO users (id, org_id, email, password_hash) VALUES ('u_orphan', 'org_missing', 'orphan@test.local', 'h')`,
          ),
        (err) => err.code === '23503',
      );
      await client.query(`INSERT INTO organizations (id, name) VALUES ('org_fk_1', 'FK Org')`);
      await client.query(
        `INSERT INTO users (id, org_id, email, password_hash) VALUES ('u_fk_1', 'org_fk_1', 'dup@test.local', 'h')`,
      );
      await assert.rejects(
        () =>
          client.query(
            `INSERT INTO users (id, org_id, email, password_hash) VALUES ('u_fk_2', 'org_fk_1', 'dup@test.local', 'h')`,
          ),
        (err) => err.code === '23505',
      );
    });
  },
);

test('postgres F: transaction rollback discards uncommitted writes', { skip: pgSkip }, async () => {
  await withDisposableDb('rollback', async (client) => {
    await applySchemaAndMigrations(client);
    await client.query('BEGIN');
    try {
      await client.query(`INSERT INTO organizations (id, name) VALUES ('org_pg_rb', 'Rollback')`);
    } finally {
      await client.query('ROLLBACK');
    }
    const rbCheck = await client.query(`SELECT id FROM organizations WHERE id = 'org_pg_rb'`);
    assert.equal(rbCheck.rowCount, 0);
  });
});

test(
  'postgres G: missing grants (42501) and active RLS policies are tested in independent transactions',
  { skip: pgSkip },
  async () => {
    await withDisposableDb('rls', async (client) => {
      await applySchemaAndMigrations(client);
      await client.query(
        `INSERT INTO fh_devices (id, principal, proof, credential, device, created, expires, persistent)
       VALUES ('dev_rls_1', 'workspace:u_a', 'p1', 'c1', 'test', 1, 9999999999999, 0)`,
      );
      await client.query(
        `INSERT INTO admin_mfa (email, secret, last_step) VALUES ('owner@test.local', 'enc_secret', 100)`,
      );

      const noGrantRole = `ci_nogrant_${crypto.randomBytes(3).toString('hex')}`;
      const rlsReadRole = `ci_rlsread_${crypto.randomBytes(3).toString('hex')}`;
      await client.query(`CREATE ROLE "${noGrantRole}" NOLOGIN NOSUPERUSER NOBYPASSRLS`);
      await client.query(`CREATE ROLE "${rlsReadRole}" NOLOGIN NOSUPERUSER NOBYPASSRLS`);
      await client.query(`GRANT SELECT ON TABLE fh_devices, admin_mfa TO "${rlsReadRole}"`);

      let roleBodyError = null;
      const roleCleanupErrors = [];
      try {
        // Independent transaction per query so first 42501 NEVER aborts subsequent check into 25P02.
        for (const table of ['fh_devices', 'admin_mfa']) {
          await client.query('BEGIN');
          try {
            await client.query(`SET LOCAL ROLE "${noGrantRole}"`);
            await assert.rejects(
              () => client.query(`SELECT * FROM ${table}`),
              (err) => err.code === '42501',
              `Expected exact 42501 (not 25P02) for ungranted role reading ${table}`,
            );
          } finally {
            await client.query('ROLLBACK');
          }
        }

        // With explicit SELECT grant, RLS (default-deny with no permissive policy) MUST return 0 rows.
        for (const table of ['fh_devices', 'admin_mfa']) {
          await client.query('BEGIN');
          try {
            await client.query(`SET LOCAL ROLE "${rlsReadRole}"`);
            const res = await client.query(`SELECT * FROM ${table}`);
            assert.equal(
              res.rowCount,
              0,
              `RLS must return 0 rows for restricted granted role reading ${table}`,
            );
          } finally {
            await client.query('ROLLBACK');
          }
        }
      } catch (err) {
        roleBodyError = err;
        throw err;
      } finally {
        await client
          .query(`REVOKE ALL ON TABLE fh_devices, admin_mfa FROM "${rlsReadRole}"`)
          .catch((e) => roleCleanupErrors.push(e));
        await client
          .query(`DROP ROLE IF EXISTS "${noGrantRole}"`)
          .catch((e) => roleCleanupErrors.push(e));
        await client
          .query(`DROP ROLE IF EXISTS "${rlsReadRole}"`)
          .catch((e) => roleCleanupErrors.push(e));
        reportCleanupErrors('roles', roleCleanupErrors, Boolean(roleBodyError));
      }
    });
  },
);
