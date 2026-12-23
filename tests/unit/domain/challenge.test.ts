// Band C challenge track: 24h/duration/degree helpers, question generation, judging,
// worked explanations, points, ranks and unlocking.
import { describe, expect, it } from 'vitest';
import {
  applyRound,
  buildRound,
  dayPeriod,
  expected,
  explain,
  format24,
  fromTime12,
  handAngle,
  initialChallenge,
  inputMode,
  isCleared,
  isPm,
  isUnlocked,
  judge,
  parse24,
  parseDegrees,
  parseDuration,
  PLAIN_FACE,
  pointsFor,
  rankOf,
  splitDuration,
  STAGES,
  STORY_ASKS,
  storyEnd,
  timeLimit,
  toTime12,
  unlockAllStages,
  wrapDay,
  type ChallengeProgress,
  type ChallengeQuestion,
  type Face,
  type StoryId,
} from '../../../src/domain/challenge/index.ts';
import { createRng } from '../../../src/domain/practice/rng.ts';
import { time } from '../../../src/domain/time/time.ts';

const face = (style: Face['style'], mirror = false, rotation: Face['rotation'] = 0): Face => ({
  style,
  mirror,
  rotation,
});
const text = (t: string) => ({ kind: 'text', text: t }) as const;

describe('daytime helpers', () => {
  it('wraps, formats and converts day minutes', () => {
    expect(wrapDay(-1)).toBe(1439);
    expect(wrapDay(1440 + 5)).toBe(5);
    expect(format24(0)).toBe('00:00');
    expect(format24(19 * 60 + 5)).toBe('19:05');
    expect(format24(-15)).toBe('23:45');
    expect(toTime12(13 * 60 + 20)).toEqual(time(1, 20));
    expect(toTime12(10)).toEqual(time(12, 10));
    expect(isPm(719)).toBe(false);
    expect(isPm(720)).toBe(true);
    expect(fromTime12(time(12, 10), false)).toBe(10);
    expect(fromTime12(time(12, 10), true)).toBe(730);
    expect(fromTime12(time(7, 45), true)).toBe(19 * 60 + 45);
  });

  it('names the day period at every boundary', () => {
    const at = (h: number, m = 0) => dayPeriod(h * 60 + m);
    expect(at(4, 59)).toBe('night');
    expect(at(5)).toBe('morning');
    expect(at(11, 59)).toBe('morning');
    expect(at(12)).toBe('noon');
    expect(at(13, 59)).toBe('noon');
    expect(at(14)).toBe('afternoon');
    expect(at(16, 59)).toBe('afternoon');
    expect(at(17)).toBe('evening');
    expect(at(20, 59)).toBe('evening');
    expect(at(21)).toBe('night');
    expect(at(0)).toBe('night');
  });

  it('parses 24-hour times', () => {
    expect(parse24('19:45')).toEqual({ ok: true, value: 1185 });
    expect(parse24(' 0:15 ')).toEqual({ ok: true, value: 15 });
    expect(parse24('00:15')).toEqual({ ok: true, value: 15 });
    expect(parse24('24:00')).toEqual({ ok: false });
    expect(parse24('12:60')).toEqual({ ok: false });
    expect(parse24('1945')).toEqual({ ok: false });
  });

  it('parses durations as H:MM or minutes', () => {
    expect(parseDuration('1:37')).toEqual({ ok: true, value: 97 });
    expect(parseDuration('97')).toEqual({ ok: true, value: 97 });
    expect(parseDuration('0:05')).toEqual({ ok: true, value: 5 });
    expect(parseDuration('1:75')).toEqual({ ok: false });
    expect(parseDuration('1:5')).toEqual({ ok: false });
    expect(parseDuration('')).toEqual({ ok: false });
  });

  it('parses degrees with at most one decimal', () => {
    expect(parseDegrees('90')).toEqual({ ok: true, value: 90 });
    expect(parseDegrees('137.5')).toEqual({ ok: true, value: 137.5 });
    expect(parseDegrees('.5')).toEqual({ ok: true, value: 0.5 });
    expect(parseDegrees('7,5')).toEqual({ ok: true, value: 7.5 });
    expect(parseDegrees('1.25')).toEqual({ ok: false });
    expect(parseDegrees('1200')).toEqual({ ok: false });
    expect(parseDegrees('12:00')).toEqual({ ok: false });
  });

  it('splits durations and measures the smaller hand angle', () => {
    expect(splitDuration(97)).toEqual({ h: 1, m: 37 });
    expect(handAngle(time(3, 0))).toBe(90);
    expect(handAngle(time(9, 0))).toBe(90);
    expect(handAngle(time(6, 0))).toBe(180);
    expect(handAngle(time(12, 0))).toBe(0);
    expect(handAngle(time(3, 40))).toBe(130);
    expect(handAngle(time(12, 30))).toBe(165);
  });
});

const q = <K extends ChallengeQuestion['kind']>(
  x: Omit<Extract<ChallengeQuestion, { kind: K }>, 'id'> & { kind: K },
): ChallengeQuestion => ({ id: 'q1', ...x }) as unknown as ChallengeQuestion;

describe('question metadata', () => {
  const stories = Object.keys(STORY_ASKS) as StoryId[];

  it('maps every kind to an input mode and a time limit', () => {
    expect(inputMode(q({ kind: 'tap', n: 3, cue: 'number', face: PLAIN_FACE }))).toBe('tap');
    expect(inputMode(q({ kind: 'read', time: time(1, 0), face: PLAIN_FACE }))).toBe('type12');
    expect(
      inputMode(q({ kind: 'set', target: time(1, 0), start: time(2, 0), prompt: 'digital' })),
    ).toBe('set');
    expect(inputMode(q({ kind: 'from24', dayMinute: 5, start: time(2, 0) }))).toBe('setPm');
    expect(inputMode(q({ kind: 'read24', dayMinute: 5 }))).toBe('type24');
    expect(inputMode(q({ kind: 'to24', dayMinute: 5 }))).toBe('type24');
    expect(inputMode(q({ kind: 'shift', start: 5, delta: 10 }))).toBe('type24');
    expect(inputMode(q({ kind: 'elapsed', start: 5, end: 10 }))).toBe('typeDuration');
    expect(inputMode(q({ kind: 'angle', time: time(3, 0), showClock: false }))).toBe('typeDegrees');
    expect(inputMode(q({ kind: 'turn', hand: 'hour', minutes: 10 }))).toBe('typeDegrees');
    for (const story of stories) {
      const mode = inputMode(q({ kind: 'story', story, start: 0, duration: 10 }));
      expect(mode).toBe(STORY_ASKS[story] === 'duration' ? 'typeDuration' : 'type24');
    }

    expect(timeLimit(q({ kind: 'tap', n: 3, cue: 'number', face: PLAIN_FACE }))).toBe(8);
    expect(timeLimit(q({ kind: 'read', time: time(1, 0), face: PLAIN_FACE }))).toBe(25);
    expect(timeLimit(q({ kind: 'read', time: time(1, 0), face: face('arabic', true) }))).toBe(40);
    expect(timeLimit(q({ kind: 'read', time: time(1, 0), face: face('arabic', false, 90) }))).toBe(
      40,
    );
    expect(
      timeLimit(q({ kind: 'set', target: time(1, 0), start: time(2, 0), prompt: 'words' })),
    ).toBe(25);
    expect(timeLimit(q({ kind: 'to24', dayMinute: 5 }))).toBe(20);
    expect(timeLimit(q({ kind: 'read24', dayMinute: 5 }))).toBe(25);
    expect(timeLimit(q({ kind: 'from24', dayMinute: 5, start: time(2, 0) }))).toBe(35);
    expect(timeLimit(q({ kind: 'turn', hand: 'minute', minutes: 10 }))).toBe(30);
    expect(timeLimit(q({ kind: 'elapsed', start: 5, end: 10 }))).toBe(60);
  });

  it('gives the expected answer of every kind', () => {
    expect(expected(q({ kind: 'tap', n: 7, cue: 'minutes', face: PLAIN_FACE }))).toEqual({
      kind: 'tap',
      n: 7,
    });
    expect(
      expected(q({ kind: 'set', target: time(4, 5), start: time(2, 0), prompt: 'words' })),
    ).toEqual({ kind: 'time12', time: time(4, 5) });
    expect(expected(q({ kind: 'shift', start: 23 * 60 + 50, delta: 30 }))).toEqual({
      kind: 'time24',
      dayMinute: 20,
    });
    expect(expected(q({ kind: 'shift', start: 10, delta: -30 }))).toEqual({
      kind: 'time24',
      dayMinute: 1420,
    });
    expect(expected(q({ kind: 'elapsed', start: 23 * 60, end: 60 }))).toEqual({
      kind: 'duration',
      minutes: 120,
    });
    expect(expected(q({ kind: 'story', story: 'bus', start: 600, duration: 45 }))).toEqual({
      kind: 'time24',
      dayMinute: 645,
    });
    expect(expected(q({ kind: 'story', story: 'training', start: 600, duration: 45 }))).toEqual({
      kind: 'time24',
      dayMinute: 600,
    });
    expect(expected(q({ kind: 'story', story: 'movie', start: 600, duration: 45 }))).toEqual({
      kind: 'duration',
      minutes: 45,
    });
    expect(storyEnd({ start: 1430, duration: 20 })).toBe(10);
    expect(expected(q({ kind: 'turn', hand: 'minute', minutes: 45 }))).toEqual({
      kind: 'degrees',
      value: 270,
    });
    expect(expected(q({ kind: 'turn', hand: 'hour', minutes: 45 }))).toEqual({
      kind: 'degrees',
      value: 22.5,
    });
  });
});

describe('judge', () => {
  it('treats a timeout as a miss', () => {
    expect(judge(q({ kind: 'to24', dayMinute: 5 }), { kind: 'timeout' })).toBe('wrong');
  });

  it('judges taps', () => {
    const tap = q({ kind: 'tap', n: 7, cue: 'number', face: face('ticks') });
    expect(judge(tap, { kind: 'tap', n: 7 })).toBe('correct');
    expect(judge(tap, { kind: 'tap', n: 8 })).toBe('wrong');
    expect(judge(q({ kind: 'to24', dayMinute: 5 }), { kind: 'tap', n: 7 })).toBe('wrong');
    expect(judge(tap, text('7'))).toBe('wrong');
  });

  it('judges set answers, with AM/PM for from24', () => {
    const set = q({ kind: 'set', target: time(4, 37), start: time(2, 0), prompt: 'digital' });
    expect(judge(set, { kind: 'set', time: time(4, 37), pm: null })).toBe('correct');
    expect(judge(set, { kind: 'set', time: time(4, 38), pm: null })).toBe('wrong');
    expect(
      judge(q({ kind: 'to24', dayMinute: 5 }), { kind: 'set', time: time(12, 5), pm: null }),
    ).toBe('wrong');
    const from = q({ kind: 'from24', dayMinute: 19 * 60 + 45, start: time(2, 0) });
    expect(judge(from, { kind: 'set', time: time(7, 45), pm: true })).toBe('correct');
    expect(judge(from, { kind: 'set', time: time(7, 45), pm: false })).toBe('wrong');
    expect(judge(from, { kind: 'set', time: time(7, 45), pm: null })).toBe('wrong');
    const midnight = q({ kind: 'from24', dayMinute: 15, start: time(2, 0) });
    expect(judge(midnight, { kind: 'set', time: time(12, 15), pm: false })).toBe('correct');
  });

  it('judges typed 12h, 24h, duration and degree answers, and flags unreadable text', () => {
    const read = q({ kind: 'read', time: time(4, 37), face: face('roman') });
    expect(judge(read, text('4:37'))).toBe('correct');
    expect(judge(read, text('4:38'))).toBe('wrong');
    expect(judge(read, text('437'))).toBe('format');

    const to24 = q({ kind: 'to24', dayMinute: 19 * 60 + 45 });
    expect(judge(to24, text('19:45'))).toBe('correct');
    expect(judge(to24, text('7:45'))).toBe('wrong');
    expect(judge(to24, text('25:00'))).toBe('format');

    const el = q({ kind: 'elapsed', start: 9 * 60 + 52, end: 13 * 60 + 17 });
    expect(judge(el, text('3:25'))).toBe('correct');
    expect(judge(el, text('205'))).toBe('correct');
    expect(judge(el, text('3:26'))).toBe('wrong');
    expect(judge(el, text('3:2'))).toBe('format');

    const ang = q({ kind: 'angle', time: time(3, 40), showClock: false });
    expect(judge(ang, text('130'))).toBe('correct');
    expect(judge(ang, text('230'))).toBe('wrong');
    expect(judge(ang, text('1:30'))).toBe('format');
    const half = q({ kind: 'angle', time: time(12, 30), showClock: true });
    expect(judge(half, text('165'))).toBe('correct');
    const turn = q({ kind: 'turn', hand: 'hour', minutes: 45 });
    expect(judge(turn, text('22.5'))).toBe('correct');
  });
});

describe('explain', () => {
  const keys = (x: ChallengeQuestion) => explain(x).map((s) => s.key);

  it('explains taps and faces', () => {
    expect(keys(q({ kind: 'tap', n: 8, cue: 'minutes', face: face('ticks') }))).toEqual([
      'cx.x.tapMinutes',
    ]);
    expect(explain(q({ kind: 'tap', n: 8, cue: 'minutes', face: face('ticks') }))[0]?.vars).toEqual(
      { min: 40, n: 8 },
    );
    expect(keys(q({ kind: 'tap', n: 12, cue: 'minutes', face: face('ticks') }))).toEqual([
      'cx.x.tapTop',
    ]);
    expect(keys(q({ kind: 'tap', n: 3, cue: 'number', face: face('roman') }))).toEqual([
      'cx.x.roman',
    ]);
    const read = (f: Face) => keys(q({ kind: 'read', time: time(1, 0), face: f }));
    expect(read(face('arabic', true))).toEqual(['cx.x.mirror']);
    expect(read(face('roman', false, 180))).toEqual(['cx.x.rotated']);
    expect(read(face('ticks'))).toEqual(['cx.x.ticks']);
    expect(read(face('bare'))).toEqual(['cx.x.ticks']);
    expect(read(PLAIN_FACE)).toEqual([]);
    expect(
      keys(q({ kind: 'set', target: time(1, 0), start: time(2, 0), prompt: 'words' })),
    ).toEqual([]);
  });

  it('explains 24-hour conversions both ways', () => {
    expect(keys(q({ kind: 'to24', dayMinute: 15 }))).toEqual(['cx.x.midnight']);
    expect(keys(q({ kind: 'read24', dayMinute: 12 * 60 + 5 }))).toEqual(['cx.x.noon']);
    expect(explain(q({ kind: 'to24', dayMinute: 19 * 60 }))).toEqual([
      { key: 'cx.x.addPm', vars: { h12: 7, h24: 19 } },
    ]);
    expect(keys(q({ kind: 'to24', dayMinute: 7 * 60 }))).toEqual(['cx.x.am']);
    expect(explain(q({ kind: 'from24', dayMinute: 19 * 60, start: time(1, 0) }))).toEqual([
      { key: 'cx.x.subPm', vars: { h24: 19, h12: 7 } },
    ]);
    expect(keys(q({ kind: 'from24', dayMinute: 7 * 60, start: time(1, 0) }))).toEqual(['cx.x.am']);
  });

  it('explains shifts forwards and backwards', () => {
    expect(explain(q({ kind: 'shift', start: 23 * 60 + 50, delta: 97 }))).toEqual([
      { key: 'cx.x.addH', vars: { from: { t24: 1430 }, h: 1, to: { t24: 50 } } },
      { key: 'cx.x.addM', vars: { from: { t24: 50 }, m: 37, to: { t24: 87 } } },
    ]);
    expect(keys(q({ kind: 'shift', start: 600, delta: 25 }))).toEqual(['cx.x.addM']);
    expect(keys(q({ kind: 'shift', start: 600, delta: 120 }))).toEqual(['cx.x.addH']);
    expect(keys(q({ kind: 'shift', start: 600, delta: -70 }))).toEqual(['cx.x.subH', 'cx.x.subM']);
  });

  it('explains durations by going through the full hours', () => {
    expect(keys(q({ kind: 'elapsed', start: 9 * 60 + 52, end: 13 * 60 + 17 }))).toEqual([
      'cx.x.toHour',
      'cx.x.hours',
      'cx.x.rest',
      'cx.x.sum',
    ]);
    expect(keys(q({ kind: 'elapsed', start: 9 * 60 + 10, end: 9 * 60 + 40 }))).toEqual([
      'cx.x.total',
    ]);
    expect(keys(q({ kind: 'elapsed', start: 9 * 60, end: 9 * 60 + 40 }))).toEqual(['cx.x.total']);
    expect(keys(q({ kind: 'elapsed', start: 9 * 60, end: 11 * 60 + 5 }))).toEqual([
      'cx.x.hours',
      'cx.x.rest',
      'cx.x.sum',
    ]);
    expect(keys(q({ kind: 'elapsed', start: 9 * 60 + 45, end: 10 * 60 + 30 }))).toEqual([
      'cx.x.toHour',
      'cx.x.rest',
      'cx.x.sum',
    ]);
    expect(keys(q({ kind: 'elapsed', start: 9 * 60 + 45, end: 12 * 60 }))).toEqual([
      'cx.x.toHour',
      'cx.x.hours',
      'cx.x.sum',
    ]);
  });

  it('explains stories by what they ask', () => {
    expect(keys(q({ kind: 'story', story: 'movie', start: 22 * 60 + 43, duration: 141 }))).toEqual([
      'cx.x.toHour',
      'cx.x.hours',
      'cx.x.rest',
      'cx.x.sum',
    ]);
    expect(keys(q({ kind: 'story', story: 'flight', start: 600, duration: 75 }))).toEqual([
      'cx.x.addH',
      'cx.x.addM',
    ]);
    expect(keys(q({ kind: 'story', story: 'training', start: 600, duration: 75 }))).toEqual([
      'cx.x.subH',
      'cx.x.subM',
    ]);
  });

  it('explains angles and hand turns', () => {
    expect(explain(q({ kind: 'angle', time: time(3, 40), showClock: false }))).toEqual([
      { key: 'cx.x.minuteHand', vars: { m: 40, a: 240 } },
      { key: 'cx.x.hourHand', vars: { h: 3, m: 40, a: 110 } },
      { key: 'cx.x.diff', vars: { d: 130 } },
    ]);
    expect(explain(q({ kind: 'angle', time: time(10, 10), showClock: true }))[2]).toEqual({
      key: 'cx.x.diff360',
      vars: { d: 245, ans: 115 },
    });
    expect(explain(q({ kind: 'turn', hand: 'minute', minutes: 17 }))).toEqual([
      { key: 'cx.x.turnM', vars: { n: 17, ans: 102 } },
    ]);
    expect(explain(q({ kind: 'turn', hand: 'hour', minutes: 90 }))).toEqual([
      { key: 'cx.x.turnH', vars: { n: 90, ans: 45 } },
    ]);
  });
});

describe('buildRound', () => {
  const seeds = Array.from({ length: 40 }, (_, i) => i * 7919 + 1);

  it('builds ten valid questions with unique ids for every stage and seed', () => {
    for (const stage of STAGES) {
      for (const seed of seeds) {
        const round = buildRound(stage, createRng(seed));
        expect(round).toHaveLength(10);
        expect(new Set(round.map((x) => x.id)).size).toBe(10);
        for (const x of round) {
          // Every question has an answer that its own judge accepts.
          const e = expected(x);
          expect(e).toBeDefined();
          expect(explain(x)).toBeInstanceOf(Array);
          expect(timeLimit(x)).toBeGreaterThan(0);
        }
      }
    }
  });

  it('keeps the basics on their core minutes, half read and half set', () => {
    const want = {
      hours: (m: number) => m === 0,
      halves: (m: number) => m === 30,
      quarters: (m: number) => m === 15 || m === 45,
      fives: (m: number) => m % 5 === 0 && m % 15 !== 0,
      minutes: (m: number) => m % 5 !== 0,
    } as const;
    for (const [stage, ok] of Object.entries(want)) {
      for (const seed of seeds) {
        const round = buildRound(stage as keyof typeof want, createRng(seed));
        expect(round.filter((x) => x.kind === 'read')).toHaveLength(5);
        expect(round.filter((x) => x.kind === 'set')).toHaveLength(5);
        const targets = round.map((x) =>
          x.kind === 'read' ? x.time : (x as { target: { h: number; m: number } }).target,
        );
        expect(targets.every((t) => ok(t.m))).toBe(true);
        expect(new Set(targets.map((t) => `${t.h}:${t.m}`)).size).toBe(10);
        for (const x of round) {
          if (x.kind === 'set') {
            expect(x.start).not.toEqual(x.target);
          }
        }
      }
    }
  });

  it('mixes position taps on numberless and Roman faces', () => {
    for (const seed of seeds) {
      const round = buildRound('parts', createRng(seed));
      expect(round.every((x) => x.kind === 'tap')).toBe(true);
      expect(new Set(round.map((x) => (x as { n: number }).n)).size).toBe(10);
      expect(round.filter((x) => x.kind === 'tap' && x.cue === 'minutes')).toHaveLength(3);
      expect(round.filter((x) => x.kind === 'tap' && x.face.style === 'roman')).toHaveLength(3);
    }
  });

  it('covers 24h both ways with a midnight or noon edge case', () => {
    for (const seed of seeds) {
      const round = buildRound('h24', createRng(seed));
      expect(round.filter((x) => x.kind === 'read24')).toHaveLength(4);
      const to = round.filter((x) => x.kind === 'to24');
      const from = round.filter((x) => x.kind === 'from24');
      expect(to).toHaveLength(3);
      expect(from).toHaveLength(3);
      const edge = (d: number) => Math.floor(d / 60) === 0 || Math.floor(d / 60) === 12;
      expect(to.some((x) => edge((x as { dayMinute: number }).dayMinute))).toBe(true);
      expect(from.some((x) => edge((x as { dayMinute: number }).dayMinute))).toBe(true);
      const all = round.map((x) => (x as { dayMinute: number }).dayMinute);
      expect(new Set(all).size).toBe(10);
    }
  });

  it('includes a midnight crossing and four different stories in time math', () => {
    for (const seed of seeds) {
      const round = buildRound('math', createRng(seed));
      expect(round.filter((x) => x.kind === 'shift')).toHaveLength(3);
      expect(round.filter((x) => x.kind === 'elapsed')).toHaveLength(3);
      const stories = round.filter((x) => x.kind === 'story');
      expect(new Set(stories.map((x) => (x as { story: string }).story)).size).toBe(4);
      const crosses = round.some(
        (x) => x.kind === 'shift' && x.delta > 0 && x.start + x.delta >= 1440,
      );
      expect(crosses).toBe(true);
    }
  });

  it('uses tricky faces, with bare faces only on five-minute times', () => {
    for (const seed of seeds) {
      const round = buildRound('faces', createRng(seed));
      expect(round.every((x) => x.kind === 'read')).toBe(true);
      const reads = round as Extract<ChallengeQuestion, { kind: 'read' }>[];
      expect(reads.filter((x) => x.face.mirror)).toHaveLength(2);
      expect(reads.filter((x) => x.face.rotation !== 0)).toHaveLength(3);
      for (const x of reads) {
        if (x.face.style === 'bare') {
          expect(x.time.m % 5).toBe(0);
        }
        // Mirrors and turns only on faces with numerals, so the 12 can be found.
        if (x.face.mirror || x.face.rotation !== 0) {
          expect(['arabic', 'roman']).toContain(x.face.style);
        }
      }
      expect(new Set(reads.map((x) => `${x.time.h}:${x.time.m}`)).size).toBe(10);
    }
  });

  it('mixes angle questions with and without a clock and hand turns', () => {
    for (const seed of seeds) {
      const round = buildRound('angles', createRng(seed));
      expect(round.filter((x) => x.kind === 'angle' && x.showClock)).toHaveLength(2);
      expect(round.filter((x) => x.kind === 'angle' && !x.showClock)).toHaveLength(4);
      expect(round.filter((x) => x.kind === 'turn')).toHaveLength(4);
    }
  });

  it('is reproducible from the seed', () => {
    expect(buildRound('math', createRng(42))).toEqual(buildRound('math', createRng(42)));
  });
});

describe('scoring', () => {
  it('scores right answers with speed and streak bonuses', () => {
    expect(pointsFor(false, 10, 20, 0)).toEqual({ base: 0, speed: 0, streak: 0, total: 0 });
    expect(pointsFor(true, null, 20, 1)).toEqual({ base: 100, speed: 0, streak: 0, total: 100 });
    expect(pointsFor(true, 10, 20, 1)).toEqual({ base: 100, speed: 25, streak: 0, total: 125 });
    expect(pointsFor(true, 99, 20, 3).speed).toBe(50);
    expect(pointsFor(true, -5, 20, 3).speed).toBe(0);
    expect(pointsFor(true, 5, 0, 1).speed).toBe(0);
    expect(pointsFor(true, null, 20, 3).streak).toBe(20);
    expect(pointsFor(true, null, 20, 50).streak).toBe(90);
  });

  it('ranks by XP', () => {
    expect(rankOf(0)).toEqual({ rank: 'rookie', next: { rank: 'cadet', xp: 1500 }, progress: 0 });
    expect(rankOf(3250)).toEqual({ rank: 'cadet', next: { rank: 'pro', xp: 5000 }, progress: 0.5 });
    expect(rankOf(50000)).toEqual({ rank: 'legend', next: null, progress: 1 });
    expect(rankOf(999999).rank).toBe('legend');
  });

  it('opens the basics at once and the advanced stages in order', () => {
    const p = initialChallenge();
    for (const s of ['parts', 'hours', 'halves', 'quarters', 'fives', 'minutes'] as const) {
      expect(isUnlocked(s, p)).toBe(true);
    }
    for (const s of ['h24', 'math', 'faces', 'angles'] as const) {
      expect(isUnlocked(s, p)).toBe(false);
    }
  });

  it('clears with 8 of 10 and records best, plays, XP, unlocks and rank-ups', () => {
    expect(isCleared({ score: 0, correct: 0, total: 0 })).toBe(false);
    expect(isCleared({ score: 0, correct: 7, total: 10 })).toBe(false);
    expect(isCleared({ score: 0, correct: 8, total: 10 })).toBe(true);

    const first = applyRound(initialChallenge(), 'minutes', { score: 1600, correct: 9, total: 10 });
    expect(first.cleared).toBe(true);
    expect(first.newBest).toBe(true);
    expect(first.newlyUnlocked).toEqual(['h24', 'faces']);
    expect(first.rankUp).toBe('cadet');
    expect(first.progress.xp).toBe(1600);
    expect(first.progress.stages.minutes).toEqual({ best: 1600, cleared: true, plays: 1 });

    const again = applyRound(first.progress, 'minutes', { score: 400, correct: 3, total: 10 });
    expect(again.cleared).toBe(false);
    expect(again.newBest).toBe(false);
    expect(again.newlyUnlocked).toEqual([]);
    expect(again.rankUp).toBeNull();
    expect(again.progress.stages.minutes).toEqual({ best: 1600, cleared: true, plays: 2 });
    expect(again.progress.xp).toBe(2000);
  });

  it('unlocks every stage for the adult "unlock all", keeping records', () => {
    const p: ChallengeProgress = {
      xp: 10,
      timer: false,
      stages: { h24: { best: 300, cleared: false, plays: 2 } },
    };
    const all = unlockAllStages(p);
    for (const s of STAGES) {
      expect(isUnlocked(s, all)).toBe(true);
    }
    expect(all.stages.h24).toEqual({ best: 300, cleared: true, plays: 2 });
    expect(all.timer).toBe(false);
  });
});
