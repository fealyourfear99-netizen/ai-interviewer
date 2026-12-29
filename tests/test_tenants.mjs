import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { once } from 'node:events';
import { withDisposablePostgres } from './disposable_postgres.mjs';

const pgMode = process.argv.includes('--postgres');
const hash = (value) => createHash('sha256').update(value).digest('hex');
const privateTables = [
  'organizations',
  'users',
  'jobs',
  'candidates',
  'interviews',
  'turns',
  'reports',
  'usage_events',
  'candidate_reports',
  'report_shares',
  'proctor_snapshots',
  'org_custom_problems',
  'org_question_bank',
];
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
  const { db, isPostgresConfigured } = await import('../backend/src/db/database.js');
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
    const { default: app } = await import('../backend/src/server.js');
    delete process.env.VERCEL;
    const { signToken } = await import('../backend/src/auth/auth.js');
    const { adminStore: store } = await import('../backend/src/db/adminStore.js');
    const { ready, subject } = await import('../backend/src/privacy/store.js');
    ready();
    const tokens = {};
    for (const org of ['blue', 'gold', 'org_default']) {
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
        "INSERT INTO jobs(id,org_id,title,jd_text,skills) VALUES(?,?,?,'job','SQL')",
        'j_' + org,
        org,
        'Role_' + org,
      );
      await store.run(
        'INSERT INTO candidates(id,org_id,name,email,resume_text) VALUES(?,?,?,?,?)',
        'c_' + org,
        org,
        'Candidate_' + org,
        'c_' + email,
        'Resume_' + org,
      );
    }
    await store.run(
      "INSERT INTO org_question_bank(id,org_id,question,expected_answer) VALUES('q1','gold','Question','Gold private answer')",
    );
    const questionText = 'First question?\nSecond question?';
    await store.run(
      "UPDATE jobs SET custom_questions=? WHERE id='j_blue'",
      pool ? JSON.stringify(questionText) : questionText,
    );
    const problemSql =
      "INSERT INTO org_custom_problems(id,org_id,title,description,test_cases_json) VALUES('cprob_17','gold','Gold problem','Private coding task','[]')";
    await store.run(problemSql);
    if (pool) db.exec(problemSql);
    await store.run("UPDATE jobs SET leetcode_problem='cprob_17' WHERE id='j_blue'");
    for (const org of ['blue', 'gold', 'org_default', 'mixed']) {
      const iv = 'i_' + org;
      await store.run(
        "INSERT INTO interviews(id,job_id,candidate_id,token_hash,state,dsa_result) VALUES(?,?,?,?,'report_ready',?)",
        iv,
        'j_' + (org === 'mixed' ? 'blue' : org),
        'c_' + (org === 'mixed' ? 'gold' : org),
        hash('invite_' + org),
        JSON.stringify({ submissions: { 1: { code: 'Code_' + org } } }),
      );
      await store.run(
        "INSERT INTO turns(id,interview_id,idx,role,text) VALUES(?,?,1,'candidate',?)",
        't_' + org,
        iv,
        'Answer_' + org,
      );
      if (org !== 'mixed')
        await store.run(
          "INSERT INTO usage_events(id,org_id,interview_id,kind) VALUES(?,?,?,'interview_completed')",
          'completion_' + iv,
          org,
          iv,
        );
      await store.run(
        "INSERT INTO reports(id,interview_id,json,model) VALUES(?,?,?,'fixture')",
        'r_' + org,
        iv,
        JSON.stringify({ overall_score: 90, overall_summary: 'Report_' + org }),
      );
      await store.run(
        "INSERT INTO candidate_reports(interview_id,outcome,feedback) VALUES(?,'selected',?)",
        iv,
        'Feedback_' + org,
      );
      await store.run(
        "INSERT INTO proctor_snapshots(id,interview_id,reason,image_data) VALUES(?,?,'fixture',?)",
        'p_' + org,
        iv,
        'Image_' + org,
      );
    }
    await store.run(
      "INSERT INTO report_shares(id,interview_id,org_id,token_hash,expires_at) VALUES('wrong','i_gold','blue',?,'2099-01-01')",
      hash('wrong'),
    );
    if (pool) {
      await pool.query(
        'GRANT SELECT, UPDATE ON ' + privateTables.join(',') + ' TO anon,authenticated',
      );
      await initPostgresSchema();
      await checkRestricted(pool);
    }
    const http = global.fetch;
    global.fetch = () => {
      throw Error('Unexpected external request');
    };
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    let checks = 0;
    async function call(token, path, status = 200, method = 'GET', body) {
      const response = await http('http://127.0.0.1:' + server.address().port + path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (status === 200 && path.endsWith('/report'))
        assert.match(response.headers.get('cache-control') ?? '', /no-store/);
      const text = await response.text();
      assert.equal(
        response.status,
        status,
        method +
          ' ' +
          path.replace(/^\/i\/[^/]+/, '/i/:invite') +
          ' expected ' +
          status +
          ', got ' +
          response.status,
      );
      checks++;
      return text;
    }
    await call(null, '/jobs', 401);
    assert.equal(
      JSON.parse(await call(tokens.blue, '/jobs/j_blue')).custom_questions,
      questionText,
    );
    const config = Buffer.from(JSON.stringify({ org_id: 'gold', title: 'Unapproved' })).toString(
      'base64url',
    );
    await call(null, '/public/jobs/absent?d=' + config, 404);
    await call(null, '/i/invite_mixed', 404);
    const candidate = JSON.parse(await call(null, '/i/invite_blue'));
    assert.equal(candidate.turns[0].text, 'Answer_blue');
    assert.equal(candidate.custom_problem, null);
    assert.deepEqual(candidate.leetcode_problems, []);
    assert.equal(candidate.finalReport.score, 90);
    assert.equal(candidate.candidate_name, 'Candidate_blue');
    if (pool) {
      // A stale local copy must not grant access.
      db.prepare("UPDATE jobs SET org_id='gold' WHERE id='j_blue'").run();
      await call(tokens.gold, '/jobs/j_blue', 404);
      await call(tokens.gold, '/interviews/i_blue/report', 404);
      db.prepare("UPDATE jobs SET org_id='blue' WHERE id='j_blue'").run();
    }

    for (const [org, other] of [
      ['blue', 'gold'],
      ['gold', 'blue'],
    ]) {
      const token = tokens[org];
      const read = async (path) => {
        const text = await call(token, path);
        assert.doesNotMatch(text, new RegExp('_(' + other + '|mixed|org_default)\\b'));
        return text;
      };
      const own = '/jobs/j_' + org;
      const foreign = '/jobs/j_' + other;
      assert.match(await read(own), new RegExp('Role_' + org));
      const report = JSON.parse(await read('/interviews/i_' + org + '/report'));
      assert.equal(report.interview.token_hash, undefined);
      assert.equal(report.interview.answer_draft, undefined);
      assert.match(report.interview.dsa_result, new RegExp('Code_' + org));
      assert.equal(report.turns[0].text, 'Answer_' + org);
      assert.equal(report.report.overall_summary, 'Report_' + org);
      assert.equal(report.interview.candidate_name, 'Candidate_' + org);
      assert.match(await read('/api/candidate/reviews/i_' + org), new RegExp('Feedback_' + org));
      assert.equal(JSON.parse(await read('/org/responses')).length, 1);
      assert.equal(
        JSON.parse(await read('/jobs')).find((j) => j.id === 'j_' + org).total_candidates,
        1,
      );
      for (const suffix of ['interviews', 'pipeline', 'export.json', 'export.csv']) {
        assert.match(await read(own + '/' + suffix), new RegExp('Candidate_' + org));
      }
      assert.match(await read('/interviews/i_' + org + '/snapshots'), new RegExp('Image_' + org));
      const share = JSON.parse(
        await call(token, '/interviews/i_' + org + '/share', 200, 'POST', {}),
      );
      const shared = await read('/public/share/' + share.token);
      assert.match(shared, new RegExp('Answer_' + org));
      assert.equal(JSON.parse(shared).interview.answer_draft, undefined);
      await call(token, '/public/share/wrong', 404);
      await call(token, '/i/i_' + other, 404);
      for (const key of [other, 'org_default', 'mixed']) {
        const prefix = '/interviews/i_' + key;
        for (const suffix of ['/report', '/snapshots']) await call(token, prefix + suffix, 404);
        await call(token, prefix + '/decision', 404, 'PATCH', { manual_decision: 'rejected' });
        await call(token, prefix + '/share', 404, 'POST', {});
        await call(token, '/api/candidate/reviews/i_' + key, 404);
        await call(token, '/api/candidate/reviews/i_' + key, 404, 'PUT', {
          outcome: 'selected',
          feedback: 'Changed',
        });
      }
      for (const suffix of ['', '/interviews', '/export.csv', '/export.json'])
        await call(token, foreign + suffix, 404);
      assert.deepEqual(JSON.parse(await call(token, foreign + '/pipeline')), []);
      await call(token, foreign + '/interviews', 404, 'POST', {
        email: 'test@example.invalid',
        send_notification: false,
      });
      await call(token, foreign + '/dispatch-batch', 404, 'POST', {
        candidates: [{ email: 'test@example.invalid' }],
      });
      await call(token, foreign, 404, 'PUT', { title: 'Changed' });
      await call(token, foreign + '/hiring', 404, 'PATCH', { closed: true });
      await call(token, foreign + '/results-settings', 404, 'PUT', { selected_threshold: 40 });
      await call(token, foreign, 404, 'DELETE');
      await call(token, '/candidates/c_' + other, 404, 'DELETE');
      await call(tokens[other], foreign);
      assert.equal(
        (await store.get('SELECT name FROM candidates WHERE id=?', 'c_' + other)).name,
        'Candidate_' + other,
      );
      assert.equal(
        (await store.get('SELECT manual_decision FROM reports WHERE interview_id=?', 'i_' + other))
          .manual_decision,
        null,
      );
      assert.equal(
        (
          await store.get(
            'SELECT count(*) AS n FROM interviews WHERE job_id=? AND id<>?',
            'j_' + other,
            'i_mixed',
          )
        ).n,
        1,
      );
    }
    await call(tokens.blue, '/jobs/j_blue/results-settings', 200, 'PUT', {
      selected_threshold: 79,
    });
    assert.equal(
      (await store.get("SELECT selected_threshold FROM jobs WHERE id='j_blue'")).selected_threshold,
      79,
    );
    const invite = JSON.parse(
      await call(tokens.blue, '/jobs/j_blue/interviews', 200, 'POST', {
        name: 'Own invite',
        email: 'invite@example.invalid',
        send_notification: false,
      }),
    );
    assert.equal(
      (await store.get('SELECT org_id FROM candidates WHERE id=?', invite.candidateId)).org_id,
      'blue',
    );
    await call(tokens.gold, '/interviews/' + invite.interviewId + '/report', 404);
    await call(null, '/i/' + invite.token, 200);
    await call(tokens.blue, '/candidates/' + invite.candidateId, 200, 'DELETE');
    await call(null, '/i/' + invite.token, 404);
    await call(null, '/i/' + invite.token + '/finish', 404, 'POST', {});
    await call(tokens.blue, '/interviews/' + invite.interviewId + '/report', 404);
    assert.equal(
      await store.get(
        "SELECT id FROM usage_events WHERE interview_id=? AND kind='interview_completed'",
        invite.interviewId,
      ),
      undefined,
    );
    assert.equal(
      (await store.get("SELECT selected_threshold FROM jobs WHERE id='j_blue'")).selected_threshold,
      79,
    );
    await call(tokens.gold, '/interviews/i_gold/decision', 200, 'PATCH', {
      manual_decision: 'selected',
    });
    assert.equal(
      (await store.get("SELECT manual_decision FROM reports WHERE id='r_gold'")).manual_decision,
      'selected',
    );
    await store.run("UPDATE users SET org_id='gold' WHERE id='u_blue'");
    await call(tokens.blue, '/jobs', 403);
    await call(tokens.blue, '/interviews/i_blue/report', 403);
    if (pool) {
      const { deleteJobFromPostgres } = await import('../backend/src/services/sync/jobs.js');
      assert.equal(await deleteJobFromPostgres('j_gold', 'blue'), false);
      assert.equal(
        (await store.get("SELECT text FROM turns WHERE id='t_gold'")).text,
        'Answer_gold',
      );
      assert.equal((await store.get("SELECT id FROM reports WHERE id='r_gold'")).id, 'r_gold');
    }
    // Wait for the two membership denials to reach the incident store before closing it.
    const { setTimeout: delay } = await import('node:timers/promises');
    for (let attempt = 0; attempt < 100; attempt++) {
      await delay(10);
      const count = await store.get('SELECT count(*) AS n FROM flexhire_incidents WHERE http=403');
      if (count.n >= 2) break;
    }
    console.log(
      'PASS',
      pgMode ? 'PostgreSQL' : 'SQLite',
      checks,
      'HTTP checks in both directions and stale membership',
    );
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (pool) await pool.end();
    db.close();
  }
}
async function checkRestricted(pool) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('GRANT SELECT ON ' + privateTables.join(',') + ' TO restricted_reader');
    for (const table of privateTables) {
      const {
        rows: [row],
      } = await client.query(
        "SELECT relrowsecurity AS protected,has_table_privilege('anon',oid,'SELECT, UPDATE') AS anon,has_table_privilege('authenticated',oid,'SELECT, UPDATE') AS authenticated FROM pg_class WHERE oid=$1::regclass",
        [table],
      );
      assert.deepEqual(row, { protected: true, anon: false, authenticated: false }, table);
      assert.ok((await client.query('SELECT 1 FROM ' + table)).rowCount > 0);
    }
    await client.query('SET LOCAL ROLE restricted_reader');
    for (const table of privateTables)
      assert.equal((await client.query('SELECT * FROM ' + table)).rowCount, 0, table);
    console.log(
      'PASS restricted reader sees zero private rows across',
      privateTables.length,
      'populated tables',
    );
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
}
