import { db, isPostgresConfigured } from '../../db/database.js';
import { getPostgresPool } from '../../db/postgres.js';
import { withTimeout } from './timeout.js';
import { safeJsonStr } from './serialization.js';

/**
 * Real-time persistence for a single candidate to Postgres.
 */
export async function persistCandidateToPostgres(candidate) {
  if (!isPostgresConfigured() || !candidate?.id) return false;
  return withTimeout(
    (async () => {
      try {
        const pool = getPostgresPool();
        const orgId = candidate.org_id || 'org_default';
        await pool.query(
          `INSERT INTO organizations (id, name, plan, included_interviews)
         VALUES ($1, 'Technical Hiring Team', 'free_trial', 10)
         ON CONFLICT (id) DO NOTHING`,
          [orgId],
        );
        const inserted = await pool.query(
          `INSERT INTO candidates (id, org_id, name, email, phone, source, resume_text, consent_at, consent_version, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10::timestamptz, NOW()))
         ON CONFLICT (id) DO UPDATE SET
           name = COALESCE(EXCLUDED.name, candidates.name),
           email = COALESCE(EXCLUDED.email, candidates.email),
           phone = COALESCE(EXCLUDED.phone, candidates.phone),
           resume_text = COALESCE(NULLIF(EXCLUDED.resume_text, ''), candidates.resume_text),
           consent_at = COALESCE(EXCLUDED.consent_at, candidates.consent_at),
           consent_version = COALESCE(EXCLUDED.consent_version, candidates.consent_version)
         WHERE candidates.deleted_at IS NULL AND candidates.org_id = EXCLUDED.org_id`,
          [
            candidate.id,
            orgId,
            candidate.name || 'Candidate',
            candidate.email || '',
            candidate.phone || null,
            candidate.source || 'direct',
            candidate.resume_text || '',
            candidate.consent_at || null,
            candidate.consent_version || null,
            candidate.created_at || null,
          ],
        );
        return inserted.rowCount === 1;
      } catch (err) {
        console.warn('⚠️ Postgres candidate persist notice:', err.message);
        return false;
      }
    })(),
    4000,
    false,
  );
}

/**
 * Persist the interview and candidate against an existing job in Postgres.
 */
export async function persistInterviewToPostgres(interviewId) {
  if (!isPostgresConfigured() || !interviewId) return false;
  return withTimeout(
    (async () => {
      try {
        const iv = db.prepare('SELECT * FROM interviews WHERE id = ?').get(interviewId);
        if (!iv) return false;
        const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(iv.job_id);

        const cand = db.prepare('SELECT * FROM candidates WHERE id = ?').get(iv.candidate_id);
        if (!cand || (job && job.org_id !== cand.org_id)) return false;
        // A cached job must never replace a newer job or recreate a deleted one.
        // The INSERT below verifies the authoritative job and candidate together.
        if (!(await persistCandidateToPostgres(cand))) return false;

        const pool = getPostgresPool();
        const inserted = await pool.query(
          `INSERT INTO interviews (
           id, job_id, candidate_id, token_hash, state, started_at, ended_at, expires_at,
           link_timer_minutes, show_timer, auto_submit_timer, proctor_warnings, disqualified_reason,
           proctor_logs, dispatch_status, dispatch_channel, source, dsa_result, code_draft, code_lang, code_history
         ) SELECT $1,j.id,c.id,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21
         FROM jobs j JOIN candidates c ON c.org_id=j.org_id
         WHERE j.id=$2 AND c.id=$3 AND j.org_id=$22 AND c.deleted_at IS NULL
         ON CONFLICT (id) DO UPDATE SET
           state = CASE WHEN interviews.state IN ('report_ready','disqualified') THEN interviews.state
             WHEN interviews.state='completed' AND EXCLUDED.state <> 'report_ready' THEN interviews.state
             WHEN interviews.state='in_progress' AND EXCLUDED.state='created' THEN interviews.state
             ELSE COALESCE(EXCLUDED.state, interviews.state) END,
           started_at = COALESCE(EXCLUDED.started_at, interviews.started_at),
           ended_at = COALESCE(EXCLUDED.ended_at, interviews.ended_at),
           expires_at = COALESCE(EXCLUDED.expires_at, interviews.expires_at),
           proctor_warnings = GREATEST(EXCLUDED.proctor_warnings, interviews.proctor_warnings),
           disqualified_reason = COALESCE(EXCLUDED.disqualified_reason, interviews.disqualified_reason),
           proctor_logs = COALESCE(interviews.proctor_logs, EXCLUDED.proctor_logs),
           dsa_result = COALESCE(EXCLUDED.dsa_result, interviews.dsa_result),
           code_draft = COALESCE(EXCLUDED.code_draft, interviews.code_draft),
           code_lang = COALESCE(EXCLUDED.code_lang, interviews.code_lang),
           code_history = COALESCE(EXCLUDED.code_history, interviews.code_history)
         WHERE interviews.job_id=EXCLUDED.job_id AND interviews.candidate_id=EXCLUDED.candidate_id`,
          [
            iv.id,
            iv.job_id,
            iv.candidate_id,
            iv.token_hash || '',
            iv.state || 'created',
            iv.started_at || null,
            iv.ended_at || null,
            iv.expires_at || null,
            iv.link_timer_minutes || 60,
            iv.show_timer ?? 1,
            iv.auto_submit_timer ?? 1,
            iv.proctor_warnings || 0,
            iv.disqualified_reason || null,
            safeJsonStr(iv.proctor_logs),
            iv.dispatch_status || 'created',
            iv.dispatch_channel || 'link',
            iv.source || 'direct',
            safeJsonStr(iv.dsa_result),
            iv.code_draft || null,
            iv.code_lang || 'javascript',
            safeJsonStr(iv.code_history),
            cand.org_id,
          ],
        );
        return inserted.rowCount === 1;
      } catch (err) {
        console.warn('⚠️ Postgres interview persist notice:', err.message);
        return false;
      }
    })(),
    4500,
    false,
  );
}

/**
 * Real-time persistence for all turns of an interview to Postgres.
 */
export async function persistTurnsToPostgres(interviewId) {
  if (!isPostgresConfigured() || !interviewId) return false;
  return withTimeout(
    (async () => {
      try {
        const turns = db
          .prepare('SELECT * FROM turns WHERE interview_id = ? ORDER BY idx ASC')
          .all(interviewId);
        if (!turns.length) return true;
        const pool = getPostgresPool();
        for (const t of turns) {
          await pool.query(
            `INSERT INTO turns (id, interview_id, idx, role, text, skill, level, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8::timestamptz, NOW()))
           ON CONFLICT (id) DO NOTHING`,
            [
              t.id,
              t.interview_id,
              t.idx,
              t.role,
              t.text,
              t.skill || null,
              t.level || null,
              t.created_at || null,
            ],
          );
        }
        return true;
      } catch (err) {
        console.warn('⚠️ Postgres turns persist notice:', err.message);
        return false;
      }
    })(),
    4500,
    false,
  );
}

/**
 * Real-time persistence for an interview's report (+ interview & turns) to Postgres.
 */
export async function persistReportToPostgres(interviewId) {
  if (!isPostgresConfigured() || !interviewId) return false;
  return withTimeout(
    (async () => {
      try {
        if (!(await persistInterviewToPostgres(interviewId))) return false;
        if (!(await persistTurnsToPostgres(interviewId))) return false;
        const rep = db.prepare('SELECT * FROM reports WHERE interview_id = ?').get(interviewId);
        if (!rep) return false;
        const pool = getPostgresPool();
        await pool.query(
          `INSERT INTO reports (id, interview_id, json, model, reviewed_by, reviewer_note, manual_decision, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8::timestamptz, NOW()))
         ON CONFLICT (interview_id) DO UPDATE SET
           json = EXCLUDED.json,
           model = EXCLUDED.model,
           reviewed_by = COALESCE(EXCLUDED.reviewed_by, reports.reviewed_by),
           reviewer_note = COALESCE(EXCLUDED.reviewer_note, reports.reviewer_note),
           manual_decision = COALESCE(EXCLUDED.manual_decision, reports.manual_decision)`,
          [
            rep.id,
            rep.interview_id,
            safeJsonStr(rep.json) || '{}',
            rep.model || 'gemini-2.5-flash',
            rep.reviewed_by || null,
            rep.reviewer_note || null,
            rep.manual_decision || null,
            rep.created_at || null,
          ],
        );
        return true;
      } catch (err) {
        console.warn('⚠️ Postgres report persist notice:', err.message);
        return false;
      }
    })(),
    5000,
    false,
  );
}
