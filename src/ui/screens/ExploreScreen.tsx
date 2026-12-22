// Explore (FR-010 to FR-016): free clock with live digital time and words.
import { useState } from 'react';
import { keyStep } from '../../domain/time/drag.ts';
import type { Time12 } from '../../domain/types.ts';
import { useApp } from '../app/AppContext.tsx';
import { Clock } from '../clock/Clock.tsx';
import { Button, Screen, TopBar } from '../components/ui.tsx';
import styles from './screens.module.css';

export function ExploreScreen() {
  const { i18n, navigate, preset, services } = useApp();
  const [t, setT] = useState<Time12>({ h: 3, m: 0 });
  const [digital, setDigital] = useState(true);
  const [words, setWords] = useState(true);
  const g = preset.exploreGranularity;
  return (
    <Screen>
      <TopBar onBack={() => navigate({ name: 'home' })} title={i18n.t('explore.title')} />
      <div className={styles['exploreReadout']} aria-live="polite">
        {digital && (
          <span className={styles['digitalHuge']} dir="ltr" data-testid="explore-digital">
            {i18n.digital(t)}
          </span>
        )}
        {words && (
          <span className={styles['wordsBig']} data-testid="explore-words">
            {i18n.words(t)}
          </span>
        )}
      </div>
      <div className={styles['setLayout']}>
        <Clock
          time={t}
          label={i18n.t('clock.label', { time: i18n.digital(t) })}
          valueText={i18n.digital(t)}
          hourLabel={i18n.t('clock.hourHand')}
          minuteLabel={i18n.t('clock.minuteHand')}
          size={360}
          interactive
          granularity={g}
          onChange={setT}
          showMinuteRing={preset.band !== 'C'}
          minTargetPx={preset.minTargetPx}
        />
        {g === 1 && (
          <div className={styles['nudge']} dir="ltr">
            <Button variant="soft" onClick={() => setT(keyStep(t, 'minute', -1, 1))}>
              {i18n.t('clock.minusMinute')}
            </Button>
            <Button variant="soft" onClick={() => setT(keyStep(t, 'minute', 1, 1))}>
              {i18n.t('clock.plusMinute')}
            </Button>
          </div>
        )}
        <p className="visually-hidden">{i18n.t('clock.keys')}</p>
      </div>
      <div className={styles['actions']}>
        <Button
          variant={digital ? 'secondary' : 'soft'}
          aria-pressed={digital}
          onClick={() => setDigital(!digital)}
        >
          {i18n.t('explore.digital')}
        </Button>
        <Button
          variant={words ? 'secondary' : 'soft'}
          aria-pressed={words}
          onClick={() => setWords(!words)}
        >
          {i18n.t('explore.words')}
        </Button>
        <Button variant="soft" onClick={() => setT(services.clock.now())}>
          {i18n.t('explore.now')}
        </Button>
      </div>
    </Screen>
  );
}
