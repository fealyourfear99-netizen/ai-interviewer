// Uses the built candidate UI with the real local API and disposable PostgreSQL.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

export async function checkBrowser(base, token, call, answer) {
  const browser = await chromium.launch();
  try {
    for (const width of [1280, 390]) {
      const ctx = await browser.newContext({ viewport: { width, height: 850 } });
      const page = await ctx.newPage();
      page.setDefaultTimeout(9000);
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.route('**/*', (r) =>
        r
          .request()
          .url()
          .startsWith(base + '/')
          ? r.continue()
          : r.abort(),
      );
      await page.goto(base + '/interview/' + token);
      const response = page.getByRole('textbox', { name: 'Your response' });
      const resume = async () => {
        await page.getByRole('button', { name: 'Resume in fullscreen' }).click();
        await response.waitFor();
      };
      const saved = () => page.getByText('Draft saved', { exact: true }).waitFor();
      try {
        await resume();
        const initial = await call();
        assert.equal(await response.inputValue(), initial.answer_draft);
        await page.getByRole('button', { name: 'Code editor' }).click();
        const code = page.getByLabel('Code draft');
        assert.equal(await code.inputValue(), initial.code_draft);
        await ctx.setOffline(true);
        const draft = 'Offline response ' + width;
        await response.fill(draft);
        await code.fill('print(' + width + ')');
        await page.getByRole('button', { name: 'Submit answer' }).click();
        await page.getByText(/wasn’t submitted/).waitFor();
        assert.equal(await response.inputValue(), draft);
        assert.equal((await call()).turns.length, 7);
        await ctx.setOffline(false);
        await saved();
        assert.equal((await call()).answer_draft, draft);
        assert.equal((await call()).code_draft, 'print(' + width + ')');
        // Refresh immediately, before the debounce can send this edit.
        await response.fill('Refresh ' + width);
        await page.reload();
        await resume();
        assert.equal(await response.inputValue(), 'Refresh ' + width);
        await saved();
        assert.equal((await call()).answer_draft, 'Refresh ' + width);
        // The server commits, but the receipt is dropped. A later edit must survive.
        const lost = Promise.withResolvers();
        await page.route(
          '**/draft',
          async (r) => {
            const result = await r.fetch();
            await r.abort();
            lost.resolve(result.status());
          },
          { times: 1 },
        );
        await response.fill('First ' + width);
        assert.equal(
          await Promise.race([
            lost.promise,
            new Promise((_, reject) =>
              AbortSignal.timeout(10000).addEventListener('abort', () =>
                reject(Error('No autosave')),
              ),
            ),
          ]),
          200,
        );
        await response.fill('Later ' + width);
        await saved();
        assert.equal((await call()).answer_draft, 'Later ' + width);
        if (width === 1280) {
          const {
            currentQuestion: { interviewId, turnId, revision },
            draft_version,
          } = await call();
          await call('/draft', {
            context: { interviewId, turnId, revision },
            version: draft_version,
            answer: 'Newer device',
          });
          await response.fill('Old tab');
          await page.getByRole('button', { name: /Discard local edits/ }).click();
          await resume();
          assert.equal(await response.inputValue(), 'Newer device');
        }
        if (width === 390) {
          await response.fill(answer);
          await page.route(
            '**/answer',
            async (r) => {
              await r.fetch();
              await r.abort();
            },
            { times: 1 },
          );
          const submit = page.getByRole('button', { name: 'Submit answer' });
          await submit.click();
          await page.getByText(/Answer submission failed/).waitFor();
          assert.equal(await response.inputValue(), answer);
          await submit.click();
          await page.getByText('How do you optimize query 5?', { exact: true }).first().waitFor();
          assert.equal(await response.inputValue(), '');
          assert.equal((await call()).turns.length, 9);
        }
        assert.deepEqual(errors, []);
        console.log(
          'PASS Chromium',
          width,
          'offline edit, submit failure, reconnect, immediate refresh, lost receipt',
        );
      } catch (e) {
        console.error((await page.locator('body').innerText()).slice(0, 550), errors);
        throw e;
      } finally {
        await ctx.close();
      }
    }
  } finally {
    await browser.close();
  }
}

// Load both clients before either submits. Lose both acknowledgements after
// the server handles the requests, then retry from each stale page.
export async function checkFinishBrowser(base, token, answers) {
  const browser = await chromium.launch();
  try {
    const pages = await Promise.all(
      [1280, 390].map(async (width) => {
        const page = await browser.newPage({ viewport: { width, height: 850 } });
        page.setDefaultTimeout(12000);
        await page.route('**/*', (r) =>
          r
            .request()
            .url()
            .startsWith(base + '/')
            ? r.continue()
            : r.abort(),
        );
        await page.goto(base + '/interview/' + token);
        const retry = page.getByRole('button', { name: 'Retry submission' });
        await retry.waitFor();
        const lost = Promise.withResolvers();
        await page.route(
          '**/finish',
          async (r) => {
            const response = await r.fetch();
            await r.abort();
            lost.resolve(await response.json());
          },
          { times: 1 },
        );
        return { page, retry, lost, width };
      }),
    );
    const received = await Promise.all(
      pages.map(async ({ page, retry, lost, width }) => {
        await retry.click();
        await page
          .getByText(/couldn’t confirm submission/)
          .first()
          .waitFor();
        const original = await lost.promise;
        assert.equal(original.receipt.id, 'completion_d3');
        const result = page.waitForResponse((r) => r.url().endsWith('/finish'));
        await retry.click();
        const recovered = await (await result).json();
        assert.deepEqual(recovered.receipt, original.receipt);
        assert.deepEqual(recovered.finalReport, original.finalReport);
        const report = page.getByRole('region', { name: 'Interview report' });
        await report.getByText('AI assessment', { exact: true }).waitFor();
        await page.reload();
        await report.getByText('AI assessment', { exact: true }).waitFor();
        assert.equal(await report.locator('details').count(), 6);
        for (const [i, answer] of answers.entries()) {
          const detail = report.locator('details').nth(i);
          await detail.locator('summary').click();
          await detail.getByText(answer, { exact: true }).waitFor();
        }
        console.log(
          'PASS Chromium',
          width,
          'lost finish acknowledgement, retry, refresh and six answers',
        );
        return original.receipt;
      }),
    );
    assert.deepEqual(received[0], received[1]);
  } finally {
    await browser.close();
  }
}
