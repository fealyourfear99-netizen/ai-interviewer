import { expect, test } from '@playwright/test';
import { readE2EState } from './constants.mjs';

async function openAdminSession(page, adminToken, user) {
  await page.route('https://cdn.termsfeedtag.com/**', (route) => route.abort());
  const devRes = await page.request.post('/api/devices', {
    headers: {
      'X-FlexHire-Device': '1',
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    data: { scope: 'admin', remember: false },
  });
  expect(devRes.status()).toBe(200);
  const { handle } = await devRes.json();
  expect(handle).toMatch(/^fh-admin-/);

  await page.addInitScript(
    ({ sessionHandle, adminUser }) => {
      localStorage.setItem('roundone_admin_token', sessionHandle);
      localStorage.setItem('roundone_admin_user', JSON.stringify(adminUser));
    },
    { sessionHandle: handle, adminUser: user },
  );
  return handle;
}

async function openSectionNavIfCollapsed(page) {
  const menuBtn = page.getByRole('button', { name: 'Open menu' });
  if ((await menuBtn.count()) > 0 && (await menuBtn.first().isVisible())) {
    await menuBtn.first().click();
  }
}

function navItem(page, label: string) {
  return page
    .getByRole('tab', { name: label, exact: true })
    .or(page.getByRole('menuitem', { name: label, exact: true }));
}

async function assertNoOverflow(page) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `Horizontal overflow: ${scrollWidth} > ${innerWidth}`).toBeLessThanOrEqual(
    innerWidth,
  );
}

test.describe('Admin UI Authentication & Strict Role Dashboards', () => {
  test('unauthenticated sign-in portal renders login form without dashboard controls', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.route('https://cdn.termsfeedtag.com/**', (route) => route.abort());

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Admin sign in', level: 1 })).toBeVisible();
    await expect(page.getByLabel('Admin full name')).toBeVisible();
    await expect(page.getByLabel('Admin ID')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Email my sign-in code' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Team', exact: true })).toHaveCount(0);
    await assertNoOverflow(page);
    expect(errors).toEqual([]);
  });

  test('authenticated owner dashboard exposes full navigation, persists across refresh, and calls authorized APIs', async ({
    page,
  }) => {
    const state = readE2EState();
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    const handle = await openAdminSession(page, state.ownerToken, {
      id: 'usr_e2e_owner',
      email: 'e2e-owner@platform.internal',
      full_name: 'E2E Owner',
      role: 'superadmin',
      permission: 'owner',
    });

    const authCheck = await page.request.get('/api/admin/stats', {
      headers: { Authorization: `Bearer ${handle}` },
    });
    expect(authCheck.status()).toBe(200);

    await page.goto('/admin');
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    await expect(page.getByLabel('Admin ID')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Recent admin activity' })).toBeVisible();
    await openSectionNavIfCollapsed(page);

    for (const label of [
      'Overview',
      'Team',
      'Accounts',
      'Login history',
      'Billing',
      'Content',
      'Support',
      'Incidents',
      'System',
    ]) {
      await expect(navItem(page, label).first()).toBeVisible();
    }
    await assertNoOverflow(page);

    // Verify refresh preserves the authenticated owner session.
    await page.reload();
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Recent admin activity' })).toBeVisible();
    await openSectionNavIfCollapsed(page);
    await expect(navItem(page, 'Team').first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('authenticated administrator dashboard exposes only allowed controls and hides owner tabs', async ({
    page,
  }) => {
    const state = readE2EState();
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    const handle = await openAdminSession(page, state.staffAdminToken, {
      id: 'usr_e2e_admin',
      email: 'admin@e2e.test',
      full_name: 'E2E Staff Admin',
      role: 'superadmin',
      permission: 'administrator',
    });

    const supportCheck = await page.request.get('/api/admin/support', {
      headers: { Authorization: `Bearer ${handle}` },
    });
    expect(supportCheck.status()).toBe(200);

    await page.goto('/admin');
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    await expect(page.getByLabel('Admin ID')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Content library' })).toBeVisible();
    await openSectionNavIfCollapsed(page);

    for (const allowed of ['Accounts', 'Billing', 'Content', 'Support']) {
      await expect(navItem(page, allowed).first()).toBeVisible();
    }
    for (const forbidden of ['Team', 'Login history', 'Incidents', 'System', 'Overview']) {
      await expect(navItem(page, forbidden)).toHaveCount(0);
    }
    await assertNoOverflow(page);

    await page.reload();
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    await openSectionNavIfCollapsed(page);
    await expect(navItem(page, 'Support').first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('authenticated developer dashboard exposes only Content tab and hides privileged controls', async ({
    page,
  }) => {
    const state = readE2EState();
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    const handle = await openAdminSession(page, state.developerAdminToken, {
      id: 'usr_e2e_developer',
      email: 'developer@e2e.test',
      full_name: 'E2E Developer',
      role: 'superadmin',
      permission: 'developer',
    });

    const pagesCheck = await page.request.get('/api/admin/pages', {
      headers: { Authorization: `Bearer ${handle}` },
    });
    expect(pagesCheck.status()).toBe(200);

    await page.goto('/admin');
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    await expect(page.getByLabel('Admin ID')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Content library' })).toBeVisible();
    await openSectionNavIfCollapsed(page);
    await expect(navItem(page, 'Content').first()).toBeVisible();

    for (const forbidden of [
      'Overview',
      'Team',
      'Accounts',
      'Login history',
      'Billing',
      'Support',
      'Incidents',
      'System',
    ]) {
      await expect(navItem(page, forbidden)).toHaveCount(0);
    }
    await assertNoOverflow(page);

    await page.reload();
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    await openSectionNavIfCollapsed(page);
    await expect(navItem(page, 'Content').first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('revoked admin device handle loses dashboard access and returns to sign-in', async ({
    page,
  }) => {
    const state = readE2EState();
    const handle = await openAdminSession(page, state.developerAdminToken, {
      id: 'usr_e2e_developer',
      email: 'developer@e2e.test',
      full_name: 'E2E Developer',
      role: 'superadmin',
      permission: 'developer',
    });

    const revokeRes = await page.request.delete('/api/devices', {
      headers: { 'X-FlexHire-Device': '1', Authorization: `Bearer ${handle}` },
    });
    expect(revokeRes.status()).toBe(200);

    const denied = await page.request.get('/api/admin/pages', {
      headers: { Authorization: `Bearer ${handle}` },
    });
    expect(denied.status()).toBe(401);

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Admin sign in', level: 1 })).toBeVisible();
    await expect(page.getByLabel('Admin ID')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
  });
});
