// Match It (FR-124): Band A face-up matching; Bands B/C memory. No losing (FR-123).
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  createMatchRound,
  gameTimeSet,
  isPersonalBest,
  matchItReducer,
  type MatchCard,
} from '../../domain/games/games.ts';
import { createRng } from '../../domain/practice/rng.ts';
import { diagnoseTime } from '../../domain/tutor/diagnose.ts';
import { observeTime, updateSkills } from '../../domain/tutor/skills.ts';
import type { TutorState } from '../../domain/types.ts';
import { useApp } from '../app/AppContext.tsx';
import { Clock } from '../clock/Clock.tsx';
import { Button, Screen, SoundToggle, TopBar } from '../components/ui.tsx';
import { Mascot } from '../mascot/Mascot.tsx';
import styles from './screens.module.css';

function MatchItRound({ onAgain }: { onAgain: () => void }) {
  const { services, state, preset, i18n, navigate, dispatch, tutor, mascot } = useApp();
  const { content, sfx } = services;
  const band = preset.band;
  const def = content.games.matchIt.perBand[band];
  const initial = useMemo(
    () =>
      createMatchRound(
        def,
        gameTimeSet(content.levels, state.progress, band, 'matchIt'),
        createRng(services.clock.seed()),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [s, act] = useReducer(matchItReducer, initial);
  const tutorRef = useRef<TutorState>(tutor);
  const observed = useRef(new Set<string>());
  const saved = useRef(false);
  const [prevRecord] = useState(state.games.matchIt);

  useEffect(() => {
    if (s.mismatch.length === 0) {
      return undefined;
    }
    const [a, b] = s.mismatch.map((id) => s.cards.find((c) => c.id === id) as MatchCard);
    if (a !== undefined && b !== undefined) {
      const clock = a.face === 'clock' ? a : b;
      const face = a.face === 'clock' ? b : a;
      if (!observed.current.has(clock.pairId)) {
        observed.current.add(clock.pairId);
        const d = diagnoseTime(clock.time, face.time);
        tutorRef.current = updateSkills(
          tutorRef.current,
          observeTime(clock.time, 'read', face.time, d),
          d,
          content.tutor,
        );
      }
    }
    const timer = setTimeout(() => act({ type: 'clearMismatch' }), def.memory ? 1000 : 700);
    return () => clearTimeout(timer);
  }, [s.mismatch, s.cards, def.memory, content.tutor]);

  const matchedCount = s.matched.length;
  useEffect(() => {
    if (matchedCount === 0) {
      return;
    }
    sfx.play('correct');
    const last = s.cards.find((c) => c.id === s.matched[s.matched.length - 1]);
    if (last !== undefined && !observed.current.has(last.pairId)) {
      observed.current.add(last.pairId);
      tutorRef.current = updateSkills(
        tutorRef.current,
        observeTime(last.time, 'read', null, null),
        null,
        content.tutor,
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchedCount]);

  useEffect(() => {
    if (s.phase === 'finished' && !saved.current) {
      saved.current = true;
      sfx.play('sticker');
      const t = tutorRef.current;
      dispatch({
        type: 'gameFinished',
        game: 'matchIt',
        score: s.firstTryPairs,
        outOf: def.pairs,
        tutor: {
          skills: t.skills,
          mistakeTotals: t.mistakeTotals,
          ...(t.suggestion ? { suggestion: t.suggestion } : {}),
        },
      });
    }
  }, [s.phase, s.firstTryPairs, def.pairs, dispatch, sfx]);

  const again = onAgain;

  if (s.phase === 'finished') {
    const best = isPersonalBest(prevRecord, s.firstTryPairs, def.pairs);
    return (
      <Screen>
        <TopBar onBack={() => navigate({ name: 'games' })} title={i18n.t('game.matchIt')} />
        <Mascot mood="celebrate" intensity={mascot} line={i18n.t('game.sticker')} />
        <p className={styles['stickerBig']} aria-hidden="true">
          ⭐
        </p>
        {preset.showNumericScore && (
          <p className={styles['score']}>
            {i18n.t('game.score', { n: s.firstTryPairs, total: def.pairs })}
          </p>
        )}
        {best && <p className={styles['badgeLine']}>{i18n.t('praise.personalBest')}</p>}
        <div className={styles['actions']}>
          <Button big onClick={again}>
            {i18n.t('common.again')}
          </Button>
          <Button big variant="soft" onClick={() => navigate({ name: 'games' })}>
            {i18n.t('common.done')}
          </Button>
        </div>
      </Screen>
    );
  }

  return (
    <Screen wide>
      <TopBar
        onBack={() => navigate({ name: 'games' })}
        title={i18n.t('game.matchIt')}
        right={<SoundToggle />}
      />
      <h2 className={styles['prompt']}>{i18n.t('game.matchIt.prompt')}</h2>
      <div
        className={styles['matchGrid']}
        data-cards={s.cards.length}
        style={{ gridTemplateColumns: `repeat(${s.cards.length <= 6 ? 3 : 4}, minmax(0, 170px))` }}
      >
        {s.cards.map((c) => {
          const matched = s.matched.includes(c.id);
          const selected = s.selected.includes(c.id);
          const wrong = s.mismatch.includes(c.id);
          const faceUp = !def.memory || matched || selected;
          return (
            <button
              key={c.id}
              type="button"
              data-card={c.id}
              data-pair={c.pairId}
              className={`${styles['matchCard']} ${faceUp ? styles['faceUp'] : styles['faceDown']} ${matched ? styles['matched'] : ''} ${selected ? styles['selected'] : ''} ${wrong ? styles['wiggle'] : ''}`}
              aria-pressed={selected}
              aria-label={
                faceUp
                  ? c.face === 'clock'
                    ? i18n.t('clock.label', { time: i18n.digital(c.time) })
                    : c.face === 'digital'
                      ? i18n.digital(c.time)
                      : i18n.words(c.time)
                  : i18n.t('game.card.hidden')
              }
              disabled={matched}
              onClick={() => {
                sfx.play('tap');
                act({ type: 'select', cardId: c.id });
              }}
            >
              {faceUp ? (
                c.face === 'clock' ? (
                  <Clock time={c.time} label={i18n.digital(c.time)} size={120} />
                ) : c.face === 'digital' ? (
                  <span className={styles['digitalBig']} dir="ltr">
                    {i18n.digital(c.time)}
                  </span>
                ) : (
                  <span className={styles['words']}>{i18n.words(c.time)}</span>
                )
              ) : (
                <span className={styles['cardBack']} aria-hidden="true">
                  ?
                </span>
              )}
            </button>
          );
        })}
      </div>
    </Screen>
  );
}

export function MatchItScreen() {
  const [round, setRound] = useState(0);
  return <MatchItRound key={round} onAgain={() => setRound((r) => r + 1)} />;
}
