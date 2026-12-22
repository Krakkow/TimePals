// Independent Hebrew reference model (TASK-051; BR-4H; PRD §11.1; DATA_MODEL §7 (C-12);
// TEST_STRATEGY §6.1 "test-side reference generator").
//
// Independence rules:
// - test-only code: it imports nothing from src/, and src/ must never import it;
// - a plain switch over the PRD §11.1 templates, not a table-driven engine, so a mistake in
//   the engine's lookup order or in content/data/phrases/he.json is not mirrored here;
// - plain text only. The vowelled text is hand-written in tests/golden and reviewed by the
//   user (UD-6, UD-12); it is not generated here.
//
// Status per line (DATA_MODEL §7, C-12 resolved): a line is provisional if its minute rule
// or any hour word it uses is provisional. Provisional today:
//   ':00' the o'clock form ("שלוש" vs "שלוש בדיוק", PRD §11.1 last ambiguity row);
//   'P-a' the :20 form; 'P-b' every minute that is not a multiple of five;
//   'P-c' the hour words of hours 1, 2 and 12 (incl. the "שתים עשרה" spelling, OQ-13).
// A "to" phrase uses only the next hour's word: 2:45 "רבע לשלוש" is confirmed, while
// 11:45 "רבע לשתים עשרה" and 12:45 "רבע לאחת" are P-c.
//
// R1 (2026-12-22): the reviewer confirmed all four (docs/review/R1-hebrew-golden.md, Results),
// so every line is now confirmed. The reasons stay modelled, so a future open question can be
// reopened by taking its token out of RESOLVED.
import { assertValidTime, nextHour } from './time.ts';

export type RowStatus = 'confirmed' | 'provisional';
export type ProvisionalReason = ':00' | 'P-a' | 'P-b' | 'P-c';

export interface HeReferenceResult {
  readonly plain: string;
  readonly status: RowStatus;
  /** In this order: ':00', 'P-a', 'P-b', 'P-c'. Empty when the line is confirmed. */
  readonly reasons: readonly ProvisionalReason[];
}

/** PRD §11.1 HOUR(h), feminine absolute. */
const HOUR: Readonly<Record<number, string>> = {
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

/** PRD §11.1 "ל" + HOUR, copied from the table rather than computed. */
const TO_HOUR: Readonly<Record<number, string>> = {
  1: 'לאחת',
  2: 'לשתיים',
  3: 'לשלוש',
  4: 'לארבע',
  5: 'לחמש',
  6: 'לשש',
  7: 'לשבע',
  8: 'לשמונה',
  9: 'לתשע',
  10: 'לעשר',
  11: 'לאחת עשרה',
  12: 'לשתים עשרה',
};

/** PRD §11.1 MIN(n), n = 1..19 and not a multiple of five (P-b). */
const MIN: Readonly<Record<number, string>> = {
  1: 'דקה',
  2: 'שתי דקות',
  3: 'שלוש דקות',
  4: 'ארבע דקות',
  6: 'שש דקות',
  7: 'שבע דקות',
  8: 'שמונה דקות',
  9: 'תשע דקות',
  11: 'אחת עשרה דקות',
  12: 'שתים עשרה דקות',
  13: 'שלוש עשרה דקות',
  14: 'ארבע עשרה דקות',
  16: 'שש עשרה דקות',
  17: 'שבע עשרה דקות',
  18: 'שמונה עשרה דקות',
  19: 'תשע עשרה דקות',
};

/** PRD §11.1 TENS(m), by the tens digit. */
const TENS: Readonly<Record<number, string>> = {
  2: 'עשרים',
  3: 'שלושים',
  4: 'ארבעים',
  5: 'חמישים',
};

/** PRD §11.1 UNIT(m), feminine, used after "ו" (22 is "עשרים ושתיים", never "ושתי"). */
const UNIT: Readonly<Record<number, string>> = {
  1: 'אחת',
  2: 'שתיים',
  3: 'שלוש',
  4: 'ארבע',
  6: 'שש',
  7: 'שבע',
  8: 'שמונה',
  9: 'תשע',
};

/** Hours whose word is provisional (P-c; DATA_MODEL §7 hour-word status). */
const PROVISIONAL_HOURS: ReadonlySet<number> = new Set([1, 2, 12]);

/** Provisional reasons the reviewer has settled (R1, 2026-12-22). */
const RESOLVED: ReadonlySet<ProvisionalReason> = new Set([':00', 'P-a', 'P-b', 'P-c']);

function lookup(table: Readonly<Record<number, string>>, key: number): string {
  const value = table[key];
  if (value === undefined) {
    throw new RangeError(`no Hebrew word for ${key}`);
  }
  return value;
}

interface Built {
  readonly plain: string;
  /** The hour whose word the phrase uses: h, or the next hour for a "to" phrase. */
  readonly hourUsed: number;
  readonly minuteReason: ProvisionalReason | null;
}

function build(h: number, m: number): Built {
  const hour = lookup(HOUR, h);
  const next = nextHour(h);
  const toNext = lookup(TO_HOUR, next);
  switch (m) {
    case 0:
      return { plain: hour, hourUsed: h, minuteReason: ':00' };
    case 5:
      return { plain: `${hour} וחמישה`, hourUsed: h, minuteReason: null };
    case 10:
      return { plain: `${hour} ועשרה`, hourUsed: h, minuteReason: null };
    case 15:
      return { plain: `${hour} ורבע`, hourUsed: h, minuteReason: null };
    case 20:
      return { plain: `${hour} ועשרים`, hourUsed: h, minuteReason: 'P-a' };
    case 25:
      return { plain: `${hour} עשרים וחמש`, hourUsed: h, minuteReason: null };
    case 30:
      return { plain: `${hour} וחצי`, hourUsed: h, minuteReason: null };
    case 35:
      return { plain: `עשרים וחמישה ${toNext}`, hourUsed: next, minuteReason: null };
    case 40:
      return { plain: `עשרים ${toNext}`, hourUsed: next, minuteReason: null };
    case 45:
      return { plain: `רבע ${toNext}`, hourUsed: next, minuteReason: null };
    case 50:
      return { plain: `עשרה ${toNext}`, hourUsed: next, minuteReason: null };
    case 55:
      return { plain: `חמישה ${toNext}`, hourUsed: next, minuteReason: null };
    default:
      break;
  }
  // P-b: count up from the hour, never "ל...".
  if (m < 20) {
    return { plain: `${hour} ו${lookup(MIN, m)}`, hourUsed: h, minuteReason: 'P-b' };
  }
  const tens = lookup(TENS, Math.floor(m / 10));
  const unit = lookup(UNIT, m % 10);
  return { plain: `${hour} ${tens} ו${unit}`, hourUsed: h, minuteReason: 'P-b' };
}

/** The phrase form of BR-4H (no "השעה" prefix) with its status and provisional reasons. */
export function heReference(h: number, m: number): HeReferenceResult {
  assertValidTime(h, m);
  const built = build(h, m);
  const reasons: ProvisionalReason[] = [];
  if (built.minuteReason !== null) {
    reasons.push(built.minuteReason);
  }
  if (PROVISIONAL_HOURS.has(built.hourUsed)) {
    reasons.push('P-c');
  }
  const open = reasons.filter((r) => !RESOLVED.has(r));
  const status: RowStatus = open.length === 0 ? 'confirmed' : 'provisional';
  return { plain: built.plain, status, reasons: open };
}

/** The sentence form (PRD §11.1 decision 7, AC-046): "השעה" + space + the phrase. */
export function heReferenceSentence(h: number, m: number): string {
  return `השעה ${heReference(h, m).plain}`;
}
