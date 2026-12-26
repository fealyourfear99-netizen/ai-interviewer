import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { projectTree } from '../backend/src/admin/project/tree.js';
import express from 'express';
const app = express();
app.use(express.static('frontend/public'));
app.get('/admin', (_req, res) => res.sendFile('index.html', { root: 'frontend/public' }));
const server = app.listen(0, '127.0.0.1');
await new Promise((ok, fail) => server.once('listening', ok).once('error', fail));
const browser = await chromium.launch();
const plan = projectTree();
try {
  for (const width of [1280, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: width === 390 ? 'reduce' : 'no-preference',
    });
    page.setDefaultTimeout(4500);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() =>
      localStorage.setItem('roundone_admin_token', 'fh-admin-00000000-0000-4000-8000-000000000001'),
    );
    await page.route('**/*', (route) => {
      const u = new URL(route.request().url());
      if (u.hostname !== '127.0.0.1') return route.abort();
      if (!u.pathname.startsWith('/api/')) return route.continue();
      return route.fulfill({
        json: u.pathname.endsWith('project-tree')
          ? plan
          : u.pathname.endsWith('/auth/me')
            ? { user: { id: 'test', role: 'superadmin', permission: 'owner' } }
            : {},
      });
    });
    const base = 'http://127.0.0.1:' + server.address().port + '/admin';
    await page.goto(base);
    try {
      await page.getByRole('heading', { name: 'Overview', exact: true }).waitFor();
      await page.evaluate(() => document.fonts.ready);
      const menu = page.getByRole('button', { name: 'Open menu' });
      if (await menu.isVisible()) await menu.click();
      await page
        .getByText('Project tree', { exact: true })
        .filter({ visible: true })
        .first()
        .click();
      await page.locator('.tr-root').waitFor();
      await page.goto(base + '?tab=tree');
      await page.locator('.tr-root').waitFor();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(350);
      if (process.env.TR_SCREEN) await page.screenshot({ path: '/tmp/tr' + width + '.png' });
      const check = async () =>
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await check();
      const click = (name) => page.getByRole('button', { name, exact: true }).click();
      await click('Expand all');
      assert.equal(await page.locator('.tr-task').count(), plan.total);
      assert.equal(await page.locator('.tr-task .Next').count(), Number(Boolean(plan.next)));
      await check();
      await click('Collapse all');
      assert.equal(await page.locator('.tr-task').count(), 0);
      await page.getByLabel('Search tasks').fill('V11');
      await page.locator('#tr-V11').click();
      assert.match(await page.locator('#tr-detail').innerText(), /Barge-in/);
      await page.getByLabel('Search tasks').fill('');
      await page.getByLabel('Team member').selectOption('Piyush');
      assert.equal(
        await page.locator('.tr-task').count(),
        plan.groups.filter((g) => g.owner === 'Piyush').flatMap((g) => g.tasks).length,
      );
      if (plan.next) {
        await page.locator('.tr-head .tr-jump').click();
        assert.equal(
          await page.locator('.tr-task[aria-current=true]').getAttribute('id'),
          'tr-' + plan.next,
        );
      }
      await page.getByLabel('Task status').selectOption('Verified');
      assert.equal(await page.locator('.tr-task').count(), plan.verified);
      await page.locator('.tr-tools button').last().focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.locator('.tr-event').count(), plan.history.length);
      if (plan.history.length) {
        await page.locator('.tr-event').first().click();
        assert.equal(
          await page.locator('.tr-task[aria-current=true]').getAttribute('id'),
          'tr-' + plan.history[0].id,
        );
      }
      await page.getByLabel('Task status').selectOption('On hold');
      assert.equal(
        await page.locator('.tr-task').count(),
        plan.groups.flatMap((g) => g.tasks).filter((t) => t.held).length,
      );
      await check();
      assert.deepEqual(errors, []);
      console.log(width, 'UI passed');
    } catch (e) {
      console.log(errors, (await page.locator('body').innerText()).slice(0, 500));
      throw e;
    }
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
