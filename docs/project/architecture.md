# FlexHire architecture and build sequence

This is the implementation plan. Run `npm run tree` for the next task and its current evidence. The [handoff guide](README.md) explains how to update the record. Each row below links to an implementation starting point. The IDs correspond to the handbook, checklist and verification tasks in [the catalog](../../backend/src/admin/project/catalog.json).

## Navigation and ownership

| Surface                                           | Main path                                                                  | What to check                                                                                                      |
| ------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| [Public website](../../frontend/src/pages/public) | Home → demo, pricing, company jobs or sign-in                              | 1.1–1.8. Check links, policy access, mobile navigation and prices before checkout.                                 |
| [Accounts](../../frontend/src/pages/auth)         | Sign-in → onboarding or return destination                                 | 2.1–2.8. Keep candidate, recruiter and staff destinations separate.                                                |
| [Recruiter](../../frontend/src/components/app)    | /app → interviews → role → invitation → results                            | 3.1–3.8. Choose AI, coding or both. Require a problem for coding. Save the approved role version for each attempt. |
| [Candidate](../../frontend/src/pages/candidate)   | /interview/:token → consent → device check → assigned rounds → receipt     | 4.1–5.8. A candidate should be able to resume after a dropped connection and see what was saved.                   |
| [Review](../../backend/src/reports)               | Recruiter report → human decision → published feedback → candidate profile | 6.1–6.8. Keep private notes out of published views and test expiry of shared links.                                |
| [Staff](../../frontend/src/pages/admin)           | /admin → role-specific tools → owner project tree                          | 7.1–7.8 and G1–G4. Check role boundaries in Express, revocation, billing, support and history.                     |

## Target data path

1. Serve the public React build on the preview frontend. Route API, invite, jobs and admin requests to Express before the single-page fallback. Express serves the admin entry point and enforces access on every private endpoint. Check direct navigation and refresh separately.
2. Use Supabase for identity and PostgreSQL for durable records. Validate the staff role, organization or scoped candidate invitation on the server. Assign an interview ID to a specific candidate, job version and rubric. Check foreign keys, tenant boundaries and [migration parity](database-parity.md) before trusting production storage.
3. Use a stable event ID, interview ID, turn ID, revision and timestamp for the proposed session contract. Persist state before acknowledging a client event. Replaying a retry must return the saved outcome. Refuse stale updates and cross-session reads.
4. Keep provider credentials and hidden tests on the server. Voice and interview planning communicate through accepted text. A failed recording needs a retry or typed fallback. Integrity events have their own timeline and never determine skill scores.
5. Run untrusted submissions only in an isolated, resource-limited judge. Separate editable drafts, test runs and immutable submissions. Evaluate the submitted revision. Preserve limit failures and distinguish a runner outage from a wrong answer.
6. Finish once. Verify a replay cannot create a second report or consume another credit. Separate private evaluation evidence from the feedback released to a candidate. Keep a human responsible for the hiring decision.

## Work in order

- **Q1–Q5, scoring regressions.** Reproduce short-answer and timeout discrepancies first. Compare a direct “No” with “No, it cannot” on the same yes/no question. Use a separate explicit skip. For a 2,000 ms limit, a 2,100 ms run must never receive full credit even if all tests passed. Agree on a skipped-answer policy and test partial evidence before measuring model quality.
- **I1, days 1–3.** Use the [room event contracts](room-events.md) for event fields, ownership and fixtures. Verify duplicate and out-of-order events on a disposable database. D1–D4 cover schema, isolation, recovery and finalization.
- **I2, days 4–12.** Connect the role planner and interview controller (P01–P16), audio (V01–V16), consent and integrity signals (H01–H16), and the candidate workspace (A01–A12). Exercise six questions, six stored answers and a receipt. Use mock providers for repeatable local runs.
- **I3, days 13–21.** Connect coding submission, report and feedback. Repeat after a reload, a timeout and a disconnect. Defer repository, notebook and other advanced environments (A13–A20) until the basic judge works.
- **I4, days 22–30.** Check D5–D8, A21–A24 and 8.1–8.8 against an identified preview commit. Rehearse all three formats across five device configurations for 20 mock interviews. Record failures, costs and rollback steps. These dates are suggested milestones. Keep the live domain and Deepgram on hold.

## Quality gates to agree before the pilot

For Q6–Q8, record the rubric version, model, provider, language, device and sample size with anonymized results. Start with 20 examples, then use a separate set of 60 across three roles. Have two reviewers grade independently and reconcile disagreements. Proposed targets are at least 54 of 60 scores within ten points of the agreed grade and 18 of 20 relevant questions per role. Report errors by role as well as the total. Keep calibration cases out of the final test set.

Measure 30 warm turns separately from cold starts and run 20 concurrent mock sessions. Proposed p95 targets are under one second to save, two seconds to first sound and 15 seconds to generate the report. For H16, compare ten clean and ten staged sessions and report false alerts and missed events. These checks guide a pilot. They do not establish hiring validity or certify live performance.
