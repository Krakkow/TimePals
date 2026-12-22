// NFR-010 / UC-10: after one online visit the app loads and plays with the network off.
import { expect, test } from './fixtures.ts';

test.describe('Offline', { tag: '@offline' }, () => {
  test('works offline after the first visit, and is installable', async ({
    app,
    page,
    context,
  }) => {
    await app.open();
    await expect(page.getByRole('heading', { level: 1, name: 'How old are you?' })).toBeVisible();
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    const manifest = await page.evaluate(async () => {
      const href = document.querySelector('link[rel="manifest"]')?.getAttribute('href') ?? '';
      return (await (await fetch(href)).json()) as {
        name: string;
        display: string;
        start_url: string;
      };
    });
    expect(manifest).toMatchObject({ display: 'standalone', start_url: '/' });

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'How old are you?' })).toBeVisible();
    await page.getByRole('button', { name: '7–9' }).click();
    await page.getByRole('button', { name: 'Games' }).click();
    await page.getByRole('button', { name: 'Back' }).click();
    await page.getByRole('button', { name: 'Practice' }).nth(1).click();
    await expect(page.getByRole('heading', { level: 2 })).toBeVisible();
    await expect(page.locator('svg[data-time]').first()).toBeVisible();
    await context.setOffline(false);
  });
});
