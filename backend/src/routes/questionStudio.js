import { randomUUID } from 'node:crypto';
import { requireAuth } from '../auth/auth.js';
import { adminStore as store } from '../db/adminStore.js';
import { assessPlan, requestStudio, studioBrief } from '../interview/studio.js';
import { createRateLimiter } from '../middleware/rateLimit.js';

function enabled() {
  return (
    Boolean(process.env.QUESTION_STUDIO_SIGNING_KEY) &&
    ((process.env.VERCEL_ENV === 'preview' &&
      process.env.VERCEL_GIT_COMMIT_REF === 'codex/current-tree-task') ||
      (!process.env.VERCEL_ENV && !process.env.VERCEL && process.env.NODE_ENV === 'test'))
  );
}
const limit = createRateLimiter({
  keyPrefix: 'question-studio',
  max: 3,
  windowMs: 600000,
  keyGenerator: (req) => req.user.org_id,
});

export function registerStudio(app, generate = requestStudio) {
  const path = '/api/questions/studio';
  app.get(path, requireAuth, (_req, res) =>
    res.set('Cache-Control', 'no-store').json({ enabled: enabled() }),
  );
  app.post(path, requireAuth, limit, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!enabled())
      return res.status(503).json({ error: 'Use the manual import in this workspace.' });
    const { org_id: org, id: user } = req.user;
    const ids = req.body?.exampleIds ?? [];
    if (
      !Array.isArray(ids) ||
      ids.length > 4 ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => typeof id !== 'string' || id.length > 64)
    )
      return res.status(400).json({ error: 'Choose up to four different examples.' });
    const rows = ids.length
      ? await store.all(
          'SELECT id,question,skill FROM org_question_bank WHERE org_id=? AND id IN (' +
            ids.map(() => '?').join(',') +
            ')',
          org,
          ...ids,
        )
      : [];
    if (rows.length !== ids.length)
      return res.status(400).json({ error: 'Check your workspace examples.' });
    let brief;
    try {
      brief = studioBrief(
        req.body,
        ids.map((id) => rows.find((q) => q.id === id)),
      );
    } catch {
      return res.status(400).json({
        error:
          'Add a role, experience, company, short job description and 1–6 skills. Remove contact details, secrets and long examples.',
      });
    }
    const id = randomUUID();
    // Reserve a global trial slot atomically across preview instances. No prompt or guide in audit records.
    const date = new Date().toISOString().slice(0, 10);
    let reserved = false;
    for (let i = 0; i < 10; i++) {
      const slot = 'studio-' + date + '-' + i;
      const r = await store.run(
        "INSERT INTO platform_activities(id,action,actor_id,org_id,entity_type,entity_id) VALUES(?,'studio.started',?,?,'studio',?) ON CONFLICT(id) DO NOTHING",
        slot,
        user,
        org,
        id,
      );
      if (r.changes) {
        reserved = true;
        break;
      }
    }
    if (!reserved)
      return res
        .status(429)
        .json({ error: 'Preview daily limit reached. Use manual import or try tomorrow.' });
    const start = Date.now();
    let plan;
    try {
      plan = assessPlan(await generate(brief, process.env.QUESTION_STUDIO_SIGNING_KEY), brief);
    } catch {
      await store.run(
        "UPDATE platform_activities SET action='studio.failed' WHERE entity_type='studio' AND entity_id=? AND org_id=?",
        id,
        org,
      );
      return res
        .status(502)
        .json({ error: 'The workflow did not return a complete review. Your draft is unchanged.' });
    }
    await store.run(
      "UPDATE platform_activities SET action=?,details=? WHERE entity_type='studio' AND entity_id=? AND org_id=?",
      'studio.' + plan.status,
      JSON.stringify({
        score: plan.score,
        attempts: plan.attempts,
        durationMs: Date.now() - start,
      }),
      id,
      org,
    );
    res.json({ ...plan, id });
  });
  app.post(path + '/:id/feedback', requireAuth, async (req, res) => {
    if (!enabled()) return res.sendStatus(503);
    const decision = req.body?.decision;
    if (!['use', 'revise', 'reject'].includes(decision)) return res.sendStatus(400);
    const { org_id: org, id: user } = req.user;
    const r = await store.run(
      `INSERT INTO platform_activities(id,action,actor_id,org_id,entity_type,entity_id)
 SELECT ?,?,?,?,'studio_feedback',entity_id FROM platform_activities
 WHERE entity_type='studio' AND entity_id=? AND org_id=? AND actor_id=? AND
 (action='studio.ready' OR (action='studio.needs_review' AND ?<>'use'))
 ON CONFLICT(id) DO NOTHING`,
      'review-' + req.params.id,
      'studio.' + decision,
      user,
      org,
      req.params.id,
      org,
      user,
      decision,
    );
    if (!r.changes)
      return res.status(409).json({ error: 'This review is unavailable or already recorded.' });
    res.json({ ok: true });
  });
}

export async function studioStats() {
  if (!enabled()) return null;
  const rows = await store.all(
    "SELECT action,details FROM platform_activities WHERE entity_type IN ('studio','studio_feedback') ORDER BY created_at DESC LIMIT 1000",
  );
  const count = (action) => rows.filter((row) => row.action === 'studio.' + action).length;
  const completed = rows.filter((row) =>
    ['studio.ready', 'studio.needs_review'].includes(row.action),
  );
  const scores = completed.flatMap((row) => {
    try {
      return [JSON.parse(row.details).score].filter(Number.isFinite);
    } catch {
      return [];
    }
  });
  return {
    ready: count('ready'),
    held: count('needs_review'),
    failed: count('failed'),
    used: count('use'),
    revise: count('revise'),
    rejected: count('reject'),
    avg: scores.length ? Math.round(scores.reduce((s, v) => s + v, 0) / scores.length) : null,
  };
}
