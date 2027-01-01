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
  for (const width of [1440, 390]) {
    for (const reducedMotion of ['no-preference', 'reduce']) {
      const p = await browser.newPage({
        viewport: { width, height: 850 },
        isMobile: width < 500,
        reducedMotion,
      });
      p.setDefaultTimeout(16000);
      const loads = [];
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      await p.route('**/*', (route) => {
        const u = new URL(route.request().url());
        if (u.origin !== origin) return route.abort();
        if (u.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
        loads.push(u.pathname);
        return route.continue();
      });
      await p.addInitScript(() => {
        window.films = 0;
        document.addEventListener(
          'ended',
          (e) => {
            if (e.target.matches('.fh-film video')) window.films++;
          },
          true,
        );
      });
      await p.goto(origin, { waitUntil: 'domcontentloaded' });
      const film = p.locator('.fh-film video');
      await film.waitFor({ state: 'attached' });
      const poster = await film.evaluate((v) => new URL(v.poster).pathname);
      if (reducedMotion === 'reduce') {
        await p.waitForTimeout(500);
        assert.ok(!loads.some((x) => x.endsWith('.mp4')));
        await p.getByRole('button', { name: 'Play film' }).click();
      }
      await p.waitForFunction(() => document.querySelector('.fh-film video')?.currentTime > 0);
      const movie = loads.findIndex((x) => x.endsWith('.mp4'));
      assert.ok(loads.includes(poster) && loads.indexOf(poster) < movie);
      const image = p.locator('.fh-invite img');
      const box = await image.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= width);
      if (box.y > 1010) assert.ok(!loads.some((x) => x.includes('priya-interview')));
      await film.evaluate((v) => {
        v.playbackRate = 4;
      });
      const expected = reducedMotion === 'reduce' ? 1 : 2;
      await p.waitForFunction(
        (n) => window.films === n && document.querySelector('.fh-film video').ended,
        expected,
      );
      assert.ok(
        await film.evaluate((v) => v.paused && v.videoWidth === 1600 && v.videoHeight === 580),
      );
      await image.scrollIntoViewIfNeeded();
      await p.waitForFunction(() => document.querySelector('.fh-invite img')?.naturalWidth > 0);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      assert.deepEqual(errors, []);
      console.log(width, reducedMotion, expected, 'plays, poster, scroll and width OK');
      await p.close();
    }
  }
} finally {
  await browser.close();
  s.close();
}
