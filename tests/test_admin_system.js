import { privateAdmin } from '../backend/src/middleware/privateAdmin.js';
import { randomBytes, createHash } from 'node:crypto';
import { generateKeyPair, SignJWT } from 'jose';
import { adminAccessGate } from '../backend/src/middleware/cloudflareAccess.js';
import { support } from '../backend/src/support/routes.js';
import { help } from '../backend/src/support/help.js';
import { verifyToken } from '../backend/src/auth/auth.js';
let delivered;
import { pendingAdmin } from '../backend/src/admin/adminAccess.js';
import assert from 'assert';
import { createInvitation, validInvitation } from '../backend/src/admin/adminInvitations.js';
import { db, initDatabase } from '../backend/src/db/database.js';
import {
  generateAndSendAdminOtp,
  verifyAdminOtp,
} from '../backend/src/services/security/adminOtpService.js';
import { logActivity, getActivities } from '../backend/src/services/platform/activityService.js';
import { signToken } from '../backend/src/auth/auth.js';
import express from 'express';
import { adminRouter, requireAdmin } from '../backend/src/admin/adminRoutes.js';

console.log('--- Testing Unlimited Multi-Admin Auth & Unique ID System ---\n');

if (process.env.DATABASE_URL || process.env.PGPASSWORD)
  throw Error(
    'Admin system tests require isolated SQLite. Set DATABASE_URL= PGPASSWORD= before running.',
  );
initDatabase();

const createdEmails = [];
const createdUserIds = [];
const createdActivityIds = [];
const app = express();
app.use(express.json());
const { publicKey, privateKey } = await generateKeyPair('RS256');
app.use(
  '/guarded/api/admin',
  adminAccessGate({ CF_ACCESS_TEAM: 'test', CF_ACCESS_AUD: 'admin' }, () => publicKey),
  adminRouter,
);
const assertionFor = (email) =>
  new SignJWT({ email })
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuer('https://test.cloudflareaccess.com')
    .setAudience('admin')
    .setSubject('test')
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(privateKey);

app.use('/api/admin', adminRouter);
app.use('/api/support', support);
const server = await new Promise((resolve) => {
  const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
});
const { port } = server.address();
process.env.EMAIL_PROVIDER = 'resend';
process.env.RESEND_API_KEY = 'test-delivery';
const http = globalThis.fetch;
let ownerCode;
const notices = [];
let inviteMail;
process.env.SUPPORT_EMAIL = 'inbox@example.com';
globalThis.fetch = async (url, options) => {
  if (url === 'https://api.resend.com/emails') {
    const mail = JSON.parse(options.body);
    if (mail.subject === 'Your FlexHire platform admin invitation') inviteMail = mail;
    if (mail.subject.startsWith('FlexHire support ')) {
      notices.push(mail);
      return Response.json({ id: 'notification' });
    }
    delivered = mail.html.match(/class="otp-code">(\d{6})</)?.[1];
    if (mail.subject === 'FlexHire owner sign-in code') {
      assert.deepEqual(mail.to, [process.env.ADMIN_EMAIL]);
      ownerCode = mail.html.match(/<strong>([A-F0-9]+)<\/strong>/)[1];
    }
    return Response.json({ id: 'test' });
  }
  return http(url, options);
};
const baseUrl = `http://127.0.0.1:${port}`;

try {
  async function authenticate(response) {
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.deepEqual(Object.keys(result), ['token']);
    const claims = verifyToken(result.token);
    assert.equal(claims.type, 'admin_session');
    assert.equal(claims.accessCodeVerified, true);
    assert.equal(claims.mfa, undefined);
    return result.token;
  }
  // 1. Verify Clean Database State (No hardcoded seeded admins, unlimited seats)
  console.log('1. Verifying clean database state & unlimited admin setting...');
  const maxSeatsSetting = db
    .prepare("SELECT value FROM platform_settings WHERE key = 'max_admin_seats'")
    .get();
  assert.strictEqual(maxSeatsSetting?.value, 'unlimited', 'max_admin_seats must be unlimited');
  const invites = db.prepare('SELECT * FROM admin_invites').all();
  assert.strictEqual(invites.length, 0, 'Must not pre-seed any hardcoded admin invite codes');
  const seededOldAdmin = db
    .prepare("SELECT id FROM users WHERE email = 'adityavyamawar@gmail.com'")
    .get();
  assert.strictEqual(seededOldAdmin, undefined, 'Must not auto-seed adityavyamawar@gmail.com');
  console.log('   ✓ Clean DB initialization & unlimited admin setting PASSED\n');

  // 2. Test Admin OTP Generation & Verification
  console.log('2. Testing Admin Email OTP Generation & Verification...');
  const testEmail = `otp_unit_${Date.now()}@platform.internal`;
  createdEmails.push(testEmail);
  const otpResult = await generateAndSendAdminOtp(testEmail, 'signup_verify', 'Chief Admin');
  assert(otpResult.success, 'OTP generation must succeed');

  const otpRow = db
    .prepare(
      'SELECT otp_code FROM admin_otps WHERE email = ? AND is_used = 0 ORDER BY created_at DESC LIMIT 1',
    )
    .get(testEmail);
  const activeCode = delivered;
  assert.notEqual(activeCode, otpRow.otp_code);
  assert.equal(otpResult.devOtp, undefined);
  assert(activeCode, 'Active OTP must exist in database');
  assert.strictEqual(activeCode.length, 6, 'OTP must be 6 digits');

  assert.strictEqual(
    (await verifyAdminOtp(testEmail, '000000', 'signup_verify')).valid,
    false,
    'Wrong OTP must be rejected',
  );
  assert.strictEqual(
    (await verifyAdminOtp(testEmail, activeCode, 'signup_verify')).valid,
    true,
    'Correct OTP must be accepted',
  );
  assert.strictEqual(
    (await verifyAdminOtp(testEmail, activeCode, 'signup_verify')).valid,
    false,
    'Used OTP must not be accepted again',
  );
  await generateAndSendAdminOtp(testEmail, 'reset_password');
  const resetCode = delivered;
  for (let n = 0; n < 5; n++)
    assert.equal((await verifyAdminOtp(testEmail, '000000', 'reset_password')).valid, false);
  assert.equal((await verifyAdminOtp(testEmail, resetCode, 'reset_password')).valid, false);
  await generateAndSendAdminOtp(testEmail, 'reset_password');
  db.prepare("UPDATE admin_otps SET expires_at='2000-01-01' WHERE email=?").run(testEmail);
  assert.equal((await verifyAdminOtp(testEmail, delivered, 'reset_password')).valid, false);
  console.log('   ✓ Admin OTP lifecycle (generation, verification, single-use) PASSED\n');

  // 3. Test Unlimited Admin Signup (>3 admins), Readable Unique ID, and Name+ID Login via HTTP
  console.log('3. Testing Unlimited Admin Signups (4 admins) & Name + ID Login Flow...');
  const statusRes = await fetch(`${baseUrl}/api/admin/auth/status`);
  assert.strictEqual(statusRes.status, 200);
  const statusData = await statusRes.json();
  assert.strictEqual(statusData.unlimited, true, 'Auth status must report unlimited admins');

  const priorOwner = process.env.ADMIN_EMAIL;
  process.env.ADMIN_EMAIL = 'founder@example.test';
  db.prepare(
    "INSERT INTO users(id,org_id,email,password_hash,role,is_verified,approval_status) VALUES('owner-count','org_default',?,'unused','recruiter',1,'approved')",
  ).run(process.env.ADMIN_EMAIL);
  const adminCount = async () =>
    (await (await fetch(baseUrl + '/api/admin/auth/status')).json()).registeredAdmins;
  assert.equal(await adminCount(), statusData.registeredAdmins + 1);
  db.prepare("UPDATE users SET role='superadmin' WHERE id='owner-count'").run();
  assert.equal(await adminCount(), statusData.registeredAdmins + 1);
  db.prepare("DELETE FROM users WHERE id='owner-count'").run();
  if (priorOwner) process.env.ADMIN_EMAIL = priorOwner;
  else delete process.env.ADMIN_EMAIL;
  const registeredAdmins = [];
  for (let i = 1; i <= 4; i++) {
    const email = `admin_multi_${i}_${Date.now()}@platform.internal`;
    const fullName = `Admin Tester ${i}`;
    const password = 'StrongPassword123!';
    createdEmails.push(email);

    const post = (route, data) =>
      fetch(baseUrl + '/api/admin/' + route, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
    assert.equal((await post('invites', { email })).status, 401);
    assert.equal((await post('auth/register-request', { fullName, email, password })).status, 403);
    assert.equal(
      (await post('auth/register-verify', { fullName, email, password, otp: '123456' })).status,
      403,
    );
    let inviteToken =
      i === 1
        ? await createInvitation(email, 'fixture-owner')
        : (
            await (
              await fetch(baseUrl + '/api/admin/invites', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: 'Bearer ' + registeredAdmins[0].token,
                },
                body: JSON.stringify({
                  email,
                  ...(i === 2 ? { delivery: 'email' } : {}),
                  permission: i === 3 ? 'administrator' : 'developer',
                }),
              })
            ).json()
          ).inviteToken;
    if (i === 2) {
      assert.equal(inviteToken, undefined);
      assert.deepEqual(inviteMail.to, [email]);
      const link = new URL(inviteMail.html.match(/href="([^"]+)"/)[1]);
      assert.equal(link.pathname, '/admin');
      assert.equal(link.search, '');
      const code = new URLSearchParams(link.hash.slice(1)).get('invite');
      assert.ok(await validInvitation(code, email));
      inviteToken = code.toLowerCase().replaceAll('-', ' ');
    }
    assert.equal(await validInvitation(inviteToken, 'other@example.test'), false);
    const reqRes = await fetch(`${baseUrl}/api/admin/auth/register-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName, email, password, inviteToken }),
    });
    assert.strictEqual(reqRes.status, 200, `Signup request #${i} must succeed without 3-seat cap`);

    const regOtp = db
      .prepare(
        "SELECT otp_code FROM admin_otps WHERE email = ? AND purpose = 'signup_verify' AND is_used = 0 ORDER BY created_at DESC LIMIT 1",
      )
      .get(email);
    assert(regOtp?.otp_code, `Signup OTP for admin #${i} must exist`);

    const verRes = await fetch(`${baseUrl}/api/admin/auth/register-verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName,
        email,
        password,
        inviteToken,
        otpToken: (await reqRes.json()).otpToken,
        otp: delivered,
      }),
    });
    assert.strictEqual(verRes.status, 200, `Signup verify #${i} must succeed`);
    assert.equal(await validInvitation(inviteToken, email), false);
    const verData = await verRes.json();
    assert(verData.token, 'JWT token must be issued');
    assert(
      verData.adminUid && verData.adminUid.startsWith('ADM-'),
      `Readable Unique ID must be generated (got ${verData.adminUid})`,
    );
    assert.strictEqual(verData.user.role, 'superadmin');

    createdUserIds.push(verData.user.id);
    if (i === 1) {
      process.env.ADMIN_EMAIL = email;
      assert.equal((await call(verData.token, 'stats')).status, 403);
      assert.equal((await call(verData.token, 'auth/request-code', {})).status, 200);
      const first = await call(verData.token, 'auth/verify-code', { code: ownerCode });
      assert.equal(first.status, 200);
      assert.equal(
        (await call(verData.token, 'auth/verify-code', { code: ownerCode })).status,
        400,
      );
      verData.token = await authenticate(first);
    }
    registeredAdmins.push({
      ...verData.user,
      fullName,
      email,
      adminUid: verData.adminUid,
      token: verData.token,
    });
  }
  console.log(`   ✓ Registered 4 admins cleanly (Sample ID: ${registeredAdmins[0].adminUid})\n`);

  // Verify wrong Name with valid Unique ID fails
  const targetAdmin = registeredAdmins[0];
  const badNameRes = await fetch(`${baseUrl}/api/admin/auth/login-request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Wrong Person', adminId: targetAdmin.adminUid }),
  });
  assert.strictEqual(badNameRes.status, 401, 'Mismatched Name must fail login-request');

  // Verify valid Name + Unique ID sends OTP to linked email
  const loginReqRes = await fetch(`${baseUrl}/api/admin/auth/login-request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: targetAdmin.fullName, adminId: targetAdmin.adminUid }),
  });
  assert.strictEqual(loginReqRes.status, 200, 'Valid Name + Unique ID must succeed');
  const loginReqData = await loginReqRes.json();
  assert.strictEqual(loginReqData.devOtp, undefined, 'devOtp must never leak in login response');
  assert(
    loginReqData.emailHint && loginReqData.emailHint.includes('@'),
    'Masked emailHint must be returned',
  );

  const loginOtpRow = db
    .prepare(
      "SELECT otp_code FROM admin_otps WHERE email = ? AND purpose = 'login_verify' AND is_used = 0 ORDER BY created_at DESC LIMIT 1",
    )
    .get(targetAdmin.email);
  assert(loginOtpRow?.otp_code, 'Login OTP must be stored for the admin linked email');

  const loginVerRes = await fetch(`${baseUrl}/api/admin/auth/login-verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ adminId: targetAdmin.adminUid, otp: delivered }),
  });
  assert.strictEqual(loginVerRes.status, 200, 'Valid OTP verify must return admin session token');
  const loginVerData = await loginVerRes.json();
  assert(loginVerData.token, 'Login verify must return token');
  assert.strictEqual(loginVerData.user.admin_uid, targetAdmin.adminUid);

  async function call(token, path, body, method = body ? 'POST' : 'GET') {
    return fetch(baseUrl + '/api/admin/' + path, {
      method,
      headers: { authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }
  for (const admin of registeredAdmins.slice(1)) {
    assert.equal((await call(admin.token, 'team')).status, 403);
    assert.equal((await call(admin.token, 'auth/me')).status, 200);
    assert.equal((await call(admin.token, 'auth/request-code', {})).status, 200);
  }
  assert.equal((await call(loginVerData.token, 'stats')).status, 403);
  assert.ok(ownerCode);
  const verify = (token, code) => call(token, 'auth/verify-code', { code });
  const ownerToken = targetAdmin.token;
  assert.ok(ownerToken);
  // Customer support uses an opaque receipt, not a customer-supplied identity.
  const customer = (path, data) =>
    http(baseUrl + '/api/support/' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  const fake = {
    apiKey: 'test',
    generate: async () => ({ text: JSON.stringify({ topic: 'voice', reply: 'Generated text' }) }),
  };
  assert.equal((await help('Audio', 'Recruiter', null, fake)).reply, 'Generated text');
  assert.match((await help('Audio', 'Interview', null, fake)).reply, /Repeat question/);
  assert.match((await help('Solve this', 'Interview', null, { apiKey: '' })).reply, /microphone/);
  assert.equal((await customer('ask', { message: 'otp 123456' })).status, 400);
  const created = await customer('tickets', {
    audience: 'Candidate',
    message: 'Cannot hear voice',
    status: 'Resolved',
  });
  assert.equal(created.status, 201);
  const { ticket, receipt } = await created.json();
  assert.equal(ticket.status, 'Open');
  assert.deepEqual(notices[0].to, ['inbox@example.com']);
  const alerts = (action, options = {}) => customer('alerts', { action, receipt, ...options });
  assert.equal((await alerts('request', { email: 'invalid' })).status, 400);
  assert.equal((await alerts('request', { email: 'customer@example.com' })).status, 200);
  assert.equal((await alerts('request', { email: 'customer@example.com' })).status, 429);
  const proof = notices[1].html.match(/<strong>([a-f0-9]{12})<\/strong>/)[1];
  assert.equal((await alerts('verify', { code: 'wrong' })).status, 400);
  assert.equal((await alerts('verify', { code: proof })).status, 200);
  assert.equal((await alerts('verify', { code: proof })).status, 400);
  assert.equal((await (await customer('ticket', { receipt })).json()).alerts, 'on');
  assert.equal((await customer('ticket', { receipt: 'x'.repeat(32) })).status, 404);
  const inbox = await (await call(ownerToken, 'support')).json();
  assert.equal(inbox.tickets[0].id, ticket.id);
  assert.equal(inbox.tickets[0].receipt_hash, undefined);
  assert.equal((await call(loginVerData.token, 'support')).status, 403);
  const ticketPath = 'support/' + ticket.id;
  const supportReply = { status: 'Resolved', message: 'Use Repeat question', version: 1 };

  registeredAdmins[0].token = ownerToken;
  const team = await (await call(ownerToken, 'team')).json();
  assert.ok(team.admins.length >= 4);
  const { requests } = await (await call(ownerToken, 'access')).json();
  assert.equal(requests.length, 3);
  for (const [index, permission] of ['developer', 'administrator'].entries()) {
    const request = requests.find((r) => r.email === registeredAdmins[index + 1].email);
    assert.equal(request.assigned, permission);
    const pending = registeredAdmins.find((a) => a.email === request.email).token;
    const path = 'access/' + request.id;
    assert.equal((await call(ownerToken, path, { permission: 'owner' })).status, 400);
    assert.equal(
      (
        await call(ownerToken, path, {
          permission: permission === 'developer' ? 'administrator' : 'developer',
        })
      ).status,
      409,
    );
    const { code } = await (await call(ownerToken, path, { permission })).json();
    assert.ok(code);
    assert.equal((await verify(pending, 'wrong')).status, 400);
    const responses = await Promise.all([verify(pending, code), verify(pending, code)]);
    assert.deepEqual(responses.map((r) => r.status).sort(), [200, 400]);
    const token = await authenticate(responses.find((r) => r.ok));
    assert.equal(
      (await call(ownerToken, 'auth/me')).status,
      200,
      'A different admin must stay signed in',
    );
    const check = async (method, endpoint, status, body) => {
      const response = await call(token, endpoint, body, method);
      assert.equal(response.status, status, `${permission} ${method} ${endpoint}`);
      await response.arrayBuffer();
    };
    await check('GET', 'support', permission === 'developer' ? 403 : 200);
    await check('PATCH', ticketPath, permission === 'developer' ? 403 : 200, supportReply);
    if (permission === 'administrator') {
      await check('PATCH', ticketPath, 409, supportReply);
      const resolved = (await (await customer('ticket', { receipt })).json()).ticket;
      assert.equal(resolved.status, 'Resolved');
      assert.equal(resolved.assignee, undefined);
      assert.equal(resolved.thread[1].text, supportReply.message);
      const reopened = (
        await (await customer('ticket', { receipt, version: 2, message: 'Still silent' })).json()
      ).ticket;
      assert.equal(reopened.status, 'Open');
      assert.equal(reopened.thread.length, 3);
      assert.equal(notices.length, 4);
      assert.deepEqual(notices[2].to, ['customer@example.com']);
      assert.deepEqual(notices[3].to, ['inbox@example.com']);
      assert.ok(
        notices.every(
          (m) =>
            ![receipt, supportReply.message, 'Cannot hear voice'].some((v) => m.html.includes(v)),
        ),
      );
      assert.equal((await alerts('off')).status, 200);
      await check('PATCH', ticketPath, 200, { ...supportReply, version: 3 });
      assert.equal(notices.length, 4);
    }
    for (const endpoint of ['pages', 'resources']) await check('GET', endpoint, 200);
    for (const endpoint of ['users', 'orders', 'coupons']) {
      await check('GET', endpoint, permission === 'developer' ? 403 : 200);
    }
    for (const endpoint of [
      'security-events',
      'settings',
      'access',
      'team',
      'auth/otps',
      'invites',
      'stats',
      'activity-tree',
      'activities',
      'audit-logs',
      'interviews',
      'feedbacks',
      'plans',
      'server/diagnostics',
    ]) {
      await check('GET', endpoint, 403);
    }
    await check('PATCH', 'team/' + registeredAdmins[index + 1].id, 403, {
      permission: 'administrator',
    });
    await check('DELETE', 'invites/test', 403);
    await check('POST', 'invites', 403, {});
    await check('POST', path, 403, { permission: 'administrator' });
    await check('DELETE', path, 403);
    await check('PUT', 'users/test-user/credits', 403, {});
    await check('POST', 'orders/test-order/mark-paid', 403, {});
    await check('POST', 'coupons', 403, {});
    assert.equal((await call(ownerToken, path, undefined, 'DELETE')).status, 200);
    for (const endpoint of ['auth/me', 'pages', 'users', 'access', 'support'])
      await check('GET', endpoint, 403);
  }
  const oldClaims = verifyToken(ownerToken);
  delete oldClaims.accessCodeVerified;
  delete oldClaims.exp;
  delete oldClaims.iat;
  assert.equal((await call(signToken(oldClaims), 'team')).status, 403);
  const pendingEmail = 'pending-' + Date.now() + '@example.com';
  createdEmails.push(pendingEmail);
  assert.equal(
    (await call(ownerToken, 'invites', { email: pendingEmail, permission: 'owner' })).status,
    400,
  );
  const invitation = await (
    await call(ownerToken, 'invites', { email: pendingEmail, permission: 'administrator' })
  ).json();
  assert.ok(await validInvitation(invitation.inviteToken, pendingEmail));
  const roster = async () => (await call(ownerToken, 'team')).json();
  const invite = (await roster()).invites.find((i) => i.email === pendingEmail);
  assert.equal(invite.permission, 'administrator');
  assert.equal((await call(ownerToken, 'invites/' + invite.id, undefined, 'DELETE')).status, 200);
  assert.equal(await validInvitation(invitation.inviteToken, pendingEmail), false);
  const member = registeredAdmins[1];
  const assign = async (permission, id = member.id) =>
    call(ownerToken, 'team/' + id, { permission }, 'PATCH');
  assert.equal((await assign('owner')).status, 400);
  assert.equal((await assign('revoked', registeredAdmins[0].id)).status, 404);
  const memberLogin = () =>
    pendingAdmin({
      id: member.id,
      email: member.email,
      role: 'superadmin',
      admin_uid: member.adminUid,
    });
  const start = async () => {
    const fresh = memberLogin();
    const response = await call(fresh, 'auth/request-code', {});
    assert.equal(response.status, 200);
    const { reference } = await response.json();
    const request = (await (await call(ownerToken, 'access')).json()).requests.find((r) =>
      r.id.startsWith(reference),
    );
    const issued = await (
      await call(ownerToken, 'access/' + request.id, { permission: request.assigned })
    ).json();
    assert.ok(issued.code);
    return { fresh, code: issued.code };
  };
  const guarded = (token, assertion, path) =>
    http(baseUrl + '/guarded/api/admin/' + path, {
      headers: {
        ...(token ? { authorization: 'Bearer ' + token } : {}),
        ...(assertion ? { 'Cf-Access-Jwt-Assertion': assertion } : {}),
        'Cf-Access-Authenticated-User-Email': verifyToken(ownerToken).email,
      },
    });
  const previewKey = randomBytes(32).toString('base64url');
  const previewOrigin = 'https://preview.example.test';
  const privateGate = privateAdmin({
    ADMIN_GATE_REQUIRED: '1',
    PUBLIC_APP_URL: previewOrigin,
    ADMIN_GATE_KEYS:
      verifyToken(ownerToken).email + ':' + createHash('sha256').update(previewKey).digest('hex'),
  });
  app.use('/admin', privateGate);
  app.use('/private/api/admin', privateGate, adminRouter);
  const gateResponse = await http(baseUrl + '/admin', {
    method: 'POST',
    redirect: 'manual',
    headers: { origin: previewOrigin },
    body: new URLSearchParams({ key: previewKey }),
  });
  assert.equal(gateResponse.status, 303);
  const cookie = gateResponse.headers.get('set-cookie').split(';')[0];
  const privateCall = (token, path, method = 'GET') =>
    http(baseUrl + '/private/api/admin/' + path, {
      method,
      headers: { cookie, authorization: 'Bearer ' + token },
    });
  assert.equal((await privateCall(ownerToken, 'team')).status, 200);
  assert.equal((await privateCall(memberLogin(), 'auth/request-code', 'POST')).status, 403);
  const ownerJwt = await assertionFor(verifyToken(ownerToken).email.toUpperCase());
  const memberJwt = await assertionFor(member.email);
  assert.equal((await guarded(ownerToken, null, 'team')).status, 403);
  assert.equal((await guarded(null, ownerJwt, 'team')).status, 401);
  assert.equal((await guarded(ownerToken, memberJwt, 'team')).status, 403);
  assert.equal((await guarded(ownerToken, ownerJwt, 'team')).status, 200);
  const before = await start();
  const active = await authenticate(await verify(before.fresh, before.code));
  assert.equal((await privateCall(active, 'pages')).status, 403);
  assert.equal((await guarded(active, memberJwt, 'pages')).status, 200);
  assert.equal((await guarded(active, memberJwt, 'team')).status, 403);
  assert.equal((await call(active, 'pages')).status, 200);
  assert.equal((await assign('administrator')).status, 200);
  assert.equal((await call(active, 'pages')).status, 403);
  assert.equal((await roster()).admins.find((a) => a.id === member.id).permission, 'administrator');
  const next = await start();
  const elevated = await authenticate(await verify(next.fresh, next.code));
  assert.equal((await guarded(elevated, memberJwt, 'users')).status, 200);
  assert.equal((await guarded(elevated, memberJwt, 'team')).status, 403);
  assert.equal((await call(elevated, 'users')).status, 200);
  const outstanding = await start();
  assert.equal((await assign('revoked')).status, 200);
  assert.equal((await verify(outstanding.fresh, outstanding.code)).status, 400);
  assert.equal((await call(elevated, 'users')).status, 403);
  assert.equal((await guarded(elevated, memberJwt, 'users')).status, 403);
  assert.equal((await call(memberLogin(), 'auth/request-code', {})).status, 403);
  assert.equal((await assign('developer')).status, 200);
  assert.equal((await call(elevated, 'pages')).status, 403);
  const last = requests.find((r) => r.email === registeredAdmins[3].email);
  const pending = registeredAdmins.find((a) => a.email === last.email).token;
  const { code } = await (
    await call(ownerToken, 'access/' + last.id, { permission: 'developer' })
  ).json();
  for (let i = 0; i < 5; i++) assert.equal((await verify(pending, 'wrong')).status, 400);
  assert.equal((await verify(pending, code)).status, 400);
  const { events } = await (await call(ownerToken, 'security-events')).json();
  for (const action of [
    'INVITE_CREATED',
    'INVITE_ACCEPTED',
    'INVITE_CANCELED',
    'ROLE_CHANGED',
    'ACCESS_REVOKED',
    'ACCESS_RESTORED',
    'SESSION_REVOKED',
    'ACCESS_CODE_VERIFIED',
  ]) {
    assert.ok(
      events.some((e) => e.action === action),
      action,
    );
  }
  assert.ok(!JSON.stringify(events).includes(invitation.inviteToken));
  const treeRes = await fetch(`${baseUrl}/api/admin/activity-tree`, {
    headers: { Authorization: `Bearer ${registeredAdmins[0].token}` },
  });
  assert.strictEqual(treeRes.status, 200, 'GET /api/admin/activity-tree must return 200');
  const treeData = await treeRes.json();
  assert.strictEqual(treeData.success, true, 'activity-tree response must have success: true');
  assert(Array.isArray(treeData.organizations), 'activity-tree must include organizations array');
  assert(
    Array.isArray(treeData.directActivities),
    'activity-tree must include directActivities array',
  );
  assert(Array.isArray(treeData.feedbacks), 'activity-tree must include feedbacks array');
  for (const org of treeData.organizations) {
    assert(
      org.summary && org.summary.successfulCount !== undefined,
      'org.summary must expose successfulCount',
    );
    assert(org.summary.attemptedCount !== undefined, 'org.summary must expose attemptedCount');
    for (const job of org.jobs || []) {
      assert(
        job.summary && job.summary.successfulCount !== undefined,
        'job.summary must expose successfulCount',
      );
      assert(job.summary.attemptedCount !== undefined, 'job.summary must expose attemptedCount');
    }
  }

  const statsRes = await fetch(`${baseUrl}/api/admin/stats`, {
    headers: { Authorization: `Bearer ${registeredAdmins[0].token}` },
  });
  assert.strictEqual(statsRes.status, 200, 'GET /api/admin/stats must return 200');
  const statsData = await statsRes.json();
  assert.strictEqual(statsData.success, true, 'stats response must have success: true');
  assert(
    statsData.stats?.funnel && statsData.stats.funnel.invited !== undefined,
    'stats.funnel must include invited count',
  );
  assert(
    Array.isArray(statsData.stats?.scoreDistribution),
    'stats.scoreDistribution must be an array',
  );
  assert(Array.isArray(statsData.stats?.topCompanies), 'stats.topCompanies must be an array');
  assert(Array.isArray(statsData.stats?.quickActions), 'stats.quickActions must be an array');
  assert(
    typeof statsData.stats?.completionRate === 'number',
    'stats.completionRate must be numeric',
  );

  console.log(
    '   ✓ Name + Unique ID -> linked Email OTP, /stats, /activity-tree & multi-admin portal access PASSED\n',
  );

  // Only a completed second login may replace the current admin session.
  const anotherLogin = pendingAdmin({
    id: targetAdmin.id,
    email: process.env.ADMIN_EMAIL,
    role: 'superadmin',
  });
  assert.equal((await call(anotherLogin, 'auth/request-code', {})).status, 200);
  assert.equal((await verify(anotherLogin, 'invalid')).status, 400);
  assert.equal((await call(ownerToken, 'auth/me')).status, 200);
  const replacement = await authenticate(await verify(anotherLogin, ownerCode));
  assert.equal((await call(ownerToken, 'auth/me')).status, 403);
  assert.equal((await call(ownerToken, 'auth/logout', {})).status, 403);
  assert.equal((await call(replacement, 'auth/me')).status, 200);
  assert.equal((await call(replacement, 'auth/logout', {})).status, 200);
  assert.equal((await call(replacement, 'stats')).status, 403);
  assert.equal((await call(ownerToken, 'stats')).status, 403);

  // An owner with a recruiter profile still needs the challenge and active membership.
  const email = process.env.ADMIN_EMAIL;
  const { id } = db.prepare('SELECT id FROM users WHERE email=?').get(email);
  db.prepare("UPDATE users SET role='recruiter' WHERE id=?").run(id);
  try {
    const pending = pendingAdmin({ id: 'owner:' + id, email, role: 'superadmin' });
    assert.equal((await call(pending, 'stats')).status, 403);
    assert.equal((await call(pending, 'auth/request-code', {})).status, 200);
    const token = await authenticate(await verify(pending, ownerCode));
    assert.equal((await call(token, 'access')).status, 200);
    assert.equal(db.prepare('SELECT role FROM users WHERE id=?').get(id).role, 'recruiter');
    db.prepare("UPDATE users SET approval_status='suspended' WHERE id=?").run(id);
    assert.equal((await call(token, 'access')).status, 403);
  } finally {
    db.prepare("UPDATE users SET role='superadmin', approval_status='approved' WHERE id=?").run(id);
  }

  // 4. Test Self-Healing requireAdmin on Ephemeral Vercel Restarts & Activity Logging
  console.log('4. Testing Ephemeral Session Persistence & Activity Logging...');
  const prevVercel = process.env.VERCEL;
  process.env.VERCEL = '1';
  try {
    const ephemeralId = 'usr_adm_ephem_' + Date.now();
    const ephemeralEmail = `ephem_${Date.now()}@platform.internal`;
    const ephemeralUid = `ADM-EPHEM-${Math.floor(1000 + Math.random() * 9000)}`;
    createdEmails.push(ephemeralEmail);
    createdUserIds.push(ephemeralId);

    const ephemToken = signToken({
      id: ephemeralId,
      org_id: 'org_platform_admins',
      email: ephemeralEmail,
      full_name: 'Ephemeral Admin',
      admin_uid: ephemeralUid,
      role: 'superadmin',
    });

    let nextCalled = false;
    const mockReq = { headers: { authorization: `Bearer ${ephemToken}` } };
    let denied;
    const mockRes = {
      status(status) {
        denied = status;
        return { json() {} };
      },
    };
    await requireAdmin(mockReq, mockRes, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, false);
    assert.equal(denied, 403);
  } finally {
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
  }

  const actId = await logActivity({
    action: 'USER_SIGNUP',
    actorType: 'user',
    actorId: 'usr_test_123',
    actorEmail: 'recruiter@techcorp.com',
    actorName: 'Jane Recruiter',
    orgId: 'org_test_123',
    details: { companyName: 'TechCorp Global', plan: 'free_trial' },
  });
  createdActivityIds.push(actId);
  assert(actId, 'Activity must be recorded with generated ID');

  const stream = await getActivities({ limit: 10 });
  const logged = stream.activities.find((a) => a.id === actId);
  assert(logged, 'Newly logged activity must be found in stream');
  assert.strictEqual(logged.details.companyName, 'TechCorp Global');

  const approvalSetting = db
    .prepare("SELECT value FROM platform_settings WHERE key = 'require_admin_approval'")
    .get();
  assert(approvalSetting, 'Setting require_admin_approval must exist');
  console.log('   ✓ Ephemeral session persistence, activity logging, & settings PASSED\n');

  console.log('====================================================');
  console.log('✅ ALL ADMIN SYSTEM UNIT & HTTP TESTS PASSED!');
  console.log('====================================================\n');
} finally {
  server.close();
  globalThis.fetch = http;
  // Clean up synthetic test records so DB stays clean
  for (const id of createdUserIds) {
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
    db.prepare('DELETE FROM platform_activities WHERE actor_id = ? OR entity_id = ?').run(id, id);
  }
  for (const email of createdEmails) {
    db.prepare('DELETE FROM admin_team WHERE email = ?').run(email);
    db.prepare('DELETE FROM admin_access WHERE email = ?').run(email);
    db.prepare('DELETE FROM admin_invites WHERE label = ?').run(email);
    db.prepare('DELETE FROM admin_otps WHERE email = ?').run(email);
    db.prepare('DELETE FROM platform_activities WHERE actor_email = ?').run(email);
  }
  for (const actId of createdActivityIds) {
    db.prepare('DELETE FROM platform_activities WHERE id = ?').run(actId);
  }
  db.prepare("DELETE FROM platform_activities WHERE actor_name LIKE 'Admin Tester %'").run();
}
