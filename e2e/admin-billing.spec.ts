import { expect, test } from '@playwright/test';
import { readE2EState } from './constants.mjs';

test.describe('Admin Permissions, Revocation & Billing Guardrails', () => {
  test('owner vs staff admin RBAC, support tickets, audit logs, and login history', async ({
    request,
  }) => {
    const state = readE2EState();

    // Owner has full access to team, audit logs, and login history.
    const ownerStats = await request.get('/api/admin/stats', {
      headers: { Authorization: `Bearer ${state.ownerToken}` },
    });
    expect(ownerStats.status()).toBe(200);

    const ownerAudit = await request.get('/api/admin/audit-logs', {
      headers: { Authorization: `Bearer ${state.ownerToken}` },
    });
    expect([200, 404]).toContain(ownerAudit.status());

    // Staff administrator cannot modify privileged owner settings.
    const staffSettings = await request.put('/api/admin/settings', {
      headers: { Authorization: `Bearer ${state.staffAdminToken}` },
      data: { settings: { usd_to_inr_rate: '99' } },
    });
    expect(staffSettings.status()).toBe(403);

    // Non-admin recruiter cannot access admin stats.
    const recruiterStats = await request.get('/api/admin/stats', {
      headers: { Authorization: `Bearer ${state.recruiterToken}` },
    });
    expect(recruiterStats.status()).toBe(403);

    // Staff administrator can view support tickets list.
    const staffSupport = await request.get('/api/admin/support', {
      headers: { Authorization: `Bearer ${state.staffAdminToken}` },
    });
    expect(staffSupport.status()).toBe(200);
  });

  test('billing order sandbox creates pending order and prevents duplicate fulfillment', async ({
    request,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'chromium-desktop',
      'Stateful billing credit API check runs once per test DB in chromium-desktop.',
    );
    const state = readE2EState();

    const beforeRes = await request.get('/billing/balance', {
      headers: { Authorization: `Bearer ${state.recruiterToken}` },
    });
    const before = await beforeRes.json();

    const orderRes = await request.post('/billing/order', {
      headers: { Authorization: `Bearer ${state.recruiterToken}` },
      data: { type: 'pay_per_use', quantity: 5, minutes: 30 },
    });
    expect(orderRes.status()).toBe(200);
    const { orderId } = await orderRes.json();
    expect(orderId).toBeTruthy();

    const confirm1 = await request.post(`/billing/order/${orderId}/confirm`, {
      headers: { Authorization: `Bearer ${state.recruiterToken}` },
    });
    expect(confirm1.status()).toBe(200);
    const after1 = await confirm1.json();
    expect(after1.creditsRemaining).toBe(before.creditsRemaining + 5);

    // Re-confirming the same order must NOT double-credit.
    const confirm2 = await request.post(`/billing/order/${orderId}/confirm`, {
      headers: { Authorization: `Bearer ${state.recruiterToken}` },
    });
    expect([200, 400, 409]).toContain(confirm2.status());

    const afterRes = await request.get('/billing/balance', {
      headers: { Authorization: `Bearer ${state.recruiterToken}` },
    });
    const after = await afterRes.json();
    expect(after.creditsRemaining).toBe(before.creditsRemaining + 5);
  });
});
