import { testLoginHistory } from './login_history.mjs';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
Object.assign(process.env, {
  NODE_ENV: 'test',
  SQLITE_TEST_PATH: ':memory:',
  DATABASE_URL: '',
  PGPASSWORD: '',
  VERCEL: '1',
  JWT_SECRET: randomBytes(32).toString('hex'),
  ENCRYPTION_MASTER_KEY: randomBytes(32).toString('hex'),
  EMAIL_PROVIDER: 'resend',
  RESEND_API_KEY: 'mock-for-tests',
  REQUIRE_EMAIL_OTP: 'true',
  CAPTCHA_ENABLED: 'false',
  DOTENV_CONFIG_PATH: 'missing-test-config',
});
const { testBrowserDevices } = await import('./browser_devices.mjs');
const { db, isPostgresConfigured } = await import('../backend/src/db/database.js');
assert.equal(db.name, ':memory:');
assert.equal(isPostgresConfigured(), false);
const { default: app } = await import('../backend/src/server.js');
delete process.env.VERCEL;
const { verifyToken, comparePassword, validateJwtSecret } =
  await import('../backend/src/auth/auth.js');

const { createRateLimiter, getClientIp } = await import('../backend/src/middleware/rateLimit.js');
const http = global.fetch;
let code;
global.fetch = async (url, opts) => {
  assert.ok(String(url).startsWith('https://api.resend.com/'));
  code = JSON.parse(opts.body).subject.match(/\d{6}/)[0];
  return Response.json({ id: 'fixture' });
};
const server = app.listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
async function call(path, status, body, token, method = body ? 'POST' : 'GET') {
  const res = await http(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { authorization: 'Bearer ' + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  assert.equal(res.status, status, path);
  return res.json();
}
try {
  for (const path of ['/jobs', '/usage', '/org/responses?view=overview', '/billing/balance']) {
    const response = await http(base + path);
    assert.equal(response.status, 401, path);
    assert.equal(response.headers.get('cache-control'), 'private, no-store', path);
    await response.text();
  }
  const email = 'test@example.test',
    password = randomBytes(14).toString('hex');
  for (const origin of ['https://www.flexhire.live', 'https://invalid.example']) {
    const r = await http(base + '/health', { headers: { origin } });
    assert.equal(
      r.headers.get('access-control-allow-origin'),
      origin.includes('flexhire') ? origin : null,
    );
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r.headers.has('x-powered-by'), false);
  }
  await call('/auth/signup', 400, { email, password, fullName: '<invalid>' });
  await call('/auth/signup', 400, { email, password: 'a'.repeat(73) });
  const signup = await call('/auth/signup', 200, { email, password, fullName: 'Sample' });
  assert.equal(verifyToken(signup.token).type, 'pending_verification');
  await call('/auth/me', 403, null, signup.token);
  const first = code;
  const resend = await call('/auth/resend-code', 200, {}, signup.token);
  await call('/auth/verify', 400, { code: first, otpToken: signup.otpToken }, signup.token);
  const challenge = { code, otpToken: resend.otpToken };
  const { token } = await call('/auth/verify', 200, challenge, signup.token);
  await call('/auth/verify', 400, challenge, signup.token);
  await call('/auth/me', 200, null, token);
  await call('/api/privacy/workspace', 200, { action: 'declare', age: 18 }, token);
  await call('/api/admin/auth/otps', 403, null, token);
  await testLoginHistory({ call, db, email, token });
  await testBrowserDevices(http, base, token, email);
  const peerEmail = 'peer@example.test';
  const invite = await call(
    '/org/team/invite',
    200,
    { email: peerEmail, org_role: 'reviewer' },
    token,
  );
  const peer = await call('/auth/signup', 200, {
    email: peerEmail,
    password,
    inviteToken: invite.inviteToken,
  });
  const session = await call('/auth/verify', 200, { code, otpToken: peer.otpToken }, peer.token);
  const team = await call('/org/team', 200, null, token);
  assert.equal(team.members.length, 2);
  await call('/auth/me', 200, null, session.token);
  await call('/org/team/' + session.user.id, 200, null, token, 'DELETE');
  await call('/auth/me', 403, null, session.token);
  await call('/public/jobs/missing/start', 404, { email, jobData: { title: 'Unknown' } });
  assert.equal(db.prepare('SELECT id FROM jobs WHERE id=?').get('missing'), undefined);
  const member = db.prepare('select * from users where email=?').get(email);
  assert.ok(comparePassword(password, member.password_hash));
  db.prepare("UPDATE users SET org_role='reviewer',role='reviewer' WHERE id=?").run(member.id);
  await call('/org/provider-key', 403, null, token, 'DELETE');
  const login = await call('/auth/login', 200, { email, password });
  await call('/auth/reset-password-verify', 400, {
    email,
    password,
    code,
    otpToken: login.otpToken,
  });
  await call('/auth/login-otp-verify', 200, { email, code, otpToken: login.otpToken });
  const reset = await call('/auth/reset-password', 200, { email, password });
  db.prepare("UPDATE users SET approval_status='suspended' WHERE id=?").run(member.id);
  await call('/auth/reset-password-verify', 403, {
    email,
    password,
    code,
    otpToken: reset.otpToken,
  });
  await call('/auth/me', 403, null, token);
  db.prepare('DELETE FROM users WHERE id=?').run(member.id);
  await call('/auth/me', 403, null, token);
  assert.equal(db.prepare('SELECT id FROM users WHERE id=?').get(member.id), undefined);
  process.env.NODE_ENV = 'production';
  process.env.DISABLE_RATE_LIMIT = '1';
  const limiter = createRateLimiter({ max: 1, keyPrefix: 'test' });
  const req = { headers: { 'x-forwarded-for': '192.0.2.1' }, ip: '127.0.0.1' };
  assert.equal(getClientIp(req), req.ip);
  let denied;
  const response = {
    setHeader() {},
    status(n) {
      denied = n;
      return this;
    },
    json() {},
  };
  limiter(req, response, () => {});
  limiter(req, response, () => {});
  assert.equal(denied, 429);
  const health = await call('/health', 200);
  assert.deepEqual(Object.keys(health), ['status']);
  delete process.env.JWT_SECRET;
  assert.throws(validateJwtSecret);
  console.log(
    'PASS signup, login, OTP, reset, role changes, suspension, deletion, headers and limits',
  );
} finally {
  global.fetch = http;
  server.close();
  db.close();
}
