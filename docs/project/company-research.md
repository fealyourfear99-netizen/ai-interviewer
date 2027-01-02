# Company research preview

Open Interviews and select a saved AI Adaptive role with at least six slots, no fixed questions and no coding challenge. Open **Company research**. Changes use the saved role, so save edits before generating.

1. Read one permitted company page with Scrapy Cloud, import a single-page Scrapy JSON export or paste short public notes. Leave out personal information and confidential material.
2. Select up to twelve relevant facts. Preview questions with **Draft with Gemini**. For manual n8n use, select **Show n8n brief**, run [Question Studio](https://flexhire.app.n8n.cloud/workflow/hICL5S1wRhegbCMV) with that JSON as the brief, and paste the **Recruiter review** JSON into the import field. The manual review score is supplied by the importer. It cannot prove authorship or accuracy.
3. Review the six questions and selected facts. Only **Approve for new interviews** switches the plan. Starting an interview pins the plan. Clearing research restores standard questions for future starts. Role and skill changes invalidate old drafts.
4. At most two follow-ups replace slots within the six-question limit. Each must reference a retrieved fact number and repeat a short quote from the latest answer. Skips, unverifiable replies and failed generation advance to a prepared question. A probe must include a complete phrase from the answer and share a content term with its cited fact. This is a consistency check. Human review is still needed for accuracy.

## Data and operations

The preview uses encrypted, versioned Supabase studio_records with job and interview foreign keys. Relevance uses distinct overlapping words weighted by their frequency across passages. The top passages inform the generator and the current answer selects probe evidence. No embedding service is required. Never use retrieval similarity as a candidate score.

### Free Scrapy Cloud setup

1. Check [Subscriptions](https://app.zyte.com/o/subscriptions/overview) for a zero-cost Scrapy Cloud allocation. The [GitHub student offer](https://www.zyte.com/scrapy-cloud-student-backpack/) provides one unit. The standard free tier also supports short jobs. A default of one job unit does not prove the discount. Leave Zyte API, Agent, browser rendering and paid add-ons disabled.
2. Use an isolated Scrapy environment. The tested local tools were Python 3.12, Scrapy 2.20.0 and shub 2.19.1. From `research/scrapy`, run `python -m unittest`, then `scrapy crawl company_page -a page=https://www.flexhire.live/ -O /tmp/flexhire-page.json`. Review the JSON and use **Import a Scrapy file** for a local, keyless run. File provenance is unverified and cannot fill the cloud cache.
3. For cloud use, deploy only this spider directory with `shub deploy PROJECT_ID` after setting SHUB_APIKEY privately to a [Scrapy Cloud key](https://app.zyte.com/o/settings/apikey). Check that the stack supports Scrapy 2.6+ and exposes company_page. Set SCRAPY_CLOUD_API_KEY as a secret and SCRAPY_CLOUD_FREE_PROJECT to the confirmed free numeric ID only on the company-research preview branch. The project ID is an operator allowlist. The jobs API cannot detect a billing change. Unset it before a plan change. Never send keys to the browser.
4. Use **Read one page** and **Check result** to resume if the worker is queued. Verify the second read returns the same source timestamp and version with no new job. Only the URL goes to the spider. Scrapy Cloud retains public output according to the plan. The worker checks robots.txt, pins a public IPv4 address, refuses redirects and reads static HTML including a description fallback. Use the final HTTPS URL. JS-only content can require manual notes.
5. The server reserves three daily attempts across the preview, sends one unit per job, and reuses the latest cloud result per role for 24 hours. Concurrent clicks compete for one saved role version before scheduling. If scheduling fails, reload research before retrying. A reservation expires after 30 seconds if the server stops. Resume a pending job with **Check result** even after a reload. **Dismiss** removes the pending reference only. Approval and active interviews remain unchanged until explicitly replaced or cleared.

The [signed n8n bridge](https://flexhire.app.n8n.cloud/workflow/xe0yENadSRcdAMQU) is a draft. RESEARCH_SIGNING_KEY is scoped to the preview branch. Leave RESEARCH_N8N_ACTIVE unset. Do not publish the webhook without fresh approval. The existing manual workflow continues to work independently.

Run node --test tests/test_company_research.mjs tests/test_performance.mjs backend/src/interview/brain.test.js and npm run typecheck. Inspect RAG1–RAG5 under Interview AI in the admin project tree. Synthetic interviews verify transport and persistence. Use an independently rated benchmark before relying on automatic scores.

### RAG5 scoring checks

For ordinary interviews the report now uses fixed_rubric_v3. Retry and credit safety questions use a server-defined checklist. The four points are repeat detection, preventing concurrent debits, durable atomic completion and replaying the result. The replay point is omitted for questions about deduction alone. For other topics a separate planning request sees the role and questions without answer fields or the resume. Identical questions within a report share criteria. Across reports the generated criteria may vary.

Only supported points earn credit. Check each criterion against its saved source ID and quote in the recruiter report JSON. Contradictions go in the missing list. A missing source for a claimed point, duplicate evidence or an inconsistent judgment triggers at most one targeted recheck within the time budget. Unresolved evidence holds the overall score for human review. A matching quote proves provenance, not semantic correctness. Existing saved reports are unchanged.

Run `node tests/test_rag_scoring.mjs` for offline coverage. For an authorized live model check, supply GEMINI_API_KEY privately and run `RUN_RAG5_LIVE=1 node tests/rag5_gemini.mjs`. This uses provider quota and an in-memory fixture. It checks a client-only answer, a wrong answer, two valid implementations, a keyword list and an internally contradictory solution against explicit engineering expectations. Repeat per model and log the model actually returned, since fallback may occur.

For independent calibration, obtain blind ratings before showing scores. Compare per-point evidence including alternate implementations. Record disagreements and obtain a second review before drawing accuracy conclusions. The benchmark measures these cases only.
