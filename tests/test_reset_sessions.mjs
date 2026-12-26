import assert from 'node:assert/strict';
import { test } from 'node:test';
Object.assign(process.env, {
  NODE_ENV: 'test',
  TEST_SQLITE_IN_MEMORY: '1',
  SQLITE_TEST_PATH: ':memory:',
  DATABASE_URL: '',
  PGPASSWORD: '',
  ADMIN_EMAIL: 'owner@example.test',
  JWT_SECRET: 'test-only-session-reset-key-123456789',
  DOTENV_CONFIG_PATH: 'missing-test-config',
});
const { db, initDatabase } = await import('../backend/src/db/database.js');
assert.equal(db.name, ':memory:');
initDatabase();
const { signToken, verifyToken } = await import('../backend/src/auth/auth.js');
const { issueCandidateSession, readCandidateSession } =
  await import('../backend/src/candidate/candidateSession.js');
test('reset expires portable sessions and invitations while keeping verified owner access', () => {
  const now = Math.floor(Date.now() / 1000);
  const admin = {
    type: 'admin_session',
    role: 'superadmin',
    accessCodeVerified: true,
    email: process.env.ADMIN_EMAIL,
    iat: now - 60,
  };
  const old = signToken({ type: 'interview_invite', iat: now - 60 });
  const candidate = issueCandidateSession('candidate@example.test');
  assert.ok(verifyToken(old));
  db.prepare("INSERT INTO platform_settings(key,value) VALUES('session_reset_epoch',?)").run(
    String(now + 5),
  );
  assert.equal(verifyToken(old), null);
  assert.equal(readCandidateSession(candidate), null);
  assert.ok(verifyToken(signToken(admin)));
  assert.equal(verifyToken(signToken({ ...admin, email: 'other@example.test' })), null);
  assert.equal(verifyToken(signToken({ ...admin, accessCodeVerified: false })), null);
  assert.ok(verifyToken(signToken({ iat: now + 6, type: 'interview_invite' })));
});
