import { db, isPostgresConfigured } from '../../db/database.js';
import { getPostgresPool } from '../../db/postgres.js';
import { withTimeout } from './timeout.js';
import { ensurePgJobsAndQBankSchema, hydrateOrgJobsFromPostgres, sqliteTimestamp } from './jobs.js';
import { safeJsonStr } from './serialization.js';

/**
 * Hydrate a single job by ID from Postgres into SQLite (used on public job links).
 */
export async function hydrateJobByIdFromPostgres(jobId) {
  if (!isPostgresConfigured() || !jobId) return false;
  return withTimeout(
    (async () => {
      try {
        const pool = getPostgresPool();
        await ensurePgJobsAndQBankSchema(pool);
        const res = await pool.query('SELECT * FROM jobs WHERE id = $1 LIMIT 1', [jobId]);
        if (!res.rows || res.rows.length === 0) return false;
        const j = res.rows[0];
        if (j.org_id) {
          await hydrateOrgJobsFromPostgres(j.org_id);
          return true;
        }
        return false;
      } catch (err) {
        console.warn('⚠️ Postgres job-by-id hydrate notice:', err.message);
        return false;
      }
    })(),
    4000,
    false,
  );
}

/**
 * Hydrate a single interview (+ job, candidate, turns, report) from Postgres by ID or raw token.
 */
export async function hydrateInterviewFromPostgres(rawTokenOrId, orgId) {
  if (!isPostgresConfigured() || !rawTokenOrId) return false;
  return withTimeout(
    (async () => {
      try {
        const cryptoMod = await import('node:crypto');
        const tokenHash = cryptoMod.default.createHash('sha256').update(rawTokenOrId).digest('hex');
        const pool = getPostgresPool();
        const ivRes = await pool.query(
          `SELECT i.* FROM interviews i JOIN jobs j ON j.id=i.job_id
            JOIN candidates c ON c.id=i.candidate_id AND c.org_id=j.org_id
            WHERE ${orgId ? 'i.id=$1 AND j.org_id=$2' : 'i.token_hash=$1'} LIMIT 1`,
          orgId ? [rawTokenOrId, orgId] : [tokenHash],
        );
        if (!ivRes.rows || ivRes.rows.length === 0) return false;
        const iv = ivRes.rows[0];

        if (iv.job_id) await hydrateJobByIdFromPostgres(iv.job_id);

        const candRes = await pool.query('SELECT * FROM candidates WHERE id = $1 LIMIT 1', [
          iv.candidate_id,
        ]);
        if (candRes.rows.length > 0) {
          const c = candRes.rows[0];
          db.prepare(
            `INSERT OR IGNORE INTO organizations (id, name, plan, included_interviews) VALUES (?, 'Technical Hiring Team', 'free_trial', 10)`,
          ).run(c.org_id || 'org_default');
          db.prepare(
            `
          INSERT INTO candidates (id, org_id, name, email, phone, source, resume_text, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name = COALESCE(excluded.name, candidates.name),
            email = COALESCE(excluded.email, candidates.email),
            resume_text = COALESCE(NULLIF(excluded.resume_text, ''), candidates.resume_text)
        `,
          ).run(
            c.id,
            c.org_id || 'org_default',
            c.name || 'Candidate',
            c.email || '',
            c.phone || null,
            c.source || 'direct',
            c.resume_text || '',
            sqliteTimestamp(c.created_at) || new Date().toISOString(),
          );
        }

        db.prepare(
          `
        INSERT INTO interviews (
          id, job_id, candidate_id, token_hash, state, started_at, ended_at, expires_at,
          link_timer_minutes, show_timer, auto_submit_timer, proctor_warnings, disqualified_reason,
          proctor_logs, dispatch_status, dispatch_channel, source, dsa_result, code_draft, code_lang, code_history
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          state = COALESCE(excluded.state, interviews.state),
          proctor_logs = excluded.proctor_logs,
          proctor_warnings = excluded.proctor_warnings,
          disqualified_reason = excluded.disqualified_reason,
          started_at = COALESCE(excluded.started_at, interviews.started_at),
          ended_at = COALESCE(excluded.ended_at, interviews.ended_at),
          dsa_result = COALESCE(excluded.dsa_result, interviews.dsa_result),
          code_draft = COALESCE(excluded.code_draft, interviews.code_draft)
      `,
        ).run(
          iv.id,
          iv.job_id,
          iv.candidate_id,
          iv.token_hash || '',
          iv.state || 'created',
          sqliteTimestamp(iv.started_at),
          sqliteTimestamp(iv.ended_at),
          sqliteTimestamp(iv.expires_at),
          iv.link_timer_minutes || 60,
          iv.show_timer ?? 1,
          iv.auto_submit_timer ?? 1,
          iv.proctor_warnings || 0,
          iv.disqualified_reason,
          safeJsonStr(iv.proctor_logs),
          iv.dispatch_status || 'created',
          iv.dispatch_channel || 'link',
          iv.source || 'direct',
          safeJsonStr(iv.dsa_result),
          iv.code_draft,
          iv.code_lang || 'javascript',
          safeJsonStr(iv.code_history),
        );

        const turnsRes = await pool.query(
          'SELECT * FROM turns WHERE interview_id = $1 ORDER BY idx ASC',
          [iv.id],
        );
        for (const t of turnsRes.rows) {
          db.prepare(
            `INSERT OR IGNORE INTO turns (id, interview_id, idx, role, text, skill, level, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          ).run(
            t.id,
            t.interview_id,
            t.idx,
            t.role,
            t.text,
            t.skill || null,
            t.level || null,
            sqliteTimestamp(t.created_at) || new Date().toISOString(),
          );
        }

        const repRes = await pool.query('SELECT * FROM reports WHERE interview_id = $1 LIMIT 1', [
          iv.id,
        ]);
        if (repRes.rows.length > 0) {
          const r = repRes.rows[0];
          db.prepare(
            `
          INSERT INTO reports (id, interview_id, json, model, reviewed_by, reviewer_note, manual_decision, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET json = COALESCE(excluded.json, reports.json)
        `,
          ).run(
            r.id,
            r.interview_id,
            safeJsonStr(r.json) || '{}',
            r.model || 'gemini-2.5-flash',
            r.reviewed_by,
            r.reviewer_note,
            r.manual_decision,
            sqliteTimestamp(r.created_at) || new Date().toISOString(),
          );
        }
        return true;
      } catch (err) {
        console.warn('⚠️ Postgres single-interview hydrate notice:', err.message);
        return false;
      }
    })(),
    4500,
    false,
  );
}

/**
 * Hydrate all jobs, candidates, interviews, turns, and reports for an org from Postgres.
 */
export async function hydrateOrgResponsesFromPostgres(orgId) {
  if (!isPostgresConfigured() || !orgId) return 0;
  return withTimeout(
    (async () => {
      try {
        await hydrateOrgJobsFromPostgres(orgId);
        const pool = getPostgresPool();

        const candRes = await pool.query(`SELECT c.* FROM candidates c WHERE c.org_id = $1`, [
          orgId,
        ]);
        db.transaction(() => {
          for (const c of candRes.rows) {
            db.prepare(
              `
            INSERT INTO candidates (id, org_id, name, email, phone, source, resume_text, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              name = COALESCE(excluded.name, candidates.name),
              email = COALESCE(excluded.email, candidates.email),
              resume_text = COALESCE(NULLIF(excluded.resume_text, ''), candidates.resume_text)
          `,
            ).run(
              c.id,
              c.org_id || orgId,
              c.name || 'Candidate',
              c.email || '',
              c.phone || null,
              c.source || 'direct',
              c.resume_text || '',
              sqliteTimestamp(c.created_at) || new Date().toISOString(),
            );
          }
        })();

        const ivRes = await pool.query(
          `SELECT i.* FROM interviews i
         LEFT JOIN jobs j ON i.job_id = j.id
         LEFT JOIN candidates c ON i.candidate_id = c.id
         WHERE j.org_id = $1 AND c.org_id = $1
         ORDER BY COALESCE(i.ended_at, i.started_at, i.expires_at) DESC NULLS LAST
         LIMIT 200`,
          [orgId],
        );
        if (ivRes.rows.length === 0) return 0;

        db.transaction(() => {
          for (const iv of ivRes.rows) {
            db.prepare(
              `
            INSERT INTO interviews (
              id, job_id, candidate_id, token_hash, state, started_at, ended_at, expires_at,
              link_timer_minutes, show_timer, auto_submit_timer, proctor_warnings, disqualified_reason,
              proctor_logs, dispatch_status, dispatch_channel, source, dsa_result, code_draft, code_lang, code_history
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              state = COALESCE(excluded.state, interviews.state),
              proctor_logs = excluded.proctor_logs,
              proctor_warnings = excluded.proctor_warnings,
              disqualified_reason = excluded.disqualified_reason,
              started_at = COALESCE(excluded.started_at, interviews.started_at),
              ended_at = COALESCE(excluded.ended_at, interviews.ended_at),
              dsa_result = COALESCE(excluded.dsa_result, interviews.dsa_result),
              code_draft = COALESCE(excluded.code_draft, interviews.code_draft)
          `,
            ).run(
              iv.id,
              iv.job_id,
              iv.candidate_id,
              iv.token_hash || '',
              iv.state || 'created',
              sqliteTimestamp(iv.started_at),
              sqliteTimestamp(iv.ended_at),
              sqliteTimestamp(iv.expires_at),
              iv.link_timer_minutes || 60,
              iv.show_timer ?? 1,
              iv.auto_submit_timer ?? 1,
              iv.proctor_warnings || 0,
              iv.disqualified_reason,
              safeJsonStr(iv.proctor_logs),
              iv.dispatch_status || 'created',
              iv.dispatch_channel || 'link',
              iv.source || 'direct',
              safeJsonStr(iv.dsa_result),
              iv.code_draft,
              iv.code_lang || 'javascript',
              safeJsonStr(iv.code_history),
            );
          }
        })();

        const ivIds = ivRes.rows.map((r) => r.id);
        const repRes = await pool.query('SELECT * FROM reports WHERE interview_id = ANY($1)', [
          ivIds,
        ]);
        db.transaction(() => {
          for (const r of repRes.rows) {
            db.prepare(
              `
            INSERT INTO reports (id, interview_id, json, model, reviewed_by, reviewer_note, manual_decision, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              json = COALESCE(excluded.json, reports.json),
              reviewed_by = COALESCE(excluded.reviewed_by, reports.reviewed_by),
              reviewer_note = COALESCE(excluded.reviewer_note, reports.reviewer_note),
              manual_decision = COALESCE(excluded.manual_decision, reports.manual_decision)
          `,
            ).run(
              r.id,
              r.interview_id,
              safeJsonStr(r.json) || '{}',
              r.model || 'gemini-2.5-flash',
              r.reviewed_by,
              r.reviewer_note,
              r.manual_decision,
              sqliteTimestamp(r.created_at) || new Date().toISOString(),
            );
          }
        })();

        return ivRes.rows.length;
      } catch (err) {
        console.warn('⚠️ Postgres org responses hydrate notice:', err.message);
        return 0;
      }
    })(),
    5000,
    false,
  );
}
