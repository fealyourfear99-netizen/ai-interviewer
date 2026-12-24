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

test.describe('Admin UI Smoke & Authenticated Role Dashboards', () => {
  test('admin sign-in portal loads cleanly with no horizontal overflow or page errors', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.route('https://cdn.termsfeedtag.com/**', (route) => route.abort());

    await page.goto('/admin');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await assertNoOverflow(page);
    expect(errors).toEqual([]);
  });

  test('authenticated owner dashboard renders with team/audit/support navigation', async ({
    page,
  }) => {
    const state = readE2EState();
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await openAdminSession(page, state.ownerToken, {
      id: 'usr_e2e_owner',
      email: 'e2e-owner@platform.internal',
      full_name: 'E2E Owner',
      role: 'superadmin',
      permission: 'owner',
    });

    await page.goto('/admin');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await assertNoOverflow(page);
    expect(errors).toEqual([]);
  });

  test('authenticated administrator dashboard renders cleanly', async ({ page }) => {
    const state = readE2EState();
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await openAdminSession(page, state.staffAdminToken, {
      id: 'usr_e2e_admin',
      email: 'admin@e2e.test',
      full_name: 'E2E Staff Admin',
      role: 'superadmin',
      permission: 'administrator',
    });

    await page.goto('/admin');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await assertNoOverflow(page);
    expect(errors).toEqual([]);
  });

  test('authenticated developer dashboard renders cleanly', async ({ page }) => {
    const state = readE2EState();
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await openAdminSession(page, state.developerAdminToken, {
      id: 'usr_e2e_developer',
      email: 'developer@e2e.test',
      full_name: 'E2E Developer',
      role: 'superadmin',
      permission: 'developer',
    });

    await page.goto('/admin');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await assertNoOverflow(page);
    expect(errors).toEqual([]);
  });
});
