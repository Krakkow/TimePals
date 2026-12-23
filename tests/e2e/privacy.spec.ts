// VF-16 / J11: privacy across every mode (AC-022, AC-115, AC-116, AC-183). The fixtures add
// the same-origin and CSP guards after every test; this journey also checks cookies and storage.
import { expect, test } from './fixtures.ts';

test.describe('Privacy J11', { tag: '@privacy' }, () => {
  test('every mode stays on the device: same origin, no cookies, one storage key', async ({
    app,
    page,
    context,
    requestLog,
  }) => {
    await app.open({ seed: 2 });
    await page.getByRole('button', { name: '7–9' }).click();

    // Practice with the tutor: answer the first question, right or wrong.
    await page.getByRole('button', { name: 'Practice' }).nth(1).click();
    const prompt = (await page.getByRole('heading', { level: 2 }).textContent()) ?? '';
    if (prompt.startsWith('Set the clock')) {
      await page.getByRole('button', { name: 'Check' }).click();
    } else if (prompt.includes('Type it')) {
      await page.getByRole('button', { name: '1', exact: true }).click();
      await page.getByRole('button', { name: 'Check' }).click();
    } else {
      await page.locator('[class*="timeOption"]').first().click();
    }
    await page.getByRole('button', { name: 'Back' }).click();

    // Explore, then the adult summary (tutor data shown on the device only).
    await page.getByRole('button', { name: 'Play with the clock' }).click();
    await page.getByRole('button', { name: 'Back' }).click();
    await page.getByRole('button', { name: 'Grown-ups' }).click();
    const text = (await page.locator('label[for="gate-answer"]').textContent()) ?? '';
    const [a, b] = (text.match(/\d+/gu) ?? []).map(Number);
    await page.locator('#gate-answer').fill(String((a ?? 0) * (b ?? 0)));
    await page.locator('#gate-answer').press('Enter');
    await expect(page.locator('[data-skill]')).toHaveCount(11);

    expect(await context.cookies()).toEqual([]);
    const keys = await page.evaluate(() => Object.keys(window.localStorage));
    expect(keys).toEqual(['awl.state']);
    const stored = await page.evaluate(
      () => JSON.parse(window.localStorage.getItem('awl.state') ?? '{}') as Record<string, unknown>,
    );
    expect(Object.keys(stored).sort()).toEqual([
      'challenge',
      'games',
      'progress',
      'schemaVersion',
      'settings',
      'tutor',
    ]);
    expect(await page.evaluate(() => window.sessionStorage.length)).toBe(0);
    expect(requestLog.nonLocal()).toEqual([]);
  });
});
