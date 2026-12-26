import assert from 'node:assert/strict';
import { projectTree, fingerprint } from '../backend/src/admin/project/tree.js';
const tree = projectTree();
const all = tree.groups.flatMap((g) => g.tasks);
assert.ok(all.length >= 160);
for (const area of ['P', 'V', 'H', 'A', 'I', 'D', 'Q', 'G'])
  assert(all.some((t) => t.id.startsWith(area)));
for (let i = 1; i <= 8; i++)
  for (let j = 1; j <= 8; j++) assert(all.some((t) => t.id === i + '.' + j));
const item = all.find((t) => t.id === 'Q1');
const event = {
  id: 'Q1',
  agent: 'test',
  action: 'pass',
  definition: fingerprint(item),
  evidence: 'synthetic pass',
  commit: 'a'.repeat(40),
  at: new Date().toISOString(),
};
assert.equal(projectTree([]).next, 'Q1');
assert.equal(projectTree([event]).next, 'Q2');
assert.equal(projectTree([event, { ...event, action: 'reopen' }]).next, 'Q1');
assert.equal(projectTree([{ ...event, definition: '0'.repeat(64) }]).verified, 0);
assert.throws(() => projectTree([{ ...event, evidence: '' }]));
assert.equal(projectTree([], [{ tasks: [{ ...item, stage: 'On hold' }] }]).next, null);
console.log('Tree coverage, progress, holds, stale proof and reopen passed.');

const sample = [
  { owner: 'A', tasks: [item, { ...item, id: 'Q2' }] },
  {
    owner: 'B',
    tasks: [
      { ...item, id: 'B1', stage: 'On hold' },
      { ...item, id: 'B2' },
    ],
  },
];
assert.deepEqual(projectTree([], sample).current, { A: 'Q1', B: 'B2' });
assert.deepEqual(projectTree([event], sample).current, { A: 'Q2', B: 'B2' });
assert.equal(projectTree([{ ...event, definition: '0'.repeat(64) }], sample).current.A, 'Q1');
assert.equal(projectTree([event], [{ owner: 'A', tasks: [item] }]).current.A, null);
assert.equal(Object.keys(tree.current).filter((name) => name !== 'Team').length, 4);
console.log('Individual queues, stale evidence, holds and completed branches passed.');
