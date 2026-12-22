import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadState } from '../../src/application/persistence/state.ts';
import { en } from '../../src/i18n/messages/en.ts';
import { he } from '../../src/i18n/messages/he.ts';
import {
  BUDGETS,
  checkBudgets,
  checkCompositorOnly,
  checkThemeContrast,
  contrastRatio,
  themeTokens,
  checkCatalogs,
  checkStorageSize,
  maxSizeState,
  scanDist,
} from './checks.ts';

describe('VQ-6 catalogs', () => {
  it('passes for the shipped catalogs', () => {
    expect(checkCatalogs({ en, he })).toEqual([]);
  });

  it('finds parity gaps, long band lines and forbidden words', () => {
    const problems = checkCatalogs({
      en: {
        'a.key': 'Hi',
        'x.A': 'one two three four five six seven eight nine',
        'p.B': 'You failed.',
        'adult.n': 'weak skills',
      },
      he: { 'b.key': 'שלום', 'x.A': 'אחת', 'p.B': 'וְנִכְשַׁלְתָּ', 'q.B': 'זה חלש', 'adult.n': 'חלש' },
    });
    expect(problems).toEqual(
      expect.arrayContaining([
        'he: missing a.key',
        'he: extra b.key',
        'en: x.A has 9 words (band limit 8)',
        'en: p.B uses "failed" (AC-179)',
        'he: q.B uses "חלש" (AC-179)',
      ]),
    );
    expect(problems.some((p) => p.includes('adult.n'))).toBe(false);
  });
});

describe('VF-13 dist scan', () => {
  it('allows the Workbox docs link only inside sw.js', () => {
    const text = 'Learn more at https://bit.ly/wb-precache';
    expect(scanDist([{ path: 'dist/sw.js', text }])).toEqual([]);
    expect(scanDist([{ path: 'dist/assets/a.js', text }])).toEqual([
      'dist/assets/a.js: host bit.ly',
    ]);
  });

  it('allows XML namespaces and React links only', () => {
    expect(
      scanDist([
        { path: 'a.js', text: '"http://www.w3.org/2000/svg" https://react.dev/errors/1 1.5.2' },
      ]),
    ).toEqual([]);
    expect(
      scanDist([
        {
          path: 'a.js',
          text: 'fetch("https://api.openai.com/v1") ; TTS_API_KEY ; //cdn.example.com/x.js',
        },
      ]),
    ).toEqual([
      'a.js: host api.openai.com',
      'a.js: host cdn.example.com',
      'a.js: matches openai',
      'a.js: matches TTS_API_KEY',
    ]);
  });
});

describe('VF-11 budgets', () => {
  it('checks initial and lazy sizes', () => {
    expect(checkBudgets([{ path: 'a.js', gzip: 1000, initial: true }])).toEqual([]);
    expect(
      checkBudgets([
        { path: 'a.js', gzip: BUDGETS.initialJs + 1, initial: true },
        { path: 'a.css', gzip: BUDGETS.initialCss + 1, initial: true },
        { path: 'g.js', gzip: BUDGETS.lazyChunk + 1, initial: false },
        { path: 'g.css', gzip: BUDGETS.lazyChunk + 1, initial: false },
      ]),
    ).toHaveLength(3);
  });
});

describe('VF-12 storage', () => {
  it('the max-size fixture is valid state and fits in 5 KB', () => {
    const s = maxSizeState();
    expect(loadState(JSON.parse(JSON.stringify(s)), 'en')).toEqual(s);
    expect(checkStorageSize(s)).toEqual([]);
    expect(
      checkStorageSize({ ...s, progress: { ...s.progress, junk: 'x'.repeat(6000) } as never }),
    ).toHaveLength(1);
  });
});

describe('VQ-7 theme contrast', () => {
  it('passes for the shipped themes', () => {
    const css = readFileSync(join(import.meta.dirname, '../../src/ui/theme/global.css'), 'utf8');
    expect(Object.keys(themeTokens(css))).toEqual(['playful', 'clean']);
    expect(checkThemeContrast(css)).toEqual([]);
  });

  it('flags low contrast and missing tokens', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21);
    const css = "[data-theme='x'] { --ink: #777777; --bg: #888888; }";
    const problems = checkThemeContrast(css);
    expect(problems[0]).toMatch(/--ink on --bg is 1\.\d+:1/u);
    expect(problems).toContain('x: --surface is not a #rrggbb token');
    expect(checkThemeContrast('')).toEqual(['no [data-theme] blocks found']);
  });
});

describe('VF-9 compositor-only animation', () => {
  it('allows transform and opacity only', () => {
    const ok =
      '@keyframes a { from { transform: scale(1); opacity: 1; } 50% { transform: none; } }';
    const bad =
      '@keyframes b {\n  from { filter: blur(0); }\n  to { left: 3px; transform: none; }\n}';
    expect(checkCompositorOnly([{ path: 'x.css', text: ok }])).toEqual([]);
    expect(checkCompositorOnly([{ path: 'y.css', text: bad }])).toEqual([
      'y.css: @keyframes b animates filter',
      'y.css: @keyframes b animates left',
    ]);
  });
});
