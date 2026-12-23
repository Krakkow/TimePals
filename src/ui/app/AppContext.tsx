import { createContext, useContext } from 'react';
import type { PersistedStateV1 } from '../../application/persistence/state.ts';
import type { Services } from '../../application/ports.ts';
import type { StageId } from '../../domain/challenge/index.ts';
import type { BandPreset, MascotIntensity, Theme, TutorState } from '../../domain/types.ts';
import type { Translator } from '../i18n/translate.ts';
import type { AppAction } from './state.ts';

export type Route =
  | { name: 'home' }
  | { name: 'explore' }
  | { name: 'lesson'; level: number }
  | { name: 'practice'; level: number; focusSkill?: string }
  | { name: 'games' }
  | { name: 'matchIt' }
  | { name: 'myDay' }
  | { name: 'adult' }
  /** Band C challenge round; `again` restarts the same stage with a fresh round. */
  | { name: 'challenge'; stage: StageId; again?: number };

export interface AppContextValue {
  services: Services;
  state: PersistedStateV1;
  dispatch: (a: AppAction) => void;
  preset: BandPreset;
  theme: Theme;
  mascot: MascotIntensity;
  tutor: TutorState;
  i18n: Translator;
  route: Route;
  navigate: (r: Route) => void;
  reducedMotion: boolean;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const v = useContext(AppContext);
  if (v === null) {
    throw new Error('useApp outside AppContext');
  }
  return v;
}
