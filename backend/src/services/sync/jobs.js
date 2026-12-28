import { db, isPostgresConfigured } from '../../db/database.js';
import { getPostgresPool } from '../../db/postgres.js';
import { safeJson, safeJsonStr } from './serialization.js';
import { withTimeout } from './timeout.js';

let pgJobsSchemaEnsured = false;

let jsonJobFields = new Set();

function jobFieldForPostgres(field, value) {
  // Older installations have plain text columns. The canonical schema uses JSONB.
  return jsonJobFields.has(field) ? JSON.stringify(safeJson(value)) : value || '';
}

export function sqliteTimestamp(value) {
  return value instanceof Date ? value.toISOString() : (value ?? null);
}

export async function ensurePgJobsAndQBankSchema(pool) {
  if (pgJobsSchemaEnsured) return;
  try {
    await pool.query(`
      ALTER TABLE jobs
        ADD COLUMN IF NOT EXISTS hiring_closed INTEGER NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS qualifications TEXT,
        ADD COLUMN IF NOT EXISTS interview_type TEXT DEFAULT 'technical',
        ADD COLUMN IF NOT EXISTS question_mode TEXT DEFAULT 'ai_adaptive',
        ADD COLUMN IF NOT EXISTS custom_questions TEXT,
        ADD COLUMN IF NOT EXISTS terminal_required INTEGER DEFAULT 0,
        ADD COLUMN IF NOT EXISTS word_editor_required INTEGER DEFAULT 0,
        ADD COLUMN IF NOT EXISTS resume_required INTEGER DEFAULT 1,
        ADD COLUMN IF NOT EXISTS purpose TEXT DEFAULT 'job',
        ADD COLUMN IF NOT EXISTS experience_required TEXT DEFAULT '0-2 Yrs',
        ADD COLUMN IF NOT EXISTS assessment_rules TEXT,
        ADD COLUMN IF NOT EXISTS leetcode_problem TEXT,
        ADD COLUMN IF NOT EXISTS compiler_languages TEXT DEFAULT 'javascript,python,sql',
        ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'Software & Tech',
        ADD COLUMN IF NOT EXISTS show_timer INTEGER DEFAULT 1,
        ADD COLUMN IF NOT EXISTS auto_submit_timer INTEGER DEFAULT 1,
        ADD COLUMN IF NOT EXISTS dsa_time_limit_ms INTEGER DEFAULT 2000,
        ADD COLUMN IF NOT EXISTS dsa_memory_limit_mb INTEGER DEFAULT 256,
        ADD COLUMN IF NOT EXISTS dsa_question_mode TEXT DEFAULT 'solve',
        ADD COLUMN IF NOT EXISTS dsa_questions_count INTEGER DEFAULT 1,
        ADD COLUMN IF NOT EXISTS dsa_blind_mode INTEGER DEFAULT 1,
        ADD COLUMN IF NOT EXISTS selected_threshold INTEGER DEFAULT 70,
        ADD COLUMN IF NOT EXISTS borderline_threshold INTEGER DEFAULT 50,
        ADD COLUMN IF NOT EXISTS results_config TEXT
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS org_question_bank (
        id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        question TEXT NOT NULL,
        skill TEXT,
        category TEXT,
        difficulty TEXT DEFAULT 'Medium',
        expected_answer TEXT,
        company_tag TEXT,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await pool.query('ALTER TABLE reports ADD COLUMN IF NOT EXISTS manual_decision TEXT');
    const { rows } = await pool.query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = 'jobs'
        AND column_name IN ('custom_questions', 'assessment_rules') AND data_type IN ('json', 'jsonb')
    `);
    jsonJobFields = new Set(rows.map((row) => row.column_name));
    pgJobsSchemaEnsured = true;
  } catch (err) {
    console.warn('⚠️ Postgres jobs/qbank schema ensure notice:', err.message);
  }
}

export async function persistJobToPostgres(job) {
  if (!isPostgresConfigured() || !job?.id) return false;
  return withTimeout(
    (async () => {
      try {
        const pool = getPostgresPool();
        await ensurePgJobsAndQBankSchema(pool);
        if (job.org_id) {
          await pool.query(
            `INSERT INTO organizations (id, name, plan, included_interviews) VALUES ($1, 'My Organization', 'free_trial', 10) ON CONFLICT (id) DO NOTHING`,
            [job.org_id],
          );
        }
        const inserted = await pool.query(
          `
        INSERT INTO jobs (
          id, org_id, title, jd_text, skills, qualifications, level, max_minutes, max_questions,
          interview_type, question_mode, custom_questions, terminal_required, word_editor_required, resume_required,
          purpose, experience_required, assessment_rules, leetcode_problem, compiler_languages, category,
          show_timer, auto_submit_timer, dsa_time_limit_ms, dsa_memory_limit_mb, dsa_question_mode,
          dsa_questions_count, dsa_blind_mode, selected_threshold, borderline_threshold, results_config, hiring_closed
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9,
          $10, $11, $12, $13, $14, $15,
          $16, $17, $18, $19, $20, $21,
          $22, $23, $24, $25, $26,
          $27, $28, $29, $30, $31, $32
        )
        ON CONFLICT (id) DO UPDATE SET
          title = EXCLUDED.title,
          jd_text = EXCLUDED.jd_text,
          skills = EXCLUDED.skills,
          qualifications = EXCLUDED.qualifications,
          level = EXCLUDED.level,
          max_minutes = EXCLUDED.max_minutes,
          max_questions = EXCLUDED.max_questions,
          interview_type = EXCLUDED.interview_type,
          question_mode = EXCLUDED.question_mode,
          custom_questions = EXCLUDED.custom_questions,
          terminal_required = EXCLUDED.terminal_required,
          word_editor_required = EXCLUDED.word_editor_required,
          resume_required = EXCLUDED.resume_required,
          purpose = EXCLUDED.purpose,
          experience_required = EXCLUDED.experience_required,
          assessment_rules = EXCLUDED.assessment_rules,
          leetcode_problem = EXCLUDED.leetcode_problem,
          compiler_languages = EXCLUDED.compiler_languages,
          category = EXCLUDED.category,
          show_timer = EXCLUDED.show_timer,
          auto_submit_timer = EXCLUDED.auto_submit_timer,
          dsa_time_limit_ms = EXCLUDED.dsa_time_limit_ms,
          dsa_memory_limit_mb = EXCLUDED.dsa_memory_limit_mb,
          dsa_question_mode = EXCLUDED.dsa_question_mode,
          dsa_questions_count = EXCLUDED.dsa_questions_count,
          dsa_blind_mode = EXCLUDED.dsa_blind_mode,
          selected_threshold = EXCLUDED.selected_threshold,
          borderline_threshold = EXCLUDED.borderline_threshold,
          results_config = EXCLUDED.results_config
          WHERE jobs.org_id = EXCLUDED.org_id
      `,
          [
            job.id,
            job.org_id,
            job.title,
            job.jd_text || '',
            job.skills || '',
            job.qualifications || '',
            job.level || 'junior',
            job.max_minutes ?? 15,
            job.max_questions ?? 6,
            job.interview_type || 'technical',
            job.question_mode || 'ai_adaptive',
            jobFieldForPostgres('custom_questions', job.custom_questions),
            job.terminal_required ? 1 : 0,
            job.word_editor_required ? 1 : 0,
            job.resume_required ? 1 : 0,
            job.purpose || 'job',
            job.experience_required || '0-2 Yrs',
            jobFieldForPostgres('assessment_rules', job.assessment_rules),
            job.leetcode_problem || '',
            job.compiler_languages || 'javascript,python,sql',
            job.category || 'Software & Tech',
            job.show_timer ?? 1,
            job.auto_submit_timer ?? 1,
            job.dsa_time_limit_ms ?? 2000,
            job.dsa_memory_limit_mb ?? 256,
            job.dsa_question_mode || 'solve',
            job.dsa_questions_count ?? 1,
            job.dsa_blind_mode ?? 1,
            job.selected_threshold ?? 70,
            job.borderline_threshold ?? 50,
            job.results_config || null,
            // Initial visibility is part of the insert. Only the hiring route may change it later.
            Number(job.hiring_closed) === 1 ? 1 : 0,
          ],
        );
        return inserted.rowCount === 1;
      } catch (err) {
        console.warn('⚠️ Postgres job persist notice:', err.message);
        return false;
      }
    })(),
    4000,
    false,
  );
}

export async function deleteJobFromPostgres(jobId, orgId) {
  if (!isPostgresConfigured() || !jobId) return false;
  return withTimeout(
    (async () => {
      try {
        const pool = getPostgresPool();
        await ensurePgJobsAndQBankSchema(pool);
        // Foreign keys cascade only after a tenant-scoped parent delete succeeds.
        const result = await pool.query('DELETE FROM jobs WHERE id = $1 AND org_id = $2', [
          jobId,
          orgId,
        ]);
        return result.rowCount === 1;
      } catch (err) {
        console.warn('⚠️ Postgres job delete notice:', err.message);
        return false;
      }
    })(),
    4500,
    false,
  );
}

export async function hydrateOrgJobsFromPostgres(orgId) {
  if (!isPostgresConfigured() || !orgId) return 0;
  return withTimeout(
    (async () => {
      try {
        const pool = getPostgresPool();
        await ensurePgJobsAndQBankSchema(pool);
        const res = await pool.query(
          'SELECT * FROM jobs WHERE org_id = $1 ORDER BY created_at DESC',
          [orgId],
        );
        if (!res.rows || res.rows.length === 0) return 0;
        const upsert = db.prepare(`
        INSERT INTO jobs (
          id, org_id, title, jd_text, skills, qualifications, level, max_minutes, max_questions,
          interview_type, question_mode, custom_questions, terminal_required, word_editor_required, resume_required,
          purpose, experience_required, assessment_rules, leetcode_problem, compiler_languages, category,
          show_timer, auto_submit_timer, dsa_time_limit_ms, dsa_memory_limit_mb, dsa_question_mode,
          dsa_questions_count, dsa_blind_mode, selected_threshold, borderline_threshold, results_config
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          jd_text = excluded.jd_text,
          skills = excluded.skills,
          qualifications = excluded.qualifications,
          level = excluded.level,
          max_minutes = excluded.max_minutes,
          max_questions = excluded.max_questions,
          interview_type = excluded.interview_type,
          question_mode = excluded.question_mode,
          custom_questions = excluded.custom_questions,
          terminal_required = excluded.terminal_required,
          word_editor_required = excluded.word_editor_required,
          resume_required = excluded.resume_required,
          purpose = excluded.purpose,
          experience_required = excluded.experience_required,
          assessment_rules = excluded.assessment_rules,
          leetcode_problem = excluded.leetcode_problem,
          compiler_languages = excluded.compiler_languages,
          category = excluded.category,
          show_timer = excluded.show_timer,
          auto_submit_timer = excluded.auto_submit_timer,
          dsa_time_limit_ms = excluded.dsa_time_limit_ms,
          dsa_memory_limit_mb = excluded.dsa_memory_limit_mb,
          dsa_question_mode = excluded.dsa_question_mode,
          dsa_questions_count = excluded.dsa_questions_count,
          dsa_blind_mode = excluded.dsa_blind_mode,
          selected_threshold = excluded.selected_threshold,
          borderline_threshold = excluded.borderline_threshold,
          results_config = excluded.results_config
      `);
        db.transaction(() => {
          for (const j of res.rows) {
            upsert.run(
              j.id,
              j.org_id,
              j.title,
              j.jd_text || '',
              j.skills || '',
              j.qualifications || '',
              j.level || 'junior',
              j.max_minutes ?? 15,
              j.max_questions ?? 6,
              j.interview_type || 'technical',
              j.question_mode || 'ai_adaptive',
              safeJsonStr(j.custom_questions) || '',
              j.terminal_required ? 1 : 0,
              j.word_editor_required ? 1 : 0,
              j.resume_required ? 1 : 0,
              j.purpose || 'job',
              j.experience_required || '0-2 Yrs',
              safeJsonStr(j.assessment_rules) || '',
              j.leetcode_problem || '',
              j.compiler_languages || 'javascript,python,sql',
              j.category || 'Software & Tech',
              j.show_timer ?? 1,
              j.auto_submit_timer ?? 1,
              j.dsa_time_limit_ms ?? 2000,
              j.dsa_memory_limit_mb ?? 256,
              j.dsa_question_mode || 'solve',
              j.dsa_questions_count ?? 1,
              j.dsa_blind_mode ?? 1,
              j.selected_threshold ?? 70,
              j.borderline_threshold ?? 50,
              j.results_config || null,
            );
          }
        })();
        return res.rows.length;
      } catch (err) {
        console.warn('⚠️ Postgres jobs hydration notice:', err.message);
        return 0;
      }
    })(),
    4000,
    0,
  );
}
