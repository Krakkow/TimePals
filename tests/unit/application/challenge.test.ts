// Band C challenge round reducer and the saved challenge record.
import { describe, expect, it } from 'vitest';
import {
  currentChallenge,
  lastAnswer,
  roundReducer,
  roundSummary,
  startRound,
  type RoundState,
} from '../../../src/application/challenge/round.ts';
import { defaultState, loadState } from '../../../src/application/persistence/state.ts';
import {
  expected,
  format24,
  initialChallenge,
  splitDuration,
  type ChallengeAnswer,
  type ChallengeQuestion,
} from '../../../src/domain/challenge/index.ts';
import { formatDigital } from '../../../src/domain/time/time.ts';

/** A right answer for any question. */
function rightAnswer(q: ChallengeQuestion): ChallengeAnswer {
  const e = expected(q);
  switch (e.kind) {
    case 'tap':
      return { kind: 'tap', n: e.n };
    case 'time12':
      return q.kind === 'set'
        ? { kind: 'set', time: e.time, pm: null }
        : { kind: 'text', text: formatDigital(e.time) };
    case 'time24':
      if (q.kind === 'from24') {
        const d = e.dayMinute;
        const h = Math.floor(d / 60) % 12;
        return { kind: 'set', time: { h: (h === 0 ? 12 : h) as 1, m: d % 60 }, pm: d >= 720 };
      }
      return { kind: 'text', text: format24(e.dayMinute) };
    case 'duration': {
      const { h, m } = splitDuration(e.minutes);
      return { kind: 'text', text: `${h}:${String(m).padStart(2, '0')}` };
    }
    case 'degrees':
      return { kind: 'text', text: String(e.value) };
  }
}

const answer = (s: RoundState, a: ChallengeAnswer, secondsLeft: number | null = 5) =>
  roundReducer(s, { type: 'answer', answer: a, secondsLeft });
const next = (s: RoundState) => roundReducer(s, { type: 'next' });

describe('challenge round', () => {
  it('plays a perfect round with growing streaks', () => {
    for (const stage of ['parts', 'minutes', 'h24', 'math', 'faces', 'angles'] as const) {
      let s = startRound(stage, 1234, true);
      expect(lastAnswer(s)).toBeNull();
      for (let i = 0; i < 10; i += 1) {
        s = answer(s, rightAnswer(currentChallenge(s)));
        expect(s.phase).toBe('feedback');
        expect(lastAnswer(s)?.correct).toBe(true);
        expect(s.streak).toBe(i + 1);
        s = next(s);
      }
      expect(s.phase).toBe('finished');
      expect(roundSummary(s).correct).toBe(10);
      expect(s.bestStreak).toBe(10);
      expect(s.score).toBeGreaterThan(1000);
      // The current question stays readable after the last one.
      expect(currentChallenge(s)).toBe(s.questions[9]);
    }
  });

  it('gives no speed bonus with the timer off', () => {
    let s = startRound('math', 7, false);
    s = answer(s, rightAnswer(currentChallenge(s)), 59);
    expect(lastAnswer(s)?.points).toEqual({ base: 100, speed: 0, streak: 0, total: 100 });
  });

  it('scores a timeout as a miss and resets the streak', () => {
    let s = startRound('h24', 99, true);
    s = answer(s, rightAnswer(currentChallenge(s)));
    s = next(s);
    expect(s.streak).toBe(1);
    s = answer(s, { kind: 'timeout' }, 0);
    expect(s.phase).toBe('feedback');
    expect(s.streak).toBe(0);
    expect(lastAnswer(s)).toEqual({
      correct: false,
      timedOut: true,
      points: { base: 0, speed: 0, streak: 0, total: 0 },
    });
    expect(roundSummary(s)).toEqual({ score: s.score, correct: 1, total: 10 });
  });

  it('flags typed text it cannot read without judging it', () => {
    let s = startRound('angles', 3, true);
    while (currentChallenge(s).kind === 'turn' && s.index < 9) {
      s = next(answer(s, rightAnswer(currentChallenge(s))));
    }
    const flagged = answer(s, { kind: 'text', text: '1:30' });
    expect(flagged.phase).toBe('answering');
    expect(flagged.notice).toBe(true);
    expect(flagged.answers).toHaveLength(s.answers.length);
    const judged = answer(flagged, rightAnswer(currentChallenge(flagged)));
    expect(judged.notice).toBe(false);
  });

  it('ignores actions out of turn', () => {
    const s = startRound('hours', 5, true);
    expect(next(s)).toBe(s);
    const fb = answer(s, { kind: 'timeout' });
    expect(answer(fb, { kind: 'timeout' })).toBe(fb);
  });
});

describe('saved challenge record', () => {
  const base = () => {
    const s = defaultState('en') as unknown as Record<string, unknown>;
    return JSON.parse(JSON.stringify(s)) as Record<string, unknown>;
  };

  it('starts empty, and older saves without it load with an empty record', () => {
    expect(defaultState('he').challenge).toEqual(initialChallenge());
    const old = base();
    delete old['challenge'];
    expect(loadState(old, 'en').challenge).toEqual(initialChallenge());
  });

  it('keeps a valid record and drops unknown stages', () => {
    const s = base();
    s['challenge'] = {
      xp: 2400,
      timer: false,
      stages: { minutes: { best: 1500, cleared: true, plays: 2 }, bogus: { x: 1 } },
    };
    expect(loadState(s, 'en').challenge).toEqual({
      xp: 2400,
      timer: false,
      stages: { minutes: { best: 1500, cleared: true, plays: 2 } },
    });
  });

  it('resets only the challenge slice when it is damaged, and caps huge numbers', () => {
    for (const bad of [
      null,
      { xp: -1, timer: true, stages: {} },
      { xp: 1, timer: 'yes', stages: {} },
      { xp: 1, timer: true, stages: [] },
      { xp: 1, timer: true, stages: { h24: { best: 'x', cleared: true, plays: 1 } } },
      { xp: 1, timer: true, stages: { h24: { best: 1, cleared: 1, plays: 1 } } },
    ]) {
      const s = base();
      s['challenge'] = bad;
      s['settings'] = { ...(s['settings'] as object), band: 'C' };
      const loaded = loadState(s, 'en');
      expect(loaded.challenge).toEqual(initialChallenge());
      expect(loaded.settings.band).toBe('C');
    }
    const s = base();
    s['challenge'] = {
      xp: 1e12,
      timer: true,
      stages: { h24: { best: 1e12, cleared: false, plays: 1e9 } },
    };
    const c = loadState(s, 'en').challenge;
    expect(c.xp).toBe(100_000_000);
    expect(c.stages.h24).toEqual({ best: 100_000_000, cleared: false, plays: 100000 });
  });
});
