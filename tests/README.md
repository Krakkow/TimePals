# Test harness and local gates

Strategy: `docs/TEST_STRATEGY.md`. Gates: `docs/QUALITY_GATES.md`. Runner: `scripts/verify.ts`.

## Commands

| Command | What it runs |
|---------|--------------|
| `npm test` | All unit, property and component tests once (no `@sim`, 200 property runs) |
| `npm run test:watch` | Vitest in watch mode |
| `npm run test:coverage` | Tests with v8 coverage and the per-folder thresholds |
| `npm run test:e2e` | `vite build` + `vite preview` (local header profile), then Playwright in all 6 projects |
| `npm run test:e2e:smoke` | The same, `@smoke` tests only |
| `npm run test:e2e:update-visual` | Re-record `@visual` baselines (baseline platform only, see below) |
| `npm run verify:quick` | Tier 1 (VQ-1 to VQ-7) |
| `npm run verify` | Tier 2 (VF-1 to VF-18) |
| `npm run verify:release` | Tier 3 (R-0 to R-25) plus the manual-gate reminder |

Add `-- --keep-going` to a verify command to run every step even after a failure (the exit
code is still 1). Every run writes `reports/verify-summary.json` (git-ignored).

**Pending steps.** A gate whose tool lands in a later task is a `pending` step that names
that task. Pending is shown in the summary and is **never a pass**: it is allowed in
`verify:quick` and `verify`, and it **fails** `verify:release`. A task that delivers a
tool replaces its pending entry in `scripts/verify/steps.ts`.

## Layout

| Where | Environment | What |
|-------|-------------|------|
| `src/domain/**/*.test.ts`, `src/application/**`, `src/infrastructure/**`, `scripts/**`, `tests/unit/**` | node | Unit, table, exhaustive and property tests |
| `src/ui/**/*.test.tsx` | jsdom | Component tests (Testing Library, user-event) |
| `**/*.sim.test.ts` | node | `@sim` simulations; collected only when `AWL_SIM=1` (`verify`, `verify:release`) |
| `tests/fixtures/lint/` | n/a | One violating fixture per lint rule, checked by `tests/unit/lint-rules.test.ts` |
| `tests/golden/` | n/a | Hand-written golden tables G-E1 to G-E6 and G-H0 to G-H7, the AC-046 copy and the AC-047 checks (TASK-050, TASK-051). Never generated |
| `tests/reference/` | n/a | Independent test-only reference models (EN BR-4, HE BR-4H with C-12 status). Never imported by `src/` and never import `src/` |
| `tests/unit/golden/`, `tests/unit/reference/` | node | Tables vs reference models, locked CONFIRMED rows, AC-047 scans, niqqud invariants |
| `tests/unit/phrases/` | node | The future `src/domain` engine and the golden TSVs vs the tables and models. Suites are skipped and titled `[PENDING TASK-059/060]` until those files exist; `AWL_REQUIRE_PHRASE_ENGINE=1` makes a missing file fail (for VQ-4) |
| `tests/e2e/**/*.spec.ts` | Playwright | E2E against `vite preview` (TASK-033). Import `test`/`expect` from `tests/e2e/fixtures.ts` |

Rules: 0 retries (TEST_STRATEGY §11). `.only` fails a verify run (`AWL_VERIFY=1`).

## fast-check

`tests/setup/fast-check.ts` reads:

- `FC_NUM_RUNS`: runs per property. 200 by default and in `verify:quick`; 1,000 in `verify`; 20,000 in `verify:release` (R-25).
- `FC_SEED`: the seed. `scripts/verify.ts` picks a random seed per run, passes it to every test step and records it in the summary (`seeds`). A failure prints the reproduce command, for example `FC_SEED=123 FC_NUM_RUNS=1000 npm test`.

## Coverage thresholds and how they tighten

The thresholds are defined once in `config/coverage-thresholds.ts` (QUALITY_GATES VF-3 to VF-5):

| Scope | Lines | Branches | Functions |
|-------|-------|----------|-----------|
| `src/domain/**` (incl. `tutor/`, `games/`) | 95 | 95 | 100 |
| `src/application/content/**` | 95 | 95 | n/a |
| `src/application/**` | 85 | 80 | n/a |
| `scripts/checks/**` | 85 | 80 | n/a |

They are **per folder** and active from day one. Today these folders hold no source files, so
Vitest has nothing to measure (0 of 0 counts as covered). To keep that from looking like a pass,
the `VF-3-scopes` step reports each empty scope as **pending**. That is allowed in `verify` and
is a failure in `verify:release`.

They tighten **automatically**: the first source file that lands in a scope (for example
TASK-052 in `src/domain`, TASK-071 in `src/application/content`, TASK-037 in `scripts/checks`)
is measured against its threshold, and `VF-3-scopes` turns from pending to pass. Nothing has to
be switched on. Two follow-ups are recorded for when the domain has real code:

1. Remove the harness samples `src/domain/harness.test.ts` and `harness.sim.test.ts` (TASK-052, first tutor or game `@sim`).
2. Decide whether the domain thresholds should also apply `perFile` (Vitest `thresholds.perFile`), so one untested module can't hide behind a well-tested folder. Proposed for the M1 exit review (TASK-068).

## E2E (Playwright)

Config: `playwright.config.ts`. Strategy: TEST_STRATEGY §6.9, §6.13, §10, §11.

**Server.** The web server runs `vite build` and then `vite preview` on `http://127.0.0.1:4317` (`AWL_E2E_PORT` overrides). It serves the headers from `config/security-headers.json`, `local` profile: production minus `upgrade-insecure-requests` only, because WebKit cannot load the app over http with it (TASK-040, `docs/spikes/TASK-040-csp-localhost.md`). `AWL_HEADER_PROFILE=production` serves the exact production policy; WebKit then fails, by design. `AWL_E2E_SKIP_BUILD=1` reuses an existing `dist/`.

**Projects** (TEST_STRATEGY §6.13): `chromium-desktop`, `firefox-desktop`, `webkit-desktop` (1280×800), `ipad-webkit` (iPad gen 7), `android-tablet-chromium` (Galaxy Tab S9), and `phone-360` (Chromium, 360×740, touch). Run one project with `npx playwright test --project=webkit-desktop`.

| Tier | E2E steps |
|------|-----------|
| `verify` | VF-14: full suite in `chromium-desktop` and `phone-360`. VF-14-smoke: `@smoke` in `firefox-desktop` and `webkit-desktop`. `@quarantine` and `@release` are excluded |
| `verify:release` | The same, plus R-1 (all 6 projects, `--repeat-each=3`), which is pending until the journeys exist (TASK-287) |

**Retries and flaky tests.** `retries: 1` is for detection only. A pass on retry is *flaky*: `verify` passes with a warning in the step detail, `verify:release` fails. Flaky test names and browser versions go into `reports/verify-summary.json` (`flakyTests`, `environment.browsers`). `forbidOnly` is on in verify runs. `waitForTimeout` and sleeps are banned.

**Tags:** add them with `test('...', { tag: '@smoke' }, ...)`.

| Tag | Meaning |
|-----|---------|
| `@smoke` | Runs in Firefox and WebKit in `verify` |
| `@visual` | Screenshot comparison. Skipped (with a note) off the baseline platform |
| `@release` | Only in `verify:release` |
| `@quarantine` | Flaky in 2 of the last 10 runs. Excluded from verify; needs an owner and a fix within 10 working days (TEST_STRATEGY §11) |

**Fixtures** (`tests/e2e/fixtures.ts`):

| Fixture / option | What it does |
|------------------|--------------|
| Privacy guards (automatic) | After every test: 0 `securitypolicyviolation` events, 0 CSP console reports, 0 requests to another origin. A test fails otherwise |
| `app.open({ seed, path })` | Navigates with the `?seed=<n>` convention (T-7) and asserts a 200 document |
| Silent audio (automatic) | `/audio/**` is answered with a silent WAV. `test.use({ realAudio: true })` for the real-audio runs |
| `initialStorage` | `test.use({ initialStorage: { key: 'json' } })` writes `localStorage` before any app script runs |
| `cspLog`, `requestLog` | The data behind the guards, for explicit assertions |
| Locale, time | `test.use({ locale: 'he-IL' })` (default `en-US`, timezone UTC); `page.clock` for time |

**Visual baselines** (TEST_STRATEGY §10.2). The baseline platform is the maintainer's Windows machine with the pinned browsers. Playwright adds the platform to snapshot names, and `@visual` tests skip elsewhere. To update a baseline, run `npm run test:e2e:update-visual`, look at every diff, and record that review in the commit message. Threshold: `maxDiffPixelRatio` 0.001 (VF-17).

**Browsers.** After `npm ci`, run `npx playwright install chromium firefox webkit` once per machine. The versions are pinned by `@playwright/test` in `package.json`.

## Optional pre-push hook

`.githooks/pre-push` runs `npm run verify:quick` and blocks the push if it fails (TASK-036, ADR-019). It is **off by default**:

- enable it per clone with `npm run hooks:enable` (`git config core.hooksPath .githooks`);
- disable it with `npm run hooks:disable`;
- bypass it once with `git push --no-verify`. Because it can be bypassed, running `npm run verify` before merging remains a process rule (ARCH-RISK-010).

`npm install` prints this hint (the `prepare` script); it never changes git config.
