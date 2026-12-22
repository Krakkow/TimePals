// Test-side text helpers: niqqud stripping and phrase hygiene (TASK-051; API_SPEC 2.7;
// DATA_MODEL §7; TEST_STRATEGY §6.1 "niqqud invariants" and "hygiene").
//
// Written from the API_SPEC 2.7 contract, independently of the future src/domain stripNiqqud.

/** API_SPEC 2.7: U+0591-U+05BD, U+05BF, U+05C1-U+05C2, U+05C4-U+05C5, U+05C7. Maqaf stays. */
const STRIPPED_MARKS = /[\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]/gu;
const ANY_MARK = /[\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]/u;
const HEBREW_LETTER = /[\u05D0-\u05EA]/u;
const LATIN_LETTER = /[A-Za-z]/u;
const BIDI_CONTROL = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/u;
const NON_SPACE_WHITESPACE = /[^\S ]/u;

export function stripNiqqudRef(text: string): string {
  return text.replace(STRIPPED_MARKS, '');
}

export function hasMark(text: string): boolean {
  return ANY_MARK.test(text);
}

/** Every Hebrew word of a vowelled text carries at least one mark (DATA_MODEL §7 heuristic). */
export function unmarkedWords(vowelled: string): string[] {
  const words = vowelled.split(' ');
  return words.filter((word) => HEBREW_LETTER.test(word) && !hasMark(word));
}

/** Hygiene problems of one phrase (TEST_STRATEGY §6.1); an empty list means clean. */
export function hygieneProblems(text: string, lang: 'en' | 'he'): string[] {
  const problems: string[] = [];
  if (text === '' || text !== text.trim()) {
    problems.push('empty or not trimmed');
  }
  if (text.includes('  ') || NON_SPACE_WHITESPACE.test(text)) {
    problems.push('not single-spaced');
  }
  if (BIDI_CONTROL.test(text)) {
    problems.push('bidi control character');
  }
  if (lang === 'he' && LATIN_LETTER.test(text)) {
    problems.push('Latin letter in Hebrew');
  }
  if (lang === 'en' && HEBREW_LETTER.test(text)) {
    problems.push('Hebrew letter in English');
  }
  return problems;
}
