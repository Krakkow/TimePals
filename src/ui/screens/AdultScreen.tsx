// Adult area (FR-050 to FR-052, FR-149, FR-151) behind a multiplication gate. Plain text only.
import { useState } from 'react';
import { summarizeSkills } from '../../domain/tutor/feedback.ts';
import { visibleLevels } from '../../domain/progress/progress.ts';
import type { Band, MascotIntensity, Theme } from '../../domain/types.ts';
import type { MessageKey } from '../../i18n/messages/en.ts';
import { useApp } from '../app/AppContext.tsx';
import { Button, Card, LangSwitch, Screen, TopBar } from '../components/ui.tsx';
import styles from './screens.module.css';

export function AdultScreen() {
  const { i18n, navigate, services } = useApp();
  const [gate] = useState(() => {
    const seed = services.clock.seed();
    return { a: 3 + (seed % 7), b: 4 + (Math.floor(seed / 7) % 6) };
  });
  const [value, setValue] = useState('');
  const [open, setOpen] = useState(false);
  const [wrong, setWrong] = useState(false);
  if (!open) {
    return (
      <Screen>
        <TopBar onBack={() => navigate({ name: 'home' })} title={i18n.plain('adult.title')} />
        <Card>
          <form
            className={styles['gate']}
            onSubmit={(e) => {
              e.preventDefault();
              if (Number(value) === gate.a * gate.b) {
                setOpen(true);
              } else {
                setWrong(true);
                setValue('');
              }
            }}
          >
            <label htmlFor="gate-answer">
              {i18n.plain('adult.gate.prompt', { a: gate.a, b: gate.b })}
            </label>
            <input
              id="gate-answer"
              inputMode="numeric"
              autoComplete="off"
              dir="ltr"
              value={value}
              onChange={(e) => setValue(e.target.value.replace(/\D/gu, '').slice(0, 3))}
            />
            <Button type="submit">{i18n.plain('adult.gate.enter')}</Button>
            {wrong && <p role="alert">{i18n.plain('adult.gate.wrong')}</p>}
          </form>
        </Card>
      </Screen>
    );
  }
  return <AdultPanel />;
}

function Choice<T extends string | null>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className={styles['choice']}>
      <legend>{label}</legend>
      {options.map((o) => (
        <Button
          key={String(o.value)}
          variant={o.value === value ? 'secondary' : 'soft'}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </Button>
      ))}
    </fieldset>
  );
}

function AdultPanel() {
  const { i18n, navigate, state, dispatch, services, tutor, preset } = useApp();
  const [confirmReset, setConfirmReset] = useState(false);
  const { content } = services;
  const summary = summarizeSkills(tutor, content.tutor, {
    progress: state.progress,
    games: [content.games.matchIt, content.games.myDay],
    levels: [...visibleLevels(preset, 'mvp')],
  });
  const p = (k: MessageKey, v?: Record<string, string | number>) => i18n.plain(k, v);
  return (
    <Screen>
      <TopBar onBack={() => navigate({ name: 'home' })} title={p('adult.title')} />
      <p className={styles['notice']}>{p('adult.privacy')}</p>

      <Card>
        <h2>{p('adult.summary')}</h2>
        <ul className={styles['summary']}>
          {summary.skills.map((s) => (
            <li key={s.skill} data-skill={s.skill} data-label={s.label}>
              <span>{p(`adult.skill.${s.skill}` as MessageKey)}</span>
              <span className={`${styles['pill']} ${styles[`pill_${s.label}`] ?? ''}`}>
                {p(`adult.label.${s.label}` as MessageKey)}
              </span>
            </li>
          ))}
        </ul>
        {summary.practice.length === 0 ? (
          <p>{p('adult.summary.none')}</p>
        ) : (
          <ul>
            {summary.practice.map((x) => (
              <li key={x.level}>
                {p('adult.summary.practice', { n: x.level, count: x.sessionsCompleted })}
              </li>
            ))}
          </ul>
        )}
        {summary.topMistakes.length > 0 && (
          <>
            <h3>{p('adult.summary.mistakes')}</h3>
            <ul>
              {summary.topMistakes.map((m) => (
                <li key={m}>{p(`adult.mt.${m}` as MessageKey)}</li>
              ))}
            </ul>
          </>
        )}
        {summary.suggestion !== null && (
          <>
            <h3>{p('adult.summary.suggestion')}</h3>
            <p>
              {summary.suggestion.kind === 'level'
                ? p('adult.summary.suggestLevel', {
                    n: summary.suggestion.level,
                    name: p(`level.${summary.suggestion.level}.name` as MessageKey),
                  })
                : p('adult.summary.suggestGame', {
                    game: p(`game.${summary.suggestion.gameId}` as MessageKey),
                  })}
            </p>
          </>
        )}
      </Card>

      <Card className={styles['settings']}>
        <Choice<Band>
          label={p('adult.band')}
          value={preset.band}
          options={(['A', 'B', 'C'] as const).map((b) => ({ value: b, label: p(`band.${b}`) }))}
          onChange={(band) => dispatch({ type: 'chooseBand', band })}
        />
        <fieldset className={styles['choice']}>
          <legend>{p('adult.language')}</legend>
          <LangSwitch />
        </fieldset>
        <Choice<Theme | null>
          label={p('adult.theme')}
          value={state.settings.themeOverride}
          options={[
            { value: null, label: p('adult.theme.default') },
            { value: 'playful', label: p('adult.theme.playful') },
            { value: 'clean', label: p('adult.theme.clean') },
          ]}
          onChange={(themeOverride) =>
            dispatch({ type: 'setSettings', settings: { themeOverride } })
          }
        />
        <Choice<MascotIntensity | null>
          label={p('adult.mascot')}
          value={state.settings.mascotOverride}
          options={[
            { value: null, label: p('adult.mascot.default') },
            { value: 'full', label: p('adult.mascot.full') },
            { value: 'subtle', label: p('adult.mascot.subtle') },
            { value: 'off', label: p('adult.mascot.off') },
          ]}
          onChange={(mascotOverride) =>
            dispatch({ type: 'setSettings', settings: { mascotOverride } })
          }
        />
        <Choice<'on' | 'off'>
          label={p('adult.sound')}
          value={state.settings.soundEffects ? 'on' : 'off'}
          options={[
            { value: 'on', label: p('common.yes') },
            { value: 'off', label: p('common.no') },
          ]}
          onChange={(v) =>
            dispatch({ type: 'setSettings', settings: { soundEffects: v === 'on' } })
          }
        />
      </Card>

      <Card className={styles['danger']}>
        <Button variant="soft" onClick={() => dispatch({ type: 'unlockAll' })}>
          {p('adult.unlockAll')}
        </Button>
        <Button variant="soft" onClick={() => dispatch({ type: 'resetTutor' })}>
          {p('adult.resetTutor')}
        </Button>
        {confirmReset ? (
          <div role="alertdialog" aria-label={p('adult.reset')} className={styles['confirm']}>
            <p>{p('adult.reset.confirm')}</p>
            <Button
              onClick={() => {
                dispatch({ type: 'resetProgress' });
                setConfirmReset(false);
              }}
            >
              {p('common.yes')}
            </Button>
            <Button variant="soft" onClick={() => setConfirmReset(false)}>
              {p('common.no')}
            </Button>
          </div>
        ) : (
          <Button variant="soft" onClick={() => setConfirmReset(true)}>
            {p('adult.reset')}
          </Button>
        )}
      </Card>
      <p className={styles['small']}>{p('adult.version', { v: content.contentVersion })}</p>
    </Screen>
  );
}
