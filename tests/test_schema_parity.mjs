// D1 always creates its own PostgreSQL cluster. No external database URL is accepted.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes, createHash } from 'node:crypto';
import pg from 'pg';

const dir = mkdtempSync('/tmp/fh-parity-');
const data = join(dir, 'cluster');
const source = join(dir, 'fixture.db');
const bin = process.env.PG_BIN;
const command = (name, ...args) =>
  execFileSync(bin ? join(bin, name) : name, args, { timeout: 60000 });
for (const key of Object.keys(process.env)) {
  if (key.startsWith('PG') || key.startsWith('SUPABASE') || key.startsWith('SMTP_'))
    delete process.env[key];
}
Object.assign(process.env, {
  NODE_ENV: 'test',
  SQLITE_TEST_PATH: source,
  DOTENV_CONFIG_PATH: join(dir, 'no-env'),
  DATABASE_URL: 'postgresql://postgres@localhost:5432/postgres?host=' + encodeURIComponent(dir),
  ENCRYPTION_MASTER_KEY: randomBytes(32).toString('hex'),
});
let started = false;
try {
  command(
    'initdb',
    '-D',
    data,
    '--locale=C',
    '--encoding=UTF8',
    '-U',
    'postgres',
    '--auth-local=trust',
    '--auth-host=reject',
  );
  command(
    'pg_ctl',
    '-D',
    data,
    '-l',
    join(dir, 'log'),
    '-o',
    `-k ${dir} -c listen_addresses='' `,
    '-w',
    'start',
  );
  started = true;
  await checkParity();
} finally {
  if (started) command('pg_ctl', '-D', data, '-m', 'fast', '-w', 'stop');
  rmSync(dir, { recursive: true, force: true });
}

async function checkParity() {
  const { getPostgresPool, initPostgresSchema } = await import('../backend/src/db/postgres.js');
  const { db, initDatabase } = await import('../backend/src/db/database.js');
  const { runMigration } = await import('../backend/src/db/migrateToPostgres.js');
  const { persistReportToPostgres } = await import('../backend/src/services/sync/interviews.js');
  const pool = getPostgresPool();
  const legacy = new pg.Client({ host: dir, user: 'postgres', database: 'legacy' });
  try {
    const {
      rows: [server],
    } = await pool.query(
      "SELECT inet_server_addr() AS address, current_setting('data_directory') AS path, version()",
    );
    assert.equal(server.address, null);
    assert.equal(server.path, data);
    console.log(server.version);
    initDatabase();
    // The Team routes create these fields when the first team opens settings.
    db.exec(
      "ALTER TABLE organizations ADD COLUMN extra_hr_seats INTEGER DEFAULT 0; ALTER TABLE organizations ADD COLUMN preferred_language TEXT DEFAULT 'en'",
    );

    await initPostgresSchema();
    const columns = await inventory(pool);
    await pool.query(
      readFileSync(new URL('../backend/src/support/schema.sql', import.meta.url), 'utf8'),
    );
    assert.deepEqual(await inventory(pool), columns);
    assert.equal((await runMigration({ sqlitePath: join(dir, 'missing.db') })).schemaOnly, true);

    for (const { name } of db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
      .all()) {
      for (const field of db.pragma('table_info(' + name + ')'))
        assert.ok(columns.includes(name + '.' + field.name), 'Missing ' + name + '.' + field.name);
    }
    for (const table of [
      'admin_project_board',
      'login_history',
      'flexhire_incidents',
      'flexhire_telegram',
      'fh_preferences',
      'fh_devices',
      'flexhire_age',
      'flexhire_optouts',
      'admin_mfa',
      'admin_otps',
      'platform_activities',
    ]) {
      assert.equal(
        (await pool.query('SELECT relrowsecurity FROM pg_class WHERE oid=$1::regclass', [table]))
          .rows[0].relrowsecurity,
        true,
        table,
      );
    }
    console.log('PASS fresh schema, SQLite column coverage and RLS');
    await pool.query('CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN');
    await pool.query(
      'GRANT SELECT ON fh_devices,fh_preferences,flexhire_age,flexhire_optouts,login_history TO anon,authenticated',
    );
    await initPostgresSchema();
    const grants = await pool.query(
      "SELECT * FROM information_schema.role_table_grants WHERE grantee IN ('anon','authenticated') AND table_schema='public'",
    );
    assert.deepEqual(grants.rows, []);
    console.log('PASS role revocations');
    await pool.query('CREATE DATABASE legacy TEMPLATE template0');
    await legacy.connect();
    // A failure in the last migration must roll back even the first table creation.
    await legacy.query('CREATE VIEW admin_project_board AS SELECT 1 AS id');
    await assert.rejects(initPostgresSchema(legacy), { code: '42809' });
    assert.equal(
      (await legacy.query("SELECT to_regclass('public.jobs') AS jobs")).rows[0].jobs,
      null,
    );
    await legacy.query('DROP VIEW admin_project_board');
    console.log('PASS transactional schema rollback');
    await legacy.query(
      readFileSync(new URL('../scripts/schema.postgres.sql', import.meta.url), 'utf8'),
    );
    await legacy.query(`
      INSERT INTO organizations(id,name) VALUES('old','Legacy');
      INSERT INTO jobs(id,org_id,title,jd_text,skills) VALUES('j','old','Legacy role','jd','SQL');
      INSERT INTO candidates(id,org_id,name,email) VALUES('c','old','Test','sample@example.invalid');
      INSERT INTO interviews(id,job_id,candidate_id,token_hash) VALUES('i','j','c','token');
      INSERT INTO turns(id,interview_id,idx,role,text) VALUES('t','i',1,'candidate','Earlier answer');
      INSERT INTO reports(id,interview_id,json,model) VALUES('r','i','{"score":87}','fixture');
    `);
    await initPostgresSchema(legacy);
    assert.deepEqual(await inventory(legacy), columns);
    assert.deepEqual((await legacy.query('SELECT title,text,json FROM jobs,turns,reports')).rows, [
      { title: 'Legacy role', text: 'Earlier answer', json: { score: 87 } },
    ]);
    const old = await snapshot(legacy);
    await initPostgresSchema(legacy);
    assert.deepEqual(await snapshot(legacy), old);
    console.log('PASS legacy upgrade and replay');
    seed(db);
    const migrate = () => runMigration({ sqlitePath: source });
    const imported = await migrate();
    assert.equal(imported.counts.turns, 12);
    await verifyInterview(pool);
    assert.deepEqual(
      (
        await pool.query(
          "SELECT extra_hr_seats,preferred_language FROM organizations WHERE id='org'",
        )
      ).rows,
      [{ extra_hr_seats: 2, preferred_language: 'hi' }],
    );
    assert.equal(
      (await pool.query("SELECT org_role FROM users WHERE id='reviewer'")).rows[0].org_role,
      'reviewer',
    );
    await exerciseRoom(pool, db);

    await pool.query("DELETE FROM turns WHERE id='a6'");
    db.prepare("UPDATE turns SET text='Updated answer' WHERE id='a6'").run();
    assert.equal(await persistReportToPostgres('i'), true);
    assert.equal(
      (await pool.query("SELECT text FROM turns WHERE id='a6'")).rows[0].text,
      'Updated answer',
    );
    await verifyInterview(pool, 'Updated answer');
    console.log('PASS SQLite import, application writes and six answers');
    await pool.query(`
      UPDATE jobs SET title='Edited' WHERE id='j';
      UPDATE turns SET text='Reviewed' WHERE id='a1';
      UPDATE interviews SET dsa_result='{"submissions":[{"score":91}]}' WHERE id='i';
      UPDATE reports SET reviewer_note='Reviewed' WHERE id='r';
      UPDATE candidate_reports SET feedback='Updated' WHERE interview_id='i';
    `);
    const before = await snapshot(pool);
    await initPostgresSchema();
    assert.deepEqual(await snapshot(pool), before);
    const replay = await migrate();
    assert.equal(replay.counts.turns, 0);
    assert.equal(replay.existing.turns, 12);
    assert.deepEqual(await snapshot(pool), before);
    const { readInterviewSession, savedReport } =
      await import('../backend/src/interview/sessionStore.js');
    const room = await readInterviewSession('room-token');
    assert.equal(room.interview.state, 'completed');
    assert.deepEqual(
      room.turns.map((t) => t.text),
      Array.from({ length: 6 }, (_, i) => ['Prompt ' + (i + 1), 'Response ' + (i + 1)]).flat(),
    );
    const scorecard = await savedReport(room);
    assert.equal(scorecard.score, 82);
    assert.deepEqual(
      scorecard.questions.map((q) => q.answer),
      room.turns.filter((t) => t.role === 'candidate').map((t) => t.text),
    );
    console.log('PASS PostgreSQL interview engine and saved scorecard after replay');

    console.log('PASS repeat migrations retain newer PostgreSQL rows');
    db.exec(`INSERT INTO organizations(id,name) VALUES('partial','Partial');
      INSERT INTO turns(id,interview_id,idx,role,text) VALUES('orphan','missing',1,'candidate','Test')`);
    await assert.rejects(migrate, /turns.*23503/);
    assert.deepEqual(await snapshot(pool), before);
    console.log('PASS orphan aborts entire import');
    db.exec(
      "DELETE FROM turns WHERE id='orphan'; INSERT INTO reports(id,interview_id,json,model) VALUES('bad','room','invalid','test')",
    );
    await assert.rejects(migrate, /reports.*22P02/);
    assert.deepEqual(await snapshot(pool), before);
    console.log('PASS malformed report aborts entire import');
    db.exec("DELETE FROM reports WHERE id='bad'; UPDATE jobs SET org_id='partial' WHERE id='j'");
    await assert.rejects(migrate, /jobs.*parent mismatch/);
    assert.deepEqual(await snapshot(pool), before);
    console.log('PASS conflicting job ownership aborts entire import');
    execFileSync(process.execPath, ['tests/test_admin_postgres.js'], {
      env: { ...process.env, SQLITE_TEST_PATH: ':memory:', TEST_SQLITE_IN_MEMORY: '1' },
      timeout: 60000,
      stdio: 'inherit',
    });
    console.log('PASS admin PostgreSQL routes');
  } finally {
    db.close();
    await legacy.end();
    await pool.end();
  }
}
async function inventory(client) {
  return (
    await client.query(
      "SELECT table_name||'.'||column_name AS name FROM information_schema.columns WHERE table_schema='public' ORDER BY 1",
    )
  ).rows.map((r) => r.name);
}
async function snapshot(client) {
  const result = {};
  for (const name of [
    'organizations',
    'jobs',
    'candidates',
    'interviews',
    'turns',
    'reports',
    'candidate_reports',
  ]) {
    result[name] = (
      await client.query('SELECT to_jsonb(t)::text AS row FROM ' + name + ' t ORDER BY 1')
    ).rows;
  }
  return result;
}
function seed(db) {
  db.exec(`
  INSERT INTO organizations(id,name,extra_hr_seats,preferred_language) VALUES('org','Test',2,'hi');
  INSERT INTO users(id,org_id,email,password_hash,org_role) VALUES('reviewer','org','reviewer@example.invalid','test','reviewer');
  INSERT INTO jobs(id,org_id,title,jd_text,skills,custom_questions,assessment_rules,hiring_closed,selected_threshold,borderline_threshold,results_config)
   VALUES('j','org','Role','jd','JS','["Q1","Q2"]','{"max":6}',1,81,53,'{"send":true}');
  INSERT INTO candidates(id,org_id,name,email) VALUES('c','org','Test','sample@example.invalid');
  INSERT INTO interviews(id,job_id,candidate_id,token_hash,state,proctor_logs,dsa_result,code_draft,code_lang,code_history)
   VALUES('i','j','c','test','report_ready','[{"event":"blur"}]','{"submissions":{"17":{"problemId":"17","code":"print(1)","passedCount":2,"totalCount":3},"22":{"problemId":"22","verdict":"timeout"}}}','print(1)','python','[{"change":1}]');
  INSERT INTO reports(id,interview_id,json,model,manual_decision) VALUES('r','i','{"score":78}','test','selected');
  INSERT INTO candidate_reports(interview_id,outcome,feedback,ai_score) VALUES('i','selected','Good',78);`);
  db.prepare(
    'INSERT INTO jobs(id,org_id,title,jd_text,skills,max_questions,custom_questions) VALUES(?,?,?,?,?,?,?)',
  ).run(
    'room-job',
    'org',
    'Room',
    'jd',
    'JS',
    6,
    Array.from({ length: 6 }, (_, i) => 'Prompt ' + (i + 1)).join('\n'),
  );
  const turn = db.prepare("INSERT INTO turns(id,interview_id,idx,role,text) VALUES(?,'i',?,?,?)");
  for (let i = 1; i <= 6; i++) {
    turn.run('q' + i, 2 * i - 1, 'ai', 'Question ' + i);
    turn.run('a' + i, 2 * i, 'candidate', 'Answer ' + i);
  }
}
async function verifyInterview(pool, last = 'Answer 6') {
  const { rows } =
    await pool.query(`SELECT j.custom_questions,j.assessment_rules,j.hiring_closed,j.selected_threshold,j.borderline_threshold,j.results_config,
    i.proctor_logs,i.dsa_result,i.code_draft,i.code_lang,i.code_history,r.json,r.manual_decision,c.feedback,c.ai_score
    FROM jobs j JOIN interviews i ON j.id=i.job_id JOIN reports r ON r.interview_id=i.id
    JOIN candidate_reports c ON c.interview_id=i.id WHERE i.id='i'`);
  assert.deepEqual(rows, [
    {
      custom_questions: ['Q1', 'Q2'],
      assessment_rules: { max: 6 },
      hiring_closed: 1,
      selected_threshold: 81,
      borderline_threshold: 53,
      results_config: '{"send":true}',
      proctor_logs: [{ event: 'blur' }],
      dsa_result: {
        submissions: {
          17: { problemId: '17', code: 'print(1)', passedCount: 2, totalCount: 3 },
          22: { problemId: '22', verdict: 'timeout' },
        },
      },
      code_draft: 'print(1)',
      code_lang: 'python',
      code_history: [{ change: 1 }],
      json: { score: 78 },
      manual_decision: 'selected',
      feedback: 'Good',
      ai_score: 78,
    },
  ]);
  const answers = await pool.query(
    "SELECT text FROM turns WHERE interview_id='i' AND role='candidate' ORDER BY idx",
  );
  assert.deepEqual(
    answers.rows.map((t) => t.text),
    ['Answer 1', 'Answer 2', 'Answer 3', 'Answer 4', 'Answer 5', last],
  );
}

async function exerciseRoom(pool, db) {
  const { hydrateJobByIdFromPostgres } = await import('../backend/src/services/sync/hydrate.js');
  const { changeInterviewSession } = await import('../backend/src/interview/sessionStore.js');
  const { processInterviewTurn } = await import('../backend/src/interview/engine.js');
  db.prepare("DELETE FROM jobs WHERE id='room-job'").run();
  assert.equal(await hydrateJobByIdFromPostgres('room-job'), true);
  const questions = db.prepare("SELECT custom_questions FROM jobs WHERE id='room-job'").get();
  assert.equal(questions.custom_questions.split('\n').length, 6);
  await pool.query(
    "INSERT INTO interviews(id,job_id,candidate_id,token_hash) VALUES('room','room-job','c',$1)",
    [createHash('sha256').update('room-token').digest('hex')],
  );
  const submit = (candidateText, questionIndex) =>
    changeInterviewSession('room-token', (session) =>
      processInterviewTurn({ interviewId: 'room', session, candidateText, questionIndex }),
    );
  let step = await submit();
  const evaluations = [];
  for (let i = 1; i <= 6; i++) {
    assert.equal(step.question, 'Prompt ' + i);
    const answer = 'Response ' + i;
    evaluations.push({ question: step.question, candidate_answer: answer, coverage_score: 82 });
    step = await submit(answer, step.turnIndex);
  }
  assert.equal(step.isCompleted, true);
  await pool.query(
    "INSERT INTO reports(id,interview_id,json,model) VALUES('scorecard','room',$1,'fixture')",
    [{ overall_score: 82, question_evaluations: evaluations }],
  );
}
