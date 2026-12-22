// Demonstration clock (FR-144, AC-173): animates from the child's answer to the target, ≤ 3 s,
// skippable; reduced motion shows the end frame immediately.
import { useEffect, useRef, useState } from 'react';
import { fromMinutesOfCycle, toMinutesOfCycle } from '../../domain/time/time.ts';
import type { ClockPart, Time12 } from '../../domain/types.ts';
import { Clock } from './Clock.tsx';

export function DemoClock(props: {
  from: Time12;
  to: Time12;
  label: string;
  size?: number;
  reducedMotion: boolean;
  showMinuteRing?: boolean;
  highlight?: readonly ClockPart[];
  onDone?: () => void;
}) {
  const { from, to, reducedMotion, onDone } = props;
  const [t, setT] = useState<Time12>(reducedMotion ? to : from);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);
  useEffect(() => {
    if (reducedMotion) {
      done.current?.();
      return undefined;
    }
    const a = toMinutesOfCycle(from);
    let delta = (toMinutesOfCycle(to) - a + 720) % 720;
    if (delta > 360) {
      delta -= 720;
    }
    const duration = Math.min(3000, 700 + Math.abs(delta) * 12);
    let start = 0;
    let raf = 0;
    const tick = (now: number) => {
      start ||= now;
      const k = Math.min(1, (now - start) / duration);
      const ease = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      setT(fromMinutesOfCycle(Math.round(a + delta * ease)));
      if (k < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        done.current?.();
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [from, to, reducedMotion]);
  return (
    <Clock
      time={t}
      label={props.label}
      size={props.size ?? 260}
      ghost={to}
      showMinuteRing={props.showMinuteRing ?? false}
      highlight={props.highlight ?? []}
    />
  );
}
