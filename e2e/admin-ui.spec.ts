import { expect, test } from '@playwright/test';

test.describe('Admin UI Smoke & Layout', () => {
  test('admin sign-in portal loads cleanly with no horizontal overflow or page errors', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.route('https://cdn.termsfeedtag.com/**', (route) => route.abort());

    await page.goto('/admin');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const { scrollWidth, innerWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(scrollWidth, `Horizontal overflow: ${scrollWidth} > ${innerWidth}`).toBeLessThanOrEqual(
      innerWidth,
    );
    expect(errors).toEqual([]);
  });
});
