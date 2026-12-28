import { closedJobs } from '../interview/hiring.js';
import { db } from '../db/database.js';

export function registerCareersRoutes(app) {
  // --- Public Branded Company Careers Portal API ---
  app.get('/public/careers/:orgId', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const org = db
        .prepare(
          'SELECT id, name, website, industry, company_size, country FROM organizations WHERE id = ?',
        )
        .get(req.params.orgId);
      if (!org) return res.status(404).json({ error: 'Company careers page not found' });

      const paused = await closedJobs(org.id);
      const jobs = db
        .prepare(
          `
      SELECT id, title, category, purpose, experience_required, skills, qualifications, level, max_minutes, max_questions, jd_text, created_at
      FROM jobs WHERE org_id = ? ORDER BY created_at DESC
    `,
        )
        .all(org.id)
        .filter((job) => !paused.has(job.id));

      res.json({ success: true, organization: org, jobs });
    } catch (err) {
      res.status(503).json({ error: 'Careers page temporarily unavailable.' });
    }
  });

  app.get('/careers/:orgId', (req, res) => {
    res.redirect(`/careers.html?org=${encodeURIComponent(req.params.orgId)}`);
  });
}
