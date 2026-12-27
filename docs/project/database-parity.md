# D1 · PostgreSQL migration checks

Run `npm ci` and then `npm run test:db-parity` as a regular user on Linux with PostgreSQL 16, pgcrypto and uuid-ossp installed. If the PostgreSQL programs are outside PATH, set `PG_BIN` to the directory containing initdb, postgres and pg_ctl.

```sh
PG_BIN=/usr/lib/postgresql/16/bin npm run test:db-parity
```

The test creates a private cluster in /tmp with TCP disabled, checks the server directory, and deletes its own fixtures on exit. It replaces the database URL and uses a dedicated SQLite file. It runs separately from `npm test`. No Supabase credentials, external email or model calls are needed.

## What to check after a schema change

1. Compare the columns used by SQLite and route writes with a blank PostgreSQL database. Include tests for settings added on first use. Add missing fields to the base schema and an additive migration for existing installations.
2. Run the same schema and migrations on the older schema in `scripts/schema.postgres.sql` with data already present. Keep existing text columns compatible. Check that a failed schema batch leaves no partial tables.
3. Check the SQLite import and replay with newer destination data. Confirm job thresholds, closed status, answers in turns, code drafts, history, submissions in interviews.dsa_result, reports and published feedback. Check the six-question room and scorecard readback with fixture data.
4. Verify failure handling. Broken parent references, conflicting ownership and malformed report JSON must abort the import. Verify the admin route tests and the grants with and without the Supabase role names.

## How the importer behaves

`npm run db:migrate:pg` writes to the configured database. Do not use it for a test run. The base schema and every SQL file in backend/src/db/migrations run in filename order as one PostgreSQL batch. Each migration must be repeatable and leave transaction control to the runner.

The import of mapped tables is a separate transaction over one read-only SQLite snapshot. A missing file leaves only the schema setup. Missing optional tables are reported. Import counts distinguish writes from existing records. PostgreSQL wins on duplicate primary keys, except that an admin invitation can remain or become used. The importer does not synchronize every SQLite table or import temporary login challenges. If data import fails, the schema remains in place, all writes from that import roll back, and the error identifies the table, row number and error code. Check the source and retry on a disposable copy before a production migration.
