# D5 · Hosting and refresh checks

Use the exact HTTPS deployment for the preview commit. A Vercel login screen means the request has yet to reach FlexHire. Keep deployment protection enabled. Use a signed-out browser context for the application checks.

| Route                                                                                           | Expected after direct navigation and refresh                                                                    |
| ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `/admin`, `/admin.html`, `/admin?tab=tree`                                                      | Express sends the sign-in shell with no-store and noindex. A verified staff session is required for team data.  |
| `/api/admin/auth/me`, `/api/admin/stats`, `/api/admin/project-tree`, `/api/admin/login-history` | Signed-out clients receive 401 JSON without private data.                                                       |
| `/jobs`, `/jobs/:id`                                                                            | Recruiter API. Signed-out clients receive 401 JSON. The workspace page is `/app/interviews`.                    |
| `/i/:token`                                                                                     | Invitation API. Unknown invitations return 404 JSON. Open the candidate page at `/interview/:token`.            |
| `/api`, `/i` and unknown API endpoints                                                          | 404 JSON. The public configuration is at `/api/site/config`.                                                    |
| `/app/*`, `/portal/*`, `/auth/callback`, `/share/*`                                             | The React app handles navigation. Signed-out workspace visitors go to sign-in with the original path preserved. |

## Repeat verification

1. Run `npm run vercel-build`. The public export excludes the admin HTML file, old console script, source maps and server files. The function includes the generated admin shell. Every Vercel preview build runs the signed-out route checks against the built frontend and an isolated SQLite fixture. UI code remains visible in browser bundles. Keep records, keys and project history on the server.
2. Run `npm run test:hosting` for SQLite and `npm run test:hosting -- --postgres --browser` for disposable PostgreSQL and desktop/mobile Chromium. See [database setup](database-parity.md) for PG_BIN. Use Playwright with Chromium for browser checks. Run `node tests/handoffs-ui.mjs` to exercise authenticated owner and team sessions on local fixtures.
3. Run `npm run test:hosting -- --browser https://DEPLOYMENT` with the exact Vercel preview host and any required automation credential supplied privately as `VERCEL_AUTOMATION_BYPASS_SECRET`. Only GET requests to the preview are used for the signed-out checks. Keep real invitation links and credentials out of test output. Never substitute production.
4. Before rollout, apply the D1–D4 migrations separately. Reading an invitation during an upgrade does not enable draft writes on an older schema. Keep the preview separate from production.
