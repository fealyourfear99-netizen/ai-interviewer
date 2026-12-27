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
assert.equal(Object.keys(tree.current).length, 4);
console.log('Individual queues, stale evidence, holds and completed branches passed.');

assert.deepEqual(tree.levels, {
  Aditya: 'High',
  Piyush: 'High',
  Harshit: 'Medium',
  Himanshu: 'Easy',
});
assert.deepEqual(Object.keys(tree.current), Object.keys(tree.levels));
for (const group of tree.groups) assert.ok(Object.hasOwn(tree.levels, group.owner));
for (const [name, id] of Object.entries(tree.current)) {
  const next = tree.groups
    .filter((g) => g.owner === name)
    .flatMap((g) => g.tasks)
    .find((t) => t.id === id);
  assert.ok(next && !next.held && !next.verified && !next.blockedBy.length);
}
const chain = [
  { owner: 'A', tasks: [item] },
  {
    owner: 'B',
    tasks: [
      { ...item, id: 'Q2', dependsOn: ['Q1'] },
      { ...item, id: 'Q3', dependsOn: ['Q1', 'Q2'] },
      { ...item, id: 'Q4' },
    ],
  },
];
const read = (events) => projectTree(events, chain);
assert.equal(read([]).current.B, 'Q4');
assert.deepEqual(read([]).groups[0].tasks[0].unlocks, ['Q2', 'Q3']);
assert.equal(read([event]).current.B, 'Q2');
const passes = chain
  .flatMap((g) => g.tasks)
  .slice(0, 3)
  .map((t) => ({ ...event, id: t.id, definition: fingerprint(t) }));
assert.equal(read(passes).verified, 3);
const reopened = [...passes, { ...event, action: 'reopen' }];
assert.equal(read(reopened).verified, 0);
assert.deepEqual(read(reopened).groups[1].tasks[1].blockedBy, ['Q1', 'Q2']);
assert.equal(read([...reopened, event]).verified, 1);
assert.equal(read([...reopened, event, ...passes.slice(1)]).verified, 3);
assert.throws(() => projectTree([], [{ tasks: [{ ...item, dependsOn: ['missing'] }] }]), /Unknown/);
assert.throws(
  () =>
    projectTree(
      [],
      [
        {
          tasks: [
            { ...item, dependsOn: ['Q2'] },
            { ...item, id: 'Q2', dependsOn: ['Q1'] },
          ],
        },
      ],
    ),
  /cycle/,
);
console.log('Four assignments, dependency gates, unlocks, cycles and rechecks passed.');

// Walk a synthetic empty history to catch accidental dead ends behind held work.
const simulated = [];
let plan = projectTree(simulated);
while (plan.next) {
  const node = plan.groups.flatMap((g) => g.tasks).find((t) => t.id === plan.next);
  assert.ok(node && !node.blockedBy.length && !node.held && !node.verified);
  simulated.push({ ...event, id: node.id, definition: fingerprint(node) });
  plan = projectTree(simulated);
}
assert.equal(plan.verified, all.filter((t) => !t.held).length);
console.log(plan.verified, 'non-held tasks reachable in a simulated queue.');
// Use a fixed starting state so newly verified work cannot invalidate this offer.
const moved = projectTree([], undefined, { Q1: 'Harshit' });
assert.equal(moved.current.Harshit, 'Q1');
assert.equal(moved.current.Piyush, 'Q2');
assert.equal(moved.verified, 0);
const completed = projectTree([event], undefined, { Q1: 'Harshit' });
assert.equal(completed.verified, 1);
assert.notEqual(completed.current.Harshit, 'Q1');
assert.equal(moved.total, tree.total);
assert.equal(new Set(moved.groups.flatMap((g) => g.tasks.map((t) => t.id))).size, tree.total);
assert.deepEqual(
  moved.groups.flatMap((g) => g.tasks).find((t) => t.id === 'Q5').blockedBy,
  projectTree([])
    .groups.flatMap((g) => g.tasks)
    .find((t) => t.id === 'Q5').blockedBy,
);
