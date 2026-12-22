// Mistake classification (API_SPEC 2.11.2; PRD 11.2). The first matching row wins.
import { dist60, dist720, nextHour, prevHour, roundHalfUp } from '../time/time.ts';
import type { ClockPart, MistakeDiagnosis, Time12 } from '../types.ts';

type Target = Time12 | ClockPart;

function isTime(x: Target): x is Time12 {
  return 'h' in x;
}

/** The numeral nearest the minute hand: round(m/5), with 0 meaning 12. */
function numeralNear(m: number): number {
  const n = roundHalfUp(m / 5) % 12;
  return n === 0 ? 12 : n;
}

export function diagnoseTime(target: Time12, given: Time12): MistakeDiagnosis {
  const { h, m } = target;
  const hp = given.h;
  const mp = given.m;
  const before = Math.floor(m / 5);
  if (hp === (before === 0 ? 12 : before) && dist60(mp, 5 * (h % 12) + m / 12) <= 2.5) {
    return { type: 'MT-1' };
  }
  const nearHours = [h, nextHour(h), prevHour(h)];
  if (m !== 0 && m !== 30 && mp === 60 - m && nearHours.includes(hp)) {
    return { type: 'MT-5' };
  }
  if (hp === h && mp === numeralNear(m)) {
    return { type: 'MT-2' };
  }
  if (mp === m && (hp === nextHour(h) || hp === prevHour(h))) {
    return m >= 30 && hp === nextHour(h) ? { type: 'MT-3', late: true } : { type: 'MT-3' };
  }
  const d = dist720(target, given);
  if (d === 5) {
    return { type: 'MT-4' };
  }
  if (d >= 1 && d <= 4) {
    return { type: 'MT-6' };
  }
  return { type: 'MT-0' };
}

export function diagnosePart(target: ClockPart, given: ClockPart): MistakeDiagnosis {
  const hands = ['hourHand', 'minuteHand'];
  if (hands.includes(target.kind) && hands.includes(given.kind) && target.kind !== given.kind) {
    return { type: 'MT-7' };
  }
  return { type: 'MT-0' };
}

/** Called only for a judged, incorrect answer. */
export function diagnoseMistake(target: Target, given: Target): MistakeDiagnosis {
  if (isTime(target) && isTime(given)) {
    return diagnoseTime(target, given);
  }
  if (!isTime(target) && !isTime(given)) {
    return diagnosePart(target, given);
  }
  throw new TypeError('target and given must be the same kind');
}
