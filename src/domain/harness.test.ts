// Harness proof for the pure domain (TASK-032). It exercises the runner and fast-check
// only; it contains no product logic. Delete it once TASK-052 adds real domain tests.
import { assert, integer, property, readConfigureGlobal } from 'fast-check';
import { describe, expect, it } from 'vitest';

describe('domain test harness sample', () => {
  it('runs a plain table-driven assertion', () => {
    const rows: ReadonlyArray<readonly [number, number, number]> = [
      [0, 0, 0],
      [2, 3, 5],
      [-4, 4, 0],
    ];
    for (const [a, b, sum] of rows) {
      expect(a + b).toBe(sum);
    }
  });

  it('runs a fast-check property with the globally configured run count', () => {
    let executed = 0;
    assert(
      property(integer(), integer({ min: 1, max: 1_000 }), (value, modulus) => {
        executed += 1;
        const remainder = ((value % modulus) + modulus) % modulus;
        return remainder >= 0 && remainder < modulus;
      }),
    );
    expect(executed).toBe(readConfigureGlobal().numRuns);
  });
});
