// App shell: state, persistence, theme/direction and a small in-app router (no router package).
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { loadState, type PersistedStateV1 } from '../../application/persistence/state.ts';
import type { Services } from '../../application/ports.ts';
import { detectLanguage } from '../../domain/locale/locale.ts';
import { hydrateTutor } from '../../domain/tutor/skills.ts';
import { createTranslator } from '../i18n/translate.ts';
import { AdultScreen } from '../screens/AdultScreen.tsx';
import { BandScreen } from '../screens/BandScreen.tsx';
import { ExploreScreen } from '../screens/ExploreScreen.tsx';
import { GamesScreen } from '../screens/GamesScreen.tsx';
import { HomeScreen } from '../screens/HomeScreen.tsx';
import { LessonScreen } from '../screens/LessonScreen.tsx';
import { PracticeScreen } from '../screens/PracticeScreen.tsx';
import { AppContext, type AppContextValue, type Route } from './AppContext.tsx';
import { appReducer, type AppAction } from './state.ts';

// Games load on demand (ARCHITECTURE §19: each game chunk is lazy).
const MatchItScreen = lazy(() =>
  import('../screens/MatchItScreen.tsx').then((m) => ({ default: m.MatchItScreen })),
);
const MyDayScreen = lazy(() =>
  import('../screens/MyDayScreen.tsx').then((m) => ({ default: m.MyDayScreen })),
);
// Band C (ages 10–13) plays the challenge track instead of the learning path.
const ChallengeHomeScreen = lazy(() =>
  import('../screens/ChallengeHomeScreen.tsx').then((m) => ({ default: m.ChallengeHomeScreen })),
);
const ChallengeScreen = lazy(() =>
  import('../screens/ChallengeScreen.tsx').then((m) => ({ default: m.ChallengeScreen })),
);

function usePrefersReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(
    () => typeof window.matchMedia === 'function' && window.matchMedia(query).matches,
  );
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mq = window.matchMedia(query);
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

export function App({ services }: { services: Services }) {
  const { content, store, clock } = services;
  const [state, setState] = useState<PersistedStateV1>(() =>
    loadState(store.load(), detectLanguage(clock.browserLanguages())),
  );
  const [route, setRoute] = useState<Route>({ name: 'home' });
  const reducedMotion = usePrefersReducedMotion();

  const dispatch = useCallback(
    (a: AppAction) => setState((s) => appReducer(s, a, content)),
    [content],
  );

  useEffect(() => {
    store.save(state);
  }, [state, store]);

  const band = state.settings.band ?? 'B';
  const preset = content.bandPresets[band];
  const lang = state.settings.language;
  const theme = state.settings.themeOverride ?? preset.theme;
  const mascot = state.settings.mascotOverride ?? preset.mascot;

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr';
    document.documentElement.dataset['theme'] = theme;
    document.documentElement.dataset['band'] = band;
    document.title = content.messages[lang]['app.title'].replace(/[\u0591-\u05C7]/gu, '');
  }, [lang, theme, band, content]);

  const navigate = useCallback((r: Route) => {
    setRoute(r);
    window.scrollTo?.(0, 0);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      services,
      state,
      dispatch,
      preset,
      theme,
      mascot,
      tutor: hydrateTutor(state.tutor, state.progress),
      i18n: createTranslator(content, lang, preset),
      route,
      navigate,
      reducedMotion,
    }),
    [
      services,
      state,
      dispatch,
      preset,
      theme,
      mascot,
      content,
      lang,
      route,
      navigate,
      reducedMotion,
    ],
  );

  return (
    <AppContext.Provider value={value}>
      <div
        data-testid="app-root"
        data-theme={theme}
        data-band={band}
        dir={value.i18n.dir}
        lang={lang}
      >
        {state.settings.band === null ? (
          <BandScreen />
        ) : (
          <Routed route={route} challengeTrack={band === 'C'} />
        )}
      </div>
    </AppContext.Provider>
  );
}

function Routed({ route, challengeTrack }: { route: Route; challengeTrack: boolean }) {
  switch (route.name) {
    case 'challenge':
      return (
        <Suspense fallback={<main aria-busy="true" />}>
          <ChallengeScreen key={`${route.stage}-${route.again ?? 0}`} stage={route.stage} />
        </Suspense>
      );
    case 'explore':
      return <ExploreScreen />;
    case 'lesson':
      return <LessonScreen level={route.level} />;
    case 'practice':
      return (
        <PracticeScreen
          key={`${route.level}-${route.focusSkill ?? ''}`}
          level={route.level}
          focusSkill={route.focusSkill}
        />
      );
    case 'games':
      return <GamesScreen />;
    case 'matchIt':
      return (
        <Suspense fallback={<main aria-busy="true" />}>
          <MatchItScreen />
        </Suspense>
      );
    case 'myDay':
      return (
        <Suspense fallback={<main aria-busy="true" />}>
          <MyDayScreen />
        </Suspense>
      );
    case 'adult':
      return <AdultScreen />;
    default:
      return challengeTrack ? (
        <Suspense fallback={<main aria-busy="true" />}>
          <ChallengeHomeScreen />
        </Suspense>
      ) : (
        <HomeScreen />
      );
  }
}
