import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { chromium } from 'playwright';

const tools = { window: { addEventListener() {} }, starter: 'function solve(input) {}' };
vm.createContext(tools);
vm.runInContext(
  readFileSync(new URL('../flexhire-ai-engine/static/formats.js', import.meta.url), 'utf8'),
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
  ['Write an email to an angry customer', 'written'],
  ['Implement binary search and explain its complexity', 'hybrid'],
  ['Write a function that finds duplicates', 'code'],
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
      files: { 'src/cart.js': 'const price = 30 + 5;', 'README.md': 'Subtract the discount.' },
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
  const browser = await chromium.launch({ headless: true });
  try {
    for (const width of [1280, 375]) {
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
          if (/PRIVATE_RUBRIC|8478/.test(raw)) errors.push('Private content leaked');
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
        if (process.env.ROOM_SHOTS)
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
        await click('#mic');
        assert.equal(await el('#sendAnswer').isDisabled(), true);
        await el('body').evaluate(() => {
          window.dictation.onerror();
          window.dictation.onend();
        });
        assert.equal(await el('#incomplete').isChecked(), true);
        await click('#mic');
        await click('#mic');
        await el('#incomplete').uncheck();
        assert.match(await el('#answer').inputValue(), /agreed/);
        await click('#sendAnswer');
        await check('code');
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
        await click('#sendAnswer');
        await check('repo');
        await el('.ide button').filter({ hasText: 'cart.js' }).first().click();
        await el('[aria-label="Source editor"]').fill('const price = 30 - 5;');
        await el('.ide button').filter({ hasText: 'README.md' }).first().click();
        assert.match(await el('[aria-label="Source editor"]').inputValue(), /Subtract/);
        await click('#changes');
        await el('#fileDiff')
          .getByText(/30 - 5/)
          .waitFor();
        await el('#answer').fill('Subtract the discount.');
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
        await el('#step').getByText('Complete').waitFor();
        assert.deepEqual(errors, []);
        const reports = await request('/api/studio/review/' + job.id, { route: 'resume/reports' });
        const history = reports.find((x) => x.candidateName === id).memory.turns;
        assert.equal(history.length, 6);
        assert.match(history[0].answer, /agreed/);
        assert.equal(history[1].answer, solution);
        assert.match(history[2].answer, /30 - 5/);
        assert.match(history[3].answer, /customer/);
        assert.equal(history[4].answer, '200');
        assert.match(history[5].answer, /SUM/);
        console.log('Mixed interview passed at', width);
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
