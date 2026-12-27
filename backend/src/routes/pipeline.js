import crypto from 'crypto';
import { hiringBlocked } from '../interview/hiring.js';
import { db, isPostgresConfigured, pgExecute, pgQuery, pgQueryOne } from '../db/database.js';
import { roundTwoToken, requireAuth } from '../auth/auth.js';

export function registerPipelineRoutes(
  app,
  { normalizeThresholds, enrichInterviewRow, getOrgJobOrNull, fetchEnrichedJobInterviews },
) {
  // Read both rounds from the same durable store as the candidate portal.
  async function pipelineRows(jobId, orgId) {
    const sql = `
    SELECT i.id AS interview_id, i.candidate_id, i.state, i.source, i.expires_at,
           c.name AS candidate_name, c.email AS candidate_email, r.json AS report_json,
           r.manual_decision, j.selected_threshold, j.borderline_threshold
    FROM interviews i JOIN jobs j ON j.id = i.job_id
    JOIN candidates c ON c.id = i.candidate_id AND c.org_id = j.org_id
    LEFT JOIN reports r ON r.interview_id = i.id
    WHERE j.id = ? AND j.org_id = ? AND c.deleted_at IS NULL
    ORDER BY i.id`;
    const rows = isPostgresConfigured()
      ? await pgQuery(sql.replace('?', '$1').replace('?', '$2'), [jobId, orgId])
      : db.prepare(sql).all(jobId, orgId);
    return rows.map((row) => {
      if (typeof row.report_json === 'object')
        row.report_json = JSON.stringify(row.report_json || {});
      const enriched = enrichInterviewRow(
        row,
        row.selected_threshold ?? 70,
        row.borderline_threshold ?? 50,
      );
      return {
        interview_id: row.interview_id,
        candidate_id: row.candidate_id,
        candidate_name: row.candidate_name,
        candidate_email: row.candidate_email,
        category: enriched.category,
        score: enriched.score,
        state: row.state,
        inviteToken: row.source === 'round_two' ? roundTwoToken(row.interview_id) : undefined,
      };
    });
  }

  app.get('/jobs/:id/pipeline', requireAuth, async (req, res) => {
    try {
      res.json(await pipelineRows(req.params.id, req.user.org_id));
    } catch {
      res.status(503).json({ error: 'Could not load interview results.' });
    }
  });

  app.post('/jobs/:id/round-two', requireAuth, async (req, res) => {
    const { sourceJobId, interviewIds } = req.body || {};
    const targetId = req.params.id;
    const orgId = req.user.org_id;
    if (
      !sourceJobId ||
      typeof sourceJobId !== 'string' ||
      targetId === sourceJobId ||
      !Array.isArray(interviewIds) ||
      !interviewIds.length ||
      interviewIds.length > 20
    ) {
      return res
        .status(400)
        .json({ error: 'Choose two different assessments and up to 20 candidates per batch.' });
    }
    try {
      const remote = isPostgresConfigured();
      if (process.env.VERCEL && !remote) throw new Error('Storage unavailable');
      const target = remote
        ? await pgQueryOne('SELECT id, max_minutes FROM jobs WHERE id = $1 AND org_id = $2', [
            targetId,
            orgId,
          ])
        : await getOrgJobOrNull(targetId, orgId);
      if (!target) return res.status(404).json({ error: 'Round 2 assessment unavailable.' });
      if (await hiringBlocked(res, targetId)) return;
      const rows = await pipelineRows(sourceJobId, orgId);
      const eligible = new Map(
        rows
          .filter(
            (row) =>
              row.category === 'selected' && ['completed', 'report_ready'].includes(row.state),
          )
          .map((row) => [row.interview_id, row.candidate_id]),
      );
      const ids = [...new Set(interviewIds)];
      if (ids.some((id) => !eligible.has(id))) {
        return res.status(400).json({
          error: 'Refresh the pipeline and choose selected candidates who finished Round 1.',
        });
      }
      const insert = `INSERT INTO interviews
      (id, job_id, candidate_id, token_hash, state, link_timer_minutes, expires_at, dispatch_status, dispatch_channel, source)
      VALUES (?, ?, ?, ?, 'created', ?, ?, 'created', 'link', 'round_two') ON CONFLICT(id) DO NOTHING`;
      const expires = new Date(Date.now() + 7 * 86400000).toISOString();
      const results = await Promise.all(
        ids.map(async (sourceInterviewId) => {
          const candidateId = eligible.get(sourceInterviewId);
          const digest = crypto
            .createHash('sha256')
            .update(JSON.stringify([targetId, candidateId]))
            .digest('hex');
          const id = 'int_r2_' + digest.slice(0, 40);
          const hash = crypto.createHash('sha256').update(roundTwoToken(id)).digest('hex');
          const values = [id, targetId, candidateId, hash, target.max_minutes || 60, expires];
          let index = 0;
          const created = remote
            ? await pgExecute(
                insert.replace(/\?/g, () => '$' + ++index),
                values,
              )
            : db.prepare(insert).run(...values).changes;
          return { sourceInterviewId, status: created ? 'created' : 'existing' };
        }),
      );
      res.json({ results });
    } catch {
      res.status(503).json({
        error: 'Could not save all interviews. Refresh and retry the remaining candidates.',
      });
    }
  });

  app.get('/jobs/:id/interviews', requireAuth, async (req, res) => {
    try {
      const job = await getOrgJobOrNull(req.params.id, req.user.org_id);
      if (!job) return res.status(404).json({ error: 'Interview round not found' });

      const { selectedCutoff, borderlineCutoff } = normalizeThresholds(
        req.query.selectedCutoff ?? job.selected_threshold,
        req.query.borderlineCutoff ?? job.borderline_threshold,
      );

      const enriched = await fetchEnrichedJobInterviews(
        job,
        req.user.org_id,
        selectedCutoff,
        borderlineCutoff,
      );
      res.json(enriched);
    } catch (err) {
      res.locals.incidentCause = err;
      res.status(500).json({ error: err.message });
    }
  });
}
