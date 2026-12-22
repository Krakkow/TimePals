// API_SPEC 2.1–2.6 and 2.8 tables (AC-001, AC-004 to AC-011, AC-065, EDGE-03 to EDGE-06).
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  allTimes,
  angleToMinute,
  applyMinuteDrag,
  dist60,
  dist720,
  equalTime,
  formatDigital,
  fromMinutesOfCycle,
  handTip,
  isTime12,
  keyStep,
  normalizeAngle,
  parseTyped12h,
  pickHand,
  pointToAngle,
  releaseHourHand,
  releaseMinuteHand,
  snap,
  snapTime,
  time,
  timeToAngles,
  toMinutesOfCycle,
} from '../../../src/domain/time/index.ts';
import type { Granularity, Hand } from '../../../src/domain/types.ts';

const t = (s: string) => {
  const [h, m] = s.split(':').map(Number);
  return time(h ?? 0, m ?? 0);
};

describe('basics (2.1)', () => {
  it('validates times', () => {
    expect(() => time(0, 0)).toThrow(RangeError);
    expect(() => time(13, 0)).toThrow(RangeError);
    expect(() => time(3, 60)).toThrow(RangeError);
    expect(() => time(3.5, 0)).toThrow(RangeError);
    expect(isTime12({ h: 12, m: 0 })).toBe(true);
    expect(isTime12({ h: 0, m: 0 })).toBe(false);
    expect(isTime12(null)).toBe(false);
    expect(isTime12('3:00')).toBe(false);
  });

  it.each([
    [-30, 330],
    [360, 0],
    [725, 5],
    [0, 0],
    [-360, 0],
  ])('normalizeAngle(%d) = %d', (a, r) => {
    expect(normalizeAngle(a)).toBe(r);
  });

  it('formats and cycles', () => {
    expect(formatDigital(t('12:00'))).toBe('12:00');
    expect(formatDigital(t('3:05'))).toBe('3:05');
    expect(fromMinutesOfCycle(0)).toEqual(t('12:00'));
    expect(fromMinutesOfCycle(-5)).toEqual(t('11:55'));
    expect(toMinutesOfCycle(t('12:30'))).toBe(30);
    expect(allTimes()).toHaveLength(720);
    expect(allTimes()[0]).toEqual(t('1:00'));
    expect(allTimes()[719]).toEqual(t('12:59'));
    expect(equalTime(t('3:15'), t('3:15'))).toBe(true);
    expect(equalTime(t('3:15'), t('3:16'))).toBe(false);
  });

  it('round-trips the cycle', () => {
    for (const x of allTimes()) {
      expect(fromMinutesOfCycle(toMinutesOfCycle(x))).toEqual(x);
    }
  });

  it('measures circular distances', () => {
    expect(dist720(t('3:55'), t('4:00'))).toBe(5);
    expect(dist720(t('12:58'), t('1:02'))).toBe(4);
    expect(dist720(t('12:00'), t('6:00'))).toBe(360);
    expect(dist60(59, 1)).toBe(2);
    expect(dist60(19, 18.75)).toBe(0.25);
  });
});

describe('angles (2.2)', () => {
  it.each([
    ['12:00', 0, 0],
    ['3:00', 0, 90],
    ['3:15', 90, 97.5],
    ['3:30', 180, 105],
    ['3:45', 270, 112.5],
    ['6:20', 120, 190],
    ['9:45', 270, 292.5],
    ['12:30', 180, 15],
    ['12:45', 270, 22.5],
    ['1:05', 30, 32.5],
    ['11:59', 354, 359.5],
  ])('%s → minute %d, hour %d', (s, minute, hour) => {
    expect(timeToAngles(t(s))).toEqual({ minute, hour });
  });

  it('matches the formula for all 720 times', () => {
    for (const x of allTimes()) {
      expect(timeToAngles(x)).toEqual({ minute: 6 * x.m, hour: 30 * (x.h % 12) + 0.5 * x.m });
    }
  });
});

describe('pointer geometry (2.3)', () => {
  const c = { x: 100, y: 100 };
  const geom = { center: c, hourLength: 50, minuteLength: 80 };

  it('converts points to angles', () => {
    expect(pointToAngle(c, { x: 100, y: 0 })).toBe(0);
    expect(pointToAngle(c, { x: 200, y: 100 })).toBe(90);
    expect(pointToAngle(c, { x: 100, y: 200 })).toBe(180);
    expect(pointToAngle(c, { x: 0, y: 100 })).toBe(270);
    expect(pointToAngle(c, c)).toBeNull();
  });

  it('computes hand tips', () => {
    const tip = handTip(t('3:00'), 'hour', geom);
    expect(tip.x).toBeCloseTo(150);
    expect(tip.y).toBeCloseTo(100);
  });

  it('follows the pickHand table', () => {
    expect(pickHand({ x: 160, y: 100 }, t('3:00'), geom, 16)).toBe('hour');
    expect(pickHand({ x: 100, y: 25 }, t('12:00'), geom, 16)).toBe('minute');
    const grab = (hand: Hand, x: number, y: number) => ({ hand, point: { x, y } });
    expect(pickHand({ x: 100, y: 25 }, t('12:00'), geom, 16, grab('minute', 100, 25))).toBe('hour');
    expect(pickHand({ x: 100, y: 55 }, t('12:00'), geom, 16)).toBe('hour');
    expect(pickHand({ x: 100, y: 55 }, t('12:00'), geom, 16, grab('hour', 100, 55))).toBe('minute');
    expect(pickHand({ x: 100, y: 25 }, t('3:00'), geom, 16, grab('minute', 100, 25))).toBe(
      'minute',
    );
    expect(pickHand({ x: 180, y: 180 }, t('12:00'), geom, 16)).toBeNull();
  });

  it('prefers the minute hand when the tips are equally near', () => {
    // 12:00 with both hands the same length: tips coincide.
    const same = { center: c, hourLength: 60, minuteLength: 60 };
    expect(pickHand({ x: 100, y: 45 }, t('12:00'), same, 16)).toBe('minute');
  });
});

describe('minute hand (2.4)', () => {
  it.each([
    [14, 2],
    [16, 3],
    [44, 7],
    [3, 1],
    [357, 0],
  ])('angleToMinute(%d) = %d', (a, m) => {
    expect(angleToMinute(a)).toBe(m);
  });

  it.each([
    [2, 5, 0, 0],
    [3, 5, 5, 0],
    [7, 15, 0, 0],
    [8, 15, 15, 0],
    [58, 5, 0, 1],
    [53, 15, 0, 1],
  ] as const)('snap(%d, %d)', (m, g, minute, carry) => {
    expect(snap(m, g as Granularity)).toEqual({ minute, carry });
  });

  it.each([
    ['2:55', 0, '3:00'],
    ['12:55', 0, '1:00'],
    ['11:50', 10, '12:10'],
    ['1:05', 55, '12:55'],
    ['3:00', 55, '2:55'],
    ['12:10', 50, '11:50'],
    ['3:10', 40, '3:40'],
    ['3:10', 10, '3:10'],
  ])('applyMinuteDrag(%s, %d) = %s', (from, m, to) => {
    expect(applyMinuteDrag(t(from), m)).toEqual(t(to));
  });

  it('two full clockwise turns from 3:00 reach 5:00', () => {
    let x = t('3:00');
    for (const m of [15, 30, 45, 0, 15, 30, 45, 0]) {
      x = applyMinuteDrag(x, m);
    }
    expect(x).toEqual(t('5:00'));
  });

  it.each([
    [5, '3:00', 14, '3:00'],
    [5, '3:00', 16, '3:05'],
    [1, '3:00', 44, '3:07'],
    [15, '3:00', 40, '3:00'],
    [15, '3:00', 50, '3:15'],
    [15, '3:00', 100, '3:15'],
    [5, '2:55', 357, '3:00'],
    [5, '2:58', 348, '3:00'],
  ] as const)('releaseMinuteHand g=%d from %s at %d → %s', (g, from, angle, to) => {
    expect(releaseMinuteHand(t(from), angle, g as Granularity)).toEqual(t(to));
  });

  it('snapTime carries into the next hour', () => {
    expect(snapTime(t('12:58'), 5)).toEqual(t('1:00'));
  });

  it('dragging by small steps never skips an hour (property)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 719 }),
        fc.array(fc.integer({ min: -14, max: 14 })),
        (start, steps) => {
          let x = fromMinutesOfCycle(start);
          let total = start;
          for (const s of steps) {
            total += s;
            x = applyMinuteDrag(x, (((x.m + s) % 60) + 60) % 60);
          }
          expect(x).toEqual(fromMinutesOfCycle(total));
        },
      ),
    );
  });
});

describe('hour hand (2.5)', () => {
  it.each([
    [30, 100, 3],
    [0, 80, 3],
    [0, 350, 12],
    [45, 10, 12],
    [0, 15, 1],
  ])('m=%d released at %d → hour %d', (m, angle, h) => {
    expect(releaseHourHand(angle, m)).toBe(h);
  });
});

describe('keyboard (2.6)', () => {
  it.each([
    ['3:55', 'minute', 1, 5, '4:00'],
    ['4:00', 'minute', -1, 5, '3:55'],
    ['12:55', 'minute', 1, 5, '1:00'],
    ['1:00', 'minute', -1, 5, '12:55'],
    ['3:07', 'minute', 1, 5, '3:10'],
    ['3:07', 'minute', -1, 15, '3:00'],
    ['4:59', 'minute', 1, 1, '5:00'],
    ['12:30', 'hour', 1, 5, '1:30'],
    ['1:30', 'hour', -1, 1, '12:30'],
  ] as const)('keyStep(%s, %s, %d, %d) = %s', (from, hand, dir, g, to) => {
    expect(keyStep(t(from), hand, dir, g as Granularity)).toEqual(t(to));
  });

  it('is reversible for aligned times', () => {
    for (const g of [1, 5, 15] as const) {
      for (const x of allTimes().filter((y) => y.m % g === 0)) {
        for (const hand of ['hour', 'minute'] as const) {
          expect(keyStep(keyStep(x, hand, 1, g), hand, -1, g)).toEqual(x);
        }
      }
    }
  });
});

describe('typed answers (2.8)', () => {
  it.each([
    ['3:15', '3:15'],
    ['03:15', '3:15'],
    [' 3:15', '3:15'],
    ['12:00', '12:00'],
    ['0:00', '12:00'],
    ['00:30', '12:30'],
  ])('parses %j', (input, out) => {
    expect(parseTyped12h(input)).toEqual({ ok: true, time: t(out) });
  });

  it.each([
    ['3:7', 'format'],
    ['3:075', 'format'],
    ['315', 'format'],
    ['', 'format'],
    ['١:٠٠', 'format'],
    ['13:00', 'range'],
    ['3:60', 'range'],
  ])('rejects %j (%s)', (input, reason) => {
    expect(parseTyped12h(input)).toEqual({ ok: false, reason });
  });
});

describe('phrases helpers', () => {
  it('formats digital for every time without a zero hour', () => {
    for (const x of allTimes()) {
      expect(formatDigital(x)).toMatch(/^(1[0-2]|[1-9]):[0-5]\d$/u);
    }
  });
});
