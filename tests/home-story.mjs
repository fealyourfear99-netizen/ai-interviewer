import { chromium } from 'playwright';
import express from 'express';
import assert from 'node:assert/strict';
// Standalone Playwright test against the built app. All API responses are synthetic.
const app = express();
app.use(express.static('frontend/public'));
app.use((_, res) => res.sendFile('index.html', { root: 'frontend/public' }));
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const browser = await chromium.launch();
const base = 'http://127.0.0.1:' + server.address().port;
try {
  for (const width of [390, 1366, 768, 360, 1920]) {
    const p = await browser.newPage({
      viewport: { width, height: width === 1366 ? 768 : width === 1920 ? 1080 : 844 },
      isMobile: width < 500,
      hasTouch: width < 800,
      reducedMotion: width === 360 ? 'reduce' : 'no-preference',
    });
    p.setDefaultTimeout(4500);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route('**/*', (r) => {
      const u = new URL(r.request().url());
      if (u.origin !== base) return r.abort();
      if (u.pathname.startsWith('/api/')) return r.fulfill({ json: {} });
      return r.continue();
    });
    await p.addInitScript(() => {
      new PerformanceObserver((l) => (window.lastPaint = l.getEntries().at(-1).startTime)).observe({
        type: 'largest-contentful-paint',
        buffered: true,
      });
    });
    await p.goto(base + '/?src=test');
    await p.locator('#hero-heading').waitFor();
    await p.evaluate(() => document.fonts.ready);
    const photo = async (name) => {
      if (process.env.SHOTS)
        await p.screenshot({
          path: '/tmp/' + process.env.SHOTS + width + name + '.jpg',
          quality: 85,
        });
    };
    await photo('top');
    console.log(
      width,
      'local LCP (ms)',
      await p.evaluate(() => window.lastPaint),
      'full width',
      await p.evaluate(() => document.documentElement.scrollWidth),
    );

    const nodes = p.locator('.fh-node');
    assert.equal(await nodes.count(), 9);
    const scroll = async (sel, block = 'start') => {
      await p
        .locator(sel)
        .evaluate((el, block) => el.scrollIntoView({ behavior: 'instant', block }), block);
      await p.evaluate(
        () =>
          new Promise((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => done(true))),
          ),
      );
    };
    const noOverflow = async () =>
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        true,
        'overflow at ' + width,
      );
    await noOverflow();
    const film = p.locator('.fh-film video');
    if (width !== 360) {
      await p.waitForFunction(() => document.querySelector('video').currentTime > 0);
      await p.locator('.fh-film-track').evaluate((el) =>
        window.scrollBy({
          top: el.getBoundingClientRect().top - 78 + innerHeight * 0.4,
          behavior: 'instant',
        }),
      );
      await p.waitForFunction(() => document.querySelector('video').paused);
      assert.ok(Math.abs((await p.locator('.fh-film-stage').boundingBox()).y - 78) < 2);
      await photo('transition');
      await scroll('#top');
      await p.waitForFunction(() => !document.querySelector('video').paused);
    } else assert.equal(await film.getAttribute('src'), null);
    assert.equal(await p.locator('.fh-film-controls a').last().getAttribute('href'), '/interview');
    await p.locator('.fh-hero-actions a').click();
    await p.waitForFunction(
      () =>
        Math.abs(document.querySelector('#inside-interview').getBoundingClientRect().top - 90) < 2,
    );
    assert.equal(new URL(p.url()).search, '?src=test');
    const player = p.locator('.fh-sample-audio button');
    await player.click();
    await p.waitForFunction(() => document.querySelector('audio').currentTime > 0);
    await p.locator('audio').evaluate((el) => (el.currentTime = 5));
    await p.locator('[data-speaker="Priya"]').waitFor();
    await photo('demo');
    await scroll('#pricing');
    await p.waitForFunction(() => document.querySelector('audio').paused);
    await scroll('#sample-answer');
    for (const score of [86, 82]) {
      await p.getByRole('button', { name: 'Next question' }).click();
      await player.click();
      await p.waitForFunction(() => document.querySelector('audio').currentTime > 0);
      assert.match(
        await p.locator('.fh-ratings button[aria-pressed=true]').innerText(),
        new RegExp(String(score)),
      );
    }
    assert.ok(await p.getByRole('button', { name: 'Next question' }).isDisabled());
    await p.locator('.fh-ratings button').first().click();
    assert.match(await p.locator('.fh-response mark').innerText(), /needed it by four/);
    await scroll('#how-it-works');
    await p.getByLabel('Sample role').selectOption({ label: 'Data analyst' });
    await p.locator('.fh-editor textarea').fill('  ');
    assert.ok(await p.getByRole('button', { name: 'Preview invite' }).isDisabled());
    await p.locator('.fh-editor textarea').fill('Why did sales drop?');
    await p.getByRole('button', { name: 'Preview invite' }).click();
    assert.equal(await p.locator('.fh-invite p').innerText(), 'Why did sales drop?');
    await scroll('#interview-step-preview', 'center');
    await photo('invite');
    await p.getByRole('button', { name: 'Reset', exact: true }).click();
    assert.match(await p.locator('.fh-editor textarea').inputValue(), /Sales fell/);
    await scroll('#features', 'center');
    const steps = [
      'capabilities',
      'how-it-works',
      'how-it-works',
      'inside-interview',
      'sample-answer',
      'sample-scorecard',
      'sample-scorecard',
      'workspace-tour',
      'workspace-tour',
    ];
    for (let i = 0; i < 9; i++) {
      const node = nodes.nth(i);
      await node.click();
      const detail = p.locator('#feature-detail');
      assert.equal(await detail.count(), 1);
      assert.equal(await node.getAttribute('aria-expanded'), 'true');
      assert.equal(
        await detail.locator('strong').innerText(),
        (await node.innerText()).replace(/^\d\s*/, '').trim(),
      );
      await noOverflow();
      if (i === 4) {
        await scroll(width > 720 ? '.fh-map' : '#feature-detail', 'center');
        await p.waitForTimeout(300);
        await photo('tree');
      }
      await detail.locator('a').click();
      await p.waitForFunction(
        (id) => Math.abs(document.getElementById(id).getBoundingClientRect().top - 90) < 2,
        steps[i],
      );
      if (i > 6)
        assert.equal(
          await p.locator('.fh-tour-actions [aria-pressed="true"]').innerText(),
          i === 7 ? 'Compare answers' : 'Plan a follow-up',
        );
      await scroll('#features', 'center');
    }
    await nodes.first().press('Enter');
    await nodes.first().press('Escape');
    assert.equal(await p.locator('#feature-detail').count(), 0);
    await p.getByRole('button', { name: 'Resume scroll story' }).click();
    await scroll('#workspace-tour');
    await p.getByRole('button', { name: 'Choose skills' }).click();
    assert.match(await p.locator('.fh-tour-preview').innerText(), /Follow-through/);
    await p.getByRole('button', { name: 'Manual calls' }).click();
    await p.getByText('9:00 · Priya').waitFor();
    await p.getByRole('button', { name: 'With FlexHire', exact: true }).click();
    await p.getByText('Priya Nair', { exact: false }).first().waitFor();
    await photo('workspace');
    await scroll('#capabilities');
    assert.equal(await p.locator('#capabilities .fh-template').count(), 3);
    await noOverflow();
    await scroll('#get-started');
    assert.ok(await p.locator('#get-started button').isVisible());
    await scroll('#faq');
    await p.getByRole('button', { name: /Who reviews/ }).click();
    await p.getByText(/hiring team reads/).waitFor();
    await scroll('#pricing');
    const quantity = p.getByLabel('Interview quantity');
    await quantity.fill('100');
    assert.equal(await p.locator('.fh-quantity output').innerText(), '$25.88');
    await p.getByLabel('Increase quantity').click();
    assert.equal(await quantity.inputValue(), '101');
    await p.getByLabel('Decrease quantity').click();
    await photo('pricing');
    await noOverflow();
    await p.locator('.fh-quantity button').last().click();
    await p.waitForURL('**/signup?next=*');
    assert.equal(new URL(p.url()).searchParams.get('next'), '/app/billing?quantity=100');
    await p.goto(base + '/#features');
    await p.locator('#features').waitFor();
    await p.waitForFunction(
      () => Math.abs(document.querySelector('#features').getBoundingClientRect().top - 90) < 2,
    );
    await scroll('#top');
    await p.locator('.fh-hero-actions button').click();
    await p.waitForURL('**/signup');
    await p.goto(base);
    await p.locator('.fh-film-controls a[href="/interview"]').click();
    await p.waitForURL('**/interview');
    assert.deepEqual(errors, []);
    console.log('PASS', width, 'film, sample, 9 actions, workspace, FAQ, prices, signup and join');
    await p.close();
  }
  const offline = await browser.newPage({
    viewport: { width: 390, height: 844 },
    colorScheme: 'dark',
  });
  offline.setDefaultTimeout(5500);
  await offline.route('**/*', (r) => {
    const url = new URL(r.request().url());
    if (url.origin !== base || /\.(mp3|mp4)$/.test(url.pathname)) return r.abort();
    if (url.pathname.startsWith('/api/')) return r.fulfill({ json: {} });
    return r.continue();
  });
  await offline.goto(base);
  await offline.locator('.fh-film-frame > img').waitFor();
  await offline.locator('.fh-sample-audio button').click();
  await offline.getByText(/Audio couldn’t play/).waitFor();
  assert.ok(await offline.locator('.fh-response mark').isVisible());
  await offline.locator('#capabilities .fh-template button').first().click();
  await offline.waitForURL('**/signup?next=*');
  assert.match(new URL(offline.url()).searchParams.get('next'), /^\/app\/templates\?role=./);
  console.log('PASS offline media fallbacks and template selection through signup');
  await offline.close();
} finally {
  await browser.close();
  server.close();
}
