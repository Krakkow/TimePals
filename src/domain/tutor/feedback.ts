// Feedback, praise, session-end offers and the adult summary (API_SPEC 2.11.5–2.11.7).
import { highestMastered, levelProgress } from '../progress/progress.ts';
import type {
  Band,
  GameId,
  LevelId,
  MistakeDiagnosis,
  MistakeType,
  Progress,
  SkillStatus,
  Stars,
  SubSkillId,
  SuggestionKey,
  TalliedMistake,
  Time12,
  TutorConfig,
  TutorState,
  TutorStateV1,
} from '../types.ts';
import { SUB_SKILLS } from '../types.ts';
import { skillHit, skillRate, skillStatus, statusRank } from './skills.ts';

export type PraiseTrigger =
  | 'streak3'
  | 'streak5'
  | 'statusUp'
  | 'reachedStrong'
  | 'mistakeOvercome'
  | 'personalBest'
  | 'levelMastered';

export type FeedbackPlan =
  | { kind: 'confirm' }
  | { kind: 'praise'; trigger: PraiseTrigger; messageKey: string; skill?: SubSkillId }
  | { kind: 'hint'; diagnosis: MistakeDiagnosis; messageKey: string; onChildAnswer: true }
  | { kind: 'demonstrate'; diagnosis: MistakeDiagnosis; scriptId: string };

export interface SessionTutorLog {
  readonly mistakes: readonly { diagnosis: MistakeDiagnosis; target: Time12 | null }[];
  readonly streak: number;
  readonly streakMilestonesPraised: readonly number[];
  readonly lastPraiseAtQuestion: number | null;
  readonly praiseCount: number;
}

export function emptyLog(): SessionTutorLog {
  return {
    mistakes: [],
    streak: 0,
    streakMilestonesPraised: [],
    lastPraiseAtQuestion: null,
    praiseCount: 0,
  };
}

export function scriptId(d: MistakeDiagnosis): string {
  return d.type === 'MT-3' && d.late === true ? 'explain.MT-3.late' : `explain.${d.type}`;
}

export interface FeedbackInput {
  readonly correct: boolean;
  readonly attempt: 1 | 2;
  readonly diagnosis: MistakeDiagnosis | null;
  readonly band: Band;
  readonly statusBefore: Partial<Record<SubSkillId, SkillStatus>>;
  readonly statusAfter: Partial<Record<SubSkillId, SkillStatus>>;
  readonly log: SessionTutorLog;
  readonly questionIndex: number;
  readonly exercised: readonly SubSkillId[];
}

export function chooseFeedback(input: FeedbackInput, cfg: TutorConfig): FeedbackPlan {
  const { band, log } = input;
  if (!input.correct) {
    const d = input.diagnosis ?? { type: 'MT-0' };
    return input.attempt === 1
      ? { kind: 'hint', diagnosis: d, messageKey: scriptId(d), onChildAnswer: true }
      : { kind: 'demonstrate', diagnosis: d, scriptId: scriptId(d) };
  }
  const variant = log.praiseCount % Math.max(1, cfg.praise.variantsPerTrigger);
  const praise = (trigger: PraiseTrigger, skill?: SubSkillId): FeedbackPlan => {
    const messageKey = `praise.${trigger}.${band}.${variant}`;
    return skill === undefined
      ? { kind: 'praise', trigger, messageKey }
      : { kind: 'praise', trigger, messageKey, skill };
  };
  const changed = Object.keys(input.statusAfter) as SubSkillId[];
  const reached = changed.find(
    (s) => input.statusBefore[s] !== 'strong' && input.statusAfter[s] === 'strong',
  );
  if (band === 'C') {
    return reached !== undefined ? praise('reachedStrong', reached) : { kind: 'confirm' };
  }
  if (
    log.lastPraiseAtQuestion !== null &&
    input.questionIndex - log.lastPraiseAtQuestion < cfg.praise.minGapQuestionsAB
  ) {
    return { kind: 'confirm' };
  }
  if (reached !== undefined) {
    return praise('reachedStrong', reached);
  }
  const overcome = log.mistakes.find((m) =>
    input.exercised.includes(skillHit(m.diagnosis, m.target)),
  );
  if (overcome !== undefined && input.attempt === 1) {
    return praise('mistakeOvercome', skillHit(overcome.diagnosis, overcome.target));
  }
  const up = changed.find(
    (s) =>
      statusRank(input.statusAfter[s] ?? 'notTried') >
        statusRank(input.statusBefore[s] ?? 'notTried') &&
      statusRank(input.statusBefore[s] ?? 'notTried') > 0,
  );
  if (up !== undefined) {
    return praise('statusUp', up);
  }
  if (input.attempt === 1) {
    const streak = log.streak + 1;
    for (const s of cfg.praise.streaks) {
      if (streak === s && !log.streakMilestonesPraised.includes(s)) {
        return praise(s === 3 ? 'streak3' : 'streak5');
      }
    }
  }
  return { kind: 'confirm' };
}

/** Updates the session log after one answer. */
export function logAnswer(
  log: SessionTutorLog,
  answer: {
    correct: boolean;
    attempt: 1 | 2;
    diagnosis: MistakeDiagnosis | null;
    target: Time12 | null;
  },
  plan: FeedbackPlan,
  questionIndex: number,
): SessionTutorLog {
  const mistakes =
    !answer.correct && answer.diagnosis !== null
      ? [...log.mistakes, { diagnosis: answer.diagnosis, target: answer.target }]
      : log.mistakes;
  let streak = log.streak;
  if (answer.attempt === 1) {
    streak = answer.correct ? streak + 1 : 0;
  }
  const praised = plan.kind === 'praise';
  const milestones =
    praised && (plan.trigger === 'streak3' || plan.trigger === 'streak5')
      ? [...log.streakMilestonesPraised, plan.trigger === 'streak3' ? 3 : 5]
      : log.streakMilestonesPraised;
  return {
    mistakes,
    streak,
    streakMilestonesPraised: milestones,
    lastPraiseAtQuestion: praised ? questionIndex : log.lastPraiseAtQuestion,
    praiseCount: log.praiseCount + (praised ? 1 : 0),
  };
}

export interface GameInfo {
  readonly id: GameId;
  readonly trains: readonly SubSkillId[];
}

export type SessionOffer =
  | { kind: 'focus'; mistake: MistakeType; skill: SubSkillId }
  | { kind: 'game'; gameId: GameId; forSkill: SubSkillId }
  | null;

function snoozed(tutor: TutorState, key: SuggestionKey, cfg: TutorConfig): boolean {
  const s = tutor.suggestion;
  return (
    s !== undefined &&
    s.key === key &&
    tutor.sessionNo - s.dismissedAtSession <= cfg.suggestionSnoozeSessions
  );
}

export function sessionEndOffer(
  input: {
    stars: Stars;
    log: SessionTutorLog;
    tutor: TutorState;
    games: readonly GameInfo[];
    offered: readonly GameId[];
  },
  cfg: TutorConfig,
): SessionOffer {
  const { tutor } = input;
  if (input.stars === 0 && !snoozed(tutor, 'focus', cfg)) {
    const counts = new Map<MistakeType, number>();
    for (const m of input.log.mistakes) {
      if (m.diagnosis.type !== 'MT-0') {
        counts.set(m.diagnosis.type, (counts.get(m.diagnosis.type) ?? 0) + 1);
      }
    }
    const best = [...counts.entries()]
      .filter(([, n]) => n >= cfg.focusPractice.minSameMistake)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    if (best !== undefined) {
      const sample = input.log.mistakes.find((m) => m.diagnosis.type === best[0]);
      return {
        kind: 'focus',
        mistake: best[0],
        skill: skillHit(sample?.diagnosis ?? { type: best[0] }, sample?.target ?? null),
      };
    }
  }
  const weak = SUB_SKILLS.filter((s) => skillStatus(tutor.skills[s], cfg) === 'practiceMore').sort(
    (a, b) => skillRate(tutor.skills[a]) - skillRate(tutor.skills[b]) || a.localeCompare(b),
  );
  for (const skill of weak) {
    const game = input.games.find(
      (g) =>
        input.offered.includes(g.id) &&
        g.trains.includes(skill) &&
        !snoozed(tutor, `game:${g.id}`, cfg),
    );
    if (game !== undefined) {
      return { kind: 'game', gameId: game.id, forSkill: skill };
    }
  }
  return null;
}

export function dismissOffer(t: TutorStateV1, key: SuggestionKey, sessionNo: number): TutorStateV1 {
  return { ...t, suggestion: { key, dismissedAtSession: sessionNo } };
}

export type SummaryLabel =
  'strong' | 'gettingThere' | 'practiceMore' | 'notTried' | 'gettingStarted';

export function summarizeSkills(
  t: TutorState,
  cfg: TutorConfig,
  ctx: { progress: Progress; games: readonly GameInfo[]; levels: readonly LevelId[] },
): {
  skills: Array<{ skill: SubSkillId; label: SummaryLabel }>;
  practice: Array<{ level: LevelId; sessionsCompleted: number }>;
  topMistakes: TalliedMistake[];
  suggestion: { kind: 'level'; level: LevelId } | { kind: 'game'; gameId: GameId } | null;
} {
  const skills = SUB_SKILLS.map((skill) => {
    const s = skillStatus(t.skills[skill], cfg);
    return { skill, label: (s === 'tooEarly' ? 'gettingStarted' : s) as SummaryLabel };
  });
  const practice = ctx.levels
    .map((level) => ({
      level,
      sessionsCompleted: levelProgress(ctx.progress, level).sessionsCompleted,
    }))
    .filter((x) => x.sessionsCompleted > 0);
  const topMistakes = (Object.entries(t.mistakeTotals) as Array<[TalliedMistake, number]>)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 2)
    .map(([type]) => type);
  const weak = SUB_SKILLS.filter((s) => skillStatus(t.skills[s], cfg) === 'practiceMore').sort(
    (a, b) => skillRate(t.skills[a]) - skillRate(t.skills[b]) || a.localeCompare(b),
  );
  const unlockedGames = highestMastered(ctx.progress) !== null;
  for (const skill of weak) {
    const game = ctx.games.find((g) => g.trains.includes(skill));
    if (game !== undefined && unlockedGames) {
      return { skills, practice, topMistakes, suggestion: { kind: 'game', gameId: game.id } };
    }
  }
  const level = ctx.levels.find((id) => {
    const lp = levelProgress(ctx.progress, id);
    return lp.unlocked && !lp.mastered;
  });
  return {
    skills,
    practice,
    topMistakes,
    suggestion: level === undefined ? null : { kind: 'level', level },
  };
}
