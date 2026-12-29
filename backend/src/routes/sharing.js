import { workspaceInterview } from '../interview/results.js';
import { adminStore as store } from '../db/adminStore.js';
import crypto from 'crypto';
import { requireAuth } from '../auth/auth.js';

export function registerSharingRoutes(app) {
  // --- Expiring Shareable Candidate Report Links ---
  app.post('/interviews/:id/share', requireAuth, async (req, res) => {
    try {
      const interview = await workspaceInterview(req.params.id, req.user.org_id);
      if (!interview) return res.status(404).json({ error: 'Interview not found' });

      const expiresHours = Math.min(
        720,
        Math.max(1, parseInt(req.body?.expiresHours || '72', 10) || 72),
      );
      const hidePii = req.body?.hidePii === false ? 0 : 1;
      const rawToken = 'shr_' + crypto.randomBytes(24).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const shareId = 'sh_' + crypto.randomUUID();
      const expiresAt = new Date(Date.now() + expiresHours * 3600 * 1000).toISOString();

      await store.run(
        `
      INSERT INTO report_shares (id, interview_id, org_id, token_hash, hide_pii, expires_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
        shareId,
        interview.id,
        req.user.org_id,
        tokenHash,
        hidePii,
        expiresAt,
        req.user.id,
      );

      const shareUrl = `${req.protocol}://${req.get('host')}/share.html?token=${rawToken}`;
      res.json({
        success: true,
        shareId,
        shareUrl,
        token: rawToken,
        hidePii: Boolean(hidePii),
        expiresAt,
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/public/share/:shareToken', async (req, res) => {
    try {
      res.set('Cache-Control', 'private, no-store');
      const tokenHash = crypto
        .createHash('sha256')
        .update(String(req.params.shareToken || ''))
        .digest('hex');
      const share = await store.get(
        `
      SELECT * FROM report_shares
      WHERE token_hash = ? AND datetime(expires_at) > datetime('now')
    `,
        tokenHash,
      );
      if (!share) return res.status(404).json({ error: 'Share link is invalid or has expired.' });

      const interview = await store.get(
        `
      SELECT i.*, j.title as job_title, j.skills as job_skills, o.name as company_name,
             c.name as candidate_name, c.email as candidate_email, c.phone as candidate_phone
      FROM interviews i
      JOIN jobs j ON i.job_id = j.id
      JOIN organizations o ON j.org_id = o.id
      JOIN candidates c ON i.candidate_id = c.id
      WHERE i.id = ? AND j.org_id = ? AND c.org_id=j.org_id AND c.deleted_at IS NULL
    `,
        share.interview_id,
        share.org_id,
      );
      if (!interview) return res.status(404).json({ error: 'Shared interview not found.' });

      await store.run(
        'UPDATE report_shares SET view_count = view_count + 1 WHERE id = ?',
        share.id,
      );

      const reportRow = await store.get(
        'SELECT * FROM reports WHERE interview_id = ?',
        interview.id,
      );
      const turns = await store.all(
        'SELECT idx, role, text, skill, level, created_at FROM turns WHERE interview_id = ? ORDER BY idx ASC',
        interview.id,
      );

      delete interview.token_hash;
      delete interview.answer_draft;
      delete interview.draft_version;
      const sanitizedInterview = {
        ...interview,
        candidate_email: share.hide_pii ? '[Hidden by recruiter]' : interview.candidate_email,
        candidate_phone: share.hide_pii ? '' : interview.candidate_phone,
        proctor_logs: interview.proctor_logs ? JSON.parse(interview.proctor_logs) : [],
        dsa_result: interview.dsa_result ? JSON.parse(interview.dsa_result) : null,
      };

      res.json({
        success: true,
        hidePii: Boolean(share.hide_pii),
        expiresAt: share.expires_at,
        viewCount: (share.view_count || 0) + 1,
        interview: sanitizedInterview,
        report: reportRow ? JSON.parse(reportRow.json) : null,
        turns,
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}
