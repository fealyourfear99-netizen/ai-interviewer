import { db, isPostgresConfigured } from '../db/database.js';
import { getPostgresPool } from '../db/postgres.js';
import { encryptApiKey, decryptApiKey } from '../keys/vault.js';

let ready;
export async function initStudio() {
  if (!ready) {
    const sql =
      'CREATE TABLE IF NOT EXISTS studio_records (id TEXT PRIMARY KEY, job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE, interview_id TEXT UNIQUE REFERENCES interviews(id) ON DELETE CASCADE, version INTEGER NOT NULL, payload TEXT NOT NULL)';
    if (isPostgresConfigured()) {
      ready = getPostgresPool()
        .query('SELECT id,version,job_id,interview_id,payload FROM studio_records LIMIT 0')
        .catch((e) => {
          ready = null;
          throw e;
        });
    } else {
      db.exec(sql);
      db.exec(
        'CREATE TRIGGER IF NOT EXISTS studio_job_cleanup AFTER DELETE ON jobs BEGIN DELETE FROM studio_records WHERE job_id=OLD.id; END; CREATE TRIGGER IF NOT EXISTS studio_interview_cleanup AFTER DELETE ON interviews BEGIN DELETE FROM studio_records WHERE interview_id=OLD.id; END;',
      );
      ready = true;
    }
  }
  await ready;
}
export async function runSql(client, sql, args) {
  if (client) {
    let n = 0;
    return (
      await client.query(
        sql.replace(/\?/g, () => '$' + ++n),
        args,
      )
    ).rows;
  }
  return db.prepare(sql).all(...args);
}
export const pool = () => (isPostgresConfigured() ? getPostgresPool() : null);
export async function loadStudio(id, client = pool()) {
  const [row] = await runSql(client, 'SELECT version,payload FROM studio_records WHERE id=?', [id]);
  if (!row) return null;
  const record = JSON.parse(decryptApiKey(row.payload));
  if (record.id !== id) throw Error('Invalid studio record');
  return { version: row.version, state: record.state };
}
// Private role drafts must never resolve as an approved Studio plan or a candidate attempt.
export const draftId = (job) => 'adaptive:' + job;
export function studioWrite(job, id, state, version) {
  const payload = encryptApiKey(JSON.stringify({ id, state }));
  return version == null
    ? [
        'INSERT INTO studio_records(id, job_id, interview_id, version,payload) VALUES(?,?,?,1,?) ON CONFLICT(id) DO NOTHING RETURNING version',
        [
          id,
          job,
          id === job || id === draftId(job) || id === 'research:' + job ? null : id,
          payload,
        ],
      ]
    : [
        'UPDATE studio_records SET payload=?, version=version+1 WHERE id=? AND version=? RETURNING version',
        [payload, id, version],
      ];
}
export async function storeStudio(job, id, state, version, client = pool()) {
  const rows = await runSql(client, ...studioWrite(job, id, state, version));
  if (!rows.length)
    throw Object.assign(Error('This interview has changed. Reload and retry.'), { status: 409 });
}
