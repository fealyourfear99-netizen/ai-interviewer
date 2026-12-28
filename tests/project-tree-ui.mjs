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
  for (const width of [1280, 768, 390]) {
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
    let identity = {
      id: 'test',
      role: 'superadmin',
      full_name: 'Aditya Example',
      permission: 'owner',
    };
    await page.route('**/*', (route) => {
      const u = new URL(route.request().url());
      if (u.hostname !== '127.0.0.1') return route.abort();
      if (!u.pathname.startsWith('/api/')) return route.continue();
      return route.fulfill({
        json:
          u.pathname === '/api/admin/stats'
            ? {
                success: true,
                stats: {
                  users: { total: 1, pending: 0 },
                  orgs: 1,
                  interviews: { total: 0 },
                  tokens: { estCostInr: 0, estCostUsd: 0 },
                  studio: {
                    avg: 94,
                    ready: 2,
                    held: 1,
                    failed: 0,
                    used: 1,
                    revise: 1,
                    rejected: 0,
                  },
                },
              }
            : u.pathname.endsWith('project-tree')
              ? plan
              : u.pathname.endsWith('/auth/me')
                ? { user: identity }
                : {},
      });
    });
    const base = 'http://127.0.0.1:' + server.address().port + '/admin';
    await page.goto(base);
    try {
      await page.getByRole('heading', { name: 'Overview', exact: true }).waitFor();
      await page.evaluate(() => document.fonts.ready);
      await page.getByRole('heading', { name: 'Question Studio · Preview' }).waitFor();
      await page.getByText('94/100', { exact: true }).waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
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
      const me = page.locator('.tm-person[data-mine=true]');
      assert.match(await me.innerText(), /Aditya/);
      assert.equal(await page.locator('.tm-person').count(), 4);
      assert.equal(await page.locator('.tm-edges path').count(), 4);
      for (const [person, id] of Object.entries(plan.current)) {
        if (!id) continue;
        const lane = page.getByRole('region', {
          name: person + ' tasks',
          exact: true,
        });
        assert.equal(
          await lane.locator('.tm-level').innerText(),
          plan.levels[person] + ' difficulty',
        );
        assert.match(await lane.locator('.tm-person').innerText(), new RegExp(id));
        assert.equal(
          await lane.locator('.tm-leaf.tm-current button').getAttribute('id'),
          'tr-' + id,
        );
      }
      await page.locator('.tm-fog').waitFor({ state: 'attached' });
      assert.equal(await me.evaluate((el) => getComputedStyle(el).display), 'grid');
      if (width === 390)
        assert.equal(
          await page
            .locator('.tm-current>.tr-task')
            .first()
            .evaluate((el) => getComputedStyle(el).animationName),
          'none',
        );
      await click('Only me');
      await check();
      const myTasks = plan.groups.filter((g) => g.owner === 'Aditya').flatMap((g) => g.tasks);
      assert.equal(await page.locator('.tm-person').count(), 1);
      await click('Expand all');
      assert.equal(await page.locator('.tr-task').count(), myTasks.length);
      const completed = myTasks.filter((t) => /^D[1-8]$/.test(t.id) && t.verified);
      for (const task of completed) {
        const node = page.locator('#tr-' + task.id);
        assert.equal(await node.locator('.tr-dot.Verified').count(), 1);
      }
      if (completed.length) {
        await page.locator('#tr-' + completed.at(-1).id).click();
        assert.doesNotMatch(await page.locator('#tr-detail .tr-origin').innerText(), /Pending/);
        await click('Back to tree');
      }
      await page.locator('#tr-A03').click();
      const required = page.getByRole('region', { name: 'Prerequisites' });
      const downstream = page.getByRole('region', { name: 'Unlocks' });
      const dependency = required.getByRole('button', { name: /P08.*Piyush/ });
      assert.match(await dependency.innerText(), /Switch to All/);
      await dependency.click();
      assert.equal(await page.locator('.tm-person').count(), 4);
      assert.equal(await page.locator('#tr-detail h2').innerText(), 'Interview controller');
      await downstream.getByRole('button', { name: /A03.*Aditya/ }).click();
      assert.match(await page.locator('#tr-detail h2').innerText(), /Monaco/);
      await click('Show in tree');
      assert.equal(await page.locator('#tr-A03').getAttribute('aria-current'), 'true');
      await click('Only me');
      await click('Updates');
      assert.equal(
        await page.locator('.tr-event').count(),
        plan.history.filter((e) => myTasks.some((t) => e.id === t.id)).length,
      );
      await page.keyboard.press('Escape');
      await click('Expand all');
      await click('List');
      await check();
      assert.equal(await page.locator('.tr-task').count(), myTasks.length);
      await click('All');
      await click('Tree');
      await click('Expand all');
      assert.equal(await page.locator('.tr-task').count(), plan.total);
      assert.equal(await page.locator('.tr-task .Next').count(), Number(Boolean(plan.next)));
      await check();
      await click('Collapse all');
      assert.equal(await page.locator('.tr-task').count(), 0);
      await page.getByLabel('Search tasks').fill('V11');
      await page.locator('#tr-V11').click();
      assert.match(await page.locator('#tr-detail').innerText(), /Barge-in/);
      await click('Back to tree');
      await page.getByRole('dialog').waitFor({ state: 'hidden' });
      await page.getByLabel('Search tasks').clear();
      await page
        .locator('.tr-root small')
        .filter({ hasText: plan.total + ' tasks' })
        .waitFor();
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
      await page.getByLabel('Task status').selectOption('Waiting');
      assert.equal(
        await page.locator('.tr-task').count(),
        plan.groups.flatMap((g) => g.tasks).filter((t) => !t.held && t.blockedBy.length).length,
      );
      await page.getByLabel('Task status').selectOption('Verified');
      assert.equal(await page.locator('.tr-task').count(), plan.verified);
      await page.getByRole('button', { name: 'Updates', exact: true }).focus();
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
      for (const [permission, name] of [
        ['administrator', 'Piyush'],
        ['developer', 'Himanshu'],
        ['developer', 'Harshit'],
      ]) {
        identity = { ...identity, id: name, permission, full_name: name + ' Example' };
        await page.reload();
        await me.waitFor();
        assert.ok((await me.innerText()).includes(name));
        assert.ok((await me.innerText()).includes(plan.current[name]));
        assert.equal(await page.getByRole('tab', { name: 'Login history' }).count(), 0);
        await click('Only me');
        assert.equal(await page.locator('.tm-person').count(), 1);
        await check();
      }
      identity = { ...identity, id: 'unmatched', full_name: 'Example' };
      await page.reload();
      await click('Only me');
      await page.getByText('Which branch is yours?').waitFor();
      await page.getByLabel('My project name').selectOption('Harshit');
      await page.reload();
      await me.waitFor();
      assert.match(await me.innerText(), /Harshit/);
      await page.getByRole('button', { name: 'Expand all' }).click();
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.locator('.tm-fog').waitFor({ state: 'detached' });
      await check();
      assert.deepEqual(errors, []);
      console.log(width, 'UI passed');
    } catch (e) {
      console.log(
        width,
        await page
          .getByLabel('Search tasks')
          .inputValue()
          .catch(() => 'no input'),
      );
      console.log(errors, (await page.locator('body').innerText()).slice(0, 500));
      throw e;
    }
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
