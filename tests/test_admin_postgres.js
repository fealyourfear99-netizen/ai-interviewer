import { ensurePgJobsAndQBankSchema } from '../backend/src/services/sync/jobs.js';
import { subject } from '../backend/src/privacy/store.js';
import { db, initDatabase } from '../backend/src/db/database.js';
import { postgresHistorySchema } from '../backend/src/services/security/loginHistory.js';
import { signToken } from '../backend/src/auth/auth.js';
import { billingRouter, fulfillPaidOrder } from '../backend/src/billing/billingRoutes.js';
// Run explicitly with a test DATABASE_URL. No fixtures enter public tables.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import express from 'express';
import { getPostgresPool } from '../backend/src/db/postgres.js';
import { adminRouter } from '../backend/src/admin/adminRoutes.js';
import { pendingAdmin } from '../backend/src/admin/adminAccess.js';
import { teamRows, changeMember } from '../backend/src/admin/adminTeam.js';
import { createInvitation, registerInvitedAdmin } from '../backend/src/admin/adminInvitations.js';
import {
  generateAndSendAdminOtp,
  verifyAdminOtp,
} from '../backend/src/services/security/adminOtpService.js';
import { refreshSettings } from '../backend/src/services/platform/platformConfigService.js';
if (!process.env.DATABASE_URL || process.env.NODE_ENV !== 'test')
  throw Error('Test database required');
assert.equal(db.name, ':memory:', 'Run with TEST_SQLITE_IN_MEMORY=1');
initDatabase();
const pool = getPostgresPool();
const client = await pool.connect();
const release = client.release.bind(client);
const http = global.fetch;
let server;
try {
  await client.query('BEGIN');
  await client.query('SET LOCAL search_path TO pg_temp');
  if (
    !(await client.query("SELECT to_regclass('public.login_history') AS existing")).rows[0].existing
  ) {
    await client.query(postgresHistorySchema);
  }
  const tables = [
    'login_history',
    'flexhire_age',
    'users',
    'organizations',
    'admin_invites',
    'admin_team',
    'admin_access',
    'admin_otps',
    'platform_activities',
    'platform_settings',
    'jobs',
    'candidates',
    'interviews',
    'reports',
    'feedbacks',
    'billing_orders',
    'billing_coupons',
    'billing_events',
    'site_pages',
    'resources',
    'turns',
    'usage_events',
    'proctor_snapshots',
  ];
  await client.query(
    tables
      .map((t) => 'CREATE TEMP TABLE ' + t + ' (LIKE public.' + t + ' INCLUDING ALL);')
      .join('\n'),
  );
  await ensurePgJobsAndQBankSchema(client);
  const migration = readFileSync(
    new URL('../backend/src/db/migrations/admin-security.sql', import.meta.url),
    'utf8',
  );
  await client.query(migration);
  await client.query(migration);
  pool.query = (sql, args) => client.query(sql, args);
  pool.connect = async () => ({
    query: (sql, args) =>
      client.query(
        {
          BEGIN: 'SAVEPOINT test',
          COMMIT: 'RELEASE SAVEPOINT test',
          ROLLBACK: 'ROLLBACK TO SAVEPOINT test',
        }[sql] || sql,
        args,
      ),
    release() {},
  });
  const email = 'owner@example.test';
  process.env.ADMIN_EMAIL = email;
  process.env.EMAIL_PROVIDER = 'resend';
  process.env.RESEND_API_KEY = 'test-delivery';
  let code;
  global.fetch = async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails');
    const mail = JSON.parse(options.body);
    code =
      mail.html.match(/class="otp-code">(\d{6})</)?.[1] ||
      mail.html.match(/<strong>([A-F0-9]+)<\/strong>/)?.[1];
    return Response.json({ id: 'test' });
  };
  const app = express();
  app.use(express.json());
  app.use('/api/admin', adminRouter);
  app.use('/billing', billingRouter);
  server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const call = async (token, path, body, method = body ? 'POST' : 'GET') => {
    const response = await http(
      'http://127.0.0.1:' +
        server.address().port +
        (path.startsWith('billing/') ? '/' : '/api/admin/') +
        path,
      {
        method,
        headers: { authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(45000),
      },
    );
    assert.match(response.headers.get('content-type') || '', /json/, path + ' ' + response.status);
    const data = await response.json();
    assert.ok(response.ok, path + ' ' + response.status + ' ' + data.error);
    return data;
  };
  await refreshSettings();
  await generateAndSendAdminOtp(email);
  assert.ok((await verifyAdminOtp(email, code)).valid);
  assert.ok(!(await verifyAdminOtp(email, code)).valid);
  const invite = await createInvitation(email, 'test');
  await registerInvitedAdmin(invite, [
    'owner',
    'org_platform_admins',
    'Owner',
    '',
    email,
    'unused',
    'TEST',
  ]);
  const pending = pendingAdmin({ id: 'owner', email, role: 'superadmin' });
  await call(pending, 'auth/request-code', {});
  const { token } = await call(pending, 'auth/verify-code', { code });
  assert.ok(token);
  assert.equal(
    (await client.query("SELECT email FROM login_history WHERE portal='Admin'")).rows[0]?.email,
    email,
  );
  const member = 'member@example.test';
  const { inviteToken } = await call(token, 'invites', { email: member, permission: 'developer' });
  await registerInvitedAdmin(inviteToken, [
    'member',
    'org_platform_admins',
    'Test',
    '',
    member,
    'unused',
    'TEST2',
  ]);
  await changeMember('member', 'administrator', email);
  await changeMember('member', 'revoked', email);
  assert.ok(
    (await call(token, 'security-events')).events.some((e) => e.action === 'ACCESS_REVOKED'),
  );
  await call(token, 'settings', { settings: { site_brand_name: 'Demo' } }, 'PUT');
  assert.equal(
    (await teamRows("SELECT value FROM platform_settings WHERE key='site_brand_name'"))[0].value,
    'Demo',
  );
  await call(token, 'pages', { title: 'Sample', slug: 'sample', content: 'Test' });
  await call(token, 'coupons', { code: 'QA100', discountPercent: 100, maxUses: 1 });
  await client.query(`INSERT INTO users (id, org_id, email, full_name, password_hash, role, is_verified, approval_status)
    VALUES ('u','org_platform_admins','recruiter@example.test','Test recruiter','unused','recruiter',1,'approved')`);
  await client.query(
    "INSERT INTO flexhire_age (subject,state,scope,updated) VALUES ($1,'adult','workspace',$2)",
    [subject('workspace', 'u'), Date.now()],
  );
  const workspace = signToken({
    id: 'u',
    email: 'recruiter@example.test',
    org_id: 'org_platform_admins',
    role: 'recruiter',
  });
  const before = await call(workspace, 'billing/balance');
  const order = await call(workspace, 'billing/order', {
    type: 'pay_per_use',
    quantity: 1,
    minutes: 30,
    couponCode: 'QA100',
  });
  assert.equal(order.paidImmediately, true);
  assert.equal((await fulfillPaidOrder(order.orderId)).alreadyPaid, true);
  assert.equal(
    (await call(workspace, 'billing/balance')).creditsRemaining,
    before.creditsRemaining + 1,
  );
  assert.equal((await call(workspace, 'billing/history')).orders[0].id, order.orderId);
  assert.equal((await call(token, 'orders')).orders[0].id, order.orderId);
  console.log('Passed coupon, billing, shared admin orders and idempotent credits');
  for (const path of [
    'stats',
    'users',
    'orders',
    'pages',
    'resources',
    'coupons',
    'activity-tree',
    'activities',
    'audit-logs',
    'interviews',
    'feedbacks',
    'plans',
    'auth/otps',
    'team',
    'access',
  ]) {
    await call(token, path);
    console.log('Passed', path);
  }
} finally {
  global.fetch = http;
  server?.close();
  await client.query('ROLLBACK');
  release();
  await pool.end();
}
