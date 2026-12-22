// API_SPEC 2.12 and 2.13.
import { describe, expect, it } from 'vitest';
import gamesJson from '../../../src/content/data/games.json' with { type: 'json' };
import levelsJson from '../../../src/content/data/levels.json' with { type: 'json' };
import {
  createMatchRound,
  drawMyDayTimes,
  gameRecordAfter,
  gameTimeSet,
  isPersonalBest,
  matchItReducer,
  myDayReducer,
  myDayStep,
  startMyDay,
  type MyDayScene,
} from '../../../src/domain/games/games.ts';
import { detectLanguage, isolateLtr } from '../../../src/domain/locale/locale.ts';
import { createRng } from '../../../src/domain/practice/rng.ts';
import { minutesOf, timeSetFrom } from '../../../src/domain/practice/timeset.ts';
import { time, toMinutesOfCycle } from '../../../src/domain/time/time.ts';
import type { Band, LevelConfig, Progress } from '../../../src/domain/types.ts';

const levels = levelsJson as unknown as LevelConfig[];
const scenes = gamesJson.myDay.scenes as unknown as MyDayScene[];
const mastered = (id: number): Progress => ({
  [`L${id}`]: {
    unlocked: true,
    bestStars: 1,
    mastered: true,
    lessonDone: false,
    sessionsCompleted: 1,
  },
});
const fmt = (t: { h: number; m: number }) => `${t.h}:${String(t.m).padStart(2, '0')}`;

describe('gameTimeSet (BR-20)', () => {
  it.each([
    [3, 'B', 'matchIt', [0, 15, 30, 45]],
    [2, 'B', 'matchIt', [0, 30]],
    [5, 'C', 'matchIt', Array.from({ length: 60 }, (_, i) => i)],
    [5, 'C', 'myDay', Array.from({ length: 12 }, (_, i) => i * 5)],
    [4, 'A', 'matchIt', [0, 30]],
    [0, 'B', 'matchIt', [0]],
  ] as const)('mastered L%d, band %s, %s', (id, band, game, minutes) => {
    const p = id === 0 ? {} : mastered(id);
    expect(minutesOf(gameTimeSet(levels, p, band, game))).toEqual(minutes);
  });

  it('keeps the best score ratio', () => {
    expect(gameRecordAfter(undefined, 4, 5)).toEqual({ plays: 1, bestScore: 4, bestOutOf: 5 });
    expect(gameRecordAfter({ plays: 1, bestScore: 4, bestOutOf: 5 }, 3, 6)).toEqual({
      plays: 2,
      bestScore: 4,
      bestOutOf: 5,
    });
    expect(gameRecordAfter({ plays: 1, bestScore: 4, bestOutOf: 5 }, 6, 6)).toEqual({
      plays: 2,
      bestScore: 6,
      bestOutOf: 6,
    });
    expect(isPersonalBest({ plays: 1, bestScore: 4, bestOutOf: 6 }, 5, 6)).toBe(true);
    expect(isPersonalBest(undefined, 5, 6)).toBe(false);
  });
});

describe('Match It', () => {
  const def = { pairs: 3, faces: ['digital' as const], memory: false };
  const set = timeSetFrom({ kind: 'minutes', minutes: [0, 30] });

  it('makes a deterministic round of unique pairs', () => {
    const r = createMatchRound(def, set, createRng(4));
    expect(r.cards).toHaveLength(6);
    expect(createMatchRound(def, set, createRng(4))).toEqual(r);
    expect(new Set(r.cards.filter((c) => c.face === 'clock').map((c) => fmt(c.time))).size).toBe(3);
    expect(() => createMatchRound({ ...def, pairs: 30 }, set, createRng(1))).toThrow(RangeError);
  });

  it('counts first-try pairs and finishes', () => {
    let s = createMatchRound(def, set, createRng(4));
    s = matchItReducer(s, { type: 'select', cardId: 'p1c' });
    s = matchItReducer(s, { type: 'select', cardId: 'p1c' });
    expect(s.selected).toEqual([]);
    s = matchItReducer(s, { type: 'select', cardId: 'p1c' });
    s = matchItReducer(s, { type: 'select', cardId: 'p2f' });
    expect(s.mismatch).toEqual(['p1c', 'p2f']);
    expect(matchItReducer(s, { type: 'select', cardId: 'p3c' })).toBe(s);
    s = matchItReducer(s, { type: 'clearMismatch' });
    s = matchItReducer(s, { type: 'select', cardId: 'p1c' });
    s = matchItReducer(s, { type: 'select', cardId: 'p2c' });
    expect(s.selected).toEqual(['p2c']);
    s = matchItReducer(s, { type: 'select', cardId: 'p2f' });
    for (const p of ['p1', 'p3']) {
      s = matchItReducer(s, { type: 'select', cardId: `${p}c` });
      s = matchItReducer(s, { type: 'select', cardId: `${p}f` });
    }
    expect(s.phase).toBe('finished');
    expect(s.firstTryPairs).toBe(1);
    expect(matchItReducer(s, { type: 'select', cardId: 'p1c' })).toBe(s);
    expect(
      matchItReducer({ ...s, phase: 'playing' }, { type: 'select', cardId: 'nope' }).phase,
    ).toBe('playing');
  });
});

describe('My Day (BR-21, C-8)', () => {
  const set = (minutes: number[]) => timeSetFrom({ kind: 'minutes', minutes });

  it('computes the step', () => {
    expect(myDayStep(set([0]))).toBe(0);
    expect(myDayStep(set([0, 30]))).toBe(30);
    expect(myDayStep(set([0, 15, 30, 45]))).toBe(15);
    expect(myDayStep(set(Array.from({ length: 12 }, (_, i) => i * 5)))).toBe(5);
    expect(myDayStep(set(Array.from({ length: 60 }, (_, i) => i)))).toBe(1);
  });

  it("gives the fixed o'clock sequences of the spec", () => {
    expect(drawMyDayTimes(scenes, 'A', set([0]), createRng(1)).map(fmt)).toEqual([
      '7:00',
      '8:00',
      '12:00',
      '4:00',
      '8:00',
    ]);
    expect(drawMyDayTimes(scenes, 'B', set([0]), createRng(7)).map(fmt)).toEqual([
      '6:00',
      '7:00',
      '8:00',
      '12:00',
      '4:00',
      '8:00',
    ]);
  });

  it('stays bounded, ordered and in its windows for many seeds', () => {
    const cases: Array<[Band, number[]]> = [
      ['A', [0, 30]],
      ['B', [0, 15, 30, 45]],
      ['C', Array.from({ length: 12 }, (_, i) => i * 5)],
    ];
    for (const [band, minutes] of cases) {
      for (let seed = 0; seed < 300; seed += 1) {
        const ts = drawMyDayTimes(scenes, band, set(minutes), createRng(seed));
        const list = scenes.filter((s) => s.bands.includes(band));
        expect(ts).toHaveLength(list.length);
        let prev = -1;
        ts.forEach((x, i) => {
          const sc = list[i]!;
          const candidates = [0, 720]
            .map((off) => (toMinutesOfCycle(x) % 720) + off)
            .filter((d) => d >= sc.window.from && d <= sc.window.to);
          expect(candidates.length, `${band} ${sc.id} ${fmt(x)}`).toBeGreaterThan(0);
          const d = candidates[0]!;
          expect(d).toBeGreaterThan(prev);
          prev = d;
        });
      }
    }
  });

  it('runs the reducer with hint and reveal', () => {
    let s = startMyDay(scenes, 'A', set([0]), createRng(1));
    expect(s.times).toHaveLength(5);
    const wrong = time(1, 0);
    expect(myDayReducer(s, { type: 'next' })).toBe(s);
    s = myDayReducer(s, { type: 'submit', time: s.times[0]! });
    expect(s.phase).toBe('correct');
    expect(myDayReducer(s, { type: 'submit', time: wrong })).toBe(s);
    s = myDayReducer(s, { type: 'next' });
    s = myDayReducer(s, { type: 'submit', time: wrong });
    expect(s.phase).toBe('hint');
    s = myDayReducer(s, { type: 'submit', time: wrong });
    expect(s.phase).toBe('revealed');
    for (let i = 0; i < 3; i += 1) {
      s = myDayReducer(s, { type: 'next' });
      s = myDayReducer(s, { type: 'submit', time: s.times[s.eventIndex]! });
    }
    s = myDayReducer(s, { type: 'next' });
    expect(s).toMatchObject({ phase: 'finished', firstTryEvents: 4 });
  });
});

describe('locale (2.13)', () => {
  it.each([
    [['he-IL'], 'he'],
    [['he'], 'he'],
    [['HE-il'], 'he'],
    [['en-US'], 'en'],
    [['fr-FR'], 'en'],
    [[], 'en'],
    [['iw'], 'he'],
    [['iw-IL'], 'he'],
    [['en-US', 'he-IL'], 'he'],
    [['fr-FR', 'en-GB', 'he'], 'he'],
    [['hey'], 'en'],
    [['hr-HR'], 'en'],
    [['he_IL'], 'he'],
  ])('%j → %s', (langs, lang) => {
    expect(detectLanguage(langs)).toBe(lang);
  });

  it('isolates LTR text', () => {
    expect(isolateLtr('3:15')).toBe('\u20663:15\u2069');
  });
});
