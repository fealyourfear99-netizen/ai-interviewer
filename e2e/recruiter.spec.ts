import { expect, test } from '@playwright/test';
import { readE2EState } from './constants.mjs';

test.describe('Recruiter & Billing Journeys', () => {
  test('recruiter workspace persists company settings, views interviews/results, CSV export and billing', async ({
    page,
    request,
  }) => {
    const state = readE2EState();

    // Register an opaque workspace device handle (sets httpOnly cookie on browser context).
    const devRes = await page.request.post('/api/devices', {
      headers: {
        'X-FlexHire-Device': '1',
        Authorization: `Bearer ${state.recruiterToken}`,
        'Content-Type': 'application/json',
      },
      data: { scope: 'workspace', remember: true },
    });
    expect(devRes.status()).toBe(200);
    const { handle } = await devRes.json();

    // Inject verified opaque workspace session handle before navigation.
    await page.addInitScript((sessionHandle) => {
      localStorage.setItem('roundone_auth_token', sessionHandle);
    }, handle);

    await page.goto('/app');
    await expect(page.getByRole('heading', { name: /Hiring overview/i })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(overflow).toBe(true);

    // Company details edit + reload persistence check via API (same endpoint used by Settings UI).
    const updatedName = 'Acme E2E Labs Updated';
    const saveRes = await request.post('/auth/company-profile', {
      headers: { Authorization: `Bearer ${state.recruiterToken}` },
      data: {
        companyName: updatedName,
        industry: 'Developer Tools',
        country: 'India',
      },
    });
    expect(saveRes.status()).toBe(200);

    const meAfter = await request.get('/auth/me', {
      headers: { Authorization: `Bearer ${state.recruiterToken}` },
    });
    expect(meAfter.status()).toBe(200);
    const meJson = await meAfter.json();
    expect(meJson.org.name).toBe(updatedName);

    // Navigate through core workspace screens.
    await page.goto('/app/templates');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await page.goto('/app/interviews');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await page.goto(`/app/interviews/${state.jobId}/results`);
    await expect(page.getByText(/Maya Finalist/i).first()).toBeVisible();

    // Verify CSV export endpoint works cleanly for the recruiter's org.
    const csvRes = await request.get(`/jobs/${state.jobId}/export.csv`, {
      headers: { Authorization: `Bearer ${state.recruiterToken}` },
    });
    expect(csvRes.status()).toBe(200);
    expect(csvRes.headers()['content-type'] || '').toContain('text/csv');
    expect(await csvRes.text()).toContain('Maya Finalist');

    // Verify Billing balance reflects free trial credits (at least 10 before/after sandbox order).
    const balRes = await request.get('/billing/balance', {
      headers: { Authorization: `Bearer ${state.recruiterToken}` },
    });
    expect(balRes.status()).toBe(200);
    const bal = await balRes.json();
    expect(bal.creditsRemaining).toBeGreaterThanOrEqual(10);

    await page.goto('/app/billing');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await page.goto('/app/profile');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });
});
