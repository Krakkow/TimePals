// DATA_MODEL §2 (load and repair), API_SPEC 3.x (session flow), content validation.
import { describe, expect, it } from 'vitest';
import { validateContent } from '../../../src/application/content/validate.ts';
import {
  chooseBand,
  defaultState,
  loadState,
  parseStored,
} from '../../../src/application/persistence/state.ts';
import {
  currentQuestion,
  sessionReducer,
  sessionResult,
  startFocus,
  startSession,
  type SessionState,
} from '../../../src/application/practice/session.ts';
import type { ContentBundle } from '../../../src/application/ports.ts';
import { hydrateTutor } from '../../../src/domain/tutor/skills.ts';
import type { Answer, Time12 } from '../../../src/domain/types.ts';
import { buildBundle } from '../../../src/infrastructure/content/repository.ts';

const bundle = buildBundle();
const cfg = bundle.tutor;

describe('loadState', () => {
  const good = () => {
    const s = chooseBand(defaultState('he'), bundle.bandPresets.B);
    return JSON.parse(JSON.stringify(s)) as Record<string, unknown>;
  };

  it('starts fresh for missing, corrupt or foreign data', () => {
    expect(loadState(null, 'en')).toEqual(defaultState('en'));
    expect(loadState(parseStored('{nope'), 'he')).toEqual(defaultState('he'));
    expect(parseStored(null)).toBeNull();
    expect(loadState({ schemaVersion: 2 }, 'en')).toEqual(defaultState('en'));
    expect(loadState([], 'en')).toEqual(defaultState('en'));
  });

  it('round-trips a valid state', () => {
    const s = good();
    expect(loadState(s, 'en')).toEqual(s);
    expect(loadState(s, 'en').progress['L1']?.unlocked).toBe(true);
  });

  it('resets everything when settings or progress are bad', () => {
    const s = good();
    (s['settings'] as Record<string, unknown>)['band'] = 'Z';
    expect(loadState(s, 'en')).toEqual(defaultState('en'));
    const p = good();
    (p['progress'] as Record<string, Record<string, unknown>>)['L1']!['bestStars'] = 4;
    expect(loadState(p, 'en')).toEqual(defaultState('en'));
  });

  it('resets only a bad games or tutor slice, and repairs small issues', () => {
    const s = good();
    s['games'] = { matchIt: { plays: 1, bestScore: 5, bestOutOf: 3 } };
    s['tutor'] = { skills: { 'SK-01': { obs: '012', lastSession: 0 } }, mistakeTotals: {} };
    const out = loadState(s, 'en');
    expect(out.games).toEqual({});
    expect(out.tutor).toEqual({ skills: {}, mistakeTotals: {} });
    expect(out.settings.band).toBe('B');

    const r = good();
    (r['progress'] as Record<string, unknown>)['L9'] = 'junk';
    (r['progress'] as Record<string, Record<string, unknown>>)['L1']!['bestStars'] = 2;
    r['tutor'] = {
      skills: {
        'SK-01': { obs: '111111111111110', lastSession: 50 },
        'SK-99': { obs: '1', lastSession: 0 },
      },
      mistakeTotals: { 'MT-3': 2, 'MT-0': 9 },
      suggestion: { key: 'focus', dismissedAtSession: 9 },
    };
    const fixed = loadState(r, 'en');
    expect(fixed.progress['L1']?.mastered).toBe(true);
    expect('L9' in fixed.progress).toBe(false);
    expect(fixed.tutor.skills['SK-01']).toEqual({ obs: '1111111110', lastSession: 0 });
    expect(fixed.tutor.mistakeTotals).toEqual({ 'MT-3': 2 });
    expect(fixed.tutor.suggestion).toEqual({ key: 'focus', dismissedAtSession: 0 });
  });

  it('band choice keeps existing progress', () => {
    const s = chooseBand(defaultState('en'), bundle.bandPresets.A);
    expect(s.settings.band).toBe('A');
    const c = chooseBand(s, bundle.bandPresets.C);
    expect(c.progress['L4']?.unlocked).toBe(true);
  });
});

/** Answers the current question correctly. */
function right(s: SessionState): Answer {
  const q = currentQuestion(s);
  switch (q.kind) {
    case 'tapPart':
      return { kind: 'part', part: q.target };
    case 'readMC':
    case 'pickClock':
      return {
        kind: 'option',
        index: q.options.findIndex((o) => o.h === q.target.h && o.m === q.target.m),
      };
    case 'readTyped':
      return { kind: 'typed', text: `${q.target.h}:${String(q.target.m).padStart(2, '0')}` };
    case 'setClock':
      return { kind: 'time', time: q.target };
  }
}

function wrong(s: SessionState): Answer {
  const q = currentQuestion(s);
  const t = (q as { target: Time12 }).target;
  const off: Time12 = { h: (t.h % 12) + 1, m: t.m } as Time12;
  if (q.kind === 'readMC' || q.kind === 'pickClock') {
    return { kind: 'option', index: q.options.findIndex((o) => o.h !== t.h || o.m !== t.m) };
  }
  if (q.kind === 'readTyped') {
    return { kind: 'typed', text: `${off.h}:${String(off.m).padStart(2, '0')}` };
  }
  return { kind: 'time', time: off };
}

describe('practice session flow', () => {
  const level = bundle.levels[3]!;
  const tutor = hydrateTutor({ skills: {}, mistakeTotals: {} }, {});

  it('scores a perfect run as 3 stars and mastered', () => {
    let s = startSession(level, 'B', tutor, cfg, 11);
    while (s.phase !== 'finished') {
      s = sessionReducer(s, { type: 'answer', answer: right(s) }, cfg);
      expect(s.phase).toBe('feedbackCorrect');
      s = sessionReducer(s, { type: 'next' }, cfg);
    }
    expect(sessionResult(s, cfg)).toMatchObject({
      total: 10,
      firstAttemptCorrect: 10,
      stars: 3,
      mastered: true,
    });
    expect(Object.keys(s.tutor.skills).length).toBeGreaterThan(0);
  });

  it('walks hint, retry, demonstration and reveal; ignores out-of-phase actions', () => {
    let s = startSession(level, 'B', tutor, cfg, 5);
    expect(sessionReducer(s, { type: 'next' }, cfg)).toBe(s);
    s = sessionReducer(s, { type: 'answer', answer: wrong(s) }, cfg);
    expect(s.phase).toBe('hint');
    expect(s.feedback).not.toBeNull();
    expect(sessionReducer(s, { type: 'answer', answer: right(s) }, cfg)).toBe(s);
    s = sessionReducer(s, { type: 'retry' }, cfg);
    expect(s).toMatchObject({ phase: 'answering', attempt: 2 });
    s = sessionReducer(s, { type: 'answer', answer: wrong(s) }, cfg);
    expect(s.phase).toBe('demonstrating');
    s = sessionReducer(s, { type: 'demoDone' }, cfg);
    expect(s.phase).toBe('revealed');
    s = sessionReducer(s, { type: 'next' }, cfg);
    expect(s.outcomes[0]).toMatchObject({ firstAttemptCorrect: false, attemptsUsed: 2 });
    expect(s.index).toBe(1);
  });

  it('a typing slip is a notice, not a mistake', () => {
    let s = startSession(level, 'B', tutor, cfg, 1);
    while (currentQuestion(s).kind !== 'readTyped') {
      s = sessionReducer(
        sessionReducer(s, { type: 'answer', answer: right(s) }, cfg),
        { type: 'next' },
        cfg,
      );
    }
    const t = sessionReducer(s, { type: 'answer', answer: { kind: 'typed', text: 'abc' } }, cfg);
    expect(t).toMatchObject({ phase: 'answering', notice: 'format', attempt: 1 });
  });

  it('focus practice opens with a demonstration and leaves the tutor alone', () => {
    let s = startFocus(level, 'B', tutor, cfg, 3, 'SK-06');
    expect(s.phase).toBe('demonstrating');
    expect(s.plan.length).toBe(cfg.focusPractice.questions);
    s = sessionReducer(s, { type: 'demoDone' }, cfg);
    expect(s.phase).toBe('answering');
    s = sessionReducer(s, { type: 'answer', answer: right(s) }, cfg);
    expect(s.tutor).toBe(tutor);
  });
});

describe('content validation', () => {
  it('passes for the shipped content in MVP mode', () => {
    expect(validateContent(bundle)).toEqual([]);
  });

  it('passes release mode now that every Hebrew row is confirmed, and flags a reopened row (R-22)', () => {
    expect(validateContent(bundle, true)).toEqual([]);
    const reopened = JSON.parse(JSON.stringify(bundle)) as ContentBundle;
    (reopened.phraseRules.he as unknown as { oClock: { status: string } }).oClock.status =
      'provisional';
    expect(validateContent(reopened, true).some((e) => e.includes('R-22'))).toBe(true);
  });

  it('reports every kind of broken cross-reference', () => {
    const b = JSON.parse(JSON.stringify(bundle)) as ContentBundle;
    const mut = b as unknown as {
      levels: Array<{
        tiers: { core: unknown } | null;
        mix: Record<string, Record<string, number> | null>;
        unlocksOnMastery: number[];
      }>;
      bandPresets: Record<string, { band: string }>;
      lessons: Record<string, Array<{ textKey: string }>>;
      games: { myDay: { scenes: Array<{ window: { from: number; to: number } }> } };
    };
    mut.levels[3]!.tiers = {
      core: { kind: 'list', minutes: [15, 45] },
      lower: { kind: 'list', minutes: [0, 15, 30] },
    } as never;
    mut.levels[2]!.mix['B'] = { readMC: 1 };
    mut.levels[1]!.unlocksOnMastery = [4.5];
    mut.bandPresets['A']!.band = 'C';
    mut.lessons['L1']![0]!.textKey = 'nope.key';
    for (const scene of mut.games.myDay.scenes) {
      scene.window = { from: 10, to: 11 };
    }
    const errors = validateContent(b).join('\n');
    for (const part of [
      'exactly one tier',
      'mix has 1',
      'unknown level',
      'preset A',
      'unknown text key',
      'my day',
    ]) {
      expect(errors).toContain(part);
    }
  });

  it('reports broken content', () => {
    const broken = JSON.parse(JSON.stringify(bundle)) as ContentBundle;
    const he: Partial<Record<string, string>> = broken.messages.he;
    delete he['home.games'];
    const errors = validateContent(broken);
    expect(errors.some((e) => e.includes('home.games'))).toBe(true);
  });
});
