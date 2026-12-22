// English hand-written golden tables G-E1 to G-E6 (TASK-050; BR-4; AC-045; EDGE-01/02).
// Checks the tables against AC-045 and the independent reference model. The engine itself is
// checked in tests/unit/phrases/engine-golden.test.ts (pending TASK-059).
import { describe, expect, it } from 'vitest';
import * as en from '../../golden/en-time-phrases.ts';
import type { EnGoldenRow } from '../../golden/table.ts';
import { enReference } from '../../reference/en-reference.ts';
import { hygieneProblems } from '../../reference/text.ts';

type Category = (row: EnGoldenRow) => boolean;

const SETS: ReadonlyArray<readonly [string, readonly EnGoldenRow[], number, Category]> = [
  ['G-E1', en.G_E1, 10, (r) => r.m % 15 === 0],
  ['G-E2', en.G_E2, 6, (r) => [5, 10, 20, 25].includes(r.m)],
  ['G-E3', en.G_E3, 5, (r) => [35, 40, 50, 55].includes(r.m)],
  ['G-E4', en.G_E4, 8, (r) => r.m % 5 !== 0 && r.m < 30],
  ['G-E5', en.G_E5, 6, (r) => r.m % 5 !== 0 && r.m > 30],
  ['G-E6', en.G_E6, 7, (r) => r.h >= 11 && r.m > 30],
];

describe('English golden tables G-E1 to G-E6', () => {
  it('has the planned rows, each in its category, with no time repeated', () => {
    for (const [id, rows, count, inCategory] of SETS) {
      expect(rows, id).toHaveLength(count);
      for (const row of rows) {
        expect(inCategory(row), `${id} ${row.time}`).toBe(true);
      }
    }
    const times = en.EN_ROWS.map((row) => row.time);
    expect(new Set(times).size).toBe(times.length);
  });

  it('equals the independent reference model row by row', () => {
    for (const row of en.EN_ROWS) {
      expect(enReference(row.h, row.m), `${row.set} ${row.time}`).toBe(row.phrase);
    }
  });

  it('contains every AC-045 example with the same phrase', () => {
    const byTime = new Map(en.EN_ROWS.map((row): [string, string] => [row.time, row.phrase]));
    for (const example of en.AC045_ROWS) {
      expect(byTime.get(example.time), example.time).toBe(example.phrase);
    }
  });

  it('has clean phrases: trimmed, single-spaced, no Hebrew, no bidi controls', () => {
    for (const row of en.EN_ROWS) {
      expect(hygieneProblems(row.phrase, 'en'), `${row.set} ${row.time}`).toEqual([]);
    }
  });

  it('pins the edge cases: 12:00, 12:45 "quarter to one" and the 12 -> 1 wrap', () => {
    const byTime = new Map(en.EN_ROWS.map((row): [string, string] => [row.time, row.phrase]));
    expect(byTime.get('12:00')).toBe("twelve o'clock");
    expect(byTime.get('12:45')).toBe('quarter to one');
    expect(byTime.get('12:59')).toBe('one minute to one');
    expect(byTime.get('11:45')).toBe('quarter to twelve');
  });
});
