// Reads the Playwright JSON report for the E2E verify steps (TASK-033; QUALITY_GATES VF-14;
// TEST_STRATEGY §11). Pure functions plus one file reader; the step itself is in steps.ts.
//
// Flaky policy (TEST_STRATEGY §11): E2E runs with `retries: 1` for detection only. A test
// that passes on retry is flaky: a warning in `verify`, a failure in `verify:release`.
import { existsSync, readFileSync } from 'node:fs';
import type { CheckOutcome, Tier } from './runner.ts';

export interface E2eRunSummary {
  readonly expected: number;
  readonly unexpected: number;
  readonly flaky: number;
  readonly skipped: number;
  /** `<project> › <file> › <title path>` of every flaky test. */
  readonly flakyTests: readonly string[];
  /** Engine name to version, from the `browser` annotation set by tests/e2e/fixtures.ts. */
  readonly browsers: Readonly<Record<string, string>>;
  /** Top-level errors (for example the web server failed to start). */
  readonly errors: readonly string[];
}

type Json = Record<string, unknown>;

const isRecord = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const count = (stats: Json, key: string): number => {
  const value = stats[key];
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0;
};

interface Walk {
  flakyTests: string[];
  browsers: Record<string, string>;
}

function walkSuite(suite: Json, path: readonly string[], out: Walk): void {
  const here =
    typeof suite['title'] === 'string' && suite['title'] !== '' ? [...path, suite['title']] : path;
  for (const spec of list(suite['specs']).filter(isRecord)) {
    for (const test of list(spec['tests']).filter(isRecord)) {
      if (test['status'] === 'flaky') {
        out.flakyTests.push(
          [String(test['projectName']), ...here, String(spec['title'])].join(' › '),
        );
      }
      for (const annotation of list(test['annotations']).filter(isRecord)) {
        const description = annotation['description'];
        if (annotation['type'] === 'browser' && typeof description === 'string') {
          const [engine, ...version] = description.split(' ');
          if (engine !== undefined && engine !== '' && version.length > 0) {
            out.browsers[engine] = version.join(' ');
          }
        }
      }
    }
  }
  for (const child of list(suite['suites']).filter(isRecord)) {
    walkSuite(child, here, out);
  }
}

/** Summarises a parsed Playwright JSON report. Returns null if it is not one. */
export function summarizePlaywrightReport(report: unknown): E2eRunSummary | null {
  if (!isRecord(report) || !isRecord(report['stats']) || !Array.isArray(report['suites'])) {
    return null;
  }
  const out: Walk = { flakyTests: [], browsers: {} };
  for (const suite of report['suites'].filter(isRecord)) {
    walkSuite(suite, [], out);
  }
  const errors = list(report['errors'])
    .filter(isRecord)
    .map((error) => String(error['message'] ?? 'unknown error').split('\n')[0] ?? '');
  const stats = report['stats'];
  return {
    expected: count(stats, 'expected'),
    unexpected: count(stats, 'unexpected'),
    flaky: count(stats, 'flaky'),
    skipped: count(stats, 'skipped'),
    flakyTests: out.flakyTests,
    browsers: out.browsers,
    errors,
  };
}

export function readPlaywrightReport(path: string): E2eRunSummary | null {
  if (!existsSync(path)) {
    return null;
  }
  try {
    return summarizePlaywrightReport(JSON.parse(readFileSync(path, 'utf8')) as unknown);
  } catch {
    return null;
  }
}

/** Turns the exit code and the report into the step outcome for the tier. */
export function judgeE2eRun(
  exitCode: number,
  summary: E2eRunSummary | null,
  tier: Tier,
): CheckOutcome {
  if (summary === null) {
    return { status: 'fail', detail: `exit code ${exitCode}; no Playwright JSON report written` };
  }
  const counts = `${summary.expected} passed, ${summary.unexpected} failed, ${summary.flaky} flaky, ${summary.skipped} skipped`;
  if (summary.errors.length > 0) {
    return { status: 'fail', detail: `${counts}; error: ${summary.errors[0] ?? ''}` };
  }
  if (exitCode !== 0 || summary.unexpected > 0) {
    return { status: 'fail', detail: `exit code ${exitCode}; ${counts}` };
  }
  if (summary.expected + summary.flaky === 0) {
    return { status: 'fail', detail: `no test ran (${counts})` };
  }
  if (summary.flaky > 0) {
    const names = summary.flakyTests.join('; ');
    return tier === 'release'
      ? { status: 'fail', detail: `${counts}; flaky tests fail verify:release: ${names}` }
      : { status: 'pass', detail: `${counts}; WARNING flaky: ${names}` };
  }
  return { status: 'pass', detail: counts };
}
