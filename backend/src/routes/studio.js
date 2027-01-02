import { studioEvaluations, studioPercentage } from '../interview/studioReport.js';
import { withTransaction } from '../db/postgres.js';
import crypto from 'node:crypto';
import { encryptApiKey, decryptApiKey } from '../keys/vault.js';
import fs from 'node:fs';
import path from 'node:path';
import { requireAuth } from '../auth/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { candidateAllowed } from '../privacy/age.js';
import { hiringBlocked } from '../interview/hiring.js';
import { consentFor } from '../interview/consent.js';
import { changeInterviewSession } from '../interview/sessionStore.js';
import { dispatch, studioRoot } from '../interview/studioWorker.js';
import { commitCompletion } from '../interview/completion.js';
import {
  studioWrite,
  initStudio,
  loadOwnedPlan,
  loadStudio,
  storeStudio,
  runSql,
  pool,
} from '../interview/studioStore.js';

const planners = new Set(
  'quality/outline quality/generate quality/review status draft chat parse generate catalog examples repository run proposal turn verify-code create-code followup jd/analyze jd/questions jd/map formats/recommend formats/choices formats/sql workspaces workspaces/hint resume/skills'.split(
    ' ',
  ),
);
const reads = new Set(['status', 'workspaces']);
const choices = new Set(['start', 'clock', 'ready', 'recover', 'checkpoint', 'practice', 'answer']);
const scope = (req) =>
  crypto
    .createHash('sha256')
    .update(JSON.stringify([req.user.org_id, req.user.id, req.body.tab]))
    .digest('hex');
const fail = (status, message) => {
  throw Object.assign(Error(message), { status });
};
const safe = (fn) => async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    await fn(req, res);
  } catch (e) {
    res.locals.incidentCause = e;
    res.status(e.status || 503).json({
      error: e.status ? e.message : 'Could not save or open this interview. Please retry.',
    });
  }
};
export async function preparePlan(req) {
  const { data, state } = await dispatch({
    path: 'approve',
    body: req.body.studioPlan,
    scope: scope(req),
  });
  await initStudio();
  const hiring = {};
  for (const key of [
    'purpose',
    'qualifications',
    'experience_required',
    'skills',
    'jd_text',
    'assessment_rules',
    'category',
    'tools',
  ]) {
    const v = req.body.studioPlan.hiring?.[key];
    if (typeof v === 'string') hiring[key] = v.trim().slice(0, key === 'jd_text' ? 5000 : 500);
  }
  state.plan = { ...req.body.studioPlan, hiring };
  const skills = [
    ...new Set([
      ...Object.values(state.room.skillNames),
      ...Object.values(state.room.questionSkills),
      ...state.room.skills.map((x) => x[0]),
    ]),
  ];
  req.body = {
    title: data.role,
    jd_text:
      'Interview for ' +
      data.role +
      '. ' +
      data.items
        .map((x) => x.section)
        .filter(Boolean)
        .join(' · '),
    ...hiring,
    skills: hiring.skills || skills.join(', ') || data.role,
    interview_type: data.items.some((x) => x.kind === 'code')
      ? 'coding'
      : data.items.some((x) => x.mode === 'written')
        ? 'written'
        : 'technical',
    max_minutes: data.durationMinutes,
    max_questions: data.items.length,
    question_mode: 'prompt_studio',
    custom_questions: data.items.map((q) => q.text).join('\n'),
    terminal_required: data.items.some((x) =>
      ['code', 'debug', 'hybrid', 'sql', 'notebook'].includes(x.mode),
    ),
    word_editor_required: data.items.some((x) => x.mode === 'written'),
    compiler_languages: 'javascript,sql,python',
  };
  return state;
}

function assets(req, res) {
  const file = req.params.file;
  if (!/^[a-zA-Z0-9_-]+\.(?:html|js|json|woff2|svg|css)$/.test(file)) return res.sendStatus(404);
  const source = path.join(studioRoot, 'static', file);
  if (!fs.existsSync(source)) return res.sendStatus(404);
  res.set('Cache-Control', 'no-store');
  res.set('X-Frame-Options', 'SAMEORIGIN');
  res.set('Referrer-Policy', 'no-referrer');
  res.set('X-Content-Type-Options', 'nosniff');
  res.set(
    'Content-Security-Policy',
    file === 'kernel.html'
      ? "default-src 'none'; script-src 'nonce-localKernel' blob: 'unsafe-eval'; worker-src blob:; frame-ancestors 'self'"
      : "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'",
  );
  if (!/\.(html|css|js)$/.test(file)) return res.sendFile(source, { dotfiles: 'allow' });
  let text = fs.readFileSync(source, 'utf8');
  if (file.endsWith('.html')) {
    text = text.replace(/(src|href)="\//g, '$1="/api/studio/assets/');
    if (file !== 'kernel.html')
      text = text.replace('<head>', '<head><script src="/api/studio/assets/website.js"></script>');
  }
  if (file.endsWith('.css')) text = text.replaceAll("url('/", "url('/api/studio/assets/");
  if (file.endsWith('.js'))
    text = text
      .replaceAll("'/kernel.html'", "'/api/studio/assets/kernel.html'")
      .replaceAll("'/problems.json'", "'/api/studio/assets/problems.json'")
      .replaceAll("'/pdfjs/", "'/api/studio/pdfjs/")
      .replaceAll("'/python/", process.env.VERCEL ? "'/studio-runtime/" : "'/api/studio/python/");
  res.type(file.split('.').pop()).send(text);
}

async function saveFinished(session, state, version) {
  const r = state.room.reports[0];
  if (!r) fail(409, 'No report yet. Retry submission.');
  const safeReport = {
    overall_score: null,
    candidate_verdict: 'Review required',
    recommendation: 'Pending reviewer assessment',
    summary: 'Prompt interview complete. Open Performance review for evidence and grading.',
    assessment_type: 'studio',
    question_evaluations: studioEvaluations(r.responses),
  };
  await commitCompletion(session, {
    report: safeReport,
    model: 'prompt_studio',
    studioWrite: studioWrite(session.interview.job_id, session.interview.id, state, version),
  });
}

export function registerStudio(app) {
  const limit = createRateLimiter({
    windowMs: 60000,
    max: 150,
    keyPrefix: 'studio',
    message: 'Please wait before retrying.',
  });
  app.get('/api/studio/assets/:file', assets);
  app.get('/api/studio/pdfjs/:file', (req, res) => {
    if (!['pdf.mjs', 'pdf.worker.mjs'].includes(req.params.file)) return res.sendStatus(404);
    res.sendFile(path.resolve(studioRoot, '../node_modules/pdfjs-dist/build', req.params.file), {
      dotfiles: 'allow',
    });
  });
  app.get('/api/studio/python/:file', (req, res) => {
    if (
      ![
        'pyodide.asm.js',
        'pyodide.asm.wasm',
        'python_stdlib.zip',
        'pyodide-lock.json',
        'pyodide.js',
      ].includes(req.params.file)
    )
      return res.sendStatus(404);
    res.sendFile(path.join(studioRoot, 'runtime/node_modules/pyodide', req.params.file), {
      dotfiles: 'allow',
    });
  });
  app.post(
    '/api/studio/plan',
    requireAuth,
    limit,
    safe(async (req, res) => {
      const { route, body, event } = req.body;
      if (!planners.has(route)) fail(404, 'Unknown studio action.');
      const result = await dispatch({
        path: route,
        scope: scope(req),
        event: typeof event === 'string' ? event.slice(0, 80) : '',
        body: reads.has(route) ? null : body || {},
      });
      res.json(result.data);
    }),
  );
  app.post(
    '/api/studio/review/:job',
    requireAuth,
    limit,
    safe(async (req, res) => {
      const { route, body = {} } = req.body,
        job = req.params.job;
      if (
        ![
          'rehearse',
          'load',
          'resume/reports',
          'resume/grade',
          'resume/correct',
          'resume/related',
        ].includes(route)
      )
        fail(404, 'Unknown action.');
      await initStudio();
      const reviewStart = performance.now();
      const plan = route === 'rehearse' ? await loadOwnedPlan(job, req.user.org_id) : null;
      const [owned] =
        route === 'rehearse'
          ? [plan]
          : await runSql(
              pool(),
              'SELECT id FROM jobs WHERE id=? AND org_id=? AND question_mode=?',
              [job, req.user.org_id, 'prompt_studio'],
            );
      if (!owned) fail(404, 'Interview unavailable.');
      if (route === 'rehearse') {
        const { action, ticket } = req.body;
        if (!choices.has(action) && action !== 'website') fail(404, 'Unknown preview action.');
        if (!plan || typeof req.body.tab !== 'string') fail(404, 'Preview unavailable.');
        // Only the recruiter tab holds this short-lived attempt. Never write candidate records.
        const owner = scope(req);
        const state = { room: plan.state.room };
        let expires = Date.now() + 7200000;
        if (!['website', 'start'].includes(action)) {
          let saved;
          try {
            saved = JSON.parse(decryptApiKey(ticket));
          } catch {
            fail(409, 'Restart this preview.');
          }
          if (
            saved.kind !== 'rehearsal' ||
            saved.job !== job ||
            saved.version !== plan.version ||
            saved.owner !== owner ||
            saved.expires <= Date.now()
          )
            fail(409, 'Restart this preview.');
          expires = saved.expires;
          Object.assign(state, { attempt: saved.attempt, offset: saved.offset });
        }
        const runtimeStart = performance.now();
        const result = await dispatch({
          path: 'candidate/' + action,
          scope: owner,
          openNext: action === 'answer' && req.body.openNext === true,
          state,
          body: action === 'website' ? null : body,
        });
        const { attempt, offset, room } = result.state;
        const data = result.data;
        if (action === 'answer') {
          data.previewTiming = {
            setup: Math.round(runtimeStart - reviewStart),
            runtime: Math.round(performance.now() - runtimeStart),
          };
        }
        if (action === 'website') data.rehearsal = true;
        if (data.question) data.draftScope = owner;
        if (attempt?.done) {
          const report = room.reports.at(-1);
          data.rehearsalReport = {
            responses: report.responses,
            criteria: report.performance?.criteria || [],
            turns: report.memory?.turns || [],
          };
        }
        return res.json({
          data,
          ticket:
            attempt && !attempt.done
              ? encryptApiKey(
                  JSON.stringify({
                    kind: 'rehearsal',
                    job,
                    version: plan.version,
                    owner,
                    expires,
                    attempt,
                    offset,
                  }),
                )
              : null,
        });
      }
      if (route === 'load') return res.json((await loadStudio(job))?.state.plan);
      if (route === 'resume/reports') {
        const ids = await runSql(
          pool(),
          "SELECT s.id,c.name FROM studio_records s JOIN interviews i ON i.id=s.interview_id LEFT JOIN candidates c ON c.id=i.candidate_id WHERE s.job_id=? AND i.state='report_ready' ORDER BY i.ended_at DESC LIMIT 20",
          [job],
        );
        const reports = [];
        for (const { id, name } of ids) {
          const record = await loadStudio(id);
          const r = record?.state.room.reports[0];
          if (r) reports.push({ ...r, candidateName: name, recordId: id });
        }
        return res.json(reports);
      }
      const id = route === 'resume/related' ? job : body.recordId;
      if (!id) fail(400, 'Select a submitted interview.');
      const [match] = await runSql(
        pool(),
        'SELECT id FROM studio_records WHERE job_id=? AND id=?',
        [job, id],
      );
      if (!match) fail(404, 'No matching attempt.');
      const record = await loadStudio(id);
      const result = await dispatch({ path: route, scope: scope(req), state: record.state, body });
      if (route === 'resume/grade') {
        const grade = result.data;
        const report = result.state.room.reports.find((r) => r.attemptId === body.attemptId);
        if (!report) fail(404, 'No matching submission.');
        const saveGrade = async (client) => {
          const [row] = await runSql(
            client,
            "SELECT json FROM reports WHERE interview_id=? AND model='prompt_studio'",
            [id],
          );
          if (!row) fail(409, 'Report not ready. Refresh and retry.');
          const summary = typeof row.json === 'string' ? JSON.parse(row.json) : row.json;
          summary.overall_score = grade.maximum
            ? studioPercentage((100 * grade.score) / grade.maximum)
            : null;
          summary.summary = 'Reviewer score saved. ' + grade.pending + ' ungraded submissions.';
          summary.assessment_type = 'studio';
          summary.question_evaluations = studioEvaluations(report.responses, grade.outcomes);
          await storeStudio(job, id, result.state, record.version, client);
          const rows = await runSql(
            client,
            "UPDATE reports SET json=? WHERE interview_id=? AND model='prompt_studio' RETURNING id",
            [JSON.stringify(summary), id],
          );
          if (!rows.length) fail(409, 'Report changed. Refresh and retry.');
        };
        if (pool()) await withTransaction(saveGrade);
        else await saveGrade(null);
      } else if (route !== 'resume/related') {
        await storeStudio(job, id, result.state, record.version);
      }
      res.json(result.data);
    }),
  );
  app.post(
    '/api/studio/candidate',
    limit,
    safe(async (req, res) => {
      const { token, route, body } = req.body;
      if (typeof token !== 'string' || !token || typeof route !== 'string')
        fail(400, 'Missing invitation.');
      const action = route.replace(/^candidate\//, '');
      if (!choices.has(action) && action !== 'website' && route !== 'workspaces/hint')
        fail(404, 'Unknown action.');
      await initStudio();
      const data = await changeInterviewSession(
        token,
        async (session) => {
          const { interview: i, client } = session;
          if (!consentFor(i) || !(await candidateAllowed(i)))
            fail(403, 'Complete the interview checks first.');
          if (await hiringBlocked(res, i.job_id)) return;
          const record = await loadStudio(i.id, client);
          if (i.state === 'report_ready' && record?.state.attempt?.done)
            return record.state.attempt.receipt;
          if (i.state !== 'in_progress') fail(409, 'This interview is closed.');
          const plan = record || (await loadStudio(i.job_id, client));
          if (!plan) fail(404, 'Prompt interview unavailable.');
          if (!record && action === 'start') delete plan.state.plan;
          if (action === 'website' && record?.state.attempt) {
            const info = await dispatch({
              path: 'candidate/website',
              scope: i.id,
              body: null,
              state: plan.state,
            });
            return res.json({ ...info.data, resuming: true });
          }
          if (route === 'workspaces/hint') {
            const a = record?.state.attempt;
            const question = a?.queue?.[a.index];
            if (
              !question ||
              a.ready !== a.turn ||
              body?.turn !== a.turn ||
              !['repo', 'sql', 'whiteboard', 'notebook', 'code', 'debug', 'hybrid'].includes(
                question.mode,
              )
            )
              fail(409, 'Open an active task to request a hint.');
            const step = a.hintUsage?.turn === a.turn ? a.hintUsage.count : 0;
            if (step >= 2) fail(429, 'Both hints have been used.');
            const hint = await dispatch({
              path: route,
              scope: i.id,
              body: { mode: question.mode, text: question.text, step },
            });
            a.hintUsage = { turn: a.turn, count: step + 1 };
            await storeStudio(i.job_id, i.id, record.state, record.version, client);
            return { ...hint.data, count: step + 1 };
          }
          const result = await dispatch({
            path: 'candidate/' + action,
            scope: i.id,
            openNext: action === 'answer' && req.body.openNext === true,
            body: action === 'website' ? null : body || {},
            state: plan.state,
          });
          if (result.state.attempt && action !== 'website' && action !== 'practice') {
            if (result.state.attempt.done)
              await saveFinished(session, result.state, record?.version);
            else await storeStudio(i.job_id, i.id, result.state, record?.version, client);
          }
          if (result.data.question) {
            const usage = result.state.attempt?.hintUsage;
            result.data.hintsUsed = usage?.turn === result.data.turn ? usage.count : 0;
            result.data.draftScope = crypto.createHash('sha256').update(i.id).digest('hex');
          }
          return result.data;
        },
        { includeTurns: false },
      );
      if (!res.headersSent) res.json(data);
    }),
  );
}
