// Edge cases and invalid inputs across the domain (QUALITY_GATES VF-3: domain 100% functions).
import { describe, expect, it } from 'vitest';
import enJson from '../../../src/content/data/phrases/en.json' with { type: 'json' };
import heJson from '../../../src/content/data/phrases/he.json' with { type: 'json' };
import levelsJson from '../../../src/content/data/levels.json' with { type: 'json' };
import tutorCfg from '../../../src/content/data/tutor.json' with { type: 'json' };
import { gameTimeSet } from '../../../src/domain/games/games.ts';
import {
  displayTimeWords,
  formatTimeWords,
  validatePhraseRules,
  type EnPhraseRules,
  type HePhraseRules,
} from '../../../src/domain/phrases/index.ts';
import { createRng, weightedIndex } from '../../../src/domain/practice/rng.ts';
import { planSession } from '../../../src/domain/practice/session.ts';
import { tierOf } from '../../../src/domain/practice/timeset.ts';
import { applySessionResult, initialProgress } from '../../../src/domain/progress/progress.ts';
import { pickHand } from '../../../src/domain/time/angles.ts';
import { time } from '../../../src/domain/time/time.ts';
import { emptyLog, sessionEndOffer, summarizeSkills } from '../../../src/domain/tutor/feedback.ts';
import { skillRate, taskOf } from '../../../src/domain/tutor/skills.ts';
import type {
  BandPreset,
  LevelConfig,
  TutorConfig,
  TutorState,
} from '../../../src/domain/types.ts';

const en = enJson as unknown as EnPhraseRules;
const he = heJson as unknown as HePhraseRules;
const levels = levelsJson as unknown as LevelConfig[];
const cfg = tutorCfg as TutorConfig;
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

describe('phrase rules validation', () => {
  it('accepts the shipped rules', () => {
    expect(validatePhraseRules(en)).toEqual([]);
    expect(validatePhraseRules(he)).toEqual([]);
  });

  it('reports missing words, duplicates and spacing', () => {
    const missing = clone(en) as unknown as { minuteNumbers: Record<string, string> };
    delete missing.minuteNumbers['7'];
    expect(validatePhraseRules(missing as unknown as EnPhraseRules).join('\n')).toMatch(/no /u);

    const dup = clone(en) as unknown as { hours: Record<string, string> };
    dup.hours['2'] = 'one';
    expect(validatePhraseRules(dup as unknown as EnPhraseRules).join('\n')).toMatch(/same phrase/u);

    const spaced = clone(en) as unknown as { hours: Record<string, string> };
    spaced.hours['3'] = 'three ';
    expect(validatePhraseRules(spaced as unknown as EnPhraseRules).join('\n')).toMatch(/spacing/u);
  });

  it('reports Hebrew rule violations', () => {
    const noun = clone(he) as unknown as { fixedMinutes: Record<string, { template: string }> };
    noun.fixedMinutes['5']!.template = '{hour} וְחָמֵשׁ דַּקּוֹת';
    expect(validatePhraseRules(noun as unknown as HePhraseRules).join('\n')).toMatch(/UD-13/u);

    const banned: HePhraseRules = { ...clone(he), forbidden: [...he.forbidden, 'וחמישה'] };
    expect(validatePhraseRules(banned).join('\n')).toMatch(/forbidden/u);

    expect(validatePhraseRules(he, true)).toEqual([]);
    const reopened = clone(he) as unknown as { oClock: { status: string } };
    reopened.oClock.status = 'provisional';
    expect(validatePhraseRules(reopened as unknown as HePhraseRules, true).join('\n')).toMatch(
      /R-22/u,
    );
  });

  it('displays words with the band niqqud setting', () => {
    expect(displayTimeWords(time(3, 30), he, { showNiqqud: false })).toBe(
      formatTimeWords(time(3, 30), he),
    );
    expect(displayTimeWords(time(3, 30), en, { showNiqqud: true }, 'sentence')).toBe(
      formatTimeWords(time(3, 30), en, { form: 'sentence' }),
    );
  });
});

describe('small fallbacks', () => {
  it('weightedIndex falls back to the last index', () => {
    expect(weightedIndex(() => 0.5, [0, 0])).toBe(1);
  });

  it('tierOf without a lower tier', () => {
    const l1 = levels[1]!;
    expect(
      tierOf(
        { ...l1, tiers: { core: { kind: 'list', minutes: [0] }, lower: null } } as LevelConfig,
        time(3, 30),
      ),
    ).toBeNull();
  });

  it('gameTimeSet rejects a missing level', () => {
    expect(() => gameTimeSet([], {}, 'B', 'matchIt')).toThrow(RangeError);
  });

  it('a mastered level with no unlocks unlocks nothing', () => {
    const preset = {
      band: 'B',
      initialUnlocks: [0, 1],
      visibleLevels: { mvp: [0, 1, 2, 3, 4, 5], r11: [0, 1, 2, 3, 4, 5, 6, 7] },
    } as unknown as BandPreset;
    const r = applySessionResult(
      initialProgress(preset),
      {
        level: 1,
        band: 'B',
        total: 10,
        firstAttemptCorrect: 10,
        stars: 3,
        coreAsked: 5,
        coreFirstTryCorrect: 5,
        mastered: true,
      },
      { levels: [], preset, release: 'mvp' },
    );
    expect(r.newlyUnlocked).toEqual([]);
  });

  it('pickHand prefers the minute hand when both tips are equally near', () => {
    const g = { center: { x: 100, y: 100 }, hourLength: 50, minuteLength: 50 };
    expect(pickHand({ x: 100, y: 60 }, time(12, 0), g, 10)).toBe('minute');
    expect(pickHand({ x: 100, y: 100 }, time(12, 0), { ...g, hourLength: 0 }, 10)).not.toBeNull();
  });

  it('skillRate and taskOf', () => {
    expect(skillRate(undefined)).toBe(1);
    expect(skillRate({ obs: '', lastSession: 0 })).toBe(1);
    expect(skillRate({ obs: '1100', lastSession: 0 })).toBe(0.5);
    expect(taskOf({ id: 'q', kind: 'readTyped', target: time(1, 0) })).toBe('read');
  });

  it('spaced review covers each overdue skill, oldest first', () => {
    const strong = (lastSession: number) => ({ obs: '1111111111', lastSession });
    const s: TutorState = {
      skills: { 'SK-04': strong(3), 'SK-06': strong(1) },
      mistakeTotals: {},
      sessionNo: 9,
    };
    const review = planSession(levels[4]!, 'B', s, cfg, createRng(2)).filter(
      (q) => q.reason === 'review',
    );
    expect(review).toHaveLength(Math.min(cfg.review.perSession.B, 2));
    expect(review.some((q) => [15, 45].includes((q as { target: { m: number } }).target.m))).toBe(
      true,
    );
  });
});

describe('tutor ties', () => {
  const tied: TutorState = {
    skills: { 'SK-06': { obs: '1000', lastSession: 1 }, 'SK-04': { obs: '1000', lastSession: 1 } },
    mistakeTotals: { 'MT-5': 2, 'MT-3': 2 },
    sessionNo: 2,
  };
  const games = [
    { id: 'matchIt' as const, trains: ['SK-04' as const, 'SK-06' as const] },
    { id: 'myDay' as const, trains: ['SK-06' as const] },
  ];

  it('breaks ties by id in the end-of-session offer', () => {
    const mistakes = [
      ...[1, 2].map(() => ({ diagnosis: { type: 'MT-5' as const }, target: time(3, 15) })),
      ...[1, 2].map(() => ({ diagnosis: { type: 'MT-3' as const }, target: time(3, 15) })),
    ];
    const tightCfg = { ...cfg, focusPractice: { ...cfg.focusPractice, minSameMistake: 2 } };
    expect(
      sessionEndOffer(
        { stars: 0, log: { ...emptyLog(), mistakes }, tutor: tied, games, offered: ['matchIt'] },
        tightCfg,
      ),
    ).toMatchObject({ kind: 'focus', mistake: 'MT-3' });
    expect(
      sessionEndOffer({ stars: 1, log: emptyLog(), tutor: tied, games, offered: ['matchIt'] }, cfg),
    ).toEqual({ kind: 'game', gameId: 'matchIt', forSkill: 'SK-04' });
  });

  it('breaks ties by id in the adult summary', () => {
    const s = summarizeSkills(tied, cfg, { progress: {}, games, levels: [0, 1] });
    expect(s.topMistakes).toEqual(['MT-3', 'MT-5']);
  });
});
