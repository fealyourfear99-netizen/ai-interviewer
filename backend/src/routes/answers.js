import { checkSubmission, readRoomEvent } from '../interview/events.js';
import { runnerFailure } from '../services/judge/metrics.js';
import {
  changeInterviewSession,
  candidateScorecard,
  savedReport,
} from '../interview/sessionStore.js';
import { hiringBlocked } from '../interview/hiring.js';
import { db } from '../db/database.js';
import { triggerOrgWebhooks } from '../services/notifications/webhookService.js';
import { processInterviewTurn } from '../interview/engine.js';
import { generateReport } from '../reports/generator.js';
import { judgeLeetCodeSolution } from '../services/leetcodeJudge.js';
import { getLeetCodeProblem } from '../services/leetcodeCatalogService.js';
import { logActivity } from '../services/platform/activityService.js';
import { sendInterviewCompletionEmail } from '../services/notifications/emailService.js';
import { hydrateInterviewFromPostgres } from '../services/supabaseLiveSync.js';

export function registerAnswersRoutes(
  app,
  { getOrHydrateInterview, loadCustomProblemMeta, resumeOnFile },
) {
  app.post('/i/:token/answer', async (req, res) => {
    try {
      const rawToken = req.params.token;
      const event = readRoomEvent(req.body);
      const answerText = event?.text ?? req.body.answerText ?? req.body.text ?? null;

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

      const nextStep = await changeInterviewSession(rawToken, async (session) => {
        const duplicate = event && checkSubmission(session, event);
        const step = await processInterviewTurn({
          interviewId: session.interview.id,
          candidateText: answerText,
          questionIndex: event?.revision || req.body.questionIndex,
          session,
        });
        return event ? { ...step, duplicate } : step;
      });
      res.json(nextStep);
    } catch (err) {
      res.locals.incidentCause = err;
      res
        .status(err.status || 500)
        .json({ error: err.status ? err.message : 'Interview request failed. Please retry.' });
    }
  });

  app.post('/i/:token/finish', async (req, res) => {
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

      const finished = await changeInterviewSession(rawToken, async (session) => {
        if (session.interview.state === 'disqualified')
          throw Object.assign(new Error('Interview closed.'), { status: 409 });
        const existing = await savedReport(session);
        if (existing) return { cached: true, finalReport: existing };
        // Only an explicit early finish for the current prompt may leave it unanswered.
        const last = session.turns.at(-1);
        if (
          session.interview.state === 'in_progress' &&
          last?.role === 'ai' &&
          req.body?.endAtQuestion !== last.idx
        ) {
          throw Object.assign(
            new Error('Your last answer is missing. Retry recording or type your answer.'),
            { status: 409 },
          );
        }
        // Auto-evaluate candidate code draft on server if candidate didn't click submit before finishing
        const ivRow = session.interview;
        let codingResult = ivRow.dsa_result;
        const finalCode =
          (req.body && req.body.code_draft) || ivRow?.code_draft || interview.code_draft || '';
        const finalLang =
          (req.body && req.body.code_lang) ||
          ivRow?.code_lang ||
          interview.code_lang ||
          'javascript';
        const primaryProbId = String(interview.leetcode_problem || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)[0];
        if (
          !codingResult &&
          primaryProbId &&
          primaryProbId !== 'None' &&
          finalCode.trim().length > 10
        ) {
          try {
            const customSuite = loadCustomProblemMeta(primaryProbId, interview.org_id);
            const autoRes = await judgeLeetCodeSolution(
              primaryProbId,
              finalLang,
              finalCode,
              customSuite,
              {
                assessment: true,
                timeLimitMs: interview.dsa_time_limit_ms || 2000,
                memoryLimitMb: interview.dsa_memory_limit_mb || 256,
              },
            );
            const meta = !customSuite
              ? getLeetCodeProblem(primaryProbId, { includeTests: false })
              : null;
            codingResult = {
              problemId: primaryProbId,
              problemTitle:
                customSuite?.title ||
                (meta ? `#${meta.frontend_id}: ${meta.title}` : `LeetCode #${primaryProbId}`),
              lang: finalLang,
              mode: interview.dsa_question_mode || 'solve',
              verdict: autoRes.verdict,
              status: autoRes.status,
              passedCount: autoRes.passedCount,
              matchedCount: autoRes.matchedCount,
              totalCount: autoRes.totalCount,
              runtimeMs: autoRes.runtimeMs,
              timeLimitMs: autoRes.timeLimitMs || interview.dsa_time_limit_ms || 2000,
              memoryMb: autoRes.memoryMb,
              memoryLimitMb: autoRes.memoryLimitMb || interview.dsa_memory_limit_mb || 256,
              code: finalCode.slice(0, 12000),
              error: autoRes.error || null,
              timestamp: new Date().toISOString(),
            };
          } catch {
            codingResult = {
              ...runnerFailure(),
              problemId: primaryProbId,
              lang: finalLang,
              code: finalCode.slice(0, 12000),
            };
          }
          const values = [JSON.stringify(codingResult), interview.id];
          if (session.client)
            await session.client.query('UPDATE interviews SET dsa_result=$1 WHERE id=$2', values);
          db.prepare('UPDATE interviews SET dsa_result=? WHERE id=?').run(...values);
        }

        db.prepare(
          `UPDATE interviews SET state = 'completed', ended_at = CURRENT_TIMESTAMP WHERE id = ?`,
        ).run(interview.id);

        // Generate evidence-backed report automatically
        const report = await generateReport(interview.id, session.turns, {
          codingResult,
          // A client can only describe an unanswered prompt, never override a saved answer.
          recordingFailedAt:
            last?.role === 'ai' &&
            req.body?.recordingFailed === true &&
            req.body?.endAtQuestion === last.idx
              ? last.idx
              : null,
        });
        if (session.client) {
          const row = db
            .prepare('SELECT id, model FROM reports WHERE interview_id=?')
            .get(interview.id);
          await session.client.query(
            'INSERT INTO reports(id,interview_id,json,model) VALUES($1,$2,$3,$4)',
            [row.id, interview.id, JSON.stringify(report), row.model],
          );
          await session.client.query(
            "UPDATE interviews SET state='report_ready',ended_at=COALESCE(ended_at,NOW()) WHERE id=$1",
            [interview.id],
          );
        }
        return { report, finalReport: candidateScorecard(report) };
      });
      if (finished.cached) return res.json({ success: true, finalReport: finished.finalReport });
      const { report, finalReport } = finished;

      logActivity({
        action: 'INTERVIEW_COMPLETED',
        actorType: 'candidate',
        entityType: 'interview',
        entityId: interview.id,
        details: {
          score: report?.overall_score,
          verdict: report?.candidate_verdict,
          recommendation: report?.recommendation,
        },
        ipAddress: req.ip,
      });

      const jobOrg = db.prepare('SELECT org_id FROM jobs WHERE id = ?').get(interview.job_id);
      if (jobOrg?.org_id) {
        triggerOrgWebhooks(jobOrg.org_id, 'interview.completed', {
          interviewId: interview.id,
          jobId: interview.job_id,
          jobTitle: interview.job_title,
          candidateName: interview.candidate_name,
          candidateEmail: interview.candidate_email,
          score: report?.overall_score ?? null,
          verdict: report?.candidate_verdict ?? null,
          recommendation: report?.recommendation ?? null,
        }).catch((err) => console.warn('[Webhook] interview.completed failed:', err.message));
      }

      let emailSent = false;
      if (interview.candidate_email && interview.candidate_email.includes('@')) {
        try {
          const mailRes = await sendInterviewCompletionEmail({
            email: interview.candidate_email,
            candidateName: interview.candidate_name || 'Candidate',
            jobTitle: interview.job_title || 'Interview Role',
            companyName: interview.company_name || 'FlexHire Platform',
          });
          emailSent = !!mailRes?.sent;
        } catch (mailErr) {
          console.warn('[Interview Finish] Completion email error:', mailErr.message);
        }
      }

      res.json({
        success: true,
        finalReport,
        message: emailSent
          ? 'Done — interview submitted. Mail sent.'
          : 'Done — interview submitted.',
        emailSent,
      });
    } catch (err) {
      res.locals.incidentCause = err;
      res
        .status(err.status || 500)
        .json({ error: err.status ? err.message : 'Interview request failed. Please retry.' });
    }
  });
}
