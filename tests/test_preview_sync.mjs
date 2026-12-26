import assert from 'node:assert/strict';
import { db, initDatabase } from '../backend/src/db/database.js';
import { getPostgresPool } from '../backend/src/db/postgres.js';
import { pullFromSupabase, pushToSupabase } from '../backend/src/services/supabaseLiveSync.js';

assert.equal(db.name, ':memory:');
assert.equal(new URL(process.env.DATABASE_URL).pathname, '/flexhire_preview');
initDatabase();
const pool = getPostgresPool();
const client = await pool.connect();
try {
  await client.query('BEGIN');
  pool.query = client.query.bind(client);
  const job = 'job_preview_qa';
  await client.query('UPDATE jobs SET resume_required=0 WHERE id=$1', [job]);
  const pull = await pullFromSupabase();
  assert(pull.success, pull.error);
  assert.equal(
    db.prepare('SELECT resume_required FROM jobs WHERE id=?').get(job).resume_required,
    0,
  );
  const row = db
    .prepare("SELECT id FROM interviews WHERE job_id=? AND state='report_ready' LIMIT 1")
    .get(job);
  assert(row);
  const count = () =>
    db.prepare('SELECT COUNT(*) AS n FROM turns WHERE interview_id=?').get(row.id).n;
  const before = count();
  assert.equal(before, 12);
  db.prepare("UPDATE interviews SET state='created',proctor_logs=? WHERE id=?").run(
    JSON.stringify([{ type: 'consent' }]),
    row.id,
  );
  const push = await pushToSupabase();
  assert(push.success, push.error);
  const result = await pullFromSupabase();
  assert(result.success, result.error);
  assert.equal(count(), before);
  assert.equal(
    db.prepare('SELECT state FROM interviews WHERE id=?').get(row.id).state,
    'report_ready',
  );
  console.log('PASS preview sync, resume setting, JSON arrays, stale state and duplicate turns');
} finally {
  await client.query('ROLLBACK');
  client.release();
  await pool.end();
}
