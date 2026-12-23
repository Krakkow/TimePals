// A Band C challenge round: ten questions, one try each, a timer, points, streaks and a result.
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  currentChallenge,
  lastAnswer,
  roundReducer,
  roundSummary,
  startRound,
  type RoundState,
} from '../../application/challenge/round.ts';
import {
  applyRound,
  CLEAR_SHARE,
  expected,
  explain,
  inputMode,
  PLAIN_FACE,
  storyEnd,
  timeLimit,
  toTime12,
  type ChallengeAnswer,
  type ChallengeQuestion,
  type StageId,
} from '../../domain/challenge/index.ts';
import { keyStep } from '../../domain/time/drag.ts';
import type { Time12 } from '../../domain/types.ts';
import type { MessageKey } from '../../i18n/messages/en.ts';
import {
  answerText,
  duration,
  period,
  stepText,
  time12WithPeriod,
  time24,
} from '../challenge/format.ts';
import { useApp } from '../app/AppContext.tsx';
import { Clock } from '../clock/Clock.tsx';
import { Button, Card, Keypad, Screen, TopBar } from '../components/ui.tsx';
import styles from './screens.module.css';

type Translator = ReturnType<typeof useApp>['i18n'];

/** The question text (and the time shown in it). */
function promptOf(q: ChallengeQuestion, i18n: Translator): string {
  switch (q.kind) {
    case 'tap':
      return q.cue === 'number'
        ? i18n.t('cx.q.tapNumber', { n: q.n })
        : i18n.t('cx.q.tapMinutes', { min: String((q.n % 12) * 5).padStart(2, '0') });
    case 'read':
      if (q.face.mirror) {
        return i18n.t('cx.q.readMirror');
      }
      return i18n.t(q.face.rotation === 0 ? 'cx.q.read' : 'cx.q.readRotated');
    case 'set':
      return i18n.t('cx.q.set');
    case 'read24':
      return i18n.t('cx.q.read24', { period: period(i18n, q.dayMinute) });
    case 'to24':
      return i18n.t('cx.q.to24', { time: time12WithPeriod(i18n, q.dayMinute) });
    case 'from24':
      return i18n.t('cx.q.from24', { time: time24(i18n, q.dayMinute) });
    case 'shift':
      return i18n.t(q.delta < 0 ? 'cx.q.shiftSub' : 'cx.q.shiftAdd', {
        dur: duration(i18n, Math.abs(q.delta)),
        time: time24(i18n, q.start),
      });
    case 'elapsed':
      return i18n.t('cx.q.elapsed', { from: time24(i18n, q.start), to: time24(i18n, q.end) });
    case 'story':
      return i18n.t(`cx.story.${q.story}` as MessageKey, {
        start: time24(i18n, q.start),
        end: time24(i18n, storyEnd(q)),
        dur: duration(i18n, q.duration),
      });
    case 'angle':
      return q.showClock
        ? i18n.t('cx.q.angleClock')
        : i18n.t('cx.q.angle', { time: i18n.digital(q.time) });
    case 'turn':
      return i18n.t(q.hand === 'minute' ? 'cx.q.turnMinute' : 'cx.q.turnHour', { n: q.minutes });
  }
}

/** The clock shown with a question, if any. */
function clockOf(q: ChallengeQuestion): { time: Time12; face: typeof PLAIN_FACE } | null {
  switch (q.kind) {
    case 'read':
      return { time: q.time, face: q.face };
    case 'read24':
      return { time: toTime12(q.dayMinute), face: PLAIN_FACE };
    case 'angle':
      return q.showClock ? { time: q.time, face: PLAIN_FACE } : null;
    default:
      return null;
  }
}

const HINTS = {
  type12: 'cx.hint.type12',
  type24: 'cx.hint.type24',
  typeDuration: 'cx.hint.duration',
  typeDegrees: 'cx.hint.degrees',
} as const;

/**
 * The countdown bar. Mounted with key = question id, so each question starts a fresh timer.
 * It stops (and freezes) once the question is answered, and calls onTimeout once at zero.
 */
function Countdown({
  limit,
  active,
  onTimeout,
}: {
  limit: number;
  active: boolean;
  onTimeout: () => void;
}) {
  const { i18n } = useApp();
  const [deadline] = useState(() => Date.now() + limit * 1000);
  const [left, setLeft] = useState(limit);
  const timeout = useRef(onTimeout);
  useEffect(() => {
    timeout.current = onTimeout;
  });
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    let fired = false;
    const id = window.setInterval(() => {
      const l = Math.max(0, (deadline - Date.now()) / 1000);
      setLeft(l);
      if (l <= 0 && !fired) {
        fired = true;
        timeout.current();
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [active, deadline]);
  return (
    <div
      className={`${styles['cxTimer']} ${left <= limit / 4 ? styles['cxTimerLow'] : ''}`}
      role="timer"
      aria-label={i18n.t('cx.timeLeft', { n: Math.ceil(left) })}
    >
      <span className={styles['cxTimerFill']} style={{ transform: `scaleX(${left / limit})` }} />
    </div>
  );
}

export function ChallengeScreen({ stage }: { stage: StageId }) {
  const { services, state, i18n, navigate, dispatch } = useApp();
  const { sfx } = services;
  const [s, act] = useReducer(roundReducer, null, () =>
    startRound(stage, services.clock.seed(), state.challenge.timer),
  );
  const q = currentChallenge(s);
  const limit = timeLimit(q);
  const answering = s.phase === 'answering';
  // When the current question appeared, for the speed bonus (read in event handlers only).
  const shownAt = useRef(0);
  useEffect(() => {
    shownAt.current = Date.now();
  }, [q.id]);
  const send = (answer: ChallengeAnswer) =>
    act({
      type: 'answer',
      answer,
      secondsLeft: s.timer ? Math.max(0, limit - (Date.now() - shownAt.current) / 1000) : null,
    });

  const last = lastAnswer(s);
  useEffect(() => {
    if (s.phase === 'feedback' && last !== null) {
      sfx.play(last.correct ? 'correct' : 'tryAgainGentle');
    }
  }, [s.phase, last, sfx]);

  // The outcome is computed once, from the progress as it was before this round.
  const outcome = useMemo(
    () => (s.phase === 'finished' ? applyRound(state.challenge, stage, roundSummary(s)) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.phase],
  );
  const saved = useRef(false);
  useEffect(() => {
    if (outcome !== null && !saved.current) {
      saved.current = true;
      dispatch({ type: 'challengeFinished', stage, summary: roundSummary(s) });
      sfx.play('celebrate');
    }
  }, [outcome, dispatch, stage, s, sfx]);

  const exit = () => navigate({ name: 'home' });
  const stageName = i18n.t(`cx.stage.${stage}` as MessageKey);

  if (s.phase === 'finished' && outcome !== null) {
    return (
      <RoundResult
        s={s}
        outcome={outcome}
        onHome={exit}
        onAgain={() => navigate({ name: 'challenge', stage, again: Date.now() })}
      />
    );
  }

  const clock = clockOf(q);
  const mode = inputMode(q);
  return (
    <Screen>
      <TopBar
        onBack={exit}
        title={stageName}
        right={
          <span className={styles['progress']} dir="ltr">
            {s.index + 1}/{s.questions.length}
          </span>
        }
      />
      <div className={styles['cxHud']}>
        <span className={styles['cxScore']}>{i18n.t('cx.score', { n: s.score })}</span>
        <span className={`${styles['cxStreak']} ${s.streak >= 3 ? styles['cxHot'] : ''}`}>
          {s.streak >= 3 ? '🔥 ' : ''}
          {i18n.t('cx.streak', { n: s.streak })}
        </span>
      </div>
      {s.timer && (
        <Countdown
          key={q.id}
          limit={limit}
          active={answering}
          onTimeout={() => act({ type: 'answer', answer: { kind: 'timeout' }, secondsLeft: 0 })}
        />
      )}

      <h2 className={styles['prompt']} aria-live="polite">
        {promptOf(q, i18n)}
      </h2>
      {q.kind === 'set' && (
        <p className={styles['targetTime']}>
          {q.prompt === 'digital' ? (
            <span className={styles['digitalBig']} dir="ltr">
              {i18n.digital(q.target)}
            </span>
          ) : (
            <span className={styles['wordsBig']}>{i18n.words(q.target)}</span>
          )}
        </p>
      )}

      <div className={styles['stage']}>
        {clock !== null && (
          <div className={styles['readClock']}>
            <Clock time={clock.time} face={clock.face} label={i18n.t('cx.q.read')} size={280} />
          </div>
        )}
        <AnswerInput key={q.id} q={q} mode={mode} disabled={!answering} onAnswer={send} />
      </div>

      {s.notice && (
        <p className={styles['notice']} role="alert">
          {i18n.t('cx.notice')}
        </p>
      )}

      {s.phase === 'feedback' && last !== null && (
        <Feedback q={q} record={last} onNext={() => act({ type: 'next' })} />
      )}
    </Screen>
  );
}

function AnswerInput({
  q,
  mode,
  disabled,
  onAnswer,
}: {
  q: ChallengeQuestion;
  mode: ReturnType<typeof inputMode>;
  disabled: boolean;
  onAnswer: (a: ChallengeAnswer) => void;
}) {
  const { i18n, preset } = useApp();
  const [typed, setTyped] = useState('');
  const start = q.kind === 'set' || q.kind === 'from24' ? q.start : { h: 12, m: 0 };
  const [t, setT] = useState<Time12>(start as Time12);
  const [pm, setPm] = useState<boolean | null>(null);

  if (mode === 'tap' && q.kind === 'tap') {
    return (
      <Clock
        time={{ h: 12, m: 0 }}
        hideHands
        face={q.face}
        label={promptOf(q, i18n)}
        size={320}
        disabled={disabled}
        onTapPart={(p) => {
          if (!disabled && p.kind === 'number') {
            onAnswer({ kind: 'tap', n: p.n });
          }
        }}
        partLabels={{ hour: '', minute: '', number: (n) => String(n) }}
      />
    );
  }
  if (mode === 'set' || mode === 'setPm') {
    return (
      <div className={styles['setLayout']}>
        <Clock
          time={t}
          label={i18n.t('clock.label', { time: i18n.digital(t) })}
          valueText={i18n.digital(t)}
          hourLabel={i18n.t('clock.hourHand')}
          minuteLabel={i18n.t('clock.minuteHand')}
          size={320}
          interactive={!disabled}
          granularity={1}
          onChange={setT}
          minTargetPx={preset.minTargetPx}
        />
        {!disabled && (
          <div className={styles['nudge']} dir="ltr">
            <Button variant="soft" onClick={() => setT(keyStep(t, 'minute', -1, 1))}>
              {i18n.t('clock.minusMinute')}
            </Button>
            <Button variant="soft" onClick={() => setT(keyStep(t, 'minute', 1, 1))}>
              {i18n.t('clock.plusMinute')}
            </Button>
          </div>
        )}
        {mode === 'setPm' && (
          <div className={styles['nudge']} role="group" aria-label="AM / PM">
            {([false, true] as const).map((v) => (
              <Button
                key={String(v)}
                variant={pm === v ? 'secondary' : 'soft'}
                aria-pressed={pm === v}
                disabled={disabled}
                onClick={() => setPm(v)}
              >
                {i18n.t(v ? 'cx.ampm.pm' : 'cx.ampm.am')}
              </Button>
            ))}
          </div>
        )}
        <Button
          big
          disabled={disabled || (mode === 'setPm' && pm === null)}
          onClick={() => onAnswer({ kind: 'set', time: t, pm: mode === 'setPm' ? pm : null })}
        >
          {i18n.t('common.check')}
        </Button>
      </div>
    );
  }
  return (
    <div className={styles['cxType']}>
      <p className={styles['small']}>{i18n.t(HINTS[mode as keyof typeof HINTS])}</p>
      <Keypad
        value={typed}
        onChange={setTyped}
        disabled={disabled}
        symbol={mode === 'typeDegrees' ? '.' : ':'}
        onSubmit={() => onAnswer({ kind: 'text', text: typed })}
      />
    </div>
  );
}

function Feedback({
  q,
  record,
  onNext,
}: {
  q: ChallengeQuestion;
  record: NonNullable<ReturnType<typeof lastAnswer>>;
  onNext: () => void;
}) {
  const { i18n } = useApp();
  const steps = explain(q);
  const { points } = record;
  return (
    <Card
      className={`${styles['cxFeedback']} ${record.correct ? styles['cxGood'] : styles['cxMiss']}`}
    >
      <p role="status" className={styles['cxVerdict']}>
        {record.correct ? (
          <>
            ✓ {i18n.t('cx.fb.correct')}{' '}
            <strong dir="ltr">{i18n.t('cx.fb.points', { n: points.total })}</strong>
            {points.speed > 0 && (
              <span className={styles['cxBonus']}>
                {i18n.t('cx.fb.speed', { n: points.speed })}
              </span>
            )}
            {points.streak > 0 && (
              <span className={styles['cxBonus']}>
                {i18n.t('cx.fb.streak', { n: points.streak })}
              </span>
            )}
          </>
        ) : (
          <>
            {i18n.t(record.timedOut ? 'cx.fb.timeout' : 'cx.fb.miss')}{' '}
            {i18n.t('cx.fb.answer', { answer: answerText(i18n, q, expected(q)) })}
          </>
        )}
      </p>
      {!record.correct && steps.length > 0 && (
        <>
          <h3 className={styles['cxHow']}>{i18n.t('cx.fb.how')}</h3>
          <ul className={styles['cxSteps']}>
            {steps.map((st, i) => (
              <li key={`${st.key}-${i}`}>{stepText(i18n, st)}</li>
            ))}
          </ul>
        </>
      )}
      <div className={styles['actions']}>
        {/* eslint-disable-next-line jsx-a11y/no-autofocus -- one-tap flow; focus moves to the only action */}
        <Button big autoFocus onClick={onNext}>
          {i18n.t('common.next')}
        </Button>
      </div>
    </Card>
  );
}

function RoundResult({
  s,
  outcome,
  onHome,
  onAgain,
}: {
  s: RoundState;
  outcome: ReturnType<typeof applyRound>;
  onHome: () => void;
  onAgain: () => void;
}) {
  const { i18n } = useApp();
  const sum = roundSummary(s);
  const best = outcome.progress.stages[s.stage]?.best ?? sum.score;
  return (
    <Screen>
      <TopBar onBack={onHome} title={i18n.t('cx.result.title')} />
      <Card className={styles['result']}>
        <p className={styles['small']}>{i18n.t('cx.result.score')}</p>
        <p className={styles['cxFinal']} dir="ltr">
          {sum.score}
        </p>
        {outcome.newBest && <p className={styles['badgeLine']}>🏆 {i18n.t('cx.result.newBest')}</p>}
        <p className={styles['score']}>
          {i18n.t('cx.result.correct', { n: sum.correct, total: sum.total })}
        </p>
        <p>{i18n.t('cx.result.bestStreak', { n: s.bestStreak })}</p>
        {!outcome.newBest && <p>{i18n.t('cx.result.best', { n: best })}</p>}
        <p dir="ltr">{i18n.t('cx.result.xp', { n: sum.score })}</p>
        {outcome.cleared ? (
          <p className={styles['unlockLine']}>✓ {i18n.t('cx.result.cleared')}</p>
        ) : (
          <p>{i18n.t('cx.result.notCleared', { n: Math.ceil(CLEAR_SHARE * sum.total) })}</p>
        )}
        {outcome.newlyUnlocked.map((id) => (
          <p key={id} className={styles['unlockLine']}>
            🔓 {i18n.t('cx.result.unlocked', { stage: i18n.t(`cx.stage.${id}` as MessageKey) })}
          </p>
        ))}
        {outcome.rankUp !== null && (
          <p className={styles['badgeLine']}>
            ⭐{' '}
            {i18n.t('cx.result.rankUp', {
              rank: i18n.t(`cx.rank.${outcome.rankUp}` as MessageKey),
            })}
          </p>
        )}
      </Card>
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
