// My Day (FR-125, BR-21): set the clock for each scene of a fixed daily routine.
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  gameTimeSet,
  isPersonalBest,
  myDayReducer,
  myDayStep,
  startMyDay,
} from '../../domain/games/games.ts';
import { createRng } from '../../domain/practice/rng.ts';
import { diagnoseTime } from '../../domain/tutor/diagnose.ts';
import { observeTime, updateSkills } from '../../domain/tutor/skills.ts';
import { nextHour } from '../../domain/time/time.ts';
import type { Granularity, Time12, TutorState } from '../../domain/types.ts';
import type { MessageKey } from '../../i18n/messages/en.ts';
import { useApp } from '../app/AppContext.tsx';
import { Clock } from '../clock/Clock.tsx';
import { DemoClock } from '../clock/DemoClock.tsx';
import { Button, Screen, SoundToggle, TopBar } from '../components/ui.tsx';
import { Mascot } from '../mascot/Mascot.tsx';
import styles from './screens.module.css';

const SCENE_ART: Record<string, string> = {
  wakeUp: '🛏️',
  breakfast: '🥣',
  leaveHome: '🎒',
  lunch: '🥪',
  playOutside: '⚽',
  bedtime: '🌙',
};

function MyDayRound({ onAgain }: { onAgain: () => void }) {
  const { services, state, preset, i18n, navigate, dispatch, tutor, mascot, reducedMotion } =
    useApp();
  const { content, sfx } = services;
  const band = preset.band;
  const setOfTimes = useMemo(
    () => gameTimeSet(content.levels, state.progress, band, 'myDay'),
    [content.levels, state.progress, band],
  );
  const initial = useMemo(
    () =>
      startMyDay(content.games.myDay.scenes, band, setOfTimes, createRng(services.clock.seed())),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [s, act] = useReducer(myDayReducer, initial);
  const step = myDayStep(setOfTimes);
  const g: Granularity = band === 'A' ? 15 : step === 1 ? 5 : 5;
  const [clock, setClock] = useState<Time12>(() => startFor(initial.times[0]));
  const tutorRef = useRef<TutorState>(tutor);
  const [lastGiven, setLastGiven] = useState<Time12 | null>(null);
  const saved = useRef(false);
  const [prevRecord] = useState(state.games.myDay);
  const scene = s.scenes[s.eventIndex];
  const target = s.times[s.eventIndex] as Time12;

  useEffect(() => {
    if (s.phase === 'finished' && !saved.current) {
      saved.current = true;
      sfx.play('sticker');
      const t = tutorRef.current;
      dispatch({
        type: 'gameFinished',
        game: 'myDay',
        score: s.firstTryEvents,
        outOf: s.times.length,
        tutor: {
          skills: t.skills,
          mistakeTotals: t.mistakeTotals,
          ...(t.suggestion ? { suggestion: t.suggestion } : {}),
        },
      });
    } else if (s.phase === 'correct') {
      sfx.play('correct');
    } else if ((s.phase === 'hint' || s.phase === 'revealed') && band !== 'A') {
      sfx.play('tryAgainGentle');
    }
  }, [s.phase, s.firstTryEvents, s.times.length, dispatch, sfx, band]);

  const submit = () => {
    if (s.attempt === 1) {
      const correct = clock.h === target.h && clock.m === target.m;
      const d = correct ? null : diagnoseTime(target, clock);
      tutorRef.current = updateSkills(
        tutorRef.current,
        observeTime(target, 'set', correct ? null : clock, d),
        d,
        content.tutor,
      );
    }
    setLastGiven(clock);
    act({ type: 'submit', time: clock });
  };

  if (s.phase === 'finished' || scene === undefined) {
    const best = isPersonalBest(prevRecord, s.firstTryEvents, s.times.length);
    return (
      <Screen>
        <TopBar onBack={() => navigate({ name: 'games' })} title={i18n.t('game.myDay')} />
        <Mascot mood="celebrate" intensity={mascot} line={i18n.t('game.sticker')} />
        <p className={styles['stickerBig']} aria-hidden="true">
          ⭐
        </p>
        {preset.showNumericScore && (
          <p className={styles['score']}>
            {i18n.t('game.score', { n: s.firstTryEvents, total: s.times.length })}
          </p>
        )}
        {best && <p className={styles['badgeLine']}>{i18n.t('praise.personalBest')}</p>}
        <div className={styles['actions']}>
          <Button big onClick={onAgain}>
            {i18n.t('common.again')}
          </Button>
          <Button big variant="soft" onClick={() => navigate({ name: 'games' })}>
            {i18n.t('common.done')}
          </Button>
        </div>
      </Screen>
    );
  }

  const label = (t: Time12) => i18n.t('clock.label', { time: i18n.digital(t) });
  const hintKey = `explain.${diagnoseTime(target, lastGiven ?? target).type}.${band}` as MessageKey;
  return (
    <Screen>
      <TopBar
        onBack={() => navigate({ name: 'games' })}
        title={i18n.t('game.myDay')}
        right={<SoundToggle />}
      />
      <div className={styles['dots']} aria-hidden="true">
        {s.times.map((_, i) => (
          <span
            key={i}
            className={`${styles['dot']} ${i < s.eventIndex ? styles['dotDone'] : ''} ${i === s.eventIndex ? styles['dotNow'] : ''}`}
          />
        ))}
      </div>
      <div className={styles['scene']} data-scene={scene.id}>
        <span className={styles['sceneArt']} aria-hidden="true">
          {SCENE_ART[scene.id]}
        </span>
        <h2 className={styles['prompt']}>{i18n.t(`scene.${scene.id}` as MessageKey)}</h2>
      </div>
      <p className={styles['targetTime']}>
        <span className={styles['small']}>{i18n.t('game.myDay.prompt')}</span>
        <span className={styles['digitalBig']} dir="ltr">
          {i18n.digital(target)}
        </span>
        <span className={styles['words']}>{i18n.words(target)}</span>
      </p>
      <div className={styles['setLayout']}>
        {s.phase === 'revealed' ? (
          <DemoClock
            from={lastGiven ?? clock}
            to={target}
            label={label(target)}
            size={320}
            reducedMotion={reducedMotion}
          />
        ) : (
          <Clock
            time={clock}
            label={label(clock)}
            valueText={i18n.digital(clock)}
            hourLabel={i18n.t('clock.hourHand')}
            minuteLabel={i18n.t('clock.minuteHand')}
            size={320}
            interactive={s.phase === 'answering' || s.phase === 'hint'}
            granularity={g}
            onChange={setClock}
            minTargetPx={preset.minTargetPx}
            showMinuteRing={band !== 'C'}
          />
        )}
      </div>
      {s.phase === 'hint' && (
        <Mascot
          mood="hint"
          intensity={mascot}
          size={90}
          line={i18n.t(hintKey, { hour: target.h, next: nextHour(target.h) })}
        />
      )}
      {s.phase === 'correct' && (
        <Mascot mood="celebrate" intensity={mascot} size={90} line={i18n.t('fb.correct')} />
      )}
      {s.phase === 'revealed' && (
        <Mascot
          mood="talk"
          intensity={mascot}
          size={90}
          line={i18n.t('fb.correctAnswerWas', { time: i18n.digital(target) })}
        />
      )}
      <div className={styles['actions']}>
        {(s.phase === 'answering' || s.phase === 'hint') && (
          <Button big onClick={submit}>
            {i18n.t('common.check')}
          </Button>
        )}
        {(s.phase === 'correct' || s.phase === 'revealed') && (
          <Button
            big
            onClick={() => {
              setClock(startFor(s.times[s.eventIndex + 1]));
              act({ type: 'next' });
            }}
          >
            {i18n.t('common.next')}
          </Button>
        )}
      </div>
    </Screen>
  );
}

export function MyDayScreen() {
  const [round, setRound] = useState(0);
  return <MyDayRound key={round} onAgain={() => setRound((r) => r + 1)} />;
}

/** A Set question never starts at its target (BR-11). */
function startFor(target: Time12 | undefined): Time12 {
  return target !== undefined && target.h === 12 && target.m === 0
    ? { h: 9, m: 0 }
    : { h: 12, m: 0 };
}
