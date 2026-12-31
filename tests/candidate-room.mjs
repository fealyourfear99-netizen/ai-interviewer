import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import express from 'express';
import path from 'node:path';
import { chromium } from 'playwright';
import { resetRateLimits } from '../backend/src/middleware/rateLimit.js';

const tools = { window: { addEventListener() {} }, starter: 'function solve(input) {}' };
vm.createContext(tools);
for (const file of ['workbench', 'formats'])
  vm.runInContext(
    readFileSync(new URL('../flexhire-ai-engine/static/' + file + '.js', import.meta.url), 'utf8'),
    tools,
  );
const { predictMode, syncMode, formatIssue } = tools;
for (const [prompt, mode] of [
  ['Explain how you would solve Two Sum on LeetCode', 'voice'],
  ['Given an array of integers, return the indices of two numbers that add to target.', 'code'],
  ['Explain how the team handled a code review', 'voice'],
  ['Solve LeetCode 1: Two Sum', 'code'],
  ['Review this pull request and fix the total', 'repo'],
  ['Write a SQL query for active customers', 'sql'],
  ['Draw a system design diagram', 'whiteboard'],
  ['Write an email to an angry customer', 'email'],
  ['Handle an upset customer calling about a late delivery', 'roleplay'],
  ['Rank the proposed changes by impact', 'custom'],
  ['Implement binary search and explain its complexity', 'hybrid'],
  ['Write a function that finds duplicates', 'code'],
  ['Analyze sales data, plot a chart and explain your findings verbally', 'workspace'],
  ['Sales data ka graph banao aur bolkar samjhao', 'workspace'],
  ['Estimate our budget and draft an email to the client', 'workspace'],
  ['Draw a diagram and explain the trade-offs', 'workspace'],
  ['Explain what a bar chart means', 'voice'],
  ['Explain your approach to testing', 'voice'],
])
  assert.equal(predictMode(prompt).m, mode, prompt);
const custom = { text: 'Prepare an escalation for a delayed delivery', kind: 'voice' };
syncMode(custom);
assert.match(formatIssue(custom), /confirm/i);
syncMode(custom, 'written');
assert.equal(formatIssue(custom), '');
assert.equal(custom.mode, 'written');
assert.equal(predictMode('Review a GitHub repository', 'Spoken explanation').m, 'voice');
export async function exerciseRoom({ base, app, db, request, notice }) {
  const combined = {
    kind: 'voice',
    text: 'Analyze sales data, plot a chart and explain your findings verbally.',
    seedRows: [
      ['North', '120'],
      ['West', '80'],
      ['South', '145'],
    ],
  };
  syncMode(combined);
  assert.deepEqual([...combined.tools], ['sheet', 'chart', 'calculator', 'voice']);
  assert.match(formatIssue(combined), /approve/);
  combined.layoutApproval = tools.layoutKey(combined);
  assert.equal(formatIssue(combined), '');
  const items = [
    { text: 'Describe a time you resolved a disagreement.', kind: 'voice', mode: 'voice' },
    {
      text: 'Implement a function that doubles its input.',
      mode: 'code',
      kind: 'code',
      language: 'javascript',
      starter: 'function solve(input) {\n  return input;\n}',
      tests: [{ input: '4239', expected: '8478' }],
    },
    {
      text: 'Review the invoice calculation and correct the discount.',
      kind: 'repo',
      mode: 'repo',
      repo: 'https://github.com/example/invoices/blob/' + 'a'.repeat(40) + '/src/cart.js',
      files: {
        'src/cart.js': `import { round } from "./money.js";

// Calculate the total after a coupon is applied.
export function invoiceTotal(items, discount = 0) {
  const subtotal = items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  const total = subtotal + discount;
  return round(total);
}`,
        'src/money.js': 'export const round = n => Math.round(n * 100) / 100;',
        'tests/cart.test.js': 'assert.equal(invoiceTotal([{ price: 30, quantity: 1 }], 5), 25);',
        'README.md': 'Subtract the discount.',
      },
    },
    { ...custom, modeOverride: true },
    {
      text: 'Select the valid status code for success.',
      mode: 'mcq',
      kind: 'voice',
      options: ['200', '400'],
      correct: [0],
    },
    {
      text: 'Return the total of all orders.',
      mode: 'sql',
      kind: 'voice',
      tables: { orders: [{ amount: 12 }, { amount: 20 }] },
    },
    {
      text: 'Choose all even numbers.',
      kind: 'voice',
      mode: 'multi',
      options: ['2', '3', '4'],
      correct: [0, 2],
    },
    ...['debug', 'hybrid'].map((mode, i) => ({
      text: i ? 'Add one and explain your approach.' : 'Fix the increment function.',
      kind: 'code',
      mode,
      language: 'javascript',
      starter: 'function solve(input) { return input - 1; }',
      tests: [{ input: '3', expected: '4' }],
    })),
    { text: 'Draw the data path for saving an order.', kind: 'voice', mode: 'whiteboard' },
    {
      text: 'Plot the regional sales totals.',
      kind: 'voice',
      mode: 'notebook',
      dataset: 'region,sales\nNorth,3\nSouth,5',
    },
    { text: 'Draft an email about a delayed package.', kind: 'voice', mode: 'email' },
    {
      text: 'My parcel has not arrived. What happened?',
      kind: 'voice',
      mode: 'roleplay',
      reply: 'What can you promise me today?',
    },
    {
      text: 'Review the refund request and make your decision.',
      kind: 'voice',
      mode: 'custom',
      parts: [
        { kind: 'choice', label: 'Decision', options: ['Approve', 'Reject'] },
        { kind: 'number', label: 'Refund amount' },
        { kind: 'long', label: 'Justification' },
      ],
    },
    combined,
  ].map((x, i) => ({
    ...x,
    locked: true,
    id: 'mix' + i,
    difficulty: 'medium',
    minutes: 5,
    expectedAnswer: 'PRIVATE_RUBRIC',
  }));
  const job = await request('/jobs', {
    studioPlan: { role: 'Product engineer', count: items.length, items },
  });
  const builtUI = process.env.STUDIO_UI_DIR;
  if (builtUI) {
    const { registerInterviewSessionRoutes } =
      await import('../backend/src/routes/interviewSession.js');
    const { getOrHydrateInterview } = await import('../backend/src/interview/rehydrate.js');
    registerInterviewSessionRoutes(app, {
      getOrHydrateInterview,
      loadCustomProblemMeta: () => null,
      resumeOnFile: async () => false,
    });
    app.use('/assets', express.static(path.resolve(builtUI, 'assets')));
    app.get('/interview/:token', (_, res) => res.sendFile(path.resolve(builtUI, 'index.html')));
  }
  const browser = await chromium.launch({ headless: true });
  try {
    for (const width of [1280, 375]) {
      // Independent interview fixtures share localhost. Keep limits active within each run.
      resetRateLimits('studio');
      const token = crypto.randomUUID(),
        id = 'mix' + width;
      db.prepare("INSERT INTO candidates(id,org_id,name,email) VALUES(?,'org_one',?,?)").run(
        id,
        id,
        id + '@example.test',
      );
      db.prepare(
        "INSERT INTO interviews(id,job_id,candidate_id,token_hash,state,proctor_logs) VALUES(?,?,?,?,'in_progress',?)",
      ).run(
        id,
        job.id,
        id,
        crypto.createHash('sha256').update(token).digest('hex'),
        JSON.stringify([{ type: 'consent', accepted: true, version: notice.version }]),
      );
      if (builtUI) {
        // Exercise the shipped React frame and proctor gate before starting the timed fixture.
        const shell = await browser.newPage({ viewport: { width, height: 850 } });
        shell.setDefaultTimeout(9000);
        const events = [],
          faults = [];
        shell.on('pageerror', (e) => faults.push(e.message));
        await shell.route('**/*', (route) => {
          const url = new URL(route.request().url());
          if (url.origin !== base) return route.abort();
          if (url.pathname === '/i/' + token)
            return route.fulfill({
              json: {
                state: 'in_progress',
                consentAccepted: true,
                question_mode: 'prompt_studio',
                turns: [{ role: 'ai', text: 'Resume' }],
                max_minutes: 60,
              },
            });
          if (url.pathname === '/i/' + token + '/proctor-event') {
            events.push(route.request().postDataJSON().type);
            return route.fulfill({ json: { success: true } });
          }
          if (url.pathname.startsWith('/api/') && !url.pathname.startsWith('/api/studio/'))
            return route.fulfill({ json: {} });
          return route.continue();
        });
        await shell.goto(base + '/interview/' + token);
        const resume = shell.getByRole('button', { name: 'Resume in fullscreen' });
        await resume.click();
        const frame = shell.locator('iframe[title="Interview workspace"]');
        await frame.contentFrame().locator('#begin').waitFor();
        assert.equal(await shell.evaluate(() => !!document.fullscreenElement), true);
        assert.deepEqual(await frame.boundingBox(), { x: 0, y: 0, width, height: 850 });
        assert.equal(
          await frame
            .contentFrame()
            .locator('body')
            .evaluate(() => document.referrer),
          '',
        );
        assert.ok(!(await frame.getAttribute('src')).includes(token));
        await shell.evaluate(() => document.exitFullscreen());
        await shell.getByText('Interruption detected').waitFor();
        assert.ok(await frame.evaluate((f) => f.closest('main').inert));
        await resume.click();
        await resume.waitFor({ state: 'hidden' });
        assert.deepEqual(events, ['fullscreen_interruption']);
        assert.deepEqual(faults, []);
        await shell.close();
        console.log('React fullscreen, interruption, resume and private frame passed', width);
      }
      // Same-origin test host uses the real website bridge and the real Node/Python endpoints.
      app.get('/mix' + width, (_, res) =>
        res.send(`<script>
addEventListener('message',async e=>{
 if(e.origin!==location.origin||e.data.type!=='flexhire-studio')return;
 const {route,body}=e.data;const port=e.ports[0];
 if(route==='init')return port.postMessage({data:{mode:'candidate'}});
 const r=await fetch('/api/studio/candidate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({route,body,token:'${token}'})});
 const data=await r.json();port.postMessage(r.ok?{data}:{error:data.error});
});
</script><style>*{margin:0;border:none}</style><iframe style="width:100%;height:100%" src="/api/studio/assets/candidate.html?view=candidate&tab=${id}#website"></iframe>`),
      );
      const page = await browser.newPage({
        viewport: { width, height: 850 },
        reducedMotion: width < 400 ? 'reduce' : 'no-preference',
      });
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('response', async (r) => {
        if (r.url().endsWith('/api/studio/candidate') && r.ok()) {
          const raw = await r.text().catch(() => '');
          if (/PRIVATE_RUBRIC|layoutApproval|"expected":"8478"/.test(raw))
            errors.push('Private content leaked');
        }
      });
      await page.addInitScript(() => {
        window.spoken = [];
        Object.defineProperty(window, 'speechSynthesis', {
          value: {
            cancel() {},
            speak(u) {
              window.spoken.push(u.text);
              u.onstart?.();
              u.onboundary?.({ charIndex: 0, name: 'word' });
            },
          },
        });
        window.SpeechRecognition = class {
          start() {
            window.dictation = this;
            this.onstart?.();
          }
          stop() {
            const result = [{ transcript: 'We agreed to test both solutions.' }];
            result.isFinal = true;
            this.onresult?.({ resultIndex: 0, results: [result] });
            this.onend?.();
          }
          abort() {
            this.aborted = true;
            this.onend?.();
          }
        };
      });
      await page.goto(base + '/mix' + width);
      const f = page.frameLocator('iframe'),
        el = (s) => f.locator(s),
        click = (s) => el(s).click();
      const check = async (mode) => {
        await el('#content[data-mode="' + mode + '"]').waitFor();
        assert.equal(
          await el('body').evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true,
          'overflow ' + mode + ' ' + width,
        );
        if (mode === 'repo' && width > 820) {
          assert.ok(
            await el('.reviewDesk').evaluate(
              (desk) =>
                Math.abs(
                  desk.getBoundingClientRect().height -
                    desk.parentElement.getBoundingClientRect().height,
                ) < 2,
            ),
            'repository editor fills available space',
          );
        }
        assert.equal(await el('.roomGuide summary').count(), 1, 'tool guide for ' + mode);
        const bounds = await el('.submitRow').evaluate((row) => ({
          bottom: row.getBoundingClientRect().bottom,
          viewport: innerHeight,
        }));
        assert.ok(
          Math.abs(bounds.bottom - bounds.viewport) <= 1,
          'submit row ' + mode + ' ' + width + JSON.stringify(bounds),
        );
        if (
          process.env.ROOM_SHOTS &&
          !(mode === 'voice' && (await el('#step').innerText()).includes('9 of'))
        )
          await page.screenshot({
            animations: 'disabled',
            path: '/tmp/fh-room-' + width + '-' + mode + '.png',
          });
      };
      try {
        await click('#begin');
        await check('voice');
        assert.equal(await el('body').evaluate(() => window.spoken[0]), items[0].text);
        await el('h1 .speaking').waitFor();
        await el('#jumpResponse').focus();
        await el('#jumpResponse').press('Enter');
        assert.ok(
          await el('.turnBody > .response').evaluate((node) => node === document.activeElement),
        );
        await click('#mic');
        assert.equal(await el('#sendAnswer').isDisabled(), true);
        await el('body').evaluate(() => {
          window.dictation.onerror();
          window.dictation.onend();
        });
        assert.equal(await el('#incomplete').isChecked(), true);
        await el('#incomplete').uncheck();
        await click('#mic');
        const gate = (paused) =>
          page.evaluate(
            (paused) =>
              document
                .querySelector('iframe')
                .contentWindow.postMessage({ type: 'flexhire-room-gate', paused }, location.origin),
            paused,
          );
        await gate(true);
        await el('#voiceStatus')
          .getByText(/Recording paused/)
          .waitFor();
        assert.ok(await el('body').evaluate(() => window.dictation.aborted));
        assert.equal(await el('#incomplete').isChecked(), true);
        await gate(false);
        await click('#mic');
        await click('#mic');
        await el('#incomplete').uncheck();
        assert.match(await el('#answer').inputValue(), /agreed/);
        await click('#sendAnswer');
        await check('code');
        const button = (name) => f.getByRole('button', { name, exact: true });
        if (width > 820) {
          await button('Expand workspace').click();
          assert.equal(await el('#prompt').isVisible(), false);
          await button('Show question').click();
        }
        await request(
          '/api/studio/candidate',
          { route: 'workspaces/hint', token, body: { turn: 0 } },
          409,
          '',
        );
        await button('Approach hint').click();
        await el('.brief')
          .getByText(/Restate/)
          .waitFor();
        await button('Approach hint').click();
        await el('.brief')
          .getByText(/boundary/)
          .waitFor();
        await request(
          '/api/studio/candidate',
          { route: 'workspaces/hint', token, body: { turn: 1 } },
          429,
          '',
        );
        const solution = 'function solve(input) { return input * 2; }';
        await el('#answer').fill(solution);
        await click('#custom summary');
        await el('#customInput').fill('bad json');
        await click('#runCustom');
        await el('#runOutput')
          .getByText(/valid JSON/)
          .waitFor();
        await el('#customInput').fill('6');
        await click('#runCustom');
        await el('#runOutput').getByText('12', { exact: true }).waitFor();
        await click('#runTask');
        await el('#runOutput')
          .getByText(/1 \/ 1 tests passed/)
          .waitFor();
        await el('#autosave').getByText('Saved on server').waitFor();
        await el('body').evaluate(() => sessionStorage.clear());
        await page.reload();
        await check('code');
        assert.equal(await el('#answer').inputValue(), solution);
        assert.equal(await button('Approach hint').isDisabled(), true);
        await click('#sendAnswer');
        await check('repo');
        assert.equal(await el('.reviewDesk a').count(), 0);
        assert.equal(await el('.repoTop code').innerText(), 'aaaaaaa');
        const source = el('[aria-label="Source editor"]');
        const beforeEdit = await source.inputValue();
        const edited = beforeEdit.replace('subtotal + discount', 'subtotal - discount');
        await click('.filesToggle');
        assert.equal(await el('.ide aside').isVisible(), width <= 820);
        await click('.filesToggle');
        if (width === 375) await click('.filesToggle');
        await click('.newFile');
        const pathInput = el('.fileCreator input');
        await pathInput.fill('src/cart.js');
        await pathInput.press('Enter');
        assert.match(await el('.fileCreator small').innerText(), /already exists/);
        await pathInput.fill('tests/discount.js');
        await pathInput.press('Enter');
        assert.equal(await source.inputValue(), '');
        await source.fill('test()');
        assert.equal(await el('#diffCount').innerText(), '1');
        page.once('dialog', (dialog) => dialog.accept());
        await click('.undoFile');
        assert.equal(await el('#diffCount').innerText(), '0');
        await el('.ide nav button').filter({ hasText: 'cart.js' }).first().click();
        await source.fill(edited);
        assert.equal(await el('#diffCount').innerText(), '1');
        await source.press('Control+Home');
        await button('Cite line').click();
        assert.match(await el('#answer').inputValue(), /src\/cart.js:1/);
        await el('#answer').fill(
          'Subtract the coupon before rounding. Test a cart of 30 with a discount of 5. Expected total 25.',
        );
        await el('.ide nav button').filter({ hasText: 'README.md' }).first().click();
        assert.match(await source.inputValue(), /Subtract/);
        await click('#changes');
        await el('#fileDiff')
          .getByText(/subtotal - discount/)
          .waitFor();
        assert.match(await el('#fileDiff .deleted').innerText(), /subtotal \+ discount/);
        assert.equal(await el('#fileDiff .added').count(), 1);
        if (process.env.ROOM_SHOTS)
          await page.screenshot({
            animations: 'disabled',
            path: '/tmp/fh-room-' + width + '-diff.png',
          });
        await click('.diffHead');
        assert.equal(await source.inputValue(), edited);
        await el('#autosave').getByText('Saved on server').waitFor();
        await el('body').evaluate(() => sessionStorage.clear());
        await page.reload();
        await check('repo');
        assert.equal(await source.inputValue(), edited);
        assert.match(await el('#answer').inputValue(), /Expected total 25/);
        await click('#sendAnswer');
        await check('written');
        await el('#answer').fill('I will update the customer today.');
        await click('#sendAnswer');
        await check('mcq');
        await el('[name=selection]').first().check();
        await click('#sendAnswer');
        await check('sql');
        await el('#answer').fill('SELECT SUM(amount) FROM orders');
        await click('#runTask');
        await el('#runOutput td').getByText('32').waitFor();
        await click('#sendAnswer');
        await check('multi');
        await el('[name=selection]').first().check();
        await el('[name=selection]').last().check();
        await click('#sendAnswer');
        for (const mode of ['debug', 'hybrid']) {
          await check(mode);
          await el('#answer').fill('function solve(input) { return input + 1; }');
          await click('#runTask');
          await el('#runOutput')
            .getByText(/1 \/ 1 tests passed/)
            .waitFor();
          await click('#sendAnswer');
        }
        await check('voice');
        await el('#answer').fill('Addition takes constant time here.');
        await click('#sendAnswer');
        await check('whiteboard');
        await button('+ Server').click();
        await button('+ Database').click();
        await button('Arrow').click();
        await el('g[data-node]').first().click();
        await el('svg line').waitFor({ state: 'attached' });
        await click('#sendAnswer');
        await check('notebook');
        await el('.cells textarea').first().fill('print(len(rows))');
        await el('.cells textarea').last().fill('chart(["A","B"], [3,5])');
        await button('Run all').click();
        await el('.output meter').first().waitFor({ timeout: 25000 });
        await el('.kernelStatus').getByText('Run complete').waitFor();
        await el('#autosave').getByText('Saved on server').waitFor();
        await el('body').evaluate(() => sessionStorage.clear());
        await page.reload();
        await check('notebook');
        assert.equal((await el('.output').first().innerText()).trim(), '2');
        await click('#sendAnswer');
        await check('email');
        await el('#part0').fill('Parcel update');
        await click('#sendAnswer');
        assert.equal(await el('#part1').evaluate((e) => e.validity.valueMissing), true);
        await el('#part1').fill('Your order will arrive tomorrow.');
        await click('#sendAnswer');
        await check('roleplay');
        await el('#answer').fill('I will check the tracking now.');
        await click('#sendAnswer');
        await el('#prompt')
          .getByText(/What can you promise/)
          .waitFor();
        assert.match(await el('.reply').last().innerText(), /tracking/);
        await el('#answer').fill('I will call you by 5pm.');
        await click('#sendAnswer');
        await check('custom');
        await el('#part0').selectOption('Approve');
        await el('#part1').fill('45.25');
        await el('#autosave').getByText('Saved on server').waitFor();
        await el('body').evaluate(() => sessionStorage.clear());
        await page.reload();
        await check('custom');
        assert.equal(await el('#part1').inputValue(), '45.25');
        assert.equal(await el('#part0').inputValue(), 'Approve');
        await el('#part2').fill('Duplicate charge confirmed.');
        await click('#sendAnswer');
        await check('workspace');
        assert.match(await el('.wbTotals').innerText(), /345/);
        await el('[aria-label="Row 2 value"]').fill('125');
        assert.match(await el('.wbTotals').innerText(), /390/);
        assert.equal(await el('.wbPlot rect').count(), 3);
        await el('.wbShape').selectOption('line');
        await el('.wbPlot polyline').waitFor();
        await el('[aria-label="First number"]').fill('390');
        await el('[aria-label="Operation"]').selectOption('÷');
        await el('[aria-label="Second number"]').fill('3');
        assert.equal(await el('.wbMath output').innerText(), '130');
        await click('.wbInsert');
        assert.equal(await el('#answer').inputValue(), '130');
        assert.equal(await el('.wbWords').innerText(), '1 word');
        await el('#autosave').getByText('Saved on server').waitFor();
        await el('body').evaluate(() => sessionStorage.clear());
        await page.reload();
        await check('workspace');
        assert.equal(await el('[aria-label="Row 2 value"]').inputValue(), '125');
        assert.equal(await el('.wbShape').inputValue(), 'line');
        assert.equal(await el('#answer').inputValue(), '130');
        assert.equal(await el('[aria-label="First number"]').inputValue(), '');
        await click('#mic');
        await click('#mic');
        assert.match(await el('#answer').inputValue(), /agreed/);
        await el('#answer').fill('South leads with 145, versus the average of 130.');
        await click('#sendAnswer');
        await el('#step').getByText('Complete').waitFor();
        assert.deepEqual(errors, []);
        const reports = await request('/api/studio/review/' + job.id, { route: 'resume/reports' });
        const report = reports.find((x) => x.candidateName === id);
        assert.equal(report.memory.turns.length, 17);
        const history = report.responses;
        assert.equal(history.length, items.length);
        assert.deepEqual(JSON.parse(history[14].answer), {
          sheet: [
            ['North', '120'],
            ['West', '125'],
            ['South', '145'],
          ],
          chart: 'line',
          voice: 'South leads with 145, versus the average of 130.',
        });
        assert.match(history[6].answer, /2.*4/s);
        assert.match(history[7].answer, /input \+ 1/);
        assert.match(history[8].answer, /constant time/);
        assert.match(history[9].answer, /Database/);
        assert.match(history[10].answer, /chart/);
        assert.equal(JSON.parse(history[10].answer).results[0].trim(), '2');
        assert.match(history[11].answer, /Subject: Parcel update.*tomorrow/s);
        assert.match(history[12].answer, /tracking.*5pm/s);
        assert.match(history[13].answer, /Decision: Approve.*45.25.*Duplicate/s);
        assert.match(history[0].answer, /agreed/);
        assert.equal(history[1].answer, solution);
        assert.match(history[2].answer, /subtotal - discount/);
        assert.match(history[3].answer, /customer/);
        assert.equal(history[4].answer, '200');
        assert.match(history[5].answer, /SUM/);
        const { candidateHistory } = await import('../backend/src/candidate/candidateReports.js');
        const view = async () =>
          (await candidateHistory(id + '@example.test')).interviews[0].scorecard;
        const before = await view();
        assert.equal(before.assessment, 'studio');
        assert.equal(before.questions.length, items.length);
        assert.match(
          before.questions[14].answer,
          /North · 120.*West · 125.*South · 145.*Line chart.*South leads/s,
        );
        assert.equal(before.questions[14].score, null);
        assert.match(
          before.questions[2].answer,
          /Expected total 25.*src\/cart.js.*subtotal - discount/s,
        );
        if (builtUI) {
          const loaded = await fetch(base + '/i/' + token);
          assert.equal(loaded.status, 200);
          assert.match(loaded.headers.get('cache-control'), /no-store/);
          const body = await loaded.json();
          assert.equal(body.finalReport.questions.length, items.length);
          for (const key of ['resume_text', 'code_history', 'token_hash'])
            assert.ok(!Object.hasOwn(body, key));
          await page.route('**/*', (route) => {
            const url = new URL(route.request().url());
            if (url.origin !== base) return route.abort();
            if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
            return route.continue();
          });
          await page.goto(base + '/interview/' + token);
          await page.getByText('Questions in report · ' + items.length).waitFor();
          await page.locator('.fh-score-summary').getByText('Pending review').waitFor();
          const answers = page.locator('.fh-report details');
          assert.equal(await answers.count(), items.length);
          await answers.nth(2).locator('summary').click();
          assert.match(await answers.nth(2).innerText(), /Expected total 25.*subtotal - discount/s);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          assert.doesNotMatch(
            await page.locator('body').textContent(),
            /PRIVATE_RUBRIC|layoutApproval/,
          );
        }
        const outcomes = Object.fromEntries(
          history
            .filter((x) => x.questionId && x.answer.trim() && !x.insufficient && !x.auto)
            .map((x) => [x.questionId, x === history[0] ? 'incorrect' : 'correct']),
        );
        const grade = await request('/api/studio/review/' + job.id, {
          route: 'resume/grade',
          body: { attemptId: report.attemptId, recordId: id, outcomes },
        });
        const after = await view();
        assert.equal(after.questions[14].score, 100);
        assert.equal(after.questions[0].score, 0);
        assert.equal(after.questions[4].score, 100);
        assert.equal(after.score, Math.round((100 * grade.score) / grade.maximum));
        assert.equal(after.questions[14].answer, before.questions[14].answer);
        if (builtUI) {
          await page.reload();
          await page
            .locator('.fh-score-summary')
            .getByText(after.score + '/100', { exact: true })
            .waitFor();
          assert.equal(await page.locator('.fh-report details').count(), items.length);
          console.log('Final report rendered with reviewed scores after refresh', width);
        }
        console.log('Mixed interview and graded candidate report passed at', width);
      } catch (err) {
        console.error(
          await el('body')
            .innerText({ timeout: 1500 })
            .catch(() => ''),
          errors,
        );
        throw err;
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}
