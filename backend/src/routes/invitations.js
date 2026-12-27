import { getOrgJobOrNull } from '../interview/results.js';
import crypto from 'crypto';
import { hiringBlocked } from '../interview/hiring.js';
import { db, isPostgresConfigured, pgExecute } from '../db/database.js';
import { signToken, requireAuth } from '../auth/auth.js';
import {
  dispatchCandidateNotification,
  buildInterviewRulesText,
} from '../services/notifications/dispatchService.js';
import { logActivity } from '../services/platform/activityService.js';
import { persistInterviewToPostgres } from '../services/supabaseLiveSync.js';

export function registerInvitationsRoutes(app) {
  // --- Candidate & Interview Link Generation with Timer & Dispatch ---
  app.post('/jobs/:id/interviews', requireAuth, async (req, res) => {
    try {
      const jobId = req.params.id;
      const {
        name,
        email,
        phone,
        resume_text,
        link_timer_minutes,
        expiresInMinutes,
        dispatch_channel = 'both',
        send_notification = false,
      } = req.body;

      if (!email && !phone) {
        return res
          .status(400)
          .json({ error: 'Either Candidate Email or WhatsApp Number is required.' });
      }

      const job = await getOrgJobOrNull(jobId, req.user.org_id);
      if (!job) return res.status(404).json({ error: 'Job not found' });

      if (await hiringBlocked(res, job.id)) return;
      const effectiveOrgId = req.user.org_id;
      // Ensure organization row exists in database
      db.prepare(
        `
      INSERT OR IGNORE INTO organizations (id, name, plan, included_interviews)
      VALUES (?, 'Technical Hiring Team', 'free_trial', 10)
    `,
      ).run(effectiveOrgId);

      const org = db.prepare('SELECT name FROM organizations WHERE id = ?').get(effectiveOrgId);
      const companyName = org ? org.name : 'Technical Hiring Team';

      const cleanName = (name || '').trim() || (email ? email.split('@')[0] : 'Candidate');
      const cleanEmail =
        (email || '').trim().toLowerCase() ||
        (phone ? `wa_${phone.replace(/\D/g, '')}@candidate.local` : '');
      const cleanPhone = (phone || '').trim();

      const candidateId = 'cand_' + crypto.randomUUID();
      const interviewId = 'int_' + crypto.randomUUID();

      // Custom expiration timer (default 7 days: 10080 mins)
      const timerMins = parseInt(link_timer_minutes || expiresInMinutes, 10) || 10080;
      const expiresAt = new Date(Date.now() + timerMins * 60 * 1000).toISOString();

      // Generate portable self-hydrating signed token
      const rawToken = signToken({
        type: 'interview_invite',
        interviewId,
        jobId: job.id,
        orgId: effectiveOrgId,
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
        VALUES (?, ?, ?, ?, ?, ?, 'direct_invite')
      `,
        ).run(
          candidateId,
          effectiveOrgId,
          cleanName,
          cleanEmail,
          cleanPhone || null,
          resume_text || '',
        );

        db.prepare(
          `
        INSERT INTO interviews (id, job_id, candidate_id, token_hash, state, link_timer_minutes, expires_at, dispatch_status, dispatch_channel, source)
        VALUES (?, ?, ?, ?, 'created', ?, ?, 'created', ?, 'direct_invite')
      `,
        ).run(interviewId, job.id, candidateId, tokenHash, timerMins, expiresAt, dispatch_channel);
      })();

      const inviteUrl = `/interview.html?token=${rawToken}`;
      let dispatchRes = null;

      if (isPostgresConfigured() && !(await persistInterviewToPostgres(interviewId))) {
        return res
          .status(503)
          .json({ error: 'Could not save the invitation. Refresh before retrying.' });
      }
      if (send_notification) {
        const rules = buildInterviewRulesText(job);
        dispatchRes = await dispatchCandidateNotification({
          channel: dispatch_channel,
          candidateName: cleanName,
          email: email ? cleanEmail : null,
          phone: cleanPhone || null,
          jobTitle: job.title,
          companyName,
          interviewUrl: inviteUrl,
          timerMinutes: timerMins,
          rules,
        });
        if (isPostgresConfigured())
          await pgExecute(
            "UPDATE interviews SET dispatch_status='dispatched' WHERE id=$1 AND job_id=$2",
            [interviewId, job.id],
          );
        db.prepare("UPDATE interviews SET dispatch_status = 'dispatched' WHERE id = ?").run(
          interviewId,
        );
      }

      logActivity({
        action: 'INTERVIEW_DISPATCHED',
        actorType: 'user',
        actorId: req.user.id,
        actorEmail: req.user.email,
        orgId: effectiveOrgId,
        entityType: 'interview',
        entityId: interviewId,
        details: {
          candidateName: cleanName,
          candidateEmail: cleanEmail,
          channel: dispatch_channel,
          jobTitle: job.title,
        },
        ipAddress: req.ip,
      });

      res.json({
        interviewId,
        candidateId,
        token: rawToken,
        inviteUrl,
        timerMinutes: timerMins,
        expiresAt,
        whatsappUrl: dispatchRes?.channels?.whatsapp?.url || null,
        whatsappText: dispatchRes?.waMessageText || null,
        emailSent: dispatchRes?.channels?.email?.sent || false,
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- Batch Candidate Dispatch (Email & WhatsApp with Rules & Instructions) ---
  app.post('/jobs/:id/dispatch-batch', requireAuth, async (req, res) => {
    try {
      const jobId = req.params.id;
      const { candidates = [], link_timer_minutes, expiresInMinutes, channel = 'both' } = req.body;

      if (!Array.isArray(candidates) || candidates.length === 0) {
        return res
          .status(400)
          .json({ error: 'Please provide at least one candidate in the list.' });
      }

      const job = await getOrgJobOrNull(jobId, req.user.org_id);
      if (!job) return res.status(404).json({ error: 'Job position not found.' });

      if (await hiringBlocked(res, job.id)) return;
      const effectiveOrgId = req.user.org_id;
      // Ensure organization row exists in database
      db.prepare(
        `
      INSERT OR IGNORE INTO organizations (id, name, plan, included_interviews)
      VALUES (?, 'Technical Hiring Team', 'free_trial', 10)
    `,
      ).run(effectiveOrgId);

      const org = db.prepare('SELECT name FROM organizations WHERE id = ?').get(effectiveOrgId);
      const companyName = org ? org.name : 'Technical Hiring Team';
      const rules = buildInterviewRulesText(job);

      // Default expiration timer: 7 days (10080 mins)
      const timerMins = parseInt(link_timer_minutes || expiresInMinutes, 10) || 10080;
      const expiresAt = new Date(Date.now() + timerMins * 60 * 1000).toISOString();
      const dispatchedCandidates = [];

      for (const c of candidates) {
        const email = (c.email || '').trim().toLowerCase();
        const phone = (c.phone || '').trim();
        const name = (c.name || '').trim() || (email ? email.split('@')[0] : 'Candidate');

        if (!email && !phone) {
          continue; // Skip invalid row without email or phone
        }

        const candidateId = 'cand_' + crypto.randomUUID();
        const interviewId = 'int_' + crypto.randomUUID();
        const effectiveEmail = email || `cand_${phone.replace(/\D/g, '')}@interviewer.local`;

        // Portable self-hydrating signed token
        const rawToken = signToken({
          type: 'interview_invite',
          interviewId,
          jobId: job.id,
          orgId: effectiveOrgId,
          candidateId,
          candidateName: name,
          candidateEmail: effectiveEmail,
          phone: phone || null,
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
        const inviteUrl = `/interview.html?token=${rawToken}`;

        db.transaction(() => {
          db.prepare(
            `
          INSERT INTO candidates (id, org_id, name, email, phone, resume_text, source)
          VALUES (?, ?, ?, ?, ?, ?, 'batch_dispatch')
        `,
          ).run(
            candidateId,
            effectiveOrgId,
            name,
            effectiveEmail,
            phone || null,
            c.resume_text || '',
          );

          db.prepare(
            `
          INSERT INTO interviews (id, job_id, candidate_id, token_hash, state, link_timer_minutes, expires_at, dispatch_status, dispatch_channel, source)
          VALUES (?, ?, ?, ?, 'created', ?, ?, 'dispatched', ?, 'batch_dispatch')
        `,
          ).run(interviewId, job.id, candidateId, tokenHash, timerMins, expiresAt, channel);
        })();

        if (isPostgresConfigured() && !(await persistInterviewToPostgres(interviewId))) {
          return res.status(503).json({
            error: 'Could not save the next invitation. Check sent invitations before retrying.',
          });
        }
        // Send Email & WhatsApp notification
        const dispatchRes = await dispatchCandidateNotification({
          channel,
          candidateName: name,
          email: email || null,
          phone: phone || null,
          jobTitle: job.title,
          companyName,
          interviewUrl: inviteUrl,
          timerMinutes: timerMins,
          rules,
        });

        dispatchedCandidates.push({
          candidateId,
          interviewId,
          name,
          candidate_name: name,
          email,
          phone,
          inviteUrl,
          token: rawToken,
          wa_direct_link: dispatchRes.channels.whatsapp.url,
          whatsappUrl: dispatchRes.channels.whatsapp.url,
          whatsappText: dispatchRes.waMessageText,
          emailSent: dispatchRes.channels.email.sent,
          email_method: dispatchRes.channels.email.method,
          mailto_url: dispatchRes.channels.email.mailtoUrl,
          status: 'dispatched',
        });
      }

      res.json({
        success: true,
        count: dispatchedCandidates.length,
        results: dispatchedCandidates,
        candidates: dispatchedCandidates,
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}
