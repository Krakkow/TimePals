import type { Time12 } from '../types.ts';
import { time } from './time.ts';

/** Programmer-error guard: throws RangeError for anything that is not a valid Time12. */
export function assertTime(t: { readonly h: number; readonly m: number }): asserts t is Time12 {
  time(t.h, t.m);
}
