import { db, isPostgresConfigured } from './database.js';
import { getPostgresPool, withTransaction } from './postgres.js';

// Keep existing dashboard response types across SQLite and PostgreSQL.
function pgSql(sql) {
  let index = 0;
  return sql
    .replace(/\?/g, () => '$' + ++index)
    .replaceAll("date('now', '-6 days')", 'CURRENT_DATE - 6')
    .replaceAll("date('now')", 'CURRENT_DATE')
    .replaceAll("datetime('now')", 'CURRENT_TIMESTAMP')
    .replaceAll('datetime(expires_at)', 'expires_at')
    .replace(/datetime\('now', '\+(24|48) hours'\)/g, "CURRENT_TIMESTAMP + INTERVAL '$1 hours'")
    .replaceAll(
      "typeof(json_extract(r.json, '$.overall_score')) IN ('integer','real')",
      "jsonb_typeof(r.json->'overall_score')='number'",
    )
    .replaceAll(
      "json_extract(r.json, '$.overall_score')",
      "(CASE WHEN jsonb_typeof(r.json->'overall_score')='number' THEN (r.json->>'overall_score')::numeric END)",
    );
}

async function query(sql, args, method) {
  if (!isPostgresConfigured()) {
    if (process.env.VERCEL) throw new Error('Durable admin storage required');
    return db.prepare(sql)[method](...args);
  }
  const result = await getPostgresPool().query(pgSql(sql), args);
  if (method === 'run') return { changes: result.rowCount };
  for (const row of result.rows) {
    for (const field of result.fields) {
      const value = row[field.name];
      if (value == null) continue;
      if ([20, 1700].includes(field.dataTypeID)) row[field.name] = Number(value);
      // Recruiter forms expect raw multiline text for string-valued JSON job fields.
      if (
        [114, 3802].includes(field.dataTypeID) &&
        !(
          typeof value === 'string' && ['custom_questions', 'assessment_rules'].includes(field.name)
        )
      ) {
        row[field.name] = JSON.stringify(value);
      }
      if (field.dataTypeID === 1082) row[field.name] = value.toISOString().slice(0, 10);
    }
  }
  return method === 'all' ? result.rows : result.rows[0];
}

export const adminStore = {
  all: (sql, ...args) => query(sql, args, 'all'),
  get: (sql, ...args) => query(sql, args, 'get'),
  run: (sql, ...args) => query(sql, args, 'run'),
};
// Apply guarded mutations as one transaction on either database.
export async function writeBatch(steps) {
  if (!isPostgresConfigured() && process.env.VERCEL) throw new Error('Durable storage required');
  const check = (required, count) => {
    if (required && !count) throw new Error('WRITE_CONFLICT');
  };
  if (isPostgresConfigured())
    return withTransaction(async (client) => {
      for (const [sql, args, required] of steps) {
        const result = await client.query(pgSql(sql), args);
        check(required, result.rowCount);
      }
    });
  db.transaction(() => {
    for (const [sql, args, required] of steps)
      check(required, db.prepare(sql).run(...args).changes);
  })();
}
