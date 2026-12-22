import { describe, expect, it } from 'vitest';
import { SUMMARY_SCHEMA_VERSION, validateSummary, type VerifySummary } from './summary.ts';

function validSummary(): VerifySummary {
  return {
    schemaVersion: SUMMARY_SCHEMA_VERSION,
    tier: 'quick',
    result: 'pass',
    exitCode: 0,
    keepGoing: false,
    startedAt: '2026-12-21T20:00:00.000Z',
    finishedAt: '2026-12-21T20:01:00.000Z',
    durationMs: 60_000,
    commit: { sha: 'a'.repeat(40), cleanTree: false },
    environment: {
      node: 'v24.19.0',
      platform: 'win32',
      arch: 'x64',
      os: 'Windows_NT 10',
      browsers: null,
    },
    counts: { pass: 1, fail: 0, pending: 1, 'not-run': 0 },
    steps: [
      { id: 'VQ-1', title: 'Typecheck', ownerTasks: ['TASK-030'], status: 'pass', durationMs: 10 },
      {
        id: 'VQ-5',
        title: 'validateContent',
        ownerTasks: ['TASK-071'],
        status: 'pending',
        durationMs: 0,
        detail: 'not yet implemented (TASK-071)',
      },
    ],
    seeds: [{ stepId: 'VQ-3', seed: 42, numRuns: 200 }],
    coverage: null,
    sizes: null,
    provisionalHebrewRows: null,
    ac174Share: null,
    flakyTests: null,
    pendingMetrics: ['ac174Share (TASK-503)'],
    manualGates: [],
  };
}

describe('validateSummary', () => {
  it('accepts a well-formed summary', () => {
    expect(validateSummary(validSummary())).toEqual([]);
  });

  it('accepts a summary without a commit (sha and cleanTree null)', () => {
    expect(validateSummary({ ...validSummary(), commit: { sha: null, cleanTree: null } })).toEqual(
      [],
    );
  });

  it.each([
    ['a non-object', 'nope', 'summary: expected an object'],
    ['a wrong schema version', { ...validSummary(), schemaVersion: 2 }, 'schemaVersion'],
    ['an unknown tier', { ...validSummary(), tier: 'nightly' }, 'tier'],
    ['result disagreeing with exitCode', { ...validSummary(), exitCode: 1 }, 'result'],
    ['a short SHA', { ...validSummary(), commit: { sha: 'abc', cleanTree: true } }, 'commit.sha'],
    ['a non-ISO start', { ...validSummary(), startedAt: 'yesterday' }, 'startedAt'],
    [
      'no steps',
      { ...validSummary(), steps: [], counts: { pass: 0, fail: 0, pending: 0, 'not-run': 0 } },
      'steps',
    ],
    [
      'counts that disagree with the steps',
      { ...validSummary(), counts: { pass: 2, fail: 0, pending: 0, 'not-run': 0 } },
      'counts.pass',
    ],
    [
      'a bad step status',
      { ...validSummary(), steps: [{ ...validSummary().steps[0], status: 'ok' }] },
      'steps[0].status',
    ],
    [
      'a fractional seed',
      { ...validSummary(), seeds: [{ stepId: 'VQ-3', seed: 1.5, numRuns: 200 }] },
      'seeds[0].seed',
    ],
    ['an out-of-range AC-174 share', { ...validSummary(), ac174Share: 1.5 }, 'ac174Share'],
    [
      'a negative provisional row count',
      { ...validSummary(), provisionalHebrewRows: -1 },
      'provisionalHebrewRows',
    ],
  ])('rejects %s', (_label, summary, path) => {
    const issues = validateSummary(summary);

    expect(issues.some((issue) => issue.startsWith(path))).toBe(true);
  });
});
