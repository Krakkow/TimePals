// Ports the application and UI depend on; infrastructure provides the adapters.
import type { MessageKey } from '../i18n/messages/en.ts';
import type { MyDayScene, MatchItBandDef } from '../domain/games/games.ts';
import type { PhraseRules } from '../domain/phrases/index.ts';
import type {
  Band,
  BandPreset,
  ClockPart,
  Granularity,
  Lang,
  LevelConfig,
  LevelKey,
  SubSkillId,
  Time12,
  TutorConfig,
} from '../domain/types.ts';
import type { PersistedStateV1 } from './persistence/state.ts';

export type LessonDemo =
  | { kind: 'clock'; time: Time12; highlight?: ClockPart[]; showMinuteRing?: boolean }
  | { kind: 'animateMinute'; from: Time12; to: Time12 };

export type LessonCheck =
  | { kind: 'tapPart'; target: ClockPart }
  | { kind: 'setClock'; target: Time12; start: Time12; granularity: Granularity };

export interface LessonStep {
  id: string;
  textKey: MessageKey;
  demo: LessonDemo;
  interaction?: LessonCheck;
}

export interface GamesContent {
  matchIt: { id: 'matchIt'; trains: SubSkillId[]; perBand: Record<Band, MatchItBandDef> };
  myDay: { id: 'myDay'; trains: SubSkillId[]; scenes: MyDayScene[] };
}

export interface ContentBundle {
  contentVersion: string;
  levels: LevelConfig[];
  bandPresets: Record<Band, BandPreset>;
  lessons: Partial<Record<LevelKey, LessonStep[]>>;
  games: GamesContent;
  tutor: TutorConfig;
  phraseRules: Record<Lang, PhraseRules>;
  messages: Record<Lang, Record<MessageKey, string>>;
}

export interface ContentRepository {
  load(): ContentBundle;
}

export interface StateStore {
  load(): unknown;
  save(state: PersistedStateV1): void;
}

export type SfxName = 'correct' | 'tryAgainGentle' | 'celebrate' | 'tap' | 'sticker';

export interface SfxPlayer {
  play(name: SfxName): void;
}

export interface DeviceClock {
  now(): Time12;
  seed(): number;
  browserLanguages(): readonly string[];
}

export interface Services {
  content: ContentBundle;
  store: StateStore;
  sfx: SfxPlayer;
  clock: DeviceClock;
}
