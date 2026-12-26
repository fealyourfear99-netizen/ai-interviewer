import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { once } from 'node:events';
import express from 'express';
import { privateAdmin } from '../backend/src/middleware/privateAdmin.js';
const key = randomBytes(32).toString('base64url');
const origin = 'https://preview.example.test';
const config = {
  PUBLIC_APP_URL: origin,
  ADMIN_GATE_REQUIRED: '1',
  ADMIN_GATE_KEYS: 'admin@example.test:' + createHash('sha256').update(key).digest('hex'),
};
test('Partial private gate configuration cannot start', () => {
  for (const env of [
    { ADMIN_GATE_REQUIRED: '1' },
    { ...config, ADMIN_GATE_KEYS: 'empty' },
    { ...config, ADMIN_GATE_REQUIRED: '0' },
  ])
    assert.throws(() => privateAdmin(env));
});
test('Admin files and APIs require a valid gate cookie, rotated on reentry and cleared on logout', async (t) => {
  const app = express();
  app.use(['/admin', '/admin.html', '/admin-assets', '/api/admin'], privateAdmin(config));
  app.use((req, res) => res.json({ email: req.privateAdminEmail }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  const get = (path, cookie = '') => fetch(base + path, { headers: { cookie } });
  for (const path of ['/admin', '/admin/', '/admin.html'])
    assert.equal((await get(path)).status, 401);
  for (const path of ['/api/admin/stats', '/admin-assets/file.js'])
    assert.equal((await get(path, '__Host-fh_gate=fake')).status, 403);
  assert.equal((await get('/')).status, 200);
  const login = (value, source = origin) =>
    fetch(base + '/admin', {
      redirect: 'manual',
      method: 'POST',
      headers: { origin: source },
      body: new URLSearchParams({ key: value }),
    });
  assert.equal((await login('incorrect')).status, 403);
  assert.equal((await login(key, 'https://other.example')).status, 403);
  const enter = async () => {
    const r = await login(key);
    assert.equal(r.status, 303);
    const cookie = r.headers.get('set-cookie');
    for (const flag of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Max-Age=3600'])
      assert.ok(cookie.includes(flag));
    return cookie.split(';')[0];
  };
  const first = await enter();
  const cookie = await enter();
  assert.equal((await get('/admin', first)).status, 401);
  for (const path of ['/admin', '/admin-assets/file.js', '/api/admin/stats'])
    assert.equal((await (await get(path, cookie)).json()).email, 'admin@example.test');
  await fetch(base + '/api/admin/auth/logout', { method: 'POST', headers: { cookie } });
  assert.equal((await get('/admin', cookie)).status, 401);
  for (let i = 0; i < 20; i++) await login('wrong');
  assert.equal((await login('wrong')).status, 429);
});
