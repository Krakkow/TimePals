// Coverage thresholds per folder (QUALITY_GATES VF-3 to VF-5, TASK-032).
// Single source: vite.config.ts feeds them to @vitest/coverage-v8, and scripts/verify.ts
// reports per-scope file counts so an empty scope is visible instead of a silent pass.

export interface CoverageThreshold {
  readonly lines: number;
  readonly branches: number;
  readonly functions?: number;
}

export interface CoverageScopeDefinition {
  /** Glob given to Vitest. */
  readonly glob: string;
  /** Repo-relative folder prefix with a trailing slash, used to group report entries. */
  readonly prefix: string;
  readonly threshold: CoverageThreshold;
  readonly gate: string;
}

export const coverageScopes: readonly CoverageScopeDefinition[] = [
  {
    glob: 'src/domain/**',
    prefix: 'src/domain/',
    threshold: { lines: 95, branches: 95, functions: 100 },
    gate: 'VF-3',
  },
  {
    glob: 'src/application/content/**',
    prefix: 'src/application/content/',
    threshold: { lines: 95, branches: 95 },
    gate: 'VF-4',
  },
  {
    glob: 'src/application/**',
    prefix: 'src/application/',
    threshold: { lines: 85, branches: 80 },
    gate: 'VF-5',
  },
  {
    glob: 'scripts/checks/**',
    prefix: 'scripts/checks/',
    threshold: { lines: 85, branches: 80 },
    gate: 'VF-5',
  },
];

export function vitestThresholds(): Record<string, CoverageThreshold> {
  return Object.fromEntries(coverageScopes.map((scope) => [scope.glob, scope.threshold]));
}
