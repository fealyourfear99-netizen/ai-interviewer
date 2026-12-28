import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'vite';

// Exercise the real recruiter wizard against an isolated job. No login or external services.
const vite = await createServer({
  server: { host: '127.0.0.1', port: 0, hmr: false },
  plugins: [
    {
      name: 'architect-wizard-test',
      configureServer(server) {
        server.middlewares.use('/check-wizard', async (_, res) => {
          res.setHeader('Content-Type', 'text/html');
          res.end(
            await server.transformIndexHtml(
              '/check-wizard',
              `<html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body>
        <div id="root"></div><script type="module">
          import React from 'react';
          import {createRoot} from 'react-dom/client';
          import {RoleWizardModal} from '/frontend/src/components/app/interviews/RoleWizardModal.tsx';
          import '/frontend/src/styles/index.css';
          const job={id:'demo',title:'Backend engineer',skills:'SQL, Node.js',jd_text:'Track parcel deliveries.',max_questions:2,custom_questions:'Old question?',leetcode_problem:'42'};
          createRoot(document.getElementById('root')).render(React.createElement(RoleWizardModal,{open:true,editingJob:job,onClose(){},onSaved(){}}));
        </script></body></html>`,
            ),
          );
        });
      },
    },
  ],
});
await vite.listen();
const base = new URL(vite.resolvedUrls.local[0]).origin;
const browser = await chromium.launch();
try {
  for (const width of [1280, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: 850 },
      permissions: ['clipboard-read', 'clipboard-write'],
      reducedMotion: 'reduce',
    });
    const errors = [],
      external = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.setDefaultTimeout(7000);
    let saved;
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== base) {
        external.push(url.origin);
        return route.abort();
      }
      if (url.pathname === '/jobs/demo') {
        saved = route.request().postDataJSON();
        return route.fulfill({ json: { id: 'demo' } });
      }
      if (url.pathname === '/question-bank/custom')
        return route.fulfill({
          json: {
            questions: [
              {
                id: 'private',
                skill: 'SQL',
                question: 'Find missing rows?',
                expected_answer: 'do not share',
              },
            ],
          },
        });
      if (/^\/(api|org|question-bank)\//.test(url.pathname)) return route.fulfill({ json: {} });
      return route.continue();
    });
    const button = (name) => page.getByRole('button', { name, exact: true });
    await page.goto(base + '/check-wizard');
    for (let step = 1; step <= 5; step++) {
      await page
        .locator('[aria-current="step"][aria-label^="Step ' + step + ':"]')
        .first()
        .waitFor({ state: 'attached' });
      await button('Continue').click();
    }
    await page.getByText('Use Interview Architect in n8n').click();
    await page.getByLabel('Company context').fill('Fictional courier');
    await page.getByLabel(/Find missing rows/).check();
    await button('Copy brief').click();
    await page.getByText(/Brief copied/).waitFor();
    const brief = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(brief, /Find missing rows/);
    assert.doesNotMatch(brief, /private|do not share/);
    const box = page.getByLabel('Approved JSON from n8n');
    await box.fill('{"custom_questions":[]}');
    await page.getByText(/Expected only custom_questions/).waitFor();
    assert.equal(await button('Replace 1 spoken question with 6').count(), 0);
    const questions = ['tracking', 'logging', 'retries', 'validation', 'delivery', 'indexing'].map(
      (topic) => 'How would you test ' + topic + '?',
    );
    await box.fill(JSON.stringify({ custom_questions: questions }));
    assert.equal(
      await page.locator('details[open]').evaluate((el) => el.scrollWidth <= el.clientWidth + 2),
      true,
    );
    await button('Replace 1 spoken question with 6').click();
    questions[2] = 'How would you limit retries?';
    await page.getByLabel('Edit question 3').fill(questions[2]);
    await button('Continue').click();
    await page.getByText('Selected spoken questions').waitFor();
    for (const question of questions)
      await page.getByText(question, { exact: false }).first().waitFor();
    await Promise.all([
      page.waitForResponse((res) => res.url().endsWith('/jobs/demo')),
      button('Save changes').click(),
    ]);
    assert.equal(saved?.question_mode, 'custom_questions');
    assert.equal(saved.max_questions, 6);
    assert.equal(saved.leetcode_problem, '42');
    assert.deepEqual(saved.custom_questions.split('\n'), questions);
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    console.log('Passed wizard import, review, launch and mock save at', width);
    await page.close();
  }
} catch (e) {
  const page = browser.contexts().at(-1)?.pages().at(-1);
  console.error((await page?.locator('body').innerText())?.slice(-600));
  throw e;
} finally {
  await browser.close();
  await vite.close();
}
