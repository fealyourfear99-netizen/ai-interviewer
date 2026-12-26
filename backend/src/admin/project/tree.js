import catalog from './catalog.json' with { type: 'json' };
import history from './history.json' with { type: 'json' };
import { createHash } from 'node:crypto';

// Evidence is scoped to this exact definition, not a lifetime certification.
export const fingerprint = (task) =>
  createHash('sha256')
    .update(JSON.stringify([task.id, task.title, task.how, task.check, task.stage]))
    .digest('hex');
const priority = [
  'Q1',
  'Q2',
  'Q3',
  'Q4',
  'Q5',
  'I1',
  'D1',
  'D2',
  'D3',
  'D4',
  'D5',
  'D6',
  '8.3',
  '8.4',
  '5.7',
  '7.5',
  '7.6',
  '8.6',
  '6.7',
  '2.5',
  '3.5',
  '3.6',
  '4.5',
  '4.6',
  '4.7',
  '5.6',
  '6.5',
  '6.6',
  '7.8',
  '8.5',
  'Q6',
  'Q7',
  'Q8',
];
export function projectTree(events = history, branches = catalog) {
  const ids = new Set();
  const tasks = branches.flatMap((b) => b.tasks);
  for (const task of tasks) {
    if (ids.has(task.id) || ![task.title, task.how, task.check, task.stage].every(Boolean))
      throw Error('Invalid project task ' + task.id);
    ids.add(task.id);
  }
  const latest = new Map();
  for (const e of events) {
    if (
      !ids.has(e.id) ||
      !['pass', 'reopen'].includes(e.action) ||
      !e.agent?.trim() ||
      !e.evidence?.trim() ||
      !Number.isFinite(Date.parse(e.at)) ||
      !e.commit?.match(/^[0-9a-f]{40}$/) ||
      !e.definition?.match(/^[0-9a-f]{64}$/)
    )
      throw Error('Invalid project evidence ' + e.id);
    latest.set(e.id, e);
  }
  const groups = branches.map((b) => ({
    ...b,
    tasks: b.tasks.map((t) => {
      const proof = latest.get(t.id);
      const stale = Boolean(proof && proof.definition !== fingerprint(t));
      return {
        ...t,
        proof,
        stale,
        verified: !stale && proof?.action === 'pass',
        held: ['Research', 'On hold'].includes(t.stage),
      };
    }),
  }));
  function nextId(tasks) {
    const open = tasks.filter((t) => !t.verified && !t.held);
    const next =
      priority.map((id) => open.find((t) => t.id === id)).find(Boolean) ??
      open.find((t) => t.stage !== 'Later') ??
      open[0];
    return next?.id ?? null;
  }
  const all = groups.flatMap((g) => g.tasks);
  const owners = [...new Set(groups.map((g) => g.owner).filter(Boolean))];
  return {
    groups,
    next: nextId(all),
    current: Object.fromEntries(
      owners.map((owner) => [
        owner,
        nextId(groups.filter((g) => g.owner === owner).flatMap((g) => g.tasks)),
      ]),
    ),
    verified: all.filter((t) => t.verified).length,
    total: all.length,
    history: events.slice().reverse(),
  };
}
