import { summarizeSubmissions } from '../services/judge/metrics.js';
import { changeInterviewSession } from '../interview/sessionStore.js';
import crypto from 'crypto';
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

      const custom = String(problemId).startsWith('cprob_');
      const catalogMeta = !custom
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
        SELECT i.id, i.job_id, i.dsa_result, j.org_id, j.terminal_required, j.leetcode_problem, j.compiler_languages, j.dsa_time_limit_ms, j.dsa_memory_limit_mb, j.dsa_question_mode, j.dsa_blind_mode
        FROM interviews i
        JOIN jobs j ON i.job_id = j.id
        JOIN candidates c ON c.id=i.candidate_id AND c.org_id=j.org_id
        WHERE i.token_hash = ?
      `,
          )
          .get(tokenHash);
        if (interview && (await hiringBlocked(res, interview.job_id))) return;
        if (!interview || !permitsCompiler(interview, lang)) {
          return res
            .status(403)
            .json({ error: 'This compiler language is not enabled for the interview.' });
        }
        if (interview) {
          timeLimitMs = Number(interview.dsa_time_limit_ms) || 2000;
          memoryLimitMb = Number(interview.dsa_memory_limit_mb) || 256;
          if (interview.dsa_question_mode) questionMode = interview.dsa_question_mode;
          blindMode = interview.dsa_blind_mode !== 0;
        }
      }

      const customSuite = loadCustomProblemMeta(problemId, interview?.org_id);
      if (
        custom &&
        (!customSuite ||
          !String(interview?.leetcode_problem || '')
            .split(',')
            .map((id) => id.trim())
            .includes(String(problemId)))
      ) {
        return res.status(404).json({ error: 'Problem not found.' });
      }
      const customCase = interview ? undefined : req.body.customCase;
      const result = await judgeLeetCodeSolution(String(problemId), lang, code, customSuite, {
        timeLimitMs,
        memoryLimitMb,
        customCase,
        assessment: Boolean(interview),
      });
      const problemTitle =
        customSuite?.title ||
        (catalogMeta
          ? `#${catalogMeta.frontend_id}: ${catalogMeta.title}`
          : `LeetCode #${problemId}`);

      // If an interview session token is provided, persist full evaluation & performance metrics in database
      if (interview) {
        await changeInterviewSession(token, async ({ interview: row, client }) => {
          if (['completed', 'report_ready', 'disqualified'].includes(row.state))
            throw Object.assign(new Error('Interview closed.'), { status: 409 });
          const existing =
            typeof row.dsa_result === 'string' ? JSON.parse(row.dsa_result) : row.dsa_result;
          const submissions = { ...existing?.submissions };
          const entry = {
            problemId: String(problemId),
            problemTitle,
            lang,
            mode: questionMode,
            verdict: result.verdict,
            status: result.status,
            passedCount: result.passedCount,
            matchedCount: result.matchedCount,
            totalCount: result.totalCount,
            runtimeMs: result.runtimeMs,
            timeLimitMs: result.timeLimitMs || timeLimitMs,
            memoryMb: result.memoryMb,
            memoryLimitMb: result.memoryLimitMb || memoryLimitMb,
            code: code.slice(0, 12000),
            error: result.error ? String(result.error).slice(0, 800) : null,
            timestamp: new Date().toISOString(),
          };
          submissions[String(problemId)] = entry;

          const summary = summarizeSubmissions(submissions, {
            timeLimitMs: result.timeLimitMs,
            memoryLimitMb: result.memoryLimitMb,
          });
          const args = [JSON.stringify(summary), code.slice(0, 15000), lang, row.id];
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

      if (result.needsReview) {
        return res.json({
          success: true,
          blindMode,
          stored: Boolean(interview),
          message: interview
            ? 'The runner could not verify your code. Your submission was saved for review.'
            : 'The runner could not verify this run. Try again later.',
        });
      }
      if (blindMode) {
        return res.json({
          success: true,
          blindMode: true,
          stored: true,
          problemId: String(problemId),
          lang,
          timestamp: new Date().toISOString(),
          message:
            'Solution received & evaluated securely on the server. Performance metrics and test results have been stored for your interviewer.',
        });
      }

      res.json({ success: true, blindMode: false, result });
    } catch (err) {
      console.error('[Judge Error]:', err);
      res
        .status(err.status || 500)
        .json({ error: err.status ? err.message : 'Could not save this run. Please retry.' });
    }
  });
}
