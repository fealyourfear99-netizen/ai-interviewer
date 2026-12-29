import { projectTree } from '../backend/src/admin/project/tree.js';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
Object.assign(process.env, {
  NODE_ENV: 'test',
  SQLITE_TEST_PATH: ':memory:',
  DATABASE_URL: '',
  PGPASSWORD: '',
  VERCEL: '1',
  JWT_SECRET: randomBytes(32).toString('hex'),
  ENCRYPTION_MASTER_KEY: randomBytes(32).toString('hex'),
  DOTENV_CONFIG_PATH: 'missing-test-config',
  ADMIN_EMAIL: 'owner@example.test',
});
const { db, isPostgresConfigured } = await import('../backend/src/db/database.js');
assert.equal(isPostgresConfigured(), false);
assert.equal(db.name, ':memory:');
const { default: app } = await import('../backend/src/server.js');
delete process.env.VERCEL;
const { signToken } = await import('../backend/src/auth/auth.js');
const server = app.listen(0, '127.0.0.1');
await new Promise((ok, fail) => server.once('listening', ok).once('error', fail));
const base = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch();
const errors = [];
async function session(permission, width) {
  const id = randomUUID(),
    email = permission + '@example.test',
    challenge = randomUUID(),
    session = randomUUID();
  db.prepare(
    "INSERT INTO users(id,org_id,email,full_name,password_hash,role,is_verified,approval_status) VALUES(?, 'org_platform_admins', ?, ?, 'fixture', 'superadmin',1,'approved')",
  ).run(id, email, 'Member ' + permission);
  if (permission !== 'owner')
    db.prepare('INSERT INTO admin_team(email,permission) VALUES(?,?)').run(email, permission);
  db.prepare(
    'INSERT INTO admin_access(id,email,admin_id,permission,attempts,expires,session_id) VALUES(?,?,?,?,0,?,?)',
  ).run(challenge, email, id, permission, Date.now() + 300000, session);
  const token = signToken(
    {
      id,
      email,
      challenge,
      session,
      role: 'superadmin',
      type: 'admin_session',
      accessCodeVerified: true,
    },
    '5m',
  );
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(8000);
  await page.addInitScript(() =>
    localStorage.setItem('roundone_admin_token', 'fh-admin-00000000-0000-4000-8000-000000000001'),
  );
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== base) return route.abort();
    if (url.pathname.startsWith('/api/admin/project-tree') || url.pathname === '/api/admin/auth/me')
      return route.continue({
        headers: { ...route.request().headers(), authorization: 'Bearer ' + token },
      });
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
    return route.continue();
  });
  return { page, id };
}
try {
  const { page: owner } = await session('owner', 1280);
  const { page: dev, id } = await session('developer', 390);
  const click = (p, name) =>
    p.getByRole('button', { name, exact: typeof name === 'string' }).click();
  const open = async (p) => {
    await p.goto(base + '/admin?tab=tree');
    await p.locator('.ho-inbox').waitFor();
  };
  // Keep both dashboards open from before linking to catch stale inboxes.
  await open(owner);
  await open(dev);
  // Completed nodes correctly have no handoff controls. Use an open assignment.
  const task = projectTree()
    .groups.filter((group) => group.owner === 'Aditya')
    .flatMap((group) => group.tasks)
    .find((task) => !task.verified && !task.held && !task.blockedBy.length);
  assert.ok(task, 'Expected an open task for the owner');
  const selector = '#tr-' + task.id.replaceAll('.', '\\.');
  await owner.locator(selector).click();
  assert.equal(await owner.getByRole('radio', { disabled: true }).count(), 3);
  await owner.getByText(/Open Handoffs .* Team accounts/).waitFor();
  await click(owner, 'Back to tree');
  await dev.locator(selector).click();
  await dev.locator('#tr-detail h2').waitFor();
  assert.equal(await dev.getByRole('radio').count(), 0);
  await click(dev, 'Back to tree');
  await click(owner, 'Handoffs');
  await owner.getByRole('combobox', { name: 'Piyush', exact: true }).selectOption(id);
  await owner.getByRole('button', { name: 'Save', disabled: false }).click();
  await owner.getByText('Team accounts updated.').waitFor();
  await owner.getByRole('combobox', { name: 'Harshit', exact: true }).waitFor();
  await click(owner, 'Back to tree');
  await owner.locator(selector).click();
  assert.ok(await owner.getByRole('radio', { name: /Piyush/ }).isVisible());
  assert.ok(await owner.getByRole('radio', { name: /Harshit/ }).isDisabled());
  assert.equal(await owner.getByRole('button', { name: 'Send offer' }).count(), 0);
  await owner.getByRole('radio', { name: /Piyush/ }).check();
  await owner.getByRole('textbox', { name: /Note for/ }).fill('Review schema with me');
  await click(owner, 'Send offer');
  await owner.getByText('Awaiting approval').waitFor();
  await click(dev, /Handoffs/);
  await dev.getByText('Review schema with me').waitFor();
  assert.equal(await dev.getByText(/Team accounts ·/).count(), 0);
  assert.equal(await dev.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth), true);
  await dev
    .locator('dialog')
    .evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  if (process.env.TR_SCREEN) await dev.screenshot({ path: '/tmp/offer-mobile.png' });
  await click(dev, 'Back to tree');
  await click(dev, /Handoffs.*1/);
  await click(dev, 'Accept task');
  await dev.getByText('Task accepted and added to your branch.').waitFor();
  await dev.reload();
  await click(dev, 'Only me');
  await click(dev, 'Expand all');
  await dev.locator(selector).waitFor();
  await click(owner, 'Back to tree');
  await click(owner, 'Handoffs');
  await owner.getByText(/Aditya → Piyush · Accepted/).waitFor();
  await owner.reload();
  await click(owner, 'Only me');
  await click(owner, 'Expand all');
  assert.equal(await owner.locator(selector).count(), 0);
  await click(owner, 'Handoffs');
  await owner.getByText(/Aditya → Piyush · Accepted/).waitFor();
  // Return the task and undo the temporary link, as in a live verification.
  await click(owner, 'Back to tree');
  await click(dev, 'List');
  await dev.locator(selector).click();
  assert.ok(await dev.getByRole('radio', { name: /Aditya/ }).isVisible());
  assert.equal(await dev.getByRole('radio', { name: /Piyush/ }).count(), 0);
  await dev.getByRole('radio', { name: /Aditya/ }).check();
  await click(dev, 'Send offer');
  await dev.getByText('Awaiting approval').waitFor();
  await click(owner, /Handoffs/);
  await click(owner, 'Accept task');
  await owner.getByText(/Piyush → Aditya · Accepted/).waitFor();
  await owner.getByText(/Team accounts · 2/).click();
  await owner.getByRole('combobox', { name: 'Piyush', exact: true }).selectOption('');
  await click(owner, 'Unlink');
  await owner.getByText(/Team accounts · 1/).waitFor();
  await click(dev, 'Back to tree');
  await click(dev, /Handoffs/);
  await dev.getByText(/Ask the owner to link your verified account/).waitFor();
  assert.equal(await dev.getByRole('button', { name: 'Accept task' }).count(), 0);
  await owner.reload();
  await click(owner, 'Only me');
  await click(owner, 'Expand all');
  await owner.locator(selector).waitFor();
  db.prepare('DELETE FROM admin_access WHERE admin_id=?').run(id);
  await dev.reload();
  await dev.getByRole('heading', { name: /Admin sign in/i }).waitFor();
  assert.equal(await dev.locator('.tr-root, .ho-inbox').count(), 0);
  assert.deepEqual(errors, []);
  console.log('PASS revoked developer sees only sign-in on refresh');
  console.log(
    'PASS desktop owner to mobile Developer, linked identity, acceptance, reload, both queues, return and unlink',
  );
} finally {
  await browser.close();
  server.close();
}
