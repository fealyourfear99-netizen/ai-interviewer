import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { chromium } from 'playwright';
import { candidateHistory } from '../backend/src/candidate/candidateReports.js';
import { resetRateLimits } from '../backend/src/middleware/rateLimit.js';

// Only the parent shell is a fixture. Send the shipped frames' messages through
// the authenticated job, planning, candidate, and report handlers.
export async function exerciseTemplates({ base, app, db, request, notice }) {
  assert.equal(db.memory, true);
  const browser = await chromium.launch();
  try {
    for (const width of [1280, 375]) {
      resetRateLimits('studio');
      const page = await browser.newPage({
        viewport: { width, height: 865 },
        reducedMotion: 'reduce',
      });
      page.setDefaultTimeout(6500);
      const id = 'templates' + width,
        token = crypto.randomUUID(),
        errors = [];
      let exerciseBatches = true;
      const offsets = [];
      let job,
        plan,
        step = 'start';
      page.on('pageerror', (e) => {
        errors.push(e.message);
        console.log(e.stack?.slice(0, 400));
      });
      page.on('dialog', (dialog) => dialog.accept());
      await page.exposeFunction('bridge', async ({ route, body, event }, mode) => {
        try {
          if (route === 'init')
            return { mode, preset: mode === 'builder' ? { title: 'Product engineer' } : null };
          if (mode === 'candidate') {
            const data = await request('/api/studio/candidate', { route, body, token }, 200, '');
            assert.doesNotMatch(
              JSON.stringify(data),
              /"(?:correct|layoutApproval|expectedAnswer|tests)"\s*:/,
            );
            return data;
          }
          // Simulate the model boundary only. Verify client batching without provider calls.
          if (exerciseBatches && route === 'status') return { provider: 'Test' };
          if (exerciseBatches && route === 'quality/generate') {
            assert.equal(body.ai, true);
            assert.equal(body.batchSize, 5);
            assert.deepEqual(
              body.previous,
              Array.from(
                { length: offsets.length * 5 },
                (_, i) => `How would you investigate SQL request ${i}?`,
              ),
            );
            offsets.push(body.previous.length);
            return Array.from({ length: 5 }, (_, i) => ({
              id: crypto.randomUUID(),
              kind: 'voice',
              mode: 'voice',
              difficulty: 'medium',
              minutes: 3,
              section: 'SQL',
              text: `How would you investigate SQL request ${body.previous.length + i}?`,
              expectedPoints: ['Reproduce the issue', 'Check the fix'],
              expectedAnswer: 'Compare rows.',
              source: 'AI · reviewed',
            }));
          }
          if (route === 'approve') {
            plan = body;
            job = await request('/jobs', { studioPlan: body, tab: id });
            return { saved: true };
          }
          return await request('/api/studio/plan', { route, body, event, tab: id });
        } catch (e) {
          errors.push(e.message);
          console.log('bridge', e.message.slice(0, 260));
          throw e;
        }
      });
      for (const mode of ['builder', 'candidate']) {
        app.get('/' + id + '/' + mode, (_, res) =>
          res.send(`<style>*{margin:0;border:none}</style>
 <script>addEventListener('message',async e=>{
 if(e.source!==document.querySelector('iframe').contentWindow||e.origin!==location.origin||e.data.type!=='flexhire-studio')return;
 const p=e.ports[0];
 try{p.postMessage({data:await bridge(e.data,'${mode}')})}catch(err){p.postMessage({error:err.message})}
 })</script><iframe style="width:100%;height:100dvh" src="/api/studio/assets/${mode === 'builder' ? 'index' : 'candidate'}.html?view=${mode}&tab=${id}#website"></iframe>`),
        );
      }
      const f = page.frameLocator('iframe'),
        el = (s) => f.locator(s),
        click = (s) => el(s).click(),
        fill = (s, v) => el(s).fill(v);
      try {
        await page.goto(base + '/' + id + '/builder');
        step = '20-question batching';
        await click('[data-action=scenarios]');
        await fill('#skillNames', 'SQL');
        await fill('#scenarioCount', '20');
        await fill('#scenarioMinutes', '60');
        await el('#scenarioSource').selectOption('ai');
        await click('[data-action=createScenarios]');
        await el('.qualityItem').nth(19).waitFor();
        assert.equal(await el('.qualityItem').count(), 20);
        assert.deepEqual(offsets, [0, 5, 10, 15]);
        console.log(width, '20-question batching passed with test responses');
        exerciseBatches = false;
        await page.reload();
        step = 'skill-based scenarios';
        await click('[data-action=scenarios]');
        await fill('#scenario', 'Our delivery app handles refunds for late orders.');
        await fill('#skillNames', 'SQL, APIs, Communication');
        await el('#scenarioExp').selectOption('5+ years');
        await fill('#scenarioCount', '3');
        await fill('#scenarioMinutes', '16');
        await click('[data-action=createScenarios]');
        await el('.qualityItem').first().waitFor();
        assert.equal(await el('.qualityItem').count(), 3);
        assert.match(await el('#qualityPanel').innerText(), /3\/3/);
        await el('.qualityItem summary').first().click();
        await el('[data-rating="0"]').selectOption('relevant');
        assert.equal(await el('#ratingCount').innerText(), '1/1');
        assert.ok(await el('#dialog').evaluate((d) => d.scrollWidth <= d.clientWidth + 1));
        if (process.env.ROOM_SHOTS)
          await page.screenshot({ path: '/tmp/fh12-review-' + width + '.png' });
        await click('[data-action=approve]');
        await page.waitForFunction(
          () =>
            document
              .querySelector('iframe')
              .contentWindow.document.querySelector('[data-action=approve]')?.disabled === false,
        );
        const built = await request('/api/studio/review/' + job.id, { route: 'load' });
        assert.equal(built.qualityVotes[built.items[0].id].rating, 'relevant');
        assert.equal(
          built.items.reduce((n, q) => n + q.minutes, 0),
          16,
        );
        assert.ok(
          built.items.every(
            (q) =>
              q.difficulty === 'hard' &&
              q.text.includes('delivery app') &&
              q.expectedAnswer &&
              q.expectedPoints.length === 3,
          ),
        );
        console.log(width, 'Skill scenarios, quality panel, rating and private reload passed');
        job = null;
        await page.reload();
        for (let i = 0; i < 26; i++) {
          step = 'build ' + i;
          if (i === 15) {
            await click('.quick [data-action=manual]');
            await fill(
              '#question',
              'Return the total amount of all orders in a single row and column.',
            );
            assert.equal(await el('#kind').inputValue(), 'sql');
            assert.match(await el('#sampleTables').inputValue(), /"amount": 12/);
            await click('[data-action=saveItem]');
            await el('#dialog').waitFor({ state: 'hidden' });
            continue;
          }
          await click('[data-action=templates]');
          if (!i) {
            assert.equal(await el('[data-template]').count(), 26);
            if (process.env.ROOM_SHOTS)
              await page.screenshot({ path: '/tmp/fh10-library-' + width + '.png' });
            await fill('#templateCount', '26');
            await fill('#templateMinutes', '130');
            await fill('.templateLibrary input[type=search]', 'invoice');
            assert.ok((await el('[data-template]:visible').count()) > 0);
            await fill('.templateLibrary input[type=search]', '');
            assert.ok(
              await el('.templateLibrary').evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
            );
          }
          if (i === 1) {
            await click('[data-template="5"]');
            await fill('#expectedAnswer', 'Old answer to be removed');
            await click('[data-action=replaceTemplate]');
          }
          await click('[data-template="' + i + '"]');
          if (i === 1) assert.equal(await el('#expectedAnswer').inputValue(), '');
          if (i === 9) await click('#approveTools');
          else if ([0, 2, 8, 14].includes(i)) {
            await click('#previewTools');
            await click('#approveTools');
          }
          if (i === 0) await fill('#expectedAnswer', 'Private marking reference');
          await click('[data-action=saveItem]');
          await el('#dialog').waitFor({ state: 'hidden' });
        }
        step = 'final approval';
        await click(width < 600 ? '.quick [data-action=review]' : '#finish');
        await click('[data-action=approve]');
        await page.waitForFunction(
          () =>
            document
              .querySelector('iframe')
              .contentWindow.document.querySelector('[data-action=approve]')?.disabled === false,
        );
        assert.ok(job?.id);
        const saved = await request('/api/studio/review/' + job.id, { route: 'load' });
        assert.deepEqual(
          saved.items.map((q) => q.mode),
          plan.items.map((q) => q.mode),
        );
        console.log(width, 'Recruiter created and reopened', plan.items.length, 'templates');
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
        await page.goto(base + '/' + id + '/candidate');
        await click('#begin');
        for (const [i, q] of plan.items.entries()) {
          step = 'answer ' + i + ' ' + q.mode;
          await el('#prompt').filter({ hasText: q.text }).waitFor();
          assert.equal(await el('#content').getAttribute('data-mode'), q.mode);
          assert.ok(
            await el('body').evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          );
          const answer = 'Evidence for question ' + (i + 1);
          switch (q.mode) {
            case 'workspace':
              assert.deepEqual(
                await el('[data-jump]').evaluateAll((links) => links.map((a) => a.dataset.jump)),
                q.tools,
              );
              if (q.tools.includes('diagram'))
                await f.getByText('+ Server', { exact: true }).click();
              if (q.tools.includes('notes')) await fill('.wbNotes', answer);
              if (q.tools.includes('email')) {
                await fill('.wbSubject', 'Budget');
                await fill('.wbMessage', answer);
              }
              if (q.tools.includes('voice')) await fill('#answer', answer);
              if (i === 0) {
                await el('#autosave').filter({ hasText: 'Saved on server' }).waitFor();
                await el('body').evaluate(() => sessionStorage.clear());
                await page.reload();
                await el('#answer').waitFor();
                assert.equal(await el('#answer').inputValue(), answer);
              }
              break;
            case 'custom':
              await el('#part0').selectOption('Approve');
              await fill('#part1', '300');
              await fill('#part2', answer);
              break;
            case 'email':
              await fill('#part0', 'Shipping');
              await fill('#part1', answer);
              break;
            case 'repo':
              if (q.reviewPatch) {
                await el('#fileDiff').waitFor();
                await click('#changes');
              }
              await fill('.codePane textarea', 'const total = subtotal - discount;');
              await fill('#answer', answer);
              break;
            case 'notebook':
              await el('.cells textarea').first().fill('print(rows)');
              await fill('#answer', answer);
              break;
            case 'whiteboard':
              await f.getByText('+ Client', { exact: true }).click();
              await fill('#answer', answer);
              break;
            case 'multi':
            case 'mcq':
              for (const key of q.correct) await el('[name=selection]').nth(key).check();
              break;
            case 'sql':
              await fill('#answer', 'SELECT SUM(amount) FROM orders');
              break;
            case 'code':
            case 'debug':
            case 'hybrid':
              await fill(
                '#answer',
                'function solve(input) {return input ' + (q.mode === 'code' ? '* 2' : '+ 1') + ';}',
              );
              break;
            default:
              await fill('#answer', answer);
          }
          await click('#sendAnswer');
          if (q.mode === 'roleplay' || q.mode === 'hybrid') {
            await el('#prompt')
              .filter({ hasText: q.mode === 'roleplay' ? q.reply : 'Walk me through' })
              .waitFor();
            await fill('#answer', 'Additional explanation');
            await click('#sendAnswer');
          }
        }
        await el('#step').filter({ hasText: 'Complete' }).waitFor();
        const report = (
          await request('/api/studio/review/' + job.id, { route: 'resume/reports' })
        )[0];
        const card = (await candidateHistory(id + '@example.test')).interviews[0].scorecard;
        assert.equal(report.responses.length, 26);
        assert.equal(card.questions.length, 26);
        for (const [i, q] of plan.items.entries()) {
          const row = card.questions[i];
          assert.equal(row.question, q.text);
          assert.ok(row.answer.trim());
          assert.doesNotMatch(row.answer, /Private marking reference/);
          if (['mcq', 'multi'].includes(q.mode))
            assert.equal(row.answer, q.correct.map((j) => q.options[j]).join(' | '));
          else if (['code', 'debug', 'hybrid'].includes(q.mode))
            assert.match(row.answer, /function solve/);
          else if (q.mode === 'sql') assert.match(row.answer, /SUM/);
          else assert.ok(row.answer.includes('Evidence for question ' + (i + 1)), q.mode);
        }
        assert.match(card.questions[19].answer, /Cell 1.*print\(rows\)/s);
        assert.match(card.questions[20].answer, /Diagram.*Client/s);
        assert.match(card.questions[25].answer, /Additional explanation/);
        assert.deepEqual(errors, []);
        console.log(width, '26/26 candidate tools, answers and both reports passed');
      } catch (e) {
        console.log(
          'Failed',
          step,
          await el('#error,#draftStatus,#warning,.templateLibrary [role=status]').allTextContents(),
        );
        await page.screenshot({ path: '/tmp/templates-failure.png' });
        throw e;
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
