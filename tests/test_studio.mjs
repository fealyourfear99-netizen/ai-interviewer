import express from 'express';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import notice from '../backend/src/interview/notice.json' with { type: 'json' };
Object.assign(process.env, {
  NODE_ENV: 'test',
  TEST_SQLITE_IN_MEMORY: '1',
  DATABASE_URL: '',
  PGPASSWORD: '',
  STUDIO_OFFLINE: '1',
  STUDIO_SERVICE_URL: '',
  VERCEL: '',
});
const { db, initDatabase } = await import('../backend/src/db/database.js');
assert.equal(db.memory, true);
initDatabase();
const { registerStudio } = await import('../backend/src/routes/studio.js');
const { registerJobsRoutes } = await import('../backend/src/routes/jobs.js');
const { registerJobManagementRoutes } = await import('../backend/src/routes/jobManagement.js');
const { signToken } = await import('../backend/src/auth/auth.js');
const { subject, ageRecord } = await import('../backend/src/privacy/store.js');
const app = express();
app.use(express.json({ limit: '5mb' }));
registerStudio(app);
registerJobsRoutes(app);
registerJobManagementRoutes(app, {});
const server = app.listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
async function user(id) {
  const email = id + '@example.test',
    org_id = 'org_' + id;
  db.prepare('INSERT INTO organizations(id,name) VALUES(?,?)').run(org_id, id);
  db.prepare(
    "INSERT INTO users(id,org_id,email,password_hash,is_verified) VALUES(?,?,?,'test',1)",
  ).run(id, org_id, email);
  const key = subject('workspace', id);
  await ageRecord(key);
  db.prepare(
    "INSERT INTO flexhire_age(subject,state,scope,updated) VALUES(?,'adult','workspace',?)",
  ).run(key, Date.now());
  return signToken({ id, org_id, email, role: 'recruiter' });
}
const auth = await user('one'),
  other = await user('two');
async function request(url, body, status = 200, token = auth, method = 'POST') {
  const res = await fetch(base + url, {
    method,
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
  });
  const data = await res.json();
  assert.equal(
    res.status,
    status,
    url + ' ' + (body.route || '') + ' ' + JSON.stringify(data).slice(0, 170),
  );
  return data;
}
const studioPlan = {
  role: 'Database engineer',
  count: 1,
  hiring: { purpose: 'internship', skills: 'SQL' },
  items: [
    {
      id: 'q1',
      text: 'How do database indexes work?',
      kind: 'voice',
      difficulty: 'medium',
      minutes: 5,
      expectedAnswer: 'PRIVATE_RUBRIC',
    },
  ],
};
try {
  for (const file of ['index.html', '400.woff2', 'website.js', 'candidate.html']) {
    const asset = await fetch(base + '/api/studio/assets/' + file);
    assert.equal(asset.status, 200);
    if (file.endsWith('.html'))
      assert.ok((await asset.text()).includes('/api/studio/assets/website.js'));
  }
  const result = await request('/api/studio/plan', {
    route: 'parse',
    body: { text: 'Backend Developer', stage: 'role' },
  });
  assert.ok(result.role);
  const job = await request('/jobs', { studioPlan });
  assert.equal(job.question_mode, 'prompt_studio');
  assert.equal(job.purpose, 'internship');
  const review = '/api/studio/review/' + job.id;
  await request(review, { route: 'load' }, 404, other);
  assert.equal((await request(review, { route: 'load' })).role, studioPlan.role);
  const token = crypto.randomUUID();
  db.prepare(
    "INSERT INTO candidates(id,org_id,name,email) VALUES('c','org_one','Test','candidate@example.test')",
  ).run();
  db.prepare(
    "INSERT INTO interviews(id,job_id,candidate_id,token_hash,state,proctor_logs) VALUES('i',?,'c',?,'in_progress','[]')",
  ).run(job.id, crypto.createHash('sha256').update(token).digest('hex'));
  const candidate = (action, body, status = 200) =>
    request('/api/studio/candidate', { route: 'candidate/' + action, body, token }, status, '');
  await candidate('website', null, 403);
  db.prepare("UPDATE interviews SET proctor_logs=? WHERE id='i'").run(
    JSON.stringify([{ type: 'consent', accepted: true, version: notice.version }]),
  );
  const info = await candidate('website', null);
  assert.equal(info.count, 1);
  const start = await candidate('start', { useAI: false });
  assert.equal(start.session, 'website');
  const ready = await candidate('ready', { turn: 0, session: 'website' });
  assert.equal(ready.question.text, studioPlan.items[0].text);
  assert.ok(!JSON.stringify(ready).includes('PRIVATE_RUBRIC'));
  await candidate('checkpoint', { turn: 0, revision: 1, answer: 'test draft' });
  assert.equal((await candidate('ready', { turn: 0 })).draft.answer, 'test draft');
  const done = await candidate('answer', {
    turn: 0,
    answer: 'A tree reduces lookups.',
    eventId: 'test',
  });
  assert.ok(done.done);
  const reports = await request(review, { route: 'resume/reports' });
  assert.equal(reports[0].candidateName, 'Test');
  assert.equal(reports[0].memory.turns[0].answer, 'A tree reduces lookups.');
  assert.ok(
    !db
      .prepare("SELECT payload FROM studio_records WHERE id='i'")
      .get()
      .payload.includes('PRIVATE_RUBRIC'),
  );
  await request(review, {
    route: 'resume/grade',
    body: { attemptId: done.attemptId, recordId: 'i', outcomes: { q1: 'correct' } },
  });
  assert.equal((await request(review, { route: 'resume/reports' }))[0].grade.score, 10);
  const updated = await request(
    '/jobs/' + job.id,
    { studioPlan: { ...studioPlan, role: 'Backend engineer' } },
    200,
    auth,
    'PUT',
  );
  assert.equal(updated.title, 'Backend engineer');
  if (process.env.TEST_ROOM === '1') {
    const { exerciseRoom } = await import('./candidate-room.mjs');
    await exerciseRoom({ base, app, db, request, notice });
  }
  console.log('Studio build, isolation, consent, checkpoint, evidence, grade and edit passed');
  process.exit(0);
} catch (e) {
  console.error(e);
  process.exit(1);
}
