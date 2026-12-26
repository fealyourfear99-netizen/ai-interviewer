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
test('Admin login has anti-framing and no-cache headers', async () => {
  for (const path of ['/admin', '/admin.html']) {
    const response = await get(path);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-frame-options'), 'DENY');
    assert.match(response.headers.get('cache-control'), /no-store/);
    const html = await response.text();
    assert.match(html, /src="\/admin-assets\//);
    assert.doesNotMatch(html, /<script>/);
  }
});
test('Admin operations require a session', async () => {
  for (const path of ['stats', 'access', 'team', 'audit-logs', 'orders']) {
    const response = await get('/api/admin/' + path);
    assert.equal(response.status, 401, path);
    assert.match(response.headers.get('cache-control'), /no-store/);
  }
});
