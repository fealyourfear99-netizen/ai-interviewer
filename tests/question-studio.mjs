import express from 'express';
import { sample, draft } from './studio-fixture.mjs';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { withDisposablePostgres } from './disposable_postgres.mjs';

const pgMode = process.argv.includes('--postgres');
Object.assign(process.env, {
  NODE_ENV: 'test',
  SQLITE_TEST_PATH: ':memory:',
  DATABASE_URL: '',
  PGPASSWORD: '',
  VERCEL: '1',
  JWT_SECRET: randomBytes(32).toString('hex'),
  ENCRYPTION_MASTER_KEY: randomBytes(32).toString('hex'),
  DOTENV_CONFIG_PATH: 'missing-test-config',
  SUPABASE_URL: '',
  SUPABASE_SERVICE_ROLE_KEY: '',
});
if (pgMode) await withDisposablePostgres(check);
else await check();

async function check({ data } = {}) {
  const { db, isPostgresConfigured, initDatabase } = await import('../backend/src/db/database.js');
  const { getPostgresPool, initPostgresSchema } = await import('../backend/src/db/postgres.js');
  assert.equal(isPostgresConfigured(), pgMode);
  if (!pgMode) assert.equal(db.name, ':memory:');
  const pool = pgMode ? getPostgresPool() : null;
  let server;
  try {
    if (pool) {
      const {
        rows: [row],
      } = await pool.query(
        "SELECT inet_server_addr() AS addr,current_setting('data_directory') AS path",
      );
      assert.equal(row.addr, null);
      assert.equal(row.path, data);
      await pool.query(
        'CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE restricted_reader NOLOGIN NOSUPERUSER NOBYPASSRLS',
      );
      await initPostgresSchema();
    }
    const app = express();
    app.use(express.json());
    delete process.env.VERCEL;
    initDatabase();
    const { signToken } = await import('../backend/src/auth/auth.js');
    const { adminStore: store } = await import('../backend/src/db/adminStore.js');
    const { ready, subject } = await import('../backend/src/privacy/store.js');
    ready();
    const { registerStudio, studioStats } = await import('../backend/src/routes/questionStudio.js');
    let calls = 0;
    registerStudio(app, async (brief) => {
      calls++;
      assert.doesNotMatch(JSON.stringify(brief), /bank-|secret|private/);
      const result = draft(brief);
      if (brief.role === 'hold') result.review.issues.push('Misleading guide');
      if (brief.role === 'broken') return {};
      return result;
    });
    const tokens = {};
    for (const org of ['blue', 'gold', 'green', 'red', 'lilac', 'orange']) {
      const id = 'u_' + org,
        email = org + '@example.invalid';
      await store.run(
        'INSERT INTO organizations(id,name) VALUES(?,?) ON CONFLICT(id) DO NOTHING',
        org,
        org,
      );
      await store.run(
        "INSERT INTO users(id,org_id,email,password_hash,is_verified,approval_status) VALUES(?,?,?,'unused',1,'approved')",
        id,
        org,
        email,
      );
      await store.run(
        "INSERT INTO flexhire_age(subject,state,scope,updated) VALUES(?,'adult','workspace',1)",
        subject('workspace', id),
      );
      tokens[org] = signToken({ id, org_id: org, email, role: 'recruiter' });
      await store.run(
        "INSERT INTO org_question_bank(id,org_id,question,skill,expected_answer) VALUES(?,?,'How do you index rows?','SQL','secret')",
        'bank-' + org,
        org,
      );
    }
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const request = async (org, body, path = '') =>
      fetch('http://127.0.0.1:' + server.address().port + '/api/questions/studio' + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(org ? { authorization: 'Bearer ' + tokens[org] } : {}),
        },
        body: JSON.stringify(body),
      });
    delete process.env.QUESTION_STUDIO_SIGNING_KEY;
    assert.equal((await request(null, sample)).status, 401);
    assert.deepEqual(await (await request('blue')).json(), { enabled: false });
    assert.equal((await request('red', sample)).status, 503);
    process.env.QUESTION_STUDIO_SIGNING_KEY = randomBytes(16).toString('hex');
    process.env.VERCEL_ENV = 'production';
    if (pgMode) process.env.VERCEL = '1';
    assert.deepEqual(await (await request('blue')).json(), { enabled: false });
    process.env.VERCEL_ENV = 'preview';
    process.env.VERCEL_GIT_COMMIT_REF = 'codex/unrelated';
    assert.deepEqual(await (await request('blue')).json(), { enabled: false });
    process.env.VERCEL_GIT_COMMIT_REF = 'codex/current-tree-task';
    assert.deepEqual(await (await request('blue')).json(), { enabled: true });
    delete process.env.VERCEL;
    delete process.env.VERCEL_GIT_COMMIT_REF;
    delete process.env.VERCEL_ENV;
    assert.equal(
      (await request('red', { ...sample, skills: 'Node.js', exampleIds: ['bank-red'] })).status,
      400,
    );
    assert.equal((await request('gold', { ...sample, exampleIds: ['bank-blue'] })).status, 400);
    assert.equal((await request('gold', { ...sample, duties: 'user@example.com' })).status, 400);
    assert.equal(calls, 0);
    const plan = await (
      await request('blue', { ...sample, exampleIds: ['bank-blue'], resume: 'private' })
    ).json();
    assert.equal(plan.score, 96.5, JSON.stringify(plan));
    const feedback = (org, id, decision) => request(org, { decision }, '/' + id + '/feedback');
    assert.equal((await feedback('gold', plan.id, 'use')).status, 409);
    assert.deepEqual(
      (await Promise.all(['use', 'use'].map((d) => feedback('blue', plan.id, d))))
        .map((r) => r.status)
        .sort(),
      [200, 409],
    );
    const held = await (await request('blue', { ...sample, role: 'hold' })).json();
    assert.equal(held.status, 'needs_review');
    assert.equal((await feedback('blue', held.id, 'use')).status, 409);
    assert.equal((await feedback('blue', held.id, 'revise')).status, 200);
    assert.equal((await request('blue', { ...sample, role: 'broken' })).status, 502);
    assert.equal((await request('blue', sample)).status, 429);
    assert.deepEqual(await studioStats(), {
      ready: 1,
      held: 1,
      failed: 1,
      used: 1,
      revise: 1,
      rejected: 0,
      avg: 97,
    });
    assert.doesNotMatch(
      JSON.stringify(
        await store.all("SELECT details FROM platform_activities WHERE entity_type='studio'"),
      ),
      /fictional|Reference|secret|guide/i,
    );
    const batch = await Promise.all(
      ['green', 'red', 'lilac', 'orange'].flatMap((org) => [0, 1].map(() => request(org, sample))),
    );
    assert.equal(batch.filter((r) => r.ok).length, 7);
    assert.equal(batch.filter((r) => r.status === 429).length, 1);
    assert.equal(calls, 10);
    console.log(
      pgMode ? 'PostgreSQL' : 'SQLite',
      'passed studio auth, tenant boundaries, feedback, stats, failure and concurrent limits',
    );
  } finally {
    server?.close();
    await pool?.end();
    db.close();
  }
}
