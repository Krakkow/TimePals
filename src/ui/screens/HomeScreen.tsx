// Home / progress map (FR-043, FR-120): levels with lock state, stars, badges and lesson flags.
import { levelProgress, visibleLevels } from '../../domain/progress/progress.ts';
import type { LevelId } from '../../domain/types.ts';
import { useApp } from '../app/AppContext.tsx';
import { Button, LangSwitch, Screen, SoundToggle, Stars } from '../components/ui.tsx';
import { Mascot } from '../mascot/Mascot.tsx';
import styles from './screens.module.css';

const ICONS = ['🔍', '🕐', '🕧', '🕒', '🖐️', '⏱️'];

export function HomeScreen() {
  const { state, preset, i18n, navigate, mascot, dispatch } = useApp();
  const levels = visibleLevels(preset, 'mvp');
  const gamesOpen = levelProgress(state.progress, 1).mastered || state.games.matchIt !== undefined;
  return (
    <Screen>
      <header className={styles['homeBar']}>
        <h1 className={styles['brand']}>{i18n.t('app.title')}</h1>
        <div className={styles['homeTools']}>
          <SoundToggle />
          {preset.band === 'C' && (
            <Button
              variant="ghost"
              aria-pressed={mascot !== 'off'}
              onClick={() =>
                dispatch({
                  type: 'setSettings',
                  settings: { mascotOverride: mascot === 'off' ? null : 'off' },
                })
              }
            >
              {i18n.t(mascot === 'off' ? 'home.mascotOn' : 'home.mascotOff')}
            </Button>
          )}
          <LangSwitch />
        </div>
      </header>

      <Mascot mood="idle" intensity={mascot} line={i18n.t('home.greeting')} />

      <div className={styles['quick']}>
        <Button big variant="secondary" onClick={() => navigate({ name: 'explore' })}>
          <span aria-hidden="true">🕰️</span> {i18n.t('home.explore')}
        </Button>
        <Button
          big
          variant={gamesOpen ? 'primary' : 'soft'}
          onClick={() => navigate({ name: 'games' })}
        >
          <span aria-hidden="true">🎲</span> {i18n.t('home.games')}
        </Button>
      </div>

      <h2 className={styles['sectionTitle']}>{i18n.t('home.levels')}</h2>
      <ol className={styles['path']}>
        {levels.map((id: LevelId, i) => {
          const lp = levelProgress(state.progress, id);
          const name = i18n.t(`level.${id}.name` as 'level.0.name');
          return (
            <li
              key={id}
              className={`${styles['level']} ${lp.unlocked ? '' : styles['levelLocked']}`}
              data-level={id}
            >
              <div className={styles['levelHead']}>
                <span className={styles['levelIcon']} aria-hidden="true">
                  {lp.unlocked ? ICONS[i] : '🔒'}
                </span>
                <div>
                  <h3 className={styles['levelName']}>{name}</h3>
                  <div className={styles['levelMeta']}>
                    {lp.unlocked ? (
                      <Stars n={lp.bestStars} label={i18n.t('level.stars', { n: lp.bestStars })} />
                    ) : (
                      <span>{i18n.t('home.locked')}</span>
                    )}
                    {lp.mastered && (
                      <span
                        className={styles['badge']}
                        title={i18n.t('home.badge')}
                        role="img"
                        aria-label={i18n.t('home.badge')}
                      >
                        🏅
                      </span>
                    )}
                    {lp.lessonDone && (
                      <span
                        className={styles['done']}
                        role="img"
                        aria-label={i18n.t('home.lessonDone')}
                      >
                        ✔
                      </span>
                    )}
                  </div>
                </div>
              </div>
              {lp.unlocked && (
                <div className={styles['levelActions']}>
                  <Button variant="soft" onClick={() => navigate({ name: 'lesson', level: id })}>
                    {i18n.t('level.learn')}
                  </Button>
                  <Button onClick={() => navigate({ name: 'practice', level: id })}>
                    {i18n.t('level.practice')}
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ol>

      <div className={styles['center']}>
        <Button variant="ghost" onClick={() => navigate({ name: 'adult' })}>
          <span aria-hidden="true">⚙️</span> {i18n.plain('home.adults')}
        </Button>
      </div>
    </Screen>
  );
}
