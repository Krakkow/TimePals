// Level time sets and tiers (API_SPEC 2.9; DATA_MODEL §7 LevelConfig).
import { time } from '../time/time.ts';
import type { LevelConfig, Minute, MinuteSet, Tier, Time12, TimeSetSpec } from '../types.ts';

export function timeSetFrom(spec: TimeSetSpec): Time12[] {
  if (spec.kind !== 'minutes') {
    throw new RangeError('L0 uses clock parts, not a time set');
  }
  const minutes = [...spec.minutes].sort((a, b) => a - b);
  const out: Time12[] = [];
  for (let h = 1; h <= 12; h += 1) {
    for (const m of minutes) {
      out.push(time(h, m));
    }
  }
  return out;
}

export function minuteSetHas(set: MinuteSet, m: Minute): boolean {
  if ('minutes' in set) {
    return set.minutes.includes(m);
  }
  return set.kind === 'multipleOf5' ? m % 5 === 0 : m % 5 !== 0;
}

export function tierOf(level: LevelConfig, t: Time12): Tier | null {
  if (level.tiers === null) {
    return null;
  }
  if (minuteSetHas(level.tiers.core, t.m)) {
    return 'core';
  }
  return level.tiers.lower !== null && minuteSetHas(level.tiers.lower, t.m) ? 'lower' : null;
}

/** The distinct minute values of a time set, ascending. */
export function minutesOf(set: readonly Time12[]): Minute[] {
  return [...new Set(set.map((t) => t.m))].sort((a, b) => a - b);
}
