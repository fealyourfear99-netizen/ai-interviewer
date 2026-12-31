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
