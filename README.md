# Time Pals · חברים לזמן

A web app that teaches children aged 4–13 to read and set an analog clock, in **Hebrew** (right-to-left) and **English**. Clocky (שְׁעוֹנִי), the mascot, keeps children company along the way.

> **Status:** a playable MVP, not yet released. Narration audio is not generated yet, so the app has no voice. Children who can't read yet need an adult to read the screens to them.

## Features

- **Three age bands**, chosen at first launch: 4–6, 7–9 and 10–13. Each band gets its own pace, question types and look.
- **Explore, Learn, Practice.** A realistic clock with a hand you can drag (the hour hand moves in proportion), short guided lessons, and practice with hints, stars, badges and mastery-based unlocking. There are six levels, from the clock's parts up to exact minutes.
- **Rule-based tutor.** It tracks each sub-skill, recognizes the kind of mistake, adapts the next questions within fixed limits, explains patiently from the child's own answer, and praises real progress. It runs entirely on the device. There is no AI service.
- **Mini-games:** *Match It* (match clocks to times) and *My Day* (set the clock for each part of a day).
- **Grown-ups area** behind a simple gate: a strengths summary plus settings for band, language, theme, sound and mascot, and a reset.
- **Hebrew done properly.** Time phrases come from tables reviewed by a native speaker. Niqqud is shown for ages 4–9. The clock is never mirrored.
- **Offline and installable** (PWA) after the first visit.

## Getting started

Requires **Node.js 24** (see `.nvmrc`).

```sh
npm install
npm run dev          # http://localhost:5173
```

To try the production build (offline and installable):

```sh
npm run build
npm run preview      # usually http://localhost:4173
```

To open it on a tablet on the same Wi-Fi, run `npm run dev -- --host` and use the "Network" address it prints. Offline mode only works on `localhost` or over https.

## Scripts

| Script | What it does |
|--------|--------------|
| `npm run dev` | Development server |
| `npm run build` / `npm run preview` | Production build, and serving it locally with the real security headers |
| `npm test` | Unit, property and component tests (Vitest) |
| `npm run test:e2e` | Browser tests (Playwright); run `npx playwright install` once first |
| `npm run verify:quick` | Typecheck, lint, format, unit tests, golden phrase tables, content and catalog checks |
| `npm run verify` | All of the above plus coverage, build, bundle budgets, the `dist/` privacy scan, and e2e in Chromium, Firefox and WebKit, including axe accessibility and privacy journeys |
| `npm run verify:release` | `verify` plus the release-only gates |

An optional pre-push hook runs `verify:quick`: `git config core.hooksPath .githooks`.

## Tech stack

- **React 19 + TypeScript (strict) + Vite**, client only. No backend, database or accounts.
- **Pure domain core** (`src/domain`): time, Hebrew/English phrases, practice, tutor and games. It has no framework, no clock and no randomness of its own; ESLint enforces the layer boundaries.
- **Content as files** (`src/content/data`): levels, lessons, band presets, games, tutor settings and phrase rules, all validated at build time.
- **Inline SVG clock** with Pointer Events and keyboard sliders; CSS Modules with design tokens.
- **Sound effects** synthesized with Web Audio (no audio files).
- **PWA** via `vite-plugin-pwa` (Workbox, `injectManifest`).
- **Tests:** Vitest, Testing Library, fast-check, Playwright, axe-core.

```text
src/
├── domain/          # pure logic: time, phrases, practice, progress, tutor, games
├── application/     # sessions, state loading and repair, content validation, ports
├── infrastructure/  # content, storage, audio, clock and service-worker adapters
├── content/data/    # levels, lessons, presets, games, tutor, phrase rules
├── i18n/            # English and Hebrew catalogs
└── ui/              # app shell, clock, mascot, screens, theme
scripts/             # verify runner, golden tables, release checks (build time only)
content-review/      # golden phrase tables (all 720 times, both languages)
tests/               # unit, golden, reference model, e2e
config/              # security headers (CSP and more)
```

## Privacy

- No accounts, ads, analytics, cookies, AI services or third-party requests. A strict Content Security Policy allows the app's own origin only.
- The only stored data is one small versioned record in the browser's `localStorage`: band, language, settings, progress, game records and the tutor's skill estimates. It holds no name, age or identifier.
- The checks enforce this: a scan of `dist/` for third-party hosts, and an e2e privacy journey that checks for 0 cookies, one storage key and same-origin requests only.

## License

MIT
