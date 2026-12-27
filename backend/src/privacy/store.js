import { createHash, createHmac } from 'node:crypto';
import { db, isPostgresConfigured } from '../db/database.js';
import { adminStore as sql } from '../db/adminStore.js';

export const digest = (value) => createHash('sha256').update(value).digest('hex');
export const subject = (scope, id) => digest(JSON.stringify([scope, id]));
export const allowed = (row) => ['adult', 'approved'].includes(row?.state);
export const origin = () => {
  const url = new URL(
    process.env.PUBLIC_APP_URL || process.env.APP_URL || 'https://www.flexhire.live',
  );
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname))
    throw new Error('Invalid public app URL');
  return url.origin;
};

const schema = `
CREATE TABLE IF NOT EXISTS flexhire_optouts (
 mailbox TEXT PRIMARY KEY, opted_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS flexhire_age (
 subject TEXT PRIMARY KEY, state TEXT NOT NULL, scope TEXT NOT NULL,
 request_id TEXT UNIQUE, parent_hash TEXT, link_hash TEXT UNIQUE, expires BIGINT,
 verification TEXT UNIQUE, updated BIGINT NOT NULL, consent_at BIGINT, version TEXT NOT NULL DEFAULT '1'
);`;
// PostgreSQL uses the migration, never DDL on a login or mail request.
let initialized = false;
export function ready() {
  if (isPostgresConfigured() || initialized) return;
  if (process.env.VERCEL) throw new Error('Persistent privacy storage required');
  db.exec(schema);
  initialized = true;
}
export async function ageRecord(key) {
  await ready();
  return sql.get('SELECT * FROM flexhire_age WHERE subject=?', key);
}
export function mailbox(email) {
  const secret =
    process.env.EMAIL_PREFERENCE_SECRET ||
    process.env.JWT_SECRET ||
    process.env.ENCRYPTION_MASTER_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret && (process.env.VERCEL || process.env.NODE_ENV === 'production'))
    throw new Error('Email preference key missing');
  return createHmac('sha256', secret || 'local-test-only')
    .update('mail-preferences:' + email.trim().toLowerCase())
    .digest('hex');
}
export const unsubscribeLink = (email) => origin() + '/api/privacy/unsubscribe/' + mailbox(email);
export async function optedOut(email) {
  await ready();
  return !!(await sql.get('SELECT 1 FROM flexhire_optouts WHERE mailbox=?', mailbox(email)));
}
export async function unsubscribe(key) {
  await ready();
  await sql.run(
    'INSERT INTO flexhire_optouts(mailbox,opted_at) VALUES(?,?) ON CONFLICT(mailbox) DO NOTHING',
    key,
    Date.now(),
  );
}
export async function workspaceAccess(req, res, next) {
  if (!req.user?.id || !req.user.org_id || req.user.type)
    return res.status(403).json({ error: 'Workspace sign-in required.' });
  if (!allowed(await ageRecord(subject('workspace', req.user.id)))) {
    res.locals.accessReason = 'workspaceAge';
    return needsAge(res);
  }
  return next();
}
export const needsAge = (res) =>
  res.status(403).json({ code: 'AGE_REQUIRED', error: 'Confirm your age before continuing.' });
