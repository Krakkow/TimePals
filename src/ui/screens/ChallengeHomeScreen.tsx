// Band C home (ages 10–13): rank, XP, timer switch and the ten challenge stages.
import {
  isUnlocked,
  PREREQUISITE,
  rankOf,
  STAGES,
  type StageId,
} from '../../domain/challenge/index.ts';
import type { MessageKey } from '../../i18n/messages/en.ts';
import { useApp } from '../app/AppContext.tsx';
import { Button, LangSwitch, Screen, SoundToggle } from '../components/ui.tsx';
import styles from './screens.module.css';

const BASICS = STAGES.slice(0, 6);
const ADVANCED = STAGES.slice(6);

export function ChallengeHomeScreen() {
  const { state, i18n, navigate, dispatch } = useApp();
  const cx = state.challenge;
  const rank = rankOf(cx.xp);
  const stageName = (s: StageId) => i18n.t(`cx.stage.${s}` as MessageKey);
  const rankName = (r: string) => i18n.t(`cx.rank.${r}` as MessageKey);

  const list = (stages: readonly StageId[]) => (
    <ol className={styles['cxStages']}>
      {stages.map((s) => {
        const open = isUnlocked(s, cx);
        const rec = cx.stages[s];
        const before = PREREQUISITE[s];
        return (
          <li
            key={s}
            className={`${styles['cxStage']} ${open ? '' : styles['cxLocked']}`}
            data-stage={s}
          >
            <div className={styles['cxStageText']}>
              <h3 className={styles['cxStageName']}>
                {stageName(s)}
                {rec?.cleared === true && (
                  <span className={styles['cxCleared']}>✓ {i18n.t('cx.home.cleared')}</span>
                )}
              </h3>
              <p className={styles['cxAbout']}>
                {open || before === undefined
                  ? i18n.t(`cx.stage.${s}.about` as MessageKey)
                  : `🔒 ${i18n.t('cx.home.locked', { stage: stageName(before) })}`}
              </p>
              {rec !== undefined && rec.best > 0 && (
                <p className={styles['cxBest']}>{i18n.t('cx.home.best', { n: rec.best })}</p>
              )}
            </div>
            {open && (
              <Button onClick={() => navigate({ name: 'challenge', stage: s })}>
                {i18n.t('cx.home.play')}
              </Button>
            )}
          </li>
        );
      })}
    </ol>
  );

  return (
    <Screen>
      <header className={styles['homeBar']}>
        <h1 className={styles['brand']}>{i18n.t('app.title')}</h1>
        <div className={styles['homeTools']}>
          <SoundToggle />
          <LangSwitch />
        </div>
      </header>

      <section
        className={styles['cxRank']}
        aria-label={i18n.t('cx.home.rank', { rank: rankName(rank.rank) })}
      >
        <div className={styles['cxRankRow']}>
          <span className={styles['cxRankName']}>
            {i18n.t('cx.home.rank', { rank: rankName(rank.rank) })}
          </span>
          <span className={styles['cxXp']} dir="ltr">
            {i18n.t('cx.home.xp', { xp: cx.xp })}
          </span>
        </div>
        <div
          className={styles['cxBar']}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(rank.progress * 100)}
          aria-label={
            rank.next === null
              ? i18n.t('cx.home.top')
              : i18n.t('cx.home.toNext', {
                  n: rank.next.xp - cx.xp,
                  rank: rankName(rank.next.rank),
                })
          }
        >
          <span className={styles['cxBarFill']} style={{ transform: `scaleX(${rank.progress})` }} />
        </div>
        <p className={styles['cxNext']}>
          {rank.next === null
            ? i18n.t('cx.home.top')
            : i18n.t('cx.home.toNext', { n: rank.next.xp - cx.xp, rank: rankName(rank.next.rank) })}
        </p>
      </section>

      <div className={styles['quick']}>
        <Button
          variant="soft"
          aria-pressed={cx.timer}
          onClick={() => dispatch({ type: 'setChallengeTimer', on: !cx.timer })}
        >
          <span aria-hidden="true">⏱️</span>{' '}
          {i18n.t(cx.timer ? 'cx.home.timerOn' : 'cx.home.timerOff')}
        </Button>
        <Button variant="secondary" onClick={() => navigate({ name: 'explore' })}>
          <span aria-hidden="true">🕰️</span> {i18n.t('cx.home.free')}
        </Button>
      </div>

      <h2 className={styles['sectionTitle']}>{i18n.t('cx.home.basics')}</h2>
      {list(BASICS)}
      <h2 className={styles['sectionTitle']}>{i18n.t('cx.home.advanced')}</h2>
      {list(ADVANCED)}

      <div className={styles['center']}>
        <Button variant="ghost" onClick={() => navigate({ name: 'adult' })}>
          <span aria-hidden="true">⚙️</span> {i18n.plain('home.adults')}
        </Button>
      </div>
    </Screen>
  );
}
