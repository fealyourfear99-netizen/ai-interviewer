import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { buildPractice } from '../scripts/build-practice.mjs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

function local() {
  const root = mkdtempSync(path.join(tmpdir(), 'fh-practice-'));
  buildPractice(root, { offline: true });
  return pathToFileURL(path.join(root, 'flexhire-templates.html')).href;
}
const url = process.argv[2] || local();
const browser = await chromium.launch({
  channel: process.env.PRACTICE_BROWSER || undefined,
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
});
async function exercise(width) {
  const mobile = width < 600;
  const page = await browser.newPage({
    viewport: { width, height: mobile ? 812 : 870 },
    isMobile: mobile,
    hasTouch: mobile,
  });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept('Checkout'));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  const f = page.frameLocator('main > iframe:visible');
  const el = (s) => f.locator(s);
  const click = (s) => el(s).click();
  const button = (name) => f.getByRole('button', { name, exact: true }).click();
  const fill = (s, v) => el(s).fill(v);
  const check = async (regex = /complete|correct/i) => {
    await click('#review button');
    assert.match(await el('#review span').innerText(), regex);
  };
  const select = async (i) => {
    await page.selectOption('#menu', { index: i });
    await el('.wbPreviewContent').waitFor();
    assert.equal(await page.locator('iframe:visible').getAttribute('data-index'), String(i));
  };
  assert.equal(await page.locator('#menu option').count(), 26);
  await page.click('#next');
  await page.click('#prev');
  await page.click('#mob');
  assert.ok((await page.locator('main').boundingBox()).width <= 390);
  await page.click('#desk');
  if (mobile) await page.click('#mob');
  await page.click('#wide');
  await page.locator('#restore').waitFor();
  await page.click('#restore');
  await page.locator('header').waitFor();
  for (let i = 0; i < 26; i++) {
    try {
      await select(i);
      await click('.roomGuide summary');
      await click('.roomGuide summary');
      if (i === 0 || i === 14 || i === 2) {
        await click('[data-jump="sheet"]');
        await fill('[aria-label="Row 1 value"]', '88');
        await click('.wbAdd');
        await click('[aria-label="Remove row 4"]');
        await click('.wbUndo');
        assert.equal(await el('.wbRows .wbGrid').count(), 4);
        if (i !== 2) {
          await el('.wbShape').selectOption('line');
          assert.equal(await el('polyline').count(), 1);
        } else await fill('.wbSubject', 'Budget');
        await fill('[aria-label="First number"]', '30');
        await fill('[aria-label="Second number"]', '5');
        await el('[aria-label="Operation"]').selectOption('×');
        await click('.wbInsert');
        assert.equal(
          await el(i === 2 ? '.wbMessage' : '[aria-label="Transcript preview"]').inputValue(),
          '150',
        );
      }
      if ([1, 10, 11].includes(i)) {
        if (i === 11) {
          await el('#fileDiff').waitFor();
          await click('#changes');
        }
        await fill('.codePane textarea', 'const total = Math.max(0, subtotal - discount);');
        await click('.lineNote');
        if (!(await el('.newFile').isVisible())) await click('.filesToggle');
        await click('.newFile');
        await fill('.fileCreator input', 'notes.js');
        await click('.addFile');
        await fill('.codePane textarea', '// Test');
        await click('.undoFile');
        await click('#changes');
        await el('#fileDiff').waitFor();
        assert.match(await el('#fileDiff').innerText(), /Math.max/);
      }
      if ([3, 24].includes(i)) {
        await el('#part0').selectOption('Approve');
        await fill('#part1', 'bad');
        await fill('#part2', 'Confirmed');
        await check(/valid/);
        await fill('#part1', '300');
      }
      if ([4, 16].includes(i)) {
        await fill('#part0', 'Delivery');
        await fill('#part1', 'I’m sorry for the delay. Expect it Friday.');
      }
      if ([5, 23].includes(i)) await fill('#answer', 'I learned how to test a service.');
      if ([6, 7, 21, 22].includes(i)) {
        const values = { 6: [1], 7: [0, 3], 21: [0], 22: [0, 2] }[i];
        await check(/Choose/);
        for (const v of values) await click('input[value="' + v + '"]');
      }
      if (i === 8) {
        await fill('#question', 'Test draft <hello>');
        await fill('#minutes', '13');
        await click('input[value="sheet"]');
        assert.equal(await el('input[value="chart"]').isChecked(), false);
        await click('input[value="chart"]');
        await click('input[value="notes"]');
        await click('#save');
        await click('button[type="submit"]');
        await el('#approve').waitFor();
        assert.equal(await el('h3').first().innerText(), 'Test draft <hello>');
        await click('#approve');
        await click('#edit');
        assert.match(await el('#saveState').innerText(), /Approved/);
        await fill('#marks', '7');
        await click('button[type="submit"]');
        assert.equal(await el('#approve').isEnabled(), true);
      }
      if (i === 9) {
        await fill('.wbNotes', 'Analysis');
        await fill('[aria-label="Transcript preview"]', 'My answer');
        await click('#approve');
      }
      if ([12, 18, 25].includes(i)) {
        await click('#runTask');
        await el('#runOutput table').waitFor();
        if (i === 12) {
          await fill('#answer', 'function solve(){while(true){}}');
          await click('#runTask');
          await el('#runOutput').filter({ hasText: 'Time limit' }).waitFor();
        }
        await fill('#answer', 'function solve(x){ return x' + (i === 12 ? '*2' : '+1') + ' }');
        await click('#resetEditor');
        assert.doesNotMatch(await el('#answer').inputValue(), /function solve\(x\)/);
        await fill('#answer', 'function solve(x){ return x' + (i === 12 ? '*2' : '+1') + ' }');
        await click('#custom summary');
        await fill('#customInput', '10');
        await click('#runCustom');
        await el('#runOutput')
          .filter({ hasText: i === 12 ? '20' : '11' })
          .waitFor();
        await el('#answer').press('Control+Enter');
        await el('#runOutput').filter({ hasText: '4 / 4' }).waitFor();
        if (i === 25) await fill('#explanation', 'I tested zero and negatives.');
      }
      if (i === 13) {
        await click('.listen');
        await click('.record');
        await el('.record[aria-pressed=true]').waitFor();
        await page.waitForTimeout(470);
        await click('.record');
        await el('audio').waitFor();
        await el('audio').evaluate(async (audio) => {
          await audio.play();
          audio.pause();
        });
        await check();
        await click('.discard');
        await check(/audio|type/);
        await fill('#answer', 'We agreed on the scope.');
      }
      if (i === 15) {
        await fill('#answer', 'DELETE FROM orders');
        await click('#runTask');
        await el('#runOutput').filter({ hasText: 'SELECT' }).waitFor();
        await fill('#answer', 'SELECT SUM(amount) FROM orders;');
        await click('#runTask');
        await el('#runOutput td').filter({ hasText: '32' }).waitFor();
      }
      if (i === 17) {
        await fill('#answer', 'Checking');
        await check(/follow-up/);
        await fill('#reply', 'An update today.');
      }
      if (i === 19) {
        await button('+ Cell');
        await el('.cells button').last().click();
        await el('input[type=file]').setInputFiles({
          name: 'sales.csv',
          mimeType: 'text/csv',
          buffer: Buffer.from('region,sales\nNorth,1\nWest,2\nSouth,8'),
        });
        await el('details pre').filter({ hasText: 'South,8' }).waitFor({ state: 'attached' });
        await button('Run all');
        await el('.kernelStatus').filter({ hasText: 'Run complete' }).waitFor({ timeout: 26000 });
        assert.equal(await el('.plot').count(), 3);
        await fill('#answer', 'South has the highest sales.');
      }
      if (i === 20) {
        await button('+ Client');
        await button('+ Database');
        await button('Rename');
        await button('Arrow');
        await el('.paper g').first().click();
        assert.equal(await el('.paper line').count(), 1);
        await button('Delete');
        await button('Undo');
        assert.equal(await el('.paper line').count(), 1);
        await fill('#answer', 'The write is acknowledged after commit.');
      }
      if (i !== 8) await check();
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        'toolbar overflow',
      );
      assert.ok(
        await el('.wbPreviewContent').evaluate((e) =>
          [e, ...e.children].every((n) => n.scrollWidth <= n.clientWidth + 1),
        ),
        'room overflow',
      );
      assert.deepEqual(errors, []);
    } catch (e) {
      console.error(
        'Failed',
        width,
        i,
        errors,
        await el('#runOutput,.kernelStatus,.soundTools small').allTextContents(),
      );
      await page.screenshot({ path: path.join(tmpdir(), 'fh09-fail-' + width + '.png') });
      throw e;
    }
  }
  await select(5);
  assert.match(await el('#answer').inputValue(), /learned/);
  console.log(width, '26/26 practice examples passed');
  await page.close();
}
try {
  await Promise.all([exercise(1366), exercise(375)]);
} finally {
  await browser.close();
}
