// Phrase rule validation (DATA_MODEL §7 "Validation rules", error code `phraseRules`).
import { allTimes, formatDigital } from '../time/time.ts';
import { formatTimeWords, phraseStatus, stripNiqqud } from './engine.ts';
import type { PhraseRules } from './rules.ts';

const MINUTE_NOUN = /(^| |ו)(דקה|דקות)( |$)/u;

/** Returns a list of problems (empty = valid). `release` also rejects provisional rows (R-22). */
export function validatePhraseRules(rules: PhraseRules, release = false): string[] {
  const problems: string[] = [];
  const seen = new Map<string, string>();
  for (const t of allTimes()) {
    const at = formatDigital(t);
    let plain: string;
    try {
      plain = formatTimeWords(t, rules);
    } catch (error) {
      problems.push(`${at}: ${(error as Error).message}`);
      continue;
    }
    const other = seen.get(plain);
    if (other !== undefined) {
      problems.push(`${at}: same phrase as ${other} ("${plain}")`);
    }
    seen.set(plain, at);
    if (plain !== plain.trim() || plain.includes('  ')) {
      problems.push(`${at}: spacing`);
    }
    if (rules.lang === 'he') {
      const vowelled = formatTimeWords(t, rules, { niqqud: true });
      if (stripNiqqud(vowelled) !== plain) {
        problems.push(`${at}: plain is not strip(vowelled)`);
      }
      if (t.m % 5 === 0 && MINUTE_NOUN.test(plain)) {
        problems.push(`${at}: a multiple of five uses דקה/דקות (UD-13)`);
      }
      for (const banned of rules.forbidden) {
        if (plain.includes(banned)) {
          problems.push(`${at}: forbidden form "${banned}"`);
        }
      }
      if (release && phraseStatus(rules, t) === 'provisional') {
        problems.push(`${at}: provisional (R-22)`);
      }
    }
  }
  return problems;
}
