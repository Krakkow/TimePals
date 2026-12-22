// First launch (FR-060, FR-064): three big age buttons, the language switcher, and skip (Band B).
import type { Band } from '../../domain/types.ts';
import { useApp } from '../app/AppContext.tsx';
import { Mascot } from '../mascot/Mascot.tsx';
import { Button, LangSwitch, Screen } from '../components/ui.tsx';
import styles from './screens.module.css';

const ART: Record<Band, string> = { A: '🧸', B: '🚲', C: '🎧' };

export function BandScreen() {
  const { dispatch, i18n } = useApp();
  return (
    <Screen>
      <div className={styles['bandTop']}>
        <LangSwitch />
      </div>
      <div className={styles['hero']}>
        <Mascot mood="talk" intensity="full" size={140} line={i18n.t('mascot.hello')} />
      </div>
      <h1 className={styles['bigTitle']}>{i18n.t('band.prompt')}</h1>
      <div className={styles['bandGrid']}>
        {(['A', 'B', 'C'] as const).map((b) => (
          <button
            key={b}
            type="button"
            className={styles['bandButton']}
            data-band-choice={b}
            onClick={() => dispatch({ type: 'chooseBand', band: b })}
          >
            <span className={styles['bandArt']} aria-hidden="true">
              {ART[b]}
            </span>
            <span className={styles['bandAge']} dir="ltr">
              {i18n.t(`band.${b}`)}
            </span>
          </button>
        ))}
      </div>
      <div className={styles['center']}>
        <Button variant="ghost" onClick={() => dispatch({ type: 'chooseBand', band: 'B' })}>
          {i18n.t('band.skip')}
        </Button>
      </div>
    </Screen>
  );
}
