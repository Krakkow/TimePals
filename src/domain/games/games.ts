// Mini-games (API_SPEC 2.12; BR-20, BR-21, BR-23). Games never touch stars or mastery.
import { pickOne, shuffle } from '../practice/rng.ts';
import { minutesOf, timeSetFrom } from '../practice/timeset.ts';
import { highestMastered } from '../progress/progress.ts';
import { equalTime, time } from '../time/time.ts';
import type { Band, GameRecord, LevelConfig, LevelId, Progress, Rng, Time12 } from '../types.ts';

export type GameKey = 'matchIt' | 'myDay';

export function gameTimeSet(
  levels: readonly LevelConfig[],
  progress: Progress,
  band: Band,
  game: GameKey,
): Time12[] {
  let id: LevelId = highestMastered(progress) ?? 1;
  if (band === 'A') {
    id = Math.min(id, 2) as LevelId;
  }
  const level = levels.find((l) => l.id === id);
  if (level === undefined) {
    throw new RangeError(`no level ${id}`);
  }
  const set = timeSetFrom(level.timeSet);
  return game === 'myDay' && band !== 'A' ? set.filter((t) => t.m % 5 === 0) : set;
}

export function gameRecordAfter(
  prev: GameRecord | undefined,
  score: number,
  outOf: number,
): GameRecord {
  const plays = (prev?.plays ?? 0) + 1;
  if (
    prev === undefined ||
    prev.bestOutOf === 0 ||
    score / outOf > prev.bestScore / prev.bestOutOf
  ) {
    return { plays, bestScore: score, bestOutOf: outOf };
  }
  return { plays, bestScore: prev.bestScore, bestOutOf: prev.bestOutOf };
}

export function isPersonalBest(
  prev: GameRecord | undefined,
  score: number,
  outOf: number,
): boolean {
  return (
    prev !== undefined && prev.bestOutOf > 0 && score / outOf > prev.bestScore / prev.bestOutOf
  );
}

// ---------------------------------------------------------------------------- Match It

export type MatchFace = 'clock' | 'digital' | 'phrase';
export interface MatchCard {
  readonly id: string;
  readonly pairId: string;
  readonly face: MatchFace;
  readonly time: Time12;
}
export interface MatchItState {
  readonly cards: readonly MatchCard[];
  readonly selected: readonly string[];
  readonly matched: readonly string[];
  readonly firstTryPairs: number;
  readonly triedPairs: readonly string[];
  readonly mismatch: readonly string[];
  readonly phase: 'playing' | 'finished';
}
export interface MatchItBandDef {
  readonly pairs: number;
  readonly faces: ReadonlyArray<'digital' | 'phrase'>;
  readonly memory: boolean;
}

export function createMatchRound(
  def: MatchItBandDef,
  timeSet: readonly Time12[],
  rng: Rng,
): MatchItState {
  const times = shuffle(rng, timeSet).slice(0, def.pairs);
  if (times.length < def.pairs) {
    throw new RangeError('not enough times for the round');
  }
  const cards: MatchCard[] = [];
  times.forEach((t, i) => {
    const pairId = `p${i + 1}`;
    cards.push({ id: `${pairId}c`, pairId, face: 'clock', time: t });
    cards.push({ id: `${pairId}f`, pairId, face: pickOne(rng, def.faces), time: t });
  });
  return {
    cards: shuffle(rng, cards),
    selected: [],
    matched: [],
    firstTryPairs: 0,
    triedPairs: [],
    mismatch: [],
    phase: 'playing',
  };
}

export type MatchItAction = { type: 'select'; cardId: string } | { type: 'clearMismatch' };

export function matchItReducer(s: MatchItState, a: MatchItAction): MatchItState {
  if (a.type === 'clearMismatch') {
    return { ...s, mismatch: [], selected: [] };
  }
  if (s.phase === 'finished' || s.matched.includes(a.cardId) || s.mismatch.length > 0) {
    return s;
  }
  const card = s.cards.find((c) => c.id === a.cardId);
  if (card === undefined) {
    return s;
  }
  if (s.selected.includes(a.cardId)) {
    return { ...s, selected: s.selected.filter((id) => id !== a.cardId) };
  }
  const firstId = s.selected[0];
  if (firstId === undefined) {
    return { ...s, selected: [a.cardId] };
  }
  const first = s.cards.find((c) => c.id === firstId) as MatchCard;
  if (first.pairId === card.pairId) {
    const matched = [...s.matched, first.id, card.id];
    return {
      ...s,
      selected: [],
      matched,
      firstTryPairs: s.firstTryPairs + (s.triedPairs.includes(card.pairId) ? 0 : 1),
      phase: matched.length === s.cards.length ? 'finished' : 'playing',
    };
  }
  if ((first.face === 'clock') === (card.face === 'clock')) {
    // Two cards of the same type: no pairing attempt, just switch the selection.
    return { ...s, selected: [a.cardId] };
  }
  const tried = new Set([...s.triedPairs, first.pairId, card.pairId]);
  return {
    ...s,
    selected: [first.id, card.id],
    mismatch: [first.id, card.id],
    triedPairs: [...tried],
  };
}

// ---------------------------------------------------------------------------- My Day

export type SceneId = 'wakeUp' | 'breakfast' | 'leaveHome' | 'lunch' | 'playOutside' | 'bedtime';
export interface MyDayScene {
  readonly id: SceneId;
  readonly bands: readonly Band[];
  readonly window: { readonly from: number; readonly to: number };
  readonly anchor: Record<Band, number>;
}

export function myDayStep(timeSet: readonly Time12[]): 0 | 1 | 5 | 15 | 30 {
  const mins = minutesOf(timeSet);
  if (mins.length <= 1) {
    return 0;
  }
  let gap = 60;
  for (let i = 1; i < mins.length; i += 1) {
    gap = Math.min(gap, (mins[i] as number) - (mins[i - 1] as number));
  }
  return Math.min(gap, 30) as 1 | 5 | 15 | 30;
}

function toTime12(dayMinute: number): Time12 {
  const H = Math.floor(dayMinute / 60);
  const h = H % 12;
  return time(h === 0 ? 12 : h, dayMinute % 60);
}

function nearest(cands: readonly number[], target: number): number {
  let best = cands[0] as number;
  for (const c of cands) {
    if (Math.abs(c - target) < Math.abs(best - target)) {
      best = c;
    }
  }
  return best;
}

/** Bounded, seeded, strictly increasing scene times (C-8). Never loops. */
export function drawMyDayTimes(
  scenes: readonly MyDayScene[],
  band: Band,
  timeSet: readonly Time12[],
  rng: Rng,
): Time12[] {
  const grid = new Set(minutesOf(timeSet));
  const step = myDayStep(timeSet);
  const list = scenes.filter((s) => s.bands.includes(band));
  const candidates = list.map((s) => {
    const out: number[] = [];
    for (let c = s.window.from; c <= s.window.to; c += 1) {
      if (grid.has(c % 60)) {
        out.push(c);
      }
    }
    return out;
  });
  const latest: number[] = new Array<number>(list.length);
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const limit = i === list.length - 1 ? Infinity : (latest[i + 1] as number);
    const ok = (candidates[i] as number[]).filter((c) => c < limit);
    latest[i] = Math.max(...ok);
  }
  let prev = -1;
  const out: Time12[] = [];
  list.forEach((s, i) => {
    const cands = candidates[i] as number[];
    const snapped = nearest(cands, s.anchor[band]);
    const feasible = cands.filter((c) => c > prev && c <= (latest[i] as number));
    const near = feasible.filter((c) => Math.abs(c - snapped) <= step);
    const c = near.length > 0 ? pickOne(rng, near) : nearest(feasible, snapped);
    prev = c;
    out.push(toTime12(c));
  });
  return out;
}

export interface MyDayState {
  readonly scenes: readonly MyDayScene[];
  readonly times: readonly Time12[];
  readonly eventIndex: number;
  readonly attempt: 1 | 2;
  readonly phase: 'answering' | 'hint' | 'correct' | 'revealed' | 'finished';
  readonly firstTryEvents: number;
}

export function startMyDay(
  scenes: readonly MyDayScene[],
  band: Band,
  timeSet: readonly Time12[],
  rng: Rng,
): MyDayState {
  const list = scenes.filter((s) => s.bands.includes(band));
  return {
    scenes: list,
    times: drawMyDayTimes(scenes, band, timeSet, rng),
    eventIndex: 0,
    attempt: 1,
    phase: 'answering',
    firstTryEvents: 0,
  };
}

export type MyDayAction = { type: 'submit'; time: Time12 } | { type: 'next' };

export function myDayReducer(s: MyDayState, a: MyDayAction): MyDayState {
  if (a.type === 'next') {
    if (s.phase !== 'correct' && s.phase !== 'revealed') {
      return s;
    }
    const eventIndex = s.eventIndex + 1;
    return eventIndex >= s.times.length
      ? { ...s, phase: 'finished' }
      : { ...s, eventIndex, attempt: 1, phase: 'answering' };
  }
  if (s.phase !== 'answering' && s.phase !== 'hint') {
    return s;
  }
  const target = s.times[s.eventIndex] as Time12;
  if (equalTime(a.time, target)) {
    return { ...s, phase: 'correct', firstTryEvents: s.firstTryEvents + (s.attempt === 1 ? 1 : 0) };
  }
  return s.attempt === 1 ? { ...s, attempt: 2, phase: 'hint' } : { ...s, phase: 'revealed' };
}
