// Minute and hour hand reading, dragging, snapping and keyboard steps (API_SPEC 2.4–2.6).
import type { Granularity, Hand, Hour12, Minute, Time12 } from '../types.ts';
import { nextHour, normalizeAngle, prevHour, roundHalfUp, time } from './time.ts';

/** roundHalfUp(normalizeAngle(angle) / 6) mod 60. */
export function angleToMinute(angle: number): Minute {
  return roundHalfUp(normalizeAngle(angle) / 6) % 60;
}

/** Snaps a minute to the g grid; 60 becomes 0 with a carry (passing 12 clockwise). */
export function snap(minute: Minute, g: Granularity): { minute: Minute; carry: 0 | 1 } {
  const s = roundHalfUp(minute / g) * g;
  return s === 60 ? { minute: 0, carry: 1 } : { minute: s, carry: 0 };
}

export function snapTime(t: Time12, g: Granularity): Time12 {
  const s = snap(t.m, g);
  return time(s.carry === 1 ? nextHour(t.h) : t.h, s.minute);
}

/** Moves the minute along the shortest circular path, applying BR-7 at each step. */
export function applyMinuteDrag(t: Time12, nextMinute: Minute): Time12 {
  const delta = (((nextMinute - t.m) % 60) + 60) % 60;
  if (delta === 0) {
    return t;
  }
  let h: Hour12 = t.h;
  if (delta <= 30) {
    if (t.m + delta >= 60) {
      h = nextHour(h);
    }
  } else if (t.m - (60 - delta) < 0) {
    h = prevHour(h);
  }
  return time(h, nextMinute);
}

export function releaseMinuteHand(t: Time12, releaseAngle: number, g: Granularity): Time12 {
  return snapTime(applyMinuteDrag(t, angleToMinute(releaseAngle)), g);
}

/** The hour whose BR-2 angle is circularly closest to the release angle; ties go clockwise. */
export function releaseHourHand(releaseAngle: number, m: Minute): Hour12 {
  const k = roundHalfUp(normalizeAngle(releaseAngle - 0.5 * m) / 30) % 12;
  return (k === 0 ? 12 : k) as Hour12;
}

/** Keyboard and nudge step (BR-8). dir 1 = clockwise. */
export function keyStep(t: Time12, hand: Hand, dir: 1 | -1, g: Granularity): Time12 {
  if (hand === 'hour') {
    return time(dir === 1 ? nextHour(t.h) : prevHour(t.h), t.m);
  }
  let target: number;
  if (t.m % g === 0) {
    target = t.m + dir * g;
  } else {
    target = dir === 1 ? Math.ceil(t.m / g) * g : Math.floor(t.m / g) * g;
  }
  let h: Hour12 = t.h;
  if (target >= 60) {
    h = nextHour(h);
    target -= 60;
  } else if (target < 0) {
    h = prevHour(h);
    target += 60;
  }
  return time(h, target);
}
