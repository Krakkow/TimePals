// ESLint flat config (TASK-031; ADR-003, ADR-015, ADR-016; ARCHITECTURE §5; QUALITY_GATES VQ-2).
//
// ESLint does not merge the options of one rule across config objects: the last
// matching object wins. The restricted-imports / restricted-globals options are
// therefore built per layer below, and each file matches exactly one layer block.
// tests/unit/lint-rules.test.ts lints one violating fixture per rule
// (tests/fixtures/lint/) and fails if any rule stops firing.
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

// ---------------------------------------------------------------------------
// Shared restriction lists
// ---------------------------------------------------------------------------

/** Banned everywhere in src/: narration is pre-generated audio only (ADR-009, OQ-12). */
const appWideGlobals = [
  {
    name: 'speechSynthesis',
    message: 'Device TTS is banned app-wide (ADR-009). Use the Narrator port.',
  },
  {
    name: 'SpeechSynthesisUtterance',
    message: 'Device TTS is banned app-wide (ADR-009). Use the Narrator port.',
  },
];

const appWideProperties = [
  {
    object: 'window',
    property: 'speechSynthesis',
    message: 'Device TTS is banned app-wide (ADR-009).',
  },
  {
    object: 'globalThis',
    property: 'speechSynthesis',
    message: 'Device TTS is banned app-wide (ADR-009).',
  },
];

/** The domain is pure (ADR-003): no ambient IO, clock, randomness or host objects. */
const purityMessage = 'src/domain is pure (ADR-003): inject it as a parameter or port instead.';
const domainGlobals = [
  ...appWideGlobals,
  ...[
    'window',
    'document',
    'navigator',
    'localStorage',
    'sessionStorage',
    'indexedDB',
    'fetch',
    'XMLHttpRequest',
    'WebSocket',
    'Date',
    'performance',
    'setTimeout',
    'setInterval',
    'requestAnimationFrame',
    'process',
    'globalThis',
    'self',
    'crypto',
    'Audio',
    'HTMLAudioElement',
  ].map((name) => ({ name, message: purityMessage })),
];

const domainProperties = [
  ...appWideProperties,
  {
    object: 'Math',
    property: 'random',
    message: 'Math.random is banned in src/domain (ADR-003). Inject an Rng.',
  },
];

/** AC-160 / ADR-016: only the content adapter (and scripts/) may read content files. */
const contentDataPattern = {
  regex: '(^|/)content/data(/|$)',
  message: 'Only src/infrastructure/content may import content files (AC-160, ADR-016).',
};

const layerPattern = (layers, message) => ({
  regex: `(^|/)(${layers.join('|')})(/|$)`,
  message,
});

const restrictedImports = {
  // Rule 1: domain imports nothing outside domain. Bare specifiers (packages, `react`,
  // node built-ins) are banned; relative paths that name another layer are banned.
  // Domain sub-folders must therefore not be named like a layer (ARCHITECTURE §4).
  domain: [
    {
      regex: '^(?![.]{1,2}/)',
      message:
        'src/domain imports nothing outside src/domain: no packages, React, DOM or IO (ADR-003).',
    },
    layerPattern(
      ['application', 'ui', 'infrastructure', 'content', 'i18n', 'generated'],
      'src/domain imports nothing outside src/domain (ADR-003, ARCHITECTURE §5 rule 1).',
    ),
  ],
  // Rule 3: application never imports infrastructure or ui.
  application: [
    contentDataPattern,
    layerPattern(
      ['infrastructure', 'ui'],
      'src/application never imports infrastructure or ui (ARCHITECTURE §5 rule 3).',
    ),
  ],
  // Rule 4: ui never imports infrastructure directly.
  ui: [
    contentDataPattern,
    layerPattern(
      ['infrastructure'],
      'src/ui never imports infrastructure; use the ports via context (ARCHITECTURE §5 rule 4).',
    ),
  ],
  infrastructure: [
    contentDataPattern,
    layerPattern(['ui'], 'src/infrastructure never imports ui (ARCHITECTURE §5).'),
  ],
  infrastructureContent: [
    layerPattern(['ui'], 'src/infrastructure never imports ui (ARCHITECTURE §5).'),
  ],
  // i18n, generated manifests, the composition root and anything else in src/.
  otherSrc: [contentDataPattern],
};

const restrictImports = (patterns) => ({
  'no-restricted-imports': ['error', { patterns }],
});

const restrictGlobals = (globals, properties) => ({
  'no-restricted-globals': ['error', ...globals],
  'no-restricted-properties': ['error', ...properties],
});

const testFiles = ['**/*.test.{ts,tsx}'];

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

export default defineConfig(
  {
    ignores: [
      'dist/**',
      'coverage/**',
      'reports/**',
      'playwright-report/**',
      'test-results/**',
      'node_modules/**',
      // Runtime files an IDE extension drops here; self-gitignored, not project code.
      '.github/modernize/**',
      // Deliberately violating fixtures; linted on purpose by tests/unit/lint-rules.test.ts.
      'tests/fixtures/lint/**',
    ],
  },
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
  },

  // Base rules for all JS/TS: ESLint core recommended, then typescript-eslint (which also
  // turns on no-var and prefer-const, and turns off core rules TypeScript already checks).
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{js,mjs,cjs,ts,tsx}'],
    rules: {
      // Not in either recommended set.
      eqeqeq: ['error', 'always'],
      // ADR-015: no dynamic code evaluation.
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },

  // React, hooks and accessibility (jsx-a11y) for the UI.
  {
    files: ['src/**/*.tsx'],
    ...jsxA11y.flatConfigs.recommended,
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ...reactHooks.configs.flat['recommended-latest'],
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      // ADR-015: no raw HTML injection.
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: 'dangerouslySetInnerHTML is banned (ADR-015).',
        },
        {
          selector: "Property[key.name='dangerouslySetInnerHTML']",
          message: 'dangerouslySetInnerHTML is banned (ADR-015).',
        },
      ],
    },
  },

  // ---- Layer blocks: every src file matches exactly one of them. ----
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/domain/**', 'src/application/**', 'src/ui/**', 'src/infrastructure/**'],
    rules: {
      ...restrictImports(restrictedImports.otherSrc),
      ...restrictGlobals(appWideGlobals, appWideProperties),
    },
  },
  {
    files: ['src/domain/**/*.{ts,tsx}'],
    ignores: testFiles,
    rules: {
      ...restrictImports(restrictedImports.domain),
      ...restrictGlobals(domainGlobals, domainProperties),
    },
  },
  {
    // Domain tests may import the test tools, but stay deterministic and in-layer.
    files: ['src/domain/**/*.test.{ts,tsx}'],
    rules: {
      ...restrictImports([
        {
          regex: '^(?![.]{1,2}/|vitest$|fast-check$)',
          message: 'Domain tests may import only vitest, fast-check and domain modules.',
        },
        ...restrictedImports.domain.slice(1),
      ]),
      ...restrictGlobals(domainGlobals, domainProperties),
    },
  },
  {
    files: ['src/application/**/*.{ts,tsx}'],
    rules: {
      ...restrictImports(restrictedImports.application),
      ...restrictGlobals(appWideGlobals, appWideProperties),
    },
  },
  {
    files: ['src/ui/**/*.{ts,tsx}'],
    rules: {
      ...restrictImports(restrictedImports.ui),
      ...restrictGlobals(appWideGlobals, appWideProperties),
    },
  },
  {
    files: ['src/infrastructure/**/*.{ts,tsx}'],
    ignores: ['src/infrastructure/content/**'],
    rules: {
      ...restrictImports(restrictedImports.infrastructure),
      ...restrictGlobals(appWideGlobals, appWideProperties),
    },
  },
  {
    files: ['src/infrastructure/content/**/*.{ts,tsx}'],
    rules: {
      ...restrictImports(restrictedImports.infrastructureContent),
      ...restrictGlobals(appWideGlobals, appWideProperties),
    },
  },
);
