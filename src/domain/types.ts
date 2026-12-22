// Shared domain types (DATA_MODEL §4). Pure data, no behaviour.

export type Lang = 'en' | 'he';
export type Band = 'A' | 'B' | 'C';
export type Theme = 'playful' | 'clean';
export type LevelId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type LevelKey = 'L0' | 'L1' | 'L2' | 'L3' | 'L4' | 'L5' | 'L6' | 'L7';
export type Granularity = 1 | 5 | 15;
export type Hand = 'hour' | 'minute';
export type Stars = 0 | 1 | 2 | 3;
export type Hour12 = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
export type Minute = number;

export interface Time12 {
  readonly h: Hour12;
  readonly m: Minute;
}

export interface Angles {
  readonly hour: number;
  readonly minute: number;
}

export type ClockPart =
  | { readonly kind: 'hourHand' }
  | { readonly kind: 'minuteHand' }
  | { readonly kind: 'number'; readonly n: Hour12 };

export type PromptVariant = 'named' | 'longShort';

export type QuestionKind = 'tapPart' | 'pickClock' | 'readMC' | 'readTyped' | 'setClock';

export type Question =
  | {
      readonly id: string;
      readonly kind: 'tapPart';
      readonly target: ClockPart;
      readonly variant: PromptVariant;
      readonly display: Time12;
    }
  | {
      readonly id: string;
      readonly kind: 'pickClock';
      readonly target: Time12;
      readonly options: Time12[];
    }
  | {
      readonly id: string;
      readonly kind: 'readMC';
      readonly target: Time12;
      readonly options: Time12[];
    }
  | { readonly id: string; readonly kind: 'readTyped'; readonly target: Time12 }
  | {
      readonly id: string;
      readonly kind: 'setClock';
      readonly target: Time12;
      readonly start: Time12;
      readonly granularity: Granularity;
    };

export type Answer =
  | { readonly kind: 'part'; readonly part: ClockPart }
  | { readonly kind: 'option'; readonly index: number }
  | { readonly kind: 'typed'; readonly text: string }
  | { readonly kind: 'time'; readonly time: Time12 };

export type MistakeType = 'MT-0' | 'MT-1' | 'MT-2' | 'MT-3' | 'MT-4' | 'MT-5' | 'MT-6' | 'MT-7';
export type TalliedMistake = Exclude<MistakeType, 'MT-0'>;
export interface MistakeDiagnosis {
  readonly type: MistakeType;
  readonly late?: true;
}

export type JudgeResult =
  | { readonly status: 'correct' }
  | {
      readonly status: 'incorrect';
      readonly diagnosis: MistakeDiagnosis;
      readonly given: Time12 | ClockPart;
    }
  | { readonly status: 'notJudged'; readonly reason: 'format' | 'range' };

export type Tier = 'core' | 'lower';
export type SelectionReason = 'normal' | 'stepDown' | 'review';

export type MinuteSet =
  | { readonly minutes: readonly Minute[] }
  | { readonly kind: 'multipleOf5' }
  | { readonly kind: 'notMultipleOf5' };

export type TimeSetSpec =
  { readonly kind: 'parts' } | { readonly kind: 'minutes'; readonly minutes: readonly Minute[] };

export type QuestionMix = Partial<Record<QuestionKind, number>>;

export interface LevelConfig {
  readonly id: LevelId;
  readonly key: LevelKey;
  readonly release: 'mvp' | '1.1';
  readonly nameKey: string;
  readonly timeSet: TimeSetSpec;
  readonly tiers: { readonly core: MinuteSet; readonly lower: MinuteSet | null } | null;
  readonly granularity: Record<Band, Granularity | null>;
  readonly minuteRingDefault: Record<Band, boolean>;
  readonly mix: Record<Band, QuestionMix | null>;
  readonly unlocksOnMastery: readonly LevelId[];
}

export type MascotIntensity = 'full' | 'subtle' | 'off';
export type GameId = 'matchIt' | 'myDay';
export type Release = 'mvp' | '1.1';

export interface BandPreset {
  readonly band: Band;
  readonly theme: Theme;
  readonly narrationAutoplay: boolean;
  readonly minTargetPx: 64 | 48;
  readonly initialUnlocks: readonly LevelId[];
  readonly visibleLevels: { readonly mvp: readonly LevelId[]; readonly r11: readonly LevelId[] };
  readonly exploreGranularity: Granularity;
  readonly failureFreeFraming: boolean;
  readonly showNiqqud: boolean;
  readonly showNumericScore: boolean;
  readonly feedbackTone: 'gentle' | 'standard' | 'brief';
  readonly mascot: MascotIntensity;
  readonly celebration: 'full' | 'subtle';
  readonly games: readonly GameId[];
}

export interface LevelProgress {
  readonly unlocked: boolean;
  readonly bestStars: Stars;
  readonly mastered: boolean;
  readonly lessonDone: boolean;
  readonly sessionsCompleted: number;
}

export type Progress = Partial<Record<LevelKey, LevelProgress>>;

export interface GameRecord {
  readonly plays: number;
  readonly bestScore: number;
  readonly bestOutOf: number;
}

export type SubSkillId =
  | 'SK-01'
  | 'SK-02'
  | 'SK-03'
  | 'SK-04'
  | 'SK-05'
  | 'SK-06'
  | 'SK-07'
  | 'SK-08'
  | 'SK-09'
  | 'SK-10'
  | 'SK-11';

export const SUB_SKILLS: readonly SubSkillId[] = [
  'SK-01',
  'SK-02',
  'SK-03',
  'SK-04',
  'SK-05',
  'SK-06',
  'SK-07',
  'SK-08',
  'SK-09',
  'SK-10',
  'SK-11',
];

export type SkillStatus = 'notTried' | 'tooEarly' | 'practiceMore' | 'gettingThere' | 'strong';

export interface SkillRecord {
  readonly obs: string;
  readonly lastSession: number;
}

export type SuggestionKey = `game:${GameId}` | 'focus';

export interface TutorStateV1 {
  readonly skills: Partial<Record<SubSkillId, SkillRecord>>;
  readonly mistakeTotals: Partial<Record<TalliedMistake, number>>;
  readonly suggestion?: { readonly key: SuggestionKey; readonly dismissedAtSession: number };
}

export type TutorState = TutorStateV1 & { readonly sessionNo: number };

export interface Observation {
  readonly skill: SubSkillId;
  readonly correct: boolean;
}

export interface QuestionOutcome {
  readonly questionId: string;
  readonly tier: Tier | null;
  readonly reason: SelectionReason;
  readonly firstAttemptCorrect: boolean;
  readonly attemptsUsed: 1 | 2;
  readonly diagnoses: readonly MistakeDiagnosis[];
}

export interface SessionResult {
  readonly level: LevelId;
  readonly band: Band;
  readonly total: number;
  readonly firstAttemptCorrect: number;
  readonly stars: Stars;
  readonly coreAsked: number;
  readonly coreFirstTryCorrect: number;
  readonly mastered: boolean;
}

export interface TutorConfig {
  readonly window: number;
  readonly tooEarlyMaxN: number;
  readonly practiceMore: { readonly maxRate: number; readonly minN: number };
  readonly strong: { readonly minRate: number; readonly minN: number };
  readonly weakWeight: number;
  readonly stepDown: {
    readonly afterMisses: number;
    readonly next: number;
    readonly maxPerSession: number;
  };
  readonly review: {
    readonly perSession: Record<Band, number>;
    readonly notPractisedSessions: number;
  };
  readonly minCoreShare: number;
  readonly maxSameWeakShare: number;
  readonly suggestionSnoozeSessions: number;
  readonly praise: {
    readonly streaks: readonly number[];
    readonly minGapQuestionsAB: number;
    readonly variantsPerTrigger: number;
  };
  readonly focusPractice: { readonly minSameMistake: number; readonly questions: number };
  readonly masteryCoreShare: number;
}

export type Rng = () => number;
