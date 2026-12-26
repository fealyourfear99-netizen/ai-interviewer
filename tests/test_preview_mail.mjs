import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
Object.assign(process.env, {
  NODE_ENV: 'test',
  TEST_SQLITE_IN_MEMORY: '1',
  DATABASE_URL: '',
  PGPASSWORD: '',
  DOTENV_CONFIG_PATH: '/dev/null',
  ADMIN_GATE_REQUIRED: '1',
  EMAIL_PROVIDER: 'resend',
  RESEND_API_KEY: 'test-only',
  JWT_SECRET: randomBytes(32).toString('hex'),
});
delete process.env.PREVIEW_EMAIL_ALLOWLIST;
const { sendPlatformEmail } = await import('../backend/src/services/notifications/emailService.js');
test('Private preview sends only to explicitly listed mailboxes', async (t) => {
  const sent = [];
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(url, 'https://api.resend.com/emails');
    sent.push(JSON.parse(opts.body).to);
    return Response.json({ id: 'preview' });
  });
  const send = (to) =>
    sendPlatformEmail({ to, subject: 'Test', html: 'Test', recipientOnly: true });
  assert.equal((await send('owner@example.test')).sent, false);
  process.env.PREVIEW_EMAIL_ALLOWLIST = 'owner@example.test, owner+test@example.test';
  for (const address of [
    'other@example.test',
    'owner@example.test,other@example.test',
    'owner+unknown@example.test',
    '',
  ])
    assert.equal((await send(address)).sent, false);
  for (const address of ['OWNER@example.test', 'owner+test@example.test'])
    assert.equal((await send(address)).sent, true);
  assert.deepEqual(sent, [['owner@example.test'], ['owner+test@example.test']]);
});
