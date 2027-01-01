import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
Object.assign(process.env, {
  NODE_ENV: 'test',
  TEST_SQLITE_IN_MEMORY: '1',
  SQLITE_TEST_PATH: ':memory:',
  DATABASE_URL: '',
  PGPASSWORD: '',
  GEMINI_API_KEY: '',
  ENCRYPTION_MASTER_KEY: randomBytes(32).toString('hex'),
});
const { db, initDatabase } = await import('../backend/src/db/database.js');
const { readOutcomes, dashboardSummary } = await import('../backend/src/interview/dashboard.js');
const { prepareAdaptive, preparedQuestions } = await import('../backend/src/interview/prepared.js');
const { processInterviewTurn, trackUsage } = await import('../backend/src/interview/engine.js');
const { GeminiProvider } = await import('../backend/src/ai/gemini.js');
initDatabase();
assert.equal(db.memory, true);
db.exec(`
INSERT INTO jobs(id,org_id,title,skills,jd_text,question_mode,max_questions) VALUES('j','o','API developer','SQL','Reliable APIs','ai_adaptive',6);
INSERT INTO candidates(id,org_id,name,email,resume_text) VALUES ('c','o','Sam','sam@example.test','PRIVATE RESUME'),('other','elsewhere','Other','other@example.test','PRIVATE');
INSERT INTO interviews(id,job_id,candidate_id,token_hash) VALUES('i','j','c','h'),('mixed','j','other','h2');
`);
const job = db.prepare("SELECT * FROM jobs WHERE id='j'").get();

test('one validated role draft before the first turn, isolated by job and organization', async (t) => {
  const questions = [
    'How would you investigate slow joins?',
    'Which query plan would you compare?',
    'How would you reduce write contention?',
    'Which index would help a range scan?',
    'How would you verify a safe rollback?',
    'What could make a retry unsafe?',
  ].map((question) => ({ question, level: 2, skill: 'SQL' }));
  let calls = 0;
  const provider = () => ({
    apiKey: true,
    generate: async ({ messages }) => {
      calls++;
      assert.doesNotMatch(JSON.stringify(messages), /PRIVATE|sam@example/);
      return {
        model: 'fixture',
        inputTokens: 5,
        outputTokens: 10,
        text: JSON.stringify({
          questions: [{ question: 'What is your password?' }, questions[0], ...questions],
        }),
      };
    },
  });
  await prepareAdaptive(job, provider, trackUsage);
  await prepareAdaptive(job, provider, trackUsage);
  await prepareAdaptive({ ...job, custom_questions: 'Fixed' }, provider, trackUsage);
  await prepareAdaptive({ ...job, question_mode: 'prompt_studio' }, provider, trackUsage);
  assert.equal(calls, 1);
  const prepared = await preparedQuestions(job);
  assert.deepEqual(
    prepared.map((q) => q.question),
    questions.map((q) => q.question),
  );
  assert.deepEqual(await preparedQuestions({ ...job, skills: 'TypeScript' }), []);
  assert.deepEqual(await preparedQuestions({ ...job, org_id: 'elsewhere' }), []);
  assert.deepEqual(await preparedQuestions({ ...job, custom_questions: 'Fixed' }), []);
  assert.ok(
    !db
      .prepare("SELECT payload FROM studio_records WHERE id='adaptive:j'")
      .get()
      .payload.includes('slow joins'),
  );
  let online = 0;
  t.mock.method(GeminiProvider.prototype, 'generate', async () => {
    online++;
    return {
      model: 'fixture',
      inputTokens: 5,
      outputTokens: 10,
      text: JSON.stringify({
        question: 'Which bottleneck did your query plan show?',
        skill: 'SQL',
        action: 'probe',
      }),
    };
  });
  const turn = (candidateText, questionIndex) =>
    processInterviewTurn({ interviewId: 'i', candidateText, questionIndex, prepared });
  const first = await turn();
  assert.equal(first.question, questions[0].question);
  assert.equal((await turn()).question, first.question);
  assert.equal(online, 0);
  const follow = await turn('I inspected a query plan', first.turnIndex);
  assert.ok(follow.isFollowUp);
  assert.equal(online, 1);
  let current = follow;
  for (let i = 1; i <= 4; i++) {
    current = await turn('skip', current.turnIndex);
    assert.equal(current.question, questions[i].question);
  }
  assert.ok((await turn('skip', current.turnIndex)).isCompleted);
  assert.equal(online, 1);
  assert.equal(db.prepare("SELECT count(*) n FROM turns WHERE interview_id='i'").get().n, 12);
});

test('dashboard totals cover all records but reveal only six summaries from the same tenant', async () => {
  for (let n = 1; n <= 8; n++) {
    db.prepare(
      "INSERT INTO interviews(id,job_id,candidate_id,token_hash,state) VALUES(?,'j','c',?,'report_ready')",
    ).run('x' + n, 't' + n);
    db.prepare(
      "INSERT INTO reports(id,interview_id,json,model,manual_decision) VALUES(?,?,?,'test',?)",
    ).run(
      'r' + n,
      'x' + n,
      JSON.stringify({ overall_score: 81, summary: 'PRIVATE ANSWER' }),
      n === 1 ? 'rejected' : null,
    );
  }
  const result = dashboardSummary(await readOutcomes('o'));
  assert.equal(result.total, 9);
  assert.equal(result.recent.length, 6);
  assert.equal(result.average, 81);
  assert.equal(result.counts.selected, 7);
  assert.equal(result.counts.rejected, 1);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE|@|mixed|token|answer/i);
  assert.equal((await readOutcomes('elsewhere')).length, 0);
});

test('offline draft is available after editing a role without changing the Studio plan', async () => {
  const edited = { ...job, title: 'Database Engineer' };
  const offline = () => ({
    apiKey: true,
    generate: async () => {
      throw new Error('offline');
    },
  });
  await prepareAdaptive(edited, offline, trackUsage);
  const local = await preparedQuestions(edited);
  assert.ok(local.length > 0 && local.length <= 6);
  assert.deepEqual(await preparedQuestions(job), []);
  assert.deepEqual(await preparedQuestions({ ...edited, question_mode: 'prompt_studio' }), []);
  assert.equal(
    db
      .prepare("SELECT count(*) n FROM studio_records WHERE id='j' OR interview_id IS NOT NULL")
      .get().n,
    0,
  );
});
