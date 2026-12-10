import crypto from 'node:crypto';
import { db, isPostgresConfigured } from '../db/database.js';
import { getPostgresPool, withTransaction } from '../db/postgres.js';

const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const pg = isPostgresConfigured;
const active = "code_hash = ? AND label = ? AND is_used = 0 AND created_at > datetime('now','-48 hours')";
const activePg = "code_hash = $1 AND label = $2 AND is_used = 0 AND created_at > NOW() - INTERVAL '48 hours'";
let ready;
async function prepareInvites() {
  if (pg()) await (ready ??= getPostgresPool().query('ALTER TABLE admin_invites ENABLE ROW LEVEL SECURITY').catch(err => { ready = undefined; throw err; }));
}

export async function createInvitation(email, issuer, { emailCode = false } = {}) {
  await prepareInvites();
  const token = emailCode ? crypto.randomBytes(8).toString('hex').toUpperCase().match(/.{4}/g).join('-') : crypto.randomBytes(32).toString('hex');
  const values = [crypto.randomUUID(), digest(token), email, issuer];
  const insert = 'INSERT INTO admin_invites(id,code_hash,label,created_by) VALUES ';
  if (pg()) await getPostgresPool().query(insert + '($1,$2,$3,$4)', values);
  else db.prepare(insert + '(?,?,?,?)').run(...values);
  return token;
}

export async function validInvitation(token, email) {
  if (typeof token !== 'string' || !/^(?:[a-f0-9]{64}|[A-F0-9]{4}(?:-[A-F0-9]{4}){3})$/.test(token)) return false;
  await prepareInvites();
  const values = [digest(token), email];
  const sql = 'SELECT id FROM admin_invites WHERE ';
  return pg() ? Boolean((await getPostgresPool().query(sql + activePg, values)).rowCount)
    : Boolean(db.prepare(sql + active).get(...values));
}

export async function registerInvitedAdmin(token, values, insertLocal) {
  const [id, org, name, phone, email, password, uid] = values;
  if (pg()) {
    await withTransaction(async client => {
      const used = await client.query('UPDATE admin_invites SET is_used=1, used_by=$3 WHERE ' + activePg, [digest(token), email, id]);
      if (!used.rowCount) throw new Error('Invitation unavailable.');
      await client.query("INSERT INTO organizations(id,name) VALUES ($1,'Platform Operations') ON CONFLICT(id) DO NOTHING", [org]);
      await client.query("INSERT INTO users(id,org_id,full_name,phone,email,password_hash,admin_uid,role,is_verified) VALUES ($1,$2,$3,$4,$5,$6,$7,'superadmin',1)", [id,org,name,phone,email,password,uid]);
    });
    db.transaction(insertLocal)();
  } else db.transaction(() => {
    if (!db.prepare('UPDATE admin_invites SET is_used=1,used_by=? WHERE ' + active).run(id,digest(token),email).changes) throw new Error('Invitation unavailable.');
    insertLocal();
  })();
}
