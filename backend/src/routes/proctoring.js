import { readRoomEvent } from '../interview/events.js';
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
      const event = readRoomEvent(req.body, true);
      const type = event?.signal ?? req.body?.type;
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
      const { eventId, reportedReason } = event ?? req.body;
      if (
        (eventId !== undefined &&
          (typeof eventId !== 'string' || !/^[a-f0-9-]{36}$/i.test(eventId))) ||
        (reportedReason !== undefined &&
          (!eventId || !['call', 'browser', 'other'].includes(reportedReason)))
      )
        return res.status(400).json({ error: 'Invalid interruption details.' });
      const { warnings, duplicate } = await recordProctorEvent(
        req.params.token,
        type,
        eventId,
        reportedReason,
        event,
      );
      res.json({ success: true, logged: !duplicate, warnings, duplicate: Boolean(duplicate) });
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

      let history = [];
      try {
        history = interview.code_history ? JSON.parse(interview.code_history) : [];
      } catch {
        history = [];
      }
      if (!Array.isArray(history)) history = [];

      if (keyframe) {
        history.push({
          t: Number(keyframe.t) || Date.now(),
          lang: codeLang,
          len: codeDraft.length,
          pasteDelta: Number(keyframe.pasteDelta) || 0,
          code: codeDraft.slice(0, 20_000),
        });
        if (history.length > 60) history = history.slice(-60);
        db.prepare(
          'UPDATE interviews SET code_draft = ?, code_lang = ?, code_history = ? WHERE id = ?',
        ).run(codeDraft, codeLang, JSON.stringify(history), interview.id);
      } else {
        db.prepare('UPDATE interviews SET code_draft = ?, code_lang = ? WHERE id = ?').run(
          codeDraft,
          codeLang,
          interview.id,
        );
      }

      res.json({
        success: true,
        savedBytes: codeDraft.length,
        lang: codeLang,
        keyframesCount: history.length,
      });
    } catch (err) {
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
