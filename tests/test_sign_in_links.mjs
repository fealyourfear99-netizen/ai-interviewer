import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';

test('sign-in links use the registered mailbox, fixed callback and existing permissions', async (t) => {
  const address = 'admin@example.org';
  Object.assign(process.env, {
    NODE_ENV: 'test',
    TEST_SQLITE_IN_MEMORY: '1',
    DATABASE_URL: 'postgres://localhost/example',
    ADMIN_EMAIL: address,
    PUBLIC_APP_URL: 'https://flexhire.test',
    SUPABASE_URL: 'https://project.supabase.test',
    SUPABASE_ANON_KEY: 'test-frontend',
    SUPABASE_SERVICE_ROLE_KEY: 'test-server',
    EMAIL_PROVIDER: 'resend',
    RESEND_API_KEY: 'test-mail',
    DISABLE_RATE_LIMIT: '0',
  });
  const { registerIdentityRoutes } = await import('../backend/src/routes/identity.js');
  const { registerSignInLink } = await import('../backend/src/services/security/signInLinks.js');
  const { getPostgresPool } = await import('../backend/src/db/postgres.js');
  const app = express();
  app.use(express.json());
  registerIdentityRoutes(app, {
    verifyAuthCaptchaIfApplicable: async (req) => ({ valid: req.body.captcha === true }),
  });
  registerSignInLink(app, '/admin-link', { admin: true });
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => server.close());
  const host = 'http://127.0.0.1:' + server.address().port;
  const http = globalThis.fetch;
  const send = (email, path = '/admin-link', captcha = false) =>
    http(host + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email,
        captcha,
        redirectTo: 'https://untrusted.example/steal',
        admin: false,
      }),
    });
  const issued = [],
    mails = [];
  t.mock.method(getPostgresPool(), 'query', async (sql, [email, admin, owner]) => {
    assert.match(sql, /email_confirmed_at IS NOT NULL/);
    assert.equal(owner, address);
    return {
      rows:
        email === 'unknown@example.org' || (admin && email === 'recruiter@example.org')
          ? []
          : [{ id: email, recent: email === 'recent@example.org' }],
    };
  });
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    if (String(url).endsWith('/auth/v1/settings'))
      return Response.json({ external: { email: true } });
    if (String(url).endsWith('/auth/v1/admin/generate_link')) {
      const { email, type } = JSON.parse(opts.body);
      assert.equal(type, 'magiclink');
      issued.push(email);
      return Response.json({
        id: email,
        email: email === 'mismatch@example.org' ? address : email,
        hashed_token: 'one-time-test-value',
        verification_type: 'magiclink',
        email_otp: 'never-return',
      });
    }
    if (String(url) === 'https://api.resend.com/emails') {
      const mail = JSON.parse(opts.body);
      mails.push(mail);
      if (mail.to[0] === 'failed@example.org')
        return Response.json({ message: 'own email address (owner@example.org)' }, { status: 403 });
      return Response.json({ id: 'message' });
    }
    throw Error('Unexpected external request');
  });
  const response = await send(' Admin@Example.org ');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const result = await response.text();
  assert.doesNotMatch(result, /one-time-test-value|never-return|admin@example|test-server/);
  assert.deepEqual(mails[0].to, [address]);
  assert.match(
    mails[0].html,
    /https:\/\/flexhire\.test\/auth\/callback#sign_in=one-time-test-value&amp;destination=admin/,
  );
  assert.doesNotMatch(mails[0].html, /untrusted|never-return/);
  for (const email of ['unknown@example.org', 'recent@example.org', 'recruiter@example.org']) {
    assert.equal(await (await send(email)).text(), result);
  }
  assert.equal((await send('bad@address')).status, 400);
  assert.deepEqual(issued, [address]);
  const path = '/api/auth/supabase/magic-link';
  assert.equal((await send('recruiter@example.org', path)).status, 400);
  delete process.env.PUBLIC_APP_URL;
  delete process.env.APP_URL;
  Object.assign(process.env, { VERCEL_ENV: 'preview', VERCEL_URL: 'flexhire-test.vercel.app' });
  assert.equal((await send('recruiter@example.org', path, true)).status, 200);
  assert.match(mails[1].html, /destination=workspace/);
  const { getSupabasePublicConfig } = await import('../backend/src/services/supabaseService.js');
  assert.equal(getSupabasePublicConfig().publicAppUrl, 'https://flexhire-test.vercel.app');
  assert.ok(mails[1].html.includes('https://flexhire-test.vercel.app/auth/callback#sign_in='));
  assert.equal((await send('mismatch@example.org')).status, 503);
  assert.equal(mails.length, 2);
  assert.equal((await send('failed@example.org')).status, 503);
  assert.equal(mails.length, 3);
  assert.deepEqual(mails[2].to, ['failed@example.org']);
  assert.equal((await send('recruiter@example.org')).status, 200);
  assert.equal((await send('recruiter@example.org')).status, 429);
});

test('preview sign-in links and OAuth use the same server-selected deployment', async () => {
  const { signInOrigin } = await import('../backend/src/services/security/signInOrigin.js');
  const fallback = 'https://www.flexhire.live';
  const env = { VERCEL_ENV: 'preview', VERCEL_URL: 'flexhire-test.vercel.app' };
  assert.equal(signInOrigin(fallback, env), 'https://flexhire-test.vercel.app');
  assert.equal(signInOrigin(fallback, { ...env, VERCEL_ENV: 'production' }), fallback);
  assert.equal(
    signInOrigin(fallback, { ...env, PUBLIC_APP_URL: 'https://test.example.org/' }),
    'https://test.example.org',
  );
  for (const host of [
    '',
    'example.org',
    'dev.vercel.app.example.org',
    'dev.vercel.app/path',
    'x@dev.vercel.app',
  ]) {
    assert.throws(() => signInOrigin(fallback, { ...env, VERCEL_URL: host }));
  }
});
