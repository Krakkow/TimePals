import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { useApp } from '../app/AppContext.tsx';
import styles from './ui.module.css';

type Variant = 'primary' | 'secondary' | 'ghost' | 'soft';

export function Button({
  variant = 'primary',
  big = false,
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; big?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      className={`${styles['btn']} ${styles[variant] ?? ''} ${big ? styles['big'] : ''} ${className}`}
    />
  );
}

export function Stars({ n, of = 3, label }: { n: number; of?: number; label: string }) {
  return (
    <span className={styles['stars']} role="img" aria-label={label}>
      {Array.from({ length: of }, (_, i) => (
        <svg key={i} viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true">
          <path
            className={i < n ? styles['starOn'] : styles['starOff']}
            d="M12 2.6l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17.2l-5.9 3.2 1.3-6.5L2.5 9.4l6.6-.8z"
          />
        </svg>
      ))}
    </span>
  );
}

export function TopBar({
  title,
  onBack,
  right,
}: {
  title?: string;
  onBack?: () => void;
  right?: ReactNode;
}) {
  const { i18n } = useApp();
  return (
    <header className={styles['topbar']}>
      {onBack !== undefined ? (
        <Button
          variant="ghost"
          onClick={onBack}
          aria-label={i18n.t('common.back')}
          className={styles['back']}
        >
          <span aria-hidden="true" className={styles['arrow']}>
            ←
          </span>
        </Button>
      ) : (
        <span />
      )}
      {title !== undefined && <h1 className={styles['title']}>{title}</h1>}
      <div className={styles['right']}>{right}</div>
    </header>
  );
}

export function SoundToggle() {
  const { state, dispatch, i18n } = useApp();
  const on = state.settings.soundEffects;
  return (
    <Button
      variant="ghost"
      aria-pressed={on}
      aria-label={i18n.t(on ? 'sound.on' : 'sound.off')}
      onClick={() => dispatch({ type: 'setSettings', settings: { soundEffects: !on } })}
    >
      <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
        <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
        {on ? (
          <path
            d="M16 8.5a4.5 4.5 0 0 1 0 7M18.5 6a8 8 0 0 1 0 12"
            stroke="currentColor"
            strokeWidth="2"
            fill="none"
            strokeLinecap="round"
          />
        ) : (
          <path
            d="M16 9l5 6M21 9l-5 6"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        )}
      </svg>
    </Button>
  );
}

export function LangSwitch() {
  const { state, dispatch, i18n } = useApp();
  return (
    <div className={styles['lang']} role="group" aria-label="Language / שפה">
      {(['he', 'en'] as const).map((l) => (
        <Button
          key={l}
          variant={state.settings.language === l ? 'secondary' : 'soft'}
          aria-pressed={state.settings.language === l}
          lang={l}
          onClick={() => dispatch({ type: 'setLanguage', language: l })}
        >
          {i18n.plain(l === 'he' ? 'lang.he' : 'lang.en')}
        </Button>
      ))}
    </div>
  );
}

export function Screen({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return <main className={`${styles['screen']} ${wide ? styles['wide'] : ''}`}>{children}</main>;
}

export function Card({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string | undefined;
}) {
  return <section className={`${styles['card']} ${className}`}>{children}</section>;
}

/** Digits, colon (or decimal point), delete, submit (FR-032). Always LTR. */
export function Keypad({
  value,
  onChange,
  onSubmit,
  disabled = false,
  symbol = ':',
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
  symbol?: ':' | '.';
}) {
  const { i18n } = useApp();
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', symbol, '0'];
  return (
    <div className={styles['keypadWrap']}>
      <output className={styles['typed']} dir="ltr" aria-live="polite">
        {value === '' ? '\u00a0' : value}
      </output>
      <div className={styles['keypad']} dir="ltr">
        {keys.map((k) => (
          <Button
            key={k}
            variant="soft"
            disabled={disabled}
            onClick={() => value.length < 5 && onChange(value + k)}
          >
            {k}
          </Button>
        ))}
        <Button
          variant="soft"
          disabled={disabled}
          aria-label={i18n.t('keypad.delete')}
          onClick={() => onChange(value.slice(0, -1))}
        >
          ⌫
        </Button>
      </div>
      <Button big disabled={disabled || value === ''} onClick={onSubmit}>
        {i18n.t('keypad.submit')}
      </Button>
    </div>
  );
}
