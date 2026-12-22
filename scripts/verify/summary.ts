// `reports/verify-summary.json` (TASK-035; QUALITY_GATES "Evidence for every tier";
// TEST_STRATEGY §10.1). Version 1 of the shape, plus a dependency-free validator that
// scripts/verify.ts runs before writing the file.
//
// Fields whose producer does not exist yet are `null` and are listed in
// `pendingMetrics`, so a reader can tell "not measured yet" from "measured as empty".

import type { StepResult, StepStatus, Tier } from './runner.ts';

export const SUMMARY_SCHEMA_VERSION = 1;

export interface SeedRecord {
  readonly stepId: string;
  readonly seed: number;
  readonly numRuns: number;
}

export interface CoverageMetric {
  readonly pct: number;
  readonly covered: number;
  readonly total: number;
}

export interface CoverageScope {
  readonly glob: string;
  readonly files: number;
  readonly lines: CoverageMetric | null;
  readonly branches: CoverageMetric | null;
  readonly functions: CoverageMetric | null;
}

export interface CoverageReport {
  readonly totals: {
    readonly lines: CoverageMetric;
    readonly branches: CoverageMetric;
    readonly functions: CoverageMetric;
  };
  readonly scopes: readonly CoverageScope[];
}

export interface SizeEntry {
  readonly path: string;
  readonly bytes: number;
  readonly gzipBytes: number;
}

export interface SizeReport {
  readonly files: readonly SizeEntry[];
  readonly totalBytes: number;
  readonly totalGzipBytes: number;
}

export interface VerifySummary {
  readonly schemaVersion: typeof SUMMARY_SCHEMA_VERSION;
  readonly tier: Tier;
  readonly result: 'pass' | 'fail';
  readonly exitCode: 0 | 1;
  readonly keepGoing: boolean;
  readonly startedAt: string;
  readonly finishedAt: string;
  readonly durationMs: number;
  readonly commit: { readonly sha: string | null; readonly cleanTree: boolean | null };
  readonly environment: {
    readonly node: string;
    readonly platform: string;
    readonly arch: string;
    readonly os: string;
    readonly browsers: Readonly<Record<string, string>> | null;
  };
  readonly counts: Readonly<Record<StepStatus, number>>;
  readonly steps: readonly StepResult[];
  readonly seeds: readonly SeedRecord[];
  readonly coverage: CoverageReport | null;
  readonly sizes: SizeReport | null;
  readonly provisionalHebrewRows: number | null;
  readonly ac174Share: number | null;
  readonly flakyTests: readonly string[] | null;
  readonly pendingMetrics: readonly string[];
  readonly manualGates: readonly string[];
}

const TIERS: readonly string[] = ['quick', 'verify', 'release'];
const STATUSES: readonly string[] = ['pass', 'fail', 'pending', 'not-run'];

type Issues = string[];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isNonNegativeInteger = (value: unknown): boolean =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

const isIsoDate = (value: unknown): boolean =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value)) && value.includes('T');

function check(issues: Issues, condition: boolean, path: string, expected: string): void {
  if (!condition) {
    issues.push(`${path}: expected ${expected}`);
  }
}

function checkNullable(
  issues: Issues,
  value: unknown,
  path: string,
  validate: (value: unknown) => boolean,
  expected: string,
): void {
  check(issues, value === null || validate(value), path, `null or ${expected}`);
}

function validateStep(issues: Issues, step: unknown, path: string): void {
  if (!isRecord(step)) {
    issues.push(`${path}: expected an object`);
    return;
  }
  check(
    issues,
    typeof step['id'] === 'string' && step['id'] !== '',
    `${path}.id`,
    'a non-empty string',
  );
  check(issues, typeof step['title'] === 'string', `${path}.title`, 'a string');
  check(issues, STATUSES.includes(step['status'] as string), `${path}.status`, STATUSES.join('|'));
  check(issues, isNonNegativeInteger(step['durationMs']), `${path}.durationMs`, 'an integer >= 0');
  check(
    issues,
    Array.isArray(step['ownerTasks']) &&
      step['ownerTasks'].every((task) => typeof task === 'string'),
    `${path}.ownerTasks`,
    'an array of strings',
  );
  check(
    issues,
    step['detail'] === undefined || typeof step['detail'] === 'string',
    `${path}.detail`,
    'a string when present',
  );
}

function validateSeeds(issues: Issues, seeds: unknown): void {
  if (!Array.isArray(seeds)) {
    issues.push('seeds: expected an array');
    return;
  }
  seeds.forEach((seed: unknown, index) => {
    const path = `seeds[${index}]`;
    check(issues, isRecord(seed), path, 'an object');
    if (isRecord(seed)) {
      check(issues, typeof seed['stepId'] === 'string', `${path}.stepId`, 'a string');
      check(issues, Number.isSafeInteger(seed['seed']), `${path}.seed`, 'an integer');
      check(issues, isNonNegativeInteger(seed['numRuns']), `${path}.numRuns`, 'an integer >= 0');
    }
  });
}

/** Returns a list of problems; an empty list means the summary is valid. */
export function validateSummary(value: unknown): string[] {
  const issues: Issues = [];
  if (!isRecord(value)) {
    return ['summary: expected an object'];
  }

  check(issues, value['schemaVersion'] === SUMMARY_SCHEMA_VERSION, 'schemaVersion', '1');
  check(issues, TIERS.includes(value['tier'] as string), 'tier', TIERS.join('|'));
  check(issues, value['result'] === 'pass' || value['result'] === 'fail', 'result', 'pass|fail');
  check(issues, value['exitCode'] === 0 || value['exitCode'] === 1, 'exitCode', '0|1');
  check(
    issues,
    (value['result'] === 'pass') === (value['exitCode'] === 0),
    'result',
    'to agree with exitCode',
  );
  check(issues, typeof value['keepGoing'] === 'boolean', 'keepGoing', 'a boolean');
  check(issues, isIsoDate(value['startedAt']), 'startedAt', 'an ISO date-time');
  check(issues, isIsoDate(value['finishedAt']), 'finishedAt', 'an ISO date-time');
  check(issues, isNonNegativeInteger(value['durationMs']), 'durationMs', 'an integer >= 0');

  const commit = value['commit'];
  check(issues, isRecord(commit), 'commit', 'an object');
  if (isRecord(commit)) {
    checkNullable(
      issues,
      commit['sha'],
      'commit.sha',
      (v) => typeof v === 'string' && /^[0-9a-f]{40}$/.test(v),
      'a 40-char hex SHA',
    );
    checkNullable(
      issues,
      commit['cleanTree'],
      'commit.cleanTree',
      (v) => typeof v === 'boolean',
      'a boolean',
    );
  }

  const environment = value['environment'];
  check(issues, isRecord(environment), 'environment', 'an object');
  if (isRecord(environment)) {
    for (const key of ['node', 'platform', 'arch', 'os']) {
      check(issues, typeof environment[key] === 'string', `environment.${key}`, 'a string');
    }
    checkNullable(issues, environment['browsers'], 'environment.browsers', isRecord, 'an object');
  }

  const steps = value['steps'];
  if (Array.isArray(steps)) {
    check(issues, steps.length > 0, 'steps', 'at least one step');
    steps.forEach((step: unknown, index) => validateStep(issues, step, `steps[${index}]`));
    const counts = value['counts'];
    check(issues, isRecord(counts), 'counts', 'an object');
    if (isRecord(counts)) {
      for (const status of STATUSES) {
        const expected = steps.filter((s: unknown) => isRecord(s) && s['status'] === status).length;
        check(issues, counts[status] === expected, `counts.${status}`, `${expected}`);
      }
    }
  } else {
    issues.push('steps: expected an array');
  }

  validateSeeds(issues, value['seeds']);
  checkNullable(issues, value['coverage'], 'coverage', isRecord, 'an object');
  checkNullable(issues, value['sizes'], 'sizes', isRecord, 'an object');
  checkNullable(
    issues,
    value['provisionalHebrewRows'],
    'provisionalHebrewRows',
    isNonNegativeInteger,
    'an integer >= 0',
  );
  checkNullable(
    issues,
    value['ac174Share'],
    'ac174Share',
    (v) => typeof v === 'number' && v >= 0 && v <= 1,
    'a share in [0, 1]',
  );
  checkNullable(
    issues,
    value['flakyTests'],
    'flakyTests',
    (v) => Array.isArray(v) && v.every((t) => typeof t === 'string'),
    'an array of strings',
  );
  for (const key of ['pendingMetrics', 'manualGates']) {
    const list = value[key];
    check(
      issues,
      Array.isArray(list) && list.every((item) => typeof item === 'string'),
      key,
      'an array of strings',
    );
  }

  return issues;
}
