// Core journeys beyond @smoke (TEST_STRATEGY §6.9): Hebrew RTL, Match It, the adult gate.
// They run in VF-14 (chromium-desktop and phone-360).
import { he } from '../../src/i18n/messages/he.ts';
import { expect, test } from './fixtures.ts';

const level = (mastered: boolean) => ({
  unlocked: true,
  bestStars: mastered ? 2 : 0,
  mastered,
  lessonDone: false,
  sessionsCompleted: mastered ? 1 : 0,
});

/** Band B with Level 1 mastered: games open, Level 2 unlocked. */
const playedState = JSON.stringify({
  schemaVersion: 1,
  settings: {
    band: 'B',
    language: 'en',
    themeOverride: null,
    narrationAutoplayOverride: null,
    soundEffects: false,
    mascotOverride: null,
    minuteRingOverride: null,
  },
  progress: { L0: level(false), L1: level(true), L2: level(false) },
  games: {},
  tutor: { skills: {}, mistakeTotals: {} },
});

test.describe('Hebrew', () => {
  test.use({ locale: 'he-IL' });

  test('starts right-to-left in Hebrew, with the clock kept left-to-right', async ({
    app,
    page,
  }) => {
    await app.open();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await page.getByRole('button', { name: '7–9' }).click();
    await page.getByRole('button', { name: he['home.explore'].normalize('NFC') }).click();
    const clock = page.locator('svg[data-time]').first();
    await expect(clock).toBeVisible();
    expect(await clock.evaluate((el) => getComputedStyle(el).direction)).toBe('ltr');
  });
});

test.describe('With progress', () => {
  test.use({ initialStorage: { 'awl.state': playedState } });

  test('Match It: matching every pair ends the round with a sticker', async ({ app, page }) => {
    await app.open({ seed: 4 });
    await page.getByRole('button', { name: 'Games' }).click();
    await page.getByRole('button', { name: 'Let’s play' }).first().click();
    const cards = page.locator('[data-card]');
    await expect(cards.first()).toBeVisible();
    const pairs = new Set(
      await cards.evaluateAll((els) => els.map((e) => e.getAttribute('data-pair'))),
    );
    for (const pair of pairs) {
      const both = page.locator(`[data-pair="${pair}"]`);
      await both.nth(0).click();
      await both.nth(1).click();
    }
    await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible();
    await expect(page.getByText(/on the first try/u)).toBeVisible();
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByLabel('Stickers: 1')).toBeVisible();
  });

  test('the adult area opens only with the right answer', async ({ app, page }) => {
    await app.open();
    await page.getByRole('button', { name: 'Grown-ups' }).click();
    const label = (await page.locator('label[for="gate-answer"]').textContent()) ?? '';
    const [a, b] = (label.match(/\d+/gu) ?? []).map(Number);
    const answer = page.getByLabel(/For grown-ups/u);
    await answer.fill(String((a ?? 0) * (b ?? 0) + 1));
    await page.getByRole('button', { name: 'Enter' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await answer.fill(String((a ?? 0) * (b ?? 0)));
    await page.getByRole('button', { name: 'Enter' }).click();
    await expect(page.locator('[data-skill]')).toHaveCount(11);
    await expect(page.getByText('Practice sessions on level 1: 1')).toBeVisible();
  });
});
