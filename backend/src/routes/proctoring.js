import { changeInterviewSession } from '../interview/sessionStore.js';
import { recordProctorEvent } from '../interview/proctor.js';

import { hiringBlocked } from '../interview/hiring.js';
import { db } from '../db/database.js';
import { requireAuth } from '../auth/auth.js';
import { triggerOrgWebhooks } from '../services/notifications/webhookService.js';
import { logActivity } from '../services/platform/activityService.js';
import { hydrateInterviewFromPostgres } from '../services/supabaseLiveSync.js';

export function registerProctoringRoutes(app, { getOrHydrateInterview, permitsCompiler }) {
  // --- AI Proctoring & Disqualification Endpoints ---
  app.post('/i/:token/disqualify', async (req, res) => {
    try {
      const rawToken = req.params.token;
      if (req.body?.type !== 'fullscreen_escape')
        return res.status(400).json({ error: 'An explicit Escape event is required.' });

      let interview = getOrHydrateInterview(rawToken);
      if (!interview) {
        await hydrateInterviewFromPostgres(rawToken);
        interview = getOrHydrateInterview(rawToken);
      }
      if (!interview) return res.status(404).json({ error: 'Invalid token' });

      const {
        reason: disqualificationReason,
        warnings,
        duplicate,
      } = await recordProctorEvent(rawToken, 'fullscreen_escape');
      if (duplicate) return res.json({ success: true, reason: disqualificationReason });

      logActivity({
        action: 'INTERVIEW_DISQUALIFIED',
        actorType: 'candidate',
        entityType: 'interview',
        entityId: interview.id,
        details: { reason: disqualificationReason, warnings },
        ipAddress: req.ip,
      });

      const disqJobOrg = db.prepare('SELECT org_id FROM jobs WHERE id = ?').get(interview.job_id);
      if (disqJobOrg?.org_id) {
        triggerOrgWebhooks(disqJobOrg.org_id, 'interview.disqualified', {
          interviewId: interview.id,
          jobId: interview.job_id,
          candidateName: interview.candidate_name,
          candidateEmail: interview.candidate_email,
          reason: disqualificationReason,
          warnings,
        }).catch((err) => console.warn('[Webhook] interview.disqualified failed:', err.message));
      }

      res.json({
        success: true,
        message: 'Candidate disqualified',
        reason: disqualificationReason,
      });
    } catch (err) {
      res.locals.incidentCause = err;
      res
        .status(err.status || 500)
        .json({ error: err.status ? err.message : 'Could not save interview status.' });
    }
  });

  app.post('/i/:token/proctor-event', async (req, res) => {
    try {
      const type = req.body?.type;
      if (
        ![
          'microphone_interruption',
          'tab_switch',
          'focus_interruption',
          'fullscreen_interruption',
        ].includes(type)
      ) {
        return res.status(400).json({ error: 'Unknown interruption.' });
      }
      const { eventId, reportedReason } = req.body;
      if (
        (eventId !== undefined &&
          (typeof eventId !== 'string' || !/^[a-f0-9-]{36}$/i.test(eventId))) ||
        (reportedReason !== undefined &&
          (!eventId || !['call', 'browser', 'other'].includes(reportedReason)))
      )
        return res.status(400).json({ error: 'Invalid interruption details.' });
      const { warnings } = await recordProctorEvent(
        req.params.token,
        type,
        eventId,
        reportedReason,
      );
      res.json({ success: true, logged: true, warnings });
    } catch (err) {
      res.locals.incidentCause = err;
      res
        .status(err.status || 500)
        .json({ error: err.status ? err.message : 'Could not save interruption.' });
    }
  });

  // Autosave candidate code editor draft + keystroke timeline replay keyframes
  app.post('/i/:token/draft', async (req, res) => {
    try {
      if (!getOrHydrateInterview(req.params.token))
        await hydrateInterviewFromPostgres(req.params.token);
      const interview = getOrHydrateInterview(req.params.token);
      if (!interview) return res.status(404).json({ error: 'Invalid token' });
      if (
        !['completed', 'report_ready', 'disqualified'].includes(interview.state) &&
        (await hiringBlocked(res, interview.job_id))
      )
        return;

      const codeDraft = typeof req.body?.code === 'string' ? req.body.code.slice(0, 100_000) : '';
      const codeLang = String(req.body?.lang || 'javascript').slice(0, 32);
      if (!permitsCompiler(interview, codeLang))
        return res.status(403).json({ error: 'Language not enabled.' });
      const keyframe =
        req.body?.keyframe && typeof req.body.keyframe === 'object' ? req.body.keyframe : null;

      const count = await changeInterviewSession(
        req.params.token,
        async ({ interview: record, client }) => {
          if (record.state !== 'in_progress')
            throw Object.assign(new Error('Interview closed.'), { status: 409 });
          const existing =
            typeof record.code_history === 'string'
              ? JSON.parse(record.code_history || '[]')
              : record.code_history;
          const history = Array.isArray(existing) ? existing.slice(-59) : [];
          if (keyframe)
            history.push({
              t: Date.now(),
              problemId: String(keyframe.problemId || '').slice(0, 128),
              lang: codeLang,
              len: codeDraft.length,
              pasteDelta: Number(keyframe.pasteDelta) || 0,
              code: codeDraft.slice(0, 20000),
            });
          const args = [codeDraft, codeLang, JSON.stringify(history), record.id];
          if (client)
            await client.query(
              'UPDATE interviews SET code_draft=$1,code_lang=$2,code_history=$3 WHERE id=$4',
              args,
            );
          db.prepare(
            'UPDATE interviews SET code_draft=?,code_lang=?,code_history=? WHERE id=?',
          ).run(...args);
          return history.length;
        },
      );

      res.json({
        success: true,
        savedBytes: codeDraft.length,
        lang: codeLang,
        keyframesCount: count,
      });
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      res.locals.incidentCause = err;
      res.status(500).json({ error: err.message });
    }
  });

  // Recruiter view of proctoring snapshots for an interview
  app.get('/interviews/:id/snapshots', requireAuth, (req, res) => {
    try {
      const interview = db
        .prepare(
          `
      SELECT i.id FROM interviews i
      JOIN jobs j ON i.job_id = j.id
      WHERE i.id = ? AND (j.org_id = ? OR j.org_id = 'org_default' OR j.org_id IS NULL)
    `,
        )
        .get(req.params.id, req.user.org_id);
      if (!interview) return res.status(404).json({ error: 'Interview not found' });

      const snapshots = db
        .prepare(
          'SELECT id, reason, image_data, created_at FROM proctor_snapshots WHERE interview_id = ? ORDER BY created_at DESC LIMIT 36',
        )
        .all(interview.id);
      res.json({ snapshots });
    } catch (err) {
      res.locals.incidentCause = err;
      res.status(500).json({ error: err.message });
    }
  });
}
