import { initStudio, loadStudio, storeStudio } from './studioStore.js';
import { fingerprint, eligible } from './prepared.js';

export const researchEnabled = () =>
  process.env.VERCEL_ENV === 'preview' ||
  (!process.env.VERCEL && process.env.NODE_ENV !== 'production');
export function supported(job) {
  return (
    eligible(job) &&
    Number(job.max_questions) >= 6 &&
    (!job.leetcode_problem || job.leetcode_problem === 'None')
  );
}

export async function readResearch(job, client) {
  await initStudio();
  const id = 'research:' + job.id;
  const record = await loadStudio(id, client);
  const key = fingerprint(job);
  const state = record?.state.key === key ? record.state : { key };
  return { id, state, version: record?.version ?? 0 };
}

// Pin the approved passages alongside the six-question plan at the first turn.
// The interview lock serializes parallel starts, and deleting a candidate cascades to this snapshot.
export async function researchSession(job, session) {
  if (!researchEnabled() || !supported(job)) return null;
  const { interview, client, turns } = session;
  if (turns.length) {
    const saved = await loadStudio(interview.id, client);
    return saved?.state.kind === 'research-session' &&
      saved.state.org === job.org_id &&
      saved.state.job === job.id
      ? saved.state.plan
      : null;
  }
  const { state } = await readResearch(job, client);
  if (!state.active) return null;
  await storeStudio(
    job.id,
    interview.id,
    { kind: 'research-session', job: job.id, org: job.org_id, plan: state.active },
    null,
    client,
  );
  return state.active;
}
