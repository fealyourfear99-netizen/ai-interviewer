import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import express from 'express';
process.env.NODE_ENV = 'test';
process.env.SQLITE_TEST_PATH = ':memory:';
process.env.DATABASE_URL = '';
process.env.PGPASSWORD = '';
const { db, initDatabase } = await import('../backend/src/db/database.js');
const { registerAnswersRoutes } = await import('../backend/src/routes/answers.js');
const { registerCompilerRoutes } = await import('../backend/src/routes/compiler.js');
const { getOrHydrateInterview } = await import('../backend/src/interview/rehydrate.js');
const { permitsCompiler } = await import('../backend/src/interview/problemAccess.js');
initDatabase();
const app = express();
app.use(express.json());
const suite = {
  id: 'cprob_case',
  title: 'Double',
  functionName: { js: 'double' },
  cases: [
    { id: 1, type: 'Public', input: { x: 2 }, expected: 4 },
    { id: 2, type: 'Hidden', input: { x: 7 }, expected: 14 },
  ],
};
const deps = {
  getOrHydrateInterview,
  permitsCompiler,
  loadCustomProblemMeta: (id) => (id === suite.id ? suite : null),
  resumeOnFile: async () => true,
};
const { registerProctoringRoutes } = await import('../backend/src/routes/proctoring.js');
registerProctoringRoutes(app, deps);
const { registerInterviewSessionRoutes } =
  await import('../backend/src/routes/interviewSession.js');
registerInterviewSessionRoutes(app, deps);
const reload = async () => {
  const response = await fetch('http://127.0.0.1:' + server.address().port + '/i/' + token);
  const data = await response.json();
  assert.equal(response.status, 200, JSON.stringify(data));
  return data;
};
registerAnswersRoutes(app, deps);
registerCompilerRoutes(app, deps);
db.prepare(
  "UPDATE jobs SET interview_type='coding_only',terminal_required=1,leetcode_problem='cprob_case',compiler_languages='javascript',dsa_blind_mode=0 WHERE id='job_python_starter'",
).run();
db.prepare(
  "INSERT INTO candidates(id,org_id,name,email) VALUES('c','org_default','QA','test')",
).run();
const token = 'coding-test';
db.prepare(
  "INSERT INTO interviews(id,job_id,candidate_id,token_hash) VALUES('i','job_python_starter','c',?)",
).run(createHash('sha256').update(token).digest('hex'));
const server = app.listen(0, '127.0.0.1');
await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject));
async function post(path, body, expected = 200) {
  const response = await fetch('http://127.0.0.1:' + server.address().port + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  assert.equal(response.status, expected, JSON.stringify(data));
  return data;
}
try {
  const start = await post('/i/' + token + '/answer', { answerText: null });
  assert.equal(start.codingOnly, true);
  assert.equal(start.question, undefined);
  const solution = {
    token,
    action: 'run',
    lang: 'javascript',
    problemId: suite.id,
    code: 'function double(x){return x*2}',
  };
  const judge = (override = {}, status) =>
    post('/api/compiler/judge', { ...solution, ...override }, status);
  await judge({ lang: 'python' }, 403);
  await judge({ problemId: '123' }, 403);
  const draft = () =>
    post('/i/' + token + '/draft', {
      lang: 'javascript',
      code: solution.code,
      keyframe: { problemId: suite.id },
    });
  assert.equal((await draft()).keyframesCount, 1);
  assert.equal(
    JSON.parse(db.prepare("select code_history from interviews where id='i'").get().code_history)[0]
      .problemId,
    suite.id,
  );
  const snapshot = await reload();
  assert.equal(snapshot.leetcode_problems[0].cases, undefined);
  assert.equal(snapshot.custom_problem.cases, undefined);
  assert.equal(snapshot.drafts[0].code, solution.code);
  const run = await judge();
  assert.equal(run.result.passedCount, 2, JSON.stringify(run));
  assert.equal(run.result.totalCount, 2);
  assert.equal(run.result.cases, undefined);
  const stored = () =>
    JSON.parse(
      db.prepare("select dsa_result from interviews where id='i'").get().dsa_result || '{}',
    );
  assert.equal(stored().submissions, undefined);
  await judge({ action: 'submit' });
  assert.equal(stored().submissions[suite.id].code, solution.code);
  assert.equal((await judge({ code: 'function double(){return 0}' })).result.passedCount, 0);
  assert.equal(stored().submissions[suite.id].code, solution.code);
  db.prepare('UPDATE jobs SET dsa_blind_mode=1').run();
  assert.equal((await judge()).result, undefined);
  db.prepare('UPDATE jobs SET dsa_blind_mode=0').run();
  const finish = () => post('/i/' + token + '/finish', { explicitSubmission: true });
  const { finalReport } = await finish();
  assert.equal((await reload()).solutions[suite.id].code, solution.code);
  assert.deepEqual((await reload()).finalReport, finalReport);
  assert.equal(finalReport.score, 100);
  assert.equal(finalReport.submitted, 1);
  assert.deepEqual((await finish()).finalReport, finalReport);
  await judge({ action: 'submit' }, 409);
  db.prepare("UPDATE interviews SET state='in_progress' WHERE id='i'").run();
  db.prepare(
    "UPDATE jobs SET interview_type='coding',max_questions=1,custom_questions='Explain your solution'",
  ).run();
  const question = await post('/i/' + token + '/answer', { answerText: null });
  assert.ok(question.question);
  const review = await post('/i/' + token + '/answer', {
    answerText: 'I multiply the number by two.',
    questionIndex: question.turnIndex,
  });
  assert.equal(review.codingReview, true);
  assert.equal((await judge()).result.passedCount, 2);
  console.log(
    'Coding session, assignments, language limits, practice, submission, blind tests, report and session closure passed.',
  );
} finally {
  server.close();
}
