import crypto from 'crypto';
import { adminStore } from '../../db/adminStore.js';
import { logActivity } from '../../services/platform/activityService.js';
import { recordServerEvent } from '../../services/platform/serverMonitorService.js';

export function registerInterviewsRoutes(adminRouter, { requireAdmin }) {
  // ─────────────────────────────────────────────────────────────────────────────
  // 5. GLOBAL INTERVIEWS MONITORING & DETAILS
  // ─────────────────────────────────────────────────────────────────────────────

  adminRouter.get('/interviews', requireAdmin, async (req, res) => {
    try {
      const interviews = await adminStore.all(`
      SELECT
        i.id,
        i.state,
        i.started_at,
        i.ended_at,
        i.expires_at,
        i.proctor_warnings,
        i.disqualified_reason,
        i.dispatch_channel,
        i.dispatch_status,
        j.id as job_id,
        j.title as job_title,
        j.skills as job_skills,
        o.id as org_id,
        o.name as org_name,
        c.id as candidate_id,
        c.name as candidate_name,
        c.email as candidate_email,
        c.phone as candidate_phone,
        r.json as report_json,
        (SELECT COUNT(*) FROM turns t WHERE t.interview_id = i.id) as turns_count
      FROM interviews i
      JOIN jobs j ON i.job_id = j.id
      JOIN organizations o ON j.org_id = o.id
      JOIN candidates c ON i.candidate_id = c.id
      LEFT JOIN reports r ON r.interview_id = i.id
      ORDER BY COALESCE(i.started_at, i.expires_at) DESC
      LIMIT 100
    `);

      const formatted = interviews.map((item) => {
        let score = null;
        let verdict = null;
        if (item.report_json) {
          try {
            const parsed = JSON.parse(item.report_json);
            score = parsed.overall_score;
            verdict = parsed.candidate_verdict;
          } catch (e) {}
        }
        return {
          ...item,
          report_json: undefined,
          score,
          verdict,
        };
      });

      res.json({ success: true, interviews: formatted });
    } catch (err) {
      recordServerEvent({ level: 'error', source: 'admin', message: err.message });
      res.status(500).json({
        error: process.env.NODE_ENV === 'production' ? 'Admin operation failed.' : err.message,
      });
    }
  });

  adminRouter.get('/interviews/:id', requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const interview = await adminStore.get(
        `
      SELECT
        i.*,
        j.title as job_title, j.skills as job_skills, j.category, j.max_minutes, j.max_questions,
        o.name as org_name,
        c.name as candidate_name, c.email as candidate_email, c.phone as candidate_phone, c.resume_text
      FROM interviews i
      JOIN jobs j ON i.job_id = j.id
      JOIN organizations o ON j.org_id = o.id
      JOIN candidates c ON i.candidate_id = c.id
      WHERE i.id = ?
    `,
        id,
      );

      if (!interview) return res.status(404).json({ error: 'Interview round not found' });

      delete interview.answer_draft;
      delete interview.draft_version;
      const turns = await adminStore.all(
        'SELECT idx, role, text, skill, level, created_at FROM turns WHERE interview_id = ? ORDER BY idx ASC',
        id,
      );
      const reportRow = await adminStore.get('SELECT * FROM reports WHERE interview_id = ?', id);
      const snapshots = await adminStore.all(
        'SELECT id, reason, image_data, created_at FROM proctor_snapshots WHERE interview_id = ? ORDER BY created_at DESC LIMIT 24',
        id,
      );

      res.json({
        success: true,
        interview,
        turns,
        snapshots,
        code_history: (() => {
          try {
            return interview.code_history ? JSON.parse(interview.code_history) : [];
          } catch {
            return [];
          }
        })(),
        report: reportRow ? JSON.parse(reportRow.json) : null,
        reportMeta: reportRow
          ? {
              manual_decision: reportRow.manual_decision || null,
              reviewed_by: reportRow.reviewed_by || null,
              reviewer_note: reportRow.reviewer_note || '',
            }
          : null,
      });
    } catch (err) {
      recordServerEvent({ level: 'error', source: 'admin', message: err.message });
      res.status(500).json({
        error: process.env.NODE_ENV === 'production' ? 'Admin operation failed.' : err.message,
      });
    }
  });

  /**
   * Admin action: Override candidate evaluation decision & reviewer note
   */
  adminRouter.patch('/interviews/:id/decision', requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const interview = await adminStore.get(
        `
      SELECT i.*, j.org_id as job_org_id
      FROM interviews i
      JOIN jobs j ON i.job_id = j.id
      WHERE i.id = ?
    `,
        id,
      );

      if (!interview) return res.status(404).json({ error: 'Interview round not found' });

      const rawDecision = String(req.body?.manual_decision || 'auto')
        .toLowerCase()
        .trim();
      const validDecisions = ['auto', 'selected', 'borderline', 'rejected'];
      if (!validDecisions.includes(rawDecision)) {
        return res
          .status(400)
          .json({ error: 'Decision must be auto, selected, borderline, or rejected' });
      }

      const manualDecision = rawDecision === 'auto' ? null : rawDecision;
      const reviewerNote =
        typeof req.body?.reviewer_note === 'string' ? req.body.reviewer_note.trim() : null;
      const reviewerName = `${req.admin.full_name || 'Superadmin'} (Admin)`;

      const existingReport = await adminStore.get(
        'SELECT * FROM reports WHERE interview_id = ?',
        id,
      );
      if (existingReport) {
        let parsed = {};
        try {
          parsed = JSON.parse(existingReport.json) || {};
        } catch {}
        parsed.manual_decision = manualDecision;
        await adminStore.run(
          `
        UPDATE reports
        SET json = ?, manual_decision = ?, reviewed_by = ?, reviewer_note = COALESCE(?, reviewer_note)
        WHERE interview_id = ?
      `,
          JSON.stringify(parsed),
          manualDecision,
          reviewerName,
          reviewerNote,
          id,
        );
      } else if (['created', 'in_progress', 'completed'].includes(interview.state)) {
        return res
          .status(409)
          .json({ error: 'Wait for the saved interview report before reviewing.' });
      } else {
        const reportPayload = {
          overall_score: interview.state === 'disqualified' ? 0 : null,
          candidate_verdict: manualDecision ? manualDecision.toUpperCase() : null,
          manual_decision: manualDecision,
          hiring_clarification: reviewerNote || 'Updated manually by platform administrator.',
          skills: [],
        };
        await adminStore.run(
          `
        INSERT INTO reports (id, interview_id, json, model, reviewed_by, reviewer_note, manual_decision)
        VALUES (?, ?, ?, 'admin-override', ?, ?, ?)
      `,
          'rep_' + crypto.randomUUID(),
          id,
          JSON.stringify(reportPayload),
          reviewerName,
          reviewerNote || '',
          manualDecision,
        );
      }

      await logActivity({
        action: 'CANDIDATE_DECISION_UPDATED',
        actorType: 'admin',
        actorId: req.admin.id,
        actorEmail: req.admin.email,
        actorName: req.admin.full_name,
        orgId: interview.job_org_id,
        entityType: 'interview',
        entityId: id,
        details: { manualDecision: manualDecision || 'auto', reviewerNote },
      });

      res.json({
        success: true,
        message: manualDecision
          ? `Decision overridden to ${manualDecision.toUpperCase()}.`
          : 'Decision reverted to AI automatic.',
        manual_decision: manualDecision,
        reviewed_by: reviewerName,
        reviewer_note: reviewerNote || '',
      });
    } catch (err) {
      recordServerEvent({ level: 'error', source: 'admin', message: err.message });
      res.status(500).json({
        error: process.env.NODE_ENV === 'production' ? 'Admin operation failed.' : err.message,
      });
    }
  });

  /**
   * Admin action: Update interview session lifecycle state (expire stuck session or reopen +48h)
   */
  adminRouter.post('/interviews/:id/state', requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const action = String(req.body?.action || '')
        .toLowerCase()
        .trim();
      const interview = await adminStore.get(
        `
      SELECT i.*, j.org_id as job_org_id
      FROM interviews i
      JOIN jobs j ON i.job_id = j.id
      WHERE i.id = ?
    `,
        id,
      );

      if (!interview) return res.status(404).json({ error: 'Interview round not found' });

      if (action === 'expire') {
        await adminStore.run(
          `
        UPDATE interviews
        SET state = 'expired', ended_at = COALESCE(ended_at, CURRENT_TIMESTAMP)
        WHERE id = ?
      `,
          id,
        );
      } else if (action === 'reopen') {
        await adminStore.run(
          `
        UPDATE interviews
        SET state = 'created', started_at = NULL, ended_at = NULL, expires_at = datetime('now', '+48 hours')
        WHERE id = ?
      `,
          id,
        );
      } else {
        return res.status(400).json({ error: 'Invalid session action. Use expire or reopen.' });
      }

      await logActivity({
        action: 'USER_STATUS_UPDATED',
        actorType: 'admin',
        actorId: req.admin.id,
        actorEmail: req.admin.email,
        actorName: req.admin.full_name,
        orgId: interview.job_org_id,
        entityType: 'interview',
        entityId: id,
        details: { sessionAction: action, previousState: interview.state },
      });

      res.json({
        success: true,
        message:
          action === 'expire'
            ? 'Session expired and closed.'
            : 'Invite reset and extended by 48 hours.',
      });
    } catch (err) {
      recordServerEvent({ level: 'error', source: 'admin', message: err.message });
      res.status(500).json({
        error: process.env.NODE_ENV === 'production' ? 'Admin operation failed.' : err.message,
      });
    }
  });
}
