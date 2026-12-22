// AC-047 pattern checks on plain Hebrew phrases (TASK-051; PRD §11.1; AC-047;
// TEST_STRATEGY §6.1 "AC-047 positive and negative scans").
//
// Written from the AC-047 text and the PRD §11.1 "agreement errors" table, not from any
// generator. Each violation carries a tag, so the assertions that follow provisional rules
// can be found and updated when the user answers OQ-13:
//   'BR-4H' confirmed rules and global bans; ':00' the o'clock form; 'P-a' the :20 form;
//   'P-b' minutes that are not multiples of five.
import { nextHour } from '../reference/time.ts';
import { parsePipeRows, parseTimeText } from './table.ts';

export type Ac047Tag = 'BR-4H' | ':00' | 'P-a' | 'P-b';

export interface Ac047Violation {
  readonly rule: string;
  readonly tag: Ac047Tag;
}

/** AC-047: "every hour word is one of" these (optionally prefixed by "ל"). */
const HOUR_WORD: Readonly<Record<number, string>> = {
  1: 'אחת',
  2: 'שתיים',
  3: 'שלוש',
  4: 'ארבע',
  5: 'חמש',
  6: 'שש',
  7: 'שבע',
  8: 'שמונה',
  9: 'תשע',
  10: 'עשר',
  11: 'אחת עשרה',
  12: 'שתים עשרה',
};

/** AC-047: "no phrase contains" these forms (plain text). */
export const AC047_FORBIDDEN: readonly string[] = [
  'אחד',
  'שניים',
  'שנים עשר',
  'שתיים דקות',
  'אחת דקות',
  'שתי ו',
];

/**
 * AC-047 also bans "עשרים ושתי " (written with a trailing space). This catches "ושתי" closing
 * a compound minute at a word end, also at the end of a phrase, and leaves "ושתי דקות" alone.
 */
const COMPOUND_SHTEI = /(עשרים|שלושים|ארבעים|חמישים) ושתי( |$)/u;
const LAMED_HOUR = /(^| )ל(אחת|שתיים|שתים|שלוש|ארבע|חמש|שש|שבע|שמונה|תשע|עשר)( |$)/u;
const MINUTE_NOUN = /דק(ה|ות)/u;
const TO_MINUTES: ReadonlySet<number> = new Set([35, 40, 45, 50, 55]);

/** PRD §11.1 decision 4, past side: "<hour> " + this. :20 is P-a. */
const PAST_WORD: Readonly<Record<number, string>> = {
  5: 'וחמישה',
  10: 'ועשרה',
  15: 'ורבע',
  20: 'ועשרים',
  25: 'עשרים וחמש',
  30: 'וחצי',
};

/** PRD §11.1 decision 4, to side: this + " ל<hour+1>". */
const TO_WORD: Readonly<Record<number, string>> = {
  35: 'עשרים וחמישה',
  40: 'עשרים',
  45: 'רבע',
  50: 'עשרה',
  55: 'חמישה',
};

/** AC-047 [P-b] 21-59: "<hour> <tens> ו<feminine unit>". */
const TENS_WORD: Readonly<Record<number, string>> = {
  2: 'עשרים',
  3: 'שלושים',
  4: 'ארבעים',
  5: 'חמישים',
};

const UNIT_WORD: Readonly<Record<number, string>> = {
  1: 'אחת',
  2: 'שתיים',
  3: 'שלוש',
  4: 'ארבע',
  6: 'שש',
  7: 'שבע',
  8: 'שמונה',
  9: 'תשע',
};

function wordOf(table: Readonly<Record<number, string>>, key: number): string {
  const value = table[key];
  if (value === undefined) {
    throw new RangeError(`AC-047 checks: no word for ${key}`);
  }
  return value;
}

interface ExactForm {
  readonly form: string;
  readonly tag: Ac047Tag;
}

/** The exact phrase AC-047 implies, or null for 3-19 (shape check only). */
function exactForm(h: number, m: number): ExactForm | null {
  const hour = wordOf(HOUR_WORD, h);
  const past = PAST_WORD[m];
  const to = TO_WORD[m];
  if (m === 0) {
    return { form: hour, tag: ':00' };
  }
  if (past !== undefined) {
    return { form: `${hour} ${past}`, tag: m === 20 ? 'P-a' : 'BR-4H' };
  }
  if (to !== undefined) {
    return { form: `${to} ל${wordOf(HOUR_WORD, nextHour(h))}`, tag: 'BR-4H' };
  }
  if (m === 1) {
    return { form: `${hour} ודקה`, tag: 'P-b' };
  }
  if (m === 2) {
    return { form: `${hour} ושתי דקות`, tag: 'P-b' };
  }
  if (m > 20) {
    const tens = wordOf(TENS_WORD, Math.floor(m / 10));
    const unit = wordOf(UNIT_WORD, m % 10);
    return { form: `${hour} ${tens} ו${unit}`, tag: 'P-b' };
  }
  return null;
}

/** All AC-047 violations of one plain phrase; an empty list means it passes. */
export function ac047Violations(h: number, m: number, plain: string): Ac047Violation[] {
  const found: Ac047Violation[] = [];
  const check = (ok: boolean, rule: string, tag: Ac047Tag): void => {
    if (!ok) {
      found.push({ rule, tag });
    }
  };

  for (const banned of AC047_FORBIDDEN) {
    check(!plain.includes(banned), `contains the forbidden form "${banned}"`, 'BR-4H');
  }
  check(!COMPOUND_SHTEI.test(plain), 'a compound minute ends in "ושתי"', 'BR-4H');
  const isToForm = LAMED_HOUR.test(plain);
  check(isToForm === TO_MINUTES.has(m), 'the ל-form only at :35-:55', 'BR-4H');
  if (m % 5 === 0) {
    check(!MINUTE_NOUN.test(plain), 'no דקה/דקות on a multiple of five', 'BR-4H');
  }

  const exact = exactForm(h, m);
  if (exact === null) {
    const hour = wordOf(HOUR_WORD, h);
    const shaped = plain.startsWith(`${hour} ו`) && plain.endsWith(' דקות');
    check(shaped, '3-19: "<hour> ו<count> דקות"', 'P-b');
  } else {
    check(plain === exact.form, `expected "${exact.form}"`, exact.tag);
  }
  return found;
}

/**
 * PRD §11.1 "Agreement errors the app must never produce", as exact phrases per time.
 * Columns: time | wrong | correct | tag. The "correct" side of a P-a / P-b row is provisional.
 */
const WRONG_SOURCE = `
1:15 | אחד ורבע | אחת ורבע | BR-4H
2:00 | שניים | שתיים | BR-4H
2:15 | שתי ורבע | שתיים ורבע | BR-4H
12:00 | שנים עשר | שתים עשרה | BR-4H
3:05 | שלוש וחמש | שלוש וחמישה | BR-4H
3:10 | שלוש ועשר | שלוש ועשרה | BR-4H
3:25 | שלוש ועשרים וחמש | שלוש עשרים וחמש | BR-4H
3:25 | שלוש ועשרים וחמישה | שלוש עשרים וחמש | BR-4H
3:25 | שלוש עשרים וחמישה | שלוש עשרים וחמש | BR-4H
3:35 | עשרים וחמש לארבע | עשרים וחמישה לארבע | BR-4H
3:35 | שלוש שלושים וחמש | עשרים וחמישה לארבע | BR-4H
3:50 | עשר לארבע | עשרה לארבע | BR-4H
3:55 | חמש לארבע | חמישה לארבע | BR-4H
3:20 | שלוש ועשרים דקות | שלוש ועשרים | P-a
3:01 | שלוש ואחת דקות | שלוש ודקה | P-b
3:02 | שלוש ושתיים דקות | שלוש ושתי דקות | P-b
3:07 | שלוש ושבע | שלוש ושבע דקות | P-b
3:22 | שלוש עשרים ושתי | שלוש עשרים ושתיים | P-b
3:58 | שתי דקות לארבע | שלוש חמישים ושמונה | P-b
`;

export interface WrongPhrase {
  readonly time: string;
  readonly h: number;
  readonly m: number;
  readonly wrong: string;
  readonly correct: string;
  readonly tag: Ac047Tag;
}

function parseTag(text: string): Ac047Tag {
  if (text === 'BR-4H' || text === ':00' || text === 'P-a' || text === 'P-b') {
    return text;
  }
  throw new Error(`PRD wrong-phrase table: unknown tag "${text}"`);
}

function toWrongPhrase(cells: readonly string[]): WrongPhrase {
  const [time = '', wrong = '', correct = '', tag = ''] = cells;
  const parsed = parseTimeText('PRD wrong phrases', time);
  return { time, ...parsed, wrong, correct, tag: parseTag(tag) };
}

const WRONG_CELLS = parsePipeRows('PRD wrong phrases', WRONG_SOURCE, 4);

export const PRD_WRONG_PHRASES: readonly WrongPhrase[] = WRONG_CELLS.map(toWrongPhrase);
