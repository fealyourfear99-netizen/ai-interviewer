import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { once } from 'node:events';
import { existsSync } from 'node:fs';

assert.equal(existsSync('frontend/public/admin.html'), false, 'Run npm run build first');
Object.assign(process.env, {
  JWT_SECRET: randomBytes(32).toString('hex'),
  ENCRYPTION_MASTER_KEY: randomBytes(32).toString('hex'),
  DOTENV_CONFIG_PATH: '/dev/null',
  VERCEL: '1',
  NODE_ENV: 'test',
  TEST_SQLITE_IN_MEMORY: '1',
  DATABASE_URL: '',
  PGPASSWORD: '',
});
const { default: app } = await import('../backend/src/server.js');
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch();
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    await page.route('**/*', (route) =>
      route
        .request()
        .url()
        .startsWith(base + '/')
        ? route.continue()
        : route.abort(),
    );
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const response = await page.goto(base + (width === 390 ? '/admin.html' : '/admin'));
    assert.equal(response.status(), 200);
    assert.match(response.headers()['cache-control'], /no-store/);
    assert.equal(response.headers()['x-frame-options'], 'DENY');
    assert.match(response.headers()['content-security-policy'], /frame-ancestors 'none'/);
    assert.doesNotMatch(await response.text(), /<script>/);
    assert.match(response.headers()['x-robots-tag'], /noindex/);
    assert.match(await response.text(), /src="\/admin-assets\//);
    await page.getByRole('heading', { name: 'Admin sign in' }).waitFor({ timeout: 10000 });
    const method = page.getByRole('button', { name: 'Admin ID', exact: true });
    if (await method.isVisible()) await method.click();
    await page.getByText('Admin full name', { exact: true }).waitFor({ timeout: 5000 });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    assert.deepEqual(errors, []);
    await page.getByText('Back to FlexHire').click();
    await page.waitForURL(base + '/');
    assert.equal(await page.locator('script[src^="/admin-assets/"]').count(), 0);
    console.log(width, 'admin login, ID form and exit passed');
    await page.close();
  }
  assert.equal((await fetch(base + '/health?require=postgres')).status, 503);
  for (const path of ['stats', 'access']) {
    assert.equal((await fetch(base + '/api/admin/' + path)).status, 401);
  }
  console.log('Protected admin APIs reject signed-out visitors');
} finally {
  await browser?.close();
  server.close();
}
