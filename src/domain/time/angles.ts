// Angles and pointer geometry (API_SPEC 2.2, 2.3).
import type { Angles, Hand, Time12 } from '../types.ts';
import { normalizeAngle } from './time.ts';

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface ClockGeometry {
  readonly center: Point;
  readonly hourLength: number;
  readonly minuteLength: number;
}

/** minute = 6m; hour = 30·(h mod 12) + 0.5m. Exact. */
export function timeToAngles(t: Time12): Angles {
  return { minute: 6 * t.m, hour: 30 * (t.h % 12) + 0.5 * t.m };
}

/** Angle of p around center, clockwise from 12 (screen y grows downward); null at the centre. */
export function pointToAngle(center: Point, p: Point): number | null {
  const dx = p.x - center.x;
  const dy = p.y - center.y;
  if (Math.hypot(dx, dy) < 1e-6) {
    return null;
  }
  const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  return normalizeAngle(Math.round(deg * 1e9) / 1e9);
}

function polar(center: Point, angle: number, length: number): Point {
  const rad = (angle * Math.PI) / 180;
  return { x: center.x + length * Math.sin(rad), y: center.y - length * Math.cos(rad) };
}

export function handTip(t: Time12, hand: Hand, g: ClockGeometry): Point {
  const a = timeToAngles(t);
  return hand === 'hour'
    ? polar(g.center, a.hour, g.hourLength)
    : polar(g.center, a.minute, g.minuteLength);
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const len2 = vx * vx + vy * vy;
  const u = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / len2));
  return distance(p, { x: a.x + u * vx, y: a.y + u * vy });
}

/** pickHand contract, API_SPEC 2.3 rules 1–6. */
export function pickHand(
  p: Point,
  t: Time12,
  g: ClockGeometry,
  tolerance: number,
  lastGrab?: { hand: Hand; point: Point },
): Hand | null {
  const hourTip = handTip(t, 'hour', g);
  const minuteTip = handTip(t, 'minute', g);
  const hourIn = distanceToSegment(p, g.center, hourTip) <= tolerance;
  const minuteIn = distanceToSegment(p, g.center, minuteTip) <= tolerance;
  if (!hourIn && !minuteIn) {
    return null;
  }
  const overlap = distanceToSegment(hourTip, g.center, minuteTip) <= tolerance;
  if (
    (overlap || (hourIn && minuteIn)) &&
    lastGrab !== undefined &&
    distance(p, lastGrab.point) <= tolerance / 2
  ) {
    return lastGrab.hand === 'hour' ? 'minute' : 'hour';
  }
  if (hourIn && minuteIn) {
    const dh = distance(p, hourTip);
    const dm = distance(p, minuteTip);
    if (Math.abs(dh - dm) < 0.5) {
      return 'minute';
    }
    return dh < dm ? 'hour' : 'minute';
  }
  return hourIn ? 'hour' : 'minute';
}
