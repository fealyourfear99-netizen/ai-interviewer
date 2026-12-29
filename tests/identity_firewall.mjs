import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';

Object.assign(process.env, {
  NODE_ENV: 'test',
  VERCEL: '1',
  VERCEL_ENV: 'preview',
  VERCEL_URL: 'workspace-preview.vercel.app',
  VERCEL_BRANCH_URL: 'workspace-branch.vercel.app',
  SQLITE_TEST_PATH: ':memory:',
  DATABASE_URL: '',
  PGPASSWORD: '',
  PGHOST: '',
  SUPABASE_URL: '',
  EMAIL_PROVIDER: 'none',
  EMAIL_TEST_RECIPIENTS: '',
  DOTENV_CONFIG_PATH: 'missing-test-config',
  JWT_SECRET: randomBytes(32).toString('hex'),
  ENCRYPTION_MASTER_KEY: randomBytes(32).toString('hex'),
});
const { default: app } = await import('../backend/src/server.js');
const { getServerEvents } =
  await import('../backend/src/services/platform/serverMonitorService.js');
const { issueCandidateSession } = await import('../backend/src/candidate/candidateSession.js');
const { resetRateLimits } = await import('../backend/src/middleware/rateLimit.js');
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = 'http://127.0.0.1:' + server.address().port;
const post = (path, body = '{}', headers = {}) =>
  fetch(base + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      origin: 'https://workspace-preview.vercel.app',
      ...headers,
    },
    body,
  });
const sync = '/api/auth/supabase/sync';
const sentinel = 'fixture-invalid-login-secret';
try {
  for (const path of [
    '/auth/login',
    sync,
    '/api/admin/auth/supabase-exchange',
    '/api/admin/auth/forgot-password-request',
    '/api/candidate/sign-in',
    '/api/auth/supabase/magic-link/',
  ]) {
    const r = await post(path, '{}', { origin: 'https://other.example.org' });
    assert.equal(r.status, 403, path);
    assert.match(r.headers.get('cache-control'), /no-store/);
  }
  assert.equal(
    (await post(sync, '{}', { origin: 'https://workspace-branch.vercel.app' })).status,
    400,
  );
  assert.equal((await post(sync, '{}', { 'content-type': 'text/plain' })).status, 415);
  assert.equal(
    (await post(sync, JSON.stringify({ accessToken: 'x'.repeat(34 * 1024) }))).status,
    413,
  );
  const bad = await post(sync, sentinel);
  assert.equal(bad.status, 400);
  assert.ok(!(await bad.text()).includes(sentinel));
  assert.ok(
    !JSON.stringify(getServerEvents()).includes(sentinel),
    'private JSON fragment in diagnostics',
  );
  resetRateLimits();
  for (let i = 0; i < 30; i++)
    assert.equal((await post(i % 2 ? sync : '/api/admin/auth/supabase-exchange')).status, 400);
  const denied = await post(sync);
  assert.equal(denied.status, 429);
  assert.ok(Number(denied.headers.get('retry-after')) > 0);
  assert.equal((await fetch(base + '/signin')).status, 200);
  assert.equal(
    (
      await fetch(base + '/api/candidate/profile', {
        headers: { authorization: 'Bearer ' + issueCandidateSession('test@example.invalid', -2) },
      })
    ).status,
    401,
  );
  console.log(
    'PASS identity firewall, trusted preview origins, 32 KiB limit, private errors, 30/15 min shared IP budget, expired candidate session',
  );
} finally {
  server.close();
}
