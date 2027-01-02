import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreAnswers, enforceStrictScoringAudit } from '../backend/src/reports/questionScoring.js';
import { fixedRubric, planRubrics } from '../backend/src/reports/rubric.js';

const question =
  'How do you prevent duplicate interview credit debits on retry and return the saved report?';
const pair = {
  question_turn: 1,
  answer_turn: 2,
  question,
  candidate_answer: 'The client sends the same idempotency key on every retry.',
};
const criteria = ['Same operation', 'Server guard', 'Atomic writes', 'Replay'];
const row = (marks) => [{ question_turn: 1, criteria: marks }];
const met = (id, quote, source = '1.1') => ({ id, verdict: 'met', source, quote });
const missing = (id) => ({ id, verdict: 'missing', source: '', quote: '' });
const evaluate = (marks, item = pair) =>
  scoreAnswers([item], row(marks), new Map([[1, criteria]]))[0];
test('one self-selected criterion and a real sentence cannot establish full credit', () => {
  assert.equal(evaluate([{ point: 'Retries', source: '1.1' }]).coverage_score, null);
});
test('fixed denominator, valid partial evidence and contradiction', () => {
  const marks = [met(1, 'the same idempotency key'), missing(2), missing(3), missing(4)];
  assert.equal(evaluate([...marks].reverse()).coverage_score, 25);
  const wrong = { ...pair, candidate_answer: 'Charge again on every retry.' };
  const failed = evaluate(
    [missing(1), { ...met(2, 'Charge again'), verdict: 'contradicted' }, missing(3), missing(4)],
    wrong,
  );
  assert.equal(failed.coverage_score, 0);
  assert.equal(failed.criteria[1].quote, 'Charge again');
  assert.deepEqual(failed.covered_points, []);
  assert.equal(evaluate(criteria.map((_, i) => missing(i + 1))).coverage_score, 0);
});
test('missing, forged, duplicated, cross-question or uncertain evidence goes to review', () => {
  const one = met(1, 'the same idempotency key');
  for (const marks of [
    [one],
    [one, one, missing(3), missing(4)],
    [one, met(2, 'server lock'), missing(3), missing(4)],
    [one, met(2, 'the same idempotency key'), missing(3), missing(4)],
    [one, met(2, 'client', '3.1'), missing(3), missing(4)],
    [one, { ...missing(2), verdict: 'uncertain' }, missing(3), missing(4)],
    [one, { ...missing(2), source: '1.1' }, missing(3), missing(4)],
    [one, met(2, 'lie'), missing(3), missing(4)],
  ]) {
    const result = evaluate(marks);
    assert.equal(result.coverage_score, null);
    assert.equal(enforceStrictScoringAudit({ question_evaluations: [result] }).overall_score, null);
  }
});
test('two different sound strategies can receive 100 and concise evidence can share a sentence', () => {
  for (const proof of [
    [
      'by interview ID',
      'take a row lock',
      'commit debit and report together',
      'return the stored result',
    ],
    [
      'per submission key',
      'enforce a unique insert',
      'atomically save receipt and deduction',
      'replay the prior report',
    ],
  ]) {
    const result = evaluate(
      proof.map((text, i) => met(i + 1, text)),
      { ...pair, candidate_answer: proof.join(', ') },
    );
    assert.equal(result.coverage_score, 100);
    assert.deepEqual(
      result.criteria.map((c) => c.quote),
      proof,
    );
  }
});
test('fixed retry rubric covers only the relevant scope and respects unasked replay', () => {
  assert.equal(fixedRubric(question).length, 4);
  assert.equal(
    fixedRubric(
      'Do requests ek saath aayen toh ek hi interview credit kaise katega aur dono ko same report kaise milegi?',
    ).length,
    4,
  );
  assert.equal(fixedRubric('How would you avoid double charging for one interview?').length, 3);
  assert.equal(fixedRubric('How do you handle duplicate interview transcript segments?'), null);
});
test('open questions are planned without any submitted answer, duplicates share one rubric', async () => {
  const text = 'How do you resume an interview?';
  const turns = [
    pair,
    { ...pair, question: text, question_turn: 3 },
    { ...pair, question: text, question_turn: 5 },
  ];
  const points = ['Persist a checkpoint', 'Resume from the saved checkpoint'];
  const plan = await planRubrics({ title: 'Engineer' }, turns, async (prompt, input) => {
    assert(!JSON.stringify(input).includes(pair.candidate_answer));
    assert.deepEqual(input.requested, [3]);
    return { rubrics: [{ question_turn: 3, points }] };
  });
  assert.deepEqual(plan.get(1), fixedRubric(question));
  assert.deepEqual(plan.get(3), points);
  assert.deepEqual(plan.get(5), points);
  for (const bad of [['one'], ['same', ' SAME '], [], [null, 'missing']]) {
    await assert.rejects(
      planRubrics({}, turns, async () => ({ rubrics: [{ question_turn: 3, points: bad }] })),
    );
  }
});
test('one targeted recheck preserves good rows, totals usage and never invents a score', async (t) => {
  const { randomBytes } = await import('node:crypto');
  Object.assign(process.env, {
    NODE_ENV: 'test',
    SQLITE_TEST_PATH: ':memory:',
    PGPASSWORD: '',
    DATABASE_URL: '',
    GEMINI_API_KEY: '',
    ENCRYPTION_MASTER_KEY: randomBytes(32).toString('hex'),
  });
  const { db, initDatabase } = await import('../backend/src/db/database.js');
  const { generateReport } = await import('../backend/src/reports/generator.js');
  const { GeminiProvider } = await import('../backend/src/ai/gemini.js');
  initDatabase();
  db.exec(
    "insert into jobs(id,org_id,title,skills,jd_text) values('j','org','Backend Engineer','SQL','Data');insert into candidates(id,org_id,name,email) values('c','org','QA','');insert into interviews(id,job_id,candidate_id,token_hash) values('i','j','c','qa')",
  );
  const turns = [
    { idx: 1, role: 'ai', text: question },
    { idx: 2, role: 'candidate', text: pair.candidate_answer },
    { idx: 3, role: 'ai', text: 'How can I restore work?' },
    { idx: 4, role: 'candidate', text: 'Save checkpoints and resume at the next item.' },
  ];
  let n = 0,
    repair = true;
  t.mock.method(GeminiProvider.prototype, 'generate', async ({ messages }) => {
    const input = JSON.parse(messages[0].text);
    const result = (text) => ({
      model: 'test',
      text: JSON.stringify(text),
      inputTokens: 10,
      outputTokens: 5,
    });
    n++;
    if (n === 1) {
      assert(!messages[0].text.includes(pair.candidate_answer));
      return result({ rubrics: [{ question_turn: 3, points: ['Save', 'Resume'] }] });
    }
    const bad = {
      question_turn: 3,
      criteria: [met(1, 'Save checkpoints', '3.1'), met(2, 'Save checkpoints', '3.1')],
    };
    if (n === 2)
      return result({
        skills: [{ skill: 'SQL', score: 2 }],
        overall_score: 100,
        question_evaluations: [
          ...row([met(1, 'same idempotency key'), missing(2), missing(3), missing(4)]),
          bad,
        ],
      });
    assert.deepEqual(
      input.questions.map((x) => x.question_turn),
      [3],
    );
    if (repair) bad.criteria[1].quote = 'resume at the next item';
    return result({ question_evaluations: [bad] });
  });
  const first = await generateReport('i', turns);
  assert.equal(n, 3);
  assert.deepEqual(
    first.report.question_evaluations.map((x) => x.coverage_score),
    [25, 100],
  );
  assert.equal(first.report.overall_score, 63);
  assert.deepEqual(first.usage, { inputTokens: 30, outputTokens: 15 });
  n = 0;
  repair = false;
  const second = await generateReport('i', turns);
  assert.equal(n, 3);
  assert.equal(second.report.overall_score, null);
  assert.equal(second.report.evaluation_status, 'needs_review');
});
