// Shared Playwright fixtures (TASK-033; TEST_STRATEGY §6.9, §11). Import `test` and
// `expect` from here, never from '@playwright/test' directly, so that every test gets:
//
// - the privacy guards (AC-115, VF-16): after each test, 0 `securitypolicyviolation`
//   events, 0 CSP console reports and 0 requests to another origin, or the test fails;
// - `/audio/**` routed to a silent clip (opt out with `test.use({ realAudio: true })`);
// - storage injection before any app script runs (`test.use({ initialStorage: {...} })`);
// - `app.open({ seed })` for the `?seed=` convention (ARCHITECTURE T-7);
// - @visual tests skipped off the baseline platform (TEST_STRATEGY §10.2);
// - the browser name and version recorded as an annotation (read by scripts/verify.ts).
//
// Locale per test: `test.use({ locale: 'he-IL' })`. Time: `page.clock` (built in).
// `waitForTimeout` and arbitrary sleeps are banned (TEST_STRATEGY §11).
import { expect, test as base, type Page, type Response } from '@playwright/test';

/** TEST_STRATEGY §10.2: committed visual baselines are for the maintainer's Windows machine. */
export const BASELINE_PLATFORM: NodeJS.Platform = 'win32';

export interface OpenOptions {
  /** Path inside the app, default `/`. */
  readonly path?: string;
  /** T-7: seeds the practice and game RNG only; never persisted. */
  readonly seed?: number;
}

export interface AppDriver {
  /** Navigates to the app and returns the document response (asserted to be 200). */
  open(options?: OpenOptions): Promise<Response>;
}

export interface CspLog {
  /** `securitypolicyviolation` events plus CSP reports printed to the console. */
  violations(): Promise<string[]>;
}

export interface RequestLog {
  readonly urls: readonly string[];
  /** Requests whose origin is not the app origin (`data:` and `blob:` are local). */
  nonLocal(): string[];
}

interface Options {
  realAudio: boolean;
  initialStorage: Readonly<Record<string, string>>;
}

interface Fixtures {
  app: AppDriver;
  cspLog: CspLog;
  requestLog: RequestLog;
  privacyGuards: void;
  silentAudio: void;
  storageInjection: void;
  testEnvironment: void;
}

/** 0.1 s of 8 kHz mono 16-bit silence, built in memory (no binary file in the repo). */
function silentWav(): Buffer {
  const samples = 800;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + samples * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // mono
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples * 2, 40);
  return wav;
}

const SILENT_WAV = silentWav();
const CSP_CONSOLE = /content[- ]security[- ]policy|refused to (load|execute|apply|connect)/i;

/** Builds an app URL with the `?seed=` convention. */
export function appPath(options: OpenOptions = {}): string {
  const url = new URL(options.path ?? '/', 'http://app.invalid');
  if (options.seed !== undefined) {
    url.searchParams.set('seed', String(options.seed));
  }
  return `${url.pathname}${url.search}`;
}

async function readCspEvents(page: Page): Promise<string[]> {
  if (page.isClosed()) {
    return [];
  }
  return page.evaluate(() => {
    const store = (window as unknown as { __awlCspViolations?: string[] }).__awlCspViolations;
    return store ?? [];
  });
}

export const test = base.extend<Fixtures & Options>({
  realAudio: [false, { option: true }],
  initialStorage: [{}, { option: true }],

  testEnvironment: [
    async ({ browser, browserName }, use, testInfo) => {
      testInfo.annotations.push({
        type: 'browser',
        description: `${browserName} ${browser.version()}`,
      });
      if (testInfo.tags.includes('@visual') && process.platform !== BASELINE_PLATFORM) {
        testInfo.skip(true, `@visual baselines are for ${BASELINE_PLATFORM} (TEST_STRATEGY §10.2)`);
      }
      await use();
    },
    { auto: true },
  ],

  silentAudio: [
    async ({ page, realAudio }, use) => {
      if (!realAudio) {
        await page.route('**/audio/**', (route) =>
          route.fulfill({ status: 200, contentType: 'audio/wav', body: SILENT_WAV }),
        );
      }
      await use();
    },
    { auto: true },
  ],

  storageInjection: [
    async ({ page, initialStorage }, use) => {
      if (Object.keys(initialStorage).length > 0) {
        await page.addInitScript((entries) => {
          for (const [key, value] of Object.entries(entries)) {
            window.localStorage.setItem(key, value);
          }
        }, initialStorage);
      }
      await use();
    },
    { auto: true },
  ],

  cspLog: async ({ page }, use) => {
    const consoleReports: string[] = [];
    page.on('console', (message) => {
      if (CSP_CONSOLE.test(message.text())) {
        consoleReports.push(`console ${message.type()}: ${message.text()}`);
      }
    });
    await page.addInitScript(() => {
      const store: string[] = [];
      (window as unknown as { __awlCspViolations: string[] }).__awlCspViolations = store;
      document.addEventListener('securitypolicyviolation', (event) => {
        store.push(`${event.effectiveDirective} blocked ${event.blockedURI || '(inline)'}`);
      });
    });
    await use({
      violations: async () => [...(await readCspEvents(page)), ...consoleReports],
    });
  },

  requestLog: async ({ page, baseURL }, use) => {
    const appOrigin = new URL(baseURL ?? 'http://127.0.0.1').origin;
    const urls: string[] = [];
    page.on('request', (request) => urls.push(request.url()));
    await use({
      urls,
      nonLocal: () =>
        urls.filter((url) => {
          const parsed = new URL(url);
          return !['data:', 'blob:'].includes(parsed.protocol) && parsed.origin !== appOrigin;
        }),
    });
  },

  privacyGuards: [
    async ({ cspLog, requestLog }, use) => {
      await use();
      expect(await cspLog.violations(), 'CSP violations (AC-115, VF-16)').toEqual([]);
      expect(requestLog.nonLocal(), 'requests to another origin (AC-115)').toEqual([]);
    },
    { auto: true },
  ],

  app: async ({ page }, use) => {
    await use({
      open: async (options) => {
        const response = await page.goto(appPath(options));
        expect(response, 'document response').not.toBeNull();
        expect(response?.status()).toBe(200);
        return response as Response;
      },
    });
  },
});

export { expect };
