// API_SPEC 2.11 tables (AC-170 to AC-182).
import { describe, expect, it } from 'vitest';
import tutorCfg from '../../../src/content/data/tutor.json' with { type: 'json' };
import { diagnoseMistake, diagnoseTime } from '../../../src/domain/tutor/diagnose.ts';
import {
  chooseFeedback,
  dismissOffer,
  emptyLog,
  logAnswer,
  scriptId,
  sessionEndOffer,
  summarizeSkills,
} from '../../../src/domain/tutor/feedback.ts';
import {
  exercisedSkills,
  hydrateTutor,
  minuteSkill,
  observe,
  observeTime,
  sessionCount,
  skillHit,
  skillStatus,
  statusRank,
  updateSkills,
} from '../../../src/domain/tutor/skills.ts';
import { allTimes, time } from '../../../src/domain/time/time.ts';
import type { TutorConfig, TutorState } from '../../../src/domain/types.ts';

const cfg = tutorCfg as TutorConfig;
const t = (s: string) => {
  const [h, m] = s.split(':').map(Number);
  return time(h ?? 0, m ?? 0);
};
const tutorWith = (skills: TutorState['skills'], sessionNo = 5): TutorState => ({
  skills,
  mistakeTotals: {},
  sessionNo,
});

describe('diagnoseMistake (2.11.2)', () => {
  it.each([
    ['3:00', '12:15', 'MT-1', false],
    ['3:45', '9:19', 'MT-1', false],
    ['3:45', '3:15', 'MT-5', false],
    ['3:15', '2:45', 'MT-5', false],
    ['3:15', '3:03', 'MT-2', false],
    ['3:00', '3:12', 'MT-2', false],
    ['2:45', '3:45', 'MT-3', true],
    ['3:10', '2:10', 'MT-3', false],
    ['12:45', '1:45', 'MT-3', true],
    ['3:20', '3:25', 'MT-4', false],
    ['3:55', '4:00', 'MT-4', false],
    ['3:37', '3:38', 'MT-6', false],
    ['3:05', '3:01', 'MT-2', false],
    ['3:15', '7:40', 'MT-0', false],
    ['2:45', '9:10', 'MT-0', false],
    ['3:58', '3:12', 'MT-2', false],
  ])('%s answered %s → %s', (target, given, type, late) => {
    const d = diagnoseTime(t(target), t(given));
    expect(d.type).toBe(type);
    expect(d.late === true).toBe(late);
  });

  it('classifies taps', () => {
    expect(diagnoseMistake({ kind: 'hourHand' }, { kind: 'minuteHand' })).toEqual({ type: 'MT-7' });
    expect(diagnoseMistake({ kind: 'number', n: 4 }, { kind: 'number', n: 5 })).toEqual({
      type: 'MT-0',
    });
    expect(() => diagnoseMistake({ kind: 'hourHand' }, t('3:00'))).toThrow(TypeError);
  });

  it('returns exactly one known type for a sample of all wrong answers', () => {
    const times = allTimes();
    for (let i = 0; i < times.length; i += 7) {
      for (let j = 0; j < times.length; j += 13) {
        if (i !== j) {
          expect(diagnoseTime(times[i]!, times[j]!).type).toMatch(/^MT-[0-6]$/u);
        }
      }
    }
  });
});

describe('skills (2.11.1, 2.11.3)', () => {
  it.each([
    [undefined, 'notTried'],
    ['000', 'tooEarly'],
    ['1010', 'practiceMore'],
    ['11110', 'gettingThere'],
    ['111110', 'strong'],
    ['1110110011', 'gettingThere'], // API_SPEC shows "1110111011" (8 of 10) labelled 10/7: the string is a typo
    ['1110111011', 'strong'],
    ['1101101010', 'practiceMore'],
    ['', 'notTried'],
  ])('status of %j is %s', (obs, status) => {
    expect(skillStatus(obs === undefined ? undefined : { obs, lastSession: 0 }, cfg)).toBe(status);
  });

  it('ranks statuses', () => {
    expect(statusRank('practiceMore')).toBe(1);
    expect(statusRank('gettingThere')).toBe(2);
    expect(statusRank('strong')).toBe(3);
    expect(statusRank('tooEarly')).toBe(0);
  });

  it('maps minutes and exercised skills', () => {
    expect([0, 30, 15, 45, 20, 7].map(minuteSkill)).toEqual([
      'SK-04',
      'SK-05',
      'SK-06',
      'SK-06',
      'SK-07',
      'SK-08',
    ]);
    expect(exercisedSkills(t('3:45'), 'read')).toEqual([
      'SK-01',
      'SK-02',
      'SK-03',
      'SK-06',
      'SK-09',
    ]);
    expect(exercisedSkills(t('3:00'), 'set')).toEqual(['SK-01', 'SK-10', 'SK-11', 'SK-04']);
  });

  it('observes first attempts (2.11.3 table)', () => {
    const q = { id: 'q', kind: 'readMC' as const, target: t('3:45'), options: [] };
    expect(observe(q, t('3:15'), { type: 'MT-5' })).toEqual([
      { skill: 'SK-01', correct: true },
      { skill: 'SK-02', correct: true },
      { skill: 'SK-03', correct: true },
      { skill: 'SK-06', correct: false },
      { skill: 'SK-09', correct: false },
    ]);
    expect(observeTime(t('2:45'), 'read', t('3:45'), { type: 'MT-3', late: true })).toEqual([
      { skill: 'SK-01', correct: true },
      { skill: 'SK-02', correct: false },
      { skill: 'SK-03', correct: false },
      { skill: 'SK-06', correct: true },
      { skill: 'SK-09', correct: true },
    ]);
    expect(observeTime(t('3:00'), 'set', t('12:15'), { type: 'MT-1' })).toEqual([
      { skill: 'SK-01', correct: false },
      { skill: 'SK-10', correct: false },
      { skill: 'SK-11', correct: false },
      { skill: 'SK-04', correct: false },
    ]);
    expect(observeTime(t('4:30'), 'set', null, null).every((o) => o.correct)).toBe(true);
    const tap = {
      id: 'q',
      kind: 'tapPart' as const,
      target: { kind: 'hourHand' as const },
      variant: 'named' as const,
      display: t('3:00'),
    };
    expect(observe(tap, { kind: 'minuteHand' }, { type: 'MT-7' })).toEqual([
      { skill: 'SK-01', correct: false },
    ]);
    const num = { ...tap, target: { kind: 'number' as const, n: 4 as const } };
    expect(observe(num, { kind: 'number', n: 5 }, { type: 'MT-0' })).toEqual([]);
  });

  it('updates a sliding window and tallies (2.11.3)', () => {
    const before = tutorWith({ 'SK-06': { obs: '0111111111', lastSession: 1 } }, 4);
    const after = updateSkills(
      before,
      [
        { skill: 'SK-06', correct: false },
        { skill: 'SK-02', correct: true },
      ],
      { type: 'MT-5' },
      cfg,
    );
    expect(after.skills['SK-06']).toEqual({ obs: '1111111110', lastSession: 4 });
    expect(after.skills['SK-02']).toEqual({ obs: '1', lastSession: 4 });
    expect(after.mistakeTotals['MT-5']).toBe(1);
    expect(before.skills['SK-02']).toBeUndefined();
    expect(updateSkills(before, [], { type: 'MT-0' }, cfg).mistakeTotals).toEqual({});
  });

  it('derives the session counter (UD-15)', () => {
    const p = {
      L0: {
        unlocked: true,
        bestStars: 3 as const,
        mastered: true,
        lessonDone: true,
        sessionsCompleted: 1,
      },
      L1: {
        unlocked: true,
        bestStars: 2 as const,
        mastered: true,
        lessonDone: true,
        sessionsCompleted: 2,
      },
      L2: {
        unlocked: true,
        bestStars: 1 as const,
        mastered: true,
        lessonDone: true,
        sessionsCompleted: 2,
      },
      L3: {
        unlocked: true,
        bestStars: 0 as const,
        mastered: false,
        lessonDone: true,
        sessionsCompleted: 2,
      },
    };
    expect(sessionCount(p)).toBe(7);
    expect(hydrateTutor({ skills: {}, mistakeTotals: {} }, p).sessionNo).toBe(7);
  });

  it('maps mistakes to the sub-skill they hit', () => {
    expect(skillHit({ type: 'MT-1' }, null)).toBe('SK-01');
    expect(skillHit({ type: 'MT-3', late: true }, null)).toBe('SK-03');
    expect(skillHit({ type: 'MT-3' }, null)).toBe('SK-02');
    expect(skillHit({ type: 'MT-2' }, t('3:15'))).toBe('SK-06');
    expect(skillHit({ type: 'MT-4' }, null)).toBe('SK-07');
    expect(skillHit({ type: 'MT-6' }, null)).toBe('SK-08');
    expect(skillHit({ type: 'MT-5' }, null)).toBe('SK-09');
    expect(skillHit({ type: 'MT-0' }, null)).toBe('SK-02');
  });
});

describe('chooseFeedback (2.11.5)', () => {
  const base = {
    correct: true,
    attempt: 1 as const,
    diagnosis: null,
    band: 'B' as const,
    statusBefore: {},
    statusAfter: {},
    log: emptyLog(),
    questionIndex: 4,
    exercised: [],
  };

  it('praises a streak of 3 once, respecting the rate limit', () => {
    expect(chooseFeedback({ ...base, log: { ...emptyLog(), streak: 2 } }, cfg)).toMatchObject({
      kind: 'praise',
      trigger: 'streak3',
    });
    expect(
      chooseFeedback({ ...base, log: { ...emptyLog(), streak: 2, lastPraiseAtQuestion: 3 } }, cfg),
    ).toEqual({ kind: 'confirm' });
    expect(
      chooseFeedback(
        { ...base, log: { ...emptyLog(), streak: 2, streakMilestonesPraised: [3] } },
        cfg,
      ),
    ).toEqual({ kind: 'confirm' });
    expect(chooseFeedback({ ...base, log: { ...emptyLog(), streak: 4 } }, cfg)).toMatchObject({
      trigger: 'streak5',
    });
  });

  it('band C only praises reaching strong', () => {
    expect(chooseFeedback({ ...base, band: 'C', log: { ...emptyLog(), streak: 4 } }, cfg)).toEqual({
      kind: 'confirm',
    });
    const p = chooseFeedback(
      {
        ...base,
        band: 'C',
        statusBefore: { 'SK-06': 'gettingThere' },
        statusAfter: { 'SK-06': 'strong' },
      },
      cfg,
    );
    expect(p).toMatchObject({
      kind: 'praise',
      trigger: 'reachedStrong',
      skill: 'SK-06',
      messageKey: 'praise.reachedStrong.C.0',
    });
  });

  it('praises progress and overcoming a mistake', () => {
    expect(
      chooseFeedback(
        { ...base, statusBefore: { 'SK-06': 'gettingThere' }, statusAfter: { 'SK-06': 'strong' } },
        cfg,
      ),
    ).toMatchObject({ trigger: 'reachedStrong' });
    const log = {
      ...emptyLog(),
      mistakes: [{ diagnosis: { type: 'MT-5' as const }, target: t('3:45') }],
    };
    expect(chooseFeedback({ ...base, band: 'A', log, exercised: ['SK-09'] }, cfg)).toMatchObject({
      trigger: 'mistakeOvercome',
    });
    expect(
      chooseFeedback(
        {
          ...base,
          statusBefore: { 'SK-06': 'practiceMore' },
          statusAfter: { 'SK-06': 'gettingThere' },
        },
        cfg,
      ),
    ).toMatchObject({ trigger: 'statusUp' });
    expect(chooseFeedback(base, cfg)).toEqual({ kind: 'confirm' });
  });

  it('hints first, then demonstrates', () => {
    const late = { type: 'MT-3' as const, late: true as const };
    expect(chooseFeedback({ ...base, correct: false, diagnosis: late }, cfg)).toMatchObject({
      kind: 'hint',
      messageKey: 'explain.MT-3.late',
    });
    expect(
      chooseFeedback({ ...base, correct: false, attempt: 2, diagnosis: { type: 'MT-5' } }, cfg),
    ).toMatchObject({ kind: 'demonstrate', scriptId: 'explain.MT-5' });
    expect(chooseFeedback({ ...base, correct: false, diagnosis: null }, cfg)).toMatchObject({
      kind: 'hint',
      messageKey: 'explain.MT-0',
    });
    expect(scriptId({ type: 'MT-3' })).toBe('explain.MT-3');
  });

  it('logs answers', () => {
    const plan = { kind: 'praise' as const, trigger: 'streak3' as const, messageKey: 'x' };
    const log = logAnswer(
      { ...emptyLog(), streak: 2 },
      { correct: true, attempt: 1, diagnosis: null, target: null },
      plan,
      2,
    );
    expect(log).toMatchObject({
      streak: 3,
      streakMilestonesPraised: [3],
      lastPraiseAtQuestion: 2,
      praiseCount: 1,
    });
    const miss = logAnswer(
      log,
      { correct: false, attempt: 1, diagnosis: { type: 'MT-2' }, target: null },
      { kind: 'confirm' },
      3,
    );
    expect(miss.streak).toBe(0);
    expect(miss.mistakes).toHaveLength(1);
  });
});

describe('session-end offers and summary (2.11.6, 2.11.7)', () => {
  const games = [
    {
      id: 'matchIt' as const,
      trains: [
        'SK-01',
        'SK-02',
        'SK-03',
        'SK-04',
        'SK-05',
        'SK-06',
        'SK-07',
        'SK-08',
        'SK-09',
      ] as const,
    },
    { id: 'myDay' as const, trains: ['SK-10', 'SK-11'] as const },
  ].map((g) => ({ ...g, trains: [...g.trains] }));
  const weak = { obs: '1000', lastSession: 5 };

  it('offers focus practice after 0 stars with a repeated mistake', () => {
    const log = {
      ...emptyLog(),
      mistakes: [1, 2, 3].map(() => ({ diagnosis: { type: 'MT-1' as const }, target: null })),
    };
    expect(
      sessionEndOffer(
        { stars: 0, log, tutor: tutorWith({}), games, offered: ['matchIt', 'myDay'] },
        cfg,
      ),
    ).toEqual({ kind: 'focus', mistake: 'MT-1', skill: 'SK-01' });
  });

  it('offers a game for a weak skill, with snooze', () => {
    const tutor = tutorWith({ 'SK-01': weak }, 6);
    expect(
      sessionEndOffer(
        { stars: 1, log: emptyLog(), tutor, games, offered: ['matchIt', 'myDay'] },
        cfg,
      ),
    ).toEqual({ kind: 'game', gameId: 'matchIt', forSkill: 'SK-01' });
    expect(
      sessionEndOffer(
        {
          stars: 1,
          log: emptyLog(),
          tutor: tutorWith({ 'SK-11': weak }),
          games,
          offered: ['matchIt'],
        },
        cfg,
      ),
    ).toBeNull();
    const dismissed = { ...dismissOffer(tutor, 'game:matchIt', 6), sessionNo: 8 };
    expect(
      sessionEndOffer(
        { stars: 1, log: emptyLog(), tutor: dismissed, games, offered: ['matchIt'] },
        cfg,
      ),
    ).toBeNull();
    expect(
      sessionEndOffer(
        {
          stars: 1,
          log: emptyLog(),
          tutor: { ...dismissed, sessionNo: 9 },
          games,
          offered: ['matchIt'],
        },
        cfg,
      ),
    ).toMatchObject({ gameId: 'matchIt' });
    expect(
      sessionEndOffer(
        { stars: 2, log: emptyLog(), tutor: tutorWith({}), games, offered: ['matchIt'] },
        cfg,
      ),
    ).toBeNull();
  });

  it('summarizes all 11 skills for adults', () => {
    const tutor: TutorState = {
      skills: {
        'SK-04': { obs: '1111111111', lastSession: 2 },
        'SK-06': { obs: '1001010', lastSession: 7 },
        'SK-09': { obs: '110', lastSession: 7 },
        'SK-11': { obs: '11101', lastSession: 6 },
      },
      mistakeTotals: { 'MT-3': 3, 'MT-5': 2, 'MT-2': 1 },
      sessionNo: 7,
    };
    const progress = {
      L1: {
        unlocked: true,
        bestStars: 2 as const,
        mastered: true,
        lessonDone: true,
        sessionsCompleted: 2,
      },
      L2: {
        unlocked: true,
        bestStars: 0 as const,
        mastered: false,
        lessonDone: false,
        sessionsCompleted: 0,
      },
    };
    const s = summarizeSkills(tutor, cfg, { progress, games, levels: [0, 1, 2] });
    expect(s.skills).toHaveLength(11);
    expect(s.skills.find((x) => x.skill === 'SK-09')?.label).toBe('gettingStarted');
    expect(s.topMistakes).toEqual(['MT-3', 'MT-5']);
    expect(s.practice).toEqual([{ level: 1, sessionsCompleted: 2 }]);
    expect(s.suggestion).toEqual({ kind: 'game', gameId: 'matchIt' });
    const none = summarizeSkills({ skills: {}, mistakeTotals: {}, sessionNo: 0 }, cfg, {
      progress,
      games,
      levels: [0, 1, 2],
    });
    expect(none.suggestion).toEqual({ kind: 'level', level: 2 });
  });
});
