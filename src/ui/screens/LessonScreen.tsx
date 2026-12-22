// Learn mode (FR-020 to FR-023): short guided steps with demos and one interactive check.
import { useState } from 'react';
import type { LessonStep } from '../../application/ports.ts';
import { equalTime } from '../../domain/time/time.ts';
import type { ClockPart, Granularity, LevelId, LevelKey, Time12 } from '../../domain/types.ts';
import { useApp } from '../app/AppContext.tsx';
import { Clock } from '../clock/Clock.tsx';
import { DemoClock } from '../clock/DemoClock.tsx';
import { Button, Screen, TopBar } from '../components/ui.tsx';
import { Mascot } from '../mascot/Mascot.tsx';
import styles from './screens.module.css';

export function LessonScreen({ level }: { level: number }) {
  const { services, i18n, navigate, dispatch, mascot, reducedMotion, preset } = useApp();
  const steps = services.content.lessons[`L${level}` as LevelKey] ?? [];
  const [index, setIndex] = useState(0);
  const [passed, setPassed] = useState(false);
  const [finished, setFinished] = useState(false);
  const step = steps[index] as LessonStep | undefined;
  const levelCfg = services.content.levels.find((l) => l.id === level);
  const g = (levelCfg?.granularity[preset.band] ?? 5) as Granularity;

  const go = (i: number) => {
    setPassed(false);
    setIndex(i);
  };

  const finish = () => {
    dispatch({ type: 'lessonDone', level: level as LevelId });
    services.sfx.play('celebrate');
    setFinished(true);
  };

  if (finished || step === undefined) {
    return (
      <Screen>
        <TopBar
          onBack={() => navigate({ name: 'home' })}
          title={i18n.t(`level.${level}.name` as 'level.0.name')}
        />
        <Mascot mood="celebrate" intensity={mascot} line={i18n.t('lesson.done')} />
        <div className={styles['actions']}>
          <Button big onClick={() => navigate({ name: 'practice', level })}>
            {i18n.t('level.practice')}
          </Button>
          <Button big variant="soft" onClick={() => navigate({ name: 'home' })}>
            {i18n.t('common.home')}
          </Button>
        </div>
      </Screen>
    );
  }

  const needsCheck = step.interaction !== undefined && !passed;
  return (
    <Screen>
      <TopBar
        onBack={() => navigate({ name: 'home' })}
        title={i18n.t(`level.${level}.name` as 'level.0.name')}
        right={
          <span className={styles['progress']}>
            {i18n.t('lesson.step', { n: index + 1, total: steps.length })}
          </span>
        }
      />
      <Mascot
        mood={passed ? 'celebrate' : 'talk'}
        intensity={mascot}
        line={passed ? i18n.t('fb.correct') : i18n.t(step.textKey)}
      />
      <div className={styles['stage']}>
        <StepBody
          key={step.id}
          step={step}
          g={g}
          reducedMotion={reducedMotion}
          onPass={() => {
            services.sfx.play('correct');
            setPassed(true);
          }}
        />
      </div>
      <div className={styles['actions']}>
        <Button variant="soft" disabled={index === 0} onClick={() => go(index - 1)}>
          {i18n.t('common.back')}
        </Button>
        <Button
          big
          disabled={needsCheck}
          onClick={() => (index + 1 >= steps.length ? finish() : go(index + 1))}
        >
          {index + 1 >= steps.length ? i18n.t('common.done') : i18n.t('common.next')}
        </Button>
      </div>
    </Screen>
  );
}

function StepBody({
  step,
  g,
  reducedMotion,
  onPass,
}: {
  step: LessonStep;
  g: Granularity;
  reducedMotion: boolean;
  onPass: () => void;
}) {
  const { i18n, preset } = useApp();
  const label = (t: Time12) => i18n.t('clock.label', { time: i18n.digital(t) });
  const check = step.interaction;
  const [t, setT] = useState<Time12>(
    check?.kind === 'setClock'
      ? check.start
      : step.demo.kind === 'clock'
        ? step.demo.time
        : step.demo.from,
  );
  const [wrongTap, setWrongTap] = useState(false);
  if (check?.kind === 'setClock') {
    return (
      <div className={styles['setLayout']}>
        <p className={styles['targetTime']}>
          <span className={styles['digitalBig']} dir="ltr">
            {i18n.digital(check.target)}
          </span>
          <span className={styles['words']}>{i18n.words(check.target)}</span>
        </p>
        <Clock
          time={t}
          label={label(t)}
          valueText={i18n.digital(t)}
          hourLabel={i18n.t('clock.hourHand')}
          minuteLabel={i18n.t('clock.minuteHand')}
          size={320}
          interactive
          granularity={check.granularity === 1 ? 1 : g}
          onChange={setT}
          showMinuteRing={step.demo.kind === 'clock' && step.demo.showMinuteRing === true}
          minTargetPx={preset.minTargetPx}
        />
        <Button big onClick={() => (equalTime(t, check.target) ? onPass() : setT(check.start))}>
          {i18n.t('common.check')}
        </Button>
      </div>
    );
  }
  if (check?.kind === 'tapPart') {
    const demoTime = step.demo.kind === 'clock' ? step.demo.time : step.demo.to;
    return (
      <Clock
        time={demoTime}
        label={label(demoTime)}
        size={320}
        onTapPart={(p: ClockPart) => (p.kind === check.target.kind ? onPass() : setWrongTap(true))}
        partLabels={{
          hour: i18n.t('clock.hourHand'),
          minute: i18n.t('clock.minuteHand'),
          number: (n) => String(n),
        }}
        highlight={wrongTap ? [check.target] : []}
      />
    );
  }
  if (step.demo.kind === 'animateMinute') {
    return (
      <DemoClock
        from={step.demo.from}
        to={step.demo.to}
        label={label(step.demo.to)}
        size={320}
        reducedMotion={reducedMotion}
        showMinuteRing
      />
    );
  }
  return (
    <div className={styles['setLayout']}>
      <Clock
        time={step.demo.time}
        label={label(step.demo.time)}
        size={320}
        highlight={step.demo.highlight ?? []}
        showMinuteRing={step.demo.showMinuteRing === true}
      />
      <p className={styles['targetTime']}>
        <span className={styles['digitalBig']} dir="ltr">
          {i18n.digital(step.demo.time)}
        </span>
        <span className={styles['words']}>{i18n.words(step.demo.time)}</span>
      </p>
    </div>
  );
}
