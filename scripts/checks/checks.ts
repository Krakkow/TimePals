// Pure release checks used by scripts/verify (VQ-6, VF-11-budgets, VF-12, VF-13).
// Each returns a list of problems; an empty list is a pass.
import type { PersistedStateV1 } from '../../src/application/persistence/state.ts';
import { STAGES } from '../../src/domain/challenge/questions.ts';
import { stripNiqqud } from '../../src/domain/phrases/engine.ts';
import { SUB_SKILLS, type TalliedMistake } from '../../src/domain/types.ts';

const LEVEL_IDS = [0, 1, 2, 3, 4, 5, 6, 7] as const;

// ---------------------------------------------------------------- VQ-6

/** AC-179: words that must never reach the child (checked on plain text, any case). */
export const FORBIDDEN_CHILD_WORDS: Readonly<Record<'en' | 'he', readonly string[]>> = {
  en: ['weak', 'bad', 'wrong again', 'failed', 'fail', 'stupid', 'loser'],
  he: ['חלש', 'חלשה', 'גרוע', 'גרועה', 'נכשל', 'נכשלת', 'שוב טעית', 'טיפש'],
};

/** Keys read only by adults (the adult area); they are exempt from the word limits and the scan. */
export const isAdultKey = (key: string): boolean => key.startsWith('adult.');

const WORD_LIMITS: Readonly<Record<string, number>> = { A: 8, B: 12 };

function words(text: string): number {
  return text
    .replace(/\{[^}]+\}/gu, 'x')
    .split(/\s+/u)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

function containsWord(text: string, word: string, lang: 'en' | 'he'): boolean {
  if (lang === 'en') {
    return new RegExp(`(^|[^a-z])${word}([^a-z]|$)`, 'iu').test(text);
  }
  // Hebrew attaches prefixes (ו, ה, ש, ל, ב, כ, מ): allow one or two before the word.
  return new RegExp(`(^|[^\\p{L}])[והשלבכמ]{0,2}${word}([^\\p{L}]|$)`, 'u').test(text);
}

export function checkCatalogs(
  catalogs: Readonly<Record<'en' | 'he', Readonly<Record<string, string>>>>,
): string[] {
  const problems: string[] = [];
  const en = Object.keys(catalogs.en);
  const he = new Set(Object.keys(catalogs.he));
  for (const key of en) {
    if (!he.has(key)) {
      problems.push(`he: missing ${key}`);
    }
    he.delete(key);
  }
  for (const key of he) {
    problems.push(`he: extra ${key}`);
  }
  for (const lang of ['en', 'he'] as const) {
    for (const [key, raw] of Object.entries(catalogs[lang])) {
      if (isAdultKey(key)) {
        continue;
      }
      const text = lang === 'he' ? stripNiqqud(raw) : raw;
      const limit = WORD_LIMITS[key.slice(-1)];
      if (/\.[AB]$/u.test(key) && limit !== undefined && words(text) > limit) {
        problems.push(`${lang}: ${key} has ${words(text)} words (band limit ${limit})`);
      }
      for (const w of FORBIDDEN_CHILD_WORDS[lang]) {
        if (containsWord(text, w, lang)) {
          problems.push(`${lang}: ${key} uses "${w}" (AC-179)`);
        }
      }
    }
  }
  return problems;
}

// ---------------------------------------------------------------- VF-13

/** Hosts that may appear as literals in dist/: XML namespaces and React's error-decoder link. */
export const ALLOWED_HOSTS: readonly string[] = ['www.w3.org', 'react.dev'];

/** Per-file extras: Workbox prints a docs link (never fetched) in one of its console warnings. */
export const ALLOWED_HOSTS_IN: Readonly<Record<string, readonly string[]>> = {
  'sw.js': ['bit.ly'],
};

const VENDOR_PATTERNS: readonly RegExp[] = [
  /openai/iu,
  /anthropic/iu,
  /elevenlabs/iu,
  /texttospeech/iu,
  /polly\.[a-z0-9-]+\.amazonaws/iu,
  /tts\.speech\.microsoft/iu,
  /speechSynthesis/u,
  /TTS_API_KEY/u,
  /google-analytics|googletagmanager|sentry\.io|doubleclick\.net/iu,
];

export function scanDist(files: ReadonlyArray<{ path: string; text: string }>): string[] {
  const problems: string[] = [];
  for (const f of files) {
    for (const m of f.text.matchAll(/(?:https?:)?\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)/giu)) {
      const host = (m[1] ?? '').toLowerCase();
      const name = f.path.split(/[\\/]/u).pop() ?? '';
      const extra = ALLOWED_HOSTS_IN[name] ?? [];
      if (!ALLOWED_HOSTS.includes(host) && !extra.includes(host) && /[a-z]/u.test(host.slice(-2))) {
        problems.push(`${f.path}: host ${host}`);
      }
    }
    for (const p of VENDOR_PATTERNS) {
      if (p.test(f.text)) {
        problems.push(`${f.path}: matches ${p.source}`);
      }
    }
  }
  return [...new Set(problems)];
}

// ---------------------------------------------------------------- VF-11-budgets

export interface AssetSize {
  readonly path: string;
  readonly gzip: number;
  /** Loaded by index.html (initial) or on demand (lazy). */
  readonly initial: boolean;
}

/** ARCHITECTURE §19, in gzip bytes. */
export const BUDGETS = {
  initialJs: 150 * 1024,
  initialCss: 30 * 1024,
  lazyChunk: 30 * 1024,
} as const;

export function checkBudgets(assets: readonly AssetSize[]): string[] {
  const problems: string[] = [];
  const sum = (ext: string) =>
    assets.filter((a) => a.initial && a.path.endsWith(ext)).reduce((s, a) => s + a.gzip, 0);
  const js = sum('.js');
  const css = sum('.css');
  if (js > BUDGETS.initialJs) {
    problems.push(`initial JS ${js} B gzip > ${BUDGETS.initialJs} B`);
  }
  if (css > BUDGETS.initialCss) {
    problems.push(`initial CSS ${css} B gzip > ${BUDGETS.initialCss} B`);
  }
  for (const a of assets) {
    if (!a.initial && a.path.endsWith('.js') && a.gzip > BUDGETS.lazyChunk) {
      problems.push(`lazy chunk ${a.path} ${a.gzip} B gzip > ${BUDGETS.lazyChunk} B`);
    }
  }
  return problems;
}

// ---------------------------------------------------------------- VF-12

export const STORAGE_LIMIT = 5 * 1024;

const MISTAKES: readonly TalliedMistake[] = [
  'MT-1',
  'MT-2',
  'MT-3',
  'MT-4',
  'MT-5',
  'MT-6',
  'MT-7',
];

/** The largest state a v1 child can reach: every level, skill, tally and game at its widest. */
export function maxSizeState(): PersistedStateV1 {
  const big = 99999;
  return {
    schemaVersion: 1,
    settings: {
      band: 'C',
      language: 'he',
      themeOverride: 'playful',
      narrationAutoplayOverride: false,
      soundEffects: false,
      mascotOverride: 'subtle',
      minuteRingOverride: false,
    },
    progress: Object.fromEntries(
      LEVEL_IDS.map((id) => [
        `L${id}`,
        { unlocked: true, bestStars: 3, mastered: true, lessonDone: true, sessionsCompleted: big },
      ]),
    ),
    games: {
      matchIt: { plays: big, bestScore: big, bestOutOf: big },
      myDay: { plays: big, bestScore: big, bestOutOf: big },
    },
    tutor: {
      skills: Object.fromEntries(
        SUB_SKILLS.map((s) => [s, { obs: '1010101010', lastSession: big * 8 }]),
      ),
      mistakeTotals: Object.fromEntries(MISTAKES.map((m) => [m, big * 10])),
      suggestion: { key: 'game:matchIt', dismissedAtSession: big * 8 },
    },
    challenge: {
      xp: 100_000_000,
      timer: false,
      stages: Object.fromEntries(
        STAGES.map((s) => [s, { best: 99_999_999, cleared: true, plays: 100000 }]),
      ),
    },
  };
}

export function checkStorageSize(state: PersistedStateV1): string[] {
  const bytes = new TextEncoder().encode(JSON.stringify(state)).length;
  return bytes <= STORAGE_LIMIT ? [] : [`state is ${bytes} B > ${STORAGE_LIMIT} B`];
}

// ---------------------------------------------------------------- VQ-7

/** Text/background token pairs that must reach WCAG AA for normal text (4.5:1). */
export const CONTRAST_PAIRS: ReadonlyArray<readonly [fg: string, bg: string]> = [
  ['--ink', '--bg'],
  ['--ink', '--surface'],
  ['--ink-soft', '--bg'],
  ['--ink-soft', '--surface'],
  ['--ink-soft', '--bg-deco'],
  ['--accent-ink', '--accent-fill'],
  ['--secondary-ink', '--secondary-fill'],
  ['--secondary-fill', '--surface'],
];

/** Reads `[data-theme='x'] { --token: #rrggbb; }` blocks from the theme CSS. */
export function themeTokens(css: string): Record<string, Record<string, string>> {
  const themes: Record<string, Record<string, string>> = {};
  for (const block of css.matchAll(/\[data-theme='([a-z]+)'\]\s*\{([^}]*)\}/gu)) {
    const tokens: Record<string, string> = {};
    for (const decl of (block[2] ?? '').matchAll(/(--[a-z-]+):\s*(#[0-9a-f]{6})\s*;/giu)) {
      tokens[decl[1] ?? ''] = (decl[2] ?? '').toLowerCase();
    }
    themes[block[1] ?? ''] = tokens;
  }
  return themes;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

export function checkThemeContrast(css: string): string[] {
  const themes = themeTokens(css);
  const problems: string[] = [];
  if (Object.keys(themes).length === 0) {
    return ['no [data-theme] blocks found'];
  }
  for (const [name, tokens] of Object.entries(themes)) {
    for (const [fg, bg] of CONTRAST_PAIRS) {
      const a = tokens[fg];
      const b = tokens[bg];
      if (a === undefined || b === undefined) {
        problems.push(`${name}: ${a === undefined ? fg : bg} is not a #rrggbb token`);
        continue;
      }
      const ratio = contrastRatio(a, b);
      if (ratio < 4.5) {
        problems.push(`${name}: ${fg} on ${bg} is ${ratio.toFixed(2)}:1 (< 4.5)`);
      }
    }
  }
  return problems;
}

// ---------------------------------------------------------------- VF-9

const COMPOSITOR_PROPS = new Set(['transform', 'opacity']);

/** NFR-022: `@keyframes` may animate only transform and opacity. Returns problems per file. */
export function checkCompositorOnly(
  files: ReadonlyArray<{ path: string; text: string }>,
): string[] {
  const problems: string[] = [];
  for (const f of files) {
    for (const kf of f.text.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/gu)) {
      for (const decl of (kf[2] ?? '').matchAll(/([a-z-]+)\s*:/gu)) {
        const prop = decl[1] ?? '';
        if (!COMPOSITOR_PROPS.has(prop)) {
          problems.push(`${f.path}: @keyframes ${kf[1] ?? ''} animates ${prop}`);
        }
      }
    }
  }
  return problems;
}
