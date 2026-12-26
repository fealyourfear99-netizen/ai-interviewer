import { acceptNotice, consentFor } from '../interview/consent.js';
import { candidateAllowed } from '../privacy/age.js';
import { readInterviewSession, savedReport } from '../interview/sessionStore.js';
import { hiringBlocked } from '../interview/hiring.js';
import { db } from '../db/database.js';
import { getLeetCodeProblem } from '../services/leetcodeCatalogService.js';
import { logActivity } from '../services/platform/activityService.js';
import {
  hydrateJobByIdFromPostgres,
  hydrateInterviewFromPostgres,
} from '../services/supabaseLiveSync.js';

export function registerInterviewSessionRoutes(
  app,
  { getOrHydrateInterview, loadCustomProblemMeta, resumeOnFile },
) {
  app.get('/i/:token', async (req, res) => {
    try {
      const rawToken = req.params.token;

      let interview = getOrHydrateInterview(rawToken);
      if (!interview) {
        await hydrateInterviewFromPostgres(rawToken);
        interview = getOrHydrateInterview(rawToken);
      }

      if (!interview) {
        // Legacy role links must only resolve the requested role.
        if (!db.prepare('SELECT id FROM jobs WHERE id=?').get(rawToken))
          await hydrateJobByIdFromPostgres(rawToken);
        const jobCheck = db.prepare('SELECT id, title FROM jobs WHERE id=?').get(rawToken);
        if (jobCheck) {
          if (await hiringBlocked(res, jobCheck.id)) return;
          return res.json({ isJobLink: true, jobId: jobCheck.id, jobTitle: jobCheck.title });
        }

        return res.status(404).json({ error: 'Interview round not found or has expired.' });
      }

      const session = await readInterviewSession(rawToken);
      interview.state = session.interview.state;
      interview.proctor_warnings = session.interview.proctor_warnings ?? 0;
      interview.disqualified_reason = session.interview.disqualified_reason;
      if (
        !['completed', 'report_ready', 'disqualified'].includes(interview.state) &&
        (await hiringBlocked(res, interview.job_id))
      )
        return;
      if (!(await candidateAllowed(interview))) return res.json({ ageRequired: true });
      interview.max_questions = Math.min(interview.max_questions || 6, 6);
      const turns = session.turns.map(({ idx, role, text, skill, level }) => ({
        idx,
        role,
        text,
        skill,
        level,
      }));
      const finalReport = ['completed', 'report_ready'].includes(interview.state)
        ? await savedReport(session)
        : null;

      // Compute exact remaining seconds when candidate reloads an active session
      const totalMinutes = Number(interview.link_timer_minutes || interview.max_minutes || 60);
      let remainingSeconds = totalMinutes * 60;
      if (session.interview.started_at) {
        interview.started_at =
          session.interview.started_at instanceof Date
            ? session.interview.started_at.toISOString()
            : session.interview.started_at;
        const startedMs = new Date(
          interview.started_at.endsWith('Z') ? interview.started_at : `${interview.started_at}Z`,
        ).getTime();
        if (Number.isFinite(startedMs)) {
          const elapsedSec = Math.max(0, Math.floor((Date.now() - startedMs) / 1000));
          remainingSeconds = Math.max(0, totalMinutes * 60 - elapsedSec);
        }
      }

      const publicProblem = (p) => {
        if (!p) return null;
        const { cases, test_cases, ...visible } = p;
        return visible;
      };
      const customProblem = interview.leetcode_problem?.includes(',')
        ? null
        : publicProblem(loadCustomProblemMeta(interview.leetcode_problem));
      const probIds = String(interview.leetcode_problem || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const maxDsaCount = Math.min(
        20,
        Math.max(1, Number(interview.dsa_questions_count) || probIds.length || 1),
      );
      const selectedIds = probIds.slice(0, maxDsaCount);
      const leetcodeProblems = selectedIds
        .map((pid) =>
          pid.startsWith('cprob_')
            ? publicProblem(loadCustomProblemMeta(pid))
            : getLeetCodeProblem(pid, { includeTests: false }),
        )
        .filter(Boolean);

      const saved = session.interview.dsa_result;
      const submissions =
        (typeof saved === 'string' ? JSON.parse(saved) : saved)?.submissions || {};
      const history = session.interview.code_history;
      const frames = typeof history === 'string' ? JSON.parse(history || '[]') : history;
      const drafts = (Array.isArray(frames) ? frames : [])
        .filter(
          (f) =>
            f?.problemId && f.t > Date.parse(submissions[f.problemId]?.timestamp || '1970-01-01'),
        )
        .map(({ problemId, lang, code }) => ({ problemId, lang, code }));
      const solutions = Object.fromEntries(
        Object.entries(submissions).map(([key, v]) => [key, { lang: v.lang, code: v.code }]),
      );
      res.json({
        ...interview,
        solutions,
        code_history: undefined,
        code_draft: session.interview.code_draft,
        code_lang: session.interview.code_lang,
        drafts,
        consentAccepted: Boolean(consentFor(session.interview)),
        resume_attached: await resumeOnFile(interview),
        custom_problem: customProblem,
        leetcode_problems: leetcodeProblems,
        remainingSeconds,
        finalReport,
        code_draft: interview.code_draft || null,
        code_lang: interview.code_lang || 'javascript',
        turns,
      });
    } catch (err) {
      res.locals.incidentCause = err;
      res
        .status(err.status || 500)
        .json({ error: err.status ? err.message : 'Interview request failed. Please retry.' });
    }
  });

  app.post('/i/:token/consent', async (req, res) => {
    try {
      const rawToken = req.params.token;

      let interview = getOrHydrateInterview(rawToken);
      if (!interview) {
        await hydrateInterviewFromPostgres(rawToken);
        interview = getOrHydrateInterview(rawToken);
      }
      if (!interview) return res.status(404).json({ error: 'Invalid token' });
      if (
        !['completed', 'report_ready', 'disqualified'].includes(interview.state) &&
        (await hiringBlocked(res, interview.job_id))
      )
        return;

      if (
        interview.resume_required &&
        !['in_progress', 'completed', 'report_ready', 'disqualified'].includes(interview.state) &&
        !(await resumeOnFile(interview))
      ) {
        return res.status(400).json({ error: 'Please attach your resume before starting.' });
      }

      const { receipt, duplicate } = await acceptNotice(rawToken, req.body);
      if (!duplicate)
        logActivity({
          action: 'INTERVIEW_STARTED',
          actorType: 'candidate',
          actorId: interview.candidate_id,
          entityType: 'interview',
          entityId: interview.id,
          ipAddress: req.ip,
        });

      res.json({ success: true, state: 'in_progress', consent: receipt });
    } catch (err) {
      res.locals.incidentCause = err;
      res
        .status(err.status || 500)
        .json({ error: err.status ? err.message : 'Consent could not be saved. Please retry.' });
    }
  });
}
