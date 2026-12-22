// Playwright harness (TASK-033; ADR-014; TEST_STRATEGY §6.9, §6.13, §10, §11).
//
// - Runs against `vite build` + `vite preview` with the headers from
//   config/security-headers.json, `local` profile (TASK-040, docs/spikes/TASK-040-csp-localhost.md).
// - AWL_E2E_SKIP_BUILD=1 skips the build (scripts/verify.ts builds in VF-11 first).
// - AWL_E2E_REPORT sets the JSON report path (scripts/verify.ts reads it for flaky tests).
// - Tags: @smoke, @visual, @release, @quarantine (tests/README.md).
import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env['AWL_E2E_PORT'] ?? '4317');
const baseURL = `http://127.0.0.1:${port}`;
const vite = 'node node_modules/vite/bin/vite.js';
const build = process.env['AWL_E2E_SKIP_BUILD'] === '1' ? '' : `${vite} build && `;
const desktop = { viewport: { width: 1280, height: 800 } };

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  // A stray `.only` must not silently narrow a verify run (same rule as Vitest).
  forbidOnly: process.env['AWL_VERIFY'] === '1',
  // TEST_STRATEGY §11: one retry for detection only. A pass on retry is reported as flaky;
  // verify warns, verify:release fails.
  retries: 1,
  reporter: [
    ['list'],
    ['json', { outputFile: process.env['AWL_E2E_REPORT'] ?? 'reports/e2e/results.json' }],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
  ],
  expect: {
    // QUALITY_GATES VF-17.
    toHaveScreenshot: { maxDiffPixelRatio: 0.001, animations: 'disabled' },
  },
  use: {
    baseURL,
    locale: 'en-US',
    timezoneId: 'UTC',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `${build}${vite} preview --port ${port} --strictPort --host 127.0.0.1`,
    url: baseURL,
    // Never reuse a server we did not start: its headers could be anything.
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
  // TEST_STRATEGY §6.13. verify: chromium-desktop (full), firefox/webkit-desktop (@smoke),
  // phone-360. verify:release: all 6, full.
  projects: [
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'], ...desktop } },
    { name: 'firefox-desktop', use: { ...devices['Desktop Firefox'], ...desktop } },
    { name: 'webkit-desktop', use: { ...devices['Desktop Safari'], ...desktop } },
    { name: 'ipad-webkit', use: { ...devices['iPad (gen 7)'] } },
    { name: 'android-tablet-chromium', use: { ...devices['Galaxy Tab S9'] } },
    {
      name: 'phone-360',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 360, height: 740 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
      },
    },
  ],
});
