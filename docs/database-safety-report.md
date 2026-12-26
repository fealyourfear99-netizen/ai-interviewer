# Phase 5 — Database Safety and Migration Testing Report

Date: 2026-12-24  
Branch: `ci/phase-5-db-safety` (based on `ci/phase-4-ai-qa` at `77a6287`)

## Summary

Phase 5 adds automated migration safety validation and isolated database integrity, rollback, RLS, and tenant-isolation testing for FlexHire's PostgreSQL schema and local SQLite runtime layer. CI is strictly prevented from connecting to production PostgreSQL or Supabase.

No production database was reset, dropped, truncated, or modified.

## Schema & Database Layer Inspection Findings

1. **Authoritative PostgreSQL schema:** `backend/src/db/schema.postgres.sql` (527 lines, 35 tables covering organizations, users, provider keys, jobs, candidates, interviews, turns, reports, candidate reports, billing orders/events/coupons, admin team/MFA/access/invites/OTPs, platform activities, audit logs, support tickets, webhooks, and LeetCode catalog).
2. **Version-controlled migrations (`backend/src/db/migrations/`):**
   - `admin-security.sql` — `admin_mfa`, RLS on `admin_mfa`/`admin_otps`/`platform_activities`, `admin_otps.attempts`
   - `age-and-email-preferences.sql` — `flexhire_optouts`, `flexhire_age`, RLS + `REVOKE ALL FROM PUBLIC, anon, authenticated`
   - `browser-sessions.sql` — `fh_devices`, `fh_preferences`, indexes, RLS + `REVOKE ALL FROM PUBLIC, anon, authenticated`
3. **Legacy duplicate schema drift:** `scripts/schema.postgres.sql` (120 lines) is an outdated subset of `backend/src/db/schema.postgres.sql` (527 lines). Keep `backend/src/db/schema.postgres.sql` as the single source of truth; deprecate or remove `scripts/schema.postgres.sql` in a future cleanup PR.
4. **SQLite foreign key enforcement caveat:** `backend/src/db/database.js` line 22 sets `db.pragma('foreign_keys = OFF')` for container-redeploy resilience. PostgreSQL enforces FKs natively (`REFERENCES ... ON DELETE CASCADE`).
5. **Destructive operation audit:** The only `DELETE FROM reports` / `DELETE FROM interviews` statements in `backend/src/db/` are inside `eraseLocalCandidate(candidateId, orgId)` in `backend/src/db/database.js`, which runs inside a transaction and is scoped by `org_id` for DPDP Right-to-Erasure. No `DROP TABLE`, `DROP COLUMN`, or `TRUNCATE` exists in the schema or migrations.
6. **Supabase RLS coverage observation:**
   - RLS is **enabled** on: `candidate_reports`, `admin_team`, `admin_mfa`, `admin_access`, `admin_invites`, `admin_otps`, `platform_activities`, `support_tickets`, `support_subscriptions`, `flexhire_optouts`, `flexhire_age`, `fh_devices`, `fh_preferences`.
   - Core workspace tables (`organizations`, `users`, `provider_keys`, `jobs`, `candidates`, `interviews`, `turns`, `reports`, `billing_orders`, `billing_events`, `audit_logs`, `org_team_invites`, `org_webhooks`) do not currently declare `ENABLE ROW LEVEL SECURITY` in `backend/src/db/schema.postgres.sql`. Enabling RLS on these tables should be planned carefully as a dedicated staging-tested change to confirm service-role access paths remain unaffected.

## Supabase Backup & PITR Status

**Unverified from this offline environment.** Do **not** assume automated backups or Point-in-Time Recovery (PITR) are enabled. Before any production schema change:

1. Check **Supabase Dashboard → Project Settings → Database → Backups** (and Billing plan).
2. Confirm whether daily automated backups and/or PITR are active for the current plan.
3. If on a Free tier without PITR, take a manual logical dump (`pg_dump --schema-only` and encrypted `--data-only`) before applying any production migration.

## Automated Safety Controls Added

- **`scripts/validate-migrations.mjs` (`npm run db:validate-migrations`):**
  - Blocks `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, `DELETE FROM`, and `ALTER COLUMN ... TYPE` unless explicitly annotated with `-- ALLOW_DESTRUCTIVE_MIGRATION: <reason>`.
  - Warns on non-idempotent DDL (`CREATE TABLE`/`CREATE INDEX`/`ADD COLUMN` without `IF NOT EXISTS`).
  - Scans both `backend/src/db/migrations/*.sql` and `backend/src/db/schema.postgres.sql`.
- **`tests/test_database_safety.mjs` (`npm run test:db-safety`):**
  - **SQLite (always runs in-memory):** Verifies 21 required tables, uniqueness constraints (`users.email`, `interviews.token_hash`, `reports.interview_id`), transaction rollback, and cross-org tenant isolation + DPDP erasure scoping.
  - **PostgreSQL 16 (runs in CI service container when `TEST_POSTGRES_URL` is set):** Refuses non-localhost hosts unless `ALLOW_NON_LOCAL_TEST_DB=1`, applies `schema.postgres.sql` + all migrations fresh, re-applies idempotently (upgrade safety), verifies FK violation (`23503`), uniqueness (`23505`), `BEGIN`/`ROLLBACK`, and RLS enabled on all 12 sensitive tables.
- **`.github/workflows/ci.yml` (`db-safety` job):** Spins up an isolated `postgres:16` service container with disposable test credentials (`postgres/ci_test_only`), empty `DATABASE_URL`/`SUPABASE_URL`, runs `npm run db:validate-migrations` and `npm run test:db-safety`.

## Local Verification Results

- `npm run db:validate-migrations`: **Passed** (3 migrations + `schema.postgres.sql`, no unapproved destructive DDL).
- `npm run test:db-safety`: **4 passed, 1 skipped (Postgres container test skipped locally because no local Postgres daemon is running; `psql`/`postgres` binaries are not installed in this environment).** The PostgreSQL 16 test runs automatically in the `db-safety` GitHub Actions job.

## Production Migration & Recovery Procedure

1. **Author idempotent expand-and-contract migrations** under `backend/src/db/migrations/` (prefer additive columns/tables with defaults over renames or drops).
2. **Validate locally & in CI:** Run `npm run db:validate-migrations`, `npm run test:db-safety`, and verify the `db-safety` Postgres 16 CI job passes.
3. **Verify backup / snapshot BEFORE touching production:** Confirm backup timestamp in Supabase Dashboard or take a manual encrypted `pg_dump`.
4. **Dry-run on staging/branch database:** Apply the exact SQL file to a non-production database and run smoke checks against auth, interviews, reports, admin MFA, and billing.
5. **Apply during low-traffic window:** Execute inside a transaction where supported, with `statement_timeout` set, and never run `DROP`/`TRUNCATE` or schema resets.
6. **Post-migration verification:** Verify `/health`, recruiter login, candidate interview load, report read, admin MFA access, and error logs.
7. **Rollback / recovery:**
   - For additive migrations, roll back application code first (old code ignores new nullable columns/tables).
   - For data-corrupting changes, immediately pause writes / enable maintenance mode, restore from the verified pre-migration backup or PITR target to a new database instance, verify row counts (`organizations`, `users`, `interviews`, `reports`, `billing_orders`), and cut over cleanly.
