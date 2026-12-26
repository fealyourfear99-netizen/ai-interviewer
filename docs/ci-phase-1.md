# Phase 1 — Stabilize Continuous Integration (`docs/ci-phase-1.md`)

**Branch:** `ci/phase-1-stabilize`
**Base commit:** `c0cc8d2` (`main`)

## 1. What Was Broken

1. `.github/workflows/ci.yml` only ran on `workflow_dispatch`, had no `permissions` block, no concurrency cancellation, no timeouts, and mixed all checks into one monolithic job.
2. **Prettier formatting drift** in 4 files:
   - `backend/src/admin/routes/content.js`
   - `frontend/src/components/auth/AccessHeader.tsx`
   - `tests/test_content_manager.mjs`
   - `index.html`
3. **`mcp/tools/codebaseTools.js`** (`list_project_files`) used depth-first recursion capped at 100 entries, omitting `backend/src/server.js` and breaking `npm run mcp:test`.
4. **`.env` leakage in isolated tests:**
   - `tests/test_candidate_profiles.js` deleted `DATABASE_URL`/`PGPASSWORD`/`SUPABASE_URL`/`VERCEL`, allowing `dotenv/config` to reload them from `.env`.
   - `backend/src/interview/brain.test.js` deleted `GEMINI_API_KEY`, allowing `dotenv/config` to reload a live API key and hit external network APIs.
5. **Outdated test contracts in `tests/test_fullstack_features.js`** after recent security hardening:
   - Asserted `/JWT_SECRET must be set/` instead of the stricter `/JWT_SECRET must be a unique secret of at least 32 characters/` thrown by `backend/src/keys/secrets.js`.
   - Did not declare adult age via `POST /api/privacy/workspace` or `POST /api/privacy/registration` before creating jobs/starting interviews.
   - Did not provide `resume_text` when starting the resume-required blind coding job.
   - Signed an admin JWT without an `admin_access` MFA session (`type: 'admin_session'`, `mfa: true`, `challenge`, `session`).
6. **Legacy tests incompatible with current architecture (preserved, not deleted):**
   - `tests/test_bolt_landing_and_auth.js` checks removed pre-React static HTML IDs (`#bolt-hero-showcase`, etc.).
   - `tests/test_problems_1_2_3.js` Problem 2 reads plaintext OTPs from `users.verification_code` and `admin_otps.otp_code`, which are now SHA-256/HMAC hashed (covered by `tests/test_security.mjs` and `tests/test_admin_system.js`).

## 2. What Was Fixed

- Updated [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) with:
  - Triggers: `pull_request` (`main`), `push` (`main`), `workflow_dispatch`.
  - Minimum permissions (`permissions: contents: read`), concurrency control (`cancel-in-progress: true`), Node.js 22 with npm caching, `npm ci`, and explicit job timeouts.
  - Four separated jobs: `static-checks` (Prettier, TypeScript, full syntax check), `unit-tests` (core, security, Supabase/CAPTCHA, MCP, domain & AI tests in isolated in-memory SQLite), `build` (`npm run vercel-build`), and `integration-tests` (isolated SQLite server, HTTP 200 SPA/SEO smoke checks, `test_admin_system.js`, `test_fullstack_features.js`).
  - No production deployment triggers modified.
- Fixed `list_project_files` in `mcp/tools/codebaseTools.js` to scan breadth-first with deterministic sorting.
- Fixed `.env` isolation in `tests/test_candidate_profiles.js` and `backend/src/interview/brain.test.js`.
- Updated `tests/test_fullstack_features.js` to satisfy current fail-closed JWT, age verification, resume, and admin MFA session contracts.
- Updated Problem 1 setup (`flexhire_age`, `admin_access` MFA grant, empty JSON object on `/auth/resend-code`, and optional chaining on `meData.user?.verification_code`) in `tests/test_problems_1_2_3.js`.
- Formatted all modified and drifted files with Prettier.

## 3. Files Changed

- `.github/workflows/ci.yml`
- `backend/src/admin/routes/content.js` (Prettier only)
- `backend/src/interview/brain.test.js`
- `frontend/src/components/auth/AccessHeader.tsx` (Prettier only)
- `index.html` (Prettier only)
- `mcp/tools/codebaseTools.js`
- `tests/test_candidate_profiles.js`
- `tests/test_content_manager.mjs` (Prettier only)
- `tests/test_fullstack_features.js`
- `tests/test_problems_1_2_3.js`
- `docs/ci-cd-audit.md` (created)
- `docs/ci-phase-1.md` (created)

## 4. Verification Results

- **Static checks:** `npm run format:check` (0 warnings), `npm run typecheck` (0 errors), `node --check` across all `backend/src`, `api`, `mcp`, `scripts`, and `frontend/public/js` modules (0 errors).
- **Unit & security tests (isolated in-memory SQLite):** `npm test`, `tests/test_supabase_integration.js`, `npm run mcp:test`, `test_age_preferences.mjs`, `test_content_manager.mjs`, `test_fullscreen.js`, `test_hiring.js`, `test_incidents.mjs`, `test_interview_links.mjs`, `test_interview_voice.mjs`, `test_reset_sessions.mjs`, `test_sign_in_links.mjs`, `test_wavenet.mjs`, `test_candidate_profiles.js`, `backend/src/ai/roleDraft.test.js`, `backend/src/ai/transcription.test.js`, `backend/src/interview/brain.test.js` — **all passed**.
- **Integration tests (isolated SQLite server):** `test_admin_system.js`, SPA/SEO HTTP 200 smoke checks (`/`, `/pricing`, `/interview`, `/health`, `/robots.txt`, `/sitemap.xml`), and `test_fullstack_features.js` (all 17 checks) — **all passed**.
- **Not passing / deferred (documented, not deleted):**
  - `tests/test_bolt_landing_and_auth.js` (legacy pre-React HTML IDs).
  - `tests/test_problems_1_2_3.js` Problem 2 (legacy plaintext DB OTP reads).
  - `tests/test_device_checks.cjs` (requires undeclared `playwright-core`).
  - `tests/test_postgres.js` / `tests/test_admin_postgres.js` (require a Postgres service container).

## 5. GitHub Actions Run

- **Push blocked by token scope:** `git push -u origin ci/phase-1-stabilize` was rejected by GitHub because the configured Personal Access Token does not have the `workflow` scope (required to update `.github/workflows/ci.yml`).
- **`gh` CLI unavailable:** `gh` is not installed in this environment, so a draft PR could not be opened automatically.
- **Next step to complete remote verification:** Grant the `workflow` scope (classic PAT) or `Workflows: Read and write` (fine-grained PAT), run `git push -u origin ci/phase-1-stabilize`, and open a draft PR targeting `main` to trigger and verify the GitHub Actions run.
