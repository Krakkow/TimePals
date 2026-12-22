import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  judgeE2eRun,
  readPlaywrightReport,
  summarizePlaywrightReport,
  type E2eRunSummary,
} from './e2e.ts';

const browser = (description: string) => ({ type: 'browser', description });

/** A minimal Playwright JSON report: one file suite, a describe block, three specs. */
function report(overrides: { stats?: Record<string, number>; errors?: unknown[] } = {}) {
  return {
    config: {},
    errors: overrides.errors ?? [],
    stats: { expected: 3, unexpected: 0, flaky: 1, skipped: 0, ...overrides.stats },
    suites: [
      {
        title: 'smoke.spec.ts',
        specs: [],
        suites: [
          {
            title: 'App shell',
            specs: [
              {
                title: 'loads',
                tests: [
                  {
                    projectName: 'chromium-desktop',
                    status: 'expected',
                    annotations: [browser('chromium 161.0.8219.4')],
                  },
                  {
                    projectName: 'webkit-desktop',
                    status: 'flaky',
                    annotations: [browser('webkit 27.2')],
                  },
                ],
              },
              {
                title: 'headers',
                tests: [
                  {
                    projectName: 'firefox-desktop',
                    status: 'expected',
                    annotations: [browser('firefox 162.0.1'), { type: 'issue' }],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
}

const summary = (overrides: Partial<E2eRunSummary> = {}): E2eRunSummary => ({
  expected: 4,
  unexpected: 0,
  flaky: 0,
  skipped: 0,
  flakyTests: [],
  browsers: {},
  errors: [],
  ...overrides,
});

describe('summarizePlaywrightReport', () => {
  it('reads the counts, flaky test names and browser versions', () => {
    expect(summarizePlaywrightReport(report())).toEqual({
      expected: 3,
      unexpected: 0,
      flaky: 1,
      skipped: 0,
      flakyTests: ['webkit-desktop › smoke.spec.ts › App shell › loads'],
      browsers: { chromium: '161.0.8219.4', webkit: '27.2', firefox: '162.0.1' },
      errors: [],
    });
  });

  it('keeps the first line of top-level errors', () => {
    const parsed = summarizePlaywrightReport(
      report({ errors: [{ message: 'Error: Timed out waiting for the web server\n  at x' }] }),
    );
    expect(parsed?.errors).toEqual(['Error: Timed out waiting for the web server']);
  });

  it.each([null, 'text', [], { stats: {} }, { suites: [] }])('rejects %j', (value) => {
    expect(summarizePlaywrightReport(value)).toBeNull();
  });
});

describe('readPlaywrightReport', () => {
  const dir = mkdtempSync(join(tmpdir(), 'awl-e2e-'));
  afterEach(() => rmSync(join(dir, 'r.json'), { force: true }));

  it('returns null for a missing or corrupt file', () => {
    expect(readPlaywrightReport(join(dir, 'missing.json'))).toBeNull();
    writeFileSync(join(dir, 'r.json'), '{ not json');
    expect(readPlaywrightReport(join(dir, 'r.json'))).toBeNull();
  });

  it('reads a written report', () => {
    writeFileSync(join(dir, 'r.json'), JSON.stringify(report()));
    expect(readPlaywrightReport(join(dir, 'r.json'))?.expected).toBe(3);
  });
});

describe('judgeE2eRun', () => {
  it('passes a clean run with the counts', () => {
    expect(judgeE2eRun(0, summary(), 'verify')).toEqual({
      status: 'pass',
      detail: '4 passed, 0 failed, 0 flaky, 0 skipped',
    });
  });

  it('fails without a report, on failures, on top-level errors and when nothing ran', () => {
    expect(judgeE2eRun(1, null, 'verify').status).toBe('fail');
    expect(judgeE2eRun(1, summary({ unexpected: 1 }), 'verify').status).toBe('fail');
    expect(judgeE2eRun(1, summary(), 'verify').status).toBe('fail');
    expect(judgeE2eRun(1, summary({ errors: ['web server'] }), 'verify').detail).toMatch(
      /error: web server/,
    );
    expect(judgeE2eRun(0, summary({ expected: 0 }), 'verify')).toMatchObject({
      status: 'fail',
      detail: expect.stringMatching(/no test ran/),
    });
  });

  it('warns on flaky tests in verify and fails them in release (TEST_STRATEGY §11)', () => {
    const flaky = summary({ flaky: 1, flakyTests: ['webkit-desktop › a › b'] });
    expect(judgeE2eRun(0, flaky, 'verify')).toMatchObject({
      status: 'pass',
      detail: expect.stringMatching(/WARNING flaky: webkit-desktop › a › b/),
    });
    expect(judgeE2eRun(0, flaky, 'release').status).toBe('fail');
  });
});
