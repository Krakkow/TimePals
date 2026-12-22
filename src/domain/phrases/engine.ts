// Time in words (API_SPEC 2.7; BR-4, BR-4H). The Hebrew engine is table-driven: every Hebrew
// word comes from the rules data, so the reviewer's decisions change data, not code.
import { assertTime } from '../time/assert.ts';
import { nextHour } from '../time/time.ts';
import type { BandPreset, Hour12, Minute, Time12 } from '../types.ts';
import type { EnPhraseRules, HePhraseRules, PhraseRow, PhraseRules, PhraseStyle } from './rules.ts';

const NIQQUD = /[\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]/gu;

/** Removes cantillation and vowel points; keeps letters, maqaf and punctuation. Idempotent. */
export function stripNiqqud(s: string): string {
  return s.replace(NIQQUD, '');
}

function need<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new RangeError(`phrase rules have no ${what}`);
  }
  return value;
}

/** The rule row used for minute m (API_SPEC 2.7 lookup order). */
export function heRowFor(rules: HePhraseRules, m: Minute): PhraseRow {
  if (m === 0) {
    return rules.oClock;
  }
  const fixed = rules.fixedMinutes[String(m)];
  if (fixed !== undefined) {
    return fixed;
  }
  const range = rules.countUp.find((r) => r.from <= m && m <= r.to);
  return need(range, `countUp range for ${m}`).row;
}

function fillHe(rules: HePhraseRules, t: Time12): string {
  const template = heRowFor(rules, t.m).template;
  return template.replace(/\{(hour|toNextHour|n|nWithVav)\}/gu, (_, name: string) => {
    switch (name) {
      case 'hour':
        return need(rules.hours[String(t.h)], `hour ${t.h}`).word;
      case 'toNextHour':
        return need(rules.hoursWithLamed[String(nextHour(t.h))], `lamed hour ${nextHour(t.h)}`);
      case 'n':
        return need(rules.minuteNumbers[String(t.m)], `minute number ${t.m}`);
      default:
        return need(rules.minuteNumbersWithVav[String(t.m)], `minute number with vav ${t.m}`);
    }
  });
}

/** The hours whose words a Hebrew phrase uses (C-12). */
export function heHoursUsed(rules: HePhraseRules, t: Time12): Hour12[] {
  const template = heRowFor(rules, t.m).template;
  const used: Hour12[] = [];
  if (template.includes('{hour}')) {
    used.push(t.h);
  }
  if (template.includes('{toNextHour}')) {
    used.push(nextHour(t.h));
  }
  return used;
}

/** 'provisional' if the minute row or any hour word used is provisional (DATA_MODEL §7, C-12). */
export function phraseStatus(rules: HePhraseRules, t: Time12): 'confirmed' | 'provisional' {
  const statuses = [heRowFor(rules, t.m).status];
  for (const h of heHoursUsed(rules, t)) {
    statuses.push(need(rules.hours[String(h)], `hour ${h}`).status);
  }
  return statuses.every((s) => s === 'confirmed') ? 'confirmed' : 'provisional';
}

function amountEn(rules: EnPhraseRules, n: number): string {
  const word = need(rules.minuteNumbers[String(n)], `English number ${n}`);
  if (n % 5 === 0) {
    return word;
  }
  return n === 1 ? `${word} minute` : `${word} minutes`;
}

function formatEn(rules: EnPhraseRules, t: Time12): string {
  const hour = need(rules.hours[String(t.h)], `hour ${t.h}`);
  const next = need(rules.hours[String(nextHour(t.h))], `hour ${nextHour(t.h)}`);
  if (t.m === 0) {
    return `${hour} o'clock`;
  }
  if (t.m === 15) {
    return `quarter past ${hour}`;
  }
  if (t.m === 30) {
    return `half past ${hour}`;
  }
  if (t.m === 45) {
    return `quarter to ${next}`;
  }
  if (t.m < 30) {
    return `${amountEn(rules, t.m)} past ${hour}`;
  }
  return `${amountEn(rules, 60 - t.m)} to ${next}`;
}

export function formatTimeWords(t: Time12, rules: PhraseRules, style: PhraseStyle = {}): string {
  assertTime(t);
  if (rules.lang === 'en') {
    return formatEn(rules, t);
  }
  let vowelled = fillHe(rules, t).normalize('NFC');
  if (style.form === 'sentence') {
    vowelled = `${rules.sentencePrefix} ${vowelled}`.normalize('NFC');
  }
  return style.niqqud === true ? vowelled : stripNiqqud(vowelled);
}

/** The only call the UI uses for on-screen phrases. */
export function displayTimeWords(
  t: Time12,
  rules: PhraseRules,
  preset: Pick<BandPreset, 'showNiqqud'>,
  form?: 'phrase' | 'sentence',
): string {
  return formatTimeWords(
    t,
    rules,
    form === undefined ? { niqqud: preset.showNiqqud } : { form, niqqud: preset.showNiqqud },
  );
}
