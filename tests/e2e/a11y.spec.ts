// VF-15: axe on every screen x HE/EN x Playful/Clean (AC-100 family; TASK-265, TASK-283).
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { en } from '../../src/i18n/messages/en.ts';
import { he } from '../../src/i18n/messages/he.ts';
import { expect, test } from './fixtures.ts';

type Lang = 'en' | 'he';
type Theme = 'playful' | 'clean';

const label = (lang: Lang, key: keyof typeof en) =>
  (lang === 'he' ? he[key] : en[key]).normalize('NFC');

function state(lang: Lang, theme: Theme, band: 'B' | 'C' | null) {
  const lp = (mastered: boolean) => ({
    unlocked: true,
    bestStars: mastered ? 2 : 0,
    mastered,
    lessonDone: mastered,
    sessionsCompleted: mastered ? 1 : 0,
  });
  return JSON.stringify({
    schemaVersion: 1,
    settings: {
      band,
      language: lang,
      themeOverride: theme,
      narrationAutoplayOverride: null,
      soundEffects: false,
      mascotOverride: null,
      minuteRingOverride: null,
    },
    progress: band === null ? {} : { L0: lp(true), L1: lp(true), L2: lp(false) },
    games: {},
    tutor: { skills: { 'SK-01': { obs: '1101', lastSession: 1 } }, mistakeTotals: { 'MT-3': 1 } },
  });
}

async function blocking(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  return results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target.join(' ')) }));
}

/** Each screen: how to reach it from home. */
const SCREENS: ReadonlyArray<{ name: string; go: (page: Page, lang: Lang) => Promise<void> }> = [
  { name: 'home', go: async () => {} },
  {
    name: 'explore',
    go: async (page, lang) =>
      page.getByRole('button', { name: label(lang, 'home.explore') }).click(),
  },
  {
    name: 'lesson',
    go: async (page, lang) =>
      page
        .getByRole('button', { name: label(lang, 'level.learn') })
        .nth(1)
        .click(),
  },
  {
    name: 'practice',
    go: async (page, lang) =>
      page
        .getByRole('button', { name: label(lang, 'level.practice') })
        .nth(1)
        .click(),
  },
  {
    name: 'games',
    go: async (page, lang) => page.getByRole('button', { name: label(lang, 'home.games') }).click(),
  },
  {
    name: 'matchIt',
    go: async (page, lang) => {
      await page.getByRole('button', { name: label(lang, 'home.games') }).click();
      await page
        .getByRole('button', { name: label(lang, 'result.play') })
        .nth(0)
        .click();
      await expect(page.locator('[data-card]').first()).toBeVisible();
    },
  },
  {
    name: 'myDay',
    go: async (page, lang) => {
      await page.getByRole('button', { name: label(lang, 'home.games') }).click();
      await page
        .getByRole('button', { name: label(lang, 'result.play') })
        .nth(1)
        .click();
      await expect(page.locator('svg[data-time]').first()).toBeVisible();
    },
  },
  {
    name: 'adult',
    go: async (page, lang) => {
      await page.getByRole('button', { name: label(lang, 'home.adults') }).click();
      const text = (await page.locator('label[for="gate-answer"]').textContent()) ?? '';
      const [a, b] = (text.match(/\d+/gu) ?? []).map(Number);
      await page.locator('#gate-answer').fill(String((a ?? 0) * (b ?? 0)));
      await page.locator('#gate-answer').press('Enter');
      await expect(page.locator('[data-skill]').first()).toBeVisible();
    },
  },
];

for (const lang of ['en', 'he'] as const) {
  for (const theme of ['playful', 'clean'] as const) {
    test.describe(`${lang} ${theme}`, { tag: '@a11y' }, () => {
      test.describe('first launch', () => {
        test.use({ initialStorage: { 'awl.state': state(lang, theme, null) } });
        test('band screen', async ({ app, page }) => {
          await app.open();
          await expect(page.getByRole('main')).toBeVisible();
          expect(await blocking(page)).toEqual([]);
        });
      });

      test.describe('challenge track', () => {
        test.use({ initialStorage: { 'awl.state': state(lang, theme, 'C') } });
        test('challenge home', async ({ app, page }) => {
          await app.open({ seed: 5 });
          await expect(page.locator('[data-stage]').first()).toBeVisible();
          expect(await blocking(page)).toEqual([]);
        });
        test('challenge question', async ({ app, page }) => {
          await app.open({ seed: 5 });
          await page.locator('[data-stage="hours"] button').click();
          await expect(page.getByRole('main')).toBeVisible();
          expect(await blocking(page)).toEqual([]);
        });
      });

      test.describe('screens', () => {
        test.use({ initialStorage: { 'awl.state': state(lang, theme, 'B') } });
        for (const screen of SCREENS) {
          test(screen.name, async ({ app, page }) => {
            await app.open({ seed: 5 });
            await expect(page.getByRole('main')).toBeVisible();
            await screen.go(page, lang);
            await expect(page.getByRole('main')).toBeVisible();
            expect(await blocking(page)).toEqual([]);
          });
        }
      });
    });
  }
}
