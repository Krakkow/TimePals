// Persisted device state (DATA_MODEL §2) with load-time validation and repair.
import {
  initialChallenge,
  STAGES,
  type ChallengeProgress,
  type StageId,
  type StageRecord,
} from '../../domain/challenge/index.ts';
import { initialProgress } from '../../domain/progress/progress.ts';
import { initialTutorState, sessionCount } from '../../domain/tutor/skills.ts';
import {
  SUB_SKILLS,
  type Band,
  type BandPreset,
  type GameId,
  type GameRecord,
  type Lang,
  type LevelKey,
  type LevelProgress,
  type MascotIntensity,
  type Progress,
  type SkillRecord,
  type SubSkillId,
  type SuggestionKey,
  type TalliedMistake,
  type Theme,
  type TutorStateV1,
} from '../../domain/types.ts';

export const STORAGE_KEY = 'awl.state';

export interface Settings {
  band: Band | null;
  language: Lang;
  themeOverride: Theme | null;
  narrationAutoplayOverride: boolean | null;
  soundEffects: boolean;
  mascotOverride: MascotIntensity | null;
  minuteRingOverride: boolean | null;
}

export interface PersistedStateV1 {
  schemaVersion: 1;
  settings: Settings;
  progress: Progress;
  games: Partial<Record<GameId, GameRecord>>;
  tutor: TutorStateV1;
  /** Band C challenge track. Added after 1.0: older saves load with an empty record. */
  challenge: ChallengeProgress;
}

export function defaultState(language: Lang): PersistedStateV1 {
  return {
    schemaVersion: 1,
    settings: {
      band: null,
      language,
      themeOverride: null,
      narrationAutoplayOverride: null,
      soundEffects: true,
      mascotOverride: null,
      minuteRingOverride: null,
    },
    progress: {},
    games: {},
    tutor: initialTutorState(),
    challenge: initialChallenge(),
  };
}

const isObj = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
const isNat = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0;
const oneOf = <T>(x: unknown, values: readonly T[]): x is T => values.includes(x as T);
const nullOr = <T>(x: unknown, values: readonly T[]): x is T | null =>
  x === null || oneOf(x, values);

const LEVEL_KEYS: readonly LevelKey[] = ['L0', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7'];
const GAME_IDS: readonly GameId[] = ['matchIt', 'myDay'];
const MISTAKES: readonly TalliedMistake[] = [
  'MT-1',
  'MT-2',
  'MT-3',
  'MT-4',
  'MT-5',
  'MT-6',
  'MT-7',
];
const SUGGESTIONS: readonly SuggestionKey[] = ['focus', 'game:matchIt', 'game:myDay'];

function validSettings(x: unknown): Settings | null {
  if (!isObj(x)) {
    return null;
  }
  const ok =
    nullOr(x['band'], ['A', 'B', 'C'] as const) &&
    oneOf(x['language'], ['he', 'en'] as const) &&
    nullOr(x['themeOverride'], ['playful', 'clean'] as const) &&
    nullOr(x['narrationAutoplayOverride'], [true, false]) &&
    typeof x['soundEffects'] === 'boolean' &&
    nullOr(x['mascotOverride'], ['full', 'subtle', 'off'] as const) &&
    nullOr(x['minuteRingOverride'], [true, false]);
  return ok ? (x as unknown as Settings) : null;
}

function validProgress(x: unknown): Progress | null {
  if (!isObj(x)) {
    return null;
  }
  const out: Progress = {};
  for (const [k, v] of Object.entries(x)) {
    if (!oneOf(k, LEVEL_KEYS)) {
      continue;
    }
    if (!isObj(v)) {
      return null;
    }
    const stars = v['bestStars'];
    if (
      typeof v['unlocked'] !== 'boolean' ||
      typeof v['mastered'] !== 'boolean' ||
      typeof v['lessonDone'] !== 'boolean' ||
      !isNat(stars) ||
      stars > 3 ||
      !isNat(v['sessionsCompleted'])
    ) {
      return null;
    }
    const lp: LevelProgress = {
      unlocked: v['unlocked'],
      bestStars: stars as LevelProgress['bestStars'],
      mastered: v['mastered'] || stars >= 1,
      lessonDone: v['lessonDone'],
      sessionsCompleted: Math.min(v['sessionsCompleted'], 100000),
    };
    out[k] = lp;
  }
  return out;
}

function validGames(x: unknown): Partial<Record<GameId, GameRecord>> | null {
  if (!isObj(x)) {
    return null;
  }
  const out: Partial<Record<GameId, GameRecord>> = {};
  for (const [k, v] of Object.entries(x)) {
    if (!oneOf(k, GAME_IDS) || !isObj(v)) {
      return null;
    }
    const { plays, bestScore, bestOutOf } = v;
    if (!isNat(plays) || !isNat(bestScore) || !isNat(bestOutOf) || bestScore > bestOutOf) {
      return null;
    }
    out[k] = { plays, bestScore, bestOutOf };
  }
  return out;
}

function validTutor(x: unknown, sessionNo: number): TutorStateV1 | null {
  if (!isObj(x) || !isObj(x['skills']) || !isObj(x['mistakeTotals'])) {
    return null;
  }
  const skills: Partial<Record<SubSkillId, SkillRecord>> = {};
  for (const [k, v] of Object.entries(x['skills'])) {
    if (!oneOf(k, SUB_SKILLS)) {
      continue;
    }
    if (
      !isObj(v) ||
      typeof v['obs'] !== 'string' ||
      !/^[01]+$/u.test(v['obs']) ||
      !isNat(v['lastSession'])
    ) {
      return null;
    }
    skills[k] = { obs: v['obs'].slice(-10), lastSession: Math.min(v['lastSession'], sessionNo) };
  }
  const mistakeTotals: Partial<Record<TalliedMistake, number>> = {};
  for (const [k, v] of Object.entries(x['mistakeTotals'])) {
    if (!oneOf(k, MISTAKES)) {
      continue;
    }
    if (!isNat(v)) {
      return null;
    }
    mistakeTotals[k] = v;
  }
  const s = x['suggestion'];
  if (s === undefined) {
    return { skills, mistakeTotals };
  }
  if (!isObj(s) || !isNat(s['dismissedAtSession'])) {
    return null;
  }
  if (!oneOf(s['key'], SUGGESTIONS)) {
    return { skills, mistakeTotals };
  }
  return {
    skills,
    mistakeTotals,
    suggestion: { key: s['key'], dismissedAtSession: Math.min(s['dismissedAtSession'], sessionNo) },
  };
}

const MAX_POINTS = 100_000_000;

function validChallenge(x: unknown): ChallengeProgress | null {
  if (!isObj(x) || !isNat(x['xp']) || typeof x['timer'] !== 'boolean' || !isObj(x['stages'])) {
    return null;
  }
  const stages: Partial<Record<StageId, StageRecord>> = {};
  for (const [k, v] of Object.entries(x['stages'])) {
    if (!oneOf(k, STAGES)) {
      continue;
    }
    if (!isObj(v) || !isNat(v['best']) || !isNat(v['plays']) || typeof v['cleared'] !== 'boolean') {
      return null;
    }
    stages[k] = {
      best: Math.min(v['best'], MAX_POINTS),
      plays: Math.min(v['plays'], 100000),
      cleared: v['cleared'],
    };
  }
  return { xp: Math.min(x['xp'], MAX_POINTS), timer: x['timer'], stages };
}

/** Validates stored state; a bad core resets everything, bad games/tutor/challenge slices reset alone. */
export function loadState(raw: unknown, fallbackLanguage: Lang): PersistedStateV1 {
  const fresh = defaultState(fallbackLanguage);
  if (!isObj(raw) || raw['schemaVersion'] !== 1) {
    return fresh;
  }
  const settings = validSettings(raw['settings']);
  const progress = validProgress(raw['progress']);
  if (settings === null || progress === null) {
    return fresh;
  }
  const games = validGames(raw['games']) ?? {};
  const tutor = validTutor(raw['tutor'], sessionCount(progress)) ?? initialTutorState();
  const challenge = validChallenge(raw['challenge']) ?? initialChallenge();
  return { schemaVersion: 1, settings, progress, games, tutor, challenge };
}

export function parseStored(text: string | null): unknown {
  if (text === null) {
    return null;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/** Band selection at first launch (FR-061) sets the band's initial unlocks. */
export function chooseBand(s: PersistedStateV1, preset: BandPreset): PersistedStateV1 {
  const base = Object.keys(s.progress).length === 0 ? initialProgress(preset) : s.progress;
  let progress = base;
  for (const id of preset.initialUnlocks) {
    const key = `L${id}` as LevelKey;
    const lp = progress[key];
    progress = {
      ...progress,
      [key]: {
        unlocked: true,
        bestStars: lp?.bestStars ?? 0,
        mastered: lp?.mastered ?? false,
        lessonDone: lp?.lessonDone ?? false,
        sessionsCompleted: lp?.sessionsCompleted ?? 0,
      },
    };
  }
  return { ...s, settings: { ...s.settings, band: preset.band }, progress };
}
