// `@sim` harness proof (TASK-032). Files named `*.sim.test.ts` are collected only when
// AWL_SIM=1, which scripts/verify.ts sets for `verify` and `verify:release` (VF-2), so
// this file appears in the `verify` test count and not in `verify:quick`.
// Delete it once the first tutor or game simulation (TASK-504 / TASK-52x) exists.
import { describe, expect, it } from 'vitest';

describe('@sim harness sample', () => {
  it('runs as part of the simulation tier', () => {
    expect([1, 2, 3].reduce((sum, value) => sum + value, 0)).toBe(6);
  });
});
