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
    res.set('Cache-Control', 'private, no-store');
    res.set('Referrer-Policy', 'no-referrer');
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
      if (interview.question_mode !== 'prompt_studio')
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

      const customProblem = loadCustomProblemMeta(interview.leetcode_problem);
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
            ? loadCustomProblemMeta(pid)
            : getLeetCodeProblem(pid, { includeTests: false }),
        )
        .filter(Boolean);

      // The client needs attachment status and the current draft, not the source
      // résumé or historical editor snapshots.
      const { resume_text, code_history, ...candidateSession } = interview;
      res.json({
        ...candidateSession,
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
