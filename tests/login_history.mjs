import assert from 'node:assert/strict';

// Called by the security suite with its isolated server and in-memory accounts.
export async function testLoginHistory({ call, db, email, token }) {
  const { deviceInfo, recordLogin } =
    await import('../backend/src/services/security/loginHistory.js');
  const { signToken } = await import('../backend/src/auth/auth.js');
  const { teamRows } = await import('../backend/src/admin/adminTeam.js');
  async function fixtureSession(user) {
    const challenge = 'history-' + user.id;
    const session = 'test-' + user.id;
    await teamRows(
      'INSERT INTO admin_access(id,email,admin_id,permission,attempts,expires,session_id) VALUES(?,?,?,?,0,?,?) RETURNING id',
      [challenge, user.email, user.id, user.id, Date.now() + 60000, session],
    );
    return signToken(
      {
        ...user,
        role: 'superadmin',
        type: 'admin_session',
        challenge,
        session,
        accessCodeVerified: true,
      },
      '1m',
    );
  }
  const { issueCandidateSession } = await import('../backend/src/candidate/candidateSession.js');
  const android =
    'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36';
  for (const [ua, device, os, browser] of [
    [android, 'Phone', 'Android', 'Chrome'],
    [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) Version/17 Mobile Safari/604.1',
      'Phone',
      'iOS',
      'Safari',
    ],
    [
      'Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X) CriOS/111 Mobile Safari/604.1',
      'Tablet',
      'iPadOS',
      'Chrome',
    ],
    [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/119.0 Safari/537.36 Edg/119.0',
      'Computer',
      'Windows',
      'Edge',
    ],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Firefox/103', 'Computer', 'macOS', 'Firefox'],
    ['', 'Unknown', 'Unknown', 'Unknown'],
  ])
    assert.deepEqual(deviceInfo(ua), { device, os, browser });
  const url = '/api/admin/login-history';
  const tree = '/api/admin/project-tree';
  await call(tree, 401);
  await call(tree, 403, null, token);
  await call(url, 401);
  await call(url, 403, null, token);
  const user = db.prepare('SELECT id,email,full_name FROM users WHERE email=?').get(email);
  const previous = process.env.ADMIN_EMAIL;
  const makeAdmin = (id) => {
    const admin = { id, email: id + '@example.test', full_name: 'Admin ' + id };
    db.prepare(
      "INSERT INTO users(id,org_id,email,full_name,password_hash,role,is_verified,approval_status) VALUES(?, 'org_platform_admins', ?, ?, 'fixture', 'superadmin',1,'approved')",
    ).run(id, admin.email, admin.full_name);
    return admin;
  };
  const account = makeAdmin('owner');
  process.env.ADMIN_EMAIL = account.email;
  try {
    const owner = await fixtureSession(account);
    for (const permission of ['administrator', 'developer']) {
      const admin = makeAdmin(permission);
      db.prepare('INSERT INTO admin_team(email,permission) VALUES(?,?)').run(
        admin.email,
        permission,
      );
      const session = await fixtureSession(admin);
      await call('/api/admin/auth/me', 200, null, session);
      const memberPlan = await call(tree, 200, null, session);
      assert.ok(memberPlan.total >= 160);
      assert.ok(memberPlan.current.Piyush);
      const { allowed } = await import('../backend/src/admin/adminAccess.js');
      for (const method of ['PATCH', 'POST', 'DELETE', 'PUT'])
        assert.equal(allowed(permission, '/project-tree', method), false);
      await call(url, 403, null, session);
      await call('/api/admin/auth/logout', 200, {}, session);
      await call(tree, 403, null, session);
    }
    const plan = await call(tree, 200, null, owner);
    assert.ok(plan.total >= 160);
    const { execFileSync } = await import('node:child_process');
    const cli = JSON.parse(
      execFileSync(process.execPath, ['scripts/project-tree.mjs', 'json'], { encoding: 'utf8' }),
    );
    assert.deepEqual(plan, cli);
    assert.equal(plan.total, plan.groups.flatMap((g) => g.tasks).length);
    const read = () => call(url, 200, null, owner);
    const first = await read();
    assert.equal(first.entries.length, 1, 'Only successful verification counts');
    assert.equal(first.entries[0].email, email);
    assert.equal(first.entries[0].full_name, 'Sample');
    assert.ok(Number.isFinite(Date.parse(first.entries[0].logged_at)));
    assert.equal('event_key' in first.entries[0], false);
    await call(url + '?before=invalid', 400, null, owner);
    const profile = issueCandidateSession('candidate@example.test');
    for (let i = 0; i < 2; i++) await call('/api/candidate/profile', 200, null, profile);
    const group = await read();
    assert.equal(group.entries[0].portal, 'Candidate');
    assert.equal(group.entries.length, 2, 'No duplicates on refresh');
    const req = { headers: { 'user-agent': android } };
    await Promise.all([1, 2].map(() => recordLogin(req, user, 'Recruiter', 'same-session')));
    assert.equal((await read()).entries.length, 3);
    for (let i = 0; i < 24; i++) await recordLogin(req, user, 'Recruiter');
    const page = await read();
    assert.equal(page.entries.length, 25);
    assert.equal(page.entries[0].device, 'Phone');
    assert.ok(!JSON.stringify(page).includes(android));
    const end = await call(url + '?before=' + page.next, 200, null, owner);
    assert.equal(end.entries.length, 2);
    assert.equal(end.next, null);
    assert.equal(end.entries.at(-1).id, first.entries[0].id);
    await call('/api/admin/auth/logout', 200, {}, owner);
    await call(tree, 403, null, owner);
    await call(url, 403, null, owner);
    console.log('PASS login history, role checks, revoked sessions, refresh and pagination');
  } finally {
    if (previous === undefined) delete process.env.ADMIN_EMAIL;
    else process.env.ADMIN_EMAIL = previous;
  }
}
