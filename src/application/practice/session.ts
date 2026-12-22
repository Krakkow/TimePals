// Practice session reducer (DATA_MODEL §4 SessionState; BR-12 attempt rules; 2.11 tutor wiring).
import { createRng } from '../../domain/practice/rng.ts';
import {
  judgeAnswer,
  planSession,
  replan,
  type PlannedQuestion,
} from '../../domain/practice/session.ts';
import { tierOf, timeSetFrom } from '../../domain/practice/timeset.ts';
import { computeStars, isMastered } from '../../domain/progress/progress.ts';
import {
  chooseFeedback,
  emptyLog,
  logAnswer,
  type FeedbackPlan,
  type SessionTutorLog,
} from '../../domain/tutor/feedback.ts';
import {
  exercisedSkills,
  observe,
  statusesOf,
  taskOf,
  updateSkills,
} from '../../domain/tutor/skills.ts';
import { equalTime } from '../../domain/time/time.ts';
import type {
  Answer,
  Band,
  ClockPart,
  LevelConfig,
  MistakeDiagnosis,
  QuestionOutcome,
  SessionResult,
  SubSkillId,
  Time12,
  TutorConfig,
  TutorState,
} from '../../domain/types.ts';

export type SessionPhase =
  'answering' | 'feedbackCorrect' | 'hint' | 'demonstrating' | 'revealed' | 'finished';

export interface SessionState {
  readonly level: LevelConfig;
  readonly band: Band;
  readonly seed: number;
  readonly focus: boolean;
  readonly plan: readonly PlannedQuestion[];
  readonly index: number;
  readonly attempt: 1 | 2;
  readonly phase: SessionPhase;
  readonly outcomes: readonly QuestionOutcome[];
  readonly diagnoses: readonly MistakeDiagnosis[];
  readonly firstCorrect: boolean;
  readonly tutor: TutorState;
  readonly log: SessionTutorLog;
  readonly feedback: FeedbackPlan | null;
  readonly given: Time12 | ClockPart | null;
  readonly notice: 'format' | 'range' | null;
}

export type SessionAction =
  { type: 'answer'; answer: Answer } | { type: 'retry' } | { type: 'demoDone' } | { type: 'next' };

export function startSession(
  level: LevelConfig,
  band: Band,
  tutor: TutorState,
  cfg: TutorConfig,
  seed: number,
): SessionState {
  const plan = planSession(level, band, tutor, cfg, createRng(seed));
  return {
    level,
    band,
    seed,
    focus: false,
    plan,
    index: 0,
    attempt: 1,
    phase: 'answering',
    outcomes: [],
    diagnoses: [],
    firstCorrect: false,
    tutor,
    log: emptyLog(),
    feedback: null,
    given: null,
    notice: null,
  };
}

/** Focus practice (FR-148): unscored questions that train one sub-skill, each opening with a demonstration. */
export function startFocus(
  level: LevelConfig,
  band: Band,
  tutor: TutorState,
  cfg: TutorConfig,
  seed: number,
  skill: SubSkillId,
): SessionState {
  const base = startSession(level, band, tutor, cfg, seed);
  if (level.timeSet.kind === 'parts') {
    return { ...base, focus: true, plan: base.plan.slice(0, cfg.focusPractice.questions) };
  }
  const rng = createRng(seed + 7);
  const set = timeSetFrom(level.timeSet);
  const picks = base.plan
    .filter((q) => q.kind === 'readMC' || q.kind === 'pickClock' || q.kind === 'setClock')
    .slice(0, cfg.focusPractice.questions)
    .map((q, i) => {
      const task = taskOf(q) ?? 'read';
      const matching = set.filter((t) => exercisedSkills(t, task).includes(skill));
      const target =
        matching[Math.floor(rng() * matching.length)] ?? (q as { target: Time12 }).target;
      if (q.kind === 'setClock') {
        const start = q.start.h === target.h && q.start.m === target.m ? q.target : q.start;
        return {
          ...q,
          id: `f${i + 1}`,
          target,
          start: equalTime(start, target) ? (set[0] as Time12) : start,
        };
      }
      if (q.kind === 'readMC' || q.kind === 'pickClock') {
        const options = q.options.some((o) => equalTime(o, target))
          ? q.options
          : q.options.map((o) => (equalTime(o, q.target) ? target : o));
        return { ...q, id: `f${i + 1}`, target, options };
      }
      return q;
    });
  return { ...base, focus: true, plan: picks, phase: 'demonstrating' };
}

export function currentQuestion(s: SessionState): PlannedQuestion {
  return s.plan[s.index] as PlannedQuestion;
}

function targetTime(q: PlannedQuestion): Time12 | null {
  return q.kind === 'tapPart' ? null : q.target;
}

export function sessionReducer(s: SessionState, a: SessionAction, cfg: TutorConfig): SessionState {
  const q = currentQuestion(s);
  switch (a.type) {
    case 'answer': {
      if (s.phase !== 'answering') {
        return s;
      }
      const result = judgeAnswer(q, a.answer);
      if (result.status === 'notJudged') {
        return { ...s, notice: result.reason };
      }
      const correct = result.status === 'correct';
      const diagnosis = result.status === 'incorrect' ? result.diagnosis : null;
      const given = result.status === 'incorrect' ? result.given : null;
      let tutor = s.tutor;
      const task = taskOf(q);
      const tt = targetTime(q);
      const exercised =
        task === null || tt === null ? (['SK-01'] as SubSkillId[]) : exercisedSkills(tt, task);
      const before = statusesOf(tutor, exercised, cfg);
      if (s.attempt === 1 && !s.focus) {
        tutor = updateSkills(tutor, observe(q, given, diagnosis), diagnosis, cfg);
      }
      const after = statusesOf(tutor, exercised, cfg);
      const feedback = chooseFeedback(
        {
          correct,
          attempt: s.attempt,
          diagnosis,
          band: s.band,
          statusBefore: before,
          statusAfter: after,
          log: s.log,
          questionIndex: s.index,
          exercised,
        },
        cfg,
      );
      const log = logAnswer(
        s.log,
        { correct, attempt: s.attempt, diagnosis, target: targetTime(q) },
        feedback,
        s.index,
      );
      const diagnoses = diagnosis === null ? s.diagnoses : [...s.diagnoses, diagnosis];
      let phase: SessionPhase = 'feedbackCorrect';
      if (!correct) {
        phase = s.attempt === 1 ? 'hint' : 'demonstrating';
      }
      return {
        ...s,
        tutor,
        log,
        feedback,
        given,
        diagnoses,
        notice: null,
        firstCorrect: s.attempt === 1 ? correct : s.firstCorrect,
        phase,
      };
    }
    case 'retry':
      return s.phase === 'hint' ? { ...s, phase: 'answering', attempt: 2, feedback: null } : s;
    case 'demoDone':
      if (s.phase !== 'demonstrating') {
        return s;
      }
      // Focus practice opens each question with the demonstration, then the child answers.
      if (s.focus && s.attempt === 1 && s.feedback === null) {
        return { ...s, phase: 'answering' };
      }
      return { ...s, phase: 'revealed' };
    case 'next': {
      if (s.phase !== 'feedbackCorrect' && s.phase !== 'revealed') {
        return s;
      }
      const outcome: QuestionOutcome = {
        questionId: q.id,
        tier: q.tier,
        reason: q.reason,
        firstAttemptCorrect: s.firstCorrect,
        attemptsUsed: s.attempt,
        diagnoses: s.diagnoses,
      };
      const outcomes = [...s.outcomes, outcome];
      const index = s.index + 1;
      if (index >= s.plan.length) {
        return { ...s, outcomes, phase: 'finished', feedback: null };
      }
      const plan = s.focus
        ? s.plan
        : replan(s.plan, outcomes, s.level, s.band, s.tutor, cfg, createRng(s.seed + index * 7919));
      return {
        ...s,
        plan,
        outcomes,
        index,
        attempt: 1,
        phase: s.focus ? 'demonstrating' : 'answering',
        feedback: null,
        given: null,
        diagnoses: [],
        firstCorrect: false,
        notice: null,
      };
    }
  }
}

export function sessionResult(s: SessionState, cfg: TutorConfig): SessionResult {
  const total = s.outcomes.length;
  const firstAttemptCorrect = s.outcomes.filter((o) => o.firstAttemptCorrect).length;
  const stars = computeStars(firstAttemptCorrect, total);
  const core = s.outcomes.filter((o) => o.tier === 'core');
  const coreFirstTryCorrect = core.filter((o) => o.firstAttemptCorrect).length;
  const gate =
    s.level.tiers === null ? null : { asked: core.length, firstTryCorrect: coreFirstTryCorrect };
  return {
    level: s.level.id,
    band: s.band,
    total,
    firstAttemptCorrect,
    stars,
    coreAsked: core.length,
    coreFirstTryCorrect,
    mastered: isMastered(stars, gate, cfg),
  };
}

export { tierOf };
