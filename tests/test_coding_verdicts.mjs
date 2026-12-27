import assert from 'node:assert/strict';
import test from 'node:test';
import { finalizeJudgeMetrics } from '../backend/src/services/judge/metrics.js';
import { codingReport } from '../backend/src/reports/coding.js';

const limits = { timeLimitMs: 2000, memoryLimitMb: 256 };
const pass = {
  problemId: '1',
  verdict: 'ACCEPTED',
  passedCount: 2,
  totalCount: 2,
  runtimeMs: 2000,
  memoryMb: 256,
};
const job = { leetcode_problem: '1', dsa_time_limit_ms: 2000, dsa_memory_limit_mb: 256 };
const grade = (s) => codingReport(job, { submissions: { 1: s } });
test('Q3: two matching outputs in 2100 ms under a 2000 ms limit get no credit', () => {
  const result = finalizeJudgeMetrics({ ...pass, runtimeMs: 2100 }, limits);
  assert.equal(result.verdict, 'TIME_LIMIT_EXCEEDED');
  assert.equal(grade(result).overall_score, 0);
});

test('inclusive boundaries, unrounded memory and historical verdicts', () => {
  assert.equal(grade(pass).overall_score, 100);
  assert.equal(grade({ ...pass, verdict: 'WRONG_ANSWER', passedCount: 1 }).overall_score, 50);
  for (const sample of [
    { runtimeMs: 2001 },
    { memoryMb: '256.001' },
    { verdict: 'TIME_LIMIT_EXCEEDED' },
    { verdict: 'MEMORY_LIMIT_EXCEEDED' },
  ]) {
    const raw = { ...pass, ...sample };
    const judged = finalizeJudgeMetrics(raw, limits);
    assert.equal(judged.passedCount, 0);
    assert.equal(judged.matchedCount, 2);
    assert.equal(grade(raw).overall_score, 0);
    assert.equal(grade(judged).overall_score, 0);
    assert.equal(grade(judged).dsa_evaluation.verdict, judged.verdict);
  }
  assert.equal(grade({ ...pass, memoryMb: 257 }).dsa_evaluation.verdict, 'MEMORY_LIMIT_EXCEEDED');
  assert.equal(grade({ ...pass, verdict: 'COMPILE_ERROR' }).overall_score, 0);
  assert.equal(grade({ ...pass, verdict: 'RUNTIME_ERROR' }).overall_score, 0);
});

test('runner faults, missing tests and inconsistent results require review even after a delay', () => {
  for (const sample of [
    { verdict: 'RUNNER_ERROR', runtimeMs: 6500 },
    { verdict: 'RUNNER_UNAVAILABLE' },
    { verdict: 'MANUAL_REVIEW' },
    { verdict: 'INTERNAL_ERROR' },
    { verdict: 'RUNTIME_ERROR', status: 'Runner Error' },
    { passedCount: 0, totalCount: 0 },
    { passedCount: 3 },
    { passedCount: 1 },
    { memoryMb: 'bad' },
    { runtimeMs: -1 },
    { error: 'Runner offline' },
  ]) {
    const report = grade({ ...pass, ...sample });
    assert.equal(report.evaluation_status, 'needs_review');
    assert.equal(report.overall_score, null);
    assert.equal(report.dsa_evaluation.score, null);
    assert.equal(report.recommendation, 'needs_review');
  }
  assert.equal(codingReport(job, null).overall_score, null);
  assert.equal(
    codingReport(job, {
      verdict: 'RUNNER_ERROR',
      submissions: { 1: { ...pass, verdict: 'WRONG_ANSWER', passedCount: 1 } },
    }).overall_score,
    null,
  );
  for (const verdict of ['RUNNER_ERROR', 'TIME_LIMIT_EXCEEDED', 'MEMORY_LIMIT_EXCEEDED']) {
    assert.equal(codingReport(job, { verdict, submissions: { 1: pass } }).overall_score, null);
  }
});

test('a later pass cannot hide a failed problem or round it up to 100', () => {
  const two = { ...job, leetcode_problem: '1,2', dsa_questions_count: 2 };
  const second = { ...pass, problemId: '2' };
  const report = (a, b = second) =>
    codingReport(two, { verdict: 'ACCEPTED', submissions: { 1: a, 2: b } });
  const timeout = { ...pass, runtimeMs: 2100 };
  assert.equal(report(timeout).overall_score, 50);
  assert.equal(report(timeout).dsa_evaluation.verdict, 'TIME_LIMIT_EXCEEDED');
  assert.equal(
    report(timeout, { ...second, passedCount: 1000, totalCount: 1000 }).overall_score,
    99,
  );
  assert.equal(report({ ...pass, verdict: 'RUNNER_ERROR' }).overall_score, null);
  assert.equal(codingReport(two, { submissions: { 1: pass } }).overall_score, null);
});

test('remote transport and unusable responses are separate from execution limits', async (t) => {
  const { judgeWithPistonRunner } = await import('../backend/src/services/judge/piston.js');
  const run = () =>
    judgeWithPistonRunner({ cases: [{}, {}] }, 'java', 'fixture', Date.now(), limits);
  const request = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('offline');
  });
  assert.equal(grade(await run()).overall_score, null);
  for (const response of [
    new Response(null, { status: 503 }),
    Response.json({}),
    Response.json({ run: { code: 0 } }),
    Response.json({ run: { code: 1, status: 'XX' } }),
  ]) {
    request.mock.mockImplementation(async () => response);
    assert.equal(grade(await run()).overall_score, null);
  }
  for (const status of ['TO', 'MLE']) {
    request.mock.mockImplementation(async () => Response.json({ run: { code: null, status } }));
    assert.equal(grade(await run()).overall_score, 0);
  }
});

// Exercise the HTTP submission and finish paths with disposable data and a real local JS worker.
import express from 'express';
import { createHash, randomBytes } from 'node:crypto';
Object.assign(process.env, {
  NODE_ENV: 'test',
  SQLITE_TEST_PATH: ':memory:',
  DATABASE_URL: '',
  PGPASSWORD: '',
  CODE_RUNNER_URL: '',
  GEMINI_API_KEY: '',
  DOTENV_CONFIG_PATH: 'missing-test-config',
  JWT_SECRET: randomBytes(32).toString('hex'),
  ENCRYPTION_MASTER_KEY: randomBytes(32).toString('hex'),
});
const { db, initDatabase, isPostgresConfigured } = await import('../backend/src/db/database.js');
assert.equal(isPostgresConfigured(), false);
assert.equal(db.name, ':memory:');
initDatabase();
const { registerCompilerRoutes } = await import('../backend/src/routes/compiler.js');
const { registerAnswersRoutes } = await import('../backend/src/routes/answers.js');
const { getOrHydrateInterview } = await import('../backend/src/interview/rehydrate.js');
const { permitsCompiler } = await import('../backend/src/interview/problemAccess.js');
const { readInterviewSession, savedReport } =
  await import('../backend/src/interview/sessionStore.js');
const { GeminiProvider } = await import('../backend/src/ai/gemini.js');
const { enrichInterviewRow } = await import('../backend/src/interview/results.js');
const suite = {
  id: 'cprob_double',
  title: 'Double',
  functionName: { js: 'double', py: 'double' },
  cases: [2, 7].map((x) => ({ id: x, input: { x }, expected: x * 2 })),
};
const deps = {
  getOrHydrateInterview,
  permitsCompiler,
  loadCustomProblemMeta: (id) => ({ ...suite, id }),
  resumeOnFile: async () => true,
};
const app = express();
app.use(express.json());
registerCompilerRoutes(app, deps);
registerAnswersRoutes(app, deps);
db.prepare(
  "INSERT INTO candidates(id,org_id,name,email) VALUES('q3','org_default','Test','no-mail')",
).run();

function seed(token, type = 'coding_only', tasks = suite.id) {
  db.prepare(
    "INSERT INTO jobs(id,org_id,title,jd_text,skills,interview_type,terminal_required,leetcode_problem,compiler_languages,dsa_blind_mode,dsa_time_limit_ms,dsa_memory_limit_mb,dsa_questions_count) VALUES(?,'org_default','QA','Test','SQL',?,1,?,'javascript,java,python',0,200,256,?)",
  ).run(token, type, tasks, tasks.split(',').length);
  db.prepare(
    "INSERT INTO interviews(id,job_id,candidate_id,state,token_hash) VALUES(?,?,'q3','in_progress',?)",
  ).run(token, token, createHash('sha256').update(token).digest('hex'));
}
const good = 'function double(x){return x*2}';
const slow =
  'function double(x){ const until=Date.now()+300; while(Date.now()<until){} return x*2; }';
test('submit, persist, finish twice and reload a coding scorecard', async (t) => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise((resolve) => server.once('listening', resolve));
  const post = async (path, body) => {
    const res = await fetch('http://127.0.0.1:' + server.address().port + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    assert.equal(res.status, 200, JSON.stringify(data).slice(0, 180));
    return data;
  };
  const judge = (token, code, lang = 'javascript', problemId = suite.id) =>
    post('/api/compiler/judge', { token, problemId, code, lang, timeLimitMs: 15000 });
  const finish = async (token, expected, body = {}) => {
    const path = '/i/' + token + '/finish';
    const { finalReport } = await post(path, body);
    assert.equal(finalReport.score, expected);
    assert.deepEqual((await post(path, {})).finalReport, finalReport);
    assert.deepEqual(await savedReport(await readInterviewSession(token)), finalReport);
    return JSON.parse(db.prepare('SELECT json FROM reports WHERE interview_id=?').get(token).json);
  };
  seed('valid');
  assert.equal((await judge('valid', good)).result.verdict, 'ACCEPTED');
  await finish('valid', 100);
  seed('memory');
  db.prepare("UPDATE jobs SET dsa_memory_limit_mb=16 WHERE id='memory'").run();
  const memory = await judge(
    'memory',
    'const data=new Array(1500000).fill(1); function double(x){return x*2*data[0]}',
  );
  assert.equal(memory.result.verdict, 'MEMORY_LIMIT_EXCEEDED');
  assert.ok(Number(memory.result.memoryMb) > 16);
  assert.equal(memory.result.matchedCount, 2);
  assert.equal(memory.result.passedCount, 0);
  await finish('memory', 0);
  seed('timeout');
  assert.equal((await judge('timeout', slow)).result.verdict, 'TIME_LIMIT_EXCEEDED');
  await finish('timeout', 0);
  seed('multiple', 'coding_only', suite.id + ',cprob_other');
  await judge('multiple', slow);
  await judge('multiple', good, 'javascript', 'cprob_other');
  const stored = JSON.parse((await readInterviewSession('multiple')).interview.dsa_result);
  assert.equal(stored.verdict, 'TIME_LIMIT_EXCEEDED');
  assert.equal(stored.passedCount, 2);
  assert.equal(stored.totalCount, 4);
  await finish('multiple', 50);
  seed('auto');
  await finish('auto', 0, { code_draft: slow, code_lang: 'javascript' });
  seed('fault');
  const unavailable = await judge(
    'fault',
    'public static int doubleValue(int x) { return 2 * x; }',
    'java',
  );
  assert.equal(unavailable.stored, true);
  assert.match(unavailable.message, /review/);
  assert.equal((await finish('fault', null)).evaluation_status, 'needs_review');
  seed('autofault');
  await finish('autofault', null, {
    code_draft: 'public static int doubleValue(int x) { return 2 * x; }',
    code_lang: 'java',
  });

  // A perfect verbal answer must not override a saved coding failure.
  t.mock.method(GeminiProvider.prototype, 'generate', async () => ({
    model: 'fixture',
    inputTokens: 0,
    outputTokens: 0,
    text: JSON.stringify({
      skills: [{ skill: 'SQL', score: 5, evidence: [{ turn: 2, quote: 'Yes' }] }],
      question_evaluations: [{ question_turn: 1, criteria: [{ point: 'Correct', source: '1.1' }] }],
    }),
  }));
  for (const [token, sample, expected] of [
    ['combined', { runtimeMs: 100, memoryMb: 257 }, 'MEMORY_LIMIT_EXCEEDED'],
    ['delayed', { runtimeMs: 2100 }, 'TIME_LIMIT_EXCEEDED'],
    ['offline', { verdict: 'RUNNER_ERROR' }, 'RUNNER_ERROR'],
  ]) {
    seed(token, 'coding');
    db.prepare('UPDATE interviews SET dsa_result=? WHERE id=?').run(
      JSON.stringify({ ...pass, problemId: suite.id, ...sample }),
      token,
    );
    db.prepare(
      "INSERT INTO turns(id,interview_id,idx,role,text) VALUES(?,?,1,'ai','Is it unique?'),(?,?,2,'candidate','Yes')",
    ).run(token + '-q', token, token + '-a', token);
    const report = await finish(token, null);
    assert.equal(report.question_evaluations[0].coverage_score, 100);
    assert.equal(report.dsa_evaluation.verdict, expected);
    assert.equal(report.dsa_evaluation.score, token === 'offline' ? null : 0);
    assert.equal(report.candidate_verdict, 'NEEDS_REVIEW');
    assert.equal(
      enrichInterviewRow({ state: 'report_ready', report_json: JSON.stringify(report) }).category,
      'pending',
    );
    assert.equal(report.scoring_breakdown, undefined);
  }
});

test('the built-in Two Sum control has exactly one correct pair in every case', async () => {
  const { getLeetCodeProblem } = await import('../backend/src/services/leetcodeCatalogService.js');
  const { LEETCODE_TEST_SUITES } = await import('../backend/src/services/judge/testSuites.js');
  const cases = getLeetCodeProblem('1', { includeTests: true }).test_cases;
  assert.deepEqual(cases, LEETCODE_TEST_SUITES['1'].cases);
  for (const {
    input: { nums, target },
    expected,
  } of cases) {
    const pairs = [];
    for (let i = 0; i < nums.length; i++)
      for (let j = i + 1; j < nums.length; j++)
        if (nums[i] + nums[j] === target) pairs.push([i, j]);
    assert.deepEqual(pairs, [expected]);
  }
});
