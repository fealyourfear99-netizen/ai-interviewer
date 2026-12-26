# Phase 4 — AI Interview Quality Assurance Report

Date: 2026-12-24  
Branch: `ci/phase-4-ai-qa` (based on `ci/phase-3-e2e` at `28d16db`)

## Summary

Phase 4 adds a dedicated, zero-cost, deterministic regression test suite for FlexHire's AI interview engine, voice synthesis/fallback pipeline, evidence-based scoring rubric, and final report privacy boundaries.

Two testing modes are provided:

1. **Free deterministic mode (default on every PR and push):** `npm run test:ai-qa` (`tests/test_ai_qa.mjs`), integrated into the `unit-tests` job in `.github/workflows/ci.yml`. Uses mocked HTTP/providers and in-memory SQLite. Makes zero billable API calls.
2. **Optional manual real-provider mode:** `npm run test:ai-qa:live` (`scripts/ai-qa-live.mjs`), wired into `.github/workflows/ai-qa-live.yml` (`workflow_dispatch` only, GitHub Environment `ai-qa-live` for manual approval and separate capped secrets). Refuses to run without `ALLOW_LIVE_AI_QA=RUN_LIVE_QA` and enforces a hard cap (`MAX_LIVE_QA_REQUESTS`, default `3`, max `5`).

## Verified Results

Command: `npm run test:ai-qa`  
Result: **11 passed, 0 failed (170 ms)**

| Area                              | Automated Assertions Verified                                                                                                                                                                                                                                                                                                                                                         | Status |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Voice — Deepgram Aura-2           | Returns valid MP3 buffer (`> 44` bytes), retries once on transient `503` and fires `onRetry`, does **not** retry permanent `401`, rejects non-audio `Content-Type` and empty/short buffers                                                                                                                                                                                            | Passed |
| Voice — Google WaveNet            | Selects `en-IN` for English and `hi-IN` for Hindi Devanagari, enforces `5000`-byte input limit, rejects HTTP errors and invalid/short decoded audio                                                                                                                                                                                                                                   | Passed |
| Voice — Sarvam AI                 | Verifies `generateSarvamAudio` contract (`bulbul:v3`, `maxRetries: 0`, `timeoutInSeconds: 6`, empty audio throws)                                                                                                                                                                                                                                                                     | Passed |
| Voice — Client & Fallback         | `requestVoice` handles `503` outages, empty audio blobs, and immediate `AbortSignal` cancellation; `deviceSpeech` falls back cleanly to `en-IN`/`hi-IN` defaults when voice list is empty                                                                                                                                                                                             | Passed |
| Voice — Route Guards              | `/api/tts/speak` bypasses Deepgram Aura for Hindi, enforces active interview question match, and sets `X-Voice-Provider` header                                                                                                                                                                                                                                                       | Passed |
| Interview State                   | Clamps `max_questions` to `6`, produces exactly 6 unique AI questions + 6 ordered candidate answers (`12` turns), idempotent concurrent duplicate submissions, `409` on stale `questionIndex`, refresh recovery without duplicating turns, `repeat` assistance intent does not consume a turn, stays `in_progress` until final question completes, transitions cleanly to `completed` | Passed |
| AI Scoring — Synthetic Archetypes | Evaluates 8 synthetic answer types (strong detailed, partial, incorrect, empty, irrelevant, short technically correct, transcription typo, refusal/`"I don't know"`), keeps scores in `[0, 100]`, prevents fabricated positive points on empty/refusal answers, distinguishes skipped from incorrect/irrelevant                                                                       | Passed |
| AI Scoring — Formula & Safety     | Matches `question_evidence_v2` formula (`average = round(sum/n)`, `penalty = skipped * 5`, `cap = 25` when `skipped >= 2                                                                                                                                                                                                                                                              |        | skipped/n >= 0.35`), rejects cross-question evidence (`source: '1.1'`on turn`3`) as `needs_review`, flags fabricated quotes via `validateEvidenceQuotes`with`confidence: 'low'` | Passed |
| AI Outage & Human Control         | Technical AI outage returns `evaluation_status: 'needs_review'`, `overall_score: null`, `candidate_verdict: 'NEEDS_REVIEW'` (never silently marks `NOT_RECOMMENDED`); leaves `reports.manual_decision` and `reports.reviewer_note` unset so recruiters retain final hiring decisions                                                                                                  | Passed |
| Final Report & Privacy            | `candidateScorecard` includes all Q&A pairs, scores, covered points, and missing points; strips recruiter-private fields (`red_flags`, `resume_claims`, `hiring_clarification`, `internal_notes`, `recruiter_notes`); persists cleanly across DB reload                                                                                                                               | Passed |

## Live Safety Gate Check

Verified that `node scripts/ai-qa-live.mjs` refuses to run without `ALLOW_LIVE_AI_QA=RUN_LIVE_QA` (exits non-zero immediately with zero network requests).

## Existing Companion Suites

The repository also retains these existing suites run by CI:

- `tests/test_interview_turns.js` — turn ordering, 6-question cap, evidence alignment
- `tests/test_interview_voice.mjs` — slow cold-start audio survival (5268 ms), cancellation, empty voice list
- `tests/test_wavenet.mjs` — WaveNet synthesis and fallback tests
- `backend/src/ai/roleDraft.test.js` and `backend/src/ai/transcription.test.js`

## Testing Limitations (What Mocks Cannot Prove)

- **Real audio intelligibility & prosody:** Mocked MP3 buffers verify headers, sizes, retries, and failover, not pronunciation, pacing, background noise, or speaker naturalness on Deepgram Aura-2, Sarvam `bulbul:v3`, Google WaveNet, or Edge Neural voices.
- **Live microphone permission denial & real WebRTC capture:** Headless Node tests cannot validate OS/browser microphone permission prompts, hardware echo cancellation, or live audio stream interruption during real candidate speech.
- **Overlapping/duplicate audio playback in real browsers:** Automated client tests verify `AbortSignal` cancellation; real DOM `<audio>` race conditions across Safari/iOS autoplay policies still require manual or browser-level checks.
- **True AI semantic grading accuracy:** Synthetic rubric tests prove the scoring math, evidence-reference enforcement, and anti-fabrication guards, not whether a live LLM accurately grades nuanced open-ended engineering answers or transcription errors.
- **Live transcription accuracy (Deepgram / Gemini STT):** Real accent, Hindi/Hinglish code-switching, and noisy-room accuracy can only be evaluated with real audio samples via the manual live workflow or human QA.
- **Cross-instance Postgres locking & billing credits:** Deterministic tests use in-memory SQLite; multi-instance Postgres `FOR UPDATE` locking and real payment/credit webhooks require staging environment verification.

## Files Added / Changed

- `tests/test_ai_qa.mjs` — Phase 4 deterministic AI QA regression suite
- `scripts/ai-qa-live.mjs` — Opt-in bounded live provider smoke check
- `.github/workflows/ai-qa-live.yml` — Manual-only GitHub Actions workflow (`ai-qa-live` environment)
- `.github/workflows/ci.yml` — Runs `node --test tests/test_ai_qa.mjs` in `unit-tests`
- `package.json` — Adds `test:ai-qa` and `test:ai-qa:live`
- `docs/ai-quality-report.md` — This report
