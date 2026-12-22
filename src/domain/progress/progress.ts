// Stars, mastery and unlocking (API_SPEC 2.10; BR-13, BR-15, BR-29, UD-15).
import type {
  BandPreset,
  LevelConfig,
  LevelId,
  LevelKey,
  LevelProgress,
  Progress,
  Release,
  SessionResult,
  Stars,
  TutorConfig,
} from '../types.ts';

export const levelKey = (id: LevelId): LevelKey => `L${id}` as LevelKey;

const EMPTY: LevelProgress = {
  unlocked: false,
  bestStars: 0,
  mastered: false,
  lessonDone: false,
  sessionsCompleted: 0,
};

export function levelProgress(p: Progress, id: LevelId): LevelProgress {
  return p[levelKey(id)] ?? EMPTY;
}

export function computeStars(firstAttemptCorrect: number, total: number): Stars {
  if (![5, 6, 10].includes(total) || !Number.isInteger(firstAttemptCorrect)) {
    throw new RangeError(`no star rule for ${firstAttemptCorrect} of ${total}`);
  }
  if (firstAttemptCorrect < 0 || firstAttemptCorrect > total) {
    throw new RangeError(`score ${firstAttemptCorrect} is outside 0..${total}`);
  }
  const misses = total - firstAttemptCorrect;
  if (total === 5) {
    return misses === 0 ? 3 : misses === 1 ? 1 : 0;
  }
  return misses === 0 ? 3 : misses === 1 ? 2 : misses === 2 ? 1 : 0;
}

export function isMastered(
  stars: Stars,
  core: { asked: number; firstTryCorrect: number } | null,
  cfg: Pick<TutorConfig, 'masteryCoreShare'>,
): boolean {
  if (stars < 1) {
    return false;
  }
  if (core === null || core.asked === 0) {
    return true;
  }
  return core.firstTryCorrect >= Math.ceil(cfg.masteryCoreShare * core.asked);
}

export function visibleLevels(preset: BandPreset, release: Release): readonly LevelId[] {
  return release === 'mvp' ? preset.visibleLevels.mvp : preset.visibleLevels.r11;
}

function withLevel(p: Progress, id: LevelId, change: Partial<LevelProgress>): Progress {
  return { ...p, [levelKey(id)]: { ...levelProgress(p, id), ...change } };
}

export function initialProgress(preset: BandPreset): Progress {
  let p: Progress = {};
  for (const id of preset.visibleLevels.r11) {
    p = withLevel(p, id, { unlocked: preset.initialUnlocks.includes(id) });
  }
  return p;
}

export interface ProgressContext {
  readonly levels: readonly LevelConfig[];
  readonly preset: BandPreset;
  readonly release: Release;
}

export function applySessionResult(
  p: Progress,
  r: SessionResult,
  ctx: ProgressContext,
): { progress: Progress; badgeAwarded: boolean; newlyUnlocked: LevelId[] } {
  const before = levelProgress(p, r.level);
  let progress = withLevel(p, r.level, { sessionsCompleted: before.sessionsCompleted + 1 });
  if (!r.mastered) {
    return { progress, badgeAwarded: false, newlyUnlocked: [] };
  }
  progress = withLevel(progress, r.level, {
    bestStars: Math.max(before.bestStars, r.stars) as Stars,
    mastered: true,
    unlocked: true,
  });
  const level = ctx.levels.find((l) => l.id === r.level);
  const visible = visibleLevels(ctx.preset, ctx.release);
  const newlyUnlocked: LevelId[] = [];
  for (const id of level?.unlocksOnMastery ?? []) {
    const target = ctx.levels.find((l) => l.id === id);
    const released = target !== undefined && (target.release === 'mvp' || ctx.release === '1.1');
    if (released && visible.includes(id) && !levelProgress(progress, id).unlocked) {
      progress = withLevel(progress, id, { unlocked: true });
      newlyUnlocked.push(id);
    }
  }
  return { progress, badgeAwarded: !before.mastered, newlyUnlocked };
}

export function applyBandChange(p: Progress, newPreset: BandPreset): Progress {
  let progress = p;
  for (const id of newPreset.initialUnlocks) {
    progress = withLevel(progress, id, { unlocked: true });
  }
  return progress;
}

export function markLessonDone(p: Progress, level: LevelId): Progress {
  return withLevel(p, level, { lessonDone: true });
}

export function unlockAll(p: Progress, preset: BandPreset, release: Release): Progress {
  let progress = p;
  for (const id of visibleLevels(preset, release)) {
    progress = withLevel(progress, id, { unlocked: true });
  }
  return progress;
}

export function resetProgress(preset: BandPreset): Progress {
  return initialProgress(preset);
}

/** The highest mastered level among L1–L5, or null. */
export function highestMastered(p: Progress): LevelId | null {
  for (const id of [5, 4, 3, 2, 1] as const) {
    if (levelProgress(p, id).mastered) {
      return id;
    }
  }
  return null;
}
