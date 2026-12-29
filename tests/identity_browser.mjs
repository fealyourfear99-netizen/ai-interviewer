// Run the built UI locally or on an exact preview host. Provider, session and
// device responses are fixtures. Only the application shell and assets use the network.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import express from 'express';

export async function checkCallbacks(app, host, inbox, http) {
  app.use(express.static('frontend/public'));
  app.get('/auth/callback', (_req, res) => res.sendFile('index.html', { root: 'frontend/public' }));
  const preview = process.argv.find((arg) => arg.startsWith('https://'));
  if (preview) {
    assert.match(
      preview,
      /^https:\/\/ai-interviewer-[a-z0-9]+-fealyourfear99-2639s-projects\.vercel\.app$/,
    );
    const response = await http(preview + '/api/auth/supabase/config', {
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    });
    assert.equal(response.status, 200);
    const config = await response.json();
    assert.equal(config.publicAppUrl, preview);
    assert.ok(config.authOrigins.includes(preview));
    assert.ok(!JSON.stringify(config).includes('sb_secret_'));
    assert.equal(typeof config.emailLinksEnabled, 'boolean');
    host = preview;
  }
  const browser = await chromium.launch();
  try {
    for (const width of [1280, 390]) {
      for (const admin of [true, false]) {
        const mail = inbox[admin ? 0 : 1];
        const href = mail.html.match(/href="([^"]+#sign_in=[^"]+)"/)[1].replaceAll('&amp;', '&');
        const link = new URL(href);
        const token = new URLSearchParams(link.hash.slice(1)).get('sign_in');
        assert.ok(token);
        assert.equal(link.origin, 'https://flexhire.test');
        assert.equal(link.pathname, '/auth/callback');
        const url = host + link.pathname + link.hash;
        let used = false;
        for (const state of ['expired', 'valid', 'replay']) {
          const page = await browser.newPage({ viewport: { width, height: 850 } });
          page.setDefaultTimeout(preview ? 25000 : 6500);
          const logs = [],
            requests = [],
            verify = [],
            sync = [];
          page.on('console', (m) => logs.push(m.text()));
          page.on('pageerror', (e) => logs.push(e.message));
          await page.route('**/*', (route) => {
            const request = route.request();
            const target = new URL(request.url());
            requests.push(target.origin + target.pathname + target.search);
            if (
              target.origin === 'https://project.supabase.test' &&
              target.pathname === '/auth/v1/verify'
            ) {
              if (request.method() === 'OPTIONS')
                return route.fulfill({
                  status: 204,
                  headers: {
                    'access-control-allow-origin': host,
                    'access-control-allow-methods': 'POST',
                    'access-control-allow-headers': '*',
                  },
                });
              verify.push(request.postDataJSON());
              const headers = { 'access-control-allow-origin': host };
              if (state === 'expired' || used)
                return route.fulfill({
                  status: 403,
                  headers,
                  json: { code: 'otp_expired', msg: 'Expired token ' + token },
                });
              used = true;
              return route.fulfill({
                headers,
                json: {
                  access_token: 'fixture-access',
                  refresh_token: 'fixture-refresh',
                  expires_in: 3600,
                  token_type: 'bearer',
                  user: { id: 'fixture-user', email: mail.to[0] },
                },
              });
            }
            if (target.origin !== host) return route.abort();
            if (target.pathname === '/api/auth/supabase/sync') {
              sync.push(request.postDataJSON().accessToken);
              return route.fulfill({
                json: {
                  token: 'fixture-session',
                  user: { email: mail.to[0] },
                  org: { id: 'fixture-org' },
                },
              });
            }
            if (target.pathname === '/api/devices')
              return route.fulfill({ json: { handle: 'fixture-device', preferences: {} } });
            if (['/admin', '/app'].includes(target.pathname))
              return route.fulfill({ contentType: 'text/html', body: 'Destination' });
            if (
              target.pathname.startsWith('/api/') &&
              target.pathname !== '/api/auth/supabase/config'
            )
              return route.fulfill({ json: {} });
            if (preview && target.pathname === '/api/auth/supabase/config') {
              return route.fulfill({
                json: {
                  success: true,
                  isConfigured: true,
                  supabaseUrl: 'https://project.supabase.test',
                  supabaseAnonKey: 'sb_publishable_fixture',
                  publicAppUrl: preview,
                  authOrigins: [preview],
                },
              });
            }
            if (request.method() !== 'GET') return route.abort();
            return route.continue();
          });
          if (state === 'expired' && !admin) {
            await page.goto(
              host +
                '/auth/callback#error=access_denied&error_code=otp_expired&error_description=' +
                token,
            );
            await page.getByText(/couldn’t verify this sign-in/i).waitFor();
            assert.equal(page.url(), host + '/auth/callback');
            assert.equal(sync.length, 0);
          }
          await page.goto(url);
          const button = page.getByRole('button', {
            name: admin ? 'Continue to admin verification' : 'Continue to workspace',
          });
          await button.waitFor();
          await page.waitForURL(host + '/auth/callback');
          assert.equal(verify.length, 0, 'passive open must not consume a link');
          await button.click();
          if (state === 'valid') {
            await page.waitForURL(host + (admin ? '/admin' : '/app'));
            assert.equal(used, true);
            assert.deepEqual(sync, admin ? [] : ['fixture-access']);
            if (admin)
              assert.ok(
                await page.evaluate(() =>
                  sessionStorage
                    .getItem('roundone_admin_provider_session')
                    ?.includes('fixture-access'),
                ),
              );
          } else {
            await page.getByText(/link is invalid or has expired/i).waitFor();
            assert.equal(page.url(), host + '/auth/callback');
            assert.equal(sync.length, 0);
            assert.equal(
              await page.evaluate(
                () =>
                  sessionStorage.getItem('roundone_admin_provider_session') ||
                  localStorage.getItem('roundone_auth_token'),
              ),
              null,
            );
            assert.equal(
              await page.getByText('Return to sign in').getAttribute('href'),
              admin ? '/admin' : '/signin',
            );
          }
          assert.equal(verify.length, 1);
          assert.ok(verify[0].token_hash === token && verify[0].type === 'email');
          assert.ok(
            ![...logs, ...requests].some((s) =>
              [token, 'fixture-access', 'fixture-refresh', 'test-server'].some((value) =>
                s.includes(value),
              ),
            ),
            'sensitive value in browser logs or request URL',
          );
          await page.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
}
