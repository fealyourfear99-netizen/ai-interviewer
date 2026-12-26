import assert from 'node:assert/strict';
import test from 'node:test';
import { intentOf, readQuestion } from './brain.js';

process.env.NODE_ENV = 'test';
process.env.SQLITE_TEST_PATH = ':memory:';
process.env.GEMINI_API_KEY = '';
const { db, initDatabase } = await import('../db/database.js');
const { processInterviewTurn } = await import('./engine.js');
initDatabase();
db.exec(
  "INSERT INTO jobs(id, org_id, title, jd_text, skills) VALUES ('j','o','Developer','Backend','Redis, SQL'); INSERT INTO candidates(id,org_id,name,email) VALUES ('c','o','Test','test@example.com'); INSERT INTO interviews(id,job_id,candidate_id,token_hash) VALUES ('i','j','c','hash')",
);
const turn = (candidateText, questionIndex) =>
  processInterviewTurn({ interviewId: 'i', candidateText, questionIndex });

test('short requests and substantive answers are distinct', () => {
  assert.equal(intentOf('Please repeat the question.'), 'repeat');
  assert.equal(intentOf('samajh nahi aaya'), 'clarify');
  assert.equal(intentOf('Mujhe nahi pata'), 'skip');
  assert.equal(intentOf("I don't know the exact number, but we measured latency"), 'answer');
  assert.equal(intentOf('No'), 'answer');
});

test('reject malformed, duplicate and multi-question output', () => {
  for (const question of ['Why?', 'What? Why?', 'Visit https://example.org?', '']) {
    assert.equal(readQuestion(JSON.stringify({ question }), [{ text: 'Why?' }], false), null);
  }
  assert.equal(readQuestion('oops', [], true), null);
});

test('requests leave the current turn intact, fallback follows details and caps depth', async () => {
  const start = await turn();
  for (const text of ['repeat', 'please clarify', 'let me think']) {
    const reply = await turn(text, start.turnIndex);
    assert.ok(reply.assistance);
    assert.equal(reply.turnIndex, start.turnIndex);
  }
  assert.equal(db.prepare('SELECT count(*) n FROM turns').get().n, 1);
  const first = await turn('I used Redis for caching', start.turnIndex);
  assert.match(first.question, /expire/);
  const second = await turn('We expired Redis keys after five minutes', first.turnIndex);
  assert.match(second.question, /unavailable/);
  const third = await turn('Redis has a replica', second.turnIndex);
  assert.equal(third.isFollowUp, false);
  assert.equal((await turn('skip', third.turnIndex)).isFollowUp, false);
  assert.equal((await turn('pass', 9)).turnIndex, 11);
  assert.ok((await turn('next', 11)).isCompleted);
});

test('provider receives prior answers and returns a contextual probe in one request', async (t) => {
  db.exec(
    "INSERT INTO interviews(id,job_id,candidate_id,token_hash) VALUES ('m','j','c','mock'); INSERT INTO turns(id,interview_id,idx,role,text,skill,level) VALUES ('ma','m',1,'ai','What did you build?','Design',1), ('mb','m',2,'candidate','A booking service','Answer',1), ('mc','m',3,'ai','How did you handle concurrent requests?','Concurrency',2)",
  );
  process.env.GEMINI_API_KEY = 'mock';
  t.after(() => {
    delete process.env.GEMINI_API_KEY;
  });
  const question = 'How did you prevent two reservations for the same seat?';
  const mock = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      candidates: [
        { content: { parts: [{ text: JSON.stringify({ action: 'probe', question, level: 3 }) }] } },
      ],
    }),
  );
  const reply = await processInterviewTurn({
    interviewId: 'm',
    candidateText: 'We used a lock per seat',
    questionIndex: 3,
  });
  assert.equal(mock.mock.callCount(), 1);
  const body = mock.mock.calls[0].arguments[1].body;
  assert.match(body, /booking service/);
  assert.match(body, /lock per seat/);
  assert.equal(reply.question, question);
  assert.equal(reply.isFollowUp, true);
});
