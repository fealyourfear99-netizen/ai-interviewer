import { registerCompanyResearch } from './companyResearch.js';
import { prepareAdaptive } from '../interview/prepared.js';
import { getProviderForOrg, trackUsage } from '../interview/engine.js';
import { preparePlan } from './studio.js';
import { storeStudio, runSql, pool } from '../interview/studioStore.js';
import crypto from 'crypto';
import { db, isPostgresConfigured } from '../db/database.js';
import { requireAuth } from '../auth/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { draftRoleField } from '../ai/roleDraft.js';
import { logActivity } from '../services/platform/activityService.js';
import { persistJobToPostgres } from '../services/supabaseLiveSync.js';

export function registerJobsRoutes(app) {
  registerCompanyResearch(app);
  // --- Jobs Endpoints ---
  const draftLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 15,
    keyPrefix: 'role_draft',
    message: 'Please wait a minute before generating more drafts.',
  });
  app.post('/jobs/draft-field', requireAuth, draftLimiter, async (req, res) => {
    try {
      const draft = await draftRoleField(getProviderForOrg(req.user.org_id), req.body);
      res.set('Cache-Control', 'no-store').json({ draft });
    } catch (err) {
      res.locals.incidentCause = err;
      if (err.status === 400) return res.status(400).json({ error: err.message });
      res
        .status(503)
        .json({ error: 'AI drafting is unavailable. Try again or enter your own text.' });
    }
  });

  app.post('/jobs', requireAuth, async (req, res) => {
    try {
      if (req.body.question_mode === 'prompt_studio')
        return res.status(400).json({ error: 'Approve a prompt plan first.' });
      const studio = req.body.studioPlan ? await preparePlan(req) : null;
      const {
        title,
        jd_text,
        skills,
        qualifications,
        level = 'junior',
        max_minutes = 15,
        max_questions = 10,
        interview_type = 'technical',
        question_mode = 'ai_adaptive',
        custom_questions = '',
        terminal_required = 0,
        word_editor_required = 0,
        purpose = 'job',
        experience_required = '0-2 Yrs',
        assessment_rules = '',
        leetcode_problem = '',
        compiler_languages = 'javascript,python,sql',
        category = 'Software & Tech',
        show_timer = 1,
        auto_submit_timer = 1,
        dsa_time_limit_ms = 2000,
        dsa_memory_limit_mb = 256,
        dsa_question_mode = 'solve',
        dsa_questions_count = 1,
        dsa_blind_mode = 1,
      } = req.body;

      if (!title || !jd_text) {
        return res.status(400).json({ error: 'Title and Job Description (JD) text are required' });
      }

      // Safeguard: Ensure organization exists in organizations table
      if (req.user && req.user.org_id) {
        db.prepare(
          `
        INSERT OR IGNORE INTO organizations (id, name, plan, included_interviews)
        VALUES (?, 'My Organization', 'free_trial', 10)
      `,
        ).run(req.user.org_id);
      }

      // Auto-extract skills if none passed
      let skillList = skills;
      if (!skillList) {
        const detected = [];
        const keywords = [
          'Python',
          'Java',
          'C++',
          'SQL',
          'JavaScript',
          'TypeScript',
          'Git',
          'React',
          'Node.js',
          'Data Structures',
          'REST APIs',
        ];
        for (const kw of keywords) {
          const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          if (new RegExp(`(?:\\b|(?<=\\W))${escaped}(?:\\b|(?=\\W))`, 'i').test(jd_text)) {
            detected.push(kw);
          }
        }
        skillList = detected.length > 0 ? detected.join(', ') : 'C++, Java, Python, SQL';
      }

      const jobId = 'job_' + crypto.randomUUID();
      db.prepare(
        `
      INSERT INTO jobs (
        id, org_id, title, jd_text, skills, qualifications, level, max_minutes, max_questions,
        interview_type, question_mode, custom_questions, terminal_required, word_editor_required, resume_required,
        purpose, experience_required, assessment_rules, leetcode_problem, compiler_languages, category,
        show_timer, auto_submit_timer, dsa_time_limit_ms, dsa_memory_limit_mb, dsa_question_mode, dsa_questions_count, dsa_blind_mode
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      ).run(
        jobId,
        req.user.org_id,
        title.trim(),
        jd_text.trim(),
        skillList,
        qualifications
          ? qualifications.trim()
          : 'Bachelor degree in Engineering / CS or equivalent practical experience',
        level,
        parseInt(max_minutes, 10) || 15,
        parseInt(max_questions, 10) || 6,
        interview_type,
        question_mode,
        custom_questions ? custom_questions.trim() : '',
        terminal_required ? 1 : 0,
        word_editor_required ? 1 : 0,
        1,
        purpose,
        experience_required,
        assessment_rules ? assessment_rules.trim() : '',
        leetcode_problem ? String(leetcode_problem).trim() : '',
        compiler_languages,
        category || 'Software & Tech',
        show_timer ? 1 : 0,
        auto_submit_timer ? 1 : 0,
        Math.min(15000, Math.max(200, parseInt(dsa_time_limit_ms, 10) || 2000)),
        Math.min(1024, Math.max(16, parseInt(dsa_memory_limit_mb, 10) || 256)),
        dsa_question_mode === 'fix_bug' ? 'fix_bug' : 'solve',
        Math.min(20, Math.max(1, parseInt(dsa_questions_count, 10) || 1)),
        dsa_blind_mode === 0 || dsa_blind_mode === false ? 0 : 1,
      );

      const created = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId);
      if (isPostgresConfigured() && !(await persistJobToPostgres(created))) {
        return res.status(503).json({
          error: 'Could not confirm that the assessment was saved. Refresh before retrying.',
        });
      }

      if (!studio) await prepareAdaptive(created, getProviderForOrg, trackUsage);
      if (studio) {
        try {
          await storeStudio(jobId, jobId, studio, null);
        } catch (error) {
          await runSql(pool(), 'DELETE FROM jobs WHERE id=? AND org_id=? RETURNING id', [
            jobId,
            req.user.org_id,
          ]);
          db.prepare('DELETE FROM jobs WHERE id=? AND org_id=?').run(jobId, req.user.org_id);
          throw error;
        }
      }
      logActivity({
        action: 'JOB_CREATED',
        actorType: 'user',
        actorId: req.user.id,
        actorEmail: req.user.email,
        orgId: req.user.org_id,
        entityType: 'job',
        entityId: jobId,
        details: { title: title.trim(), skills: skillList, category },
        ipAddress: req.ip,
      });

      res.json(created);
    } catch (err) {
      res.locals.incidentCause = err;
      res
        .status(err.status || 500)
        .json({ error: err.status ? err.message : 'Could not save the interview. Please retry.' });
    }
  });
}
