import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../scripts/pages-worker.mjs';
test('Only the configured HTTPS origin receives admin and API requests', async (t) => {
  const url = 'https://preview.example/admin?tab=team';
  for (const BACKEND_ORIGIN of [
    '',
    'http://example.org',
    'https://preview.example',
    'https://api.example/path',
  ]) {
    assert.equal((await worker.fetch(new Request(url), { BACKEND_ORIGIN })).status, 503);
  }
  const env = { BACKEND_ORIGIN: 'https://api.example' };
  const calls = t.mock.method(globalThis, 'fetch', async (request, options) => {
    assert.equal(options.redirect, 'manual');
    assert.equal(request.headers.get('x-forwarded-host'), null);
    return new Response(request.url);
  });
  assert.equal(
    await (await worker.fetch(new Request(url), env)).text(),
    'https://api.example/admin?tab=team',
  );
  const req = new Request('https://preview.example/api/admin/auth/request-code', {
    method: 'POST',
    body: '{}',
    headers: { 'x-forwarded-host': 'untrusted.example' },
  });
  await worker.fetch(req, env);
  const sent = calls.mock.calls[1].arguments[0];
  assert.equal(sent.method, 'POST');
  assert.equal(await sent.text(), '{}');
  assert.equal(sent.url, 'https://api.example/api/admin/auth/request-code');
});
