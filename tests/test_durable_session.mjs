import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { createHash, randomUUID } from 'node:crypto';
import { withDisposablePostgres } from './disposable_postgres.mjs';
import notice from '../backend/src/interview/notice.json' with { type: 'json' };

if (process.argv[2] === 'worker' && process.send) {
  const { default: app } = await import('../backend/src/server.js');
  const { db } = await import('../backend/src/db/database.js');
  assert.equal(db.name, ':memory:');
  assert.equal(db.prepare("SELECT id FROM interviews WHERE id='d3'").get(), undefined);
  // Serve the built SPA shell as the host would. Express sendFile on an
  // absolute path treats a .worktrees checkout as a hidden directory.
  const { default: express } = await import('express');
  const host = express();
  host.get('/interview/:token', (_req, res) =>
    res.sendFile('index.html', { root: 'frontend/public' }),
  );
  host.use(app);
  const server = host.listen(0, '127.0.0.1', () => process.send(server.address().port));
} else {
  await withDisposablePostgres(run);
}
async function run() {
  Object.assign(process.env, {
    VERCEL: '1',
    SQLITE_TEST_PATH: ':memory:',
    JWT_SECRET: randomUUID(),
    GEMINI_API_KEY: '',
    DEEPGRAM_API_KEY: '',
    RESEND_API_KEY: '',
  });
  const { getPostgresPool, initPostgresSchema } = await import('../backend/src/db/postgres.js');
  const pool = getPostgresPool();
  let worker, base;
  const token = randomUUID();
  const stop = async () => {
    if (worker?.exitCode === null && !worker.signalCode) {
      const exited = once(worker, 'exit');
      worker.kill('SIGKILL');
      await exited;
    }
  };
  const boot = async () => {
    worker = fork(new URL(import.meta.url), ['worker']);
    const [port] = await once(worker, 'message', { signal: AbortSignal.timeout(20000) });
    base = 'http://127.0.0.1:' + port;
  };
  async function call(path = '', body, status = 200) {
    const res = await fetch(base + '/i/' + token + path, {
      method: body ? 'POST' : 'GET',
      body: JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json();
    assert.equal(res.status, status, path + ' ' + JSON.stringify(data).slice(0, 135));
    return data;
  }
  const context = ({ turnId, revision, interviewId }) => ({ turnId, revision, interviewId });
  const send = (q, text) => ({
    event: {
      ...context(q),
      eventId: 'answer:' + q.turnId,
      version: 1,
      type: 'answer.final',
      timestamp: new Date().toISOString(),
      text,
    },
  });
  const answers = Array.from(
    { length: 6 },
    (_, i) => 'I would use a database index on column ' + (i + 1) + ' and measure the query plan.',
  );
  try {
    await initPostgresSchema();
    await pool.query("INSERT INTO organizations(id,name) VALUES('d3','Test company')");
    await pool.query(
      "INSERT INTO jobs(id,org_id,title,jd_text,skills,custom_questions,max_minutes,max_questions,terminal_required,resume_required) VALUES('d3','d3','Engineer','Build APIs','SQL',$1,15,6,1,0)",
      [
        JSON.stringify(
          answers.map((_, i) => 'How do you optimize query ' + (i + 1) + '?').join('\n'),
        ),
      ],
    );
    await pool.query(
      "INSERT INTO candidates(id,org_id,name,email) VALUES('d3','d3','Fixture','d3@example.invalid')",
    );
    await pool.query(
      "INSERT INTO interviews(id,job_id,candidate_id,token_hash,state,link_timer_minutes) VALUES('d3','d3','d3',$1,'in_progress',10080)",
      [createHash('sha256').update(token).digest('hex')],
    );
    await boot();
    await call('/consent', { accepted: true, version: notice.version });
    await pool.query("UPDATE interviews SET started_at=now()-interval '100 seconds' WHERE id='d3'");
    let q = (await call('/answer', {})).event;
    let last;
    for (const text of answers.slice(0, 3)) {
      last = send(q, text);
      q = (await call('/answer', last)).event;
    }
    assert.equal(q.revision, 7);
    const draft = {
      context: context(q),
      version: 0,
      answer: 'My unfinished answer',
      lang: 'python',
      code: 'print(42)',
      keyframe: { t: 123 },
    };
    const saved = await call('/draft', draft);
    const snapshot = await call();
    await stop();
    await boot();
    const next = await call();
    assert.equal(next.code_draft, draft.code);
    assert.equal(next.code_lang, 'python');
    assert.equal(next.answer_draft, draft.answer);
    assert.equal(next.draft_version, 1);
    assert.equal(saved.version, 1);
    assert.equal(next.started_at, snapshot.started_at);
    assert.ok(
      next.remainingSeconds <= 800 &&
        next.remainingSeconds >= 760 &&
        next.remainingSeconds <= snapshot.remainingSeconds,
    );
    assert.deepEqual(next.currentQuestion, q);
    assert.deepEqual(next.turns, snapshot.turns);
    assert.deepEqual(
      next.turns.filter((t) => t.role === 'candidate').map((t) => t.text),
      answers.slice(0, 3),
    );
    assert.equal((await call('/answer', last)).duplicate, true);
    assert.equal((await call('/draft', draft)).version, 1);
    await call('/draft', { ...draft, answer: 'Older tab' }, 409);
    await call(
      '/draft',
      { ...draft, version: 1, context: { ...draft.context, turnId: 'wrong' } },
      409,
    );
    assert.equal((await call()).answer_draft, draft.answer);
    console.log(
      'PASS process restart after answer 3, same start, remaining time, transcript, question, text and code drafts',
    );
    if (process.argv.includes('--browser')) {
      const { checkBrowser } = await import('./durable_browser.mjs');
      await checkBrowser(base, token, call, answers[3]);
      q = (await call()).currentQuestion;
    }
    for (const text of answers.slice(process.argv.includes('--browser') ? 4 : 3)) {
      const request = send(q, text);
      const [a, b] = await Promise.all([call('/answer', request), call('/answer', request)]);
      assert.notEqual(a.duplicate, b.duplicate);
      q = a.event;
      const current = await call();
      assert.ok(!current.answer_draft);
      await call('/draft', draft, 409);
    }
    const end = await call();
    assert.equal(end.state, 'completed');
    assert.deepEqual(
      end.turns.map((t) => t.idx),
      Array.from({ length: 12 }, (_, i) => i + 1),
    );
    assert.deepEqual(
      end.turns.filter((t) => t.role === 'candidate').map((t) => t.text),
      answers,
    );
    assert.equal(
      (await pool.query("SELECT count(*)::int AS n FROM turns WHERE interview_id='d3'")).rows[0].n,
      12,
    );
    if (process.argv.includes('--browser')) {
      const { checkFinishBrowser } = await import('./durable_browser.mjs');
      await checkFinishBrowser(base, token, answers);
    }
    const { finalReport, receipt } = await call('/finish', {});
    assert.equal(receipt.id, 'completion_d3');
    assert.deepEqual(
      finalReport.questions.map((q) => q.answer),
      answers,
    );
    await stop();
    await boot();
    const reopened = await call();
    assert.equal(reopened.state, 'report_ready');
    assert.deepEqual(reopened.finalReport, finalReport);
    assert.deepEqual(reopened.receipt, receipt);
    assert.equal(
      (await pool.query("SELECT included_interviews FROM organizations WHERE id='d3'")).rows[0]
        .included_interviews,
      9,
    );
    assert.equal(
      (
        await pool.query(
          "SELECT id FROM usage_events WHERE kind='interview_completed' AND interview_id='d3'",
        )
      ).rowCount,
      1,
    );
    assert.deepEqual((await call('/finish', {})).finalReport, finalReport);
    assert.equal((await pool.query("SELECT * FROM reports WHERE interview_id='d3'")).rowCount, 1);
    console.log('PASS restart after final report and idempotent finish');
    console.log('PASS stale drafts rejected, concurrent retries, exactly six saved answers');
  } finally {
    await stop();
    await pool.end();
  }
}
