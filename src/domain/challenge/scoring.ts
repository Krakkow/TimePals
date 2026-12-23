// Band C challenge track: points, streaks, ranks, unlocking and per-stage records.
import { STAGES, type StageId } from './questions.ts';

export const BASE_POINTS = 100;
export const MAX_SPEED_BONUS = 50;
export const STREAK_STEP = 10;
export const MAX_STREAK_BONUS = 90;
/** A round is cleared with at least this share right (8 of 10). */
export const CLEAR_SHARE = 0.8;

export interface Points {
  readonly base: number;
  readonly speed: number;
  readonly streak: number;
  readonly total: number;
}

const ZERO: Points = { base: 0, speed: 0, streak: 0, total: 0 };

/**
 * Points for one answer. `secondsLeft` is null when the timer is off (no speed bonus).
 * `streak` counts this answer: the first right answer in a row has streak 1 (no bonus).
 */
export function pointsFor(
  correct: boolean,
  secondsLeft: number | null,
  limit: number,
  streak: number,
): Points {
  if (!correct) {
    return ZERO;
  }
  const speed =
    secondsLeft === null || limit <= 0
      ? 0
      : Math.round((MAX_SPEED_BONUS * Math.max(0, Math.min(secondsLeft, limit))) / limit);
  const bonus = Math.min(MAX_STREAK_BONUS, STREAK_STEP * Math.max(0, streak - 1));
  return { base: BASE_POINTS, speed, streak: bonus, total: BASE_POINTS + speed + bonus };
}

export type RankId = 'rookie' | 'cadet' | 'pro' | 'expert' | 'master' | 'legend';

export const RANKS: ReadonlyArray<{ readonly id: RankId; readonly xp: number }> = [
  { id: 'rookie', xp: 0 },
  { id: 'cadet', xp: 1500 },
  { id: 'pro', xp: 5000 },
  { id: 'expert', xp: 12000 },
  { id: 'master', xp: 25000 },
  { id: 'legend', xp: 50000 },
];

export interface RankInfo {
  readonly rank: RankId;
  readonly next: { readonly rank: RankId; readonly xp: number } | null;
  /** Progress from this rank to the next, 0..1 (1 at the top rank). */
  readonly progress: number;
}

export function rankOf(xp: number): RankInfo {
  let i = 0;
  while (i + 1 < RANKS.length && xp >= (RANKS[i + 1] as { xp: number }).xp) {
    i += 1;
  }
  const here = RANKS[i] as (typeof RANKS)[number];
  const next = RANKS[i + 1];
  if (next === undefined) {
    return { rank: here.id, next: null, progress: 1 };
  }
  return {
    rank: here.id,
    next: { rank: next.id, xp: next.xp },
    progress: (xp - here.xp) / (next.xp - here.xp),
  };
}

export interface StageRecord {
  readonly best: number;
  readonly cleared: boolean;
  readonly plays: number;
}

export interface ChallengeProgress {
  readonly xp: number;
  readonly timer: boolean;
  readonly stages: Partial<Record<StageId, StageRecord>>;
}

export const initialChallenge = (): ChallengeProgress => ({ xp: 0, timer: true, stages: {} });

/** Which stage must be cleared first. The six basics are open from the start. */
export const PREREQUISITE: Readonly<Partial<Record<StageId, StageId>>> = {
  h24: 'minutes',
  faces: 'minutes',
  math: 'h24',
  angles: 'faces',
};

export function isUnlocked(stage: StageId, p: ChallengeProgress): boolean {
  const before = PREREQUISITE[stage];
  return before === undefined || p.stages[before]?.cleared === true;
}

export interface RoundSummary {
  readonly score: number;
  readonly correct: number;
  readonly total: number;
}

export interface RoundOutcome {
  readonly progress: ChallengeProgress;
  readonly cleared: boolean;
  readonly newBest: boolean;
  readonly newlyUnlocked: StageId[];
  readonly rankUp: RankId | null;
}

export function isCleared(r: RoundSummary): boolean {
  return r.total > 0 && r.correct >= Math.ceil(CLEAR_SHARE * r.total);
}

/** Records a finished round: best score, cleared flag, plays, XP, new unlocks and rank. */
export function applyRound(p: ChallengeProgress, stage: StageId, r: RoundSummary): RoundOutcome {
  const before = p.stages[stage];
  const cleared = isCleared(r);
  const record: StageRecord = {
    best: Math.max(before?.best ?? 0, r.score),
    cleared: (before?.cleared ?? false) || cleared,
    plays: (before?.plays ?? 0) + 1,
  };
  const progress: ChallengeProgress = {
    ...p,
    xp: p.xp + r.score,
    stages: { ...p.stages, [stage]: record },
  };
  const newlyUnlocked = STAGES.filter((s) => !isUnlocked(s, p) && isUnlocked(s, progress));
  const oldRank = rankOf(p.xp).rank;
  const newRank = rankOf(progress.xp).rank;
  return {
    progress,
    cleared,
    newBest: r.score > (before?.best ?? 0),
    newlyUnlocked,
    rankUp: newRank === oldRank ? null : newRank,
  };
}

/** Every stage cleared-able: opens all stages (the adult "unlock all"). */
export function unlockAllStages(p: ChallengeProgress): ChallengeProgress {
  const stages: Partial<Record<StageId, StageRecord>> = { ...p.stages };
  for (const s of Object.values(PREREQUISITE)) {
    const r = stages[s];
    stages[s] = { best: r?.best ?? 0, plays: r?.plays ?? 0, cleared: true };
  }
  return { ...p, stages };
}
