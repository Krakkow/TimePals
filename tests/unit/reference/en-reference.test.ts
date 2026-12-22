// The English reference model on its own (TASK-050; BR-4; RISK-02; TEST_STRATEGY §6.1).
// Exhaustive over all 720 times, plus a fast-check symmetry property. The hand tables
// G-E1 to G-E6 are checked against this model in tests/unit/golden/en-golden.test.ts.
import { assert, integer, property } from 'fast-check';
import { describe, expect, it } from 'vitest';
import { enReference } from '../../reference/en-reference.ts';
import { hygieneProblems } from '../../reference/text.ts';
import { allTimes, formatTime, INVALID_TIMES } from '../../reference/time.ts';

/** Hour words, written again here so the structure checks don't reuse the model's table. */
const HOUR: Readonly<Record<number, string>> = {
  1: 'one',
  2: 'two',
  3: 'three',
  4: 'four',
  5: 'five',
  6: 'six',
  7: 'seven',
  8: 'eight',
  9: 'nine',
  10: 'ten',
  11: 'eleven',
  12: 'twelve',
};

function row(h: number, m: number) {
  return { h, m, time: formatTime(h, m), phrase: enReference(h, m) };
}

const ROWS = allTimes().map((t) => row(t.h, t.m));

describe('English reference model (BR-4)', () => {
  it('gives 720 distinct, clean, lower-case phrases', () => {
    expect(ROWS).toHaveLength(720);
    expect(new Set(ROWS.map((r) => r.phrase)).size).toBe(720);
    for (const { time, phrase } of ROWS) {
      expect(hygieneProblems(phrase, 'en'), time).toEqual([]);
      expect(phrase, time).toMatch(/^[a-z' -]+$/u);
    }
  });

  it("uses o'clock, past up to :30, to from :31 naming H+1 (12 wraps to 1)", () => {
    for (const { time, h, m, phrase } of ROWS) {
      const next = h === 12 ? 1 : h + 1;
      if (m === 0) {
        expect(phrase, time).toBe(`${HOUR[h]} o'clock`);
      } else if (m <= 30) {
        expect(phrase.includes(' past '), time).toBe(true);
        expect(phrase.endsWith(` past ${HOUR[h]}`), time).toBe(true);
      } else {
        expect(phrase.includes(' to '), time).toBe(true);
        expect(phrase.endsWith(` to ${HOUR[next]}`), time).toBe(true);
      }
    }
  });

  it('says "minute" only for one minute and "minutes" only off the five-minute grid', () => {
    for (const { time, m, phrase } of ROWS) {
      const n = m <= 30 ? m : 60 - m;
      expect(phrase.includes('minute '), time).toBe(n === 1);
      expect(phrase.includes('minutes '), time).toBe(m % 5 !== 0 && n !== 1);
    }
  });

  it('uses the same amount for m past and 60 - m to (property)', () => {
    assert(
      property(integer({ min: 1, max: 12 }), integer({ min: 1, max: 29 }), (h, m) => {
        const past = enReference(h, m).split(' past ')[0];
        const to = enReference(h, 60 - m).split(' to ')[0];
        return past !== undefined && past === to;
      }),
    );
  });

  it('rejects invalid times with a RangeError (API_SPEC conventions, e.g. 0:00)', () => {
    for (const { h, m } of INVALID_TIMES) {
      expect(() => enReference(h, m), `${h}:${m}`).toThrow(RangeError);
    }
  });
});
