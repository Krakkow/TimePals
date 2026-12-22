// Games area (FR-120, FR-121): lock state and stickers.
import { levelProgress } from '../../domain/progress/progress.ts';
import type { GameId } from '../../domain/types.ts';
import { useApp } from '../app/AppContext.tsx';
import { Button, Screen, TopBar } from '../components/ui.tsx';
import styles from './screens.module.css';

const ART: Record<GameId, string> = { matchIt: '🃏', myDay: '🌞' };

export function GamesScreen() {
  const { state, i18n, navigate, preset } = useApp();
  const open = levelProgress(state.progress, 1).mastered || state.games.matchIt !== undefined;
  return (
    <Screen>
      <TopBar onBack={() => navigate({ name: 'home' })} title={i18n.t('games.title')} />
      {!open && <p className={styles['notice']}>🔒 {i18n.t('games.locked')}</p>}
      <div className={styles['gameGrid']}>
        {preset.games.map((id) => {
          const plays = state.games[id]?.plays ?? 0;
          return (
            <div key={id} className={`${styles['gameCard']} ${open ? '' : styles['levelLocked']}`}>
              <span className={styles['gameArt']} aria-hidden="true">
                {ART[id]}
              </span>
              <h2>{i18n.t(`game.${id}`)}</h2>
              <p className={styles['stickers']} aria-label={i18n.t('games.stickers', { n: plays })}>
                {'⭐'.repeat(Math.min(plays, 10))}
                {plays > 10 ? ` +${plays - 10}` : ''}
                {plays === 0 ? '—' : ''}
              </p>
              <Button big disabled={!open} onClick={() => navigate({ name: id })}>
                {i18n.t('result.play')}
              </Button>
            </div>
          );
        })}
      </div>
    </Screen>
  );
}
