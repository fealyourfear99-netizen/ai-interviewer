import { adminStore } from '../db/adminStore.js';
import { isPostgresConfigured } from '../db/database.js';
import crypto from 'crypto';
import { db } from '../db/database.js';
import { verifyToken } from '../auth/auth.js';

// Helper: Rehydrate an interview session from a signed JWT token
function hydrateInterviewFromToken(decoded, rawToken) {
  try {
    const orgId = decoded.orgId || 'org_default';
    db.prepare(
      `
      INSERT OR IGNORE INTO organizations (id, name, plan, included_interviews)
      VALUES (?, 'Technical Hiring Team', 'free_trial', 10)
    `,
    ).run(orgId);

    db.prepare(
      `
      INSERT OR IGNORE INTO jobs (
        id, org_id, title, jd_text, skills, qualifications, level, max_minutes, max_questions,
        interview_type, question_mode, custom_questions, leetcode_problem, category, show_timer, auto_submit_timer
      ) VALUES (?, ?, ?, 'Technical Assessment', ?, 'Degree in CS or equivalent experience', 'junior', ?, ?, ?, ?, ?, ?, ?, 1, 1)
    `,
    ).run(
      decoded.jobId,
      orgId,
      decoded.jobTitle || 'Technical Assessment',
      decoded.skills || 'Core Skills',
      decoded.max_minutes || 15,
      decoded.max_questions || 6,
      decoded.interview_type || 'technical',
      decoded.question_mode || (decoded.custom_questions ? 'custom_questions' : 'ai_adaptive'),
      decoded.custom_questions || '',
      decoded.leetcode_problem || '',
      decoded.category || 'Software & Tech',
    );

    db.prepare(
      `
      INSERT OR IGNORE INTO candidates (id, org_id, name, email, phone, source)
      VALUES (?, ?, ?, ?, ?, 'token_hydrate')
    `,
    ).run(
      decoded.candidateId,
      orgId,
      decoded.candidateName || 'Candidate',
      decoded.candidateEmail || 'candidate@applicant.local',
      decoded.phone || null,
    );

    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    db.prepare(
      `
      INSERT OR IGNORE INTO interviews (id, job_id, candidate_id, token_hash, state, link_timer_minutes, expires_at, dispatch_status)
      VALUES (?, ?, ?, ?, 'created', ?, ?, 'dispatched')
    `,
    ).run(
      decoded.interviewId,
      decoded.jobId,
      decoded.candidateId,
      tokenHash,
      decoded.timerMins || 10080,
      expiresAt,
    );

    return db
      .prepare(
        `
      SELECT
        i.id, i.state, i.expires_at, i.link_timer_minutes,
        j.id as job_id, j.title as job_title, j.skills, j.qualifications, j.level, j.max_minutes, j.max_questions,
        j.show_timer, j.auto_submit_timer,
        j.interview_type, j.question_mode, j.terminal_required, j.word_editor_required, j.resume_required,
        j.purpose, j.experience_required, j.assessment_rules, j.leetcode_problem, j.compiler_languages,
        j.dsa_time_limit_ms, j.dsa_memory_limit_mb, j.dsa_question_mode, j.dsa_questions_count, j.dsa_blind_mode,
        j.org_id, c.id as candidate_id, c.name as candidate_name, c.email as candidate_email, c.resume_text,
        o.name as company_name
      FROM interviews i
      JOIN jobs j ON i.job_id = j.id
      JOIN candidates c ON i.candidate_id = c.id AND c.org_id = j.org_id AND c.deleted_at IS NULL
      LEFT JOIN organizations o ON j.org_id = o.id
      WHERE i.id = ? AND i.token_hash = ? AND j.org_id = ?
    `,
      )
      .get(decoded.interviewId, tokenHash, orgId);
  } catch (e) {
    console.error('Failed to hydrate interview from token:', e.message);
    return null;
  }
}

// Universal Helper: Always find or automatically rehydrate interview from rawToken across any Vercel container
export function getOrHydrateInterview(rawToken) {
  if (!rawToken) return null;
  if (typeof rawToken === 'string' && rawToken.split('.').length === 3 && !verifyToken(rawToken))
    return null;
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

  let interview = db.prepare(roomSql(false)).get(tokenHash);

  if (!interview) {
    try {
      const decoded = verifyToken(rawToken);
      if (decoded && decoded.type === 'interview_invite' && decoded.interviewId) {
        interview = hydrateInterviewFromToken(decoded, rawToken);
      }
    } catch (e) {
      console.warn('getOrHydrateInterview verify error:', e.message);
    }
  }

  return interview;
}

// The read path also serves invitations while the draft migration rolls out.
// PostgreSQL's row JSON omits a missing column. Draft writes still require D3.
const roomSql = (postgres) => `
    SELECT
      i.id, i.state, i.started_at, i.expires_at, i.link_timer_minutes,
      i.disqualified_reason, i.proctor_warnings,
      ${postgres ? "COALESCE((to_jsonb(i)->>'draft_version')::integer,0)" : 'i.draft_version'} AS draft_version,
      i.code_draft, i.code_lang, i.code_history,
      j.id as job_id, j.title as job_title, j.skills, j.qualifications, j.level, j.max_minutes, j.max_questions,
      j.show_timer, j.auto_submit_timer,
      j.interview_type, j.question_mode, j.terminal_required, j.word_editor_required, j.resume_required,
      j.purpose, j.experience_required, j.assessment_rules, j.leetcode_problem, j.compiler_languages,
      j.dsa_time_limit_ms, j.dsa_memory_limit_mb, j.dsa_question_mode, j.dsa_questions_count, j.dsa_blind_mode,
      j.org_id, c.id as candidate_id, c.name as candidate_name, c.email as candidate_email, c.resume_text,
      o.name as company_name
    FROM interviews i
    JOIN jobs j ON i.job_id = j.id
    JOIN candidates c ON i.candidate_id = c.id AND c.org_id = j.org_id AND c.deleted_at IS NULL
    LEFT JOIN organizations o ON j.org_id = o.id
    WHERE i.token_hash = ?
  `;

// Read the persisted invitation and actual job settings before considering
// any local fallback. A signed invitation is not a session checkpoint.
export async function roomDetails(token) {
  if (!isPostgresConfigured()) return getOrHydrateInterview(token);
  if (!token || (token.split('.').length === 3 && !verifyToken(token))) return null;
  return adminStore.get(roomSql(true), crypto.createHash('sha256').update(token).digest('hex'));
}
