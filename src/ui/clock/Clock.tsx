// The analog clock (FR-001 to FR-008, FR-095). Never mirrored in RTL. Pointer drags sample every
// coalesced event (API_SPEC 2.4 calling rule); only the redraw is frame-limited by React.
import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  pickHand,
  pointToAngle,
  timeToAngles,
  type ClockGeometry,
  type Point,
} from '../../domain/time/angles.ts';
import {
  angleToMinute,
  applyMinuteDrag,
  keyStep,
  releaseHourHand,
  snapTime,
} from '../../domain/time/drag.ts';
import type { ClockPart, Granularity, Hand, Hour12, Time12 } from '../../domain/types.ts';
import styles from './Clock.module.css';

const C = 100;
const GEOM: ClockGeometry = { center: { x: C, y: C }, hourLength: 46, minuteLength: 72 };
const NUMBERS: Hour12[] = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

/** Face variants of the Band C challenge track. Static clocks only. */
export interface ClockFace {
  /** arabic 1–12, roman I–XII, ticks (no numerals), bare (only 12/3/6/9 marks). */
  style: 'arabic' | 'roman' | 'ticks' | 'bare';
  /** Drawn as seen in a mirror. */
  mirror: boolean;
  /** The whole face turned clockwise, in degrees. */
  rotation: 0 | 90 | 180 | 270;
}

export interface ClockProps {
  time: Time12;
  /** Accessible name of the clock (already translated). */
  label: string;
  hourLabel?: string;
  minuteLabel?: string;
  valueText?: string;
  size?: number;
  interactive?: boolean;
  granularity?: Granularity;
  onChange?: (t: Time12) => void;
  highlight?: readonly ClockPart[];
  ghost?: Time12 | null;
  showMinuteRing?: boolean;
  /** Tap-the-part mode (L0): hands and numbers become buttons. */
  onTapPart?: (p: ClockPart) => void;
  partLabels?: { hour: string; minute: string; number: (n: number) => string };
  minTargetPx?: number;
  disabled?: boolean;
  face?: ClockFace;
  /** Draw only the face (no hands): the tap-a-position drill. */
  hideHands?: boolean;
}

function polar(angle: number, r: number): Point {
  const rad = (angle * Math.PI) / 180;
  return { x: C + r * Math.sin(rad), y: C - r * Math.cos(rad) };
}

function isHighlighted(
  list: readonly ClockPart[] | undefined,
  kind: ClockPart['kind'],
  n?: number,
): boolean {
  return (list ?? []).some((p) => p.kind === kind && (p.kind !== 'number' || p.n === n));
}

export function Clock(props: ClockProps) {
  const {
    time,
    label,
    size = 280,
    interactive = false,
    granularity = 5,
    onChange,
    highlight,
    ghost = null,
    showMinuteRing = false,
    onTapPart,
    partLabels,
    minTargetPx = 48,
    disabled = false,
    face,
  } = props;
  const style = face?.style ?? 'arabic';
  const faceTransform = [
    face?.mirror === true ? `translate(${2 * C} 0) scale(-1 1)` : '',
    face !== undefined && face.rotation !== 0 ? `rotate(${face.rotation} ${C} ${C})` : '',
  ]
    .filter((x) => x !== '')
    .join(' ');
  const svgRef = useRef<SVGSVGElement | null>(null);
  const drag = useRef<{ id: number; hand: Hand; t: Time12 } | null>(null);
  const lastGrab = useRef<{ hand: Hand; point: Point } | null>(null);
  const [live, setLive] = useState<Time12 | null>(null);
  const [active, setActive] = useState<Hand | null>(null);
  const shown = interactive && live !== null ? live : time;
  const angles = timeToAngles(shown);

  const toSvg = useCallback((clientX: number, clientY: number): Point | null => {
    const svg = svgRef.current;
    if (svg === null) {
      return null;
    }
    const r = svg.getBoundingClientRect();
    if (r.width === 0) {
      return null;
    }
    return { x: ((clientX - r.left) / r.width) * 200, y: ((clientY - r.top) / r.height) * 200 };
  }, []);

  const unitsPerPx = (): number => {
    const r = svgRef.current?.getBoundingClientRect();
    return r === undefined || r.width === 0 ? 1 : 200 / r.width;
  };

  const step = useCallback((state: { hand: Hand; t: Time12 }, p: Point): Time12 => {
    const angle = pointToAngle(GEOM.center, p);
    if (angle === null) {
      return state.t;
    }
    if (state.hand === 'minute') {
      return applyMinuteDrag(state.t, angleToMinute(angle));
    }
    return { h: releaseHourHand(angle, state.t.m), m: state.t.m };
  }, []);

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (!interactive || disabled || drag.current !== null) {
      return;
    }
    const p = toSvg(e.clientX, e.clientY);
    if (p === null) {
      return;
    }
    const tolerance = Math.max(10, (minTargetPx / 2) * unitsPerPx());
    const hand = pickHand(p, time, GEOM, tolerance, lastGrab.current ?? undefined);
    if (hand === null) {
      return;
    }
    e.preventDefault();
    lastGrab.current = { hand, point: p };
    drag.current = { id: e.pointerId, hand, t: time };
    setActive(hand);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // jsdom and some browsers refuse capture for synthetic events.
    }
  };

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (d === null || e.pointerId !== d.id) {
      return;
    }
    const native = e.nativeEvent as globalThis.PointerEvent;
    const samples =
      typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
    const list = samples.length > 0 ? samples : [native];
    let t = d.t;
    for (const s of list) {
      const p = toSvg(s.clientX, s.clientY);
      if (p !== null) {
        t = step({ hand: d.hand, t }, p);
      }
    }
    d.t = t;
    setLive(t);
  };

  const finish = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (d === null || e.pointerId !== d.id) {
      return;
    }
    const p = toSvg(e.clientX, e.clientY);
    const t = p === null ? d.t : step(d, p);
    drag.current = null;
    setLive(null);
    setActive(null);
    const result = d.hand === 'minute' ? snapTime(t, granularity) : t;
    onChange?.(result);
  };

  const onKey = (hand: Hand) => (e: KeyboardEvent<SVGGElement>) => {
    if (!interactive || disabled) {
      return;
    }
    let dir: 1 | -1 | 0 = 0;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      dir = 1;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      dir = -1;
    }
    if (dir !== 0) {
      e.preventDefault();
      onChange?.(keyStep(time, hand, dir, granularity));
    }
  };

  const hourTip = polar(angles.hour, GEOM.hourLength);
  const minuteTip = polar(angles.minute, GEOM.minuteLength);
  const ghostAngles = ghost === null ? null : timeToAngles(ghost);
  const tapMode = onTapPart !== undefined;
  const hl = (kind: ClockPart['kind']) => isHighlighted(highlight, kind);

  const handProps = (hand: Hand) => {
    const name = hand === 'hour' ? props.hourLabel : props.minuteLabel;
    if (tapMode) {
      return {
        role: 'button',
        tabIndex: disabled ? -1 : 0,
        'aria-label': hand === 'hour' ? partLabels?.hour : partLabels?.minute,
        onClick: () =>
          !disabled && onTapPart({ kind: hand === 'hour' ? 'hourHand' : 'minuteHand' }),
        onKeyDown: (e: KeyboardEvent<SVGGElement>) => {
          if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onTapPart({ kind: hand === 'hour' ? 'hourHand' : 'minuteHand' });
          }
        },
      } as const;
    }
    if (!interactive) {
      return {};
    }
    return {
      role: 'slider',
      tabIndex: disabled ? -1 : 0,
      'aria-label': name,
      'aria-valuetext': props.valueText,
      'aria-valuemin': hand === 'hour' ? 1 : 0,
      'aria-valuemax': hand === 'hour' ? 12 : 59,
      'aria-valuenow': hand === 'hour' ? shown.h : shown.m,
      onKeyDown: onKey(hand),
    } as const;
  };

  return (
    <svg
      ref={svgRef}
      className={`${styles['clock']} ${interactive ? styles['interactive'] : ''}`}
      viewBox="0 0 200 200"
      width={size}
      height={size}
      role="group"
      aria-label={label}
      style={{ direction: 'ltr' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
      data-time={`${shown.h}:${String(shown.m).padStart(2, '0')}`}
    >
      <g transform={faceTransform === '' ? undefined : faceTransform} data-face={style}>
        <circle className={styles['rim']} cx={C} cy={C} r={97} />
        <circle className={styles['face']} cx={C} cy={C} r={92} />
        {Array.from({ length: 60 }, (_, i) => {
          const big = i % 5 === 0;
          if (style === 'bare' && i % 15 !== 0) {
            return null;
          }
          const strong = style === 'bare' || (style === 'ticks' && big);
          const a = polar(i * 6, strong ? 76 : big ? 80 : 85);
          const b = polar(i * 6, 90);
          return (
            <line
              key={i}
              className={strong ? styles['tickHour'] : big ? styles['tickBig'] : styles['tick']}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
            />
          );
        })}
        {showMinuteRing &&
          Array.from({ length: 12 }, (_, i) => {
            const p = polar(i * 30, 74);
            return (
              <text key={i} className={styles['ring']} x={p.x} y={p.y} aria-hidden="true">
                {String(i * 5).padStart(2, '0')}
              </text>
            );
          })}
        {NUMBERS.map((n) => {
          const p = polar((n % 12) * 30, showMinuteRing ? 58 : 66);
          const on = isHighlighted(highlight, 'number', n);
          const numeral = style === 'roman' ? ROMAN[n] : style === 'arabic' ? String(n) : null;
          const text =
            numeral === null ? null : (
              <text
                className={`${styles['number']} ${style === 'roman' ? styles['roman'] : ''} ${on ? styles['numberOn'] : ''}`}
                x={p.x}
                y={p.y}
              >
                {numeral}
              </text>
            );
          if (!tapMode) {
            return (
              <g key={n} aria-hidden="true">
                {text}
              </g>
            );
          }
          return (
            <g
              key={n}
              role="button"
              tabIndex={disabled ? -1 : 0}
              aria-label={partLabels?.number(n)}
              className={styles['tapTarget']}
              onClick={() => !disabled && onTapPart({ kind: 'number', n })}
              onKeyDown={(e) => {
                if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  onTapPart({ kind: 'number', n });
                }
              }}
            >
              <circle cx={p.x} cy={p.y} r={13} className={styles['hit']} />
              {text}
            </g>
          );
        })}
        {ghostAngles !== null && (
          <g className={styles['ghost']} aria-hidden="true">
            <line
              x1={C}
              y1={C}
              {...pt('x2', 'y2', polar(ghostAngles.hour, GEOM.hourLength))}
              className={styles['hourHand']}
            />
            <line
              x1={C}
              y1={C}
              {...pt('x2', 'y2', polar(ghostAngles.minute, GEOM.minuteLength))}
              className={styles['minuteHand']}
            />
          </g>
        )}
        {props.hideHands !== true && (
          <>
            <g
              {...handProps('hour')}
              className={`${styles['hand']} ${hl('hourHand') ? styles['handOn'] : ''} ${active === 'hour' ? styles['dragging'] : ''}`}
              data-hand="hour"
            >
              <line
                x1={C}
                y1={C}
                x2={hourTip.x}
                y2={hourTip.y}
                className={styles['hit']}
                strokeWidth={tapMode ? 26 : 18}
              />
              <line x1={C} y1={C} x2={hourTip.x} y2={hourTip.y} className={styles['hourHand']} />
              <circle cx={hourTip.x} cy={hourTip.y} r={3} className={styles['hourKnob']} />
            </g>
            <g
              {...handProps('minute')}
              className={`${styles['hand']} ${hl('minuteHand') ? styles['handOn'] : ''} ${active === 'minute' ? styles['dragging'] : ''}`}
              data-hand="minute"
            >
              <line
                x1={C}
                y1={C}
                x2={minuteTip.x}
                y2={minuteTip.y}
                className={styles['hit']}
                strokeWidth={tapMode ? 22 : 16}
              />
              <line
                x1={C}
                y1={C}
                x2={minuteTip.x}
                y2={minuteTip.y}
                className={styles['minuteHand']}
              />
              {interactive && (
                <circle cx={minuteTip.x} cy={minuteTip.y} r={5} className={styles['minuteKnob']} />
              )}
            </g>
          </>
        )}
        <circle cx={C} cy={C} r={5} className={styles['pin']} />
      </g>
    </svg>
  );
}

function pt(xk: 'x2', yk: 'y2', p: Point) {
  return { [xk]: p.x, [yk]: p.y } as { x2: number; y2: number };
}
