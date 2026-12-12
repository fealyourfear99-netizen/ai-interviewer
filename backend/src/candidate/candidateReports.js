import { db, isPostgresConfigured, pgQuery, pgQueryOne, pgExecute } from '../db/database.js';

import { candidateScorecard } from '../interview/sessionStore.js';

const reportTable = `CREATE TABLE IF NOT EXISTS candidate_reports (
  interview_id VARCHAR(64) PRIMARY KEY REFERENCES interviews(id) ON DELETE CASCADE,
  outcome TEXT NOT NULL CHECK (outcome IN ('selected','borderline','rejected')),
  feedback TEXT NOT NULL,
  ai_score INTEGER CHECK (ai_score BETWEEN 0 AND 100),
  published_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
)`;

// Serverless instances may start before the offline SQLite import has been run.
let pgReady;
async function ensureReports() {
  if (!isPostgresConfigured()) return;
  pgReady ??= pgQuery(`${reportTable}; ALTER TABLE candidate_reports ENABLE ROW LEVEL SECURITY;`).catch(error => {
    pgReady = undefined;
    throw error;
  });
  await pgReady;
}

const historyFields = `i.id, i.state, i.started_at, i.ended_at, j.title, o.name AS company,
  c.name, c.phone, r.json AS assessment, cr.outcome, cr.feedback, cr.ai_score, cr.published_at`;
export async function candidateHistory(email) {
  await ensureReports();
  const sql = `SELECT ${historyFields} FROM candidates c
    JOIN interviews i ON i.candidate_id = c.id JOIN jobs j ON j.id = i.job_id
    JOIN organizations o ON o.id = j.org_id
    LEFT JOIN reports r ON r.interview_id = i.id AND r.model <> 'recruiter-override'
      AND i.state IN ('completed', 'report_ready')
    LEFT JOIN candidate_reports cr ON cr.interview_id = i.id
    WHERE c.org_id = j.org_id AND c.deleted_at IS NULL AND LOWER(TRIM(c.email)) = `;
  const order = ' ORDER BY COALESCE(i.ended_at, i.started_at, c.created_at) DESC, i.id';
  const rows = isPostgresConfigured()
    ? await pgQuery(sql + '$1' + order, [email])
    : db.prepare(sql + '?' + order).all(email);
  return {
    profile: { email, name: rows.find(r => r.name)?.name || '', phone: rows.find(r => r.phone)?.phone || '' },
    interviews: rows.map(({name, phone, assessment, ...row}) => ({...row, scorecard: candidateScorecard(assessment)})),
  };
}

export async function reviewSource(interviewId, orgId) {
  await ensureReports();
  // An exact tenant match is required even for imported/default jobs.
  const sql = `SELECT i.state, r.json AS assessment, r.model, cr.outcome, cr.feedback, cr.ai_score, cr.published_at
    FROM interviews i JOIN jobs j ON i.job_id = j.id JOIN candidates c ON c.id = i.candidate_id
    LEFT JOIN reports r ON r.interview_id = i.id LEFT JOIN candidate_reports cr ON cr.interview_id = i.id
    WHERE c.org_id = j.org_id AND c.deleted_at IS NULL AND `;
  return isPostgresConfigured()
    ? pgQueryOne(sql + 'i.id = $1 AND j.org_id = $2', [interviewId, orgId])
    : db.prepare(sql + 'i.id = ? AND j.org_id = ?').get(interviewId, orgId);
}

export function aiScore(source) {
  const report = typeof source.assessment === 'string' ? JSON.parse(source.assessment) : source.assessment;
  const score = report?.overall_score;
  return source.model !== 'recruiter-override' && Number.isFinite(score) && score >= 0 && score <= 100 ? Math.round(score) : null;
}

export async function saveCandidateReport(interviewId, outcome, feedback, score) {
  const insert = 'INSERT INTO candidate_reports (interview_id, outcome, feedback, ai_score) VALUES ';
  const update = ` ON CONFLICT (interview_id) DO UPDATE SET outcome = excluded.outcome,
    feedback = excluded.feedback, ai_score = excluded.ai_score, published_at = CURRENT_TIMESTAMP`;
  const values = [interviewId, outcome, feedback, score];
  if (isPostgresConfigured()) return pgExecute(insert + '($1,$2,$3,$4)' + update, values);
  return db.prepare(insert + '(?,?,?,?)' + update).run(...values);
}
