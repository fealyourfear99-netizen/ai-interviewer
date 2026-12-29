import { randomUUID } from 'node:crypto';
import { db } from '../db/database.js';
import { trackUsage } from './engine.js';
import { candidateScorecard, localCompletion, receiptFor } from './sessionStore.js';

function requireCredit(row) {
  if (!row)
    throw Object.assign(
      new Error(
        'Your answers are saved. Ask the recruiter to add an interview credit, then retry submission.',
      ),
      { status: 402 },
    );
}

// Avoid calling a provider when the balance is already empty. Only the
// conditional UPDATE below decides who gets the last credit.
export async function checkBalance({ client, interview }) {
  const sql = 'SELECT id FROM organizations WHERE included_interviews > 0 AND id=';
  const org = interview.room_org_id;
  requireCredit(
    client ? (await client.query(sql + '$1', [org])).rows[0] : db.prepare(sql + '?').get(org),
  );
}

// PostgreSQL holds the interview row lock from changeInterviewSession.
// SQLite takes its write lock only after the asynchronous evaluation.
export async function commitCompletion(
  { client, interview },
  { report, model, usage },
  codingResult,
) {
  const { id, room_org_id: org } = interview;
  const payload = ['rep_' + randomUUID(), id, JSON.stringify(report), model];
  const code =
    codingResult == null
      ? null
      : typeof codingResult === 'string'
        ? codingResult
        : JSON.stringify(codingResult);
  const finishArgs = [code, id, org];
  const ledger = ['completion_' + id, org, id];
  const ready = `UPDATE interviews SET state='report_ready', answer_draft=NULL,
    ended_at=COALESCE(ended_at,CURRENT_TIMESTAMP), dsa_result=COALESCE($1,dsa_result)
    WHERE id=$2 AND state IN ('completed','in_progress')
      AND EXISTS (SELECT 1 FROM jobs j JOIN candidates c ON c.org_id=j.org_id
        WHERE j.id=interviews.job_id AND j.org_id=$3 AND c.id=interviews.candidate_id
          AND c.deleted_at IS NULL) RETURNING id`;
  const insert = 'INSERT INTO reports(id,interview_id,json,model) VALUES($1,$2,$3,$4)';
  const receipt = `INSERT INTO usage_events(id,org_id,interview_id,kind)
    VALUES($1,$2,$3,'interview_completed') RETURNING id,created_at`;
  const debit = `UPDATE organizations SET included_interviews=included_interviews-1
    WHERE id=$1 AND included_interviews>0 RETURNING id`;
  const checkState = (row) => {
    if (!row)
      throw Object.assign(new Error('Interview changed. Refresh and try again.'), { status: 409 });
  };
  const recordUsage = () =>
    usage && trackUsage(org, id, 'report_gen', usage.input, usage.output, client);
  const response = (row) => ({
    report,
    finalReport: candidateScorecard(report),
    receipt: receiptFor(row),
  });
  if (client) {
    checkState((await client.query(ready, finishArgs)).rows[0]);
    await client.query(insert, payload);
    const row = (await client.query(receipt, ledger)).rows[0];
    await recordUsage();
    requireCredit((await client.query(debit, [org])).rows[0]);
    return response(row);
  }
  const local = (sql) => db.prepare(sql.replace(/\$\d+/g, '?'));
  return db
    .transaction(() => {
      const previous = localCompletion(id);
      if (previous) return { cached: true, ...previous };
      checkState(local(ready).get(...finishArgs));
      local(insert).run(...payload);
      const row = local(receipt).get(...ledger);
      recordUsage();
      requireCredit(local(debit).get(org));
      return response(row);
    })
    .immediate();
}
