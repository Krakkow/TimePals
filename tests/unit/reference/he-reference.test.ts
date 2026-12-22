// The Hebrew reference model on its own (TASK-051; BR-4H; PRD §11.1; AC-046; AC-047;
// DATA_MODEL §7 / C-12). Exhaustive over all 720 times. The hand tables G-H0 to G-H7 are
// checked against this model in tests/unit/golden/he-golden.test.ts.
import { assert, integer, property } from 'fast-check';
import { describe, expect, it } from 'vitest';
import { AC046_ROWS } from '../../golden/he-ac046.ts';
import { ac047Violations, PRD_WRONG_PHRASES } from '../../golden/he-ac047.ts';
import { heReference, heReferenceSentence } from '../../reference/he-reference.ts';
import { hasMark, hygieneProblems } from '../../reference/text.ts';
import { allTimes, formatTime, INVALID_TIMES } from '../../reference/time.ts';

const TO_MINUTES: ReadonlySet<number> = new Set([35, 40, 45, 50, 55]);

function row(h: number, m: number) {
  return { h, m, time: formatTime(h, m), ...heReference(h, m) };
}

const ROWS = allTimes().map((t) => row(t.h, t.m));

describe('Hebrew reference model (BR-4H, PRD §11.1)', () => {
  it('gives 720 distinct, clean phrases with no niqqud', () => {
    expect(ROWS).toHaveLength(720);
    expect(new Set(ROWS.map((r) => r.plain)).size).toBe(720);
    for (const { time, plain } of ROWS) {
      expect(hygieneProblems(plain, 'he'), time).toEqual([]);
      expect(hasMark(plain), time).toBe(false);
    }
  });

  it('passes every AC-047 positive and negative check for all 720 times', () => {
    for (const { time, h, m, plain } of ROWS) {
      expect(ac047Violations(h, m, plain), time).toEqual([]);
    }
  });

  it('marks all 720 lines confirmed since the R1 review, with no open reason', () => {
    for (const { time, status, reasons } of ROWS) {
      expect(status, time).toBe('confirmed');
      expect(reasons, time).toEqual([]);
    }
  });

  it('keeps the :25 / :35 asymmetry for every hour (never normalized)', () => {
    for (let h = 1; h <= 12; h += 1) {
      const hour = heReference(h, 0).plain;
      expect(heReference(h, 25).plain, `${h}:25`).toBe(`${hour} עשרים וחמש`);
      expect(heReference(h, 35).plain, `${h}:35`).toMatch(/^עשרים וחמישה ל\S/u);
    }
  });

  it('agrees with every AC-046 example (plain text)', () => {
    for (const { time, h, m, plain } of AC046_ROWS) {
      expect(heReference(h, m).plain, time).toBe(plain);
    }
  });

  it('maps every AC-046 row to confirmed (CONFIRMED rows, and P-x rows settled in R1)', () => {
    for (const { time, h, m } of AC046_ROWS) {
      expect(heReference(h, m).status, time).toBe('confirmed');
    }
  });

  it('gives the correct side of each PRD agreement error; AC-047 rejects the wrong', () => {
    for (const { time, h, m, wrong, correct } of PRD_WRONG_PHRASES) {
      expect(heReference(h, m).plain, time).toBe(correct);
      expect(ac047Violations(h, m, wrong), `${time} ${wrong}`).not.toEqual([]);
    }
  });

  it('starts past and count-up phrases with the hour word (property)', () => {
    assert(
      property(integer({ min: 1, max: 12 }), integer({ min: 1, max: 59 }), (h, m) => {
        const phrase = heReference(h, m).plain;
        const startsWithHour = phrase.startsWith(`${heReference(h, 0).plain} `);
        return startsWithHour === !TO_MINUTES.has(m);
      }),
    );
  });

  it('builds the sentence form as "השעה " + the phrase', () => {
    for (const { time, h, m, plain } of ROWS) {
      expect(heReferenceSentence(h, m), time).toBe(`השעה ${plain}`);
    }
  });

  it('rejects invalid times with a RangeError (API_SPEC conventions, e.g. 0:00)', () => {
    for (const { h, m } of INVALID_TIMES) {
      expect(() => heReference(h, m), `${h}:${m}`).toThrow(RangeError);
    }
  });
});
