import { BUILTIN_PROBLEMS } from './builtinProblems.js';
import { db } from '../../db/database.js';
import { ensureBuiltInLeetCodeSeeded } from './manage.js';

function formatProblemRow(row, { includeTests = false } = {}) {
  if (!row) return null;
  let topics = [];
  let examples = [];
  let starter = {};
  let buggy_starter = {};
  let test_cases = [];
  let function_name = {};
  try {
    topics = JSON.parse(row.topics_json || '[]');
  } catch {}
  try {
    examples = JSON.parse(row.examples_json || '[]');
  } catch {}
  try {
    starter = JSON.parse(row.starter_json || '{}');
  } catch {}
  try {
    buggy_starter = JSON.parse(row.buggy_starter_json || '{}');
  } catch {}
  try {
    function_name = JSON.parse(row.function_name_json || '{}');
  } catch {}
  if (includeTests) {
    try {
      // Existing installs seed with INSERT OR IGNORE. Use the current fixtures
      // for bundled problems while preserving tests for imported problems.
      const bundled = row.source === 'builtin' && BUILTIN_PROBLEMS.find((p) => p.id === row.id);
      test_cases = bundled?.cases ?? JSON.parse(row.test_cases_json || '[]');
    } catch {}
  }

  // Strictly NO hints and NO company tags returned
  const out = {
    id: row.id,
    frontend_id: row.frontend_id,
    slug: row.slug,
    title: row.title,
    difficulty: row.difficulty,
    topics,
    category: row.category,
    description: row.description,
    constraints: row.constraints || '',
    examples,
    starter,
    buggy_starter,
    function_name,
    time_limit_ms: row.time_limit_ms || 2000,
    memory_limit_mb: row.memory_limit_mb || 256,
    source: row.source || 'builtin',
  };
  if (includeTests) out.test_cases = test_cases;
  return out;
}

export function getLeetCodeTopics() {
  ensureBuiltInLeetCodeSeeded();
  const rows = db.prepare('SELECT topics_json, difficulty FROM leetcode_problems').all();
  const counts = new Map();
  const diffCounts = { Easy: 0, Medium: 0, Hard: 0 };

  for (const r of rows) {
    if (diffCounts[r.difficulty] !== undefined) diffCounts[r.difficulty]++;
    try {
      const list = JSON.parse(r.topics_json || '[]');
      for (const t of list) {
        counts.set(t, (counts.get(t) || 0) + 1);
      }
    } catch {}
  }

  const topics = Array.from(counts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  return { total: rows.length, difficulties: diffCounts, topics };
}

export function listLeetCodeProblems({
  search = '',
  topic = '',
  difficulty = '',
  page = 1,
  limit = 30,
} = {}) {
  ensureBuiltInLeetCodeSeeded();
  const where = [];
  const params = [];

  if (difficulty && ['Easy', 'Medium', 'Hard'].includes(difficulty)) {
    where.push('difficulty = ?');
    params.push(difficulty);
  }
  if (topic) {
    where.push('topics_json LIKE ?');
    params.push(`%"${topic}"%`);
  }
  if (search) {
    const clean = search.trim();
    const numeric = /^\d+$/.test(clean) ? Number(clean) : null;
    if (numeric !== null) {
      where.push('(frontend_id = ? OR LOWER(title) LIKE ? OR LOWER(slug) LIKE ?)');
      params.push(numeric, `%${clean.toLowerCase()}%`, `%${clean.toLowerCase()}%`);
    } else {
      where.push('(LOWER(title) LIKE ? OR LOWER(slug) LIKE ? OR LOWER(topics_json) LIKE ?)');
      const pat = `%${clean.toLowerCase()}%`;
      params.push(pat, pat, pat);
    }
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 30));
  const safePage = Math.max(1, Number(page) || 1);
  const offset = (safePage - 1) * safeLimit;

  const totalRow = db
    .prepare(`SELECT COUNT(*) as c FROM leetcode_problems ${clause}`)
    .get(...params);
  const total = totalRow?.c || 0;
  const rows = db
    .prepare(
      `
    SELECT * FROM leetcode_problems ${clause}
    ORDER BY frontend_id ASC
    LIMIT ? OFFSET ?
  `,
    )
    .all(...params, safeLimit, offset);

  return {
    items: rows.map((r) => formatProblemRow(r, { includeTests: false })),
    total,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.max(1, Math.ceil(total / safeLimit)),
  };
}

export function getLeetCodeProblem(idOrSlug, { includeTests = false } = {}) {
  ensureBuiltInLeetCodeSeeded();
  const key = String(idOrSlug || '').trim();
  if (!key) return null;
  const row = db
    .prepare(
      'SELECT * FROM leetcode_problems WHERE id = ? OR slug = ? OR CAST(frontend_id AS TEXT) = ?',
    )
    .get(key, key, key);
  return formatProblemRow(row, { includeTests });
}
