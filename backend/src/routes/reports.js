import { adminStore as store } from '../db/adminStore.js';
import { history } from '../interview/consent.js';
import crypto from 'crypto';
import { db, isPostgresConfigured, pgExecute } from '../db/database.js';
import { requireAuth } from '../auth/auth.js';
import { generateReport } from '../reports/generator.js';
import { hydrateInterviewFromPostgres } from '../services/supabaseLiveSync.js';

export function registerReportsRoutes(app) {
  // --- Recruiter Report View ---
  app.get('/interviews/:id/report', requireAuth, async (req, res) => {
    try {
      const interview = await store.get(
        `
      SELECT
        i.*,
        j.title as job_title,
        j.skills as job_skills,
        j.interview_type,
        c.name as candidate_name,
        c.email as candidate_email,
        c.phone as candidate_phone,
        COALESCE(o.name, 'Technical Hiring Team') as company_name,
        o.website as company_website,
        o.industry as company_industry
      FROM interviews i
      JOIN jobs j ON i.job_id = j.id
      JOIN candidates c ON i.candidate_id = c.id
      LEFT JOIN organizations o ON j.org_id = o.id
      WHERE i.id = ? AND j.org_id = ? AND c.org_id=j.org_id AND c.deleted_at IS NULL
    `,
        req.params.id,
        req.user.org_id,
      );

      if (!interview) return res.status(404).json({ error: 'Interview not found' });

      delete interview.token_hash;
      delete interview.answer_draft;
      delete interview.draft_version;
      let reportRow = await store.get('SELECT * FROM reports WHERE interview_id = ?', interview.id);
      if (!reportRow && (interview.state === 'completed' || interview.state === 'report_ready')) {
        try {
          if (
            isPostgresConfigured() &&
            !(await hydrateInterviewFromPostgres(interview.id, req.user.org_id))
          )
            throw Error('Interview unavailable');
          const generated = await generateReport(interview.id);
          if (generated) reportRow = { json: JSON.stringify(generated) };
        } catch (genErr) {
          console.warn('Auto-generate report on view notice:', genErr.message);
        }
      }

      const turns = await store.all(
        'SELECT idx, role, text, skill, level, created_at FROM turns WHERE interview_id = ? ORDER BY idx ASC',
        interview.id,
      );
      const snapshots = await store.all(
        'SELECT id, reason, image_data, created_at FROM proctor_snapshots WHERE interview_id = ? ORDER BY created_at DESC LIMIT 36',
        interview.id,
      );
      let codeHistory = [];
      try {
        codeHistory = interview.code_history ? JSON.parse(interview.code_history) : [];
      } catch {
        codeHistory = [];
      }

      res.json({
        interview: { ...interview, proctor_logs: history(interview) },
        report: reportRow ? JSON.parse(reportRow.json) : null,
        turns,
        snapshots,
        code_history: codeHistory,
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- Usage & Metrics Dashboard (Section 10 & 11) ---
  app.get('/usage', requireAuth, (req, res) => {
    try {
      const stats = db
        .prepare(
          `
      SELECT
        COUNT(DISTINCT interview_id) as total_interviews,
        COALESCE(SUM(input_tokens), 0) as total_input_tokens,
        COALESCE(SUM(output_tokens), 0) as total_output_tokens,
        COALESCE(SUM(est_cost), 0) as total_est_cost_inr
      FROM usage_events
      WHERE org_id = ?
    `,
        )
        .get(req.user.org_id);

      const totalJobs = db
        .prepare('SELECT COUNT(*) as c FROM jobs WHERE org_id = ?')
        .get(req.user.org_id).c;
      const completedInterviews = db
        .prepare(
          `
      SELECT COUNT(*) as c
      FROM interviews i
      JOIN jobs j ON i.job_id = j.id
      JOIN candidates c ON c.id=i.candidate_id AND c.org_id=j.org_id
      WHERE j.org_id = ? AND i.state IN ('completed', 'report_ready')
    `,
        )
        .get(req.user.org_id).c;

      res.json({
        stats,
        totalJobs,
        completedInterviews,
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- DPDP 2023 Candidate Erasure Endpoint (Section 5.4 & 9.2) ---
  app.delete('/candidates/:id', requireAuth, async (req, res) => {
    try {
      const anonymize = `UPDATE candidates SET name = '[DELETED_DPDP]', email = 'deleted@erased.dpdp',
      phone = NULL, resume_text = NULL, deleted_at = CURRENT_TIMESTAMP`;
      const { id } = req.params;
      const orgId = req.user.org_id;
      const remoteRows = isPostgresConfigured()
        ? await pgExecute(anonymize + ' WHERE id = $1 AND org_id = $2', [id, orgId])
        : 0;
      if (isPostgresConfigured() && !remoteRows)
        return res.status(404).json({ error: 'Candidate not found' });
      const localRows = db
        .prepare(anonymize + ' WHERE id = ? AND org_id = ?')
        .run(id, orgId).changes;
      if (!remoteRows && !localRows) return res.status(404).json({ error: 'Candidate not found' });

      // Audit log
      db.prepare(
        `
      INSERT INTO audit_logs (id, org_id, actor, action, target)
      VALUES (?, ?, ?, 'DPDP_ERASURE', ?)
    `,
      ).run('audit_' + crypto.randomUUID(), req.user.org_id, req.user.email, `Candidate ID ${id}`);

      res.json({
        success: true,
        message: 'Candidate personal records erased in compliance with DPDP Act.',
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}
