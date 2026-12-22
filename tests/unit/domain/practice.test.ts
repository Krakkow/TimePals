// API_SPEC 2.9, 2.10, 2.11.4 (AC-060 to AC-063, AC-089 to AC-092, AC-174 to AC-177).
import { describe, expect, it } from 'vitest';
import levelsJson from '../../../src/content/data/levels.json' with { type: 'json' };
import presetsJson from '../../../src/content/data/bandPresets.json' with { type: 'json' };
import tutorCfg from '../../../src/content/data/tutor.json' with { type: 'json' };
import { createRng, pickOne, shuffle, weightedIndex } from '../../../src/domain/practice/rng.ts';
import {
  generateOptions,
  generateSession,
  judgeAnswer,
  planSession,
  replan,
  sessionKinds,
  stepDownPending,
  type PlannedQuestion,
} from '../../../src/domain/practice/session.ts';
import { minutesOf, tierOf, timeSetFrom } from '../../../src/domain/practice/timeset.ts';
import {
  applyBandChange,
  applySessionResult,
  computeStars,
  highestMastered,
  initialProgress,
  isMastered,
  levelProgress,
  markLessonDone,
  resetProgress,
  unlockAll,
} from '../../../src/domain/progress/progress.ts';
import { equalTime, time } from '../../../src/domain/time/time.ts';
import type {
  Band,
  BandPreset,
  LevelConfig,
  QuestionOutcome,
  Time12,
  TutorConfig,
  TutorState,
} from '../../../src/domain/types.ts';

const levels = levelsJson as unknown as LevelConfig[];
const presets = presetsJson as unknown as Record<Band, BandPreset>;
const cfg = tutorCfg as TutorConfig;
const L = (id: number) => levels[id] as LevelConfig;
const t = (s: string) => {
  const [h, m] = s.split(':').map(Number);
  return time(h ?? 0, m ?? 0);
};
const empty: TutorState = { skills: {}, mistakeTotals: {}, sessionNo: 0 };
const timeOf = (q: PlannedQuestion): Time12 => (q as { target: Time12 }).target;

describe('rng', () => {
  it('is deterministic and uniform enough', () => {
    const a = createRng(42);
    const b = createRng(42);
    const xs = Array.from({ length: 1000 }, () => a());
    expect(xs).toEqual(Array.from({ length: 1000 }, () => b()));
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(Math.abs(xs.reduce((s, x) => s + x, 0) / 1000 - 0.5)).toBeLessThan(0.05);
    expect(shuffle(createRng(1), [1, 2, 3]).sort()).toEqual([1, 2, 3]);
    expect(() => pickOne(createRng(1), [])).toThrow(RangeError);
    expect(weightedIndex(() => 0.99999, [1, 1])).toBe(1);
  });
});

describe('time sets and tiers', () => {
  it('builds the level sets', () => {
    expect([1, 2, 3, 4, 5].map((id) => timeSetFrom(L(id).timeSet as never).length)).toEqual([
      12, 24, 48, 144, 720,
    ]);
    expect(() => timeSetFrom({ kind: 'parts' })).toThrow(RangeError);
    expect(tierOf(L(4), t('3:15'))).toBe('lower');
    expect(tierOf(L(4), t('3:25'))).toBe('core');
    expect(tierOf(L(1), t('3:00'))).toBe('core');
    expect(tierOf(L(0), t('3:00'))).toBeNull();
    expect(tierOf(L(5), t('3:07'))).toBe('core');
    expect(tierOf(L(5), t('3:10'))).toBe('lower');
    expect(minutesOf(timeSetFrom(L(3).timeSet as never))).toEqual([0, 15, 30, 45]);
  });
});

describe('generateOptions (AC-063)', () => {
  it('includes the target once, only from the level set, with common-mistake distractors', () => {
    const set = timeSetFrom(L(3).timeSet as never);
    for (let seed = 0; seed < 50; seed += 1) {
      const opts = generateOptions(t('2:45'), set, 4, createRng(seed));
      expect(opts).toHaveLength(4);
      expect(opts.filter((o) => equalTime(o, t('2:45')))).toHaveLength(1);
      expect(opts.some((o) => equalTime(o, t('3:45')))).toBe(true);
      expect(new Set(opts.map((o) => `${o.h}:${o.m}`)).size).toBe(4);
      expect(opts.every((o) => set.some((s) => equalTime(s, o)))).toBe(true);
    }
    expect(() => generateOptions(t('1:00'), [t('1:00')], 3, createRng(1))).toThrow(RangeError);
  });
});

describe('sessions (AC-060 to AC-062, AC-176)', () => {
  it('follows the BR-11 mix and rules for every level and band', () => {
    for (const band of ['A', 'B', 'C'] as const) {
      for (const level of levels) {
        for (let seed = 0; seed < 60; seed += 1) {
          const qs = generateSession(level, band, createRng(seed), cfg);
          if (level.id === 0) {
            expect(qs).toHaveLength(5);
            expect(qs.every((q) => q.kind === 'tapPart')).toBe(true);
            const keys = qs.map((q) => JSON.stringify((q as { target: unknown }).target));
            expect(new Set(keys).size).toBe(5);
            continue;
          }
          expect(qs).toHaveLength(band === 'A' ? 6 : 10);
          const set = timeSetFrom(level.timeSet as never);
          const targets = qs.map((q) => (q as { target: Time12 }).target);
          expect(new Set(targets.map((x) => `${x.h}:${x.m}`)).size).toBe(targets.length);
          expect(targets.every((x) => set.some((s) => equalTime(s, x)))).toBe(true);
          const core = targets.filter((x) => tierOf(level, x) === 'core').length;
          expect(core).toBeGreaterThanOrEqual(band === 'A' ? 3 : 5);
          for (const q of qs) {
            if (q.kind === 'setClock') {
              expect(equalTime(q.start, q.target)).toBe(false);
              expect(q.start.m % q.granularity).toBe(0);
            }
          }
          const kinds = qs.map((q) => q.kind).sort();
          expect(kinds).toEqual(
            band === 'A'
              ? ['pickClock', 'pickClock', 'pickClock', 'setClock', 'setClock', 'setClock']
              : [
                  'readMC',
                  'readMC',
                  'readMC',
                  'readMC',
                  'readTyped',
                  'readTyped',
                  'readTyped',
                  'setClock',
                  'setClock',
                  'setClock',
                ],
          );
        }
      }
    }
  });

  it('is deterministic for a seed', () => {
    expect(generateSession(L(4), 'B', createRng(9), cfg)).toEqual(
      generateSession(L(4), 'B', createRng(9), cfg),
    );
  });

  it('rejects a band without a mix', () => {
    const noMix = { ...L(1), mix: { A: null, B: null, C: null } };
    expect(() => sessionKinds(noMix, 'A', createRng(1))).toThrow(RangeError);
  });

  it('weights toward a weak sub-skill (AC-174) and caps it (BR-28.4)', () => {
    const weak: TutorState = {
      skills: {
        'SK-06': { obs: '0001', lastSession: 1 },
        'SK-07': { obs: '111111', lastSession: 1 },
      },
      mistakeTotals: {},
      sessionNo: 2,
    };
    let quarter = 0;
    let total = 0;
    for (let seed = 0; seed < 400; seed += 1) {
      const qs = planSession(L(4), 'B', weak, cfg, createRng(seed));
      const ts = qs.map(timeOf);
      const n = ts.filter((x) => x.m === 15 || x.m === 45).length;
      expect(n).toBeLessThanOrEqual(6);
      quarter += n;
      total += ts.length;
    }
    expect(quarter / total).toBeGreaterThan(2 / 12); // uniform would be 2/12
  });

  it('steps up to core only when every core skill is strong (AC-175)', () => {
    const strong = { obs: '1111111111', lastSession: 4 };
    const s: TutorState = {
      skills: {
        'SK-01': strong,
        'SK-02': strong,
        'SK-03': strong,
        'SK-06': strong,
        'SK-09': strong,
        'SK-10': strong,
        'SK-11': strong,
      },
      mistakeTotals: {},
      sessionNo: 5,
    };
    for (let seed = 0; seed < 30; seed += 1) {
      const qs = planSession(L(3), 'B', s, cfg, createRng(seed));
      expect(
        qs.filter((q) => q.reason === 'normal').every((q) => [15, 45].includes(timeOf(q).m)),
      ).toBe(true);
    }
  });

  it('adds spaced review for an overdue strong skill (AC-177)', () => {
    const s: TutorState = {
      skills: { 'SK-04': { obs: '1111111111', lastSession: 2 } },
      mistakeTotals: {},
      sessionNo: 6,
    };
    for (let seed = 0; seed < 30; seed += 1) {
      const b = planSession(L(4), 'B', s, cfg, createRng(seed)).filter(
        (q) => q.reason === 'review',
      );
      expect(b).toHaveLength(1);
      expect(timeOf(b[0]!).m).toBe(0);
      expect(
        planSession(L(4), 'A', s, cfg, createRng(seed)).filter((q) => q.reason === 'review'),
      ).toHaveLength(1);
      expect(
        planSession(L(4), 'B', { ...s, sessionNo: 5 }, cfg, createRng(seed)).filter(
          (q) => q.reason === 'review',
        ),
      ).toHaveLength(0);
    }
  });

  it('steps down after two misses, at most 3 per session (AC-175)', () => {
    const out = (correct: boolean, q: PlannedQuestion): QuestionOutcome => ({
      questionId: q.id,
      tier: q.tier,
      reason: q.reason,
      firstAttemptCorrect: correct,
      attemptsUsed: 1,
      diagnoses: [],
    });
    let plan = planSession(L(4), 'B', empty, cfg, createRng(3));
    const asked: QuestionOutcome[] = [];
    const pattern = [false, false, true, true, false, false, true, false, false, true];
    pattern.forEach((ok, i) => {
      asked.push(out(ok, plan[i]!));
      plan = replan(plan, asked, L(4), 'B', empty, cfg, createRng(100 + i));
    });
    expect(plan.filter((q) => q.reason === 'stepDown').length).toBeLessThanOrEqual(3);
    expect(plan[2]!.reason).toBe('stepDown');
    expect([0, 15, 30, 45]).toContain(timeOf(plan[2]!).m);
    expect(plan.filter((q) => q.tier === 'core').length).toBeGreaterThanOrEqual(5);
    // L1 has no lower tier: no step-down.
    const l1 = planSession(L(1), 'B', empty, cfg, createRng(3));
    expect(
      replan(l1, [out(false, l1[0]!), out(false, l1[1]!)], L(1), 'B', empty, cfg, createRng(1)),
    ).toEqual(l1);
    expect(stepDownPending([out(false, l1[0]!), out(false, l1[1]!)], cfg)).toBe(2);
  });
});

describe('judgeAnswer', () => {
  const mc = {
    id: 'q',
    kind: 'readMC' as const,
    target: t('3:15'),
    options: [t('3:15'), t('3:45'), t('9:15'), t('2:15')],
  };
  it('judges each kind', () => {
    expect(judgeAnswer(mc, { kind: 'option', index: 0 })).toEqual({ status: 'correct' });
    expect(judgeAnswer(mc, { kind: 'option', index: 1 })).toMatchObject({
      status: 'incorrect',
      diagnosis: { type: 'MT-5' },
    });
    expect(() => judgeAnswer(mc, { kind: 'option', index: 9 })).toThrow(TypeError);
    expect(() => judgeAnswer(mc, { kind: 'typed', text: '3:15' })).toThrow(TypeError);
    const typed = { id: 'q', kind: 'readTyped' as const, target: t('12:00') };
    expect(judgeAnswer(typed, { kind: 'typed', text: '0:00' })).toEqual({ status: 'correct' });
    expect(judgeAnswer(typed, { kind: 'typed', text: '13:00' })).toEqual({
      status: 'notJudged',
      reason: 'range',
    });
    expect(judgeAnswer(typed, { kind: 'typed', text: '1:00' })).toMatchObject({
      status: 'incorrect',
    });
    const set = {
      id: 'q',
      kind: 'setClock' as const,
      target: t('4:30'),
      start: t('1:00'),
      granularity: 5 as const,
    };
    expect(judgeAnswer(set, { kind: 'time', time: t('4:30') })).toEqual({ status: 'correct' });
    expect(judgeAnswer(set, { kind: 'time', time: t('3:30') })).toMatchObject({
      diagnosis: { type: 'MT-3' },
    });
    const tap = {
      id: 'q',
      kind: 'tapPart' as const,
      target: { kind: 'hourHand' as const },
      variant: 'named' as const,
      display: t('3:00'),
    };
    expect(judgeAnswer(tap, { kind: 'part', part: { kind: 'hourHand' } })).toEqual({
      status: 'correct',
    });
    expect(judgeAnswer(tap, { kind: 'part', part: { kind: 'minuteHand' } })).toMatchObject({
      diagnosis: { type: 'MT-7' },
    });
    const num = { ...tap, target: { kind: 'number' as const, n: 4 as const } };
    expect(judgeAnswer(num, { kind: 'part', part: { kind: 'number', n: 4 } })).toEqual({
      status: 'correct',
    });
    expect(judgeAnswer(num, { kind: 'part', part: { kind: 'number', n: 5 } })).toMatchObject({
      status: 'incorrect',
    });
  });
});

describe('stars, mastery and unlocking (2.10)', () => {
  it.each([
    [10, 7, 0],
    [10, 8, 1],
    [10, 9, 2],
    [10, 10, 3],
    [6, 3, 0],
    [6, 4, 1],
    [6, 5, 2],
    [6, 6, 3],
    [5, 3, 0],
    [5, 4, 1],
    [5, 5, 3],
  ])('%d questions, %d right → %d stars', (total, right, stars) => {
    expect(computeStars(right, total)).toBe(stars);
  });

  it('rejects bad inputs', () => {
    expect(() => computeStars(3, 7)).toThrow(RangeError);
    expect(() => computeStars(11, 10)).toThrow(RangeError);
  });

  it('applies the BR-29 core gate', () => {
    expect(isMastered(1, { asked: 3, firstTryCorrect: 1 }, cfg)).toBe(false);
    expect(isMastered(1, { asked: 3, firstTryCorrect: 2 }, cfg)).toBe(true);
    expect(isMastered(0, { asked: 6, firstTryCorrect: 6 }, cfg)).toBe(false);
    expect(isMastered(1, null, cfg)).toBe(true);
    expect(isMastered(1, { asked: 3, firstTryCorrect: 0 }, { masteryCoreShare: 0 })).toBe(true);
  });

  const ctx = { levels, preset: presets.B, release: 'mvp' as const };
  const result = (level: number, stars: 0 | 1 | 2 | 3, mastered: boolean) => ({
    level: level as 1,
    band: 'B' as const,
    total: 10,
    firstAttemptCorrect: 8,
    stars,
    coreAsked: 5,
    coreFirstTryCorrect: 4,
    mastered,
  });

  it('unlocks, keeps best stars and counts sessions', () => {
    const p0 = initialProgress(presets.B);
    expect(levelProgress(p0, 1).unlocked).toBe(true);
    expect(levelProgress(p0, 2).unlocked).toBe(false);
    const r1 = applySessionResult(p0, result(1, 1, true), ctx);
    expect(r1).toMatchObject({ badgeAwarded: true, newlyUnlocked: [2] });
    const r2 = applySessionResult(r1.progress, result(1, 3, true), ctx);
    expect(r2.badgeAwarded).toBe(false);
    const r3 = applySessionResult(r2.progress, result(1, 1, true), ctx);
    expect(levelProgress(r3.progress, 1)).toMatchObject({ bestStars: 3, sessionsCompleted: 3 });
    const r4 = applySessionResult(r3.progress, result(2, 1, false), ctx);
    expect(levelProgress(r4.progress, 2)).toMatchObject({
      bestStars: 0,
      mastered: false,
      sessionsCompleted: 1,
    });
    expect(applySessionResult(p0, result(5, 3, true), ctx).newlyUnlocked).toEqual([]);
    expect(highestMastered(r3.progress)).toBe(1);
    expect(highestMastered(p0)).toBeNull();
  });

  it('band changes add unlocks and never relock (AC-023)', () => {
    const p = applySessionResult(initialProgress(presets.B), result(1, 2, true), ctx).progress;
    const c = applyBandChange(p, presets.C);
    expect([0, 1, 2, 3, 4].every((id) => levelProgress(c, id as 0).unlocked)).toBe(true);
    expect(levelProgress(c, 1).bestStars).toBe(2);
    expect(levelProgress(markLessonDone(c, 3), 3).lessonDone).toBe(true);
    expect(levelProgress(unlockAll(p, presets.B, 'mvp'), 5).unlocked).toBe(true);
    expect(resetProgress(presets.A)).toEqual(initialProgress(presets.A));
  });
});
