// Band C challenge track: stages, question generation, judging and worked explanations.
// Pure and seeded: the same rng gives the same round.
import { pickOne, randomInt, shuffle } from '../practice/rng.ts';
import { parseTyped12h } from '../time/parse.ts';
import { equalTime, time } from '../time/time.ts';
import type { Hand, Hour12, Rng, Time12 } from '../types.ts';
import {
  fromTime12,
  handAngle,
  parse24,
  parseDegrees,
  parseDuration,
  toTime12,
  wrapDay,
} from './daytime.ts';

export type StageId =
  | 'parts'
  | 'hours'
  | 'halves'
  | 'quarters'
  | 'fives'
  | 'minutes'
  | 'h24'
  | 'math'
  | 'faces'
  | 'angles';

/** Display order. The first six are the basics (L0–L5 made harder); the rest are new. */
export const STAGES: readonly StageId[] = [
  'parts',
  'hours',
  'halves',
  'quarters',
  'fives',
  'minutes',
  'h24',
  'math',
  'faces',
  'angles',
];

export type FaceStyle = 'arabic' | 'roman' | 'ticks' | 'bare';
export type Rotation = 0 | 90 | 180 | 270;

export interface Face {
  readonly style: FaceStyle;
  readonly mirror: boolean;
  readonly rotation: Rotation;
}

export const PLAIN_FACE: Face = { style: 'arabic', mirror: false, rotation: 0 };

export type StoryId = 'bus' | 'flight' | 'bake' | 'training' | 'movie' | 'sleep' | 'match';

export type ChallengeQuestion =
  | {
      readonly id: string;
      readonly kind: 'tap';
      readonly n: Hour12;
      readonly cue: 'number' | 'minutes';
      readonly face: Face;
    }
  | { readonly id: string; readonly kind: 'read'; readonly time: Time12; readonly face: Face }
  | {
      readonly id: string;
      readonly kind: 'set';
      readonly target: Time12;
      readonly start: Time12;
      readonly prompt: 'digital' | 'words';
    }
  | { readonly id: string; readonly kind: 'read24'; readonly dayMinute: number }
  | { readonly id: string; readonly kind: 'to24'; readonly dayMinute: number }
  | {
      readonly id: string;
      readonly kind: 'from24';
      readonly dayMinute: number;
      readonly start: Time12;
    }
  | { readonly id: string; readonly kind: 'shift'; readonly start: number; readonly delta: number }
  | { readonly id: string; readonly kind: 'elapsed'; readonly start: number; readonly end: number }
  | {
      readonly id: string;
      readonly kind: 'story';
      readonly story: StoryId;
      readonly start: number;
      readonly duration: number;
    }
  | {
      readonly id: string;
      readonly kind: 'angle';
      readonly time: Time12;
      readonly showClock: boolean;
    }
  | { readonly id: string; readonly kind: 'turn'; readonly hand: Hand; readonly minutes: number };

export type ChallengeAnswer =
  | { readonly kind: 'tap'; readonly n: Hour12 }
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'set'; readonly time: Time12; readonly pm: boolean | null }
  | { readonly kind: 'timeout' };

export type Expected =
  | { readonly kind: 'tap'; readonly n: Hour12 }
  | { readonly kind: 'time12'; readonly time: Time12 }
  | { readonly kind: 'time24'; readonly dayMinute: number }
  | { readonly kind: 'duration'; readonly minutes: number }
  | { readonly kind: 'degrees'; readonly value: number };

/** What a story asks for: its end time, its start time, or how long it lasted. */
export const STORY_ASKS: Readonly<Record<StoryId, 'end' | 'start' | 'duration'>> = {
  bus: 'end',
  flight: 'end',
  bake: 'end',
  training: 'start',
  movie: 'duration',
  sleep: 'duration',
  match: 'duration',
};

/** How the answer is entered. */
export type InputMode =
  'tap' | 'type12' | 'type24' | 'typeDuration' | 'typeDegrees' | 'set' | 'setPm';

export function inputMode(q: ChallengeQuestion): InputMode {
  switch (q.kind) {
    case 'tap':
      return 'tap';
    case 'read':
      return 'type12';
    case 'set':
      return 'set';
    case 'from24':
      return 'setPm';
    case 'elapsed':
      return 'typeDuration';
    case 'story':
      return STORY_ASKS[q.story] === 'duration' ? 'typeDuration' : 'type24';
    case 'angle':
    case 'turn':
      return 'typeDegrees';
    default:
      return 'type24';
  }
}

/** Seconds allowed for a question when the timer is on. */
export function timeLimit(q: ChallengeQuestion): number {
  switch (q.kind) {
    case 'tap':
      return 8;
    case 'read':
      return q.face.mirror || q.face.rotation !== 0 ? 40 : 25;
    case 'set':
      return 25;
    case 'to24':
      return 20;
    case 'read24':
      return 25;
    case 'from24':
      return 35;
    case 'turn':
      return 30;
    default:
      return 60;
  }
}

export function storyEnd(q: { start: number; duration: number }): number {
  return wrapDay(q.start + q.duration);
}

export function expected(q: ChallengeQuestion): Expected {
  switch (q.kind) {
    case 'tap':
      return { kind: 'tap', n: q.n };
    case 'read':
      return { kind: 'time12', time: q.time };
    case 'set':
      return { kind: 'time12', time: q.target };
    case 'read24':
    case 'to24':
    case 'from24':
      return { kind: 'time24', dayMinute: q.dayMinute };
    case 'shift':
      return { kind: 'time24', dayMinute: wrapDay(q.start + q.delta) };
    case 'elapsed':
      return { kind: 'duration', minutes: wrapDay(q.end - q.start) };
    case 'story': {
      const ask = STORY_ASKS[q.story];
      if (ask === 'duration') {
        return { kind: 'duration', minutes: q.duration };
      }
      return { kind: 'time24', dayMinute: ask === 'start' ? q.start : storyEnd(q) };
    }
    case 'angle':
      return { kind: 'degrees', value: handAngle(q.time) };
    case 'turn':
      return { kind: 'degrees', value: q.minutes * (q.hand === 'minute' ? 6 : 0.5) };
  }
}

export type Judgement = 'correct' | 'wrong' | 'format';

/** Judges one answer. "format" means the typed text could not be read: not judged, try again. */
export function judge(q: ChallengeQuestion, a: ChallengeAnswer): Judgement {
  if (a.kind === 'timeout') {
    return 'wrong';
  }
  const want = expected(q);
  if (a.kind === 'tap') {
    return want.kind === 'tap' && want.n === a.n ? 'correct' : 'wrong';
  }
  if (a.kind === 'set') {
    if (q.kind === 'from24') {
      return a.pm !== null && fromTime12(a.time, a.pm) === q.dayMinute ? 'correct' : 'wrong';
    }
    return want.kind === 'time12' && equalTime(a.time, want.time) ? 'correct' : 'wrong';
  }
  switch (want.kind) {
    case 'time12': {
      const p = parseTyped12h(a.text);
      if (!p.ok) {
        return 'format';
      }
      return equalTime(p.time, want.time) ? 'correct' : 'wrong';
    }
    case 'time24': {
      const p = parse24(a.text);
      if (!p.ok) {
        return 'format';
      }
      return p.value === want.dayMinute ? 'correct' : 'wrong';
    }
    case 'duration': {
      const p = parseDuration(a.text);
      if (!p.ok) {
        return 'format';
      }
      return p.value === want.minutes ? 'correct' : 'wrong';
    }
    case 'degrees': {
      const p = parseDegrees(a.text);
      if (!p.ok) {
        return 'format';
      }
      return p.value === want.value ? 'correct' : 'wrong';
    }
    default:
      return 'wrong';
  }
}

// ------------------------------------------------------------------ explanations

/** A formatted value inside an explanation step; the UI formats each in the user's language. */
export type StepValue =
  number | { readonly t24: number } | { readonly dur: number } | { readonly t12: Time12 };

export interface Step {
  readonly key: string;
  readonly vars: Readonly<Record<string, StepValue>>;
}

const step = (key: string, vars: Record<string, StepValue> = {}): Step => ({ key, vars });

function faceSteps(face: Face): Step[] {
  if (face.mirror) {
    return [step('cx.x.mirror')];
  }
  if (face.rotation !== 0) {
    return [step('cx.x.rotated')];
  }
  if (face.style === 'roman') {
    return [step('cx.x.roman')];
  }
  if (face.style === 'ticks' || face.style === 'bare') {
    return [step('cx.x.ticks')];
  }
  return [];
}

function to24Steps(dayMinute: number): Step[] {
  const h24 = Math.floor(dayMinute / 60);
  if (h24 === 0) {
    return [step('cx.x.midnight')];
  }
  if (h24 === 12) {
    return [step('cx.x.noon')];
  }
  if (h24 > 12) {
    return [step('cx.x.addPm', { h12: h24 - 12, h24 })];
  }
  return [step('cx.x.am')];
}

function shiftSteps(from: number, delta: number): Step[] {
  const sign = delta < 0 ? -1 : 1;
  const h = Math.floor(Math.abs(delta) / 60);
  const m = Math.abs(delta) % 60;
  const mid = wrapDay(from + sign * h * 60);
  const steps: Step[] = [];
  if (h > 0) {
    steps.push(
      step(sign > 0 ? 'cx.x.addH' : 'cx.x.subH', { from: { t24: from }, h, to: { t24: mid } }),
    );
  }
  if (m > 0) {
    steps.push(
      step(sign > 0 ? 'cx.x.addM' : 'cx.x.subM', {
        from: { t24: mid },
        m,
        to: { t24: wrapDay(mid + sign * m) },
      }),
    );
  }
  return steps;
}

function durationSteps(start: number, minutes: number): Step[] {
  const a = (60 - (start % 60)) % 60;
  const end = wrapDay(start + minutes);
  if (minutes <= a || (a === 0 && minutes < 60)) {
    return [step('cx.x.total', { from: { t24: start }, to: { t24: end }, dur: { dur: minutes } })];
  }
  const steps: Step[] = [];
  const next = wrapDay(start + a);
  if (a > 0) {
    steps.push(step('cx.x.toHour', { from: { t24: start }, to: { t24: next }, m: a }));
  }
  const h = Math.floor((minutes - a) / 60);
  const last = wrapDay(next + h * 60);
  if (h > 0) {
    steps.push(step('cx.x.hours', { from: { t24: next }, to: { t24: last }, h }));
  }
  const b = minutes - a - h * 60;
  if (b > 0) {
    steps.push(step('cx.x.rest', { from: { t24: last }, to: { t24: end }, m: b }));
  }
  steps.push(step('cx.x.sum', { dur: { dur: minutes } }));
  return steps;
}

/** Worked steps shown after a wrong answer (and on request after a right one). */
export function explain(q: ChallengeQuestion): Step[] {
  switch (q.kind) {
    case 'tap':
      if (q.cue === 'number') {
        return faceSteps(q.face);
      }
      return q.n === 12
        ? [step('cx.x.tapTop')]
        : [step('cx.x.tapMinutes', { min: q.n * 5, n: q.n })];
    case 'read':
      return faceSteps(q.face);
    case 'set':
      return [];
    case 'read24':
    case 'to24':
      return to24Steps(q.dayMinute);
    case 'from24': {
      const h24 = Math.floor(q.dayMinute / 60);
      if (h24 > 12) {
        return [step('cx.x.subPm', { h24, h12: h24 - 12 })];
      }
      return to24Steps(q.dayMinute);
    }
    case 'shift':
      return shiftSteps(q.start, q.delta);
    case 'elapsed':
      return durationSteps(q.start, wrapDay(q.end - q.start));
    case 'story': {
      const ask = STORY_ASKS[q.story];
      if (ask === 'duration') {
        return durationSteps(q.start, q.duration);
      }
      return ask === 'end' ? shiftSteps(q.start, q.duration) : shiftSteps(storyEnd(q), -q.duration);
    }
    case 'angle': {
      const minute = 6 * q.time.m;
      const hour = 30 * (q.time.h % 12) + 0.5 * q.time.m;
      const d = Math.abs(hour - minute);
      const ans = handAngle(q.time);
      return [
        step('cx.x.minuteHand', { m: q.time.m, a: minute }),
        step('cx.x.hourHand', { h: q.time.h % 12, m: q.time.m, a: hour }),
        d > 180 ? step('cx.x.diff360', { d, ans }) : step('cx.x.diff', { d }),
      ];
    }
    case 'turn':
      return [
        step(q.hand === 'minute' ? 'cx.x.turnM' : 'cx.x.turnH', {
          n: q.minutes,
          ans: (expected(q) as { value: number }).value,
        }),
      ];
  }
}

// ------------------------------------------------------------------ generation

export const ROUND_SIZE = 10;

/** A question before it gets its id (Omit applied to each member of the union). */
type Draft = ChallengeQuestion extends infer Q
  ? Q extends unknown
    ? Omit<Q, 'id'>
    : never
  : never;

const CORE_MINUTES: Readonly<
  Record<'hours' | 'halves' | 'quarters' | 'fives' | 'minutes', (m: number) => boolean>
> = {
  hours: (m) => m === 0,
  halves: (m) => m === 30,
  quarters: (m) => m === 15 || m === 45,
  fives: (m) => m % 5 === 0 && m % 15 !== 0,
  minutes: (m) => m % 5 !== 0,
};

function timesWhere(ok: (m: number) => boolean): Time12[] {
  const out: Time12[] = [];
  for (let h = 1; h <= 12; h += 1) {
    for (let m = 0; m < 60; m += 1) {
      if (ok(m)) {
        out.push(time(h, m));
      }
    }
  }
  return out;
}

const face = (style: FaceStyle, mirror = false, rotation: Rotation = 0): Face => ({
  style,
  mirror,
  rotation,
});

/** A start position for a set question: anywhere except the target. */
function startFor(rng: Rng, target: Time12): Time12 {
  let s: Time12;
  do {
    s = time(1 + randomInt(rng, 12), 5 * randomInt(rng, 12));
  } while (equalTime(s, target));
  return s;
}

const between = (rng: Rng, lo: number, hi: number): number => lo + randomInt(rng, hi - lo + 1);

function partsRound(rng: Rng): Draft[] {
  const ns = shuffle(rng, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as Hour12[]);
  return ns.slice(0, ROUND_SIZE).map((n, i) => {
    if (i < 4) {
      return { kind: 'tap', n, cue: 'number', face: face('ticks') } as const;
    }
    if (i < 7) {
      return { kind: 'tap', n, cue: 'number', face: face('roman') } as const;
    }
    return { kind: 'tap', n, cue: 'minutes', face: face('ticks') } as const;
  });
}

function basicsRound(stage: keyof typeof CORE_MINUTES, rng: Rng): Draft[] {
  const targets = shuffle(rng, timesWhere(CORE_MINUTES[stage])).slice(0, ROUND_SIZE);
  const readFaces: FaceStyle[] = ['arabic', 'arabic', 'roman', 'roman', 'ticks'];
  return targets.map((t, i) =>
    i < 5
      ? ({ kind: 'read', time: t, face: face(readFaces[i] as FaceStyle) } as const)
      : ({
          kind: 'set',
          target: t,
          start: startFor(rng, t),
          prompt: i % 2 === 0 ? 'words' : 'digital',
        } as const),
  );
}

/** Day minutes with distinct values; `edge` forces hour 0 or 12. */
function dayMinutes(rng: Rng, n: number, used: Set<number>, edge: boolean): number[] {
  const out: number[] = [];
  while (out.length < n) {
    const h = edge && out.length === 0 ? pickOne(rng, [0, 12]) : randomInt(rng, 24);
    const d = h * 60 + randomInt(rng, 60);
    if (!used.has(d)) {
      used.add(d);
      out.push(d);
    }
  }
  return out;
}

function h24Round(rng: Rng): Draft[] {
  const used = new Set<number>();
  return [
    ...dayMinutes(rng, 4, used, false).map((d) => ({ kind: 'read24', dayMinute: d }) as const),
    ...dayMinutes(rng, 3, used, true).map((d) => ({ kind: 'to24', dayMinute: d }) as const),
    ...dayMinutes(rng, 3, used, true).map(
      (d) => ({ kind: 'from24', dayMinute: d, start: startFor(rng, toTime12(d)) }) as const,
    ),
  ];
}

/** [start range, duration range] in minutes, per story. */
const STORY_RANGES: Readonly<Record<StoryId, readonly [number, number, number, number]>> = {
  bus: [6 * 60, 22 * 60, 12, 95],
  flight: [0, 1439, 75, 420],
  bake: [9 * 60, 20 * 60, 25, 80],
  training: [14 * 60, 20 * 60, 45, 120],
  movie: [10 * 60, 23 * 60, 85, 170],
  sleep: [20 * 60 + 30, 23 * 60 + 50, 420, 630],
  match: [9 * 60, 21 * 60, 40, 130],
};

function mathRound(rng: Rng): Draft[] {
  // The first shift always crosses midnight.
  const lateStart = between(rng, 22 * 60, 23 * 60 + 50);
  const toMidnight = 1440 - lateStart;
  const out: Draft[] = [
    { kind: 'shift', start: lateStart, delta: between(rng, toMidnight + 1, toMidnight + 180) },
    { kind: 'shift', start: between(rng, 0, 1439), delta: between(rng, 17, 300) },
    { kind: 'shift', start: between(rng, 0, 1439), delta: -between(rng, 17, 300) },
  ];
  const crossStart = between(rng, 21 * 60, 23 * 60 + 40);
  out.push({
    kind: 'elapsed',
    start: crossStart,
    end: wrapDay(crossStart + between(rng, 30, 400)),
  });
  for (let i = 0; i < 2; i += 1) {
    const s = between(rng, 0, 1439);
    out.push({ kind: 'elapsed', start: s, end: wrapDay(s + between(rng, 23, 400)) });
  }
  const stories = shuffle(rng, Object.keys(STORY_RANGES) as StoryId[]).slice(0, 4);
  for (const story of stories) {
    const [s0, s1, d0, d1] = STORY_RANGES[story];
    out.push({ kind: 'story', story, start: between(rng, s0, s1), duration: between(rng, d0, d1) });
  }
  return out;
}

function facesRound(rng: Rng): Draft[] {
  const rot = (): Rotation => pickOne(rng, [90, 180, 270] as const);
  const faces: Face[] = [
    face('roman'),
    face('roman'),
    face('ticks'),
    face('ticks'),
    face('bare'),
    face('arabic', true),
    face('arabic', true),
    face('arabic', false, rot()),
    face('arabic', false, rot()),
    face('roman', false, rot()),
  ];
  const used = new Set<string>();
  return faces.map((f) => {
    let t: Time12;
    do {
      // A bare face has only four marks: keep its times on five-minute steps.
      t = time(
        1 + randomInt(rng, 12),
        f.style === 'bare' ? 5 * randomInt(rng, 12) : randomInt(rng, 60),
      );
    } while (used.has(`${t.h}:${t.m}`));
    used.add(`${t.h}:${t.m}`);
    return { kind: 'read', time: t, face: f } as const;
  });
}

function anglesRound(rng: Rng): Draft[] {
  const out: Draft[] = [];
  for (let i = 0; i < 6; i += 1) {
    out.push({
      kind: 'angle',
      time: time(1 + randomInt(rng, 12), randomInt(rng, 60)),
      showClock: i >= 4,
    });
  }
  out.push({ kind: 'turn', hand: 'minute', minutes: between(rng, 7, 55) });
  out.push({ kind: 'turn', hand: 'minute', minutes: between(rng, 7, 55) });
  out.push({ kind: 'turn', hand: 'hour', minutes: between(rng, 10, 180) });
  out.push({ kind: 'turn', hand: 'hour', minutes: between(rng, 10, 180) });
  return out;
}

/** The 10 questions of a round, shuffled, with ids q1..q10. */
export function buildRound(stage: StageId, rng: Rng): ChallengeQuestion[] {
  let base: Draft[];
  switch (stage) {
    case 'parts':
      base = partsRound(rng);
      break;
    case 'h24':
      base = h24Round(rng);
      break;
    case 'math':
      base = mathRound(rng);
      break;
    case 'faces':
      base = facesRound(rng);
      break;
    case 'angles':
      base = anglesRound(rng);
      break;
    default:
      base = basicsRound(stage, rng);
  }
  return shuffle(rng, base).map((q, i) => ({ ...q, id: `q${i + 1}` }) as ChallengeQuestion);
}
