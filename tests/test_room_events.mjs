// I1. Two invitation-scoped mock rooms against the real HTTP handlers, no paid calls.
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mock } from 'node:test';
Object.assign(process.env, {
  NODE_ENV: 'test',
  VERCEL: '1',
  SQLITE_TEST_PATH: ':memory:',
  DATABASE_URL: '',
  PGPASSWORD: '',
  DOTENV_CONFIG_PATH: 'missing-test-config',
  GEMINI_API_KEY: '',
  JWT_SECRET: randomBytes(32).toString('hex'),
  ENCRYPTION_MASTER_KEY: randomBytes(32).toString('hex'),
});
const { db, isPostgresConfigured } = await import('../backend/src/db/database.js');
assert.equal(db.name, ':memory:');
assert.equal(isPostgresConfigured(), false);
const { default: app } = await import('../backend/src/server.js');
delete process.env.VERCEL;
const { GeminiProvider } = await import('../backend/src/ai/gemini.js');
const { pairQuestions } = await import('../backend/src/reports/questionScoring.js');
const began = Promise.withResolvers();
const release = Promise.withResolvers();
const speech = mock.method(GeminiProvider.prototype, 'transcribeAudio', async (audio) => {
  if (audio.toString() === 'late') {
    began.resolve();
    await release.promise;
  }
  return 'Index the column.';
});
db.prepare(
  "INSERT INTO jobs(id,org_id,title,jd_text,skills,custom_questions,max_questions) VALUES('i1','org_default','Developer','Build APIs','SQL',?,2)",
).run('How can you speed up searches?\nWhat is a primary key?');
const server = app.listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
function room(id) {
  const token = randomUUID();
  db.prepare(
    "INSERT INTO candidates(id,org_id,name,email) VALUES(?,'org_default','Fixture',?)",
  ).run(id, id + '@example.invalid');
  db.prepare(
    "INSERT INTO interviews(id,job_id,candidate_id,state,token_hash) VALUES(?,'i1',?,'in_progress',?)",
  ).run(id, id, createHash('sha256').update(token).digest('hex'));
  async function call(path, body, status = 200) {
    const r = await fetch('http://127.0.0.1:' + server.address().port + '/i/' + token + path, {
      signal: AbortSignal.timeout(10000),
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const result = await r.json();
    assert.equal(r.status, status, path + ' ' + JSON.stringify(result).slice(0, 140));
    return result;
  }
  return {
    snapshot: () => call(''),
    consent: () => call('/consent', { accepted: true, version: 'interview-v2' }),
    start: {
      version: 1,
      type: 'session.started',
      interviewId: id,
      turnId: null,
      revision: 0,
      eventId: 'start:' + id,
      timestamp: new Date().toISOString(),
    },
    answer: (event, status) => call('/answer', { event }, status),
    warn: (event, status) => call('/proctor-event', { event }, status),
    transcribe: (context, status, audio = 'abc') =>
      call(
        '/transcribe',
        { context: JSON.stringify(context), audioBase64: Buffer.from(audio).toString('base64') },
        status,
      ),
    logs: () =>
      JSON.parse(db.prepare('SELECT proctor_logs FROM interviews WHERE id=?').get(id).proctor_logs),
  };
}
const context = ({ interviewId, turnId, revision }) => ({ interviewId, turnId, revision });
const event = (q, type, fields) => ({
  ...context(q),
  version: 1,
  type,
  timestamp: new Date().toISOString(),
  eventId: type === 'answer.final' ? 'answer:' + q.turnId : randomUUID(),
  ...fields,
});
try {
  const a = room('i1-a'),
    b = room('i1-b');
  await a.answer(a.start, 403);
  await a.consent();
  await b.consent();
  await b.answer(a.start, 409);
  assert.equal((await b.snapshot()).turns.length, 0);
  const { event: q } = await a.answer(a.start);
  assert.equal(q.type, 'question.ready');
  assert.equal(q.revision, 1);
  assert.equal(q.mode, 'voice');
  assert.equal(q.spokenText, q.text);
  assert.equal(q.interviewId, 'i1-a');
  assert.equal((await a.answer(a.start)).duplicate, true);
  assert.deepEqual((await a.snapshot()).currentQuestion, q);
  const other = (await b.answer(b.start)).event;
  const warning = event(q, 'integrity.event', { signal: 'tab_switch' });
  const answer = event(q, 'answer.final', { text: 'Index the column.' });
  await b.warn(warning, 409);
  await b.answer(answer, 409);
  await b.answer({ ...answer, interviewId: other.interviewId }, 409);
  await b.transcribe(context(q), 409);
  assert.equal(speech.mock.calls.length, 0);
  assert.equal((await b.snapshot()).turns.length, 1);
  assert.equal(b.logs().length, 1);
  await a.warn({ ...warning, signal: 'fullscreen_escape' }, 400);
  await a.warn({ ...warning, text: 'not allowed' }, 400);
  await a.answer({ ...answer, revision: 3 }, 409);
  await a.answer({ ...answer, timestamp: 'invalid' }, 400);
  await a.transcribe({ ...context(q), text: 'not allowed' }, 400);
  assert.equal((await a.answer({ ...answer, text: 'Repeat the question' })).intent, 'repeat');
  assert.deepEqual((await a.snapshot()).currentQuestion, q);
  await a.answer({ ...answer, version: 2 }, 400);
  await a.answer({ ...answer, eventId: 'answer:another' }, 400);
  await a.answer({ ...answer, type: 'transcript.final' }, 400);
  await a.answer({ ...answer, text: '[inaudible]' }, 422);
  const { event: transcript } = await a.transcribe(context(q));
  assert.equal(transcript.type, 'transcript.final');
  assert.deepEqual(context(transcript), context(q));
  assert.equal(transcript.text, answer.text);
  assert.equal((await a.snapshot()).turns.length, 1);
  const warnings = await Promise.all([a.warn(warning), a.warn(warning)]);
  assert.deepEqual(warnings.map((w) => w.duplicate).sort(), [false, true]);
  await a.warn({ ...warning, signal: 'focus_interruption' }, 409);
  await a.warn({ ...warning, reportedReason: 'browser' });
  await a.warn({ ...warning, reportedReason: 'call' }, 409);
  assert.equal(a.logs().length, 2);
  assert.equal(a.logs()[1].reportedReason, 'browser');
  assert.equal(a.logs()[1].turnId, q.turnId);
  assert.equal((await a.snapshot()).proctor_warnings, 1);
  const late = a.transcribe(context(q), 409, 'late');
  await Promise.race([
    began.promise,
    late.then(() => assert.fail('Speech request completed before recognition started')),
  ]);
  const results = await Promise.all([a.answer(answer), a.answer(answer)]);
  release.resolve();
  await late;
  assert.deepEqual(results.map((r) => r.duplicate).sort(), [false, true]);
  const next = results[0].event;
  assert.deepEqual(next, results[1].event);
  assert.equal(next.revision, 3);
  assert.equal(next.text, 'What is a primary key?');
  await a.answer({ ...answer, text: 'Changed after submit' }, 409);
  await a.warn({ ...warning, eventId: randomUUID() }, 409);
  await a.transcribe(context(q), 409);
  assert.equal(speech.mock.calls.length, 2);
  const final = event(next, 'answer.final', { text: 'A unique non-null key.' });
  assert.equal((await a.answer(final)).isCompleted, true);
  assert.equal((await a.answer(final)).duplicate, true);
  await a.answer({ ...final, text: 'Replacement' }, 409);
  await a.answer(answer, 409);
  await a.warn(event(next, 'integrity.event', { signal: 'tab_switch' }), 409);
  const snapshot = await a.snapshot();
  assert.equal(snapshot.state, 'completed');
  assert.equal(snapshot.currentQuestion, null);
  assert.equal(snapshot.turns.length, 4);
  assert.deepEqual(
    pairQuestions(snapshot.turns).map((p) => p.candidate_answer),
    [transcript.text, final.text],
  );
  assert.equal(a.logs().length, 2);
  assert.equal((await b.snapshot()).turns.length, 1);
  console.log(
    'PASS I1 two rooms, transcript, integrity timeline, concurrent retries, stale and wrong-session events, completion and reload',
  );
} finally {
  release.resolve();
  speech.mock.restore();
  server.close();
}
