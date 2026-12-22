// Practice session (FR-030 to FR-039, BR-11 to BR-13) with tutor feedback (FR-143 to FR-148).
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  currentQuestion,
  sessionReducer,
  sessionResult,
  startFocus,
  startSession,
  type SessionState,
} from '../../application/practice/session.ts';
import { applySessionResult, levelProgress } from '../../domain/progress/progress.ts';
import { sessionEndOffer, type FeedbackPlan } from '../../domain/tutor/feedback.ts';
import { keyStep } from '../../domain/time/drag.ts';
import { nextHour } from '../../domain/time/time.ts';
import type {
  ClockPart,
  Granularity,
  LevelConfig,
  MistakeDiagnosis,
  SubSkillId,
  Time12,
} from '../../domain/types.ts';
import type { MessageKey } from '../../i18n/messages/en.ts';
import { useApp } from '../app/AppContext.tsx';
import { Clock } from '../clock/Clock.tsx';
import { DemoClock } from '../clock/DemoClock.tsx';
import { Button, Card, Keypad, Screen, Stars, TopBar } from '../components/ui.tsx';
import { Mascot, type MascotMood } from '../mascot/Mascot.tsx';
import styles from './screens.module.css';

function highlightFor(d: MistakeDiagnosis | undefined): ClockPart[] {
  switch (d?.type) {
    case 'MT-3':
      return [{ kind: 'hourHand' }];
    case 'MT-2':
    case 'MT-4':
    case 'MT-5':
    case 'MT-6':
      return [{ kind: 'minuteHand' }];
    default:
      return [{ kind: 'hourHand' }, { kind: 'minuteHand' }];
  }
}

const ringFor = (d: MistakeDiagnosis | undefined) =>
  d?.type === 'MT-2' || d?.type === 'MT-4' || d?.type === 'MT-6';

export function PracticeScreen({
  level: levelId,
  focusSkill,
}: {
  level: number;
  focusSkill?: string | undefined;
}) {
  const app = useApp();
  const { services, preset, tutor, i18n, navigate, dispatch, state, mascot, reducedMotion } = app;
  const { content, sfx } = services;
  const cfg = content.tutor;
  const level = content.levels.find((l) => l.id === levelId) as LevelConfig;
  const band = preset.band;
  const [s, act] = useReducer(
    (st: SessionState, a: Parameters<typeof sessionReducer>[1]) => sessionReducer(st, a, cfg),
    null,
    () =>
      focusSkill === undefined
        ? startSession(level, band, tutor, cfg, services.clock.seed())
        : startFocus(level, band, tutor, cfg, services.clock.seed(), focusSkill as SubSkillId),
  );
  const q = currentQuestion(s);
  const finishedOnce = useRef(false);

  // Persist the tutor model after each first attempt (FR-140).
  useEffect(() => {
    if (!s.focus && s.tutor !== tutor && s.phase !== 'finished') {
      dispatch({
        type: 'tutorUpdated',
        tutor: {
          skills: s.tutor.skills,
          mistakeTotals: s.tutor.mistakeTotals,
          ...(s.tutor.suggestion ? { suggestion: s.tutor.suggestion } : {}),
        },
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.tutor]);

  // Sounds (FR-117, TD-1): no wrong-answer sound in Band A.
  useEffect(() => {
    if (s.phase === 'feedbackCorrect') {
      sfx.play('correct');
    } else if (
      (s.phase === 'hint' || s.phase === 'demonstrating') &&
      s.feedback !== null &&
      band !== 'A'
    ) {
      sfx.play('tryAgainGentle');
    }
  }, [s.phase, s.feedback, sfx, band]);

  const result = useMemo(() => {
    if (s.phase !== 'finished' || s.focus) {
      return null;
    }
    const r = sessionResult(s, cfg);
    const applied = applySessionResult(state.progress, r, {
      levels: content.levels,
      preset,
      release: 'mvp',
    });
    const offer = sessionEndOffer(
      {
        stars: r.stars,
        log: s.log,
        tutor: s.tutor,
        games: [content.games.matchIt, content.games.myDay],
        offered: levelProgress(applied.progress, 1).mastered ? preset.games : [],
      },
      cfg,
    );
    return { r, applied, offer };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase]);

  useEffect(() => {
    if (result !== null && !finishedOnce.current) {
      finishedOnce.current = true;
      dispatch({ type: 'sessionFinished', result: result.r, tutor: s.tutor });
      if (result.r.stars > 0) {
        sfx.play('celebrate');
      }
    }
  }, [result, dispatch, s.tutor, sfx]);

  const exit = () => navigate({ name: 'home' });
  const g = (q.kind === 'setClock' ? q.granularity : (level.granularity[band] ?? 5)) as Granularity;
  const ring = level.minuteRingDefault[band];

  if (s.phase === 'finished') {
    return (
      <ResultView
        s={s}
        result={result}
        onHome={exit}
        onAgain={() => navigate({ name: 'practice', level: levelId })}
      />
    );
  }

  const clockLabel = (t: Time12) => i18n.t('clock.label', { time: i18n.digital(t) });
  const prompt = promptFor(q, i18n);
  const answering = s.phase === 'answering';
  const childAnswer = s.given !== null && 'h' in s.given ? s.given : null;
  const diagnosis =
    s.feedback?.kind === 'hint' || s.feedback?.kind === 'demonstrate'
      ? s.feedback.diagnosis
      : undefined;
  const mood: MascotMood =
    s.phase === 'feedbackCorrect'
      ? 'celebrate'
      : s.phase === 'hint'
        ? 'hint'
        : answering
          ? 'idle'
          : 'talk';
  const target = q.kind === 'tapPart' ? null : q.target;
  const showMascotLine = s.phase !== 'answering';
  const mascotLine = showMascotLine
    ? feedbackLine(s.feedback, s.phase, i18n, band, target)
    : undefined;
  const subtleHide =
    mascot === 'subtle' && s.phase === 'feedbackCorrect' && s.feedback?.kind === 'confirm';

  return (
    <Screen>
      <TopBar
        onBack={exit}
        title={i18n.t(`level.${level.id}.name` as MessageKey)}
        right={
          <span
            className={styles['progress']}
            dir="ltr"
            aria-label={i18n.t('q.progress', { n: s.index + 1, total: s.plan.length })}
          >
            {s.index + 1}/{s.plan.length}
          </span>
        }
      />
      <div className={styles['dots']} aria-hidden="true">
        {s.plan.map((p, i) => (
          <span
            key={p.id}
            className={`${styles['dot']} ${i < s.index ? styles['dotDone'] : ''} ${i === s.index ? styles['dotNow'] : ''}`}
          />
        ))}
      </div>

      <h2 className={styles['prompt']} aria-live="polite">
        {prompt}
      </h2>
      {q.kind === 'setClock' && (
        <p className={styles['targetTime']}>
          <span className={styles['digitalBig']} dir="ltr">
            {i18n.digital(q.target)}
          </span>
          <span className={styles['words']}>{i18n.words(q.target)}</span>
        </p>
      )}
      {q.kind === 'pickClock' && (
        <p className={styles['targetTime']}>
          <span className={styles['digitalBig']} dir="ltr">
            {i18n.digital(q.target)}
          </span>
          <span className={styles['words']}>{i18n.words(q.target)}</span>
        </p>
      )}

      <div className={styles['stage']}>
        {s.phase === 'demonstrating' || s.phase === 'revealed' ? (
          <div className={styles['demo']}>
            <DemoClock
              key={`${q.id}-${s.phase}`}
              from={childAnswer ?? (q.kind === 'setClock' ? q.start : (target ?? { h: 12, m: 0 }))}
              to={target ?? (q.kind === 'tapPart' ? q.display : { h: 12, m: 0 })}
              label={clockLabel(target ?? { h: 12, m: 0 })}
              reducedMotion={reducedMotion}
              showMinuteRing={ringFor(diagnosis) || ring}
              highlight={q.kind === 'tapPart' ? [q.target] : highlightFor(diagnosis)}
            />
          </div>
        ) : (
          <QuestionBody
            key={q.id}
            s={s}
            g={g}
            ring={ring || (s.phase === 'hint' && ringFor(diagnosis))}
            highlight={s.phase === 'hint' ? highlightFor(diagnosis) : []}
            childAnswer={childAnswer}
            answer={(a) => act({ type: 'answer', answer: a })}
          />
        )}
      </div>

      {s.notice !== null && (
        <p className={styles['notice']} role="alert">
          {i18n.t(s.notice === 'format' ? 'q.notJudged.format' : 'q.notJudged.range')}
        </p>
      )}

      <div className={styles['feedbackRow']}>
        {!subtleHide && showMascotLine && (
          <Mascot mood={mood} intensity={mascot} line={mascotLine} size={96} />
        )}
        {subtleHide && (
          <p className={styles['correct']} role="status">
            ✓ {i18n.t('fb.correct')}
          </p>
        )}
        <div className={styles['actions']}>
          {s.phase === 'hint' && (
            <Button big onClick={() => act({ type: 'retry' })}>
              {i18n.t('fb.retry')}
            </Button>
          )}
          {s.phase === 'demonstrating' && (
            <Button big variant="soft" onClick={() => act({ type: 'demoDone' })}>
              {s.focus && s.feedback === null ? i18n.t('lesson.tryIt') : i18n.t('common.next')}
            </Button>
          )}
          {(s.phase === 'feedbackCorrect' || s.phase === 'revealed') && (
            <Button big onClick={() => act({ type: 'next' })}>
              {i18n.t('common.next')}
            </Button>
          )}
        </div>
      </div>
    </Screen>
  );
}

function promptFor(
  q: SessionState['plan'][number],
  i18n: ReturnType<typeof useApp>['i18n'],
): string {
  switch (q.kind) {
    case 'tapPart':
      if (q.target.kind === 'number') {
        return i18n.t('q.tapPart.number', { n: q.target.n });
      }
      return i18n.t(`q.tapPart.${q.target.kind}.${q.variant}` as MessageKey);
    case 'pickClock':
      return i18n.t('q.pickClock');
    case 'readMC':
      return i18n.t('q.readMC');
    case 'readTyped':
      return i18n.t('q.readTyped');
    default:
      return i18n.t('q.setClock');
  }
}

function feedbackLine(
  f: FeedbackPlan | null,
  phase: SessionState['phase'],
  i18n: ReturnType<typeof useApp>['i18n'],
  band: 'A' | 'B' | 'C',
  target: Time12 | null,
): string | undefined {
  if (phase === 'revealed' && target !== null) {
    return i18n.t('fb.correctAnswerWas', { time: i18n.digital(target) });
  }
  if (f === null) {
    return target === null ? undefined : i18n.t('demo.intro', { time: i18n.digital(target) });
  }
  const vars = target === null ? {} : { hour: target.h, next: nextHour(target.h) };
  switch (f.kind) {
    case 'confirm':
      return i18n.t('fb.correct');
    case 'praise': {
      const key = (i18n.has(f.messageKey) ? f.messageKey : `praise.${f.trigger}`) as MessageKey;
      const skill = f.skill === undefined ? '' : i18n.t(`skill.${f.skill}` as MessageKey);
      return `${i18n.t('fb.correct')} ${i18n.has(key) ? i18n.t(key, { skill }) : ''}`.trim();
    }
    case 'hint':
    case 'demonstrate': {
      const id = f.kind === 'hint' ? f.messageKey : f.scriptId;
      return i18n.t(`${id}.${band}` as MessageKey, vars);
    }
  }
}

function QuestionBody(props: {
  s: SessionState;
  g: Granularity;
  ring: boolean;
  highlight: ClockPart[];
  childAnswer: Time12 | null;
  answer: (
    a: Parameters<typeof sessionReducer>[1] extends infer A
      ? A extends { type: 'answer'; answer: infer X }
        ? X
        : never
      : never,
  ) => void;
}) {
  const { s, answer } = props;
  const { i18n, preset } = useApp();
  const q = currentQuestion(s);
  const [setTime, onSetTime] = useState<Time12 | null>(q.kind === 'setClock' ? q.start : null);
  const [typed, onTyped] = useState('');
  const answering = s.phase === 'answering';
  const label = (t: Time12) => i18n.t('clock.label', { time: i18n.digital(t) });
  switch (q.kind) {
    case 'tapPart':
      return (
        <Clock
          time={q.display}
          label={i18n.t(
            q.target.kind === 'number' ? 'q.tapPart.number' : 'q.readMC',
            q.target.kind === 'number' ? { n: q.target.n } : {},
          )}
          size={320}
          onTapPart={(p) => answering && answer({ kind: 'part', part: p })}
          partLabels={{
            hour: i18n.t('clock.hourHand'),
            minute: i18n.t('clock.minuteHand'),
            number: (n) => String(n),
          }}
          highlight={s.phase === 'hint' ? [{ kind: 'hourHand' }, { kind: 'minuteHand' }] : []}
          disabled={!answering}
        />
      );
    case 'pickClock':
      return (
        <div className={styles['options3']}>
          {q.options.map((o, i) => (
            <button
              key={`${o.h}:${o.m}`}
              type="button"
              className={`${styles['clockOption']} ${s.phase === 'hint' && props.childAnswer !== null && o.h === props.childAnswer.h && o.m === props.childAnswer.m ? styles['chosen'] : ''}`}
              aria-label={i18n.t('q.option', { n: i + 1 })}
              disabled={!answering}
              onClick={() => answer({ kind: 'option', index: i })}
            >
              <Clock
                time={o}
                label={label(o)}
                size={170}
                highlight={
                  s.phase === 'hint' &&
                  props.childAnswer !== null &&
                  o.h === props.childAnswer.h &&
                  o.m === props.childAnswer.m
                    ? props.highlight
                    : []
                }
                showMinuteRing={props.ring}
              />
            </button>
          ))}
        </div>
      );
    case 'readMC':
    case 'readTyped': {
      const shownAnswer = s.phase === 'hint' ? props.childAnswer : null;
      return (
        <div className={styles['readLayout']}>
          <div className={styles['readClock']}>
            <Clock
              time={q.target}
              label={label(q.target)}
              size={300}
              showMinuteRing={props.ring}
              highlight={props.highlight}
            />
          </div>
          {shownAnswer !== null && (
            <div className={styles['yourAnswer']}>
              <span>{i18n.t('fb.yourAnswer')}</span>
              <Clock
                time={shownAnswer}
                label={label(shownAnswer)}
                size={130}
                highlight={props.highlight}
                showMinuteRing={props.ring}
              />
              <span className={styles['digital']} dir="ltr">
                {i18n.digital(shownAnswer)}
              </span>
            </div>
          )}
          {q.kind === 'readMC' ? (
            <div className={styles['options4']} dir="ltr">
              {q.options.map((o, i) => (
                <Button
                  key={`${o.h}:${o.m}`}
                  variant="soft"
                  big
                  disabled={!answering}
                  className={styles['timeOption']}
                  onClick={() => answer({ kind: 'option', index: i })}
                >
                  {`${o.h}:${String(o.m).padStart(2, '0')}`}
                </Button>
              ))}
            </div>
          ) : (
            <Keypad
              value={typed}
              onChange={onTyped}
              disabled={!answering}
              onSubmit={() => answer({ kind: 'typed', text: typed })}
            />
          )}
        </div>
      );
    }
    default: {
      const t = setTime ?? q.start;
      return (
        <div className={styles['setLayout']}>
          <Clock
            time={t}
            label={label(t)}
            valueText={i18n.digital(t)}
            hourLabel={i18n.t('clock.hourHand')}
            minuteLabel={i18n.t('clock.minuteHand')}
            size={340}
            interactive={answering}
            granularity={q.granularity}
            onChange={onSetTime}
            showMinuteRing={props.ring}
            highlight={props.highlight}
            minTargetPx={preset.minTargetPx}
          />
          {q.granularity === 1 && answering && (
            <div className={styles['nudge']} dir="ltr">
              <Button variant="soft" onClick={() => onSetTime(keyStep(t, 'minute', -1, 1))}>
                {i18n.t('clock.minusMinute')}
              </Button>
              <Button variant="soft" onClick={() => onSetTime(keyStep(t, 'minute', 1, 1))}>
                {i18n.t('clock.plusMinute')}
              </Button>
            </div>
          )}
          <Button big disabled={!answering} onClick={() => answer({ kind: 'time', time: t })}>
            {i18n.t('common.check')}
          </Button>
        </div>
      );
    }
  }
}

function ResultView({
  s,
  result,
  onHome,
  onAgain,
}: {
  s: SessionState;
  result: {
    r: ReturnType<typeof sessionResult>;
    applied: ReturnType<typeof applySessionResult>;
    offer: ReturnType<typeof sessionEndOffer>;
  } | null;
  onHome: () => void;
  onAgain: () => void;
}) {
  const { i18n, preset, mascot, navigate, dispatch } = useApp();
  if (result === null) {
    return (
      <Screen>
        <TopBar onBack={onHome} title={i18n.t('result.title')} />
        <Mascot mood="celebrate" intensity={mascot} line={i18n.t('praise.statusUp.A.0')} />
        <div className={styles['center']}>
          <Button big onClick={onHome}>
            {i18n.t('common.home')}
          </Button>
        </div>
      </Screen>
    );
  }
  const { r, applied, offer } = result;
  const stars = r.stars;
  const keepGoing = r.stars > 0 && !r.mastered;
  return (
    <Screen>
      <TopBar onBack={onHome} title={i18n.t('result.title')} />
      <Card className={styles['result']}>
        <Mascot
          mood={stars > 0 ? 'celebrate' : 'talk'}
          intensity={mascot}
          size={110}
          line={applied.badgeAwarded ? i18n.t('praise.levelMastered') : undefined}
        />
        <div className={styles['resultStars']}>
          <Stars n={stars} label={i18n.t('level.stars', { n: stars })} />
          {keepGoing && <p className={styles['small']}>{i18n.t('result.starsThisSession')}</p>}
        </div>
        {preset.showNumericScore && (
          <p className={styles['score']}>
            {i18n.t('result.score', { n: r.firstAttemptCorrect, total: r.total })}
          </p>
        )}
        {applied.badgeAwarded && <p className={styles['badgeLine']}>🏅 {i18n.t('result.badge')}</p>}
        {applied.newlyUnlocked.map((id) => (
          <p key={id} className={styles['unlockLine']}>
            🔓 {i18n.t('result.unlocked', { name: i18n.t(`level.${id}.name` as MessageKey) })}
          </p>
        ))}
        {keepGoing && <p>{i18n.t('result.keepGoing')}</p>}
      </Card>
      {offer !== null && (
        <Card className={styles['offer']}>
          <p>
            {offer.kind === 'game'
              ? i18n.t('result.suggestGame', {
                  game: i18n.t(`game.${offer.gameId}` as MessageKey),
                  skill: i18n.t(`skill.${offer.forSkill}` as MessageKey),
                })
              : i18n.t('result.suggestFocus', {
                  skill: i18n.t(`skill.${offer.skill}` as MessageKey),
                })}
          </p>
          <div className={styles['actions']}>
            <Button
              onClick={() =>
                offer.kind === 'game'
                  ? navigate({ name: offer.gameId })
                  : navigate({ name: 'practice', level: s.level.id, focusSkill: offer.skill })
              }
            >
              {i18n.t(offer.kind === 'game' ? 'result.play' : 'result.focusStart')}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                dispatch({
                  type: 'dismissOffer',
                  key: offer.kind === 'game' ? `game:${offer.gameId}` : 'focus',
                });
                onHome();
              }}
            >
              {i18n.t('result.notNow')}
            </Button>
          </div>
        </Card>
      )}
      <div className={styles['actions']}>
        <Button big variant="soft" onClick={onAgain}>
          {i18n.t('common.again')}
        </Button>
        <Button big onClick={onHome}>
          {i18n.t('common.home')}
        </Button>
      </div>
    </Screen>
  );
}
