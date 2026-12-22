import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { coverageScopes } from '../../config/coverage-thresholds.ts';
import { summarizeCoverage } from './collect.ts';

const root = join('C:', 'repo');
const metric = (covered: number, total: number) => ({ covered, total, skipped: 0, pct: 0 });
const entry = (covered: number, total: number) => ({
  lines: metric(covered, total),
  branches: metric(covered, total),
  functions: metric(covered, total),
});

describe('summarizeCoverage', () => {
  it('reports an empty scope with null metrics instead of a pass', () => {
    const report = summarizeCoverage(
      { total: entry(1, 1), [join(root, 'src', 'ui', 'app', 'App.tsx')]: entry(1, 1) },
      root,
      coverageScopes,
    );

    expect(report.scopes.map((s) => [s.glob, s.files, s.lines])).toEqual([
      ['src/domain/**', 0, null],
      ['src/application/content/**', 0, null],
      ['src/application/**', 0, null],
      ['scripts/checks/**', 0, null],
    ]);
    expect(report.totals.lines).toEqual({ pct: 100, covered: 1, total: 1 });
  });

  it('aggregates files by folder prefix; nested scopes count in both', () => {
    const report = summarizeCoverage(
      {
        total: entry(9, 12),
        [join(root, 'src', 'domain', 'time', 'angles.ts')]: entry(3, 4),
        [join(root, 'src', 'domain', 'types.ts')]: entry(0, 0),
        [join(root, 'src', 'application', 'content', 'validate.ts')]: entry(5, 5),
        [join(root, 'src', 'application', 'appStore.ts')]: entry(1, 3),
      },
      root,
      coverageScopes,
    );
    const byGlob = new Map(report.scopes.map((s) => [s.glob, s]));

    expect(byGlob.get('src/domain/**')?.files).toBe(2);
    expect(byGlob.get('src/domain/**')?.lines).toEqual({ pct: 75, covered: 3, total: 4 });
    expect(byGlob.get('src/application/content/**')?.lines?.pct).toBe(100);
    expect(byGlob.get('src/application/**')?.files).toBe(2);
    expect(byGlob.get('src/application/**')?.branches).toEqual({
      pct: 75,
      covered: 6,
      total: 8,
    });
    expect(report.totals.lines.pct).toBe(75);
  });

  it('treats a missing total as 0 of 0', () => {
    const report = summarizeCoverage({}, root, coverageScopes);

    expect(report.totals.functions).toEqual({ pct: 100, covered: 0, total: 0 });
  });
});
