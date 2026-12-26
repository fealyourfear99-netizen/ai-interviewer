import catalog from './catalog.json' with { type: 'json' };
import history from './history.json' with { type: 'json' };
import { createHash } from 'node:crypto';

// Evidence is scoped to this exact definition, not a lifetime certification.
export const fingerprint = (task) =>
  createHash('sha256')
    .update(
      JSON.stringify([
        task.id,
        task.title,
        task.how,
        task.check,
        task.stage,
        ...(task.dependsOn ?? []),
      ]),
    )
    .digest('hex');
const levels = { Aditya: 'High', Piyush: 'High', Harshit: 'Medium', Himanshu: 'Easy' };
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
    if (
      ids.has(task.id) ||
      ![task.title, task.how, task.check, task.stage, ...(task.dependsOn ?? [])].every(Boolean)
    )
      throw Error('Invalid project task ' + task.id);
    ids.add(task.id);
  }
  const latest = new Map();
  const lastReopen = new Map();
  for (const [index, e] of events.entries()) {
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
    latest.set(e.id, { proof: e, index });
    if (e.action === 'reopen') lastReopen.set(e.id, index);
  }
  const groups = branches.map((b) => ({
    ...b,
    tasks: b.tasks.map((t) => ({
      ...t,
      dependsOn: t.dependsOn ?? [],
      unlocks: [],
      held: ['Research', 'On hold'].includes(t.stage),
    })),
  }));
  const all = groups.flatMap((g) => g.tasks);
  const nodes = new Map(all.map((t) => [t.id, t]));
  for (const task of all) {
    if (!Array.isArray(task.dependsOn) || new Set(task.dependsOn).size !== task.dependsOn.length)
      throw Error('Invalid dependencies for ' + task.id);
    for (const id of task.dependsOn) {
      if (!nodes.has(id)) throw Error('Unknown prerequisite ' + id + ' for ' + task.id);
      nodes.get(id).unlocks.push(task.id);
    }
  }

  // Resolve prerequisites first. Reopening a prerequisite invalidates downstream
  // passes even after it passes again. Routine rechecks alone do not invalidate them.
  const visiting = new Set();
  const resolved = new Set();
  function resolve(t) {
    if (resolved.has(t.id)) return;
    if (visiting.has(t.id)) throw Error('Dependency cycle at ' + t.id);
    visiting.add(t.id);
    const parents = t.dependsOn.map((id) => nodes.get(id));
    parents.forEach(resolve);
    t.blockedBy = parents.filter((parent) => !parent.verified).map((parent) => parent.id);
    const { proof, index } = latest.get(t.id) ?? {};
    t.proof = proof;
    const upstreamReset = Math.max(-1, ...t.dependsOn.map((id) => lastReopen.get(id) ?? -1));
    lastReopen.set(t.id, Math.max(upstreamReset, lastReopen.get(t.id) ?? -1));
    t.stale = Boolean(
      proof &&
      (proof.definition !== fingerprint(t) || (proof.action === 'pass' && index < upstreamReset)),
    );
    t.verified = !t.held && !t.stale && proof?.action === 'pass' && !t.blockedBy.length;
    visiting.delete(t.id);
    resolved.add(t.id);
  }
  all.forEach(resolve);
  function nextId(tasks) {
    const open = tasks.filter((t) => !t.verified && !t.held && !t.blockedBy.length);
    const next =
      priority.map((id) => open.find((t) => t.id === id)).find(Boolean) ??
      open.find((t) => t.stage !== 'Later') ??
      open[0];
    return next?.id ?? null;
  }

  const owners = [...new Set(groups.map((g) => g.owner).filter(Boolean))];
  if (
    branches === catalog &&
    (owners.length !== 4 ||
      owners.some((o) => !Object.hasOwn(levels, o)) ||
      groups.some((g) => !g.owner))
  )
    throw Error('Invalid project owner');
  return {
    levels,
    groups,
    next: nextId(all),
    current: Object.fromEntries(
      (branches === catalog ? Object.keys(levels) : owners).map((owner) => [
        owner,
        nextId(groups.filter((g) => g.owner === owner).flatMap((g) => g.tasks)),
      ]),
    ),
    verified: all.filter((t) => t.verified).length,
    total: all.length,
    history: events.slice().reverse(),
  };
}
