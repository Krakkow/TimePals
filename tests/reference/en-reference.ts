// Independent English reference model (TASK-050; BR-4; AC-045; RISK-02; TEST_STRATEGY §6.1).
//
// Written straight from the BR-4 text. Test-only: it imports nothing from src/, and src/
// must never import it. The future engine (TASK-059) is checked against this model for all
// 720 times, and this model is checked against the hand-written tables G-E1 to G-E6.
//
// BR-4: m = 0 "H o'clock"; 15 "quarter past H"; 30 "half past H"; 45 "quarter to H+1".
// Other m in 1..29: "N past H" (N = five, ten, twenty, twenty-five for multiples of 5,
// otherwise "m minute(s)"). Other m in 31..59: the same with 60 - m, "to H+1". 12 wraps to 1.
import { assertValidTime, nextHour } from './time.ts';

const HOUR_WORDS: Readonly<Record<number, string>> = {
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

const SMALL_NUMBERS: Readonly<Record<number, string>> = {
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
  13: 'thirteen',
  14: 'fourteen',
  15: 'fifteen',
  16: 'sixteen',
  17: 'seventeen',
  18: 'eighteen',
  19: 'nineteen',
};

function lookup(table: Readonly<Record<number, string>>, key: number): string {
  const value = table[key];
  if (value === undefined) {
    throw new RangeError(`no English word for ${key}`);
  }
  return value;
}

/** 1..29 in words, hyphenated above twenty ("twenty-nine"). */
function numberWord(n: number): string {
  if (n < 20) {
    return lookup(SMALL_NUMBERS, n);
  }
  return n === 20 ? 'twenty' : `twenty-${lookup(SMALL_NUMBERS, n - 20)}`;
}

/** The "N" of BR-4: a bare word for multiples of five, otherwise "n minute(s)". */
function amount(n: number): string {
  if (n % 5 === 0) {
    return numberWord(n);
  }
  return n === 1 ? 'one minute' : `${numberWord(n)} minutes`;
}

export function enReference(h: number, m: number): string {
  assertValidTime(h, m);
  const hour = lookup(HOUR_WORDS, h);
  const next = lookup(HOUR_WORDS, nextHour(h));
  if (m === 0) {
    return `${hour} o'clock`;
  }
  if (m === 15) {
    return `quarter past ${hour}`;
  }
  if (m === 30) {
    return `half past ${hour}`;
  }
  if (m === 45) {
    return `quarter to ${next}`;
  }
  if (m < 30) {
    return `${amount(m)} past ${hour}`;
  }
  return `${amount(60 - m)} to ${next}`;
}
