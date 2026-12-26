// Read-only checks for the isolated preview. Never use production credentials.
import { test } from 'node:test';
import assert from 'node:assert/strict';
const preview = 'https://ai-interviewer.fealyourfear99.workers.dev';
const get = (path) =>
  fetch(preview + path, { redirect: 'manual', signal: AbortSignal.timeout(20000) });
test('Cloudflare reaches PostgreSQL through the Mumbai backend', async () => {
  const response = await get('/health?require=postgres');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
});
test('Private gate precedes admin login and prevents caching', async () => {
  for (const path of ['/admin', '/admin/', '/admin.html']) {
    const response = await get(path);
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('x-frame-options'), 'DENY');
    assert.match(response.headers.get('cache-control'), /no-store/);
    const html = await response.text();
    assert.match(html, /Preview access key/);
    assert.doesNotMatch(html, /src="\/admin-assets\//);
    assert.doesNotMatch(html, /<script>/);
  }
});
test('Admin assets and operations require a gate session', async () => {
  assert.equal((await get('/admin-assets/test.js')).status, 403);
  for (const path of ['stats', 'access', 'team', 'audit-logs', 'orders']) {
    const response = await get('/api/admin/' + path);
    assert.equal(response.status, 403, path);
    assert.match(response.headers.get('cache-control'), /no-store/);
  }
});

if (process.env.PREVIEW_GATE_KEY_FILE) {
  test('Private key unlocks only sign-in and logout clears the gate', async () => {
    const { readFileSync } = await import('node:fs');
    const submit = (key) =>
      fetch(preview + '/admin', {
        method: 'POST',
        headers: { origin: preview },
        body: new URLSearchParams({ key }),
        redirect: 'manual',
      });
    assert.equal((await submit('invalid')).status, 403);
    const response = await submit(readFileSync(process.env.PREVIEW_GATE_KEY_FILE, 'utf8').trim());
    assert.equal(response.status, 303);
    const cookie = response.headers.get('set-cookie')?.split(';')[0];
    assert.ok(cookie?.startsWith('__Host-fh_gate='));
    const read = (path, method = 'GET') =>
      fetch(preview + path, { method, headers: { cookie }, redirect: 'manual' });
    const login = await read('/admin');
    assert.equal(login.status, 200);
    const asset = (await login.text()).match(/src="(\/admin-assets\/[^"]+)"/)?.[1];
    assert.ok(asset);
    assert.equal((await get(asset)).status, 403);
    assert.equal((await read(asset)).status, 200);
    assert.equal((await read('/api/admin/stats')).status, 401);
    await read('/api/admin/auth/logout', 'POST');
    assert.equal((await read('/admin')).status, 401);
  });
}
