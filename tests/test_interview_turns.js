import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.SQLITE_TEST_PATH = ':memory:';
process.env.DATABASE_URL = '';
process.env.PGPASSWORD = '';
const { db, initDatabase } = await import('../backend/src/db/database.js');
const { changeInterviewSession, readInterviewSession, candidateScorecard, savedReport } =
  await import('../backend/src/interview/sessionStore.js');
const { processInterviewTurn } = await import('../backend/src/interview/engine.js');
initDatabase();
const token = 'synthetic-six-question-session';
const hash = createHash('sha256').update(token).digest('hex');
db.prepare('UPDATE jobs SET max_questions=10, custom_questions=? WHERE id=?').run(
  Array.from({ length: 8 }, (_, i) => 'Explain test case ' + i).join('\n'),
  'job_python_starter',
);
db.prepare(
  "INSERT INTO candidates(id, org_id, name, email) VALUES('c','org_default','QA','qa@example.test')",
).run();
db.prepare(
  "INSERT INTO interviews(id,job_id,candidate_id,token_hash) VALUES('i','job_python_starter','c',?)",
).run(hash);
const submit = (candidateText, questionIndex) =>
  changeInterviewSession(token, (session) =>
    processInterviewTurn({
      interviewId: session.interview.id,
      session,
      candidateText,
      questionIndex,
    }),
  );
let question = await submit(null);
for (let number = 1; number <= 6; number++) {
  assert.equal(question.turnIndex, number * 2 - 1);
  const answer = 'Recorded answer ' + number;
  const [next, retry] = await Promise.all([
    submit(answer, question.turnIndex),
    submit(answer, question.turnIndex),
  ]);
  assert.equal(next.question, retry.question);
  question = next;
}
assert.equal(question.isCompleted, true);
const { turns } = await readInterviewSession(token);
assert.equal(turns.length, 12);
for (let i = 0; i < 6; i++) assert.equal(turns[i * 2 + 1].text, 'Recorded answer ' + (i + 1));
console.log('Six-question limit, ordered answers, and duplicate submissions passed.');

const { pairQuestions, scoreAnswers, enforceStrictScoringAudit } =
  await import('../backend/src/reports/questionScoring.js');
const { extractExpectedRequirements, QUESTION_RUBRIC_MAP } =
  await import('../backend/src/interview/evaluator.js');
assert.notEqual(
  extractExpectedRequirements('Interesting point. How would you handle fault tolerance?'),
  QUESTION_RUBRIC_MAP.rest_api.required_points,
);
assert.notEqual(
  extractExpectedRequirements('How does the asynchronous event loop handle CPU work?'),
  QUESTION_RUBRIC_MAP.microservices.required_points,
);
const pairs = pairQuestions(turns);
const assessments = pairs
  .map(({ question_turn }, i) => ({
    question_turn,
    criteria: [
      { point: 'Implementation', source: i === 4 ? null : question_turn + '.1' },
      { point: 'Tradeoff', source: i === 3 || i === 4 ? null : question_turn + '.1' },
    ],
  }))
  .reverse();
const evaluate = (assessments) =>
  enforceStrictScoringAudit({ question_evaluations: scoreAnswers(pairs, assessments) });
const replay = evaluate(assessments);
assert.deepEqual(
  replay.question_evaluations.map((q) => q.coverage_score),
  [100, 100, 100, 50, 0, 100],
);
assert.equal(replay.overall_score, 75);
assert.equal(replay.scoring_breakdown.skipped_or_unknown_count, 0);
assert.equal(replay.question_evaluations[0].criteria[0].quote, 'Recorded answer 1');
// Exercise both the immediate candidate response and the report loaded on refresh.
const complete = evaluate(
  pairs.map(({ question_turn }) => ({
    question_turn,
    criteria: [{ point: 'Relevant implementation', source: question_turn + '.1' }],
  })),
);
assert.equal(complete.overall_score, 100);
db.prepare('INSERT INTO reports (id, interview_id, json, model) VALUES (?, ?, ?, ?)').run(
  'qa-report',
  'i',
  JSON.stringify(complete),
  'test',
);
const refreshed = await savedReport(await readInterviewSession(token));
assert.deepEqual(refreshed, candidateScorecard(complete));
assert.equal(refreshed.score, 100);
assert.equal(refreshed.questions.length, 6);
for (const [i, row] of refreshed.questions.entries()) {
  assert.deepEqual(row, {
    question: turns[2 * i].text,
    answer: 'Recorded answer ' + (i + 1),
    score: 100,
    covered: ['Relevant implementation'],
    missing: [],
  });
}
assert.deepEqual(
  candidateScorecard(replay).questions.map((q) => q.score),
  [100, 100, 100, 50, 0, 100],
);
const byAnswer = assessments.map((row) => ({
  ...row,
  question_turn: pairs.find((p) => p.question_turn === row.question_turn).answer_turn,
}));
assert.equal(evaluate(byAnswer).overall_score, replay.overall_score);
assert.equal(evaluate(byAnswer.slice(1)).overall_score, null);
assert.equal(evaluate([assessments[0], ...byAnswer.slice(1)]).overall_score, null);
const { validateEvidenceQuotes } = await import('../backend/src/reports/generator.js');
const skill = validateEvidenceQuotes(
  { skills: [{ evidence: [{ source: '1.1' }, { turn: 4, source: '1.1' }, { source: '999.1' }] }] },
  turns,
).skills[0];
assert.equal(skill.evidence[0].quote, 'Recorded answer 1');
assert.deepEqual(
  skill.evidence.map((e) => e.verified_in_transcript),
  [true, false, false],
);
const incomplete = evaluate(assessments.slice(1));
assert.equal(incomplete.overall_score, null);
assert.equal(candidateScorecard(incomplete).questions[5].score, null);
assert.equal(evaluate([...assessments, assessments[0]]).evaluation_status, 'needs_review');
assessments[0].criteria[0].source = '1.1';
assert.equal(evaluate(assessments).overall_score, null);
assert.equal(evaluate(byAnswer).overall_score, null);
const partial = pairQuestions([turns[0], turns[2], turns[3]]);
assert.equal(partial[0].candidate_answer, null);
assert.equal(partial[1].candidate_answer, 'Recorded answer 2');
assert.equal(scoreAnswers(partial, [])[0].coverage_score, 0);
console.log(
  'Scoring, turn alignment, short answers and missing or cross-question evidence checks passed.',
);
