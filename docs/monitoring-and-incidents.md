# Phase 7 — Monitoring and Incident Detection

Date: 2026-12-24  
Branch: `ci/phase-7-monitoring` (based on `ci/phase-6-safe-cd` at `ci/phase-6-safe-cd`)

## Monitoring Architecture (Zero Additional Paid Tools)

FlexHire uses lightweight, free-tier monitoring built on existing infrastructure:

1. **Built-in Incident Center (`backend/src/incidents/`):**
   - Captures categorized incidents (`microphone`, `speechMissing`, `access`, `conflict`, `upload`, `server`, `database`, `unavailable`, `timeout`, `rate`, `voice`, `transcription`, `network`, `browser`, `render`) using curated explanations (`catalog.js`).
   - Tags incidents with `release_id` (`VERCEL_GIT_COMMIT_SHA.slice(0, 12)`).
   - Attributes interview errors using SHA-256 token hashes — never stores raw invitation tokens or transcripts.
   - Notification channels (`email`, `telegram`) default to `unconfigured` and **never send external alerts** unless explicitly configured with authorized recipients.
2. **Health & Readiness Endpoint (`GET /health`):**
   - Checks SQLite health and PostgreSQL connectivity (when configured).
   - **Production:** returns minimal safe JSON (`{"status":"ok"}` with HTTP `200`, or `{"status":"degraded"}` with HTTP `503`).
   - **Non-production:** includes `requestId`, `uptime`, `checks.sqlite`, `checks.postgres` (latency & connectivity), `checks.email.configured`, and `memoryRssMb`.
3. **Structured Redacting Logger & Alert Deduplication (`backend/src/incidents/logger.js`):**
   - Single-line JSON log entries with ISO `timestamp`, `level`, `event`, `requestId`, `status`, `durationMs`, and recursively redacted `meta`.
   - `AlertDeduplicator` suppresses duplicate alerts for identical incident fingerprints inside a configurable cooldown window (default `5` minutes) and reports `suppressedCount` when re-alerting.
4. **Scheduled Read-Only Smoke & Latency Monitor (`.github/workflows/monitoring.yml`):**
   - Runs every 6 hours (`cron: '17 */6 * * *'`) plus manual `workflow_dispatch` against `https://www.flexhire.live`.
   - Uses `scripts/smoke-check.mjs` with configurable latency threshold (`SMOKE_MAX_LATENCY_MS`, default `5000` ms).
   - Verifies `/health`, `/`, `/pricing`, `/privacy`, `/terms`, `/signin`, `/robots.txt`, `/sitemap.xml`, and core security headers.

## What Is Never Logged

Strict redaction (`redactSensitive`) strips keys and token patterns matching:

- Passwords (`password`, `passwd`, `pwd`)
- OTP and verification codes (`otp`, `verification_code`)
- Authentication tokens & headers (`token`, `authorization`, `cookie`, `set-cookie`, `Bearer ...`, JWTs, `github_pat_...`)
- API keys & secrets (`api_key`, `apikey`, `secret`, `private_key`, `sk_live_...`, `sk_test_...`)
- Raw payment details (`card`, `cvv`, `cvc`)
- Private candidate content (`transcript`, `candidate_answer`, `resume_text`)
- Sensitive identity fields (`pan`, `aadhaar`, `ssn`)

## Free-Tier Monitoring Evaluation

| Tool                                        | Role                                      | Cost | Notes                                       |
| ------------------------------------------- | ----------------------------------------- | ---- | ------------------------------------------- |
| Built-in Incident Center                    | App, AI, voice, DB, browser incidents     | \$0  | Already integrated in Admin Panel           |
| GitHub Actions (`monitoring.yml`)           | Scheduled 6h smoke & latency checks       | \$0  | Uses existing free runner minutes           |
| Vercel Logs / Deployment status             | Serverless errors & build/deploy failures | \$0  | Available on existing Vercel plan           |
| Optional: UptimeRobot / Better Stack (Free) | 5-min external `/health` ping             | \$0  | Optional manual signup; not auto-configured |

## How to Check Application Health

```bash
# 1. Production read-only smoke + latency check (all 8 routes)
npm run smoke:check -- https://www.flexhire.live

# 2. Quick production health probe
curl -i https://www.flexhire.live/health

# 3. Run monitoring unit tests (redaction, structured logs, deduplication)
npm run test:monitoring

# 4. Run full local smoke check with stricter 2000ms latency threshold
SMOKE_MAX_LATENCY_MS=2000 npm run smoke:check -- https://www.flexhire.live
```

## Incident Response Procedure

1. **Detect:** Alert fires via scheduled `monitoring.yml` failure, Vercel deployment failure, or Admin Panel → Incident Center.
2. **Triage (first 5 minutes):**
   - Check `curl -i https://www.flexhire.live/health` (200 `ok` vs 503 `degraded`).
   - Identify impacted area using the Incident Center category & `release_id` (Commit SHA) and correlate logs via `requestId`.
   - Confirm whether issue is website, DB connectivity, AI/voice provider outage, auth, or payment webhook.
3. **Mitigate:**
   - **Bad release:** Perform Vercel Instant Rollback (see [deployment-pipeline.md](deployment-pipeline.md)).
   - **AI / Voice outage:** Confirm graceful fallback (`needs_review` for reports, backup voice/typed input for candidates).
   - **DB outage:** Pause writes/migrations and check Supabase status & connection pool capacity (see [database-safety-report.md](database-safety-report.md)).
4. **Verify Recovery:** Re-run `npm run smoke:check -- https://www.flexhire.live` and confirm affected flows recover cleanly.
5. **Postmortem:** Mark incident resolved in Incident Center and record root cause, timeline, and follow-up test/guard.
