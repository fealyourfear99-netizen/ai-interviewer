# Phase 6 — Safe Continuous Deployment Pipeline

Date: 2026-12-24  
Branch: `ci/phase-6-safe-cd` (based on `ci/phase-5-db-safety` at `f23737e`)  
Production Domain: `https://www.flexhire.live` (subdomains preserved: `app.`, `blog.`, `pricing.`, `admin.`)

## Desired Release Workflow

```text
Developer branch
  → Pull request targeting main
  → Automated CI checks (static, unit, AI QA, DB safety, build, E2E, security)
  → Vercel Preview deployment
  → Read-only Preview smoke verification (scripts/smoke-check.mjs)
  → Review & explicit approval
  → Merge into main
  → Single authoritative Production deployment (Vercel Git Integration)
  → Production health verification (/health + smoke checks)
```

## Single Authoritative Production Deployment Path

- **Primary path:** Vercel Git integration deploys `main` to `https://www.flexhire.live` and PR branches to isolated Preview URLs.
- **No duplicate auto-deployers:** None of `ci.yml`, `security.yml`, `ai-qa-live.yml`, or `preview-smoke.yml` trigger deployments.
- **Fallback manual path:** `.github/workflows/vercel-deploy.yml` is strictly `workflow_dispatch`, gated to `refs/heads/main`, bound to GitHub Environment `production` (for optional manual approval), serialized with `concurrency: { group: vercel-production-deploy, cancel-in-progress: false }`, and never logs `VERCEL_DEPLOY_HOOK`.
- **Build safety:** `vercel.json` runs `npm run vercel-build` (`scripts/build-vercel.mjs`), which validates `JWT_SECRET` and `ENCRYPTION_MASTER_KEY` when `VERCEL=1`, builds the frontend, and aborts if any private file (`.sql`, `.key`, `.pem`, `.sqlite`, `.env`, `.map`, `.log`, symlinks) appears in `public/`.

## Branch Protection / Ruleset Settings (GitHub)

Configure in **GitHub → Settings → Rules → Rulesets → New branch ruleset** (or Branch Protection on `main`):

- Require a pull request before merging (at least 1 approval where supported)
- Require status checks to pass before merging:
  - `Format, Typecheck & Syntax`
  - `Unit & Security Tests`
  - `Production Build`
  - `HTTP Integration Tests`
  - `Database Safety & Migrations (Postgres 16)`
  - `Playwright E2E (chromium)` (and `firefox`/`webkit` once green)
  - `Dependency Audit (npm)`
  - `Secret & Env Guard`
- Block force pushes and branch deletions on `main`
- **Plan limitation note:** On GitHub **Free** for **private** repositories, enforced branch protection / required reviewers / protected environment approvals may require **GitHub Pro/Team** or making the repository public. Do **not** upgrade without explicit approval; as a free alternative on private Free repos, enforce PR-only merges by team discipline, keep `vercel-deploy.yml` manual-only, and verify all checks are green before merging.

## Environment Variable Isolation (Vercel)

In **Vercel → Project Settings → Environment Variables**:

- **Production only:** `DATABASE_URL` (production Supabase), `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `RAZORPAY_KEY_SECRET`, `ADMIN_EMAIL`, `DEEPGRAM_API_KEY`, `SARVAM_API_KEY`, `GOOGLE_TTS_CREDENTIALS_JSON`.
- **Preview only:** Separate non-production test/staging database URL (or empty `DATABASE_URL` for isolated demo mode), test-mode payment keys only (`sk_test_*`), non-production webhook secrets, and a dedicated preview `JWT_SECRET` / `ENCRYPTION_MASTER_KEY`.
- **Never** copy production database URLs or live payment keys into Preview.
- **Never** commit `.env`, Vercel tokens, or deploy hook URLs (enforced by `scripts/security-check.mjs` + Gitleaks).

## Deployment Commit Verification

- In Vercel Deployment Details, confirm the **Source Commit SHA** matches the approved PR merge commit SHA on `main` before running post-deploy checks.
- Run read-only smoke verification:
  - Locally: `npm run smoke:check -- https://<preview-or-prod-url>`
  - Via GitHub Actions: run `Deployment Smoke Verification` (`workflow_dispatch` in `.github/workflows/preview-smoke.yml`), restricted to HTTPS `*.vercel.app` or `*.flexhire.live`.

## Controlled Failing-Gate Demonstration (Local)

Verified locally on 2026-12-24 without modifying `main`:

1. **Smoke check healthy baseline:** All 8 routes (`/health`, `/`, `/pricing`, `/privacy`, `/terms`, `/signin`, `/robots.txt`, `/sitemap.xml`) returned HTTP `200` and `/health` returned `{"status":"ok"}`.
2. **Controlled failing smoke target:** `node scripts/smoke-check.mjs http://127.0.0.1:3010/nonexistent` failed closed (exit non-zero).
3. **Controlled destructive migration:** A temporary `backend/src/db/migrations/999-temp-fail-demo.sql` containing `DROP TABLE users;` was **blocked** by `npm run db:validate-migrations` (exit non-zero) and removed immediately afterward.

## Rollback Procedure (Zero-Downtime)

1. Open **Vercel Dashboard → Project → Deployments**.
2. Filter by **Production** and locate the previous **Ready** known-good deployment (note its Commit SHA).
3. Open its `⋮` menu → **Promote to Production** (Instant Rollback). Traffic cuts over immediately with zero rebuild.
4. Re-verify live health: `npm run smoke:check -- https://www.flexhire.live`.
5. If a database migration was involved, follow [database-safety-report.md](database-safety-report.md) — additive migrations roll back cleanly at the app layer; destructive changes require restoring from a verified pre-migration backup.
6. File a revert PR on GitHub so `main` matches the rolled-back production commit.

## Pre-Production Approval Checklist

Do **not** deploy to production until explicitly approved:

- **CI Results:** Local verification passed across Phases 1–6 (`format:check`, `typecheck`, `security:env-guard`, `test:ai-qa`, `db:validate-migrations`, `test:db-safety` SQLite, `test:e2e:chromium` 19 passed / 2 skipped / 0 failed, `smoke:check` 8/8 routes). Remote GitHub Actions runs are **pending push** because the current PAT lacks `workflow` scope.
- **Preview URL:** Pending push + Vercel Preview build once branches `ci/phase-1-stabilize` through `ci/phase-6-safe-cd` are pushed.
- **Deployment Configuration:** `vercel.json` custom domains, headers, redirects, and rewrites **preserved unchanged**; `vercel-deploy.yml` upgraded with `concurrency` + `production` environment.
- **Expected Costs:** **\$0 additional cost** — uses existing GitHub Actions free minutes, Vercel Hobby/existing plan, and free deterministic CI mocks. No paid features or upgrades enabled.
- **Rollback Ready:** Vercel Instant Rollback documented above.
- **Production Changes:** None triggered during Phases 1–6. Waiting for explicit user approval before merging to `main` and deploying to `https://www.flexhire.live`.
