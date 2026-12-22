// Hebrew hand-written golden tables G-H0 to G-H7 (TASK-051; BR-4H; PRD §11.1; UD-11 to
// UD-13; AC-046 to AC-048; TEST_STRATEGY §7.1). Checks the tables against the locked user
// rows, AC-046, AC-047, the niqqud invariants and the independent reference model. The engine
// itself is checked in tests/unit/phrases/engine-golden.test.ts (pending TASK-060).
//
// Vowelled cells were approved in R1 (docs/review/R1-hebrew-golden.md). These tests only
// check their invariants (stripping gives the plain text, every word is marked, NFC); they
// do not claim the vowelling is right.
import { describe, expect, it } from 'vitest';
import { AC046_ROWS } from '../../golden/he-ac046.ts';
import { ac047Violations, PRD_WRONG_PHRASES } from '../../golden/he-ac047.ts';
import * as he from '../../golden/he-time-phrases.ts';
import type { HeGoldenRow } from '../../golden/table.ts';
import { heReference, heReferenceSentence } from '../../reference/he-reference.ts';
import * as text from '../../reference/text.ts';
import { formatTime } from '../../reference/time.ts';

const ALL_HOURS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const OFF_GRID = Array.from({ length: 59 }, (_, i) => i + 1).filter((m) => m % 5 !== 0);
const SENTENCE_PREFIX = 'השעה ';

const SETS: ReadonlyArray<readonly [string, readonly HeGoldenRow[], number]> = [
  ['G-H0', he.G_H0, 9],
  ['G-H1', he.G_H1, 108],
  ['G-H2', he.G_H2, 24],
  ['G-H3', he.G_H3, 24],
  ['G-H4', he.G_H4, 12],
  ['G-H5', he.G_H5, 48],
  ['G-H6', he.G_H6, 21],
  ['G-H7', he.G_H7, 18],
];

const ALL_ROWS: readonly HeGoldenRow[] = [...he.HE_PHRASE_ROWS, ...he.HE_SENTENCE_ROWS];

/**
 * The user's 9 rows as Unicode code points (UD-11, UD-13; PRD §11.1), an independent copy of
 * G-H0. LOCKED: changing either copy needs a new user decision. 3:25 ends in feminine "חמש"
 * (5E9 final letter, no ה) and 3:35 uses masculine "חמישה": never "normalize" one to the other.
 */
const LOCKED_USER_ROWS: ReadonlyArray<readonly [string, string]> = [
  ['3:05', '5E9 5DC 5D5 5E9 20 5D5 5D7 5DE 5D9 5E9 5D4'],
  ['3:10', '5E9 5DC 5D5 5E9 20 5D5 5E2 5E9 5E8 5D4'],
  ['3:15', '5E9 5DC 5D5 5E9 20 5D5 5E8 5D1 5E2'],
  ['3:25', '5E9 5DC 5D5 5E9 20 5E2 5E9 5E8 5D9 5DD 20 5D5 5D7 5DE 5E9'],
  ['3:35', '5E2 5E9 5E8 5D9 5DD 20 5D5 5D7 5DE 5D9 5E9 5D4 20 5DC 5D0 5E8 5D1 5E2'],
  ['3:40', '5E2 5E9 5E8 5D9 5DD 20 5DC 5D0 5E8 5D1 5E2'],
  ['3:45', '5E8 5D1 5E2 20 5DC 5D0 5E8 5D1 5E2'],
  ['3:50', '5E2 5E9 5E8 5D4 20 5DC 5D0 5E8 5D1 5E2'],
  ['3:55', '5D7 5DE 5D9 5E9 5D4 20 5DC 5D0 5E8 5D1 5E2'],
];

function fromCodePoints(hex: string): string {
  const points = hex.split(' ').map((cp) => Number.parseInt(cp, 16));
  return String.fromCodePoint(...points);
}

function grid(hours: readonly number[], minutes: readonly number[]): Set<string> {
  const times = new Set<string>();
  for (const h of hours) {
    for (const m of minutes) {
      times.add(formatTime(h, m));
    }
  }
  return times;
}

function timesOf(rows: readonly HeGoldenRow[]): Set<string> {
  return new Set(rows.map((row) => row.time));
}

const where = (row: HeGoldenRow): string => `${row.set} ${row.time}`;
const cellsOf = (row: HeGoldenRow): string => `${row.plain} | ${row.vowelled} | ${row.status}`;

describe('Hebrew golden tables: shape and coverage', () => {
  it('has the planned row count per set and no time twice within a set', () => {
    for (const [id, rows, count] of SETS) {
      expect(rows, id).toHaveLength(count);
      expect(timesOf(rows).size, id).toBe(count);
    }
  });

  it('covers the planned times in each set', () => {
    expect(timesOf(he.G_H1)).toEqual(grid(ALL_HOURS, [5, 10, 15, 25, 35, 40, 45, 50, 55]));
    expect(timesOf(he.G_H2)).toEqual(grid(ALL_HOURS, [0, 30]));
    expect(timesOf(he.G_H3)).toEqual(grid(ALL_HOURS, [25, 35]));
    expect(timesOf(he.G_H4)).toEqual(grid(ALL_HOURS, [20]));
    expect(timesOf(he.G_H5)).toEqual(grid([3], OFF_GRID));
    expect(timesOf(he.G_H6)).toEqual(grid([1, 2, 12], [1, 2, 7, 12, 22, 38, 59]));
  });

  it('holds hours 1, 2 and 12 in every pattern (G-H1, G-H2, G-H4, G-H6; P-c)', () => {
    const rows = [...he.G_H1, ...he.G_H2, ...he.G_H4, ...he.G_H6];
    const union = timesOf(rows);
    const fives = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
    for (const time of grid([1, 2, 12], fives)) {
      expect(union.has(time), time).toBe(true);
    }
    for (const h of [1, 2, 12]) {
      const offGrid = rows.filter((r) => r.h === h && r.m % 5 !== 0).map((r) => r.m);
      expect(
        offGrid.some((m) => m < 20),
        `${h}: 1-19`,
      ).toBe(true);
      expect(
        offGrid.some((m) => m > 20),
        `${h}: 21-59`,
      ).toBe(true);
    }
  });

  it('gives the same time the same plain, vowelled text and status in every set', () => {
    const first = new Map<string, HeGoldenRow>();
    for (const row of he.HE_PHRASE_ROWS) {
      const seen = first.get(row.time);
      if (seen === undefined) {
        first.set(row.time, row);
      } else {
        expect(cellsOf(row), where(row)).toBe(cellsOf(seen));
      }
    }
  });
});

describe('Hebrew golden tables: the locked CONFIRMED rows (UD-11, UD-13)', () => {
  it("G-H0 is exactly the user's 9 rows, byte for byte, all confirmed", () => {
    expect(he.G_H0.map((row) => row.time)).toEqual(LOCKED_USER_ROWS.map(([time]) => time));
    for (const [time, hex] of LOCKED_USER_ROWS) {
      const row = he.G_H0.find((r) => r.time === time);
      expect(row?.plain, time).toBe(fromCodePoints(hex));
      expect(row?.status, time).toBe('confirmed');
    }
  });

  it('G-H3 locks the :25 / :35 asymmetry for every hour', () => {
    for (const row of he.G_H3) {
      const hour = heReference(row.h, 0).plain;
      if (row.m === 25) {
        expect(row.plain, where(row)).toBe(`${hour} עשרים וחמש`);
      } else {
        expect(row.plain, where(row)).toMatch(/^עשרים וחמישה ל\S/u);
      }
    }
  });

  it('keeps :30 as "<hour> וחצי" for every hour, all confirmed since R1', () => {
    for (const row of he.G_H2.filter((r) => r.m === 30)) {
      expect(row.plain, where(row)).toBe(`${heReference(row.h, 0).plain} וחצי`);
      expect(row.status, where(row)).toBe('confirmed');
    }
  });
});

describe('Hebrew golden tables against the reference model (BR-4H, C-12)', () => {
  it('G-H0 to G-H6 equal the reference: plain text, status and reasons', () => {
    for (const row of he.HE_PHRASE_ROWS) {
      const ref = heReference(row.h, row.m);
      expect(row.plain, where(row)).toBe(ref.plain);
      expect(row.status, where(row)).toBe(ref.status);
      expect(row.reasons, where(row)).toEqual(ref.reasons);
    }
  });

  it('G-H7 sentences are "השעה " + the phrase, with the phrase status', () => {
    for (const row of he.HE_SENTENCE_ROWS) {
      const ref = heReference(row.h, row.m);
      expect(row.plain, where(row)).toBe(heReferenceSentence(row.h, row.m));
      expect(row.status, where(row)).toBe(ref.status);
      expect(row.reasons, where(row)).toEqual(ref.reasons);
    }
  });

  it('contains every AC-046 example with the same plain text', () => {
    const byTime = new Map(he.HE_PHRASE_ROWS.map((r): [string, string] => [r.time, r.plain]));
    for (const example of AC046_ROWS) {
      expect(byTime.get(example.time), example.time).toBe(example.plain);
    }
  });
});

describe('Hebrew golden tables: AC-047 scans', () => {
  it('every phrase passes the AC-047 positive and negative checks', () => {
    for (const row of he.HE_PHRASE_ROWS) {
      expect(ac047Violations(row.h, row.m, row.plain), where(row)).toEqual([]);
    }
    for (const row of he.HE_SENTENCE_ROWS) {
      const phrase = row.plain.slice(SENTENCE_PREFIX.length);
      expect(row.plain.startsWith(SENTENCE_PREFIX), where(row)).toBe(true);
      expect(ac047Violations(row.h, row.m, phrase), where(row)).toEqual([]);
    }
  });

  it('never holds the wrong side of a PRD agreement error', () => {
    for (const wrong of PRD_WRONG_PHRASES) {
      for (const row of he.HE_PHRASE_ROWS.filter((r) => r.time === wrong.time)) {
        expect(row.plain, where(row)).not.toBe(wrong.wrong);
        expect(row.plain, where(row)).toBe(wrong.correct);
      }
    }
  });
});

describe('Hebrew golden tables: niqqud and hygiene (DM-A6, AC-048, API_SPEC 2.7)', () => {
  it('stripping the niqqud from the vowelled cell gives exactly the plain cell', () => {
    for (const row of ALL_ROWS) {
      expect(text.stripNiqqudRef(row.vowelled), where(row)).toBe(row.plain);
    }
  });

  it('plain has no marks; vowelled differs from plain, is NFC and marks every word', () => {
    for (const row of ALL_ROWS) {
      expect(text.hasMark(row.plain), where(row)).toBe(false);
      expect(row.vowelled, where(row)).not.toBe(row.plain);
      expect(row.vowelled, where(row)).toBe(row.vowelled.normalize('NFC'));
      expect(text.unmarkedWords(row.vowelled), where(row)).toEqual([]);
    }
  });

  it('is clean: trimmed, single-spaced, no Latin letters, no bidi controls', () => {
    for (const row of ALL_ROWS) {
      expect(text.hygieneProblems(row.plain, 'he'), where(row)).toEqual([]);
      expect(text.hygieneProblems(row.vowelled, 'he'), where(row)).toEqual([]);
    }
  });
});
