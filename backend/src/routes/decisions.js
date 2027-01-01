import { readOutcomes, dashboardSummary } from '../interview/dashboard.js';
import crypto from 'crypto';
import { db, isPostgresConfigured, pgExecute } from '../db/database.js';
import { requireAuth } from '../auth/auth.js';
import { triggerOrgWebhooks } from '../services/notifications/webhookService.js';
import { logActivity } from '../services/platform/activityService.js';
import {
  hydrateInterviewFromPostgres,
  hydrateOrgResponsesFromPostgres,
} from '../services/supabaseLiveSync.js';

export function registerDecisionsRoutes(
  app,
  { normalizeThresholds, parseResultsConfig, enrichInterviewRow, getOrgJobOrNull },
) {
  // --- Customize Results Cutoffs & Report Preferences ---
  app.put('/jobs/:id/results-settings', requireAuth, (req, res) => {
    try {
      const job = getOrgJobOrNull(req.params.id, req.user.org_id);
      if (!job) return res.status(404).json({ error: 'Interview round not found' });

      const { selectedCutoff, borderlineCutoff } = normalizeThresholds(
        req.body?.selected_threshold ?? job.selected_threshold,
        req.body?.borderline_threshold ?? job.borderline_threshold,
      );

      const incomingConfig =
        req.body?.results_config && typeof req.body.results_config === 'object'
          ? req.body.results_config
          : parseResultsConfig(job.results_config);

      db.prepare(
        `
      UPDATE jobs
      SET selected_threshold = ?, borderline_threshold = ?, results_config = ?
      WHERE id = ?
    `,
      ).run(selectedCutoff, borderlineCutoff, JSON.stringify(incomingConfig), job.id);

      logActivity({
        action: 'RESULTS_CUSTOMIZED',
        actorType: 'user',
        actorId: req.user.id,
        actorEmail: req.user.email,
        orgId: req.user.org_id,
        entityType: 'job',
        entityId: job.id,
        details: { selectedCutoff, borderlineCutoff, title: job.title },
        ipAddress: req.ip,
      });

      res.json({
        success: true,
        jobId: job.id,
        selected_threshold: selectedCutoff,
        borderline_threshold: borderlineCutoff,
        results_config: incomingConfig,
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- Recruiter Manual Decision Override & Reviewer Note ---
  app.patch('/interviews/:id/decision', requireAuth, async (req, res) => {
    try {
      if (isPostgresConfigured()) await hydrateInterviewFromPostgres(req.params.id);
      const interview = db
        .prepare(
          `
      SELECT i.*, j.org_id as job_org_id
      FROM interviews i
      JOIN jobs j ON i.job_id = j.id
      WHERE i.id = ? AND (j.org_id = ? OR j.org_id = 'org_default' OR j.org_id IS NULL)
    `,
        )
        .get(req.params.id, req.user.org_id);

      if (!interview) return res.status(404).json({ error: 'Candidate interview not found' });

      const rawDecision = String(req.body?.manual_decision || 'auto').toLowerCase();
      const validDecisions = ['auto', 'selected', 'borderline', 'rejected'];
      const manualDecision = validDecisions.includes(rawDecision)
        ? rawDecision === 'auto'
          ? null
          : rawDecision
        : null;
      const reviewerNote =
        typeof req.body?.reviewer_note === 'string' ? req.body.reviewer_note.trim() : null;
      const reviewerName = req.user.full_name || req.user.email || 'Recruiter';

      const existingReport = db
        .prepare('SELECT * FROM reports WHERE interview_id = ?')
        .get(interview.id);
      if (isPostgresConfigured()) {
        const updated = await pgExecute(
          `
        UPDATE reports r SET manual_decision = $1, reviewed_by = $2,
          reviewer_note = COALESCE($3, r.reviewer_note),
          json = jsonb_set(r.json, '{manual_decision}', COALESCE(to_jsonb($1::text), 'null'::jsonb))
        FROM interviews i JOIN jobs j ON j.id = i.job_id
        WHERE r.interview_id = i.id AND i.id = $4 AND j.org_id = $5
      `,
          [manualDecision, reviewerName, reviewerNote, interview.id, req.user.org_id],
        );
        if (!updated)
          return res
            .status(409)
            .json({ error: 'Wait for the saved interview report before reviewing.' });
      }
      if (existingReport) {
        let parsed = {};
        try {
          parsed = JSON.parse(existingReport.json) || {};
        } catch {}
        parsed.manual_decision = manualDecision;
        db.prepare(
          `
        UPDATE reports
        SET json = ?, manual_decision = ?, reviewed_by = ?, reviewer_note = COALESCE(?, reviewer_note)
        WHERE interview_id = ?
      `,
        ).run(JSON.stringify(parsed), manualDecision, reviewerName, reviewerNote, interview.id);
      } else {
        const reportPayload = {
          overall_score: interview.state === 'disqualified' ? 0 : null,
          candidate_verdict: manualDecision ? manualDecision.toUpperCase() : null,
          manual_decision: manualDecision,
          hiring_clarification: reviewerNote || 'Updated manually by recruiter.',
          skills: [],
        };
        db.prepare(
          `
        INSERT INTO reports (id, interview_id, json, model, reviewed_by, reviewer_note, manual_decision)
        VALUES (?, ?, ?, 'recruiter-override', ?, ?, ?)
      `,
        ).run(
          'rep_' + crypto.randomUUID(),
          interview.id,
          JSON.stringify(reportPayload),
          reviewerName,
          reviewerNote || '',
          manualDecision,
        );
      }

      logActivity({
        action: 'CANDIDATE_DECISION_UPDATED',
        actorType: 'user',
        actorId: req.user.id,
        actorEmail: req.user.email,
        orgId: req.user.org_id,
        entityType: 'interview',
        entityId: interview.id,
        details: { manualDecision: manualDecision || 'auto', reviewerNote },
        ipAddress: req.ip,
      });

      triggerOrgWebhooks(interview.job_org_id || req.user.org_id, 'candidate.decision_updated', {
        interviewId: interview.id,
        manualDecision: manualDecision || 'auto',
        reviewerNote,
        reviewedBy: reviewerName,
      }).catch((err) => console.warn('[Webhook] decision trigger failed:', err.message));

      res.json({
        success: true,
        interviewId: interview.id,
        manual_decision: manualDecision,
        reviewer_note: reviewerNote,
        reviewed_by: reviewerName,
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/org/responses', requireAuth, async (req, res) => {
    try {
      res.set('Cache-Control', 'private, no-store');
      if (req.query.view === 'overview') {
        return res.json(dashboardSummary(await readOutcomes(req.user.org_id)));
      }
      await hydrateOrgResponsesFromPostgres(req.user.org_id);
      const rows = db
        .prepare(
          `
      SELECT
        i.id as interview_id,
        i.job_id,
        i.state,
        i.proctor_warnings,
        i.disqualified_reason,
        i.proctor_logs,
        i.started_at,
        i.ended_at,
        i.expires_at,
        i.link_timer_minutes,
        i.dispatch_status,
        i.dispatch_channel,
        i.source as interview_source,
        i.dsa_result,
        j.id as job_id,
        j.title as job_title,
        j.skills as job_skills,
        j.interview_type,
        j.selected_threshold,
        j.borderline_threshold,
        c.id as candidate_id,
        c.org_id as candidate_org_id,
        c.name as candidate_name,
        c.email as candidate_email,
        c.phone as candidate_phone,
        c.source as candidate_source,
        c.resume_text,
        r.id as report_id,
        r.json as report_json,
        r.reviewed_by,
        r.reviewer_note,
        r.manual_decision
      FROM interviews i
      JOIN candidates c ON i.candidate_id = c.id
      JOIN jobs j ON i.job_id = j.id
      LEFT JOIN reports r ON r.interview_id = i.id
      WHERE j.org_id = ? AND c.org_id = ?
        AND (c.deleted_at IS NULL AND c.name != '[DELETED_DPDP]')
      ORDER BY COALESCE(i.ended_at, i.started_at, i.expires_at) DESC, i.id DESC
    `,
        )
        .all(req.user.org_id, req.user.org_id);

      const formatted = rows.map((r) => {
        let parsedReport = null;
        if (r.report_json) {
          try {
            parsedReport = JSON.parse(r.report_json);
          } catch {}
        }
        const selCut = r.selected_threshold || 70;
        const brdCut = r.borderline_threshold || 50;
        const enriched = enrichInterviewRow(r, selCut, brdCut);

        return {
          ...enriched,
          job_id: r.job_id,
          job_title: r.job_title,
          job_skills: r.job_skills,
          interview_type: r.interview_type,
          candidate_id: r.candidate_id,
          candidate_name: r.candidate_name,
          candidate_email: r.candidate_email,
          candidate_phone: r.candidate_phone,
          candidate_source: r.candidate_source || r.interview_source || 'direct',
          interview_source: r.interview_source || r.candidate_source || 'direct',
          resume_text: r.resume_text,
          report_id: r.report_id,
          report: parsedReport,
        };
      });

      res.json(formatted);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}
