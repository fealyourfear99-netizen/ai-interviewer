// D5 checks public entry points without signing into any deployed workspace.
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { publicFile } from '../backend/src/publicFiles.js';
import { once } from 'node:events';
import { withDisposablePostgres } from './disposable_postgres.mjs';

for (const name of [
  'admin.html',
  'js/admin.js',
  'backend/src/admin/project/history.json',
  'assets/catalog.json',
  'assets/app.js.map',
  'api/admin/stats',
  'assets/../admin.html',
])
  assert.equal(publicFile(name), false, name);
const url = process.argv.find((arg) => arg.startsWith('https://'));
const browserMode = process.argv.includes('--browser');
if (url) {
  assert.match(
    url,
    /^https:\/\/ai-interviewer-[a-z0-9]+-fealyourfear99-2639s-projects\.vercel\.app$/,
  );
  const key = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  await check(url, key ? { 'x-vercel-protection-bypass': key } : {});
} else if (process.argv.includes('--postgres')) await withDisposablePostgres(local);
else await local();

async function local(pg) {
  Object.assign(process.env, {
    NODE_ENV: 'test',
    VERCEL: '1',
    SQLITE_TEST_PATH: ':memory:',
    DOTENV_CONFIG_PATH: 'missing-test-config',
    JWT_SECRET: randomBytes(32).toString('hex'),
    ENCRYPTION_MASTER_KEY: randomBytes(32).toString('hex'),
  });
  if (!pg)
    Object.assign(process.env, {
      DATABASE_URL: '',
      PGPASSWORD: '',
      PGHOST: '',
      SUPABASE_URL: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
    });
  const { getPostgresPool, initPostgresSchema } = await import('../backend/src/db/postgres.js');
  const { db, isPostgresConfigured } = await import('../backend/src/db/database.js');
  assert.equal(isPostgresConfigured(), !!pg);
  const pool = pg ? getPostgresPool() : null;
  let server;
  try {
    if (pool) {
      assert.equal(
        (await pool.query("SELECT current_setting('data_directory') AS dir")).rows[0].dir,
        pg.data,
      );
      await initPostgresSchema();
    }
    const { default: app } = await import('../backend/src/server.js');
    delete process.env.VERCEL;
    const { adminStore: store } = await import('../backend/src/db/adminStore.js');
    await store.run("INSERT INTO organizations(id,name) VALUES('d5','D5 fixture')");
    await store.run(
      "INSERT INTO candidates(id,name,email,org_id) VALUES('d5','D5 Tester','test@example.invalid','d5')",
    );
    await store.run(
      "INSERT INTO jobs(id,title,org_id,skills,jd_text) VALUES('d5','D5 Engineer','d5','SQL','Engineer')",
    );
    await store.run(
      "INSERT INTO interviews(id,job_id,candidate_id,state,token_hash) VALUES('d5','d5','d5','in_progress',?)",
      createHash('sha256').update('fixture-invite').digest('hex'),
    );
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;
    if (pool) {
      // Invitation lookup must also work while the draft migration is pending.
      await pool.query('ALTER TABLE interviews DROP COLUMN draft_version');
      const missing = await fetch(base + '/i/d5-invalid-invitation');
      assert.equal(missing.status, 404, 'invalid invitation before draft migration');
      await initPostgresSchema();
    }
    await check(base, {}, true);
  } finally {
    server?.close();
    await pool?.end();
    db.close();
  }
}

async function check(base, headers, fixture = false) {
  async function get(path, status, type) {
    const res = await fetch(base + path, {
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(30000),
    });
    if (path.length > 1 && path.endsWith('/') && [307, 308].includes(res.status)) {
      const canonical = path.slice(0, -1);
      assert.equal(new URL(res.headers.get('location'), base).href, base + canonical);
      return get(canonical, status, type);
    }
    assert.equal(res.status, status, path);
    assert.ok(res.headers.get('content-type')?.startsWith(type), path + ' content type');
    return res;
  }
  for (const path of [
    '/api',
    '/api/',
    '/i',
    '/i/',
    '/api/d5-missing',
    '/i/d5-invalid-invitation',
    '/i/d5-invalid-invitation/unknown',
    '/jobs/d5/unknown',
    '/jobs',
    '/jobs/',
    '/jobs/d5',
    '/api/admin/auth/me',
    '/api/admin/stats',
    '/api/admin/project-tree',
    '/api/admin/login-history',
  ]) {
    const status =
      ['/jobs', '/jobs/', '/jobs/d5'].includes(path) || path.startsWith('/api/admin/') ? 401 : 404;
    const r = await get(path, status, 'application/json');
    assert.match(r.headers.get('cache-control') || '', /no-store/, path);
    const error = await r.json();
    assert.equal(typeof error.error, 'string', path);
    assert.equal(
      Object.keys(error).some((k) =>
        ['history', 'users', 'groups', 'turns', 'jobs', 'stats', 'token'].includes(k),
      ),
      false,
      path,
    );
    assert.ok(!error.error.includes('d5-invalid-invitation'));
  }
  assert.equal(
    (await (await get('/api/site/config', 200, 'application/json')).json()).success,
    true,
  );
  if (fixture)
    for (let n = 0; n < 2; n++) {
      const room = await (await get('/i/fixture-invite', 200, 'application/json')).json();
      assert.equal(room.job_title, 'D5 Engineer');
      assert.equal(room.token_hash, undefined);
    }
  console.log('PASS JSON routing, signed-out access, candidate invitation and public config');
  const legacy = await fetch(base + '/js/admin.js', { headers, redirect: 'manual' });
  assert.equal(legacy.status, 404, 'legacy admin script');
  for (const path of ['/admin', '/admin?tab=tree', '/admin/', '/admin.html']) {
    const res = await get(path, 200, 'text/html');
    assert.match(res.headers.get('cache-control') || '', /no-store/, path);
    assert.match(res.headers.get('x-robots-tag') || '', /noindex/, path);
    assert.ok((await res.text()).includes('id="root"'), path);
  }
  for (const path of [
    '/',
    '/app/',
    '/app/interviews/d5/results',
    '/app/profile',
    '/signin',
    '/signup',
    '/portal/profile',
    '/interview/d5-invalid-invitation',
    '/auth/callback',
    '/share/d5',
    '/careers',
    '/blog',
    ...(!fixture ? ['/blog/d5', '/careers/d5'] : []),
    '/pricing',
    '/about',
    '/terms',
    '/privacy',
  ]) {
    const res = await get(path, 200, 'text/html');
    assert.ok((await res.text()).includes('id="root"'), path);
  }
  console.log('PASS admin, callback, workspace, interview and public deep links');
  if (browserMode) await refresh(base, headers);
}

async function refresh(base, headers) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  try {
    await Promise.all(
      [1280, 390].map(async (width) => {
        const page = await browser.newPage({
          viewport: { width, height: 850 },
          reducedMotion: 'reduce',
        });
        page.setDefaultTimeout(20000);
        const faults = [];
        page.on('pageerror', (e) => faults.push(e.name));
        // Keep preview credentials on this origin only, including on redirect.
        await page.route('**/*', async (route) => {
          const req = route.request();
          if (new URL(req.url()).origin !== base || req.method() !== 'GET') return route.abort();
          if (!Object.keys(headers).length) return route.continue();
          try {
            const resp = await route.fetch({
              headers: { ...req.headers(), ...headers },
              maxRedirects: 0,
            });
            await route.fulfill({ response: resp });
          } catch {
            await route.abort().catch(() => {});
          }
        });
        for (const [path, status] of [
          ['/api', 404],
          ['/jobs', 401],
          ['/i', 404],
          ['/api/admin/project-tree', 401],
        ]) {
          for (const reload of [false, true]) {
            const response = reload ? await page.reload() : await page.goto(base + path);
            assert.equal(response.status(), status, path);
            assert.match(response.headers()['content-type'] || '', /application\/json/, path);
            assert.match(response.headers()['cache-control'] || '', /no-store/, path);
            const data = await response.json();
            assert.equal(typeof data.error, 'string', path);
            assert.equal(data.history, undefined, path);
            assert.equal(data.jobs, undefined, path);
          }
        }
        console.log('PASS Chromium', width, 'API responses on open and refresh');
        for (const [path, heading] of [
          ['/admin?tab=tree', /^Admin sign in$/i],
          ['/app/interviews/d5/results', /Candidate or Recruiter|Recruiter sign in/i],
          ['/interview/d5-invalid-invitation', /Session unavailable/i],
          ['/interview', null],
        ]) {
          for (const reload of [false, true]) {
            const response = reload
              ? await page.reload({ waitUntil: 'domcontentloaded' })
              : await page.goto(base + path, { waitUntil: 'domcontentloaded' });
            assert.equal(response.status(), 200, path);
            const view = heading
              ? page.getByRole('heading', { name: heading }).first()
              : page.getByLabel('Invitation link or code');
            await view.waitFor();
            if (path.startsWith('/app/')) {
              const target = new URL(page.url());
              assert.equal(target.pathname, '/signin');
              assert.equal(target.searchParams.get('next'), path);
            }
            assert.ok(
              await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
              path + ' overflow at ' + width,
            );
            if (path.startsWith('/admin')) {
              assert.equal(page.url(), base + path);
              assert.equal(await page.locator('.tr-root, .ho-inbox').count(), 0);
              assert.equal(
                await page.getByText('Recent admin activity', { exact: true }).count(),
                0,
              );
              assert.equal(await page.getByRole('button', { name: 'Sign out' }).count(), 0);
            }
            assert.deepEqual(faults, [], path);
          }
          console.log('PASS Chromium', width, path, 'open and refresh');
        }
        await page.close();
      }),
    );
  } finally {
    await browser.close();
  }
}
