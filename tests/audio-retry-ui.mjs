// Run after npm run build. No external providers or production data.
import express from 'express';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mock } from 'node:test';

Object.assign(process.env, {
  NODE_ENV: 'test',
  SQLITE_TEST_PATH: ':memory:',
  DATABASE_URL: '',
  PGPASSWORD: '',
  VERCEL: '1',
  GEMINI_API_KEY: '',
  JWT_SECRET: randomBytes(32).toString('hex'),
  ENCRYPTION_MASTER_KEY: randomBytes(32).toString('hex'),
  DOTENV_CONFIG_PATH: 'missing-test-config',
});
const { db, isPostgresConfigured } = await import('../backend/src/db/database.js');
assert.equal(isPostgresConfigured(), false);
assert.equal(db.name, ':memory:');
const { default: app } = await import('../backend/src/server.js');
delete process.env.VERCEL;
const { GeminiProvider } = await import('../backend/src/ai/gemini.js');
const { acceptNotice } = await import('../backend/src/interview/consent.js');
const { enrichInterviewRow } = await import('../backend/src/interview/results.js');

const responses = [];
mock.method(GeminiProvider.prototype, 'transcribeAudio', async () => {
  const result = responses.shift();
  if (result instanceof Error) throw result;
  return result;
});
mock.method(GeminiProvider.prototype, 'generate', async ({ messages }) => ({
  inputTokens: 0,
  outputTokens: 0,
  model: 'fixture',
  text: JSON.stringify({
    skills: [{ skill: 'SQL', score: 4, evidence: [{ turn: 2, quote: 'Saved 2' }] }],
    question_evaluations: JSON.parse(messages[0].text).questions.map((q) => ({
      question_turn: q.question_turn,
      criteria: [{ point: 'Valid answer', source: q.question_turn + '.1' }],
    })),
  }),
}));
db.prepare(
  "INSERT INTO jobs(id,org_id,title,jd_text,skills,max_questions) VALUES('audio-job','org_default','Developer','Build APIs','SQL',6)",
).run();
db.prepare(
  "INSERT INTO candidates(id,org_id,name,email) VALUES('audio-qa','org_default','QA','no-mail')",
).run();
db.prepare("UPDATE jobs SET custom_questions=? WHERE id='audio-job'").run(
  Array.from({ length: 6 }, (_, i) => 'SQL question ' + (2 * i + 1) + '?').join('\n'),
);
const site = express();
site.get('/interview/:token', (_req, res) =>
  res.sendFile('index.html', { root: 'frontend/public' }),
);
site.use(app);
const server = site.listen(0, '127.0.0.1');
await new Promise((ok, fail) => server.once('listening', ok).once('error', fail));
const base = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
});
const errors = [];

async function run(width, outcome, skips = []) {
  const typedAnswer = skips.includes(6) ? 'Skip' : 'Typed fallback';
  const token = 'invite_audio_' + width + '_' + skips.length;
  db.prepare(
    "INSERT INTO interviews(id,job_id,candidate_id,state,token_hash) VALUES(?,'audio-job','audio-qa','in_progress',?)",
  ).run(token, createHash('sha256').update(token).digest('hex'));
  await acceptNotice(token, { accepted: true, version: 'interview-v2' });
  const freshRoom = outcome === 'voice' || skips.length === 1;
  for (let i = 1; !freshRoom && i <= 11; i++)
    db.prepare(
      "INSERT INTO turns(id,interview_id,idx,role,text,skill,level) VALUES(?,?,?,?,?,'SQL',1)",
    ).run(
      token + '-' + i,
      token,
      i,
      i % 2 ? 'ai' : 'candidate',
      i % 2 ? 'SQL question ' + i + '?' : skips.includes(i / 2) ? 'Skip' : 'Saved ' + i,
    );
  const turns = () =>
    db.prepare('SELECT id,idx,role,text FROM turns WHERE interview_id=? ORDER BY idx').all(token);
  let before = turns();
  async function post(path, body, status) {
    const res = await fetch(base + '/i/' + token + '/' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const result = await res.json();
    assert.equal(res.status, status, path + ' ' + JSON.stringify(result).slice(0, 120));
    return result;
  }
  if (!freshRoom) {
    for (const answerText of [null, ' ', '[inaudible]'])
      await post('answer', { questionIndex: 11, answerText }, 422);
    await post('finish', {}, 409);
    await post('finish', { endAtQuestion: 9 }, 409);
  }
  const page = await browser.newPage({ viewport: { width, height: 844 } });
  page.setDefaultTimeout(9000);
  page.on('pageerror', (error) => errors.push(error.message));
  const writes = [];
  const events = [];
  let replay;
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== base || /\/tts|\/speak/.test(url.pathname)) return route.abort();
    if (/\/(answer|finish)$/.test(url.pathname)) writes.push(url.pathname);
    if (/\/(answer|proctor-event)$/.test(url.pathname))
      events.push(route.request().postDataJSON().event);
    if (replay && url.pathname.endsWith('/transcribe')) return route.fulfill({ json: replay });
    return route.continue();
  });
  await page.addInitScript(() => {
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      if (window.mode === 'denied')
        throw new DOMException('Microphone disabled', 'NotAllowedError');
      window.stream = await original(constraints);
      return window.stream;
    };
    const Native = window.MediaRecorder;
    window.MediaRecorder = class {
      constructor(stream) {
        if (window.mode === 'native') {
          const recorder = new Native(stream);
          recorder.addEventListener('dataavailable', (event) => {
            if (event.data.size >= 200) window.ready = true;
          });
          recorder.start = () => Native.prototype.start.call(recorder, 120);
          return recorder;
        }
        this.mimeType = 'audio/webm';
      }
      start() {
        if (window.mode === 'error') queueMicrotask(() => this.onerror?.(new Event('error')));
      }
      stop() {
        if (window.mode === 'hung') return;
        this.ondataavailable?.({
          data: new Blob([new Uint8Array(window.mode === 'tiny' ? 10 : 512)]),
        });
        this.onstop?.();
      }
    };
  });
  const button = (name) => page.getByRole('button', { name, exact: true });
  const draft = page.locator('textarea:visible').first();
  const mode = (value) => page.evaluate((value) => (window.mode = value), value);
  const retry = button('Retry recording');
  async function checkFailure(message) {
    await page.getByText(message).first().waitFor();
    await retry.waitFor();
    assert.equal(await draft.inputValue(), 'Draft');
    assert.deepEqual(turns(), before);
    assert.deepEqual(writes, []);
    assert.ok(
      await page.evaluate(
        () =>
          !window.stream ||
          window.stream.getTracks().every((track) => track.readyState === 'ended'),
      ),
    );
  }
  try {
    await page.goto(base + '/interview/' + token);
    if (freshRoom) {
      await button('Begin in fullscreen').click();
      for (let i = 1; i <= 5; i++) {
        await page
          .getByText('SQL question ' + (2 * i - 1) + '?', { exact: true })
          .first()
          .waitFor();
        await draft.fill('Saved ' + 2 * i);
        await button('Submit answer').click();
      }
      await page.getByText('SQL question 11?', { exact: true }).first().waitFor();
      assert.deepEqual(
        events.map((e) => e.type),
        ['session.started', ...Array(5).fill('answer.final')],
      );
      assert.deepEqual(
        events.map((e) => e.revision),
        [0, 1, 3, 5, 7, 9],
      );
      before = turns();
      assert.equal(before.length, 11);
      writes.length = 0;
      await page.reload();
    }
    await button('Resume in fullscreen').click();
    await draft.fill('Draft');
    await mode('denied');
    await button('Dictate answer').click();
    await checkFailure(/Microphone unavailable/);
    await mode('error');
    await retry.click();
    await checkFailure(/Recording failed/);
    await mode('tiny');
    await retry.click();
    const stop = button('Stop voice capture');
    await stop.waitFor();
    assert.equal(await button('Submit final answer').isDisabled(), true);
    assert.equal(await button('Finish interview early').isDisabled(), true);
    await stop.click();
    await checkFailure(/Recording was too short/);
    if (outcome === 'voice') {
      await mode('disconnect');
      await retry.click();
      await stop.waitFor();
      await page.evaluate(() =>
        window.stream.getAudioTracks()[0].dispatchEvent(new Event('ended')),
      );
      await button('Resume in fullscreen').click();
      await checkFailure(/Recording interrupted/);
      await mode('hung');
      await retry.click();
      await stop.click();
      await checkFailure(/Recording could not be saved/);
      await mode('provider');
      for (const [response, issue] of [
        ['', /No speech detected/],
        ['[inaudible]', /No speech detected/],
        ['[No speech recognized]', /No speech detected/],
        [new Error('fixture failure'), /Transcription failed/],
      ]) {
        responses.push(response);
        await retry.click();
        await stop.click();
        await checkFailure(issue);
        assert.equal(responses.length, 0);
      }
      replay = {
        success: true,
        event: {
          version: 1,
          type: 'transcript.final',
          interviewId: 'wrong',
          turnId: before[10].id,
          revision: 11,
          text: 'Wrong room',
        },
      };
      await retry.click();
      await stop.click();
      await checkFailure(/Recording did not match/);
      replay = undefined;
      await mode('native');
      responses.push('recovered answer');
      const transcription = page.waitForResponse(
        (res) => res.url().endsWith('/transcribe') && res.ok(),
      );
      await retry.click();
      await page.waitForFunction(() => window.ready);
      await stop.click();
      await page.waitForFunction(
        () => document.querySelector('textarea')?.value === 'Draft recovered answer',
      );
      assert.equal(responses.length, 0);
      replay = await (await transcription).json();
      assert.equal(replay.event.type, 'transcript.final');
      await mode('provider');
      await button('Dictate answer').click();
      await stop.click();
      await page.getByText(/Recording already added/).waitFor();
      assert.equal(await draft.inputValue(), 'Draft recovered answer');
      assert.deepEqual(writes, []);
    }
    if (outcome === 'review') {
      await draft.fill('');
      await button('Finish interview early').click();
      await page.getByText(/human review without a score/).waitFor();
      await button('Keep answering').click();
      assert.deepEqual(writes, []);
      await button('Finish interview early').click();
      await button('End for review').click();
    } else {
      if (outcome === 'typed') await draft.fill(typedAnswer);
      await button('Submit final answer').click();
    }
    for (let visit = 0; visit < 2; visit++) {
      if (visit) await page.reload();
      await page.locator('.fh-score-summary').waitFor();
      const summary = await page.locator('.fh-score-summary').innerText();
      if (outcome === 'review') {
        assert.match(summary, /Pending review/);
        assert.equal(await page.getByText('How your score was calculated').count(), 0);
      } else {
        assert.equal(
          await page.locator('.fh-score-value').innerText(),
          [100, 78, 57][skips.length] + '/100',
        );
        await page.getByText('How your score was calculated').waitFor();
        assert.equal(
          await page.locator('.fh-report summary').filter({ hasText: 'Skipped' }).count(),
          skips.length,
        );
        if (skips.length)
          assert.ok((await page.locator('.fh-report').innerText()).includes(skips.length + ' × 5'));
      }
      assert.equal(await page.locator('.fh-report details').count(), 6);
      assert.ok(
        await page.locator('.fh-report').evaluate((el) => el.scrollWidth <= el.clientWidth),
      );
    }
    const { finalReport } = await post('finish', {}, 200);
    assert.deepEqual(turns().slice(0, 11), before);
    if (outcome === 'review') {
      assert.equal(finalReport.score, null);
      assert.equal(finalReport.questions[5].score, null);
      assert.equal(turns().length, 11);
      assert.equal(await page.locator('.fh-report meter').count(), 0);
      const json = db.prepare('SELECT json FROM reports WHERE interview_id=?').get(token).json;
      assert.equal(JSON.parse(json).candidate_verdict, 'NEEDS_REVIEW');
      assert.equal(JSON.parse(json).question_evaluations[5].answer_status, 'recording_failed');
      assert.equal(
        enrichInterviewRow({ state: 'completed', report_json: json }).category,
        'pending',
      );
    } else {
      assert.equal(turns().length, 12);
      assert.equal(turns()[11].text, outcome === 'voice' ? 'Draft recovered answer' : typedAnswer);
      const last = events.at(-1);
      assert.equal(last.type, 'answer.final');
      assert.equal(last.turnId, before[10].id);
      assert.equal(last.interviewId, token);
      if (outcome === 'voice') {
        const log = JSON.parse(
          db.prepare('SELECT proctor_logs FROM interviews WHERE id=?').get(token).proctor_logs,
        );
        const warnings = log.filter((e) => e.type === 'microphone_interruption');
        assert.equal(warnings.length, 1);
        assert.equal(warnings[0].turnId, last.turnId);
        assert.equal(warnings[0].eventId, events.find((e) => e.type === 'integrity.event').eventId);
        assert.equal(finalReport.score, 100);
      }
      assert.equal(finalReport.questions[5].score, skips.includes(6) ? 0 : 100);
      assert.deepEqual(finalReport.scoring.skippedQuestions, skips);
    }
    console.log(width, outcome, skips, 'retry, persistence and report passed');
  } catch (e) {
    console.error((await page.locator('body').innerText()).slice(0, 900), errors);
    throw e;
  } finally {
    await page.close();
  }
}
try {
  await run(1280, 'voice');
  await run(390, 'typed');
  await run(768, 'review');
  await run(1280, 'typed', [6]);
  await run(390, 'typed', [2, 6]);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.close();
  mock.restoreAll();
}
