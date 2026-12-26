import crypto from 'crypto';
import { changeInterviewSession, readInterviewSession } from '../interview/sessionStore.js';
import { hiringBlocked } from '../interview/hiring.js';
import { db } from '../db/database.js';
import { requireAuth } from '../auth/auth.js';
import { judgeLeetCodeSolution } from '../services/leetcodeJudge.js';
import {
  ensureBuiltInLeetCodeSeeded,
  getLeetCodeTopics,
  listLeetCodeProblems,
  getLeetCodeProblem,
  syncPublicLeetCodeBank,
  importLeetCodeDataset,
} from '../services/leetcodeCatalogService.js';
import { hydrateInterviewFromPostgres } from '../services/supabaseLiveSync.js';

export function registerCompilerRoutes(
  app,
  { getOrHydrateInterview, loadCustomProblemMeta, permitsCompiler },
) {
  // --- LeetCode 3,500+ Topic Catalog & Importer Endpoints (NO hints, NO company tags) ---
  app.get('/api/leetcode/topics', (req, res) => {
    try {
      res.json(getLeetCodeTopics());
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/leetcode/problems', (req, res) => {
    try {
      const { search = '', topic = '', difficulty = '', page = 1, limit = 30 } = req.query;
      res.json(listLeetCodeProblems({ search, topic, difficulty, page, limit }));
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/leetcode/problems/:id', (req, res) => {
    try {
      const prob = getLeetCodeProblem(req.params.id, { includeTests: false });
      if (!prob) return res.status(404).json({ error: 'Problem not found' });
      res.json(prob);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/leetcode/sync', requireAuth, async (req, res) => {
    try {
      const { source = 'full', limit = 4200, items = null } = req.body || {};
      if (Array.isArray(items) && items.length > 0) {
        const result = importLeetCodeDataset(items, 'recruiter_json_import');
        ensureBuiltInLeetCodeSeeded();
        return res.json({ success: true, ...result });
      }
      const result = await syncPublicLeetCodeBank({ source, limit });
      res.json({ success: true, ...result });
    } catch (err) {
      res.status(500).json({ error: err.message || 'Failed to sync LeetCode catalog' });
    }
  });

  app.post('/api/compiler/judge', async (req, res) => {
    try {
      const { problemId = '1', lang = 'javascript', code = '', token = '' } = req.body;
      if (!code || !code.trim()) {
        return res.status(400).json({ error: 'Please submit non-empty code.' });
      }

      const practice = req.body.action === 'run';
      if (req.body.action && (!token || !['run', 'submit'].includes(req.body.action)))
        return res.status(400).json({ error: 'A valid interview and action are required.' });
      const customSuite = loadCustomProblemMeta(problemId);
      const catalogMeta = !customSuite
        ? getLeetCodeProblem(String(problemId), { includeTests: false })
        : null;

      let interview = null;
      let timeLimitMs = Number(req.body.timeLimitMs) || catalogMeta?.time_limit_ms || 2000;
      let memoryLimitMb = Number(req.body.memoryLimitMb) || catalogMeta?.memory_limit_mb || 256;
      let questionMode = req.body.mode || 'solve';
      let blindMode = false;

      if (token) {
        if (!getOrHydrateInterview(token)) await hydrateInterviewFromPostgres(token);
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
        interview = db
          .prepare(
            `
        SELECT i.id, i.job_id, i.dsa_result, j.dsa_questions_count, j.terminal_required, j.leetcode_problem, j.compiler_languages, j.dsa_time_limit_ms, j.dsa_memory_limit_mb, j.dsa_question_mode, j.dsa_blind_mode
        FROM interviews i
        LEFT JOIN jobs j ON i.job_id = j.id
        WHERE i.token_hash = ? OR i.id = ?
      `,
          )
          .get(tokenHash, token);
        if (interview && (await hiringBlocked(res, interview.job_id))) return;
        if (!interview || !permitsCompiler(interview, lang)) {
          return res
            .status(403)
            .json({ error: 'This compiler language is not enabled for the interview.' });
        }
        const current = await readInterviewSession(token);
        if (current.interview.state !== 'in_progress')
          return res.status(409).json({ error: 'The coding session is closed.' });
        const ids = String(interview.leetcode_problem || '')
          .split(',')
          .map((x) => x.trim())
          .filter((x) => x && x !== 'None');
        const assigned = ids.slice(
          0,
          Math.min(20, Number(interview.dsa_questions_count) || ids.length),
        );
        if (
          assigned.length &&
          !assigned.some(
            (id) =>
              id === String(problemId) ||
              (!customSuite &&
                catalogMeta &&
                getLeetCodeProblem(id, { includeTests: false })?.id === catalogMeta.id),
          )
        )
          return res.status(403).json({ error: 'Choose an assigned problem.' });
        if (interview) {
          if (interview.dsa_time_limit_ms) timeLimitMs = Number(interview.dsa_time_limit_ms);
          if (interview.dsa_memory_limit_mb) memoryLimitMb = Number(interview.dsa_memory_limit_mb);
          if (interview.dsa_question_mode) questionMode = interview.dsa_question_mode;
          blindMode = interview.dsa_blind_mode !== 0;
        }
      }

      const customCase = interview ? undefined : req.body.customCase;
      const result = await judgeLeetCodeSolution(String(problemId), lang, code, customSuite, {
        timeLimitMs,
        memoryLimitMb,
        customCase,
        assessment: Boolean(interview),
      });
      if (result.verdict === 'MANUAL_REVIEW' && practice)
        return res.json({
          success: true,
          stored: false,
          message: 'No tests are available. Submit your solution for manual review.',
        });
      if (result.verdict === 'RUNNER_UNAVAILABLE')
        return res.status(422).json({
          error:
            'Runner unavailable for this language. Choose another language or contact the recruiter.',
        });
      const problemTitle =
        customSuite?.title ||
        (catalogMeta
          ? `#${catalogMeta.frontend_id}: ${catalogMeta.title}`
          : `LeetCode #${problemId}`);

      // If an interview session token is provided, persist full evaluation & performance metrics in database
      if (interview && !practice) {
        await changeInterviewSession(token, async ({ interview: record, client }) => {
          if (record.state !== 'in_progress')
            throw Object.assign(new Error('Interview closed.'), { status: 409 });
          const existingDsa =
            typeof record.dsa_result === 'string'
              ? JSON.parse(record.dsa_result)
              : record.dsa_result || {};
          const submissions = { ...(existingDsa.submissions || {}) };
          const entry = {
            problemId: String(problemId),
            problemTitle,
            lang,
            mode: questionMode,
            verdict: result.verdict,
            status: result.status,
            passedCount: result.passedCount,
            totalCount: result.totalCount,
            runtimeMs: result.runtimeMs,
            timeLimitMs: result.timeLimitMs || timeLimitMs,
            memoryMb: result.memoryMb,
            memoryLimitMb: result.memoryLimitMb || memoryLimitMb,
            code: code.slice(0, 100000),
            error: result.error ? String(result.error).slice(0, 800) : null,
            timestamp: new Date().toISOString(),
          };
          submissions[String(catalogMeta?.id || problemId)] = entry;

          const subList = Object.values(submissions);
          const totalPassed = subList.reduce((acc, s) => acc + (Number(s.passedCount) || 0), 0);
          const totalCases = subList.reduce((acc, s) => acc + (Number(s.totalCount) || 0), 0);
          const dsaSummary = {
            ...entry,
            passedCount: subList.length > 1 ? totalPassed : entry.passedCount,
            totalCount: subList.length > 1 ? totalCases : entry.totalCount,
            verdict:
              subList.length > 1
                ? subList.every((s) => s.verdict === 'ACCEPTED')
                  ? 'ACCEPTED'
                  : subList.find((s) => s.verdict !== 'ACCEPTED').verdict
                : entry.verdict,
            submissions,
          };

          const args = [JSON.stringify(dsaSummary), code.slice(0, 100000), lang, record.id];
          if (client)
            await client.query(
              'UPDATE interviews SET dsa_result=$1,code_draft=$2,code_lang=$3 WHERE id=$4',
              args,
            );
          db.prepare('UPDATE interviews SET dsa_result=?,code_draft=?,code_lang=? WHERE id=?').run(
            ...args,
          );
        });
      }

      if (result.verdict === 'MANUAL_REVIEW')
        return res.json({ success: true, stored: true, message: 'Submitted for manual review.' });
      if (blindMode) {
        return res.json({
          success: true,
          blindMode: true,
          stored: !practice,
          problemId: String(problemId),
          lang,
          timestamp: new Date().toISOString(),
          message: practice
            ? 'Tests ran. Results are hidden. Submit to record this solution.'
            : 'Solution submitted. Results are visible to your recruiter.',
        });
      }

      {
        const { status, verdict, passedCount, totalCount, runtimeMs } = result;
        return res.json({
          success: true,
          stored: Boolean(interview) && !practice,
          blindMode: false,
          result: { status, verdict, passedCount, totalCount, runtimeMs },
        });
      }
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      console.error('[Judge Error]:', err);
      res.status(500).json({ error: err.message || 'Judge execution failed' });
    }
  });
}
