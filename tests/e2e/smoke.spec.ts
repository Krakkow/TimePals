// @smoke: the built app behind vite preview with the configured security headers, in every engine.
// J1 (first launch → band → home) and a full Level 1 practice run to three stars (J3 light).
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { resolve } from 'node:path';
import {
  cacheControlFor,
  profileNameFromEnv,
  readSecurityHeaders,
  resolveProfile,
} from '../../config/security-headers.ts';
import { expect, test } from './fixtures.ts';

// The same profile the preview server resolves (vite.config.ts reads the same variable).
const profile = resolveProfile(
  readSecurityHeaders(resolve(import.meta.dirname, '..', '..')),
  profileNameFromEnv(process.env['AWL_HEADER_PROFILE']),
);

/** The configured headers for a path, with lower-case names as Playwright reports them. */
function expectedHeaders(path: string): Record<string, string> {
  const expected: Record<string, string> = {};
  for (const [name, value] of Object.entries(profile.headers)) {
    expected[name.toLowerCase()] = value;
  }
  expected['cache-control'] = cacheControlFor(path, profile.cacheControl);
  return expected;
}

function pick(headers: Record<string, string>, names: readonly string[]): Record<string, string> {
  return Object.fromEntries(names.map((name) => [name, headers[name] ?? '(missing)']));
}

test.describe('App shell', { tag: '@smoke' }, () => {
  test('first launch asks for the age band, with no CSP violations or requests to other origins', async ({
    app,
    page,
    cspLog,
    requestLog,
  }) => {
    await app.open({ seed: 1 });

    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'How old are you?' })).toBeVisible();
    await page.getByRole('button', { name: '7–9' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Time Pals' })).toBeVisible();
    expect(await cspLog.violations()).toEqual([]);
    expect(requestLog.nonLocal()).toEqual([]);
    expect(requestLog.urls.length).toBeGreaterThan(1);
  });

  test(`serves exactly the configured security headers (${profile.name} profile)`, async ({
    app,
    page,
  }) => {
    const assetResponse = page.waitForResponse((response) =>
      new URL(response.url()).pathname.startsWith('/assets/'),
    );

    const documentResponse = await app.open();
    const asset = await assetResponse;

    const docExpected = expectedHeaders('/');
    expect(pick(await documentResponse.allHeaders(), Object.keys(docExpected))).toEqual(
      docExpected,
    );
    const assetPath = new URL(asset.url()).pathname;
    const assetExpected = expectedHeaders(assetPath);
    expect(assetExpected['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(pick(await asset.allHeaders(), Object.keys(assetExpected))).toEqual(assetExpected);
  });

  test('has no serious or critical axe violations on the main screens', async ({ app, page }) => {
    await app.open({ seed: 3 });
    await expect(page.getByRole('main')).toBeVisible();
    expect(await blockingAxe(page), 'band screen').toEqual([]);
    await page.getByRole('button', { name: '7–9' }).click();
    expect(await blockingAxe(page), 'home').toEqual([]);
    await page.getByRole('button', { name: 'Practice' }).nth(1).click();
    await expect(page.getByRole('heading', { level: 2 })).toBeVisible();
    expect(await blockingAxe(page), 'practice').toEqual([]);
  });
});

async function blockingAxe(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  return results.violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      targets: violation.nodes.map((node) => node.target.join(' ')),
    }));
}

test.describe('Practice', { tag: '@smoke' }, () => {
  test('a perfect Level 1 run earns three stars and unlocks Level 2', async ({ app, page }) => {
    await app.open({ seed: 7 });
    await page.getByRole('button', { name: '7–9' }).click();
    // Band B starts with Level 0 (clock parts) and Level 1 unlocked; open Level 1.
    await page.getByRole('button', { name: 'Practice' }).nth(1).click();

    const prompt = page.getByRole('heading', { level: 2 });
    for (let i = 0; i < 10; i += 1) {
      const text = (await prompt.textContent()) ?? '';
      if (text.startsWith('Set the clock')) {
        const target =
          (await page.locator('p[class*="targetTime"] span[dir="ltr"]').textContent()) ?? '';
        const hour = page.getByRole('slider', { name: 'Hour hand' });
        for (let step = 0; step < 12; step += 1) {
          if ((await page.locator('svg[data-time]').first().getAttribute('data-time')) === target) {
            break;
          }
          await hour.press('ArrowRight');
        }
        await page.getByRole('button', { name: 'Check' }).click();
      } else {
        const shown =
          (await page.locator('svg[data-time]').first().getAttribute('data-time')) ?? '';
        if (text.includes('Type it')) {
          for (const key of shown) {
            await page.getByRole('button', { name: key, exact: true }).click();
          }
          await page.getByRole('button', { name: 'Check' }).click();
        } else {
          await page.getByRole('button', { name: shown, exact: true }).click();
        }
      }
      await page.getByRole('button', { name: 'Next' }).click();
    }
    await expect(page.getByRole('heading', { name: 'All done!' })).toBeVisible();
    await expect(page.getByRole('img', { name: '3 of 3 stars' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Home' }).click();
    await expect(page.getByRole('button', { name: 'Practice' })).toHaveCount(3);
  });
});
