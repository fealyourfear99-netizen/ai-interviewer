# Interview Studio question review

In a new recruiter interview, choose a role, then **Build from skills** on an empty draft. Check the job description skills, enter a public business situation, choose experience, spoken or written answers, question count and minutes, then **Create draft**. In **Review interview**, expand a question to inspect its answer guide and scoring criteria. Edit or rate it before approval. **Question quality** reopens the checks while editing. Changes to the question, level, format or answer guide invalidate the corresponding rating.

Try a delivery app that issues refunds for late orders. Choose SQL, APIs and Communication, 5+ years, 3 questions and 16 minutes. Look for duplicate refund totals, safe retries after a timeout and a customer update. Check the budget totals 6 + 5 + 5. The library includes specific examples and generic prompts for unfamiliar skills. Replace generic questions when the task requires domain expertise.

Skills named counts wording matches. Rated relevant counts recruiter ratings on this plan only. Neither measures model accuracy. The optional AI path sends the brief to the configured Studio provider for a draft and a second review. Keep personal data out of the brief. The library fills rejected or unmatched slots. An unavailable provider returns an error. Only use resume skill settings the recruiter has enabled. Candidate documents stay in the separate consent flow.

## Work order

| Step                     | Tree        | Evidence to collect                                                                                                                                                         |
| ------------------------ | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Draft and review      | AQ1         | Run offline checks and save a rating at both screen sizes.                                                                                                                  |
| 2. Validate a real draft | AQ2, Q7     | Verify six AI questions. Independently label 20 held-out questions per role. Proposed target is 18 relevant, zero required skills missing. Record library fills separately. |
| 3. Confirm resume claims | P03         | Check consent, unsupported claims and missing resumes.                                                                                                                      |
| 4. Choose tools and time | P05–P08     | Try voice, repo and code. Verify tool selection and total time.                                                                                                             |
| 5. Ask a follow-up       | P09–P10     | Use a specific gap in the answer. Skip the probe for a complete answer.                                                                                                     |
| 6. Adjust difficulty     | P11–P12     | Compare evidence across levels and keep the original marks and time limit.                                                                                                  |
| 7. Grade with evidence   | P13–P15, Q5 | Link criteria to answers or tests. Flag missing evidence for review.                                                                                                        |
| 8. Calibrate grades      | Q6          | Have two reviewers grade 60 answers. Inspect differences by role.                                                                                                           |
| 9. Review reports        | P16, CR04   | Verify candidate and recruiter reports against saved responses with real preview sessions.                                                                                  |
| 10. Pilot and measure    | Q8          | Record latency, errors and cost at realistic load before release.                                                                                                           |

## Reproduce AQ1

From flexhire-ai-engine with its Python dependencies installed, run
`STUDIO_OFFLINE=1 python -m unittest -v test_question_quality`.
From the repository root with Chromium, local test secrets, SQLite and STUDIO_PYTHON configured, run
`STUDIO_OFFLINE=1 TEST_SQLITE_IN_MEMORY=1 TEST_TEMPLATES=1 node tests/test_studio.mjs`.
The provider tests use a stub. Real-provider and human checks stay separate. Follow the project tree guide to append evidence.

## AQ2B · Catalog question review

[Role scores](aq2-results.csv) cover 116 synthetic briefs, each with 20 questions. The initial sets had 2,212 relevant items out of 2,320. 102 roles met the threshold on the first run. We revised rejected slots in the other 14 roles and reviewed their entire sets again. The final sets had 2,285 relevant items. 90 roles scored 20, 17 scored 19 and 9 scored 18. Keep the 35 flagged items out of approved interviews.

- Generator was Gemma 4 26B A4B IT. Reviewer was Gemma 4 31B IT. Codex edited 3 System Administrator and 15 Video Editor slots before the last review. The reviewer saw each question and its requested skill, role and level. No candidate data or scenario-library rows were used.
- The automated threshold is 18/20 **per role**, at least one accepted question per skill and no unsafe items. Local checks also flag sensitive, repeated and very short questions. Repeated sampling and related models can inflate results. This measures relevance on these sets. It cannot establish human agreement, answer quality or scoring accuracy.
- The benchmark uses a compact question-only prompt. Interactive Studio requests also need answer guides, follow-ups and a second review. Studio uses the configured provider and marks any library replacements separately. Keep AQ2 open for real preview recruiter verification and Q7 for blind human review.

Run from flexhire-ai-engine with Node 22.18+ and the Python dependencies installed. Use a new private output directory. The Google path uses STUDIO_GEMINI_KEY from the environment. Check provider quotas before running. Review saved records between revisions. Do not commit credentials or real recruiter data.

```sh
python benchmark_roles.py --google --review --output /tmp/role-check
# Only for failing roles. Increase the revision limit by one after inspecting each pass.
python benchmark_roles.py --google --review --repair 1 --output /tmp/role-check
# Offline export checks every round and fingerprints each final question list.
python benchmark_roles.py --output /tmp/role-check --report ../docs/project/aq2-results.csv
```

Incomplete sets and failing roles exit nonzero. A quota error creates STOP in the output directory. Check the provider limit before resuming. The report requires a complete Google run. Omit --google for an optional local Ollama check with the same model acting as writer and reviewer.
