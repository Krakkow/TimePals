// Test-side time helpers for the reference models (TASK-050, TASK-051).
//
// Independent of src/domain on purpose: nothing here may be imported by production code,
// and nothing here imports production code (TEST_STRATEGY §6.1, "independent reference").

export interface TimeHM {
  readonly h: number;
  readonly m: number;
}

/** Programmer-error guard, mirroring the API_SPEC conventions: `{ h: 0, m: 0 }` is a RangeError. */
export function assertValidTime(h: number, m: number): void {
  if (!Number.isInteger(h) || h < 1 || h > 12) {
    throw new RangeError(`hour must be an integer in 1..12, got ${h}`);
  }
  if (!Number.isInteger(m) || m < 0 || m > 59) {
    throw new RangeError(`minute must be an integer in 0..59, got ${m}`);
  }
}

/** The hour after h on the dial: 12 wraps to 1 (BR-4, PRD §11.1 "h+1 wraps 12 to 1"). */
export function nextHour(h: number): number {
  return h === 12 ? 1 : h + 1;
}

/** "H:MM", the key used by the golden tables and the golden TSV files. */
export function formatTime(h: number, m: number): string {
  return `${h}:${String(m).padStart(2, '0')}`;
}

/** All 720 times in the API_SPEC 2.1 order: 1:00, 1:01 ... 12:59. */
export function allTimes(): TimeHM[] {
  const times: TimeHM[] = [];
  for (let h = 1; h <= 12; h += 1) {
    for (let m = 0; m < 60; m += 1) {
      times.push({ h, m });
    }
  }
  return times;
}

/** Inputs that are programmer errors for any phrase function (EDGE-05 is a parser concern). */
export const INVALID_TIMES: readonly TimeHM[] = [
  { h: 0, m: 0 },
  { h: 13, m: 0 },
  { h: -1, m: 0 },
  { h: 12, m: 60 },
  { h: 3, m: -1 },
  { h: 3.5, m: 0 },
  { h: 3, m: 7.5 },
  { h: Number.NaN, m: 0 },
];
