// Locale helpers (API_SPEC 2.13; UD-14).
import type { Lang } from '../types.ts';

export function detectLanguage(browserLanguages: readonly string[]): Lang {
  return browserLanguages.some((tag) => /^(he|iw)(?:[-_]|$)/iu.test(tag)) ? 'he' : 'en';
}

/** Wraps LTR text (digital times, scores) in LRI…PDI so it never renders reversed in RTL. */
export function isolateLtr(s: string): string {
  return `\u2066${s}\u2069`;
}
