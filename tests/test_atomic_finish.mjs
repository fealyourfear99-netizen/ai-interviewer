// D4. All fault injection is confined to disposable test workers.
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { once } from 'node:events';
import { createHash, randomUUID } from 'node:crypto';
import { mock } from 'node:test';
import { withDisposablePostgres } from './disposable_postgres.mjs';

if (process.argv[2] === 'worker' && process.send) {
  await serve(process.argv[3]);
} else {
  Object.assign(process.env, {
    NODE_ENV: 'test',
    SUPABASE_URL: '',
    SUPABASE_SERVICE_ROLE_KEY: '',
    DATABASE_URL: '',
    DOTENV_CONFIG_PATH: 'no-test-env',
    JWT_SECRET: randomUUID(),
    ENCRYPTION_MASTER_KEY: createHash('sha256').update(randomUUID()).digest('hex'),
    RESEND_API_KEY: '',
    GEMINI_API_KEY: '',
    VERCEL: '1',
  });
  if (process.argv.includes('--postgres')) await withDisposablePostgres(run);
  else await run();
}

async function serve(fault) {
  const { GeminiProvider } = await import('../backend/src/ai/gemini.js');
  const { default: app } = await import('../backend/src/server.js');
  delete process.env.VERCEL;
  const pause = async (name) => {
    if (name === fault || fault === 'none') process.send(name);
    if (name === fault) await once(process, 'message');
  };
  mock.method(GeminiProvider.prototype, 'generate', async ({ messages }) => {
    await pause('generating');
    return {
      model: 'fixture',
      inputTokens: 4,
      outputTokens: 2,
      text: JSON.stringify({
        skills: [{ skill: 'SQL', score: 4, evidence: [{ turn: 2, quote: 'Use an index' }] }],
        question_evaluations: JSON.parse(messages[0].text).questions.map(({ question_turn }) => ({
          question_turn,
          criteria: [{ point: 'Index', source: question_turn + '.1' }],
        })),
      }),
    };
  });
  if (fault === 'debit' || fault === 'committed') {
    const { default: pg } = await import('pg');
    const query = pg.Client.prototype.query;
    let debit = false;
    mock.method(pg.Client.prototype, 'query', async function (sql, ...args) {
      const result = await query.call(this, sql, ...args);
      if (/UPDATE\s+organizations\s+SET\s+included_interviews/i.test(sql)) {
        debit = true;
        if (fault === 'debit') await pause('debit');
      }
      if (debit && sql === 'COMMIT' && fault === 'committed') await pause('committed');
      return result;
    });
  }
  const server = app.listen(0, '127.0.0.1', () => process.send(server.address().port));
}
async function run(pg) {
  process.env.SQLITE_TEST_PATH = ':memory:';
  const { db, initDatabase, isPostgresConfigured } = await import('../backend/src/db/database.js');
  const { getPostgresPool, initPostgresSchema } = await import('../backend/src/db/postgres.js');
  assert.equal(isPostgresConfigured(), !!pg);
  const pool = pg ? getPostgresPool() : null;
  const workers = new Set();
  const stop = async (w) => {
    if (workers.delete(w) && w.exitCode === null && !w.signalCode) {
      const closed = once(w, 'exit');
      w.kill('SIGKILL');
      await closed;
    }
  };
  const boot = async (fault = 'none') => {
    const w = fork(new URL(import.meta.url), ['worker', fault]);
    workers.add(w);
    w.evaluations = 0;
    w.on('message', (name) => {
      if (name === 'generating') w.evaluations++;
    });
    const [port] = await once(w, 'message', { signal: AbortSignal.timeout(20000) });
    w.base = 'http://127.0.0.1:' + port;
    return w;
  };
  const sql = async (query, ...args) => {
    if (!pg) {
      const stmt = db.prepare(query);
      return stmt.reader ? stmt.all(...args) : stmt.run(...args);
    }
    let i = 0;
    return (
      await pool.query(
        query.replaceAll('?', () => '$' + ++i),
        args,
      )
    ).rows;
  };
  const seed = async (id, state = 'completed') => {
    const hash = createHash('sha256').update(id).digest('hex');
    await sql(
      "INSERT INTO interviews(id,candidate_id,job_id,token_hash,state,started_at) VALUES(?,'candidate','job',?,?,CURRENT_TIMESTAMP)",
      id,
      hash,
      state,
    );
    if (state === 'completed') {
      await sql(
        "INSERT INTO turns(id,interview_id,idx,role,text) VALUES(?,?,1,'ai','How to optimize a query'),(?,?,2,'candidate','Use an index')",
        id + 'q',
        id,
        id + 'a',
        id,
      );
    }
  };
  const finish = async (w, id, body = {}) => {
    const res = await fetch(w.base + '/i/' + id + '/finish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
    return { status: res.status, ...(await res.json()) };
  };
  const snapshot = async (w, id) => await (await fetch(w.base + '/i/' + id)).json();
  async function check(id, balance, count = 1) {
    const [org] = await sql("SELECT included_interviews FROM organizations WHERE id='team'");
    assert.equal(org.included_interviews, balance, 'credits after ' + id);
    const [iv] = await sql('SELECT state FROM interviews WHERE id=?', id);
    assert.equal(
      iv.state,
      count ? 'report_ready' : id === 'practice' ? 'in_progress' : 'completed',
    );
    const reports = await sql('SELECT id FROM reports WHERE interview_id=?', id);
    const ledger = await sql(
      "SELECT id FROM usage_events WHERE kind='interview_completed' AND interview_id=? AND org_id='team'",
      id,
    );
    assert.equal(reports.length, count, 'reports ' + id);
    assert.equal(ledger.length, count, 'receipts ' + id);
    if (count) assert.equal(ledger[0].id, 'completion_' + id);
    if (pg) {
      const evaluations = await sql(
        "SELECT id FROM usage_events WHERE kind='report_gen' AND interview_id=?",
        id,
      );
      assert.equal(evaluations.length, count, 'committed report usage ' + id);
    }
    const [other] = await sql("SELECT included_interviews FROM organizations WHERE id='other'");
    assert.equal(other.included_interviews, 10);
  }
  try {
    if (pg) {
      assert.equal(
        (await pool.query("SELECT current_setting('data_directory') AS path")).rows[0].path,
        pg.data,
      );
      await initPostgresSchema();
    } else {
      assert.equal(db.name, ':memory:');
      initDatabase();
      // SQLite runs in this process to exercise the same in-memory database.
    }
    await sql(
      "INSERT INTO organizations(id,name,included_interviews) VALUES('team','Test',5),('other','Other',10)",
    );
    await sql(
      "INSERT INTO jobs(id,org_id,title,jd_text,skills) VALUES('job','team','Engineer','Test','SQL')",
    );
    await sql(
      "INSERT INTO candidates(id,org_id,name,email) VALUES('candidate','team','Test','no-mail')",
    );
    let primary;
    if (pg) primary = await boot();
    else {
      const { default: app } = await import('../backend/src/server.js');
      delete process.env.VERCEL;
      const server = app.listen(0, '127.0.0.1');
      await once(server, 'listening');
      primary = { base: 'http://127.0.0.1:' + server.address().port };
      workers.add({ exitCode: 0, server });
    }
    const { signToken } = await import('../backend/src/auth/auth.js');
    const { ready, subject } = await import('../backend/src/privacy/store.js');
    ready();
    const email = 'team@example.invalid';
    await sql(
      "INSERT INTO users(id,org_id,email,password_hash,is_verified,approval_status) VALUES('tester','team',?,'unused',1,'approved')",
      email,
    );
    await sql(
      "INSERT INTO flexhire_age(subject,state,scope,updated) VALUES(?,'adult','workspace',1)",
      subject('workspace', 'tester'),
    );
    const token = signToken({ id: 'tester', org_id: 'team', email, role: 'recruiter' });
    async function recruiter(path) {
      const response = await fetch(primary.base + path, {
        headers: { Authorization: 'Bearer ' + token },
      });
      assert.equal(response.status, 200, path);
      return response.json();
    }
    await seed('race');
    for (let n = 2; n <= 6; n++) {
      await sql(
        "INSERT INTO turns(id,interview_id,idx,role,text) VALUES(?,'race',?,'ai','Explain indexing'),(?,'race',?,'candidate',?)",
        'q' + n,
        n * 2 - 1,
        'a' + n,
        n * 2,
        n === 2 || n === 6 ? 'Skip' : 'Use an index',
      );
    }
    assert.equal((await recruiter('/interviews/race/report')).report, null);
    await check('race', 5, 0);
    const blocker = pg ? await boot('generating') : primary;
    const entered = pg ? once(blocker, 'message', { signal: AbortSignal.timeout(10000) }) : null;
    const first = finish(blocker, 'race');
    if (pg) assert.equal((await entered)[0], 'generating');
    const retries = Array.from({ length: 5 }, () => finish(primary, 'race'));
    if (pg) {
      await check('race', 5, 0);
      // Require a second server to be waiting on the actual row lock before release.
      const waiting = async () =>
        (
          await pool.query(
            "SELECT 1 FROM pg_stat_activity WHERE wait_event_type='Lock' AND query LIKE '%FOR UPDATE OF i%'",
          )
        ).rowCount;
      for (let attempt = 0; attempt < 100 && !(await waiting()); attempt++) await wait(25);
      assert.ok(await waiting(), 'retry overlaps evaluation');
      blocker.send('continue');
    }
    const results = await Promise.all([first, ...retries]);
    assert.deepEqual(
      results.map((r) => r.status),
      Array(6).fill(200),
    );
    await check('race', 4);
    const balance = await recruiter('/billing/balance');
    assert.equal(balance.creditsRemaining, 4);
    assert.equal(balance.creditsUsed, 1);
    const original = results[0];
    assert.equal(original.finalReport.questions.length, 6);
    if (pg) {
      assert.equal(original.finalReport.score, 57);
      assert.deepEqual(original.finalReport.scoring.skippedQuestions, [2, 6]);
      // All migrations must preserve the original receipt, marks and balance.
      await initPostgresSchema();
      const retried = await finish(primary, 'race');
      assert.deepEqual(retried.receipt, original.receipt);
      assert.deepEqual(retried.finalReport, original.finalReport);
      await check('race', 4);
    }
    assert.equal(original.finalReport.questions[0].answer, 'Use an index');
    assert.equal(
      (await recruiter('/interviews/race/report')).report.overall_score,
      original.finalReport.score,
    );
    assert.equal(original.receipt.id, 'completion_race');
    assert.ok(Number.isFinite(Date.parse(original.receipt.submittedAt)));
    for (const result of results) {
      assert.deepEqual(result.receipt, original.receipt);
      assert.deepEqual(result.finalReport, original.finalReport);
    }
    assert.deepEqual((await snapshot(primary, 'race')).receipt, original.receipt);
    if (pg) {
      assert.equal(blocker.evaluations, 1);
      assert.equal(primary.evaluations, 0);
      await stop(blocker);
    }
    console.log(
      'PASS concurrent finish returns one receipt, one report, one debit and the same reload',
    );
    let credits = 4;
    if (pg) {
      for (const phase of ['generating', 'debit', 'committed']) {
        await seed(phase);
        const interrupted = await boot(phase);
        const barrier = once(interrupted, 'message', { signal: AbortSignal.timeout(10000) });
        const dropped = finish(interrupted, phase).catch(() => null);
        const [event] = await barrier;
        assert.equal(event, phase);
        await stop(interrupted);
        assert.equal(await dropped, null);
        const committed = phase === 'committed';
        await check(phase, committed ? credits - 1 : credits, Number(committed));
        const before = primary.evaluations;
        const recovered = await finish(primary, phase);
        assert.equal(recovered.status, 200);
        assert.equal(primary.evaluations - before, committed ? 0 : 1);
        assert.deepEqual((await finish(primary, phase)).receipt, recovered.receipt);
        await check(phase, --credits);
        console.log('PASS crash at', phase, 'and retry on surviving process');
      }
    } else {
      await seed('abort');
      db.exec(
        "CREATE TRIGGER fault AFTER UPDATE OF included_interviews ON organizations BEGIN SELECT RAISE(ABORT,'rollback test'); END",
      );
      assert.equal((await finish(primary, 'abort')).status, 500);
      await check('abort', credits, 0);
      db.exec('DROP TRIGGER fault');
      assert.equal((await finish(primary, 'abort')).status, 200);
      await check('abort', --credits);
      console.log('PASS SQLite failed debit rollback and retry');
    }
    await seed('legacy');
    await sql(
      "INSERT INTO reports(id,interview_id,json,model) VALUES('old','legacy',?,'fixture')",
      JSON.stringify({ overall_score: 76 }),
    );
    const legacy = await finish(primary, 'legacy');
    assert.equal(legacy.finalReport.score, 76);
    assert.equal(legacy.receipt, null);
    await seed('practice', 'in_progress');
    await sql(
      "UPDATE interviews SET proctor_logs=? WHERE id='practice'",
      JSON.stringify([{ type: 'consent', accepted: true, version: 'interview-v2' }]),
    );
    assert.equal((await finish(primary, 'practice')).status, 409);
    await check('practice', credits, 0);
    await sql("UPDATE organizations SET included_interviews=1 WHERE id='team'");
    for (const id of ['a', 'b']) await seed(id);
    const race = await Promise.all(['a', 'b'].map((id) => finish(primary, id)));
    assert.deepEqual(race.map((r) => r.status).sort(), [200, 402]);
    const waiting = race[0].status === 402 ? 'a' : 'b';
    await check(waiting, 0, 0);
    await check(waiting === 'a' ? 'b' : 'a', 0);
    assert.equal((await snapshot(primary, waiting)).turns.length, 2);
    assert.deepEqual((await finish(primary, 'race')).receipt, original.receipt);
    await sql("UPDATE organizations SET included_interviews=1 WHERE id='team'");
    assert.equal((await finish(primary, waiting)).status, 200);
    await check(waiting, 0);
    console.log('PASS no practice charge, last-credit race, zero-balance replay and top-up retry');
  } finally {
    for (const w of workers) {
      w.server?.close();
      await stop(w);
    }
    if (pool) await pool.end();
    db.close();
  }
}
