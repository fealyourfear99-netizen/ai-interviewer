import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';

test('sign-in links use the registered mailbox, fixed callback and existing permissions', async (t) => {
  const logs = [];
  for (const name of ['info', 'warn', 'log', 'error'])
    t.mock.method(console, name, (...args) => logs.push(args.map(String).join(' ')));
  const address = 'admin@example.org';
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DOTENV_CONFIG_PATH: 'unused-test-config',
    EMAIL_TEST_RECIPIENTS: '',
    VERCEL_ENV: 'development',
    TEST_SQLITE_IN_MEMORY: '1',
    DATABASE_URL: 'postgres://localhost/example',
    ADMIN_EMAIL: address,
    PUBLIC_APP_URL: 'https://flexhire.test',
    SUPABASE_URL: 'https://project.supabase.test',
    SUPABASE_ANON_KEY: 'sb_publishable_fixture',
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
  let emailEnabled = true;
  const hosted = [];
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
    if (String(url).endsWith('/auth/v1/user'))
      return Response.json({
        id: 'fixture',
        email: address,
        email_confirmed_at: null,
        user_metadata: { email_verified: true },
      });
    if (String(url).endsWith('/auth/v1/settings'))
      return Response.json({ external: { email: emailEnabled, github: false } });
    if (String(url).includes('/auth/v1/otp')) {
      hosted.push({ url: new URL(url), body: JSON.parse(opts.body) });
      return Response.json({});
    }
    if (String(url).endsWith('/auth/v1/admin/generate_link')) {
      const { email, type } = JSON.parse(opts.body);
      assert.equal(type, 'magiclink');
      issued.push(email);
      if (email === 'twice@example.org') await new Promise((resolve) => setTimeout(resolve, 40));
      if (email === 'busy@example.org')
        return Response.json({ msg: 'private-error', code: 'private-error' }, { status: 429 });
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
      if (mail.to[0] === 'throttle@example.org')
        return Response.json({ message: 'one-time-test-value' }, { status: 429 });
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
  assert.equal((await send('recruiter@example.org', path, true)).status, 200);
  assert.match(mails[1].html, /destination=workspace/);
  assert.equal((await send('mismatch@example.org')).status, 503);
  assert.equal(mails.length, 2);
  assert.equal((await send('failed@example.org')).status, 503);
  assert.equal(mails.length, 3);
  assert.deepEqual(mails[2].to, ['failed@example.org']);
  assert.equal((await send('recruiter@example.org')).status, 200);
  assert.equal((await send('recruiter@example.org')).status, 429);

  const { getSupabasePublicConfig, getSupabaseAuthSettings } =
    await import('../backend/src/services/supabaseService.js');
  const { getServerEvents } =
    await import('../backend/src/services/platform/serverMonitorService.js');
  const { resetRateLimits } = await import('../backend/src/middleware/rateLimit.js');
  const { sendPlatformEmail } =
    await import('../backend/src/services/notifications/emailService.js');
  await t.test('unconfirmed provider identity cannot sign in with editable metadata', async () => {
    const response = await http(host + '/api/auth/supabase/sync', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ accessToken: 'fixture-access' }),
    });
    assert.equal(response.status, 401);
  });
  await t.test('one delivery for overlapping requests', async () => {
    resetRateLimits();
    const responses = await Promise.all([send('Twice@example.org'), send(' twice@example.org ')]);
    for (const response of responses) assert.equal(await response.text(), result);
    assert.equal(mails.filter((m) => m.to[0] === 'twice@example.org').length, 1);
    assert.equal(issued.filter((e) => e === 'twice@example.org').length, 1);
  });
  await t.test('preview uses exact recipients and stays on its own origin', async () => {
    resetRateLimits();
    process.env.VERCEL_ENV = 'preview';
    process.env.VERCEL_URL = 'fixture.vercel.app';
    const start = issued.length;
    try {
      assert.equal((await send(address)).status, 503);
      process.env.EMAIL_TEST_RECIPIENTS = ' Test@Example.org, another@example.org';
      assert.equal(await (await send('test@example.org.evil')).text(), result);
      assert.equal(
        (await sendPlatformEmail({ to: 'other@example.org', subject: 'fixture', html: 'fixture' }))
          .sent,
        false,
      );
      assert.equal(issued.length, start);
      assert.equal((await send('test@example.org')).status, 200);
      assert.match(mails.at(-1).html, /https:\/\/fixture\.vercel\.app\/auth\/callback#/);
      assert.equal(getSupabasePublicConfig().publicAppUrl, 'https://fixture.vercel.app');
    } finally {
      process.env.VERCEL_ENV = 'development';
      delete process.env.VERCEL_URL;
      delete process.env.EMAIL_TEST_RECIPIENTS;
    }
  });
  await t.test('disabled and unavailable senders never fall back to another provider', async () => {
    resetRateLimits();
    const before = mails.length;
    try {
      for (const provider of ['none', 'disabled', 'smtp']) {
        process.env.EMAIL_PROVIDER = provider;
        process.env.SMTP_PASS = '';
        assert.equal((await send('off@example.org')).status, 503);
      }
      assert.equal(mails.length, before);
      assert.equal(hosted.length, 0);
    } finally {
      process.env.EMAIL_PROVIDER = 'resend';
    }
  });
  await t.test('hosted links use fixed destinations and never create accounts', async () => {
    resetRateLimits();
    process.env.EMAIL_PROVIDER = 'supabase';
    try {
      const before = hosted.length;
      process.env.EMAIL_TEST_RECIPIENTS = address;
      assert.equal(await (await send('unknown@example.org')).text(), result);
      assert.equal(hosted.length, before);
      for (const [endpoint, target] of [
        ['/admin-link', '/admin'],
        [path, '/auth/callback'],
      ]) {
        assert.equal((await send(address, endpoint, true)).status, 200);
        assert.equal(
          hosted.at(-1).url.searchParams.get('redirect_to'),
          'https://flexhire.test' + target,
        );
        assert.equal(hosted.at(-1).body.create_user, false);
      }
      emailEnabled = false;
      await getSupabaseAuthSettings({ forceRefresh: true });
      assert.equal((await send(address)).status, 503);
      assert.equal(hosted.length, before + 2);
    } finally {
      emailEnabled = true;
      await getSupabaseAuthSettings({ forceRefresh: true });
      delete process.env.EMAIL_TEST_RECIPIENTS;
      process.env.EMAIL_PROVIDER = 'resend';
    }
  });
  await t.test('rate limits and errors contain no provider data', async () => {
    resetRateLimits();
    const response = await send('busy@example.org');
    assert.equal(response.status, 429);
    const sender = await send('throttle@example.org');
    assert.equal(sender.status, 429);
    assert.ok(Number(sender.headers.get('retry-after')) > 0);
    assert.doesNotMatch(await sender.text(), /one-time-test-value/);
    assert.doesNotMatch(
      (await response.text()) + JSON.stringify(getServerEvents()),
      /private-error|one-time-test-value|never-return|test-server|@example.org/,
    );
    resetRateLimits();
    for (let i = 0; i < 4; i++) assert.equal((await send('unknown@example.org')).status, 200);
    const denied = await send('UNKNOWN@example.org', path, true);
    assert.equal(denied.status, 429);
    assert.ok(Number(denied.headers.get('retry-after')) > 0);
  });
  if (process.argv.includes('--smtp'))
    await t.test(
      'local TLS test inbox receives exactly one message and one sign-in link',
      async () => {
        resetRateLimits();
        const { checkSmtp } = await import('./identity_smtp.mjs');
        await checkSmtp(send);
      },
    );
  if (process.argv.includes('--browser'))
    await t.test(
      'Chromium desktop and mobile reject expired and reused links, accept a fresh link',
      async () => {
        const { checkCallbacks } = await import('./identity_browser.mjs');
        await checkCallbacks(app, host, mails, http);
      },
    );
  await t.test('provider and sign-in secrets absent in application logs', () => {
    assert.ok(
      !/fixture-access|private-error|one-time-test-value|never-return|test-server|@example.org/.test(
        logs.join(' ') + JSON.stringify(getServerEvents()),
      ),
    );
  });
  await t.test('no service keys or credentials in browser config', async () => {
    const jwt = (role) =>
      'eyJhbGciOiJIUzI1NiJ9.' +
      Buffer.from(JSON.stringify({ role })).toString('base64url') +
      '.fixture';
    for (const key of ['sb_secret_fixture', 'test-server', jwt('service_role')]) {
      process.env.SUPABASE_ANON_KEY = key;
      const config = getSupabasePublicConfig();
      assert.equal(config.isConfigured, false);
      assert.equal(config.supabaseAnonKey, '');
    }
    process.env.SUPABASE_ANON_KEY = jwt('anon');
    assert.equal(getSupabasePublicConfig().isConfigured, true);
    process.env.PUBLIC_APP_URL = 'https://someone:private@flexhire.test/';
    assert.doesNotMatch(JSON.stringify(getSupabasePublicConfig()), /private/);
    resetRateLimits();
    assert.equal((await send('test@example.org')).status, 503);
  });
});
