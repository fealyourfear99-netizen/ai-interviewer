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

## Release checks

Use `npm run db:migrate:pg -- --schema-only` on an explicitly selected disposable staging database to apply the schema and all SQL migrations without importing a local SQLite file. Verify the target and backup before a release. This command writes to PostgreSQL. Keep production credentials out of the tests. Use the regular importer only for an intentional data transfer.

Vercel preview builds run the six-answer scoring, room event, organization isolation and completion checks with in-memory data and no provider credentials. Run the separate PostgreSQL suites for migration replay, crash recovery and transactional billing. A passing preview build does not certify a hosted database migration.

## How the importer behaves

`npm run db:migrate:pg` writes to the configured database. Do not use it for a test run. The base schema and every SQL file in backend/src/db/migrations run in filename order as one PostgreSQL batch. Each migration must be repeatable and leave transaction control to the runner.

The import of mapped tables is a separate transaction over one read-only SQLite snapshot. A missing file leaves only the schema setup. Missing optional tables are reported. Import counts distinguish writes from existing records. PostgreSQL wins on duplicate primary keys, except that an admin invitation can remain or become used. The importer does not synchronize every SQLite table or import temporary login challenges. If data import fails, the schema remains in place, all writes from that import roll back, and the error identifies the table, row number and error code. Check the source and retry on a disposable copy before a production migration.

## D2 · Organization boundaries

Run `npm run test:tenants` with the same PostgreSQL tools as D1. The SQLite half also runs in `npm test`. Both use the Express application, signed test sessions and synthetic company data. The PostgreSQL half creates a fresh cluster and checks the row policies separately from the HTTP responses.

- Require current, verified membership. Scope jobs to that membership. Require both the job and candidate to belong to that organization before returning an interview, transcript, submission, report, snapshot or export. Exclude inconsistent historical rows from both workspaces.
- Keep public job descriptions, candidate invitation tokens and intentional report shares separate from recruiter access. A raw interview ID cannot stand in for an invitation. Public links require an existing job. Unsigned query parameters cannot create one.
- Run the migration with the trusted backend database role. The application uses server-side membership checks. Direct browser roles have no access to the protected tables. Check the restricted role with an explicit SELECT grant and verify that it sees zero rows even though the tables contain records.
- Before rollout, verify the backend role on a disposable copy of the target environment. This suite does not change a hosted database.

## D3 · Durable interview sessions

Apply the schema and migrations, including `session-drafts.sql`, before rolling out this build. The backend requires `answer_draft` and `draft_version` on interviews. Keep the same invitation signing secret across replicas. The candidate room uses PostgreSQL when configured. Never fall back to a stale local session on database failure.

- Run `npm run test:durable` with the D1 PostgreSQL tools. It kills an Express process after answer three, starts another with fresh in-memory SQLite, resumes question four and compares the original start time, remaining seconds, turns and drafts. It verifies six answers in order, restarts again after generating the report and retries finish. Fixtures use scripted questions and the provider-unavailable review path.
- Run `npm run build` and then `npm run test:durable -- --browser` with Playwright and Chromium installed. This adds desktop and mobile viewport tests against the local API, including dropped acknowledgements, an offline edit, immediate refresh and a newer edit from another client.
- A draft belongs to the invitation and current question. Drafts never count as answers. The tab keeps unsynced text and code in session storage until the server acknowledges them. Keep the tab open until “Draft saved” appears. After a failed submission, retry explicitly. Raw microphone audio still being recorded is outside this checkpoint. A refresh while fully offline needs connectivity to load the page.
- D4 separately covers exactly one billing debit and recovery during report generation.

## D4 · Atomic finish

Apply the PostgreSQL schema and migrations before rollout. The completion ledger uses the existing usage_events table. The migration widens the receipt ID, enforces one interview_completed event per interview, and restricts direct access by browser roles. If historical duplicates block the index, reconcile them with the billing owner before retrying. The importer preserves receipts without decrementing the imported balance again.

- POST /i/:token/finish locks the PostgreSQL interview row before evaluation. The report, final state, coding result, usage, completion receipt and conditional debit commit together. SQLite rechecks the result inside an immediate write transaction after evaluation. The recruiter report endpoint only reads saved reports.
- Retry the same invitation after interruption. A crash before commit rolls back the writes. Retrying may invoke the evaluator again. A lost response after commit returns the original report and receipt on retry or reload. Email and webhook delivery happen after commit and have no guarantee of exactly one delivery.
- One successful submission consumes one credit, including a report awaiting human review. Practice before the first question is free. Existing reports remain readable without a retroactive charge. If two interviews compete for one credit, the second keeps its saved answers and can retry after a top-up.
- Run `npm run test:atomic` with the D1 PostgreSQL tools. Two local Express workers use a simulated model. Tests interrupt generation, kill a process after debit and after commit, and verify balances via the recruiter API. Run `npm run test:db-parity` and `npm run test:tenants` for import and access checks. After a build, `npm run test:durable -- --browser` drops both desktop and mobile finish responses and checks all six answers after retry and refresh.
