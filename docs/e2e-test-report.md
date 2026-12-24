# Phase 3 — End-to-End Application Testing Report

Date: 2026-12-24  
Branch: `ci/phase-3-e2e` (based on `ci/phase-2-security` at `5b13ce2`)  
Framework: Playwright (`@playwright/test@1.66.1`)

## Summary

Phase 3 adds a repeatable, isolated Playwright end-to-end test suite covering FlexHire's public website, recruiter workspace, candidate interview flow, admin RBAC/audit APIs, and sandbox billing guardrails. All tests run against a disposable SQLite database (`/tmp/flexhire-e2e.sqlite`) with deterministic offline AI responses (`GEMINI_API_KEY=''`), isolated test identities, and mocked third-party services.

No production data, real invitations, real payments, or production interview credits are used.

## Test Infrastructure

- `playwright.config.ts`: Configures 5 projects across desktop, tablet, and mobile viewports:
  - `chromium-desktop` (`1280x800`)
  - `chromium-tablet` (`768x1024`)
  - `chromium-mobile` (`390x844`)
  - `firefox-desktop` (`1280x800`)
  - `webkit-desktop` (`1280x844` / desktop preset)
  - Artifacts: `trace: 'retain-on-failure'`, `video: 'retain-on-failure'`, `screenshot: 'only-on-failure'`
- `e2e/constants.mjs`: Isolated port (`3010`), disposable SQLite DB path, state JSON path, deterministic test secret helper.
- `e2e/start-server.mjs`: Starts `backend/src/server.js` in strict test isolation (`NODE_ENV=test`, empty `DATABASE_URL`/`PGPASSWORD`/`SUPABASE_URL`/`GEMINI_API_KEY`), resets SQLite, and seeds:
  - Organization `org_e2e_acme` (`Acme E2E Labs`, `free_trial`, `10` included interviews)
  - Recruiter `recruiter@e2e.test` with adult `flexhire_age` preference
  - Platform owner `e2e-owner@platform.internal` and staff admin `admin@e2e.test` with `admin_access` MFA grants
  - 6-question interview job `job_e2e_six_q` (`resume_required = 0`)
  - Pending candidate `sam@e2e.test` with invite token `e2e-invite-token-six-q`
  - Completed candidate `maya@e2e.test` with released feedback report
- `.github/workflows/ci.yml`: Adds `e2e-tests` matrix job (`browser: [chromium, firefox, webkit]`) that runs `npm ci`, `npm run build` (so `frontend/public` always reflects the commit under test), installs Playwright browsers with `--with-deps`, runs the suite, and uploads `playwright-report/` and `test-results/` on failure (`retention-days: 7`).
- `package.json`: Adds `test:e2e` and `test:e2e:chromium` scripts.
- `.gitignore`: Ignores `test-results/` and `playwright-report/`.

## Verified Local Results (`npm run test:e2e:chromium`)

Command: `npm run test:e2e:chromium`  
Result: **19 passed, 2 skipped, 0 failed (12.1s)**

The 2 skipped tests are the stateful sandbox billing order mutation test on `chromium-tablet` and `chromium-mobile`, which is intentionally executed once on `chromium-desktop` to prevent cross-worker mutation conflicts.

| Suite                       | Coverage                                                                                                                                                                                                                                                                                                                                                                                                               | Desktop (`1280x800`) | Tablet (`768x1024`)    | Mobile (`390x844`)     |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | ---------------------- | ---------------------- |
| `e2e/public.spec.ts`        | Homepage loads, hero CTA clickable/unblocked, hero video plays twice and stops, no horizontal overflow, no uncaught `pageerror`                                                                                                                                                                                                                                                                                        | Passed               | Passed                 | Passed                 |
| `e2e/public.spec.ts`        | Pricing stepper updates quantity/totals, `/privacy` and `/terms` render with no overflow                                                                                                                                                                                                                                                                                                                               | Passed               | Passed                 | Passed                 |
| `e2e/public.spec.ts`        | `/signin` and `/signup` render accessible headings with no overflow                                                                                                                                                                                                                                                                                                                                                    | Passed               | Passed                 | Passed                 |
| `e2e/recruiter.spec.ts`     | Registers real opaque workspace device handle (`POST /api/devices`), loads `/app` (`Hiring overview`) with no overflow, persists company profile edits via `/auth/company-profile` & `/auth/me`, navigates `/app/templates`, `/app/interviews`, `/app/interviews/:jobId/results`, verifies CSV export (`/jobs/:jobId/export.csv`), verifies free-trial credit balance `>= 10`, loads `/app/billing` and `/app/profile` | Passed               | Passed                 | Passed                 |
| `e2e/candidate.spec.ts`     | Opens `/interview/:token` consent UI, confirms button stays disabled until checked, checks consent and persists, drives 6-question deterministic offline interview loop via `POST /i/:token/answer` (desktop), verifies candidate history and released feedback accordion on `/portal/profile`                                                                                                                         | Passed               | Passed                 | Passed                 |
| `e2e/admin-billing.spec.ts` | Owner vs staff admin vs recruiter RBAC, `/api/admin/support`, `/api/admin/audit-logs`, login history                                                                                                                                                                                                                                                                                                                   | Passed               | Passed                 | Passed                 |
| `e2e/admin-billing.spec.ts` | Sandbox billing order (`minutes: 30`) creates pending order and prevents duplicate fulfillment                                                                                                                                                                                                                                                                                                                         | Passed               | Skipped (desktop-only) | Skipped (desktop-only) |

## Key Issues Found & Fixed During Phase 3

1. **Stale prebuilt bundle served by `backend/src/server.js`:** The backend serves static assets from `frontend/public`. Before running `npm run build`, an outdated `HomePage-BhJXMKSI.js` chunk lacked the `finishFilm` replay-twice-and-stop handler. Added `npm run build` to the `e2e-tests` job in `.github/workflows/ci.yml` and rebuilt locally.
2. **Opaque workspace session handle requirement:** The latest frontend (`frontend/src/lib/api.ts`) requires an `fh-workspace-<uuid>` handle from `POST /api/devices` rather than a raw JWT in `localStorage`. Updated `e2e/recruiter.spec.ts` to register a real device session via `page.request.post('/api/devices', ...)`.
3. **API route & payload alignment in tests:**
   - Interview turn endpoint is `POST /i/:token/answer` (with `answerText`), not `/i/:token/turn`.
   - Recruiter CSV export endpoint is `/jobs/:id/export.csv`.
   - Sandbox billing order requires a supported duration tier (`minutes: 30`).
4. **Candidate feedback accordion selector:** `/portal/profile` contains two `<details>` blocks (`View AI report` and `Hiring team decision`). Targeted `details.fh-team-decision summary` explicitly.
5. **External consent banner flakiness:** The third-party TermsFeed script (`https://cdn.termsfeedtag.com/...`) asynchronously rendered overlays over form controls during candidate tests. Mocked/aborted `https://cdn.termsfeedtag.com/**` in `e2e/candidate.spec.ts` for deterministic routine CI.

## Browser Matrix Status

- **Chromium (`desktop`, `tablet`, `mobile`):** Installed and verified locally (**19 passed, 2 skipped, 0 failed**).
- **Firefox (`desktop`) & WebKit (`desktop`):** Configured in `playwright.config.ts` and `.github/workflows/ci.yml` matrix, **not executed locally** because only Chromium binaries are installed in this environment.

## Remaining Untested Journeys

The following journeys are not yet automated in browser UI specs and remain manual or follow-up work:

- Live browser WebRTC camera, microphone, and speech recognition streaming during an interview.
- Full recruiter UI wizard flow for creating an interview role from scratch, picking a template, editing questions, and sending email invites via UI modals.
- Full candidate UI typing/submission of all 6 answers inside `LiveInterview.tsx` with mid-interview browser reload recovery (currently exercised via backend API loop + browser consent and profile verification).
- Interactive Admin Panel UI forms (MFA enrollment/verification screens, team invite modal, role change dropdown, access revocation UI).
- Live TermsFeed cookie consent banner acceptance/decline interaction (mocked out in candidate tests to avoid external CDN flakiness).
- Real payment gateway checkout UI & signed webhook delivery (only sandbox pending order & duplicate fulfillment guard are tested).
- Email inbox delivery and magic-link click-through.
- Cross-browser execution on Firefox and WebKit (pending GitHub Actions run).
