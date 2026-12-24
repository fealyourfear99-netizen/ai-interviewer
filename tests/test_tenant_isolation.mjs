import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';

// Strict isolated in-memory test environment: never touch production data.
process.env.NODE_ENV = 'test';
process.env.SQLITE_TEST_PATH = ':memory:';
process.env.DATABASE_URL = '';
process.env.PGPASSWORD = '';
process.env.SUPABASE_URL = '';
process.env.GEMINI_API_KEY = '';
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
process.env.ENCRYPTION_MASTER_KEY = crypto.randomBytes(32).toString('hex');
process.env.ADMIN_EMAIL = 'iso-owner@platform.internal';

const { db, initDatabase } = await import('../backend/src/db/database.js');
const { hashPassword, signToken } = await import('../backend/src/auth/auth.js');
const { ready, subject, digest } = await import('../backend/src/privacy/store.js');
// Export Express app without auto-binding port 3001 or starting background Supabase sync.
process.env.VERCEL = '1';
const { default: app } = await import('../backend/src/server.js');
delete process.env.VERCEL;

initDatabase();
ready();

function seedOrg(tag) {
  const orgId = `org_iso_${tag}`;
  const usrId = `usr_iso_${tag}`;
  const email = `recruiter-${tag}@iso.test`;
  const jobId = `job_iso_${tag}`;
  const candId = `cand_iso_${tag}`;
  const intId = `int_iso_${tag}`;
  const orderId = `ord_iso_${tag}`;

  db.prepare(
    `INSERT INTO organizations (id, name, plan, included_interviews)
     VALUES (?, ?, 'free_trial', 10)`,
  ).run(orgId, `Iso Company ${tag.toUpperCase()}`);
  db.prepare(
    `INSERT INTO users (id, org_id, full_name, email, password_hash, role, org_role, is_verified, approval_status)
     VALUES (?, ?, ?, ?, ?, 'recruiter', 'owner', 1, 'approved')`,
  ).run(usrId, orgId, `Recruiter ${tag}`, email, hashPassword('IsoPass123!'));
  db.prepare(
    `INSERT INTO flexhire_age (subject, state, scope, updated) VALUES (?, 'adult', 'workspace', ?)`,
  ).run(subject('workspace', usrId), Date.now());
  db.prepare(
    `INSERT INTO jobs (id, org_id, title, jd_text, skills, max_questions)
     VALUES (?, ?, ?, 'Isolated JD', 'Node.js', 6)`,
  ).run(jobId, orgId, `Role ${tag.toUpperCase()}`);
  db.prepare(
    `INSERT INTO candidates (id, org_id, name, email, resume_text)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(
    candId,
    orgId,
    `Candidate ${tag.toUpperCase()}`,
    `cand-${tag}@iso.test`,
    `Private resume ${tag}`,
  );
  db.prepare(
    `INSERT INTO interviews (id, job_id, candidate_id, token_hash, state)
     VALUES (?, ?, ?, ?, 'completed')`,
  ).run(intId, jobId, candId, digest(`tok-iso-${tag}`));
  db.prepare(
    `INSERT INTO reports (id, interview_id, json, model)
     VALUES (?, ?, ?, 'test')`,
  ).run(
    `rep_iso_${tag}`,
    intId,
    JSON.stringify({ overall_score: tag === 'a' ? 92 : 71, secret_marker: `ONLY_ORG_${tag}` }),
  );
  db.prepare(
    `INSERT INTO billing_orders (id, org_id, type, quantity, duration_minutes, amount_usd, status)
     VALUES (?, ?, 'pay_per_use', 5, 30, 10, 'pending')`,
  ).run(orderId, orgId);

  return {
    orgId,
    jobId,
    candId,
    intId,
    orderId,
    token: signToken({ id: usrId, org_id: orgId, email, role: 'owner' }),
  };
}

const orgA = seedOrg('a');
const orgB = seedOrg('b');

const server = http.createServer(app);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

test.after(() => server.close());

async function req(method, urlPath, token, body) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {}
  return { status: res.status, json };
}

test('tenant isolation: Org A and Org B can access own jobs, reports, and billing orders', async () => {
  const aJob = await req('GET', `/jobs/${orgA.jobId}`, orgA.token);
  assert.equal(aJob.status, 200);
  const bJob = await req('GET', `/jobs/${orgB.jobId}`, orgB.token);
  assert.equal(bJob.status, 200);

  const aReport = await req('GET', `/interviews/${orgA.intId}/report`, orgA.token);
  assert.equal(aReport.status, 200);
  const bReport = await req('GET', `/interviews/${orgB.intId}/report`, orgB.token);
  assert.equal(bReport.status, 200);

  const aOrder = await req('GET', `/billing/order/${orgA.orderId}/status`, orgA.token);
  assert.equal(aOrder.status, 200);
  const bOrder = await req('GET', `/billing/order/${orgB.orderId}/status`, orgB.token);
  assert.equal(bOrder.status, 200);
});

test('tenant isolation: neither organization can read or modify the other organization private records', async () => {
  // Cross-org job read & delete
  assert.equal((await req('GET', `/jobs/${orgB.jobId}`, orgA.token)).status, 404);
  assert.equal((await req('GET', `/jobs/${orgA.jobId}`, orgB.token)).status, 404);

  // Cross-org interview report read
  assert.equal((await req('GET', `/interviews/${orgB.intId}/report`, orgA.token)).status, 404);
  assert.equal((await req('GET', `/interviews/${orgA.intId}/report`, orgB.token)).status, 404);

  // Cross-org billing order status & confirm mutation
  assert.equal((await req('GET', `/billing/order/${orgB.orderId}/status`, orgA.token)).status, 404);
  assert.equal(
    (await req('POST', `/billing/order/${orgB.orderId}/confirm`, orgA.token, {})).status,
    404,
  );
  assert.equal((await req('GET', `/billing/order/${orgA.orderId}/status`, orgB.token)).status, 404);

  // Cross-org candidate erasure blocked
  assert.equal((await req('DELETE', `/candidates/${orgB.candId}`, orgA.token)).status, 404);
  const stillExists = db.prepare('SELECT id FROM candidates WHERE id = ?').get(orgB.candId);
  assert.equal(stillExists?.id, orgB.candId);

  // Admin-only routes blocked for both org owners
  assert.equal((await req('GET', '/api/admin/stats', orgA.token)).status, 403);
  assert.equal((await req('GET', '/api/admin/audit-logs', orgB.token)).status, 403);
});
