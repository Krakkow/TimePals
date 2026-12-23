// One challenge round (Band C): ten questions, one attempt each, points with speed and streak.
import {
  buildRound,
  judge,
  pointsFor,
  timeLimit,
  type ChallengeAnswer,
  type ChallengeQuestion,
  type Points,
  type RoundSummary,
  type StageId,
} from '../../domain/challenge/index.ts';
import { createRng } from '../../domain/practice/rng.ts';

export interface AnswerRecord {
  readonly correct: boolean;
  readonly timedOut: boolean;
  readonly points: Points;
}

export interface RoundState {
  readonly stage: StageId;
  readonly timer: boolean;
  readonly questions: readonly ChallengeQuestion[];
  readonly index: number;
  readonly phase: 'answering' | 'feedback' | 'finished';
  readonly answers: readonly AnswerRecord[];
  readonly streak: number;
  readonly bestStreak: number;
  readonly score: number;
  /** The typed answer could not be read (not judged; the question stays open). */
  readonly notice: boolean;
}

export type RoundAction =
  { type: 'answer'; answer: ChallengeAnswer; secondsLeft: number | null } | { type: 'next' };

export function startRound(stage: StageId, seed: number, timer: boolean): RoundState {
  return {
    stage,
    timer,
    questions: buildRound(stage, createRng(seed)),
    index: 0,
    phase: 'answering',
    answers: [],
    streak: 0,
    bestStreak: 0,
    score: 0,
    notice: false,
  };
}

export function currentChallenge(s: RoundState): ChallengeQuestion {
  return s.questions[Math.min(s.index, s.questions.length - 1)] as ChallengeQuestion;
}

export function lastAnswer(s: RoundState): AnswerRecord | null {
  return s.answers[s.answers.length - 1] ?? null;
}

export function roundReducer(s: RoundState, a: RoundAction): RoundState {
  if (a.type === 'next') {
    if (s.phase !== 'feedback') {
      return s;
    }
    const index = s.index + 1;
    return index >= s.questions.length
      ? { ...s, index, phase: 'finished' }
      : { ...s, index, phase: 'answering', notice: false };
  }
  if (s.phase !== 'answering') {
    return s;
  }
  const q = currentChallenge(s);
  const verdict = judge(q, a.answer);
  if (verdict === 'format') {
    return { ...s, notice: true };
  }
  const correct = verdict === 'correct';
  const streak = correct ? s.streak + 1 : 0;
  const points = pointsFor(correct, s.timer ? a.secondsLeft : null, timeLimit(q), streak);
  return {
    ...s,
    phase: 'feedback',
    notice: false,
    streak,
    bestStreak: Math.max(s.bestStreak, streak),
    score: s.score + points.total,
    answers: [...s.answers, { correct, timedOut: a.answer.kind === 'timeout', points }],
  };
}

export function roundSummary(s: RoundState): RoundSummary {
  return {
    score: s.score,
    correct: s.answers.filter((x) => x.correct).length,
    total: s.questions.length,
  };
}
