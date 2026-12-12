import { db, isPostgresConfigured } from '../db/database.js';
import { getPostgresPool } from '../db/postgres.js';

let syncInterval = null;
let isSyncing = false;

async function withTimeout(promise, ms, fallbackValue) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(fallbackValue), ms);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Persist an organization and user directly to Supabase PostgreSQL so signups and
 * OAuth sessions remain durable across Vercel serverless cold starts.
 */
export async function persistOrgAndUserToPostgres(org, user) {
  if (!isPostgresConfigured()) return false;
  return withTimeout((async () => {
  try {
    const pool = getPostgresPool();
    if (org?.id) {
      await pool.query(`
        INSERT INTO organizations (id, name, website, industry, company_size, country, plan, included_interviews)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (id) DO NOTHING
      `, [
        org.id,
        org.name || 'My Organization',
        org.website || null,
        org.industry || null,
        org.company_size || null,
        org.country || null,
        org.plan || 'free_trial',
        org.included_interviews ?? 10
      ]);
    }
    if (user?.id && user?.email) {
      await pool.query(`
        INSERT INTO users (id, org_id, full_name, phone, job_title, email, password_hash, role, org_role, is_verified, approval_status, last_login_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, CURRENT_TIMESTAMP)
        ON CONFLICT (email) DO UPDATE SET
          full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), users.full_name),
          phone = COALESCE(NULLIF(EXCLUDED.phone, ''), users.phone),
          job_title = COALESCE(NULLIF(EXCLUDED.job_title, ''), users.job_title),
          password_hash = CASE
            WHEN EXCLUDED.password_hash IS NOT NULL AND EXCLUDED.password_hash <> '' AND EXCLUDED.password_hash <> 'supabase_managed_auth'
            THEN EXCLUDED.password_hash
            ELSE users.password_hash
          END,
          is_verified = GREATEST(users.is_verified, EXCLUDED.is_verified),
          approval_status = COALESCE(EXCLUDED.approval_status, users.approval_status),
          last_login_at = CURRENT_TIMESTAMP
      `, [
        user.id,
        user.org_id || org?.id || 'org_default',
        user.full_name || user.fullName || 'Hiring Manager',
        user.phone || null,
        user.job_title || user.jobTitle || 'Recruiter',
        user.email.toLowerCase().trim(),
        user.password_hash || 'supabase_managed_auth',
        user.role || 'owner',
        user.org_role || user.role || 'owner',
        user.is_verified ? 1 : 0,
        user.approval_status || 'approved'
      ]);
    }
    return true;
  } catch (err) {
    console.warn('⚠️ Postgres user/org persistence notice:', err.message);
    return false;
  }
  })(), 4000, false);
}

/**
 * Hydrate a user & their organization from Supabase PostgreSQL into local SQLite on demand
 * (critical for Vercel cold starts where /tmp SQLite begins empty).
 */
export async function hydrateUserFromPostgres({ email = null, id = null } = {}) {
  if (!isPostgresConfigured() || (!email && !id)) return null;
  return withTimeout((async () => {
  try {
    const pool = getPostgresPool();
    const res = email
      ? await pool.query('SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1', [email.trim()])
      : await pool.query('SELECT * FROM users WHERE id = $1 LIMIT 1', [id]);
    const pgUser = res.rows[0];
    if (!pgUser) return null;

    const orgRes = await pool.query('SELECT * FROM organizations WHERE id = $1 LIMIT 1', [pgUser.org_id]);
    const pgOrg = orgRes.rows[0] || {
      id: pgUser.org_id,
      name: 'My Organization',
      plan: 'free_trial',
      included_interviews: 10
    };

    db.transaction(() => {
      db.prepare(`
        INSERT INTO organizations (id, name, website, industry, company_size, country, plan, included_interviews, discovery_source)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          website = excluded.website,
          industry = excluded.industry,
          company_size = excluded.company_size,
          country = excluded.country,
          discovery_source = excluded.discovery_source,
          plan = excluded.plan,
          included_interviews = excluded.included_interviews
      `).run(
        pgOrg.id,
        pgOrg.name || 'My Organization',
        pgOrg.website || null,
        pgOrg.industry || null,
        pgOrg.company_size || null,
        pgOrg.country || null,
        pgOrg.plan || 'free_trial',
        pgOrg.included_interviews ?? 10,
        pgOrg.discovery_source || null
      );

      const existingByEmail = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(pgUser.email);
      if (existingByEmail && existingByEmail.id !== pgUser.id) {
        db.prepare(`
          UPDATE users SET
            org_id = ?,
            full_name = ?,
            phone = ?,
            job_title = ?,
            password_hash = ?,
            role = ?,
            org_role = ?,
            is_verified = ?,
            approval_status = ?,
            last_login_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(
          pgOrg.id,
          pgUser.full_name || 'Hiring Manager',
          pgUser.phone || '',
          pgUser.job_title || 'Recruiter',
          pgUser.password_hash || 'supabase_managed_auth',
          pgUser.role || 'owner',
          pgUser.org_role || pgUser.role || 'owner',
          pgUser.is_verified ? 1 : 0,
          pgUser.approval_status || 'approved',
          existingByEmail.id
        );
      } else {
        db.prepare(`
          INSERT INTO users (id, org_id, full_name, phone, job_title, email, password_hash, role, org_role, is_verified, verification_code, approval_status, last_login_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(id) DO UPDATE SET
            org_id = excluded.org_id,
            org_role = excluded.org_role,
            role = excluded.role,
            password_hash = excluded.password_hash,
            is_verified = excluded.is_verified,
            approval_status = excluded.approval_status
        `).run(
          pgUser.id,
          pgOrg.id,
          pgUser.full_name || 'Hiring Manager',
          pgUser.phone || '',
          pgUser.job_title || 'Recruiter',
          pgUser.email.toLowerCase().trim(),
          pgUser.password_hash || 'supabase_managed_auth',
          pgUser.role || 'owner',
          pgUser.org_role || pgUser.role || 'owner',
          pgUser.is_verified ? 1 : 0,
          pgUser.verification_code || null,
          pgUser.approval_status || 'approved'
        );
      }
    })();

    return db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get(pgUser.email);
  } catch (err) {
    console.warn('⚠️ Postgres user hydration notice:', err.message);
    return null;
  }
  })(), 4000, null);
}

let pgJobsSchemaEnsured = false;
let jsonJobFields = new Set();

function jobFieldForPostgres(field, value) {
  // Older installations have plain text columns. The canonical schema uses JSONB.
  return jsonJobFields.has(field) ? JSON.stringify(safeJson(value)) : value || '';
}

function sqliteTimestamp(value) {
  return value instanceof Date ? value.toISOString() : value ?? null;
}
async function ensurePgJobsAndQBankSchema(pool) {
  if (pgJobsSchemaEnsured) return;
  try {
    await pool.query(`
      ALTER TABLE jobs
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
    jsonJobFields = new Set(rows.map(row => row.column_name));
    pgJobsSchemaEnsured = true;
  } catch (err) {
    console.warn('⚠️ Postgres jobs/qbank schema ensure notice:', err.message);
  }
}

export async function persistJobToPostgres(job) {
  if (!isPostgresConfigured() || !job?.id) return false;
  return withTimeout((async () => {
    try {
      const pool = getPostgresPool();
      await ensurePgJobsAndQBankSchema(pool);
      if (job.org_id) {
        await pool.query(
          `INSERT INTO organizations (id, name, plan, included_interviews) VALUES ($1, 'My Organization', 'free_trial', 10) ON CONFLICT (id) DO NOTHING`,
          [job.org_id]
        );
      }
      await pool.query(`
        INSERT INTO jobs (
          id, org_id, title, jd_text, skills, qualifications, level, max_minutes, max_questions,
          interview_type, question_mode, custom_questions, terminal_required, word_editor_required, resume_required,
          purpose, experience_required, assessment_rules, leetcode_problem, compiler_languages, category,
          show_timer, auto_submit_timer, dsa_time_limit_ms, dsa_memory_limit_mb, dsa_question_mode,
          dsa_questions_count, dsa_blind_mode, selected_threshold, borderline_threshold, results_config
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9,
          $10, $11, $12, $13, $14, $15,
          $16, $17, $18, $19, $20, $21,
          $22, $23, $24, $25, $26,
          $27, $28, $29, $30, $31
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
      `, [
        job.id, job.org_id, job.title, job.jd_text || '', job.skills || '', job.qualifications || '',
        job.level || 'junior', job.max_minutes ?? 15, job.max_questions ?? 6,
        job.interview_type || 'technical', job.question_mode || 'ai_adaptive', jobFieldForPostgres('custom_questions', job.custom_questions),
        job.terminal_required ? 1 : 0, job.word_editor_required ? 1 : 0, job.resume_required ? 1 : 0,
        job.purpose || 'job', job.experience_required || '0-2 Yrs', jobFieldForPostgres('assessment_rules', job.assessment_rules),
        job.leetcode_problem || '', job.compiler_languages || 'javascript,python,sql',
        job.category || 'Software & Tech', job.show_timer ?? 1, job.auto_submit_timer ?? 1,
        job.dsa_time_limit_ms ?? 2000, job.dsa_memory_limit_mb ?? 256, job.dsa_question_mode || 'solve',
        job.dsa_questions_count ?? 1, job.dsa_blind_mode ?? 1,
        job.selected_threshold ?? 70, job.borderline_threshold ?? 50, job.results_config || null
      ]);
      return true;
    } catch (err) {
      console.warn('⚠️ Postgres job persist notice:', err.message);
      return false;
    }
  })(), 4000, false);
}

export async function deleteJobFromPostgres(jobId, orgId) {
  if (!isPostgresConfigured() || !jobId) return false;
  return withTimeout((async () => {
    try {
      const pool = getPostgresPool();
      await ensurePgJobsAndQBankSchema(pool);
      const childQueries = [
        'DELETE FROM turns WHERE interview_id IN (SELECT id FROM interviews WHERE job_id = $1)',
        'DELETE FROM reports WHERE interview_id IN (SELECT id FROM interviews WHERE job_id = $1)',
        'DELETE FROM proctor_snapshots WHERE interview_id IN (SELECT id FROM interviews WHERE job_id = $1)',
        'DELETE FROM report_shares WHERE interview_id IN (SELECT id FROM interviews WHERE job_id = $1)',
        'DELETE FROM interviews WHERE job_id = $1'
      ];
      for (const q of childQueries) {
        try { await pool.query(q, [jobId]); } catch (_) {}
      }
      await pool.query('DELETE FROM jobs WHERE id = $1 AND org_id = $2', [jobId, orgId]);
      return true;
    } catch (err) {
      console.warn('⚠️ Postgres job delete notice:', err.message);
      return false;
    }
  })(), 4500, false);
}

export async function hydrateOrgJobsFromPostgres(orgId) {
  if (!isPostgresConfigured() || !orgId) return 0;
  return withTimeout((async () => {
    try {
      const pool = getPostgresPool();
      await ensurePgJobsAndQBankSchema(pool);
      const res = await pool.query('SELECT * FROM jobs WHERE org_id = $1 ORDER BY created_at DESC', [orgId]);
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
            j.id, j.org_id, j.title, j.jd_text || '', j.skills || '', j.qualifications || '',
            j.level || 'junior', j.max_minutes ?? 15, j.max_questions ?? 6,
            j.interview_type || 'technical', j.question_mode || 'ai_adaptive', safeJsonStr(j.custom_questions) || '',
            j.terminal_required ? 1 : 0, j.word_editor_required ? 1 : 0, j.resume_required ? 1 : 0,
            j.purpose || 'job', j.experience_required || '0-2 Yrs', safeJsonStr(j.assessment_rules) || '',
            j.leetcode_problem || '', j.compiler_languages || 'javascript,python,sql',
            j.category || 'Software & Tech', j.show_timer ?? 1, j.auto_submit_timer ?? 1,
            j.dsa_time_limit_ms ?? 2000, j.dsa_memory_limit_mb ?? 256, j.dsa_question_mode || 'solve',
            j.dsa_questions_count ?? 1, j.dsa_blind_mode ?? 1,
            j.selected_threshold ?? 70, j.borderline_threshold ?? 50, j.results_config || null
          );
        }
      })();
      return res.rows.length;
    } catch (err) {
      console.warn('⚠️ Postgres jobs hydration notice:', err.message);
      return 0;
    }
  })(), 4000, 0);
}

export async function persistCustomQuestionToPostgres(q) {
  if (!isPostgresConfigured() || !q?.id) return false;
  return withTimeout((async () => {
    try {
      const pool = getPostgresPool();
      await ensurePgJobsAndQBankSchema(pool);
      await pool.query(`
        INSERT INTO org_question_bank (id, org_id, question, skill, category, difficulty, expected_answer, company_tag)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (id) DO UPDATE SET
          question = EXCLUDED.question,
          skill = EXCLUDED.skill,
          category = EXCLUDED.category,
          difficulty = EXCLUDED.difficulty,
          expected_answer = EXCLUDED.expected_answer,
          company_tag = EXCLUDED.company_tag
      `, [q.id, q.org_id, q.question, q.skill || '', q.category || '', q.difficulty || 'Medium', q.expected_answer || '', q.company_tag || '']);
      return true;
    } catch (err) {
      console.warn('⚠️ Postgres custom question persist notice:', err.message);
      return false;
    }
  })(), 3500, false);
}

export async function deleteCustomQuestionFromPostgres(id, orgId) {
  if (!isPostgresConfigured() || !id) return false;
  return withTimeout((async () => {
    try {
      const pool = getPostgresPool();
      await ensurePgJobsAndQBankSchema(pool);
      await pool.query('DELETE FROM org_question_bank WHERE id = $1 AND org_id = $2', [id, orgId]);
      return true;
    } catch (err) {
      console.warn('⚠️ Postgres custom question delete notice:', err.message);
      return false;
    }
  })(), 3500, false);
}

export async function hydrateOrgCustomQuestionsFromPostgres(orgId) {
  if (!isPostgresConfigured() || !orgId) return 0;
  return withTimeout((async () => {
    try {
      const pool = getPostgresPool();
      await ensurePgJobsAndQBankSchema(pool);
      const res = await pool.query('SELECT * FROM org_question_bank WHERE org_id = $1 ORDER BY created_at DESC', [orgId]);
      if (!res.rows || res.rows.length === 0) return 0;
      const upsert = db.prepare(`
        INSERT INTO org_question_bank (id, org_id, question, skill, category, difficulty, expected_answer, company_tag)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          question = excluded.question,
          skill = excluded.skill,
          category = excluded.category,
          difficulty = excluded.difficulty,
          expected_answer = excluded.expected_answer,
          company_tag = excluded.company_tag
      `);
      db.transaction(() => {
        for (const q of res.rows) {
          upsert.run(q.id, q.org_id, q.question, q.skill || '', q.category || '', q.difficulty || 'Medium', q.expected_answer || '', q.company_tag || '');
        }
      })();
      return res.rows.length;
    } catch (err) {
      console.warn('⚠️ Postgres custom questions hydration notice:', err.message);
      return 0;
    }
  })(), 3500, 0);
}

/**
 * Pulls admin changes from Supabase PostgreSQL into SQLite.
 * This allows you to manage the entire backend from the Supabase Dashboard:
 *  - Approving / rejecting recruiters (users.approval_status)
 *  - Upgrading / changing interview credits (organizations.included_interviews, plan)
 *  - Changing platform settings (platform_settings)
 *  - Adding / updating job roles (jobs)
 */
export async function pullFromSupabase() {
  if (!process.env.DATABASE_URL) return;
  const pool = getPostgresPool();

  try {
    // 1. Pull user approval statuses, roles & verifications
    const pgUsers = await pool.query(
      'SELECT id, full_name, email, role, is_verified, approval_status FROM users'
    );
    const updateUserStmt = db.prepare(`
      UPDATE users SET 
        role = COALESCE(?, role),
        is_verified = COALESCE(?, is_verified),
        approval_status = COALESCE(?, approval_status)
      WHERE id = ?
    `);
    db.transaction(() => {
      for (const u of pgUsers.rows) {
        updateUserStmt.run(u.role, u.is_verified, u.approval_status, u.id);
      }
    })();

    // 2. Pull organization plans and interview credits
    const pgOrgs = await pool.query(
      'SELECT id, name, plan, included_interviews FROM organizations'
    );
    const updateOrgStmt = db.prepare(`
      UPDATE organizations SET 
        plan = COALESCE(?, plan),
        included_interviews = COALESCE(?, included_interviews)
      WHERE id = ?
    `);
    db.transaction(() => {
      for (const o of pgOrgs.rows) {
        updateOrgStmt.run(o.plan, o.included_interviews, o.id);
      }
    })();

    // 3. Pull platform settings overrides
    const pgSettings = await pool.query('SELECT key, value FROM platform_settings');
    const updateSettingStmt = db.prepare(`
      INSERT INTO platform_settings (key, value, updated_at)
      VALUES (?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(key) DO UPDATE SET
        value = EXCLUDED.value,
        updated_at = CURRENT_TIMESTAMP
    `);
    db.transaction(() => {
      for (const s of pgSettings.rows) {
        updateSettingStmt.run(s.key, s.value);
      }
    })();

    // 4. Pull custom jobs
    const pgJobs = await pool.query('SELECT id, org_id, title, jd_text, skills, level, max_minutes, max_questions, category, selected_threshold, borderline_threshold FROM jobs');
    const updateJobStmt = db.prepare(`
      INSERT INTO jobs (id, org_id, title, jd_text, skills, level, max_minutes, max_questions, category, selected_threshold, borderline_threshold)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title = COALESCE(excluded.title, jobs.title),
        skills = COALESCE(excluded.skills, jobs.skills),
        level = COALESCE(excluded.level, jobs.level),
        max_minutes = COALESCE(excluded.max_minutes, jobs.max_minutes),
        max_questions = COALESCE(excluded.max_questions, jobs.max_questions),
        category = COALESCE(excluded.category, jobs.category),
        selected_threshold = COALESCE(excluded.selected_threshold, jobs.selected_threshold),
        borderline_threshold = COALESCE(excluded.borderline_threshold, jobs.borderline_threshold)
    `);
    db.transaction(() => {
      for (const j of pgJobs.rows) {
        updateJobStmt.run(
          j.id, j.org_id || 'org_default', j.title || 'Technical Role', j.jd_text || '',
          j.skills || '', j.level || 'junior', j.max_minutes || 15, j.max_questions || 6,
          j.category || 'Software & Tech', j.selected_threshold || 70, j.borderline_threshold || 50
        );
      }
    })();

    // 5. Pull candidates
    const pgCandidates = await pool.query(
      'SELECT id, org_id, name, email, phone, source, resume_text, created_at FROM candidates'
    );
    const updateCandStmt = db.prepare(`
      INSERT INTO candidates (id, org_id, name, email, phone, source, resume_text, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = COALESCE(excluded.name, candidates.name),
        email = COALESCE(excluded.email, candidates.email),
        phone = COALESCE(excluded.phone, candidates.phone),
        resume_text = COALESCE(excluded.resume_text, candidates.resume_text)
    `);
    db.transaction(() => {
      for (const c of pgCandidates.rows) {
        updateCandStmt.run(
          c.id, c.org_id || 'org_default', c.name || 'Candidate', c.email || '',
          c.phone || null, c.source || 'direct', c.resume_text || '',
          sqliteTimestamp(c.created_at) || new Date().toISOString()
        );
      }
    })();

    // 6. Pull interviews
    const pgInterviews = await pool.query(
      `SELECT id, job_id, candidate_id, token_hash, state, started_at, ended_at, expires_at,
              link_timer_minutes, show_timer, auto_submit_timer, proctor_warnings, disqualified_reason,
              proctor_logs, dispatch_status, dispatch_channel, source, dsa_result, code_draft, code_lang, code_history
       FROM interviews`
    );
    const updateIvStmt = db.prepare(`
      INSERT INTO interviews (
        id, job_id, candidate_id, token_hash, state, started_at, ended_at, expires_at,
        link_timer_minutes, show_timer, auto_submit_timer, proctor_warnings, disqualified_reason,
        proctor_logs, dispatch_status, dispatch_channel, source, dsa_result, code_draft, code_lang, code_history
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        state = COALESCE(excluded.state, interviews.state),
        started_at = COALESCE(excluded.started_at, interviews.started_at),
        ended_at = COALESCE(excluded.ended_at, interviews.ended_at),
        expires_at = COALESCE(excluded.expires_at, interviews.expires_at),
        proctor_warnings = COALESCE(excluded.proctor_warnings, interviews.proctor_warnings),
        disqualified_reason = COALESCE(excluded.disqualified_reason, interviews.disqualified_reason),
        proctor_logs = COALESCE(excluded.proctor_logs, interviews.proctor_logs),
        dsa_result = COALESCE(excluded.dsa_result, interviews.dsa_result),
        code_draft = COALESCE(excluded.code_draft, interviews.code_draft),
        code_lang = COALESCE(excluded.code_lang, interviews.code_lang),
        code_history = COALESCE(excluded.code_history, interviews.code_history)
    `);
    db.transaction(() => {
      for (const i of pgInterviews.rows) {
        updateIvStmt.run(
          i.id, i.job_id, i.candidate_id, i.token_hash || '', i.state || 'created',
          i.started_at, i.ended_at, i.expires_at,
          i.link_timer_minutes || 60, i.show_timer ?? 1, i.auto_submit_timer ?? 1,
          i.proctor_warnings || 0, i.disqualified_reason,
          typeof i.proctor_logs === 'object' ? JSON.stringify(i.proctor_logs) : i.proctor_logs,
          i.dispatch_status || 'created', i.dispatch_channel || 'link',
          i.source || 'direct',
          typeof i.dsa_result === 'object' ? JSON.stringify(i.dsa_result) : i.dsa_result,
          i.code_draft, i.code_lang,
          typeof i.code_history === 'object' ? JSON.stringify(i.code_history) : i.code_history
        );
      }
    })();

    // 7. Pull reports
    const pgReports = await pool.query(
      'SELECT id, interview_id, json, model, reviewed_by, reviewer_note, manual_decision, created_at FROM reports'
    );
    const updateRepStmt = db.prepare(`
      INSERT INTO reports (id, interview_id, json, model, reviewed_by, reviewer_note, manual_decision, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        json = COALESCE(excluded.json, reports.json),
        model = COALESCE(excluded.model, reports.model),
        reviewed_by = COALESCE(excluded.reviewed_by, reports.reviewed_by),
        reviewer_note = COALESCE(excluded.reviewer_note, reports.reviewer_note),
        manual_decision = COALESCE(excluded.manual_decision, reports.manual_decision)
    `);
    db.transaction(() => {
      for (const r of pgReports.rows) {
        updateRepStmt.run(
          r.id, r.interview_id,
          typeof r.json === 'object' ? JSON.stringify(r.json) : r.json,
          r.model || 'gemini-2.5-flash',
          r.reviewed_by, r.reviewer_note, r.manual_decision,
          sqliteTimestamp(r.created_at) || new Date().toISOString()
        );
      }
    })();

    // 8. Pull turns
    const pgTurns = await pool.query(
      'SELECT interview_id, idx, role, text, skill, created_at FROM turns'
    );
    const updateTurnStmt = db.prepare(`
      INSERT OR IGNORE INTO turns (interview_id, idx, role, text, skill, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    db.transaction(() => {
      for (const t of pgTurns.rows) {
        updateTurnStmt.run(t.interview_id, t.idx, t.role, t.text, t.skill, t.created_at);
      }
    })();

    return {
      success: true,
      pulled: {
        users: pgUsers.rowCount,
        orgs: pgOrgs.rowCount,
        settings: pgSettings.rowCount,
        jobs: pgJobs.rowCount,
        candidates: pgCandidates.rowCount,
        interviews: pgInterviews.rowCount,
        reports: pgReports.rowCount
      }
    };
  } catch (err) {
    console.warn('⚠️ Supabase Pull Sync Notice:', err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Pushes new local backend records to Supabase PostgreSQL.
 * Ensures all candidates, interviews, reports, and activities are always live in Supabase.
 */
export async function pushToSupabase() {
  if (!process.env.DATABASE_URL) return;
  const pool = getPostgresPool();

  try {
    // 1. Push new candidates
    const sqliteCandidates = db.prepare('SELECT * FROM candidates').all();
    for (const c of sqliteCandidates) {
      await pool.query(`
        INSERT INTO candidates (id, org_id, name, email, phone, source, resume_text, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          email = EXCLUDED.email
        WHERE candidates.deleted_at IS NULL
      `, [c.id, c.org_id, c.name, c.email, c.phone, c.source || 'direct', c.resume_text, c.created_at]);
    }

    // 2. Push new interviews
    const sqliteInterviews = db.prepare('SELECT * FROM interviews').all();
    for (const i of sqliteInterviews) {
      // Ensure job exists
      await pool.query(
        'INSERT INTO jobs (id, org_id, title, jd_text, skills, qualifications) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (id) DO NOTHING',
        [i.job_id, 'org_default', 'Interview Role', 'Technical interview position description', 'General', 'Relevant experience']
      );
      // Ensure candidate exists
      await pool.query(
        'INSERT INTO candidates (id, org_id, name, email) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING',
        [i.candidate_id, 'org_default', 'Candidate', 'candidate@auto.internal']
      );
      await pool.query(`
        INSERT INTO interviews (
          id, job_id, candidate_id, token_hash, state, started_at, ended_at, expires_at,
          link_timer_minutes, show_timer, auto_submit_timer, proctor_warnings, disqualified_reason,
          proctor_logs, dispatch_status, dispatch_channel, source, dsa_result, code_draft, code_lang, code_history
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
        ON CONFLICT (id) DO UPDATE SET
          state = EXCLUDED.state,
          started_at = EXCLUDED.started_at,
          ended_at = EXCLUDED.ended_at,
          proctor_warnings = EXCLUDED.proctor_warnings,
          disqualified_reason = EXCLUDED.disqualified_reason
      `, [
        i.id, i.job_id, i.candidate_id, i.token_hash, i.state, i.started_at, i.ended_at, i.expires_at,
        i.link_timer_minutes, i.show_timer, i.auto_submit_timer, i.proctor_warnings, i.disqualified_reason,
        safeJson(i.proctor_logs), i.dispatch_status, i.dispatch_channel, i.source, safeJson(i.dsa_result),
        i.code_draft, i.code_lang, safeJson(i.code_history)
      ]);
    }

    // 3. Push new reports
    const sqliteReports = db.prepare('SELECT * FROM reports').all();
    for (const r of sqliteReports) {
      // Verify interview exists in Supabase
      const iv = await pool.query('SELECT id FROM interviews WHERE id = $1', [r.interview_id]);
      if (iv.rows.length === 0) continue;

      await pool.query(`
        INSERT INTO reports (id, interview_id, json, model, created_at)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (id) DO NOTHING
      `, [
        r.id, r.interview_id, safeJson(r.raw_json || r.json), r.model || 'gemini-2.5-flash', r.created_at
      ]);
    }

    return { success: true };
  } catch (err) {
    console.warn('⚠️ Supabase Push Sync Notice:', err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Runs a complete two-way sync between backend and Supabase
 */
export async function syncSupabase() {
  if (isSyncing) return;
  isSyncing = true;
  try {
    await pullFromSupabase();
    await pushToSupabase();
  } finally {
    isSyncing = false;
  }
}

/**
 * Starts continuous live sync every N milliseconds (default: 20 seconds)
 */
export function startSupabaseLiveSync(intervalMs = 20000) {
  if (!process.env.DATABASE_URL) return;
  console.log(`📡 Supabase Live Sync activated (polling changes every ${intervalMs / 1000}s)`);
  
  // Initial sync on boot
  syncSupabase().catch(err => console.warn('Initial Supabase sync error:', err.message));

  if (syncInterval) clearInterval(syncInterval);
  syncInterval = setInterval(() => {
    syncSupabase().catch(err => console.warn('Supabase sync tick error:', err.message));
  }, intervalMs);

  return syncInterval;
}

function safeJson(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'object') return val;
  try { return JSON.parse(val); } catch (_) { return val; }
}

function safeJsonStr(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'string') return val;
  try { return JSON.stringify(val); } catch (_) { return null; }
}

/**
 * Real-time persistence for a single candidate to Postgres.
 */
export async function persistCandidateToPostgres(candidate) {
  if (!isPostgresConfigured() || !candidate?.id) return false;
  return withTimeout((async () => {
    try {
      const pool = getPostgresPool();
      const orgId = candidate.org_id || 'org_default';
      await pool.query(
        `INSERT INTO organizations (id, name, plan, included_interviews)
         VALUES ($1, 'Technical Hiring Team', 'free_trial', 10)
         ON CONFLICT (id) DO NOTHING`,
        [orgId]
      );
      await pool.query(
        `INSERT INTO candidates (id, org_id, name, email, phone, source, resume_text, consent_at, consent_version, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10::timestamptz, NOW()))
         ON CONFLICT (id) DO UPDATE SET
           name = COALESCE(EXCLUDED.name, candidates.name),
           email = COALESCE(EXCLUDED.email, candidates.email),
           phone = COALESCE(EXCLUDED.phone, candidates.phone),
           resume_text = COALESCE(NULLIF(EXCLUDED.resume_text, ''), candidates.resume_text),
           consent_at = COALESCE(EXCLUDED.consent_at, candidates.consent_at),
           consent_version = COALESCE(EXCLUDED.consent_version, candidates.consent_version)
         WHERE candidates.deleted_at IS NULL`,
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
          candidate.created_at || null
        ]
      );
      return true;
    } catch (err) {
      console.warn('⚠️ Postgres candidate persist notice:', err.message);
      return false;
    }
  })(), 4000, false);
}

/**
 * Real-time persistence for an interview (including its job & candidate) to Postgres.
 */
export async function persistInterviewToPostgres(interviewId) {
  if (!isPostgresConfigured() || !interviewId) return false;
  return withTimeout((async () => {
    try {
      const iv = db.prepare('SELECT * FROM interviews WHERE id = ?').get(interviewId);
      if (!iv) return false;
      const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(iv.job_id);
      if (job) await persistJobToPostgres(job);
      const cand = db.prepare('SELECT * FROM candidates WHERE id = ?').get(iv.candidate_id);
      if (cand) await persistCandidateToPostgres(cand);

      const pool = getPostgresPool();
      await pool.query(
        `INSERT INTO interviews (
           id, job_id, candidate_id, token_hash, state, started_at, ended_at, expires_at,
           link_timer_minutes, show_timer, auto_submit_timer, proctor_warnings, disqualified_reason,
           proctor_logs, dispatch_status, dispatch_channel, source, dsa_result, code_draft, code_lang, code_history
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
         ON CONFLICT (id) DO UPDATE SET
           state = CASE WHEN interviews.state IN ('report_ready','disqualified') THEN interviews.state
             WHEN interviews.state='completed' AND EXCLUDED.state <> 'report_ready' THEN interviews.state
             WHEN interviews.state='in_progress' AND EXCLUDED.state='created' THEN interviews.state
             ELSE COALESCE(EXCLUDED.state, interviews.state) END,
           started_at = COALESCE(EXCLUDED.started_at, interviews.started_at),
           ended_at = COALESCE(EXCLUDED.ended_at, interviews.ended_at),
           expires_at = COALESCE(EXCLUDED.expires_at, interviews.expires_at),
           proctor_warnings = COALESCE(EXCLUDED.proctor_warnings, interviews.proctor_warnings),
           disqualified_reason = COALESCE(EXCLUDED.disqualified_reason, interviews.disqualified_reason),
           proctor_logs = COALESCE(EXCLUDED.proctor_logs, interviews.proctor_logs),
           dsa_result = COALESCE(EXCLUDED.dsa_result, interviews.dsa_result),
           code_draft = COALESCE(EXCLUDED.code_draft, interviews.code_draft),
           code_lang = COALESCE(EXCLUDED.code_lang, interviews.code_lang),
           code_history = COALESCE(EXCLUDED.code_history, interviews.code_history)`,
        [
          iv.id, iv.job_id, iv.candidate_id, iv.token_hash || '', iv.state || 'created',
          iv.started_at || null, iv.ended_at || null, iv.expires_at || null,
          iv.link_timer_minutes || 60, iv.show_timer ?? 1, iv.auto_submit_timer ?? 1,
          iv.proctor_warnings || 0, iv.disqualified_reason || null,
          safeJsonStr(iv.proctor_logs), iv.dispatch_status || 'created', iv.dispatch_channel || 'link',
          iv.source || 'direct', safeJsonStr(iv.dsa_result),
          iv.code_draft || null, iv.code_lang || 'javascript', safeJsonStr(iv.code_history)
        ]
      );
      return true;
    } catch (err) {
      console.warn('⚠️ Postgres interview persist notice:', err.message);
      return false;
    }
  })(), 4500, false);
}

/**
 * Real-time persistence for all turns of an interview to Postgres.
 */
export async function persistTurnsToPostgres(interviewId) {
  if (!isPostgresConfigured() || !interviewId) return false;
  return withTimeout((async () => {
    try {
      const turns = db.prepare('SELECT * FROM turns WHERE interview_id = ? ORDER BY idx ASC').all(interviewId);
      if (!turns.length) return true;
      const pool = getPostgresPool();
      for (const t of turns) {
        await pool.query(
          `INSERT INTO turns (id, interview_id, idx, role, text, skill, level, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8::timestamptz, NOW()))
           ON CONFLICT (id) DO NOTHING`,
          [t.id, t.interview_id, t.idx, t.role, t.text, t.skill || null, t.level || null, t.created_at || null]
        );
      }
      return true;
    } catch (err) {
      console.warn('⚠️ Postgres turns persist notice:', err.message);
      return false;
    }
  })(), 4500, false);
}

/**
 * Real-time persistence for an interview's report (+ interview & turns) to Postgres.
 */
export async function persistReportToPostgres(interviewId) {
  if (!isPostgresConfigured() || !interviewId) return false;
  return withTimeout((async () => {
    try {
      await persistInterviewToPostgres(interviewId);
      await persistTurnsToPostgres(interviewId);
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
          rep.id, rep.interview_id, safeJsonStr(rep.json) || '{}',
          rep.model || 'gemini-2.5-flash',
          rep.reviewed_by || null, rep.reviewer_note || null, rep.manual_decision || null,
          rep.created_at || null
        ]
      );
      return true;
    } catch (err) {
      console.warn('⚠️ Postgres report persist notice:', err.message);
      return false;
    }
  })(), 5000, false);
}

/**
 * Hydrate a single job by ID from Postgres into SQLite (used on public job links).
 */
export async function hydrateJobByIdFromPostgres(jobId) {
  if (!isPostgresConfigured() || !jobId) return false;
  return withTimeout((async () => {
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
  })(), 4000, false);
}

/**
 * Hydrate a single interview (+ job, candidate, turns, report) from Postgres by ID or raw token.
 */
export async function hydrateInterviewFromPostgres(rawTokenOrId) {
  if (!isPostgresConfigured() || !rawTokenOrId) return false;
  return withTimeout((async () => {
    try {
      const cryptoMod = await import('node:crypto');
      const tokenHash = cryptoMod.default.createHash('sha256').update(rawTokenOrId).digest('hex');
      const pool = getPostgresPool();
      const ivRes = await pool.query(
        'SELECT * FROM interviews WHERE id = $1 OR token_hash = $2 LIMIT 1',
        [rawTokenOrId, tokenHash]
      );
      if (!ivRes.rows || ivRes.rows.length === 0) return false;
      const iv = ivRes.rows[0];

      if (iv.job_id) await hydrateJobByIdFromPostgres(iv.job_id);

      const candRes = await pool.query('SELECT * FROM candidates WHERE id = $1 LIMIT 1', [iv.candidate_id]);
      if (candRes.rows.length > 0) {
        const c = candRes.rows[0];
        db.prepare(`INSERT OR IGNORE INTO organizations (id, name, plan, included_interviews) VALUES (?, 'Technical Hiring Team', 'free_trial', 10)`).run(c.org_id || 'org_default');
        db.prepare(`
          INSERT INTO candidates (id, org_id, name, email, phone, source, resume_text, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name = COALESCE(excluded.name, candidates.name),
            email = COALESCE(excluded.email, candidates.email),
            resume_text = COALESCE(NULLIF(excluded.resume_text, ''), candidates.resume_text)
        `).run(c.id, c.org_id || 'org_default', c.name || 'Candidate', c.email || '', c.phone || null, c.source || 'direct', c.resume_text || '', sqliteTimestamp(c.created_at) || new Date().toISOString());
      }

      db.prepare(`
        INSERT INTO interviews (
          id, job_id, candidate_id, token_hash, state, started_at, ended_at, expires_at,
          link_timer_minutes, show_timer, auto_submit_timer, proctor_warnings, disqualified_reason,
          proctor_logs, dispatch_status, dispatch_channel, source, dsa_result, code_draft, code_lang, code_history
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          state = COALESCE(excluded.state, interviews.state),
          started_at = COALESCE(excluded.started_at, interviews.started_at),
          ended_at = COALESCE(excluded.ended_at, interviews.ended_at),
          dsa_result = COALESCE(excluded.dsa_result, interviews.dsa_result),
          code_draft = COALESCE(excluded.code_draft, interviews.code_draft)
      `).run(
        iv.id, iv.job_id, iv.candidate_id, iv.token_hash || '', iv.state || 'created',
        sqliteTimestamp(iv.started_at), sqliteTimestamp(iv.ended_at), sqliteTimestamp(iv.expires_at),
        iv.link_timer_minutes || 60, iv.show_timer ?? 1, iv.auto_submit_timer ?? 1,
        iv.proctor_warnings || 0, iv.disqualified_reason,
        safeJsonStr(iv.proctor_logs), iv.dispatch_status || 'created', iv.dispatch_channel || 'link',
        iv.source || 'direct', safeJsonStr(iv.dsa_result), iv.code_draft, iv.code_lang || 'javascript', safeJsonStr(iv.code_history)
      );

      const turnsRes = await pool.query('SELECT * FROM turns WHERE interview_id = $1 ORDER BY idx ASC', [iv.id]);
      for (const t of turnsRes.rows) {
        db.prepare(`INSERT OR IGNORE INTO turns (id, interview_id, idx, role, text, skill, level, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
          .run(t.id, t.interview_id, t.idx, t.role, t.text, t.skill || null, t.level || null, sqliteTimestamp(t.created_at) || new Date().toISOString());
      }

      const repRes = await pool.query('SELECT * FROM reports WHERE interview_id = $1 LIMIT 1', [iv.id]);
      if (repRes.rows.length > 0) {
        const r = repRes.rows[0];
        db.prepare(`
          INSERT INTO reports (id, interview_id, json, model, reviewed_by, reviewer_note, manual_decision, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET json = COALESCE(excluded.json, reports.json)
        `).run(r.id, r.interview_id, safeJsonStr(r.json) || '{}', r.model || 'gemini-2.5-flash', r.reviewed_by, r.reviewer_note, r.manual_decision, sqliteTimestamp(r.created_at) || new Date().toISOString());
      }
      return true;
    } catch (err) {
      console.warn('⚠️ Postgres single-interview hydrate notice:', err.message);
      return false;
    }
  })(), 4500, false);
}

/**
 * Hydrate all jobs, candidates, interviews, turns, and reports for an org from Postgres.
 */
export async function hydrateOrgResponsesFromPostgres(orgId) {
  if (!isPostgresConfigured() || !orgId) return 0;
  return withTimeout((async () => {
    try {
      await hydrateOrgJobsFromPostgres(orgId);
      const pool = getPostgresPool();

      const candRes = await pool.query(
        `SELECT DISTINCT c.* FROM candidates c
         LEFT JOIN interviews i ON i.candidate_id = c.id
         LEFT JOIN jobs j ON i.job_id = j.id
         WHERE c.org_id = $1 OR j.org_id = $1`,
        [orgId]
      );
      db.transaction(() => {
        for (const c of candRes.rows) {
          db.prepare(`
            INSERT INTO candidates (id, org_id, name, email, phone, source, resume_text, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              name = COALESCE(excluded.name, candidates.name),
              email = COALESCE(excluded.email, candidates.email),
              resume_text = COALESCE(NULLIF(excluded.resume_text, ''), candidates.resume_text)
          `).run(c.id, c.org_id || orgId, c.name || 'Candidate', c.email || '', c.phone || null, c.source || 'direct', c.resume_text || '', sqliteTimestamp(c.created_at) || new Date().toISOString());
        }
      })();

      const ivRes = await pool.query(
        `SELECT DISTINCT i.* FROM interviews i
         LEFT JOIN jobs j ON i.job_id = j.id
         LEFT JOIN candidates c ON i.candidate_id = c.id
         WHERE j.org_id = $1 OR c.org_id = $1
         ORDER BY COALESCE(i.ended_at, i.started_at, i.expires_at) DESC NULLS LAST
         LIMIT 200`,
        [orgId]
      );
      if (ivRes.rows.length === 0) return 0;

      db.transaction(() => {
        for (const iv of ivRes.rows) {
          db.prepare(`
            INSERT INTO interviews (
              id, job_id, candidate_id, token_hash, state, started_at, ended_at, expires_at,
              link_timer_minutes, show_timer, auto_submit_timer, proctor_warnings, disqualified_reason,
              proctor_logs, dispatch_status, dispatch_channel, source, dsa_result, code_draft, code_lang, code_history
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              state = COALESCE(excluded.state, interviews.state),
              started_at = COALESCE(excluded.started_at, interviews.started_at),
              ended_at = COALESCE(excluded.ended_at, interviews.ended_at),
              dsa_result = COALESCE(excluded.dsa_result, interviews.dsa_result),
              code_draft = COALESCE(excluded.code_draft, interviews.code_draft)
          `).run(
            iv.id, iv.job_id, iv.candidate_id, iv.token_hash || '', iv.state || 'created',
            sqliteTimestamp(iv.started_at), sqliteTimestamp(iv.ended_at), sqliteTimestamp(iv.expires_at),
            iv.link_timer_minutes || 60, iv.show_timer ?? 1, iv.auto_submit_timer ?? 1,
            iv.proctor_warnings || 0, iv.disqualified_reason,
            safeJsonStr(iv.proctor_logs), iv.dispatch_status || 'created', iv.dispatch_channel || 'link',
            iv.source || 'direct', safeJsonStr(iv.dsa_result), iv.code_draft, iv.code_lang || 'javascript', safeJsonStr(iv.code_history)
          );
        }
      })();

      const ivIds = ivRes.rows.map(r => r.id);
      const repRes = await pool.query('SELECT * FROM reports WHERE interview_id = ANY($1)', [ivIds]);
      db.transaction(() => {
        for (const r of repRes.rows) {
          db.prepare(`
            INSERT INTO reports (id, interview_id, json, model, reviewed_by, reviewer_note, manual_decision, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              json = COALESCE(excluded.json, reports.json),
              reviewed_by = COALESCE(excluded.reviewed_by, reports.reviewed_by),
              reviewer_note = COALESCE(excluded.reviewer_note, reports.reviewer_note),
              manual_decision = COALESCE(excluded.manual_decision, reports.manual_decision)
          `).run(r.id, r.interview_id, safeJsonStr(r.json) || '{}', r.model || 'gemini-2.5-flash', r.reviewed_by, r.reviewer_note, r.manual_decision, sqliteTimestamp(r.created_at) || new Date().toISOString());
        }
      })();

      return ivRes.rows.length;
    } catch (err) {
      console.warn('⚠️ Postgres org responses hydrate notice:', err.message);
      return 0;
    }
  })(), 5000, false);
}
