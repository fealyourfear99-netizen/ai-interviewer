# Company research preview

Open Interviews and select a saved AI Adaptive role with at least six slots, no fixed questions and no coding challenge. Open **Company research**. Changes use the saved role, so save edits before generating.

1. Paste short public company notes or read a permitted company page if Apify is connected. Leave out personal information and confidential material.
2. Select up to twelve relevant facts. Preview questions with **Draft with Gemini**. For manual n8n use, select **Show n8n brief**, run [Question Studio](https://flexhire.app.n8n.cloud/workflow/hICL5S1wRhegbCMV) with that JSON as the brief, and paste the **Recruiter review** JSON into the import field. The manual review score is supplied by the importer. It cannot prove authorship or accuracy.
3. Review the six questions and selected facts. Only **Approve for new interviews** switches the plan. Starting an interview pins the plan. Clearing research restores standard questions for future starts. Role and skill changes invalidate old drafts.
4. At most two follow-ups replace slots within the six-question limit. Each must reference a retrieved fact number and repeat a short quote from the latest answer. Skips, unverifiable replies and failed generation advance to a prepared question. A valid source index alone does not prove factual grounding.

## Data and operations

The preview uses encrypted, versioned Supabase studio_records with job and interview foreign keys. Relevance uses distinct overlapping words weighted by their frequency across passages. The top passages inform the generator and the current answer selects probe evidence. No embedding service is required. Never use retrieval similarity as a candidate score.

APIFY_TOKEN belongs only in the preview server environment. Check [Apify integrations](https://console.apify.com/settings/integrations) privately. The Free plan check must pass before calling the single-page crawler. The preview reserves three crawl attempts daily across all tenants, honors robots.txt and reuses the latest same-page result per role for 24 hours. If unavailable, use notes. Verify a real crawl and a cache hit before marking RAG1 done.

The [signed n8n bridge](https://flexhire.app.n8n.cloud/workflow/xe0yENadSRcdAMQU) is a draft. RESEARCH_SIGNING_KEY is scoped to the preview branch. Leave RESEARCH_N8N_ACTIVE unset. Do not publish the webhook without fresh approval. The existing manual workflow continues to work independently.

Run node --test tests/test_company_research.mjs tests/test_performance.mjs backend/src/interview/brain.test.js and npm run typecheck. Inspect RAG1–RAG5 under Interview AI in the admin project tree. Synthetic interviews verify transport and persistence. Use an independently rated benchmark before relying on automatic scores.
