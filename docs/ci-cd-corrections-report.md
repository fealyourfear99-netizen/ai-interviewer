# Phase 9 — CI/CD Corrections & Production Readiness Report

Date: 2026-12-24  
Branch: `ci/phase-9-corrections` (stacked on `ci/phase-7-monitoring` at `182cd15`; remote `main` at `c0cc8d2`)  
Website: `https://www.flexhire.live`  
Repository: `https://github.com/fealyourfear99-netizen/ai-interviewer`

---

## 1. Original Issues, Root Causes & Fixes Implemented

| #   | Original Issue                                                                                              | Root Cause                                                                                                                                                   | Fix Implemented                                                                                                                                                                                                                                                                                                                                                                                                                 | Status                                                                                                         |
| --- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 1   | 137 uncommitted `frontend/public/` build diffs (`62 D`, `65 ??`, `10 M`)                                    | Vite-hashed outputs (`frontend/public/assets/*`) and 10 synced HTML shells were tracked in Git, causing drift and stale bundles whenever `npm run build` ran | Untracked `frontend/public/assets/` (all 88 tracked files confirmed Vite-hashed) and the 10 generated HTML shells via `git rm --cached`, ignored them in `.gitignore`, upgraded `docker/Dockerfile` to a 2-stage build (`npm ci && npm run build`), and added `npm run build` to CI `integration-tests` (Vercel already runs `vercel-build`, CI `e2e-tests` already runs `npm run build`)                                       | **VERIFIED**                                                                                                   |
| 2   | False-positive assertion `expect([200, 404]).toContain(ownerAudit.status())` in `e2e/admin-billing.spec.ts` | Weak status array masked a missing route or failure on an existing endpoint (`GET /api/admin/audit-logs`)                                                    | Replaced with strict `expect(ownerAudit.status()).toBe(200)` + payload schema checks (`success`, `logs[]`, `total >= 1`, `ADMIN_LOGIN_VERIFIED`, `limit`, `offset`) and `403` denials for recruiters across 4 admin routes                                                                                                                                                                                                      | **VERIFIED**                                                                                                   |
| 3   | Weak duplicate-billing status check `expect([200, 400, 409])` and 2 skipped billing tests                   | `POST /billing/order/:id/confirm` explicitly returns `400` (`Order already paid`); billing tests shared one org across viewports                             | Enforced exact `400` + `/already paid/i` and `creditsRemaining === before + 5`. Split stateful API lifecycle tests into dedicated `api-lifecycle` Playwright project with isolated orgs (`org_e2e_billing`, `org_e2e_signout`, `usr_e2e_revocable`) — **0 skipped tests**                                                                                                                                                       | **VERIFIED**                                                                                                   |
| 4   | Incomplete admin/recruiter/candidate browser & lifecycle coverage                                           | Admin invites/role changes/revocation, login history, recruiter sign-out, candidate refresh recovery, and `/admin` browser smoke were missing                | Added `e2e/admin-ui.spec.ts` (`/admin` load/overflow/errors), developer vs administrator vs owner RBAC + invite + promote + revoke (`403` post-revoke), recruiter CSV `Content-Type` + device handle sign-out revocation (`401` post-delete), and candidate mid-interview persistence check + 12-turn exact ordering + idempotent `/finish`                                                                                     | **VERIFIED** (Chromium + `api-lifecycle`)                                                                      |
| 5   | `backend/src/incidents/logger.js` (`logEvent`, `AlertDeduplicator`) had zero runtime callers                | Helpers were added in Phase 7 without wiring into backend error paths                                                                                        | Integrated `logEvent` + `AlertDeduplicator` + `redactSensitive` into `serverMonitorService.js` (`recordServerEvent`), `incidents/monitor.js` (opened incidents + `requestId`), `billing/routes/stripe.js` (webhook signature & handler errors), `reports/generator.js` (AI evaluation outages), and `routes/speech.js` (STT/TTS provider failures). Added runtime test in `tests/test_monitoring.mjs` proving redaction & dedup | **VERIFIED**                                                                                                   |
| 6   | PostgreSQL CI test could silently skip; lacked legacy upgrade & restricted-role checks                      | `tests/test_database_safety.mjs` skipped whenever `TEST_POSTGRES_URL` was unset                                                                              | Added `REQUIRE_POSTGRES=1` guard (fails instead of skipping — verified locally with exit non-zero), added legacy `scripts/schema.postgres.sql` → `schema.postgres.sql` upgrade step, and added restricted non-superuser role (`ci_restricted_role`) check verifying `42501` denial on `fh_devices` and `admin_mfa`                                                                                                              | **PARTIALLY VERIFIED** (guard verified locally; PG16 container runs in CI — Docker daemon unavailable locally) |
| 7   | Gitleaks CLI tarball downloaded without integrity check                                                     | `security.yml` extracted tarball directly without checksum verification                                                                                      | Added official `gitleaks_8.24.3_checksums.txt` `sha256sum -c` check before extraction in `.github/workflows/security.yml`                                                                                                                                                                                                                                                                                                       | **VERIFIED** (YAML syntax & Prettier; remote execution pending push)                                           |
| 8   | GitHub push blocked (`workflow` scope missing)                                                              | Existing credential in host git credential store lacks `workflow` scope; `gh` CLI is not installed                                                           | Checked credential config without printing secrets; cannot self-authorize OAuth/PAT scope. Documented safe browser/CLI auth steps below without requesting tokens in chat                                                                                                                                                                                                                                                       | **BLOCKED**                                                                                                    |

---

## 2. Files Changed in Phase 9

- `.gitignore` — ignore generated `/frontend/public/assets/` and 10 synced HTML shells
- `docker/Dockerfile` — 2-stage build generating `frontend/public` cleanly from source
- `package.json` — `test:e2e:chromium` runs `api-lifecycle` + 3 Chromium viewports
- `playwright.config.ts` — dedicated `api-lifecycle` project (0 skipped tests)
- `e2e/start-server.mjs` — seeded `usr_e2e_revocable`, `act_e2e_seed`, isolated `org_e2e_billing` & `org_e2e_signout` (with adult `flexhire_age` declarations)
- `e2e/admin-billing.spec.ts` — strict `200`/`400`/`403` assertions, audit/login-history payload checks, invite/role/revoke lifecycle, recruiter sign-out revocation
- `e2e/admin-ui.spec.ts` — `/admin` browser smoke, overflow, and pageerror check
- `e2e/recruiter.spec.ts` — CSV `Content-Type: text/csv` verification
- `e2e/candidate.spec.ts` — mid-interview persistence check, exact 12-turn ordering, idempotent `/finish`
- `backend/src/services/platform/serverMonitorService.js` — runtime `logEvent` + `AlertDeduplicator` + `redactSensitive`
- `backend/src/incidents/monitor.js` — structured `logEvent` + `AlertDeduplicator` with `requestId`
- `backend/src/billing/routes/stripe.js` — `recordServerEvent` on webhook failures
- `backend/src/reports/generator.js` — `recordServerEvent` on AI evaluation errors
- `backend/src/routes/speech.js` — `recordServerEvent` on STT/TTS provider errors
- `tests/test_monitoring.mjs` — runtime redaction & deduplication test
- `tests/test_database_safety.mjs` — `REQUIRE_POSTGRES=1` strict failure, legacy schema upgrade, restricted-role check
- `.github/workflows/ci.yml` — `npm run build` in `integration-tests`, `REQUIRE_POSTGRES=1` in `db-safety`, `api-lifecycle` in `e2e-tests`
- `.github/workflows/security.yml` — SHA-256 checksum verification for Gitleaks download
- `docs/ci-cd-corrections-report.md` — this report

---

## 3. Verified Local Test Results

| Suite                             | Status         | Passed                                                     | Failed | Skipped | Notes                                                                                                        |
| --------------------------------- | -------------- | ---------------------------------------------------------- | ------ | ------- | ------------------------------------------------------------------------------------------------------------ |
| `npm run format:check`            | **VERIFIED**   | All files                                                  | 0      | 0       | Covers all `.github/workflows/*.yml`                                                                         |
| `npm run typecheck`               | **VERIFIED**   | 0 errors                                                   | 0      | 0       | `tsc -p tsconfig.app.json --noEmit`                                                                          |
| `npm run security:env-guard`      | **VERIFIED**   | Clean                                                      | 0      | 0       | No tracked `.env` or credential patterns                                                                     |
| `npm audit`                       | **VERIFIED**   | 0 crit/high/mod                                            | 0      | 0       | 1 low (`hono` transitive via MCP SDK)                                                                        |
| `npm run db:validate-migrations`  | **VERIFIED**   | 3 migrations + schema                                      | 0      | 0       | No unapproved destructive DDL                                                                                |
| `npm run test:monitoring`         | **VERIFIED**   | 4                                                          | 0      | 0       | Includes runtime `recordServerEvent` redaction & dedup proof                                                 |
| `npm run test:ai-qa`              | **VERIFIED**   | 11                                                         | 0      | 0       | Zero billable calls                                                                                          |
| `npm run test:db-safety` (SQLite) | **VERIFIED**   | 4                                                          | 0      | 1 (PG)  | `REQUIRE_POSTGRES=1` verified to **fail** (exit non-zero) when `TEST_POSTGRES_URL` is absent                 |
| `node tests/test_incidents.mjs`   | **VERIFIED**   | 12                                                         | 0      | 0       | Emits structured correlated JSON logs                                                                        |
| `npm test`                        | **VERIFIED**   | All (`run_tests`, `test_interview_turns`, `test_security`) | 0      | 0       | 37 SQLite tables verified                                                                                    |
| `npm run test:e2e:chromium`       | **VERIFIED**   | 22                                                         | 0      | **0**   | 4 `api-lifecycle` + 18 Chromium (`desktop`, `tablet`, `mobile`) — zero skips                                 |
| Firefox & WebKit E2E              | **NOT TESTED** | —                                                          | —      | —       | Browsers not installed locally; configured in `ci.yml` matrix                                                |
| PostgreSQL 16 Container Test      | **NOT TESTED** | —                                                          | —      | —       | Docker daemon not running (`/var/run/docker.sock` missing); configured with `REQUIRE_POSTGRES=1` in `ci.yml` |
| Remote GitHub Actions Runs        | **BLOCKED**    | —                                                          | —      | —       | Awaiting push with `workflow`-scoped GitHub auth                                                             |
| Draft PR & Vercel Preview         | **BLOCKED**    | —                                                          | —      | —       | Awaiting push & remote PR creation                                                                           |
| Production Deploy Promotion       | **NOT TESTED** | —                                                          | —      | —       | Held pending remote CI green + explicit user approval                                                        |

### Simulated vs Real Boundaries

- All routine CI tests run with **offline deterministic AI (`GEMINI_API_KEY=''`)**, **mocked voice providers**, **disposable SQLite / Postgres 16**, **isolated test identities**, and **no real payments or emails**.
- Live read-only production health check was previously verified on `https://www.flexhire.live` (`8/8` routes HTTP `200`).

---

## 4. Serverless Monitoring & Scheduled Workflow Notes

- `AlertDeduplicator` keeps state in memory per Node process. On **Vercel serverless**, each warm function instance has its own cooldown window (cold starts reset it). Cross-instance global deduplication would require Redis or Postgres in a future enhancement.
- `.github/workflows/monitoring.yml` (`cron: '17 */6 * * *'`) **only activates after it is pushed to the default branch (`main`)** on GitHub.

---

## 5. Deployment Protection & Plan Notes

- **Single automatic deployer:** Vercel Git integration only. `vercel-deploy.yml`, `preview-smoke.yml`, and `ai-qa-live.yml` are strictly `workflow_dispatch`.
- **GitHub Environment caveat:** Naming an environment `production` in `vercel-deploy.yml` does **not** automatically enforce manual approval on GitHub Free for private repositories. Configure required reviewers in **Settings → Environments → production** if available on your plan, or treat `vercel-deploy.yml` as emergency-only while requiring PR review + green CI before merging to `main`.
- **Rollback procedure:** Vercel Dashboard → Deployments → previous **Ready** production deployment → **Promote to Production** (Instant Rollback) → re-run `npm run smoke:check -- https://www.flexhire.live`.
- **Additional costs:** **\$0/month** (existing free tiers only).

---

## 6. Remote CI & Links

- **Pull Request URL:** Not created yet (**BLOCKED** by missing `workflow` scope on host git credential; `gh` CLI not installed).
- **GitHub Actions Run Links:** None yet (will exist immediately after push).
- **Preview Deployment URL:** None yet (Vercel creates it automatically once PR branch is pushed).
- **Tested Local Commit SHA:** Recorded on branch `ci/phase-9-corrections` (see `git rev-parse HEAD`).

## 7. Required Manual Step (Safe Auth — Do Not Paste Tokens in Chat)

1. Authorize GitHub in your own terminal using either **GitHub CLI** (`gh auth login --scopes repo,workflow`) or a fine-grained/classic token with **`repo` + `workflow`** permissions stored in your OS credential helper.
2. Push this branch (do **not** push directly to `main`):
   ```bash
   git push -u origin ci/phase-9-corrections
   ```
3. Open a **draft PR** targeting `main` on GitHub and wait for all checks (`static-checks`, `unit-tests`, `build`, `integration-tests`, `db-safety` Postgres 16, `e2e-tests` Chromium/Firefox/WebKit, `security.yml` audit/Gitleaks/CodeQL).
4. Run `npm run smoke:check -- https://<vercel-preview-url>` against the PR's Vercel Preview URL.
5. Share any remote failure logs here if anything fails on Ubuntu CI, or approve merge once everything is green.
