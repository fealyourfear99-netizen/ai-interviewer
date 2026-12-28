import assert from 'node:assert/strict';
import test from 'node:test';
import { getPlannedQuestions } from '../backend/src/interview/questionBank.js';
import {
  parsePlan,
  matchingExamples,
  makeBrief,
  applyPlan,
} from '../frontend/src/components/app/wizard/architect.ts';

const questions = [
  'In a Node.js tracking API, how would you structure an endpoint handler so that an unexpected database rejection is caught and returns a clean 500 response?',
  'What SQL query would you write in PostgreSQL to detect event IDs that have been recorded more than once in the delivery scans table?',
  'In your Node.js tracking route, how would you validate that incoming scan requests include a valid parcel ID before executing any database queries?',
  'How would you implement idempotency in your database schema or application logic so that processing the same courier scan event twice does not corrupt parcel history?',
  'If an external courier service times out when sending a delivery confirmation, how would you design your retry strategy to avoid overloading their service?',
  'In PostgreSQL, how would you prevent race conditions when two couriers attempt to update the status of the same parcel simultaneously?',
];
const encode = (custom_questions) => JSON.stringify({ custom_questions });
test('approved six-question export keeps order, existing coding tasks and no previous verbal questions', () => {
  const selected = applyPlan(
    [
      { source: 'leetcode', problemId: '42' },
      { source: 'custom_bank', text: 'old' },
    ],
    parsePlan(encode(questions)),
  );
  assert.equal(selected.length, 7);
  assert.equal(selected.at(-1).problemId, '42');
  const customQuestions = selected
    .slice(0, 6)
    .map((q) => q.text)
    .join('\n');
  assert.deepEqual(
    getPlannedQuestions({ customQuestions, maxQuestions: 6 }).map((q) => q.question),
    questions,
  );
});
test('rejects wrong counts, notes, invalid items, duplicate text, multiline questions and large inputs', () => {
  for (const bad of [
    null,
    {},
    questions.slice(1),
    [...questions, 'extra'],
    ...[
      {},
      null,
      42,
      '  ',
      'x'.repeat(351),
      'x\ny',
      'x\u2028y',
      questions[4].toUpperCase().replaceAll(' ', '   ').slice(0, -1),
    ].map((value) => [value, ...questions.slice(1)]),
  ])
    assert.throws(() => parsePlan(encode(bad)));
  for (const bad of [
    '',
    'not a plan',
    JSON.stringify({ custom_questions: questions, notes: 'private' }),
  ])
    assert.throws(() => parsePlan(bad));
});
test('brief contains only chosen examples and does not include answer keys or internal identifiers', () => {
  const profile = {
    title: 'Backend engineer',
    skills: 'SQL, Node.js',
    experienceRequired: '3-5 Yrs',
    jdText: 'Track delivery events.',
  };
  const bank = [
    {
      id: 'internal',
      skill: 'SQL',
      question: 'How do you validate an event?',
      expected_answer: 'secret',
      org_id: 'private',
    },
    { id: '2', skill: 'Sales', question: 'Sell this pen' },
    { id: '3', skill: 'Node.js', question: 'How do you handle retries?' },
  ];
  const matches = matchingExamples(bank, profile.skills);
  assert.deepEqual(
    matches.map((q) => q.id),
    ['internal', '3'],
  );
  assert.doesNotMatch(makeBrief(profile, 'A courier service', []), /How do you/);
  const brief = makeBrief(profile, 'A courier service', [matches[0]]);
  assert.match(brief, /validate an event/);
  assert.doesNotMatch(brief, /internal|secret|private|Sell this pen|handle retries/);
});
