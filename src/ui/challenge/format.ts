// Formatting for the Band C challenge track: 24-hour times, durations, degrees, AM/PM.
import {
  dayPeriod,
  format24,
  isPm,
  splitDuration,
  toTime12,
  type ChallengeQuestion,
  type Expected,
  type Step,
  type StepValue,
} from '../../domain/challenge/index.ts';
import { isolateLtr } from '../../domain/locale/locale.ts';
import type { MessageKey } from '../../i18n/messages/en.ts';
import type { Translator } from '../i18n/translate.ts';

/** Keeps a numeric run in reading order inside Hebrew text. */
const ltr = (i18n: Translator, s: string): string => (i18n.lang === 'he' ? isolateLtr(s) : s);

export function time24(i18n: Translator, dayMinute: number): string {
  return ltr(i18n, format24(dayMinute));
}

export function duration(i18n: Translator, minutes: number): string {
  const { h, m } = splitDuration(minutes);
  if (h === 0) {
    return i18n.t('cx.dur.m', { m });
  }
  return m === 0 ? i18n.t('cx.dur.h', { h }) : i18n.t('cx.dur.hm', { h, m });
}

export function degrees(i18n: Translator, value: number): string {
  return ltr(i18n, `${value}°`);
}

export function period(i18n: Translator, dayMinute: number): string {
  return i18n.t(`cx.period.${dayPeriod(dayMinute)}` as MessageKey);
}

/** "7:45 PM" in English, "7:45 בערב" in Hebrew. */
export function time12WithPeriod(i18n: Translator, dayMinute: number): string {
  return i18n.t(isPm(dayMinute) ? 'cx.time.pm' : 'cx.time.am', {
    time: i18n.digital(toTime12(dayMinute)),
    period: period(i18n, dayMinute),
  });
}

function stepValue(i18n: Translator, v: StepValue): string | number {
  if (typeof v === 'number') {
    return v;
  }
  if ('t24' in v) {
    return time24(i18n, v.t24);
  }
  if ('dur' in v) {
    return duration(i18n, v.dur);
  }
  return i18n.digital(v.t12);
}

export function stepText(i18n: Translator, s: Step): string {
  const vars: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(s.vars)) {
    vars[k] = stepValue(i18n, v);
  }
  return i18n.t(s.key as MessageKey, vars);
}

/** The right answer, as shown after a miss. */
export function answerText(i18n: Translator, q: ChallengeQuestion, e: Expected): string {
  switch (e.kind) {
    case 'tap':
      return ltr(i18n, String(e.n));
    case 'time12':
      return i18n.digital(e.time);
    case 'time24':
      return q.kind === 'from24'
        ? `${time24(i18n, e.dayMinute)} (${time12WithPeriod(i18n, e.dayMinute)})`
        : time24(i18n, e.dayMinute);
    case 'duration': {
      const { h, m } = splitDuration(e.minutes);
      return `${ltr(i18n, `${h}:${String(m).padStart(2, '0')}`)} (${duration(i18n, e.minutes)})`;
    }
    case 'degrees':
      return degrees(i18n, e.value);
  }
}
