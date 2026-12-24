import { expect, test } from '@playwright/test';

async function assertNoHorizontalOverflow(page) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `Horizontal overflow: ${scrollWidth} > ${innerWidth}`).toBeLessThanOrEqual(
    innerWidth,
  );
}

test.describe('Public Website Journeys', () => {
  test('homepage loads, video plays twice and stops, no overflow or blocking animations', async ({
    page,
  }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Verify primary hero CTA is clickable and not blocked by animations.
    const heroCta = page.getByRole('button', { name: /Start free trial/i }).first();
    await expect(heroCta).toBeVisible();
    await expect(heroCta).toBeEnabled();

    // Verify hero film video replays once on first 'ended' event and stops after second.
    const video = page.locator('section.fh-film video');
    if ((await video.count()) > 0) {
      const replayState = await video.evaluate(async (el) => {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduced) return { skipped: true };
        let playCalls = 0;
        const origPlay = el.play.bind(el);
        el.play = () => {
          playCalls += 1;
          return Promise.resolve();
        };
        const reactPropsKey = Object.keys(el).find((k) => k.startsWith('__reactProps'));
        if (reactPropsKey && typeof el[reactPropsKey]?.onEnded === 'function') {
          el[reactPropsKey].onEnded({ currentTarget: el, target: el });
          const afterFirst = playCalls;
          el[reactPropsKey].onEnded({ currentTarget: el, target: el });
          const afterSecond = playCalls;
          el.play = origPlay;
          return { skipped: false, afterFirst, afterSecond };
        }
        el.dispatchEvent(new Event('ended'));
        const afterFirst = playCalls;
        el.dispatchEvent(new Event('ended'));
        const afterSecond = playCalls;
        el.play = origPlay;
        return { skipped: false, afterFirst, afterSecond };
      });
      if (!replayState.skipped) {
        expect(replayState.afterFirst).toBe(1);
        expect(replayState.afterSecond).toBe(1);
      }
    }

    expect(errors).toEqual([]);
  });

  test('pricing stepper updates totals and legal/navigation routes work', async ({ page }) => {
    await page.goto('/pricing');
    await expect(page.getByRole('heading', { name: /pricing/i }).first()).toBeVisible();
    await assertNoHorizontalOverflow(page);

    const increaseBtn = page.getByRole('button', { name: 'Increase quantity' });
    await increaseBtn.click();
    await expect(page.getByLabel('Interview quantity')).toHaveValue('2');
    await expect(page.getByRole('button', { name: 'Buy 2 interviews' })).toBeVisible();

    // Privacy & Terms links resolve cleanly without crashing.
    await page.goto('/privacy');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.goto('/terms');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });

  test('sign-in and sign-up navigation renders accessible auth screens', async ({ page }) => {
    await page.goto('/signin');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.goto('/signup');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });
});
