import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.SQLITE_TEST_PATH = ':memory:';
process.env.DATABASE_URL = '';
process.env.PGPASSWORD = '';
const { db, initDatabase } = await import('../backend/src/db/database.js');
const { changeInterviewSession, readInterviewSession } = await import('../backend/src/interview/sessionStore.js');
const { processInterviewTurn } = await import('../backend/src/interview/engine.js');
initDatabase();
const token = 'synthetic-six-question-session';
const hash = createHash('sha256').update(token).digest('hex');
db.prepare('UPDATE jobs SET max_questions=10, custom_questions=? WHERE id=?')
  .run(Array.from({length: 8}, (_, i) => 'Explain test case ' + i).join('\n'), 'job_python_starter');
db.prepare("INSERT INTO candidates(id, org_id, name, email) VALUES('c','org_default','QA','qa@example.test')").run();
db.prepare("INSERT INTO interviews(id,job_id,candidate_id,token_hash) VALUES('i','job_python_starter','c',?)").run(hash);
const submit = (candidateText, questionIndex) => changeInterviewSession(token, session =>
  processInterviewTurn({ interviewId: session.interview.id, session, candidateText, questionIndex }));
let question = await submit(null);
for (let number = 1; number <= 6; number++) {
  assert.equal(question.turnIndex, number * 2 - 1);
  const answer = 'Recorded answer ' + number;
  const [next, retry] = await Promise.all([submit(answer, question.turnIndex), submit(answer, question.turnIndex)]);
  assert.equal(next.question, retry.question);
  question = next;
}
assert.equal(question.isCompleted, true);
const { turns } = await readInterviewSession(token);
assert.equal(turns.length, 12);
for (let i = 0; i < 6; i++) assert.equal(turns[i * 2 + 1].text, 'Recorded answer ' + (i + 1));
console.log('Six-question limit, ordered answers, and duplicate submissions passed.');
