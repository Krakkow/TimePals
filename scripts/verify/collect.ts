// Evidence collectors for reports/verify-summary.json (TASK-035).
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { release, type as osType } from 'node:os';
import { join, relative, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { CoverageScopeDefinition } from '../../config/coverage-thresholds.ts';
import type { CoverageMetric, CoverageReport, CoverageScope, SizeReport } from './summary.ts';

export interface GitState {
  readonly sha: string | null;
  readonly cleanTree: boolean | null;
  /** `git status --porcelain` lines, for the clean-tree step detail. */
  readonly changes: readonly string[];
}

function git(root: string, args: readonly string[]): string | null {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  return result.status === 0 ? result.stdout : null;
}

export function readGitState(root: string): GitState {
  const sha = git(root, ['rev-parse', 'HEAD'])?.trim() ?? null;
  const status = git(root, ['status', '--porcelain']);
  if (status === null) {
    return { sha, cleanTree: null, changes: [] };
  }
  const changes = status.split('\n').filter((line) => line.trim() !== '');
  return { sha, cleanTree: changes.length === 0, changes };
}

export function readEnvironment() {
  return {
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    os: `${osType()} ${release()}`,
    // Filled from the E2E steps by scripts/verify.ts (TASK-033); null if none ran.
    browsers: null,
  };
}

// ---------------------------------------------------------------------------
// Coverage
// ---------------------------------------------------------------------------

interface RawMetric {
  readonly total: number;
  readonly covered: number;
}

type RawEntry = Partial<Record<'lines' | 'branches' | 'functions', RawMetric>>;

type MetricName = 'lines' | 'branches' | 'functions';

function toMetric(covered: number, total: number): CoverageMetric {
  // An empty metric (0 of 0) is reported as 100%, which is how Istanbul reports it.
  const pct = total === 0 ? 100 : Math.round((covered / total) * 10_000) / 100;
  return { pct, covered, total };
}

function isRawMetric(value: unknown): value is RawMetric {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as RawMetric).total === 'number' &&
    typeof (value as RawMetric).covered === 'number'
  );
}

const toRepoPath = (root: string, file: string): string =>
  relative(root, file).split(sep).join('/');

/**
 * Groups an Istanbul `coverage-summary.json` by the configured scopes. A scope with
 * zero files has `null` metrics, so "no code yet" is distinguishable from "covered".
 */
export function summarizeCoverage(
  raw: Readonly<Record<string, RawEntry>>,
  root: string,
  scopes: readonly CoverageScopeDefinition[],
): CoverageReport {
  const files = Object.entries(raw).filter(([key]) => key !== 'total');

  const scopeReports: CoverageScope[] = scopes.map((scope) => {
    const inScope = files.filter(([file]) => toRepoPath(root, file).startsWith(scope.prefix));
    if (inScope.length === 0) {
      return { glob: scope.glob, files: 0, lines: null, branches: null, functions: null };
    }
    const sum = (metric: MetricName): CoverageMetric => {
      let covered = 0;
      let total = 0;
      for (const [, entry] of inScope) {
        const value = entry[metric];
        if (isRawMetric(value)) {
          covered += value.covered;
          total += value.total;
        }
      }
      return toMetric(covered, total);
    };
    return {
      glob: scope.glob,
      files: inScope.length,
      lines: sum('lines'),
      branches: sum('branches'),
      functions: sum('functions'),
    };
  });

  const total = raw['total'] ?? {};
  const totalMetric = (metric: MetricName): CoverageMetric => {
    const value = total[metric];
    return isRawMetric(value) ? toMetric(value.covered, value.total) : toMetric(0, 0);
  };

  return {
    totals: {
      lines: totalMetric('lines'),
      branches: totalMetric('branches'),
      functions: totalMetric('functions'),
    },
    scopes: scopeReports,
  };
}

export function readCoverageSummary(
  root: string,
  scopes: readonly CoverageScopeDefinition[],
): CoverageReport | null {
  const file = join(root, 'coverage', 'coverage-summary.json');
  if (!existsSync(file)) {
    return null;
  }
  const raw = JSON.parse(readFileSync(file, 'utf8')) as Record<string, RawEntry>;
  return summarizeCoverage(raw, root, scopes);
}

// ---------------------------------------------------------------------------
// dist/ sizes (budgets themselves are enforced by TASK-037)
// ---------------------------------------------------------------------------

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

export function readDistSizes(root: string): SizeReport | null {
  const dist = join(root, 'dist');
  if (!existsSync(dist)) {
    return null;
  }
  const files = listFiles(dist)
    .map((file) => {
      const content = readFileSync(file);
      return {
        path: toRepoPath(root, file),
        bytes: content.byteLength,
        gzipBytes: gzipSync(content, { level: 9 }).byteLength,
      };
    })
    .sort((a, b) => a.path.localeCompare(b.path));
  return {
    files,
    totalBytes: files.reduce((sum, f) => sum + f.bytes, 0),
    totalGzipBytes: files.reduce((sum, f) => sum + f.gzipBytes, 0),
  };
}
