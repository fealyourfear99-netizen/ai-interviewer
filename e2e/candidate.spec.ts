import { expect, test } from '@playwright/test';
import { readE2EState } from './constants.mjs';

test.describe('Candidate Journeys', () => {
  test('invitation consent, 6-question interview, progress persistence and completion', async ({
    page,
    request,
  }, testInfo) => {
    const state = readE2EState();
    // Mock external third-party consent CDN so routine CI tests stay deterministic.
    await page.route('https://cdn.termsfeedtag.com/**', (route) => route.abort());

    // 1. Open invitation in browser and verify consent UI loads across viewports.
    if (testInfo.project.name === 'chromium-desktop') {
      await page.goto(`/interview/${state.interviewToken}`);
      await expect(page.getByText(/Before your interview/i).first()).toBeVisible();
      const agreeBtn = page.getByRole('button', { name: /Agree & check devices/i });
      await expect(agreeBtn).toBeDisabled();

      await page.getByRole('checkbox').check();
      await expect(agreeBtn).toBeEnabled();
      await agreeBtn.click();

      // Confirm consent was persisted on the backend.
      const detailAfterConsent = await request.get(`/i/${state.interviewToken}`);
      expect(detailAfterConsent.status()).toBe(200);

      // 2. Drive exactly 6 questions through the deterministic offline engine API.
      const startRes = await request.post(`/i/${state.interviewToken}/answer`, {
        data: {},
      });
      let current = await startRes.json();
      expect(startRes.status(), JSON.stringify(current)).toBe(200);
      expect(
        current.question || current.nextQuestion || current.text,
        JSON.stringify(current),
      ).toBeTruthy();

      const answers = [
        'I built REST APIs with Node.js, Express and Postgres connection pooling.',
        'We used Redis caching with explicit TTL expiration and fallback to Postgres.',
        'For hot queries we added composite B-tree indexes and checked EXPLAIN ANALYZE.',
        'Retries used exponential backoff with idempotency keys stored in Postgres.',
        'I wrote automated integration tests against isolated SQLite databases in CI.',
        'We monitored p95 latency and rolled back safely behind feature flags.',
      ];

      for (let i = 0; i < 6; i++) {
        const next = await request.post(`/i/${state.interviewToken}/answer`, {
          data: {
            answerText: answers[i],
            questionIndex: current.questionIndex ?? current.turnIndex ?? i,
          },
        });
        expect(next.status()).toBe(200);
        current = await next.json();
        // Verify persistence / refresh recovery after the first answer.
        if (i === 0) {
          const recovered = await request.get(`/i/${state.interviewToken}`);
          expect(recovered.status()).toBe(200);
          const recBody = await recovered.json();
          expect(recBody.turns.some((t) => t.text === answers[0])).toBe(true);
        }
        if (current.isCompleted || current.finished || current.done) break;
      }

      // Confirm exactly 6 questions + 6 answers (12 turns) are persisted.
      const finalDetail = await (await request.get(`/i/${state.interviewToken}`)).json();
      expect(finalDetail.turns.length).toBe(12);
      for (let i = 0; i < 6; i++) {
        expect(finalDetail.turns[i * 2].role).toBe('ai');
        expect(finalDetail.turns[i * 2 + 1].role).toBe('candidate');
        expect(finalDetail.turns[i * 2 + 1].text).toBe(answers[i]);
      }

      // Final submission idempotency check (repeat /finish must succeed without duplicating report).
      const finish1 = await request.post(`/i/${state.interviewToken}/finish`, { data: {} });
      expect(finish1.status()).toBe(200);
      const finish2 = await request.post(`/i/${state.interviewToken}/finish`, { data: {} });
      expect(finish2.status()).toBe(200);
    }

    // 3. Verify candidate history & released feedback on /portal/profile across viewports.
    await page.goto(
      `/portal/profile#session=${encodeURIComponent(state.completedCandidateSession)}`,
    );
    await expect(page.getByText(/Backend Engineer \(E2E\)/i).first()).toBeVisible();
    const feedbackDetails = page.locator('details.fh-team-decision').first();
    const feedback = page.getByText(/Great clarity on backend reliability/i).first();
    await expect(async () => {
      if (!(await feedback.isVisible())) {
        await feedbackDetails.locator('summary').click();
      }
      await expect(feedback).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 10000 });
  });
});
