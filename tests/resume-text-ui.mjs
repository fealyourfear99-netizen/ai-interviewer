import express from 'express';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const app = express();
app.use(express.static('frontend/public'));
app.get('/interview/resume-test', (_req, res) =>
  res.sendFile('index.html', { root: 'frontend/public' }),
);
const server = app.listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
const browser = await chromium.launch();
try {
  for (const width of [1280, 390]) {
    let attempts = 0;
    const page = await browser.newPage({ viewport: { width, height: 880 } });
    page.setDefaultTimeout(3500);
    const sample = 'I handled dispatch requests and checked tracking details.';
    await page.route('**/*', async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.hostname !== '127.0.0.1') return route.abort();
      if (url.pathname === '/i/resume-test')
        return route.fulfill({
          json: {
            id: 'resume-test',
            job_title: 'Support',
            state: 'invited',
            turns: [],
            max_minutes: 20,
            resume_required: true,
            resume_attached: attempts === 2,
          },
        });
      if (url.pathname === '/i/resume-test/resume') {
        assert.equal(req.method(), 'POST');
        assert.equal(req.postDataJSON().text, sample);
        attempts++;
        if (attempts === 1) return route.fulfill({ status: 503, json: { error: 'Please retry.' } });
        return route.fulfill({ json: { success: true, data: {} } });
      }
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
      return route.continue();
    });
    await page.goto('http://127.0.0.1:' + server.address().port + '/interview/resume-test');
    const button = (name) => page.getByRole('button', { name, exact: true });
    await button('Upload resume').waitFor();
    await page.getByRole('checkbox').check();
    const proceed = button('Agree & check devices');
    assert(await proceed.isDisabled());
    await page.getByText('Paste resume text', { exact: true }).click();
    const field = page.getByRole('textbox', { name: 'Resume text', exact: true });
    await field.fill('  ');
    const attach = button('Attach text');
    assert(await attach.isDisabled());
    await field.fill(sample);
    await attach.click();
    await page.getByText('Please retry.').waitFor();
    assert(await proceed.isDisabled());
    assert.equal(await field.inputValue(), sample);
    await attach.click();
    await page.getByText('Resume on file', { exact: true }).waitFor();
    assert(await proceed.isEnabled());
    assert.equal(await field.inputValue(), '');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.reload();
    await button('Replace resume').waitFor();
    assert.equal(attempts, 2);
    await page.close();
    console.log(width, 'required resume text, retry, reload and consent passed');
  }
} finally {
  await browser.close();
  server.close();
}
