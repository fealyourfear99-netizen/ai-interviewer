import express from 'express';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
// Run after npm run build. Only the static UI is served. All API responses are synthetic.
const serverApp = express(),
  root = 'frontend/public';
serverApp.use(express.static(root));
serverApp.use((_, res) => res.sendFile('index.html', { root }));
const s = serverApp.listen(0, '127.0.0.1');
await new Promise((r) => s.once('listening', r));
const browser = await chromium.launch();
const origin = 'http://127.0.0.1:' + s.address().port;

try {
  for (const width of [1360, 390, 320, 768]) {
    const p = await browser.newPage({ viewport: { width, height: 854 }, reducedMotion: 'reduce' });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.setDefaultTimeout(19000);
    await p.addInitScript(() => {
      localStorage.setItem('flexhire_theme_pref', 'light');
      if (location.pathname === '/admin' && !location.search)
        localStorage.setItem(
          'roundone_admin_token',
          'fh-admin-00000000-0000-4000-8000-000000000001',
        );
      if (location.pathname.startsWith('/app'))
        localStorage.setItem(
          'roundone_auth_token',
          'fh-workspace-00000000-0000-4000-8000-000000000002',
        );
    });
    const stats = {
      users: { total: 42, pending: 2 },
      orgs: 17,
      interviews: { total: 80, completed: 64 },
      completionRate: 80,
      avgScore: 73,
      candidates: 76,
      jobs: 12,
      tokens: { estCostInr: 265, estCostUsd: 3.2 },
      topCompanies: ['Field Studio', 'Paper & Ink', 'Design office'].map((name, i) => ({
        name,
        id: i + 1,
        included_interviews: 11,
        interview_count: 12,
        completed_count: 11 - i,
      })),
    };
    const requests = [];
    await p.route('**/*', (r) => {
      const u = new URL(r.request().url());
      if (u.origin !== origin) return r.abort();
      if (!['fetch', 'xhr'].includes(r.request().resourceType())) return r.continue();
      if (new URL(p.url()).pathname === '/app')
        requests.push(u.pathname.replace(/^\/api\//, '/') + u.search);
      if (u.pathname === '/api/auth/supabase/config' && p.url().includes('/admin?guest'))
        return r.fulfill({ json: { isConfigured: true } });
      if (['/api/admin/auth/email-link', '/api/candidate/sign-in'].includes(u.pathname))
        return r.fulfill({ status: 503, json: { error: 'Unavailable' } });
      const a =
        p.url().includes('/admin') || r.request().headers().authorization?.includes('fh-admin');
      const data = {
        'privacy/workspace': { state: 'allowed' },
        'auth/me': {
          user: {
            role: a ? 'superadmin' : 'owner',
            permission: a ? 'owner' : undefined,
            id: 't1',
            full_name: 'Test Recruiter',
            email: 'test@example.com',
          },
          org: {
            name: 'Field Studio',
            plan: 'free_trial',
            id: 't',
            setup_completed: true,
            company_setup_completed: true,
          },
        },
        jobs: [
          {
            id: 'job1',
            title: 'Frontend Engineer',
            max_minutes: 30,
            max_questions: 6,
            active: true,
          },
        ],
        usage: { totalJobs: 1, completedInterviews: 4 },
        'org/responses': { total: 0, completed: 0, average: null, counts: {}, recent: [] },
        'billing/balance': { creditsRemaining: 10, plan: 'free_trial' },
        'admin/stats': { stats },
        'admin/activities': {
          activities: ['admin_login', 'access_code_verified', 'user_update'].map((action, i) => ({
            id: i,
            action,
            created_at: '2026-12-25T11:42:12Z',
            email: 'test@example.com',
          })),
        },
      };
      return r.fulfill({
        json: data[u.pathname.replace(/^\/(?:api\/)?(?:admin\/(?=auth\/))?/, '')] ?? {},
      });
    });
    const checkLayout = async (name) => {
      await p.evaluate(() => document.fonts.ready);
      assert.deepEqual(errors, []);
      assert.ok(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        name + ' overflow ' + width,
      );
      console.log(width, name, 'ok');
    };
    for (const path of ['signin', 'signup', 'interview', 'app', 'admin']) {
      await p.goto(origin + '/' + path, { waitUntil: 'domcontentloaded' });
      await p
        .locator(
          {
            app: '.fh-summary',
            admin: '.fh-org-result progress',
            signup: '#auth-full-name',
            signin: '.fh-role-picker',
            interview: '#candidate-token-input',
          }[path],
        )
        .first()
        .waitFor();
      await checkLayout(path);
      if (path === 'admin') {
        assert.equal(await p.locator('.fh-org-result progress').count(), 3);
        assert.equal(await p.locator('.fh-summary dt').count(), 4);
        assert.ok(
          await p
            .locator('.fh-summary')
            .evaluate(
              (el) =>
                el.nextElementSibling.getBoundingClientRect().y -
                  el.getBoundingClientRect().bottom >
                12,
            ),
        );
        await p.getByRole('button', { name: 'Review pending (2)' }).click();
        await p.getByRole('heading', { name: 'Accounts', exact: true }).waitFor();
      }
      if (path === 'app') {
        for (const endpoint of ['/jobs', '/org/responses?view=overview', '/billing/balance']) {
          assert.equal(
            requests.filter((path) => path === endpoint).length,
            1,
            JSON.stringify(requests),
          );
        }
        assert.ok(!requests.includes('/org/responses'));
        assert.equal(await p.locator('#workshop-role').inputValue(), 'job1');
        await p.getByRole('button', { name: 'Invite', exact: true }).click();
        await p.getByRole('button', { name: 'Close share modal' }).click();
        assert.equal(
          await p
            .getByRole('link', { name: 'Edit interview', exact: true })
            .first()
            .getAttribute('href'),
          '/app/interviews/job1',
        );
        if (width < 1024) {
          await p.locator('#workspace-menu-button').click();
          await p.locator('#workspace-menu').waitFor();
        }
      }
      if (path === 'signup') {
        assert.equal(
          await p.locator('#auth-password').getAttribute('autocomplete'),
          'new-password',
        );
        await p.locator('#auth-full-name').fill('Demo Recruiter');
      }
      if (path === 'interview') {
        assert.equal(await p.locator('#candidate-token-input').evaluate((el) => el.required), true);
        await p.getByRole('button', { name: 'Open interview' }).click();
        assert.ok(
          await p.locator('#candidate-token-input').evaluate((el) => el.validity.valueMissing),
        );
      }

      if (path === 'signin') {
        const btn = p.getByRole('button', { name: /recruiter/i }).first();
        assert.ok(await btn.isVisible());
        await btn.click();
        await p.locator('.fh-device-settings').waitFor();
        await checkLayout('recruiter');
        await p.locator('.fh-device-settings summary').click();
        await p.getByRole('checkbox', { name: /Remember my email/ }).check();
        await p.getByRole('tab', { name: 'Create account' }).click();
        await p.getByRole('tab', { name: 'Sign in' }).click();
        await p.getByText('Recruiter sign in', { exact: true }).first().waitFor();
        await p.locator('.fh-email-method button').first().click();
        await p.locator('#auth-password').waitFor();
        await p.getByRole('button', { name: 'Show password' }).click();
        assert.equal(await p.locator('#auth-password').getAttribute('type'), 'text');
        await p.getByRole('button', { name: 'Switch account type' }).click();
        await p.locator('.fh-invite-shortcut a').click();
        await p.locator('#candidate-token-input').waitFor();
        await p.evaluate(() => localStorage.removeItem('fh.rememberEmail'));
      }
    }
    await p.evaluate(() => localStorage.clear());
    await p.goto(origin + '/admin?guest=1');
    const send = p.getByRole('button', { name: 'Email me a sign-in link' });
    const email = p.getByRole('textbox', { name: 'Admin email' });
    await email.fill('qa@example.test');
    await send.click();
    await p.getByRole('button', { name: 'Use password instead' }).click();
    assert.equal(await email.inputValue(), 'qa@example.test');
    await p.getByRole('button', { name: 'Sign in with password' }).waitFor();
    assert.equal(await p.getByRole('alert').count(), 0);
    await checkLayout('admin email fallback');
    await p.goto(origin + '/portal/profile');
    await p.getByRole('textbox', { name: 'Email address' }).fill('qa@example.test');
    await send.click();
    await p
      .getByRole('alert')
      .filter({ hasText: /couldn’t email/ })
      .waitFor();
    await checkLayout('candidate email fallback');
    await p.getByRole('link', { name: 'Open an interview with your invitation' }).click();
    await p.locator('#candidate-token-input').waitFor();
    assert.deepEqual(errors, []);
    await p.close();
  }
} finally {
  await browser.close();
  s.close();
}
