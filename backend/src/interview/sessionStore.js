// Serialize mutations against the durable interview row across Vercel instances.
import crypto from 'node:crypto';
import { QUESTION_RUBRIC } from '../reports/questionScoring.js';
import { db, isPostgresConfigured } from '../db/database.js';
import { getPostgresPool, withTransaction } from '../db/postgres.js';

const localLocks = new Map();
const tokenHash = (token) => crypto.createHash('sha256').update(token).digest('hex');

async function readSession(token, client, lock = false) {
  const hash = tokenHash(token);
  // Capture state, drafts and transcript in one PostgreSQL snapshot. Writers
  // fetch turns after obtaining the row lock so they see a preceding commit.
  const extra = !client
    ? ''
    : lock
      ? ', row_to_json(j) AS room_job, c.resume_text AS room_resume'
      : ', (SELECT json_agg(t ORDER BY t.idx,t.created_at,t.id) FROM turns t WHERE t.interview_id=i.id) AS room_turns';
  const sql = `SELECT i.*, j.org_id AS room_org_id${extra} FROM interviews i JOIN jobs j ON j.id=i.job_id
    JOIN candidates c ON c.id=i.candidate_id AND c.org_id=j.org_id AND c.deleted_at IS NULL
    WHERE i.token_hash = `;
  const interview = client
    ? (await client.query(sql + '$1' + (lock ? ' FOR UPDATE OF i' : ''), [hash])).rows[0]
    : db.prepare(sql + '?').get(hash);
  if (!interview) throw Object.assign(new Error('Invalid interview invitation.'), { status: 404 });
  if (client && !lock) {
    const { room_turns, ...row } = interview;
    return { interview: row, turns: room_turns ?? [], client };
  }
  const turnsSql = 'SELECT * FROM turns WHERE interview_id = ';
  const order = ' ORDER BY idx, created_at, id';
  const turns = client
    ? (await client.query(turnsSql + '$1' + order, [interview.id])).rows
    : db.prepare(turnsSql + '?' + order).all(interview.id);
  return { interview, turns, client };
}

export function readInterviewSession(token) {
  return readSession(token, isPostgresConfigured() ? getPostgresPool() : null);
}

export async function changeInterviewSession(token, change) {
  if (isPostgresConfigured())
    return withTransaction(async (client) => change(await readSession(token, client, true)));
  const previous = localLocks.get(token) || Promise.resolve();
  const task = previous.catch(() => {}).then(async () => change(await readSession(token, null)));
  localLocks.set(token, task);
  try {
    return await task;
  } finally {
    if (localLocks.get(token) === task) localLocks.delete(token);
  }
}

export function candidateScorecard(raw) {
  if (!raw) return null;
  const report = typeof raw === 'string' ? JSON.parse(raw) : raw;
  return {
    score: report.overall_score,
    ...(report.overall_score != null && report.scoring_breakdown?.method === QUESTION_RUBRIC
      ? {
          scoring: {
            explanation: report.overall_summary,
            pointsPerSkip: report.scoring_breakdown.points_per_skip,
            skippedQuestions: report.scoring_breakdown.skipped_questions,
          },
        }
      : {}),
    questions: (report.question_evaluations || []).map((q) => ({
      question: q.question,
      answer: q.candidate_answer,
      score: q.coverage_score,
      covered: q.covered_points || [],
      missing: q.missing_points || [],
    })),
  };
}

// Reports created before the ledger remain readable without retroactive charges.
const resultSql = `SELECT r.json, e.id, e.created_at FROM reports r
  LEFT JOIN usage_events e ON e.interview_id=r.interview_id
    AND e.kind='interview_completed' AND e.id='completion_' || r.interview_id
  WHERE r.interview_id = `;

function completion(row) {
  if (!row) return null;
  return { finalReport: candidateScorecard(row.json), receipt: row.id ? receiptFor(row) : null };
}

export function receiptFor(row) {
  // SQLite CURRENT_TIMESTAMP is UTC without a zone. PostgreSQL returns a Date.
  const date =
    typeof row.created_at === 'string' && /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(row.created_at)
      ? row.created_at.replace(' ', 'T') + 'Z'
      : row.created_at;
  return {
    id: row.id,
    submittedAt: new Date(date).toISOString(),
  };
}

export function localCompletion(id) {
  return completion(db.prepare(resultSql + '?').get(id));
}

export async function savedCompletion({ client, interview }) {
  if (!client) return localCompletion(interview.id);
  return completion((await client.query(resultSql + '$1', [interview.id])).rows[0]);
}

export async function savedReport(session) {
  return (await savedCompletion(session))?.finalReport ?? null;
}
