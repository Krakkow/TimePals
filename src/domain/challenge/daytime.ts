// 24-hour times, durations and degrees for the Band C challenge track. A "day minute" is
// 0..1439 (00:00..23:59); a duration is a whole number of minutes.
import { fromMinutesOfCycle } from '../time/time.ts';
import type { Time12 } from '../types.ts';

export const DAY = 1440;

export type DayPeriod = 'night' | 'morning' | 'noon' | 'afternoon' | 'evening';

/** n taken mod 1440. */
export function wrapDay(n: number): number {
  return ((Math.trunc(n) % DAY) + DAY) % DAY;
}

/** "HH:MM", always two-digit hours (07:05, 00:15, 19:45). */
export function format24(dayMinute: number): string {
  const d = wrapDay(dayMinute);
  return `${String(Math.floor(d / 60)).padStart(2, '0')}:${String(d % 60).padStart(2, '0')}`;
}

/** The analog face of a day minute (13:20 and 01:20 both show 1:20). */
export function toTime12(dayMinute: number): Time12 {
  return fromMinutesOfCycle(wrapDay(dayMinute));
}

export function isPm(dayMinute: number): boolean {
  return wrapDay(dayMinute) >= 720;
}

/** Day minute of a 12-hour face time plus AM/PM (12:10 AM is 00:10, 12:10 PM is 12:10). */
export function fromTime12(t: Time12, pm: boolean): number {
  return (t.h % 12) * 60 + t.m + (pm ? 720 : 0);
}

/** night 21:00–04:59, morning 05:00–11:59, noon 12:00–13:59, afternoon 14:00–16:59, evening 17:00–20:59. */
export function dayPeriod(dayMinute: number): DayPeriod {
  const h = Math.floor(wrapDay(dayMinute) / 60);
  if (h < 5 || h >= 21) {
    return 'night';
  }
  if (h < 12) {
    return 'morning';
  }
  if (h < 14) {
    return 'noon';
  }
  return h < 17 ? 'afternoon' : 'evening';
}

export type Parsed<T> = { ok: true; value: T } | { ok: false };

const NO: { ok: false } = { ok: false };

/** "19:45", "7:45", "0:15", "00:15". Hours 0–23, minutes 00–59. */
export function parse24(input: string): Parsed<number> {
  const m = /^(\d{1,2}):(\d{2})$/u.exec(input.replace(/\s+/gu, ''));
  if (m === null) {
    return NO;
  }
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h > 23 || min > 59 ? NO : { ok: true, value: h * 60 + min };
}

/** A duration typed as "H:MM" (1:37) or as plain minutes (97). */
export function parseDuration(input: string): Parsed<number> {
  const s = input.replace(/\s+/gu, '');
  if (/^\d{1,4}$/u.test(s)) {
    return { ok: true, value: Number(s) };
  }
  const m = /^(\d{1,2}):(\d{2})$/u.exec(s);
  if (m === null || Number(m[2]) > 59) {
    return NO;
  }
  return { ok: true, value: Number(m[1]) * 60 + Number(m[2]) };
}

/** Degrees as a whole number or with one decimal (".5", "137.5", "90"). */
export function parseDegrees(input: string): Parsed<number> {
  const s = input.replace(/\s+/gu, '').replace(',', '.');
  if (!/^(?:\d{1,3}(?:\.\d)?|\.\d)$/u.test(s)) {
    return NO;
  }
  return { ok: true, value: Number(s) };
}

/** Hours and minutes of a duration (97 → { h: 1, m: 37 }). */
export function splitDuration(minutes: number): { h: number; m: number } {
  return { h: Math.floor(minutes / 60), m: minutes % 60 };
}

/** The smaller angle between the hands at a time, in 0..180 (multiples of 0.5). */
export function handAngle(t: Time12): number {
  const d = Math.abs(30 * (t.h % 12) + 0.5 * t.m - 6 * t.m);
  return Math.min(d, 360 - d);
}
