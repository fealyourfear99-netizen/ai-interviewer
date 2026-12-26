import { projectTree, fingerprint } from '../backend/src/admin/project/tree.js';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const [cmd = 'status', id, evidence] = process.argv.slice(2);
const data = projectTree();
const tasks = data.groups.flatMap((b) => b.tasks);
const task = tasks.find((t) => t.id === (id || data.next));
const group = data.groups.find((b) => b.tasks.includes(task));
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
if (cmd === 'json') console.log(JSON.stringify(data));
else if (cmd === 'status') {
  console.log(
    data.verified + '/' + data.total + ' verified. Next: ' + (data.next || 'check holds'),
  );
  if (task)
    console.log(
      JSON.stringify(
        { branch: group.name, owner: group.owner, difficulty: data.levels[group.owner], ...task },
        null,
        2,
      ),
    );
  else if (id) throw Error('Unknown ID');
  for (const e of data.history.slice(0, 5)) console.log(e.at, e.id, e.action, e.evidence);
} else if (
  ['pass', 'reopen'].includes(cmd) &&
  id &&
  task &&
  evidence?.trim().length >= 16 &&
  process.env.TREE_AGENT?.trim()
) {
  if (cmd === 'pass' && task.blockedBy.length)
    throw Error('Verify prerequisites first: ' + task.blockedBy.join(', '));
  const path = 'backend/src/admin/project/history.json';
  const changes = git(
    'status',
    '--porcelain',
    '--untracked-files=no',
    '--',
    '.',
    ':!' + path,
    ':!frontend/public',
  );
  if (cmd === 'pass' && changes)
    throw Error('Commit implementation and tests before recording a pass.');
  if (task.held && cmd === 'pass')
    throw Error('Review hold with owner, then update catalog before verification.');
  const events = data.history.reverse();
  events.push({
    id,
    action: cmd,
    agent: process.env.TREE_AGENT,
    at: new Date().toISOString(),
    commit: git('rev-parse', 'HEAD'),
    definition: fingerprint(task),
    evidence,
  });
  projectTree(events);
  fs.writeFileSync(path, JSON.stringify(events, null, 2) + '\n');
  console.log('Recorded', cmd, id, 'Next:', projectTree(events).next);
} else
  throw Error(
    'Use npm run tree -- status [ID] | json | pass ID "test and observed result" | reopen ID "reason". Set TREE_AGENT for writes.',
  );
