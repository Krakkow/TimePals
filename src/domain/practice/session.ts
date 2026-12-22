// Practice generation and judging (API_SPEC 2.9) with the adaptive selection of 2.11.4.
import { parseTyped12h } from '../time/parse.ts';
import { equalTime, nextHour, prevHour, time, toMinutesOfCycle } from '../time/time.ts';
import { diagnoseMistake } from '../tutor/diagnose.ts';
import { DISCRIMINATING, exercisedSkills, skillStatus, type Task } from '../tutor/skills.ts';
import type {
  Answer,
  Band,
  ClockPart,
  Granularity,
  Hour12,
  JudgeResult,
  LevelConfig,
  Question,
  QuestionKind,
  QuestionOutcome,
  Rng,
  SelectionReason,
  SubSkillId,
  Tier,
  Time12,
  TutorConfig,
  TutorState,
} from '../types.ts';
import { pickOne, randomInt, shuffle, weightedIndex } from './rng.ts';
import { tierOf, timeSetFrom } from './timeset.ts';

export type PlannedQuestion = Question & {
  readonly tier: Tier | null;
  readonly reason: SelectionReason;
};

const key = (t: Time12): number => toMinutesOfCycle(t);

/** Multiple-choice options: the target plus common-mistake distractors from the level set. */
export function generateOptions(
  target: Time12,
  timeSet: readonly Time12[],
  count: 3 | 4,
  rng: Rng,
): Time12[] {
  const inSet = new Set(timeSet.map(key));
  const chosen: Time12[] = [target];
  const add = (t: Time12) => {
    if (chosen.length < count && inSet.has(key(t)) && !chosen.some((c) => equalTime(c, t))) {
      chosen.push(t);
    }
  };
  const swappedHour = Math.floor(target.m / 5);
  add(time(swappedHour === 0 ? 12 : swappedHour, (target.h % 12) * 5));
  add(time(nextHour(target.h), target.m));
  add(time(prevHour(target.h), target.m));
  if (count === 4) {
    add(time(target.h, Math.floor(target.m / 5)));
  }
  for (const t of shuffle(rng, timeSet)) {
    add(t);
  }
  if (chosen.length < count) {
    throw new RangeError('the time set is too small for the options');
  }
  return shuffle(rng, chosen);
}

/** The BR-11 kind sequence for a level and band, shuffled. */
export function sessionKinds(level: LevelConfig, band: Band, rng: Rng): QuestionKind[] {
  const mix = level.mix[band];
  if (mix === null) {
    throw new RangeError(`level ${level.id} has no mix for band ${band}`);
  }
  const kinds: QuestionKind[] = [];
  for (const [kind, n] of Object.entries(mix) as Array<[QuestionKind, number]>) {
    for (let i = 0; i < n; i += 1) {
      kinds.push(kind);
    }
  }
  return shuffle(rng, kinds);
}

const taskOfKind = (k: QuestionKind): Task => (k === 'setClock' ? 'set' : 'read');

function practiceMoreSkills(tutor: TutorState, cfg: TutorConfig): Set<SubSkillId> {
  return new Set(
    DISCRIMINATING.filter((s) => skillStatus(tutor.skills[s], cfg) === 'practiceMore'),
  );
}

function tapPartQuestions(rng: Rng, kinds: readonly QuestionKind[]): PlannedQuestion[] {
  const pool: ClockPart[] = [{ kind: 'hourHand' }, { kind: 'minuteHand' }];
  for (let n = 1; n <= 12; n += 1) {
    pool.push({ kind: 'number', n: n as Hour12 });
  }
  const parts = shuffle(rng, pool).slice(0, kinds.length);
  return parts.map((target, i) => {
    let display: Time12;
    do {
      display = time(1 + randomInt(rng, 12), 5 * randomInt(rng, 12));
    } while (handGap(display) < 30);
    return {
      id: `q${i + 1}`,
      kind: 'tapPart',
      target,
      variant: rng() < 0.5 ? 'named' : 'longShort',
      display,
      tier: null,
      reason: 'normal',
    };
  });
}

function handGap(t: Time12): number {
  const d = Math.abs(30 * (t.h % 12) + 0.5 * t.m - 6 * t.m) % 360;
  return Math.min(d, 360 - d);
}

interface Slot {
  readonly kind: QuestionKind;
  target: Time12 | null;
  reason: SelectionReason;
}

function buildQuestion(
  slot: Slot,
  index: number,
  level: LevelConfig,
  band: Band,
  set: readonly Time12[],
  rng: Rng,
): PlannedQuestion {
  const target = slot.target as Time12;
  const id = `q${index + 1}`;
  const tier = tierOf(level, target);
  const base = { id, tier, reason: slot.reason };
  switch (slot.kind) {
    case 'pickClock':
      return { ...base, kind: 'pickClock', target, options: generateOptions(target, set, 3, rng) };
    case 'readMC':
      return { ...base, kind: 'readMC', target, options: generateOptions(target, set, 4, rng) };
    case 'readTyped':
      return { ...base, kind: 'readTyped', target };
    default: {
      const g = (level.granularity[band] ?? 5) as Granularity;
      const starts = set.filter((t) => t.m % g === 0 && !equalTime(t, target));
      return { ...base, kind: 'setClock', target, start: pickOne(rng, starts), granularity: g };
    }
  }
}

interface FillContext {
  readonly level: LevelConfig;
  readonly set: readonly Time12[];
  readonly tutor: TutorState;
  readonly cfg: TutorConfig;
  readonly rng: Rng;
}

/** Fills the empty slots from index `from`, honouring the BR-28 hard limits. */
function fillSlots(slots: Slot[], from: number, ctx: FillContext, stepDownBudget: number): void {
  const { level, set, tutor, cfg, rng } = ctx;
  const n = slots.length;
  const minCore = Math.ceil(cfg.minCoreShare * n);
  const maxWeak = Math.floor(cfg.maxSameWeakShare * n);
  const weak = practiceMoreSkills(tutor, cfg);
  const coreSet = set.filter((t) => tierOf(level, t) === 'core');
  const coreSkills = new Set(
    coreSet.flatMap((t) =>
      [...new Set(slots.map((s) => taskOfKind(s.kind)))].flatMap((k) => exercisedSkills(t, k)),
    ),
  );
  const stepUp =
    coreSkills.size > 0 &&
    [...coreSkills].every((s) => skillStatus(tutor.skills[s], cfg) === 'strong');
  let pending = stepDownBudget;
  for (let i = from; i < n; i += 1) {
    const slot = slots[i] as Slot;
    if (slot.target !== null) {
      continue;
    }
    const used = new Set(
      slots.filter((s) => s.target !== null).map((s) => key(s.target as Time12)),
    );
    const coreSoFar = slots.filter(
      (s) => s.target !== null && tierOf(level, s.target) === 'core',
    ).length;
    const open = slots.slice(i).filter((s) => s.target === null).length;
    const mustCore = minCore - coreSoFar >= open;
    const task = taskOfKind(slot.kind);
    let pool = set.filter((t) => !used.has(key(t)));
    let reason: SelectionReason = 'normal';
    const lower = pool.filter((t) => tierOf(level, t) === 'lower');
    if (pending > 0 && !mustCore && lower.length > 0) {
      pool = lower;
      reason = 'stepDown';
      pending -= 1;
    } else if (mustCore || stepUp) {
      const core = pool.filter((t) => tierOf(level, t) === 'core');
      pool = core.length > 0 ? core : pool;
    }
    if (weak.size > 0) {
      const counts = new Map<SubSkillId, number>();
      for (const s of slots) {
        if (s.target !== null) {
          for (const sk of exercisedSkills(s.target, taskOfKind(s.kind))) {
            counts.set(sk, (counts.get(sk) ?? 0) + 1);
          }
        }
      }
      const capped = pool.filter((t) =>
        exercisedSkills(t, task).every((sk) => !weak.has(sk) || (counts.get(sk) ?? 0) < maxWeak),
      );
      pool = capped.length > 0 ? capped : pool;
    }
    const weights = pool.map((t) =>
      reason === 'normal' && exercisedSkills(t, task).some((sk) => weak.has(sk))
        ? cfg.weakWeight
        : 1,
    );
    slot.target = pool[weightedIndex(rng, weights)] as Time12;
    slot.reason = reason;
  }
}

/** The adaptive session plan (API_SPEC 2.11.4). L0 is never adaptive. */
export function planSession(
  level: LevelConfig,
  band: Band,
  tutor: TutorState,
  cfg: TutorConfig,
  rng: Rng,
  kinds: readonly QuestionKind[] = sessionKinds(level, band, rng),
): PlannedQuestion[] {
  if (level.timeSet.kind === 'parts') {
    return tapPartQuestions(rng, kinds);
  }
  const set = timeSetFrom(level.timeSet);
  const slots: Slot[] = kinds.map((kind) => ({ kind, target: null, reason: 'normal' }));
  // Spaced review (BR-26d): due strong sub-skills get a lower-tier target.
  const due = DISCRIMINATING.filter((s) => {
    const r = tutor.skills[s];
    return (
      skillStatus(r, cfg) === 'strong' &&
      r !== undefined &&
      tutor.sessionNo - r.lastSession > cfg.review.notPractisedSessions
    );
  }).sort((a, b) => (tutor.skills[a]?.lastSession ?? 0) - (tutor.skills[b]?.lastSession ?? 0));
  const reviewCount = Math.min(cfg.review.perSession[band], due.length);
  const positions = shuffle(
    rng,
    slots.map((_, i) => i).filter((i) => i > 0),
  ).slice(0, reviewCount);
  positions.forEach((pos, j) => {
    const slot = slots[pos] as Slot;
    const skill = due[j] as SubSkillId;
    const used = new Set(
      slots.filter((s) => s.target !== null).map((s) => key(s.target as Time12)),
    );
    const candidates = set.filter(
      (t) =>
        tierOf(level, t) === 'lower' &&
        !used.has(key(t)) &&
        exercisedSkills(t, taskOfKind(slot.kind)).includes(skill),
    );
    if (candidates.length > 0) {
      slot.target = pickOne(rng, candidates);
      slot.reason = 'review';
    }
  });
  fillSlots(slots, 0, { level, set, tutor, cfg, rng }, 0);
  return slots.map((s, i) => buildQuestion(s, i, level, band, set, rng));
}

/** Step-down targets still owed after the outcomes so far (BR-26b). */
export function stepDownPending(asked: readonly QuestionOutcome[], cfg: TutorConfig): number {
  let pending = 0;
  let misses = 0;
  for (const o of asked) {
    if (o.reason === 'stepDown' && pending > 0) {
      pending -= 1;
    }
    if (o.firstAttemptCorrect) {
      misses = 0;
    } else {
      misses += 1;
      if (misses >= cfg.stepDown.afterMisses) {
        pending = cfg.stepDown.next;
        misses = 0;
      }
    }
  }
  return pending;
}

/** Re-plans the questions not yet asked after a first attempt (2.11.4). */
export function replan(
  plan: readonly PlannedQuestion[],
  asked: readonly QuestionOutcome[],
  level: LevelConfig,
  band: Band,
  tutor: TutorState,
  cfg: TutorConfig,
  rng: Rng,
): PlannedQuestion[] {
  if (level.timeSet.kind === 'parts' || level.tiers === null || level.tiers.lower === null) {
    return [...plan];
  }
  const pending = stepDownPending(asked, cfg);
  const used = plan.slice(0, asked.length).filter((q) => q.reason === 'stepDown').length;
  const budget = Math.min(pending, cfg.stepDown.maxPerSession - used);
  if (budget <= 0) {
    return [...plan];
  }
  const set = timeSetFrom(level.timeSet);
  const slots: Slot[] = plan.map((q, i) => ({
    kind: q.kind,
    target: i < asked.length || q.reason === 'review' ? (q as { target: Time12 }).target : null,
    reason: q.reason,
  }));
  fillSlots(slots, asked.length, { level, set, tutor, cfg, rng }, budget);
  return slots.map((s, i) =>
    i < asked.length || plan[i]?.reason === 'review'
      ? (plan[i] as PlannedQuestion)
      : buildQuestion(s, i, level, band, set, rng),
  );
}

/** Uniform baseline: the adaptive planner with no tutor data. */
export function generateSession(
  level: LevelConfig,
  band: Band,
  rng: Rng,
  cfg: TutorConfig,
): Question[] {
  return planSession(level, band, { skills: {}, mistakeTotals: {}, sessionNo: 0 }, cfg, rng);
}

function samePart(a: ClockPart, b: ClockPart): boolean {
  return a.kind === b.kind && (a.kind !== 'number' || (b.kind === 'number' && a.n === b.n));
}

export function judgeAnswer(q: Question, a: Answer): JudgeResult {
  if (q.kind === 'tapPart' && a.kind === 'part') {
    return samePart(q.target, a.part)
      ? { status: 'correct' }
      : { status: 'incorrect', diagnosis: diagnoseMistake(q.target, a.part), given: a.part };
  }
  let given: Time12;
  if ((q.kind === 'pickClock' || q.kind === 'readMC') && a.kind === 'option') {
    const option = q.options[a.index];
    if (option === undefined) {
      throw new TypeError(`option ${a.index} out of range`);
    }
    given = option;
  } else if (q.kind === 'readTyped' && a.kind === 'typed') {
    const parsed = parseTyped12h(a.text);
    if (!parsed.ok) {
      return { status: 'notJudged', reason: parsed.reason };
    }
    given = parsed.time;
  } else if (q.kind === 'setClock' && a.kind === 'time') {
    given = a.time;
  } else {
    throw new TypeError(`answer ${a.kind} does not fit question ${q.kind}`);
  }
  return equalTime(given, q.target)
    ? { status: 'correct' }
    : { status: 'incorrect', diagnosis: diagnoseMistake(q.target, given), given };
}
