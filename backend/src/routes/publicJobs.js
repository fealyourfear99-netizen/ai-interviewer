import { claimRegistration } from '../privacy/age.js';
import { needsAge } from '../privacy/store.js';
import crypto from 'crypto';
import { hiringBlocked } from '../interview/hiring.js';
import { db, isPostgresConfigured } from '../db/database.js';
import { signToken } from '../auth/auth.js';
import {
  dispatchCandidateNotification,
  buildInterviewRulesText,
} from '../services/notifications/dispatchService.js';
import {
  persistInterviewToPostgres,
  hydrateJobByIdFromPostgres,
} from '../services/supabaseLiveSync.js';

export function registerPublicJobsRoutes(app) {
  // --- Public Job Info & Candidate Self-Registration Direct Link Endpoints ---
  app.get('/public/jobs/:id', async (req, res) => {
    try {
      const queryPublicJob = () =>
        db
          .prepare(
            `
      SELECT
        j.id, j.title, j.category, j.purpose, j.experience_required, j.skills,
        j.qualifications, j.jd_text, j.max_minutes, j.max_questions,
        j.show_timer, j.auto_submit_timer,
        j.terminal_required, j.word_editor_required, j.resume_required,
        j.question_mode, j.assessment_rules, j.leetcode_problem, j.compiler_languages,
        o.name as company_name, o.industry as company_industry
      FROM jobs j
      LEFT JOIN organizations o ON j.org_id = o.id
      WHERE j.id = ?
    `,
          )
          .get(req.params.id);

      let job = queryPublicJob();
      if (!job) {
        await hydrateJobByIdFromPostgres(req.params.id);
        job = queryPublicJob();
      }

      if (!job) {
        return res.status(404).json({ error: 'Interview round not found or has expired.' });
      }

      if (await hiringBlocked(res, job.id)) return;
      res.json(job);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/public/jobs/:id/start', async (req, res) => {
    try {
      const jobId = req.params.id;
      const { name, email, phone, resume_text, source = 'external_link' } = req.body || {};
      if (
        [name, email, phone, source].some(
          (value) =>
            value != null &&
            (typeof value !== 'string' || value.length > 254 || /[<>\x00-\x1f]/.test(value)),
        ) ||
        (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) ||
        (phone && !/^[+()\d .-]{5,32}$/.test(phone.trim())) ||
        (resume_text != null && (typeof resume_text !== 'string' || resume_text.length > 500000))
      )
        return res.status(400).json({ error: 'Check your name, contact details and resume.' });

      if (!email && !phone) {
        return res
          .status(400)
          .json({ error: 'Please enter at least an Email address or WhatsApp number to proceed.' });
      }

      let job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId);
      if (!job) {
        await hydrateJobByIdFromPostgres(jobId);
        job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId);
      }

      if (!job) return res.status(404).json({ error: 'Interview round not found or has expired.' });

      if (await hiringBlocked(res, job.id)) return;
      // Safeguard: ensure organization exists in organizations table
      if (job.org_id) {
        db.prepare(
          `
        INSERT OR IGNORE INTO organizations (id, name, plan, included_interviews)
        VALUES (?, 'Technical Hiring Team', 'free_trial', 10)
      `,
        ).run(job.org_id);
      }

      const org = db.prepare('SELECT name FROM organizations WHERE id = ?').get(job.org_id);
      const companyName = org ? org.name : 'Technical Hiring Team';

      const cleanName = (name || '').trim() || (email ? email.split('@')[0] : 'Candidate');
      const cleanEmail =
        (email || '').trim().toLowerCase() ||
        (phone ? `wa_${phone.replace(/\D/g, '')}@applicant.local` : '');
      const cleanPhone = (phone || '').trim();

      const candidateId = 'cand_' + crypto.randomUUID();
      if (!(await claimRegistration(job.id, cleanEmail, req.body.ageNonce, candidateId)))
        return needsAge(res);
      const interviewId = 'int_' + crypto.randomUUID();

      // Link expiration: duration + 7 days buffer (10080 minutes)
      const timerMins = (job.max_minutes || 15) + 10080;
      const expiresAt = new Date(Date.now() + timerMins * 60 * 1000).toISOString();

      // Generate portable signed token
      const rawToken = signToken({
        type: 'interview_invite',
        interviewId,
        jobId: job.id,
        orgId: job.org_id,
        candidateId,
        candidateName: cleanName,
        candidateEmail: cleanEmail,
        phone: cleanPhone || null,
        timerMins,
        jobTitle: job.title,
        skills: job.skills,
        max_minutes: job.max_minutes,
        max_questions: job.max_questions,
        interview_type: job.interview_type,
        question_mode: job.question_mode,
        custom_questions: job.custom_questions || '',
        leetcode_problem: job.leetcode_problem || '',
        category: job.category,
      });
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

      db.transaction(() => {
        db.prepare(
          `
        INSERT INTO candidates (id, org_id, name, email, phone, resume_text, source)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
        ).run(
          candidateId,
          job.org_id,
          cleanName,
          cleanEmail,
          cleanPhone || null,
          resume_text || '',
          source,
        );

        db.prepare(
          `
        INSERT INTO interviews (id, job_id, candidate_id, token_hash, state, link_timer_minutes, expires_at, source, dispatch_status)
        VALUES (?, ?, ?, ?, 'created', ?, ?, ?, 'dispatched')
      `,
        ).run(interviewId, job.id, candidateId, tokenHash, timerMins, expiresAt, source);
      })();

      const interviewUrl = `/interview.html?token=${rawToken}`;

      if (isPostgresConfigured() && !(await persistInterviewToPostgres(interviewId))) {
        return res
          .status(503)
          .json({ error: 'Could not save the interview. Refresh before retrying.' });
      }

      // Auto-dispatch confirmation to candidate's email or WhatsApp so they have the link saved!
      try {
        const rules = buildInterviewRulesText(job);
        await dispatchCandidateNotification({
          candidateName: cleanName,
          email: email ? cleanEmail : null,
          phone: cleanPhone || null,
          jobTitle: job.title,
          companyName,
          interviewUrl,
          timerMinutes: timerMins,
          rules,
        });
      } catch (e) {
        console.warn('Auto-dispatch error on external registration:', e.message);
      }

      res.json({
        success: true,
        token: rawToken,
        interviewUrl,
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}
