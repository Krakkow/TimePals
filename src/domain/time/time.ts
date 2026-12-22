// Time basics (API_SPEC 2.1). 12:00 is { h: 12, m: 0 }; never "0:00" (BR-3).
import type { Hour12, Minute, Time12 } from '../types.ts';

export function isHour12(h: unknown): h is Hour12 {
  return typeof h === 'number' && Number.isInteger(h) && h >= 1 && h <= 12;
}

export function isMinute(m: unknown): m is Minute {
  return typeof m === 'number' && Number.isInteger(m) && m >= 0 && m <= 59;
}

/** Builds a Time12; throws RangeError unless h ∈ 1..12 and m ∈ 0..59 (integers). */
export function time(h: number, m: number): Time12 {
  if (!isHour12(h)) {
    throw new RangeError(`hour must be an integer in 1..12, got ${h}`);
  }
  if (!isMinute(m)) {
    throw new RangeError(`minute must be an integer in 0..59, got ${m}`);
  }
  return { h, m };
}

export function isTime12(x: unknown): x is Time12 {
  if (typeof x !== 'object' || x === null) {
    return false;
  }
  const r = x as Record<string, unknown>;
  return isHour12(r['h']) && isMinute(r['m']);
}

export function equalTime(a: Time12, b: Time12): boolean {
  return a.h === b.h && a.m === b.m;
}

/** Result in [0, 360). */
export function normalizeAngle(deg: number): number {
  const r = deg % 360;
  const n = r < 0 ? r + 360 : r;
  return n === 0 ? 0 : n; // avoid -0
}

/** Rounds x.5 up (towards +∞), like BR-6. */
export function roundHalfUp(x: number): number {
  return Math.floor(x + 0.5);
}

/** (h mod 12) * 60 + m, in 0..719. */
export function toMinutesOfCycle(t: Time12): number {
  return (t.h % 12) * 60 + t.m;
}

/** n taken mod 720; 0 → 12:00. */
export function fromMinutesOfCycle(n: number): Time12 {
  const k = ((Math.trunc(n) % 720) + 720) % 720;
  const h = Math.floor(k / 60);
  return time(h === 0 ? 12 : h, k % 60);
}

export function nextHour(h: Hour12): Hour12 {
  return h === 12 ? 1 : ((h + 1) as Hour12);
}

export function prevHour(h: Hour12): Hour12 {
  return h === 1 ? 12 : ((h - 1) as Hour12);
}

/** 720 times, order 1:00, 1:01 … 12:59. */
export function allTimes(): Time12[] {
  const out: Time12[] = [];
  for (let h = 1; h <= 12; h += 1) {
    for (let m = 0; m < 60; m += 1) {
      out.push(time(h, m));
    }
  }
  return out;
}

/** "H:MM". */
export function formatDigital(t: Time12): string {
  return `${t.h}:${String(t.m).padStart(2, '0')}`;
}

/** Circular distance between two times over the 720-minute dial. */
export function dist720(a: Time12, b: Time12): number {
  const d = Math.abs(toMinutesOfCycle(a) - toMinutesOfCycle(b));
  return Math.min(d, 720 - d);
}

/** Circular distance between two minute values (may be fractional) over 60. */
export function dist60(a: number, b: number): number {
  const d = Math.abs(a - b) % 60;
  return Math.min(d, 60 - d);
}
