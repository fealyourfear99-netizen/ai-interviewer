import { db, isPostgresConfigured, pgQuery } from '../db/database.js';
import { enrichInterviewRow } from './results.js';

// One scoped read instead of hydrating every candidate, transcript and report into SQLite.
// Keep classification in results.js so a manual decision and a disqualification behave
// exactly as they do in the candidate list.
export function outcomeSQL(pg) {
  const param = pg ? '$1' : '?';
  const report = pg
    ? `jsonb_build_object('overall_score',r.json->'overall_score','score',r.json->'score',
         'candidate_verdict',r.json->'candidate_verdict','recommendation',r.json->'recommendation',
         'manual_decision',r.json->'manual_decision')::text`
    : 'r.json';
  return `SELECT i.id AS interview_id, i.job_id, i.state, c.name AS candidate_name,
      j.title AS job_title, j.selected_threshold, j.borderline_threshold,
      r.manual_decision, ${report} AS report_json
    FROM jobs j
    JOIN interviews i ON i.job_id=j.id
    JOIN candidates c ON c.id=i.candidate_id AND c.org_id=j.org_id
    LEFT JOIN reports r ON r.interview_id=i.id
    WHERE j.org_id=${param} AND c.deleted_at IS NULL AND c.name!='[DELETED_DPDP]'
    ORDER BY COALESCE(i.ended_at,i.started_at,i.expires_at) DESC NULLS LAST,i.id DESC`;
}

export function readOutcomes(org) {
  return isPostgresConfigured()
    ? pgQuery(outcomeSQL(true), [org])
    : db.prepare(outcomeSQL(false)).all(org);
}

export function dashboardSummary(rows) {
  const counts = { selected: 0, rejected: 0, borderline: 0, pending: 0 };
  const recent = [];
  let completed = 0,
    sum = 0,
    scored = 0;
  for (const row of rows) {
    const { score, category } = enrichInterviewRow(
      row,
      row.selected_threshold ?? 70,
      row.borderline_threshold ?? 50,
    );
    counts[category]++;
    if (row.state === 'completed' || row.state === 'report_ready') completed++;
    if (typeof score === 'number') {
      sum += score;
      scored++;
    }
    if (recent.length < 6) {
      const { interview_id, candidate_name, job_title, state } = row;
      recent.push({ interview_id, candidate_name, job_title, state, score, category });
    }
  }
  return {
    total: rows.length,
    completed,
    average: scored ? Math.round(sum / scored) : null,
    counts,
    recent,
  };
}
