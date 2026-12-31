// Run with node --test tests/test_candidate_profiles.js. All records live in a disposable DB.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import express from 'express';
import nodemailer from 'nodemailer';

test('candidate mailbox, tenant scope and final-report publication', async (t) => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const dir = await mkdtemp(path.join(tmpdir(), 'roundone-profile-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await cp(path.join(root, 'backend'), path.join(dir, 'backend'), { recursive: true });
  await cp(path.join(root, 'package.json'), path.join(dir, 'package.json'));
  await symlink(
    path.join(root, 'node_modules'),
    path.join(dir, 'node_modules'),
    process.platform === 'win32' ? 'junction' : 'dir',
  );
  for (const key of ['DATABASE_URL', 'PGPASSWORD', 'SUPABASE_URL', 'VERCEL'])
    delete process.env[key];
  Object.assign(process.env, {
    EMAIL_PROVIDER: 'resend',
    RESEND_API_KEY: 'fixture-test-key',
    PUBLIC_APP_URL: 'https://roundone.test',
  });
  const load = (name) => import(pathToFileURL(path.join(dir, 'backend/src', name)));
  const { db, initDatabase } = await load('db/database.js');
  initDatabase();
  t.after(() => db.close());
  const { billingRouter } = await load('billing/billingRoutes.js');
  const { candidateRouter } = await load('candidate/candidateRoutes.js');
  const { requireAuth, signToken } = await load('auth/auth.js');
  const { issueCandidateSession } = await load('candidate/candidateSession.js');

  db.exec(`INSERT INTO organizations (id,name) VALUES ('org-a','Example'),('org-b','Another');
    INSERT INTO jobs (id,org_id,title,jd_text,skills) VALUES ('job','org-a','Engineer','Role','SQL');
    INSERT INTO candidates (id,org_id,name,email) VALUES ('person','org-a','Sam',' sam@example.org ');
    INSERT INTO interviews (id,job_id,candidate_id,token_hash,state) VALUES ('iv','job','person','hash','completed');
    INSERT INTO reports (id,interview_id,json,model,reviewer_note) VALUES ('rep','iv','{"overall_score":65,"internal":"private"}','gemini','PRIVATE NOTE');`);

  const app = express();
  app.use(express.json());
  app.use('/billing', billingRouter);
  app.use(candidateRouter);
  app.get('/recruiter', requireAuth, (_req, res) => res.json({ ok: true }));
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const httpFetch = globalThis.fetch;
  let sent;
  let deliveryFails = false;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'https://api.resend.com/emails');
    sent = JSON.parse(init.body);
    assert.deepEqual(sent.to, ['sam@example.org']);
    return deliveryFails
      ? Response.json({ message: 'own email address (mailowner@example.org)' }, { status: 403 })
      : Response.json({ id: 'test' });
  });
  const call = (url, token, body, method) =>
    httpFetch(`http://127.0.0.1:${server.address().port}${url}`, {
      method: method || (body ? 'PUT' : 'GET'),
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  const login = await call('/sign-in', null, { email: 'Sam@example.org' }, 'POST');
  assert.equal(login.status, 200);
  assert.deepEqual(await login.json(), { sent: true });
  const link = new URL(sent.html.match(/href="([^"]+)"/)[1]);
  assert.equal(link.origin + link.pathname, 'https://roundone.test/portal/profile');
  const session = new URLSearchParams(link.hash.slice(1)).get('session');
  delete process.env.PUBLIC_APP_URL;
  delete process.env.APP_URL;
  Object.assign(process.env, { VERCEL_ENV: 'preview', VERCEL_URL: 'flexhire-test.vercel.app' });
  assert.equal((await call('/sign-in', null, { email: 'sam@example.org' }, 'POST')).status, 200);
  assert.ok(sent.html.includes('https://flexhire-test.vercel.app/portal/profile#session='));
  Object.assign(process.env, {
    PREVIEW_LOGIN_RECIPIENTS: 'candidate+demo@example.org',
    PREVIEW_LOGIN_GMAIL_USER: 'sender@gmail.com',
    PREVIEW_LOGIN_GMAIL_PASS: 'test only mail mock',
  });
  const messages = [];
  t.mock.method(nodemailer, 'createTransport', () => ({
    sendMail: async (mail) => {
      messages.push(mail);
      return { messageId: 'test' };
    },
  }));
  const previewSignIn = (email) => call('/sign-in', null, { email }, 'POST');
  assert.equal((await previewSignIn('unlisted@example.org')).status, 200);
  assert.equal(messages.length, 0);
  const candidateEmail = 'candidate+demo@example.org';
  assert.deepEqual(await (await previewSignIn(candidateEmail)).json(), { sent: true });
  assert.equal(messages.length, 1);
  assert.equal(messages[0].to, candidateEmail);
  const previewLink = new URL(messages[0].html.match(/href="([^"]+)"/)[1]);
  assert.equal(previewLink.origin, 'https://flexhire-test.vercel.app');
  assert.equal(previewLink.search, '');
  const previewToken = new URLSearchParams(previewLink.hash.slice(1)).get('session');
  assert.equal((await call('/profile', previewToken)).status, 200);
  assert.equal((await call('/profile', issueCandidateSession(candidateEmail, '-1s'))).status, 401);
  assert.equal((await call('/recruiter', previewToken)).status, 401);
  delete process.env.PREVIEW_LOGIN_GMAIL_USER;
  delete process.env.PREVIEW_LOGIN_GMAIL_PASS;
  delete process.env.PREVIEW_LOGIN_RECIPIENTS;
  delete process.env.VERCEL_ENV;
  delete process.env.VERCEL_URL;
  process.env.PUBLIC_APP_URL = 'https://roundone.test';
  assert.equal((await call('/recruiter', session)).status, 401);
  assert.equal(
    (await call('/profile', signToken({ email: 'sam@example.org', org_id: 'org-a' }))).status,
    401,
  );
  const before = await (await call('/profile', session)).json();
  assert.equal(before.profile.name, 'Sam');
  assert.deepEqual(before.interviews[0].scorecard, { score: 65, questions: [] });
  assert.equal(JSON.stringify(before).includes('"internal"'), false);
  assert.equal(before.interviews[0].ai_score, null);
  assert.equal(before.interviews[0].outcome, null);
  assert.equal(JSON.stringify(before).includes('PRIVATE NOTE'), false);
  assert.equal(
    (await (await call('/profile', issueCandidateSession('other@example.org'))).json()).interviews
      .length,
    0,
  );

  // Exercise checkout and report authorization with real verified test memberships.
  const { ready, subject } = await load('privacy/store.js');
  await ready();
  function member(org_id) {
    const id = 'member-' + org_id;
    const email = id + '@example.test';
    db.prepare(
      "INSERT INTO users(id,org_id,email,password_hash,role,org_role,is_verified,approval_status) VALUES(?,?,?,'unused','recruiter','owner',1,'approved')",
    ).run(id, org_id, email);
    db.prepare(
      "INSERT INTO flexhire_age(subject,state,scope,updated) VALUES(?,'adult','workspace',?)",
    ).run(subject('workspace', id), Date.now());
    return signToken({ id, email, org_id, role: 'recruiter' });
  }
  const owner = member('org-a');
  const catalog = await (await call('/billing/pricing')).json();
  assert.deepEqual(
    catalog.subscriptionPlans.map((p) => p.label),
    ['Plus', 'Pro'],
  );
  for (const plan of catalog.subscriptionPlans) {
    const selection = { type: 'subscription', planId: plan.id };
    const quote = await (await call('/billing/quote', null, selection, 'POST')).json();
    assert.equal(quote.totalInr, plan.totalInr);
    const orderResponse = await call(
      '/billing/order',
      owner,
      { ...selection, gateway: 'demo', expectedAmountInr: plan.totalInr },
      'POST',
    );
    assert.equal(orderResponse.status, 200);
    const { orderId } = await orderResponse.json();
    const order = db.prepare('SELECT plan_id,status FROM billing_orders WHERE id = ?').get(orderId);
    assert.equal(order.plan_id, plan.id);
    assert.equal(order.status, 'pending');
  }
  const wrongOrg = member('org-b');
  const review = {
    outcome: 'rejected',
    feedback: 'Practice joining tables with duplicate keys.',
    includeScore: false,
  };
  assert.equal((await call('/reviews/iv', wrongOrg, review)).status, 404);
  assert.equal((await call('/reviews/iv', owner, { ...review, feedback: ' ' })).status, 400);
  assert.equal((await call('/reviews/iv', owner, review)).status, 200);
  const released = (await (await call('/profile', session)).json()).interviews[0];
  assert.equal(released.feedback, review.feedback);
  assert.equal(released.outcome, 'rejected');
  assert.equal(released.ai_score, null);
  assert.equal((await call('/reviews/iv', owner, { ...review, includeScore: true })).status, 200);
  assert.equal((await (await call('/profile', session)).json()).interviews[0].ai_score, 65);

  db.prepare("UPDATE candidates SET deleted_at = CURRENT_TIMESTAMP WHERE id = 'person'").run();
  assert.equal((await (await call('/profile', session)).json()).interviews.length, 0);
  deliveryFails = true;
  const rejected = await call('/sign-in', null, { email: 'sam@example.org' }, 'POST');
  assert.equal(rejected.status, 503);
  assert.doesNotMatch(await rejected.text(), /example.org|resend|session=/);
  const { getServerEvents } = await load('services/platform/serverMonitorService.js');
  const [event] = getServerEvents(1);
  assert.equal(event.source, 'candidate.signin');
  assert.deepEqual(JSON.parse(event.details), { code: 'resend_delivery_failed', status: 403 });
});
