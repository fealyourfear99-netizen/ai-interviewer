# Phase 2 — Automated Security Protection Report (`docs/security-ci-report.md`)

**Branch:** `ci/phase-2-security`
**Base branch:** `ci/phase-1-stabilize` (`10bba51`, branched from `main` at `c0cc8d2`)
**Scope:** Defensive CI/CD security automation and code review only. No offensive testing was performed against the live site, and no production deployment was triggered.

## 1. Security Policy & Enforcement

- **High / Critical Dependency Gate:** CI fails on any unresolved `high` or `critical` npm advisory (`npm audit --audit-level=high`). Blind `npm audit fix --force` is prohibited.
- **Secret Scanning & `.env` Protection:**
  - `scripts/security-check.mjs` (`npm run security:env-guard`) verifies `.gitignore` covers `.env`, `.env.*`, `!.env.example`, `*.key`, and `*.pem`; blocks tracked `.env`/key/DB files; flags any `VITE_*` references to private secret names; and scans tracked source/config files for high-confidence credential patterns without ever printing matched values.
  - `.github/workflows/security.yml` runs the open-source Gitleaks CLI (`v8.24.3`) with `--redact --exit-code 1` across full git history (`fetch-depth: 0`).
- **Static Security Analysis:** `.github/workflows/security.yml` runs GitHub CodeQL (`github/codeql-action/*@v3`) on `javascript-typescript` with `queries: security-and-quality`.
- **Minimum GitHub Actions Permissions:** Workflow-level `permissions: contents: read`; only the `codeql` job adds `security-events: write` to upload SARIF alerts.
- **Automated Updates:** `.github/dependabot.yml` configures weekly Monday updates for both `npm` (grouping minor/patch updates) and `github-actions` ecosystems.

## 2. Dependency Audit Results (`npm audit`)

| Severity | Count | Details                                                                                                                          | Action Taken                                                             |
| -------- | ----- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Critical | 0     | None                                                                                                                             | No upgrade needed                                                        |
| High     | 0     | None                                                                                                                             | No upgrade needed                                                        |
| Moderate | 0     | None                                                                                                                             | No upgrade needed                                                        |
| Low      | 1     | `hono <4.13.26` (`GHSA-fchq-xxfc-3c5m`, CVSS 3.7, transitive via `@modelcontextprotocol/sdk@1.32.2` → `@hono/node-server@2.1.8`) | Monitored via Dependabot; FlexHire does not use Hono AWS Lambda adapters |

## 3. Defensive Controls Review Matrix

| Control Area                          | Files Inspected                                                                                                 | Status / Notes                                                                                                                    |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Recruiter authentication              | `backend/src/auth/auth.js`                                                                                      | HS256-only `jwt.verify`, `bcrypt` cost 10, live DB membership/approval check, strict `type` separation                            |
| Candidate data privacy                | `backend/src/candidate/candidateReports.js`, `backend/src/privacy/age.js`                                       | Exact tenant scoping (`c.org_id = j.org_id`), soft-delete check, internal notes stripped, age gate (`AGE_REQUIRED`), DPDP erasure |
| Superadmin MFA & access revocation    | `backend/src/admin/adminRoutes.js`, `backend/src/admin/adminAccess.js`                                          | Requires `type: 'admin_session'`, `role: 'superadmin'`, `mfa: true`, and active `admin_access` DB grant                           |
| Developer / administrator permissions | `backend/src/admin/adminAccess.js`                                                                              | Role-scoped `allowed()` matrix separating `owner` vs `administrator`                                                              |
| Session expiration & revocation       | `backend/src/auth/auth.js`                                                                                      | `session_reset_epoch` invalidates older JWTs and portable links (preserving MFA-verified owner session)                           |
| Supabase Row Level Security (RLS)     | `backend/src/db/schema.postgres.sql`, `backend/src/db/migrations/*.sql`, `backend/src/incidents/store.js`, etc. | `ENABLE ROW LEVEL SECURITY` verified across candidate, admin, privacy, incident, device, and login history tables                 |
| Billing authorization                 | `backend/src/billing/routes/orders.js`                                                                          | `requireAuth` + `workspaceAccess` age gate, atomic coupon update, `409` expected-total mismatch check                             |
| API key handling & vault              | `backend/src/keys/vault.js`, `backend/src/keys/secrets.js`                                                      | AES-256-GCM with 16-byte random IV + auth tag; `maskKey` returns last 4 chars only; fail-closed secret checks                     |
| Rate limiting                         | `backend/src/middleware/rateLimit.js`                                                                           | Sliding-window limiter returning `429` + `Retry-After` + `X-RateLimit-*` headers (per-process memory store)                       |
| Webhook verification                  | `backend/src/services/notifications/webhookService.js`                                                          | HMAC-SHA256 `t=<unix>,v1=<hex>`, 300s timestamp tolerance, `crypto.timingSafeEqual`                                               |
| `.env` & test fixture hygiene         | `.gitignore`, `.env.example`, `scripts/security-check.mjs`, `.github/workflows/ci.yml`                          | Only `.env.example` tracked; CI generates ephemeral `JWT_SECRET` and `ENCRYPTION_MASTER_KEY` per job                              |

## 4. Residual Hardening Recommendations

- Replace the personal email (`fealyourfear99@gmail.com`) and project-specific Supabase URL in `.env.example` with generic placeholder values (e.g., `noreply@example.com`, `https://your-project.supabase.co`).
- Move rate limiting to a shared durable store (e.g., Redis/KV) before scaling horizontally across multiple stateless instances.
- Periodically review `ENABLE ROW LEVEL SECURITY` policies in Supabase directly to confirm anon/authenticated roles have zero unintended access.
- Upgrade `@modelcontextprotocol/sdk` when an upstream release bumps `hono` past `4.13.26` to clear the single low-severity transitive advisory.

## 5. Files Added / Modified in Phase 2

- `.github/dependabot.yml` (created)
- `.github/workflows/security.yml` (created)
- `scripts/security-check.mjs` (created)
- `package.json` (added `security:audit`, `security:env-guard`, and Prettier coverage for new workflow/config files)
- `docs/security-ci-report.md` (created)

## 6. Verification Results

- **Local security guard (`npm run security:env-guard`):** Run after committing/staging — see final report.
- **Local npm audit (`npm run security:audit`):** 0 high/critical vulnerabilities (1 low transitive advisory in `hono`).
- **Remote push & GitHub Actions:** Same PAT limitation as Phase 1 — pushing `.github/workflows/security.yml` and `.github/dependabot.yml` requires the `workflow` scope (classic PAT) or `Workflows: Read and write` (fine-grained PAT).
