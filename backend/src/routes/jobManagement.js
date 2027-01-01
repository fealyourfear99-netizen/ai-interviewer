import { researchEnabled, supported } from '../interview/researchStore.js';
import { prepareAdaptive } from '../interview/prepared.js';
import { getProviderForOrg, trackUsage } from '../interview/engine.js';
import { readOutcomes } from '../interview/dashboard.js';
import { closedJobs, changeHiring } from '../interview/hiring.js';
import { db, isPostgresConfigured } from '../db/database.js';
import { requireAuth } from '../auth/auth.js';
import { logActivity } from '../services/platform/activityService.js';
import {
  persistJobToPostgres,
  deleteJobFromPostgres,
  hydrateOrgJobsFromPostgres,
} from '../services/supabaseLiveSync.js';

import { preparePlan } from './studio.js';
import { loadStudio, storeStudio } from '../interview/studioStore.js';
export function registerJobManagementRoutes(
  app,
  { normalizeThresholds, parseResultsConfig, enrichInterviewRow },
) {
  app.patch('/jobs/:id/hiring', requireAuth, changeHiring);

  app.get('/jobs', requireAuth, async (req, res) => {
    try {
      const [, paused, rows] = await Promise.all([
        hydrateOrgJobsFromPostgres(req.user.org_id),
        closedJobs(req.user.org_id),
        readOutcomes(req.user.org_id),
      ]);
      const jobs = db
        .prepare(
          `
      SELECT j.*, o.name as company_name, o.website as company_website, o.industry as company_industry
      FROM jobs j
      LEFT JOIN organizations o ON j.org_id = o.id
      WHERE j.org_id = ?
      ORDER BY j.created_at DESC
    `,
        )
        .all(req.user.org_id);

      const rowsByJob = new Map();
      for (const r of rows) {
        if (!rowsByJob.has(r.job_id)) rowsByJob.set(r.job_id, []);
        rowsByJob.get(r.job_id).push(r);
      }

      const enrichedJobs = jobs.map((job) => {
        const { selectedCutoff, borderlineCutoff } = normalizeThresholds(
          job.selected_threshold,
          job.borderline_threshold,
        );
        const jobRows = rowsByJob.get(job.id) || [];

        let totalCandidates = 0;
        let completedCandidates = 0;
        let selectedCandidates = 0;
        let borderlineCandidates = 0;
        let rejectedCandidates = 0;
        let pendingCandidates = 0;
        let scoreSum = 0;
        let scoredCount = 0;

        for (const r of jobRows) {
          totalCandidates++;
          if (r.state === 'completed' || r.state === 'report_ready') {
            completedCandidates++;
          }
          const enriched = enrichInterviewRow(r, selectedCutoff, borderlineCutoff);
          if (enriched.category === 'selected') selectedCandidates++;
          else if (enriched.category === 'borderline') borderlineCandidates++;
          else if (enriched.category === 'rejected') rejectedCandidates++;
          else pendingCandidates++;

          if (typeof enriched.score === 'number') {
            scoreSum += enriched.score;
            scoredCount++;
          }
        }

        return {
          ...job,
          hiring_closed: Number(paused.has(job.id)),
          selected_threshold: selectedCutoff,
          borderline_threshold: borderlineCutoff,
          results_config: parseResultsConfig(job.results_config),
          total_candidates: totalCandidates,
          completed_candidates: completedCandidates,
          selected_candidates: selectedCandidates,
          borderline_candidates: borderlineCandidates,
          rejected_candidates: rejectedCandidates,
          pending_candidates: pendingCandidates,
          avg_score: scoredCount > 0 ? Number((scoreSum / scoredCount).toFixed(1)) : null,
        };
      });

      res.json(enrichedJobs);
    } catch (err) {
      res.locals.incidentCause = err;
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/jobs/:id', requireAuth, async (req, res) => {
    try {
      await hydrateOrgJobsFromPostgres(req.user.org_id);
      const job = db
        .prepare(
          `
      SELECT j.*, o.name as company_name, o.website as company_website, o.industry as company_industry
      FROM jobs j
      LEFT JOIN organizations o ON j.org_id = o.id
      WHERE j.id = ? AND j.org_id = ?
    `,
        )
        .get(req.params.id, req.user.org_id);
      if (!job) return res.status(404).json({ error: 'Interview not found' });
      job.hiring_closed = Number((await closedJobs(req.user.org_id)).has(job.id));
      if (researchEnabled() && supported(job)) job.company_research = true;
      res.json(job);
    } catch (err) {
      res.locals.incidentCause = err;
      res.status(500).json({ error: err.message });
    }
  });

  app.put('/jobs/:id', requireAuth, async (req, res) => {
    try {
      const jobId = req.params.id;
      await hydrateOrgJobsFromPostgres(req.user.org_id);
      const existing = db
        .prepare('SELECT * FROM jobs WHERE id = ? AND org_id = ?')
        .get(jobId, req.user.org_id);
      if (!existing) return res.status(404).json({ error: 'Interview not found' });
      if (
        !req.body.studioPlan &&
        (existing.question_mode === 'prompt_studio' || req.body.question_mode === 'prompt_studio')
      )
        return res.status(409).json({ error: 'Use the prompt studio to edit this interview.' });
      const studio = req.body.studioPlan ? await preparePlan(req) : null;
      const previous = studio ? await loadStudio(jobId) : null;
      if (studio) req.body = { ...existing, ...req.body };

      const {
        title,
        jd_text = '',
        skills,
        qualifications,
        level = 'junior',
        max_minutes = 15,
        max_questions = 10,
        interview_type = 'technical',
        question_mode = 'ai_adaptive',
        custom_questions = '',
        terminal_required = 0,
        word_editor_required = 0,
        purpose = 'job',
        experience_required = '0-2 Yrs',
        assessment_rules = '',
        leetcode_problem = '',
        compiler_languages = 'javascript,python,sql',
        category = 'Software & Tech',
        show_timer = 1,
        auto_submit_timer = 1,
        dsa_time_limit_ms = 2000,
        dsa_memory_limit_mb = 256,
        dsa_question_mode = 'solve',
        dsa_questions_count = 1,
        dsa_blind_mode = 1,
      } = req.body;

      if (!title) {
        return res.status(400).json({ error: 'Interview title is required' });
      }

      db.prepare(
        `
      UPDATE jobs SET
        title = ?,
        jd_text = ?,
        skills = ?,
        qualifications = ?,
        level = ?,
        max_minutes = ?,
        max_questions = ?,
        interview_type = ?,
        question_mode = ?,
        custom_questions = ?,
        terminal_required = ?,
        word_editor_required = ?,
        resume_required = ?,
        purpose = ?,
        experience_required = ?,
        assessment_rules = ?,
        leetcode_problem = ?,
        compiler_languages = ?,
        category = ?,
        show_timer = ?,
        auto_submit_timer = ?,
        dsa_time_limit_ms = ?,
        dsa_memory_limit_mb = ?,
        dsa_question_mode = ?,
        dsa_questions_count = ?,
        dsa_blind_mode = ?
      WHERE id = ? AND org_id = ?
    `,
      ).run(
        title.trim(),
        jd_text.trim(),
        skills ? skills.trim() : existing.skills,
        qualifications ? qualifications.trim() : existing.qualifications,
        level,
        parseInt(max_minutes, 10) || existing.max_minutes || 15,
        parseInt(max_questions, 10) || existing.max_questions || 6,
        interview_type,
        question_mode,
        custom_questions ? custom_questions.trim() : '',
        terminal_required ? 1 : 0,
        word_editor_required ? 1 : 0,
        1,
        purpose,
        experience_required,
        assessment_rules ? assessment_rules.trim() : '',
        leetcode_problem ? String(leetcode_problem).trim() : '',
        compiler_languages,
        category || existing.category || 'Software & Tech',
        show_timer !== undefined ? (show_timer ? 1 : 0) : (existing.show_timer ?? 1),
        auto_submit_timer !== undefined
          ? auto_submit_timer
            ? 1
            : 0
          : (existing.auto_submit_timer ?? 1),
        req.body.dsa_time_limit_ms !== undefined
          ? Math.min(15000, Math.max(200, parseInt(dsa_time_limit_ms, 10) || 2000))
          : existing.dsa_time_limit_ms || 2000,
        req.body.dsa_memory_limit_mb !== undefined
          ? Math.min(1024, Math.max(16, parseInt(dsa_memory_limit_mb, 10) || 256))
          : existing.dsa_memory_limit_mb || 256,
        req.body.dsa_question_mode !== undefined
          ? dsa_question_mode === 'fix_bug'
            ? 'fix_bug'
            : 'solve'
          : existing.dsa_question_mode || 'solve',
        req.body.dsa_questions_count !== undefined
          ? Math.min(20, Math.max(1, parseInt(dsa_questions_count, 10) || 1))
          : existing.dsa_questions_count || 1,
        req.body.dsa_blind_mode !== undefined
          ? dsa_blind_mode
            ? 1
            : 0
          : (existing.dsa_blind_mode ?? 1),
        jobId,
        req.user.org_id,
      );

      const updated = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId);
      const committed = await persistJobToPostgres(updated);
      if (studio && isPostgresConfigured() && !committed)
        return res.status(503).json({ error: 'Could not confirm the interview update.' });
      if (!studio && (committed || !isPostgresConfigured()))
        await prepareAdaptive(updated, getProviderForOrg, trackUsage);
      if (studio) await storeStudio(jobId, jobId, studio, previous?.version);
      res.json(updated);
    } catch (err) {
      res.locals.incidentCause = err;
      res.status(500).json({ error: err.message });
    }
  });

  app.delete('/jobs/:id', requireAuth, async (req, res) => {
    try {
      const jobId = req.params.id;
      await hydrateOrgJobsFromPostgres(req.user.org_id);
      const existing = db
        .prepare('SELECT * FROM jobs WHERE id = ? AND org_id = ?')
        .get(jobId, req.user.org_id);
      if (!existing) return res.status(404).json({ error: 'Interview not found' });

      db.transaction(() => {
        const interviews = db.prepare('SELECT id FROM interviews WHERE job_id = ?').all(jobId);
        for (const intv of interviews) {
          db.prepare('DELETE FROM turns WHERE interview_id = ?').run(intv.id);
          db.prepare('DELETE FROM reports WHERE interview_id = ?').run(intv.id);
          try {
            db.prepare('DELETE FROM proctor_snapshots WHERE interview_id = ?').run(intv.id);
          } catch (_) {}
          try {
            db.prepare('DELETE FROM report_shares WHERE interview_id = ?').run(intv.id);
          } catch (_) {}
        }
        db.prepare('DELETE FROM interviews WHERE job_id = ?').run(jobId);
        db.prepare('DELETE FROM jobs WHERE id = ? AND org_id = ?').run(jobId, req.user.org_id);
      })();
      await deleteJobFromPostgres(jobId, req.user.org_id);

      logActivity({
        action: 'JOB_DELETED',
        actorType: 'user',
        actorId: req.user.id,
        actorEmail: req.user.email,
        orgId: req.user.org_id,
        entityType: 'job',
        entityId: jobId,
        details: { title: existing.title },
        ipAddress: req.ip,
      });

      res.json({ success: true, message: `Interview "${existing.title}" deleted successfully.` });
    } catch (err) {
      res.locals.incidentCause = err;
      res.status(500).json({ error: err.message });
    }
  });
}
