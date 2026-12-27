# Q4 · Verbal interview scoring

The server applies `question_evidence_v3` when generating a new verbal assessment. Opening a saved report keeps its existing marks. Version 2 also capped the score at 25 after two skips or when 35% of questions were skipped. Version 3 removes that cap.

1. Each answered question earns a percentage based on supported criteria for that question, rounded to the nearest whole number. A wrong answer with no supported points earns zero without a skip penalty.
2. A skip or a standalone admission such as “I don’t know” earns zero for that question. Include it in the question count. Repeat and clarification requests are not answers.
3. Add the question scores and divide by the number of questions. Round to the nearest integer, with halves rounded up.
4. Subtract five points per skip from that rounded average. Stop at zero. Every question has the same weight.

| Six questions, all other answers correct | Sum | Rounded average | Extra deduction | Final |
| ---------------------------------------- | --: | --------------: | --------------: | ----: |
| None skipped                             | 600 |             100 |               0 |   100 |
| One skipped                              | 500 |              83 |               5 |    78 |
| Two skipped                              | 400 |              67 |              10 |    57 |
| One skipped and one incorrect            | 400 |              67 |               5 |    62 |

Missing audio, unanswered turns, unavailable evaluation or unverifiable evidence require human review. Withhold the overall score and deduction summary. Coding has a separate verdict. A combined assessment held for review must not publish a verbal score as the final result.

Inspect the saved `scoring_breakdown` for the version, one-based skipped question numbers, average, deduction and final score. The candidate sees the calculation and skipped questions. Hiring recommendations stay in the recruiter view.

Run `node tests/test_interview_turns.js` to replay the rubric. After `npm run build`, run `node tests/audio-retry-ui.mjs` for submission and refresh with simulated providers.
