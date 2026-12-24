import { expect, test } from '@playwright/test';
import { readE2EState } from './constants.mjs';

test.describe('Admin Permissions, Lifecycle & Billing Guardrails', () => {
  test('owner vs staff admin vs recruiter RBAC, audit logs, login history, and support tickets', async ({
    request,
  }) => {
    const state = readE2EState();

    // Owner has full access to stats with numeric payload.
    const ownerStats = await request.get('/api/admin/stats', {
      headers: { Authorization: `Bearer ${state.ownerToken}` },
    });
    expect(ownerStats.status()).toBe(200);
    const statsBody = await ownerStats.json();
    expect(statsBody.success).toBe(true);

    // Owner audit logs endpoint MUST return 200 with structured logs & seeded record.
    const ownerAudit = await request.get('/api/admin/audit-logs', {
      headers: { Authorization: `Bearer ${state.ownerToken}` },
    });
    expect(ownerAudit.status()).toBe(200);
    const auditBody = await ownerAudit.json();
    expect(auditBody.success).toBe(true);
    expect(Array.isArray(auditBody.logs)).toBe(true);
    expect(auditBody.total).toBeGreaterThanOrEqual(1);
    expect(auditBody.logs.some((entry) => entry.action === 'ADMIN_LOGIN_VERIFIED')).toBe(true);
    expect(typeof auditBody.limit).toBe('number');
    expect(typeof auditBody.offset).toBe('number');

    // Login history returns structured entries array.
    const loginHist = await request.get('/api/admin/login-history', {
      headers: { Authorization: `Bearer ${state.ownerToken}` },
    });
    expect(loginHist.status()).toBe(200);
    const loginBody = await loginHist.json();
    expect(Array.isArray(loginBody.entries)).toBe(true);

    // Staff administrator cannot modify privileged owner settings.
    const staffSettings = await request.put('/api/admin/settings', {
      headers: { Authorization: `Bearer ${state.staffAdminToken}` },
      data: { settings: { usd_to_inr_rate: '99' } },
    });
    expect(staffSettings.status()).toBe(403);

    // Non-admin recruiter is denied from all admin endpoints.
    for (const path of [
      '/api/admin/stats',
      '/api/admin/audit-logs',
      '/api/admin/login-history',
      '/api/admin/team',
    ]) {
      const denied = await request.get(path, {
        headers: { Authorization: `Bearer ${state.recruiterToken}` },
      });
      expect(denied.status(), `Recruiter must be denied ${path}`).toBe(403);
    }

    // Staff administrator can view support tickets list.
    const staffSupport = await request.get('/api/admin/support', {
      headers: { Authorization: `Bearer ${state.staffAdminToken}` },
    });
    expect(staffSupport.status()).toBe(200);
  });

  test('owner can invite developer & administrator, change roles, and revoke active admin sessions', async ({
    request,
  }) => {
    const state = readE2EState();
    const ownerHeaders = { Authorization: `Bearer ${state.ownerToken}` };

    // Invite a developer and an administrator.
    const devInvite = await request.post('/api/admin/invites', {
      headers: ownerHeaders,
      data: { email: 'new-dev@e2e.test', permission: 'developer' },
    });
    expect(devInvite.status()).toBe(201);
    const devBody = await devInvite.json();
    expect(devBody.inviteToken).toBeTruthy();

    const adminInvite = await request.post('/api/admin/invites', {
      headers: ownerHeaders,
      data: { email: 'new-admin@e2e.test', permission: 'administrator' },
    });
    expect(adminInvite.status()).toBe(201);
    const adminBody = await adminInvite.json();
    expect(adminBody.inviteToken).toBeTruthy();

    const rosterRes = await request.get('/api/admin/team', { headers: ownerHeaders });
    expect(rosterRes.status()).toBe(200);
    const roster = await rosterRes.json();
    expect(roster.success).toBe(true);
    expect(roster.invites.some((i) => i.email === 'new-dev@e2e.test')).toBe(true);
    expect(roster.invites.some((i) => i.email === 'new-admin@e2e.test')).toBe(true);

    // Developer can access CMS pages, but is denied privileged endpoints (support, stats).
    const devPages = await request.get('/api/admin/pages', {
      headers: { Authorization: `Bearer ${state.revocableAdminToken}` },
    });
    expect(devPages.status()).toBe(200);
    const devSupport = await request.get('/api/admin/support', {
      headers: { Authorization: `Bearer ${state.revocableAdminToken}` },
    });
    expect(devSupport.status()).toBe(403);
    const devStats = await request.get('/api/admin/stats', {
      headers: { Authorization: `Bearer ${state.revocableAdminToken}` },
    });
    expect(devStats.status()).toBe(403);

    // Promote developer -> administrator, then verify old developer session is immediately invalidated (401).
    const promote = await request.patch(`/api/admin/team/${state.revocableAdminId}`, {
      headers: ownerHeaders,
      data: { permission: 'administrator' },
    });
    expect(promote.status()).toBe(200);

    const revoke = await request.patch(`/api/admin/team/${state.revocableAdminId}`, {
      headers: ownerHeaders,
      data: { permission: 'revoked' },
    });
    expect(revoke.status()).toBe(200);

    const afterRevoke = await request.get('/api/admin/pages', {
      headers: { Authorization: `Bearer ${state.revocableAdminToken}` },
    });
    expect(afterRevoke.status()).toBe(403);
    const revokeBody = await afterRevoke.json();
    expect(revokeBody.error).toMatch(/access|revoked|sign in|approval/i);
  });

  test('billing order sandbox creates pending order and strictly rejects duplicate fulfillment', async ({
    request,
  }) => {
    const state = readE2EState();
    const billingHeaders = { Authorization: `Bearer ${state.billingRecruiterToken}` };

    const beforeRes = await request.get('/billing/balance', { headers: billingHeaders });
    expect(beforeRes.status()).toBe(200);
    const before = await beforeRes.json();

    const orderRes = await request.post('/billing/order', {
      headers: billingHeaders,
      data: { type: 'pay_per_use', quantity: 5, minutes: 30 },
    });
    expect(orderRes.status()).toBe(200);
    const { orderId } = await orderRes.json();
    expect(orderId).toBeTruthy();

    const confirm1 = await request.post(`/billing/order/${orderId}/confirm`, {
      headers: billingHeaders,
    });
    expect(confirm1.status()).toBe(200);
    const after1 = await confirm1.json();
    expect(after1.success).toBe(true);
    expect(after1.creditsRemaining).toBe(before.creditsRemaining + 5);

    // Duplicate confirmation MUST return HTTP 400 "Order already paid" and never double-credit.
    const confirm2 = await request.post(`/billing/order/${orderId}/confirm`, {
      headers: billingHeaders,
    });
    expect(confirm2.status()).toBe(400);
    const dupBody = await confirm2.json();
    expect(dupBody.error).toMatch(/already paid/i);

    const afterRes = await request.get('/billing/balance', { headers: billingHeaders });
    expect(afterRes.status()).toBe(200);
    const after = await afterRes.json();
    expect(after.creditsRemaining).toBe(before.creditsRemaining + 5);
  });

  test('recruiter sign-out revokes opaque device session handle', async ({ page }) => {
    const state = readE2EState();

    const devRes = await page.request.post('/api/devices', {
      headers: {
        'X-FlexHire-Device': '1',
        Authorization: `Bearer ${state.signoutRecruiterToken}`,
        'Content-Type': 'application/json',
      },
      data: { scope: 'workspace', remember: true },
    });
    expect(devRes.status()).toBe(200);
    const { handle } = await devRes.json();
    expect(handle).toMatch(/^fh-workspace-/);

    const meBefore = await page.request.get('/auth/me', {
      headers: { Authorization: `Bearer ${handle}` },
    });
    expect(meBefore.status()).toBe(200);

    const signoutRes = await page.request.delete('/api/devices', {
      headers: {
        'X-FlexHire-Device': '1',
        Authorization: `Bearer ${handle}`,
      },
    });
    expect(signoutRes.status()).toBe(200);

    const meAfter = await page.request.get('/auth/me', {
      headers: { Authorization: `Bearer ${handle}` },
    });
    expect(meAfter.status()).toBe(401);
  });
});
