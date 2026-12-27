import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { createHash } from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.GEMINI_API_KEY = '';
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
const { extractExpectedRequirements, QUESTION_RUBRIC_MAP, analyzeAnswerCorrectnessAndCoverage } =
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
const incomplete = evaluate(assessments.slice(1));
assert.equal(incomplete.overall_score, null);
assert.equal(candidateScorecard(incomplete).questions[5].score, null);
assert.equal(evaluate([...assessments, assessments[0]]).evaluation_status, 'needs_review');
assessments[0].criteria[0].source = '1.1';
assert.equal(evaluate(assessments).overall_score, null);
const partial = pairQuestions([turns[0], turns[2], turns[3]]);
assert.equal(partial[0].candidate_answer, null);
assert.equal(partial[1].candidate_answer, 'Recorded answer 2');
assert.equal(scoreAnswers(partial, [])[0].coverage_score, null);
console.log(
  'Scoring, turn alignment, short answers and missing or cross-question evidence checks passed.',
);

// Q1: the model supplies the evidence, the server decides whether an answer was skipped.
const { intentOf } = await import('../backend/src/interview/brain.js');
const primaryKey = 'Can a primary key be null?';
const criterion = 'A primary key cannot contain NULL.';
function gradeShortReply(answer, source) {
  const input = pairQuestions([
    { idx: 1, role: 'ai', text: primaryKey },
    { idx: 2, role: 'candidate', text: answer },
  ]);
  const question_evaluations = scoreAnswers(input, [
    { question_turn: 1, criteria: [{ point: criterion, source }] },
  ]);
  return enforceStrictScoringAudit({ question_evaluations });
}
for (const answer of ['No', 'No, it cannot', 'NO!', 'Nope.', 'Nahi']) {
  const report = gradeShortReply(answer, '1.1');
  assert.equal(
    report.overall_score,
    100,
    answer + ' should receive credit for the supported point',
  );
  assert.equal(report.scoring_breakdown.skipped_or_unknown_count, 0);
  assert.equal(report.question_evaluations[0].criteria[0].quote, answer);
  assert.equal(intentOf(answer), 'answer');
  assert.equal(analyzeAnswerCorrectnessAndCoverage(primaryKey, answer).isRefusal, false);
}
const wrong = gradeShortReply('Yes', null);
assert.equal(wrong.overall_score, 0);
assert.equal(wrong.scoring_breakdown.skipped_or_unknown_count, 0);
assert.deepEqual(wrong.question_evaluations[0].missing_points, [criterion]);
assert.equal(gradeShortReply('No', '99.1').overall_score, null);
for (const answer of ['Skip', 'Please skip this question.', 'I don’t know']) {
  const report = gradeShortReply(answer, '1.1');
  assert.equal(report.question_evaluations[0].skipped, true);
  assert.equal(report.overall_score, 0);
  assert.equal(report.scoring_breakdown.skipped_or_unknown_count, 1);
  assert.equal(analyzeAnswerCorrectnessAndCoverage(primaryKey, answer).isRefusal, true);
}
console.log(
  'Q1: equivalent short answers, wrong answers, invalid evidence and explicit skips passed.',
);

// Exercise prompt construction, evidence IDs, the final skip deduction and saved candidate view.
const { generateReport } = await import('../backend/src/reports/generator.js');
const { GeminiProvider } = await import('../backend/src/ai/gemini.js');
const answers = ['No', 'No, it cannot', 'Skip', 'Yes', 'No.', 'Nope'];
const transcript = answers.flatMap((text, i) => [
  { role: 'ai', idx: 2 * i + 1, text: primaryKey },
  { role: 'candidate', idx: 2 * i + 2, text },
]);
const provider = mock.method(GeminiProvider.prototype, 'generate', async () => ({
  model: 'fixture',
  inputTokens: 0,
  outputTokens: 0,
  text: JSON.stringify({
    skills: [{ skill: 'SQL', score: 3, evidence: [{ turn: 2, quote: 'No' }] }],
    question_evaluations: answers.map((answer, i) => ({
      question_turn: 2 * i + 1,
      criteria: [{ point: criterion, source: answer === 'Yes' ? null : 2 * i + 1 + '.1' }],
    })),
  }),
}));
try {
  const report = await generateReport('i', transcript);
  const [{ messages, systemPrompt }] = provider.mock.calls[0].arguments;
  assert.match(systemPrompt, /one criterion/i);
  const { questions } = JSON.parse(messages[0].text);
  assert.deepEqual(
    questions.map((q) => q.answer_sources[q.question_turn + '.1']),
    answers,
  );
  assert.equal(report.scoring_breakdown.skipped_or_unknown_count, 1);
  assert.equal(report.scoring_breakdown.negative_penalty_points, 5);
  const saved = await savedReport(await readInterviewSession(token));
  assert.deepEqual(saved, candidateScorecard(report));
  assert.deepEqual(
    saved.questions.map((q) => q.score),
    [100, 100, 0, 0, 100, 100],
  );
  assert.equal(saved.score, 62);
} finally {
  provider.mock.restore();
}
const offline = await generateReport('i', transcript);
assert.equal(offline.evaluation_status, 'needs_review');
assert.equal(offline.overall_score, null);
assert.equal(offline.question_evaluations[0].correctness, 'Needs review');
assert.equal(offline.question_evaluations[2].correctness, 'Skipped');
console.log('Q1: six-answer report, saved scorecard and offline review passed.');

// Q2: absence of usable audio is never evidence of an intentional skip.
const { enrichInterviewRow } = await import('../backend/src/interview/results.js');
for (const [answer, status] of [
  [null, 'unanswered'],
  ['  ', 'unanswered'],
  ['[inaudible]', 'recording_failed'],
  ['No speech detected.', 'recording_failed'],
  ['[Recording failed]', 'recording_failed'],
  ['[No audio captured]', 'recording_failed'],
  ['(silence)', 'recording_failed'],
]) {
  const missing = scoreAnswers(
    [{ ...pairs[0], candidate_answer: answer }],
    [{ question_turn: 1, criteria: [{ point: 'irrelevant', source: null }] }],
  )[0];
  assert.equal(missing.answer_status, status);
  assert.equal(missing.coverage_score, null);
  assert.ok(!missing.skipped);
  const review = enforceStrictScoringAudit({
    overall_score: 0,
    recommendation: 'reject',
    candidate_verdict: 'NOT_RECOMMENDED',
    question_evaluations: [missing, ...complete.question_evaluations.slice(1)],
  });
  assert.equal(review.overall_score, null);
  assert.equal(review.recommendation, 'needs_review');
  assert.equal(review.candidate_verdict, 'NEEDS_REVIEW');
  assert.equal(candidateScorecard(review).questions[0].score, null);
  assert.equal(
    enrichInterviewRow({ state: 'report_ready', report_json: JSON.stringify(review) }).category,
    'pending',
  );
}
console.log('Q2: missing recordings and unanswered turns stay pending for human review.');
