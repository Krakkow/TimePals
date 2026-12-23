// App-level state transitions over the persisted state (pure; the provider saves the result).
import {
  chooseBand,
  defaultState,
  type PersistedStateV1,
  type Settings,
} from '../../application/persistence/state.ts';
import type { ContentBundle } from '../../application/ports.ts';
import {
  applyRound,
  unlockAllStages,
  type RoundSummary,
  type StageId,
} from '../../domain/challenge/index.ts';
import { gameRecordAfter } from '../../domain/games/games.ts';
import {
  applyBandChange,
  applySessionResult,
  markLessonDone,
  unlockAll,
} from '../../domain/progress/progress.ts';
import { dismissOffer } from '../../domain/tutor/feedback.ts';
import { initialTutorState, sessionCount } from '../../domain/tutor/skills.ts';
import type {
  Band,
  GameId,
  Lang,
  LevelId,
  SessionResult,
  SuggestionKey,
  TutorStateV1,
} from '../../domain/types.ts';

export type AppAction =
  | { type: 'chooseBand'; band: Band }
  | { type: 'setLanguage'; language: Lang }
  | { type: 'setSettings'; settings: Partial<Settings> }
  | { type: 'sessionFinished'; result: SessionResult; tutor: TutorStateV1 }
  | { type: 'tutorUpdated'; tutor: TutorStateV1 }
  | { type: 'lessonDone'; level: LevelId }
  | { type: 'gameFinished'; game: GameId; score: number; outOf: number; tutor: TutorStateV1 }
  | { type: 'dismissOffer'; key: SuggestionKey }
  | { type: 'challengeFinished'; stage: StageId; summary: RoundSummary }
  | { type: 'setChallengeTimer'; on: boolean }
  | { type: 'unlockAll' }
  | { type: 'resetProgress' }
  | { type: 'resetTutor' };

export interface AppEvent {
  badgeAwarded: boolean;
  newlyUnlocked: LevelId[];
}

export function appReducer(
  s: PersistedStateV1,
  a: AppAction,
  content: ContentBundle,
  onEvent?: (e: AppEvent) => void,
): PersistedStateV1 {
  const band = s.settings.band ?? 'B';
  const preset = content.bandPresets[band];
  switch (a.type) {
    case 'chooseBand': {
      const next = content.bandPresets[a.band];
      if (s.settings.band === null) {
        return chooseBand(s, next);
      }
      return {
        ...s,
        settings: { ...s.settings, band: a.band },
        progress: applyBandChange(s.progress, next),
      };
    }
    case 'setLanguage':
      return { ...s, settings: { ...s.settings, language: a.language } };
    case 'setSettings':
      return { ...s, settings: { ...s.settings, ...a.settings } };
    case 'sessionFinished': {
      const r = applySessionResult(s.progress, a.result, {
        levels: content.levels,
        preset,
        release: 'mvp',
      });
      onEvent?.({ badgeAwarded: r.badgeAwarded, newlyUnlocked: r.newlyUnlocked });
      return { ...s, progress: r.progress, tutor: a.tutor };
    }
    case 'tutorUpdated':
      return { ...s, tutor: a.tutor };
    case 'lessonDone':
      return { ...s, progress: markLessonDone(s.progress, a.level) };
    case 'gameFinished':
      return {
        ...s,
        games: { ...s.games, [a.game]: gameRecordAfter(s.games[a.game], a.score, a.outOf) },
        tutor: a.tutor,
      };
    case 'dismissOffer':
      return { ...s, tutor: dismissOffer(s.tutor, a.key, sessionCount(s.progress)) };
    case 'challengeFinished':
      return { ...s, challenge: applyRound(s.challenge, a.stage, a.summary).progress };
    case 'setChallengeTimer':
      return { ...s, challenge: { ...s.challenge, timer: a.on } };
    case 'unlockAll': {
      const progress = unlockAll(s.progress, preset, 'mvp');
      // Games unlock with L1 mastery (FR-121); "unlock all" opens them via the flag below.
      return {
        ...s,
        progress: { ...progress },
        challenge: unlockAllStages(s.challenge),
        games: {
          ...s.games,
          matchIt: s.games.matchIt ?? { plays: 0, bestScore: 0, bestOutOf: 0 },
          myDay: s.games.myDay ?? { plays: 0, bestScore: 0, bestOutOf: 0 },
        },
      };
    }
    case 'resetProgress': {
      const fresh = defaultState(s.settings.language);
      return chooseBand({ ...fresh, settings: { ...s.settings } }, preset);
    }
    case 'resetTutor':
      return { ...s, tutor: initialTutorState() };
  }
}
