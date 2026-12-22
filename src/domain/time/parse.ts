// Typed answers (API_SPEC 2.8, BR-10).
import type { Time12 } from '../types.ts';
import { time } from './time.ts';

export type ParseResult = { ok: true; time: Time12 } | { ok: false; reason: 'format' | 'range' };

export function parseTyped12h(input: string): ParseResult {
  const s = input.replace(/\s+/gu, '');
  const match = /^(\d{1,2}):(\d{2})$/u.exec(s);
  if (match === null) {
    return { ok: false, reason: 'format' };
  }
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 12 || m > 59) {
    return { ok: false, reason: 'range' };
  }
  return { ok: true, time: time(h === 0 ? 12 : h, m) };
}
