// The ordered step lists of the three local tiers (TASK-035; ARCHITECTURE §23;
// QUALITY_GATES §1-§3; TEST_STRATEGY §10.1).
//
// Every gate is listed. A gate whose tool lands in a later task is a `pending` step
// naming that task: reported in `quick` / `verify`, a failure in `release`. When a task
// lands, it replaces its pending step here with a real command or check.
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { coverageScopes } from '../../config/coverage-thresholds.ts';
import { readCoverageSummary, readDistSizes, type GitState } from './collect.ts';
import { judgeE2eRun, readPlaywrightReport } from './e2e.ts';
import type { CommandAction, StepDefinition, Tier } from './runner.ts';
import type { CoverageReport, SeedRecord, SizeReport } from './summary.ts';

/** fast-check runs per tier (TEST_STRATEGY §6.2, TASK-032). */
export const PROPERTY_RUNS = { quick: 200, verify: 1_000, release: 20_000 } as const;

/** Manual release gates (QUALITY_GATES §3.2), printed as a reminder by verify:release. */
export const MANUAL_GATES: readonly string[] = [
  'R-13 Native-speaker sign-off by the user (R1-R6), 0 open errors',
  'R-14 English text review and audio spot check',
  'R-15 Exploratory charters EX-A, EX-B, EX-C, EX-T, EX-G, EX-X in HE and EN',
  'R-16 Screen readers (NVDA, VoiceOver) and manual WCAG 2.1 AA, both directions',
  'R-17 Real-device matrix (iPad Safari not waivable), niqqud, >= 50 fps',
  'R-18 Manual RTL review of every screen at 360, 768 and 1920 px',
  'R-19 Clean-theme, grayscale hand and Band C tone review',
  'R-21 Security reviewer sign-off on the local evidence',
  'R-26 Mascot originality, My Day cultural neutrality, educator review',
];

/** Values the steps produce for the summary. Filled while the run progresses. */
export interface Collected {
  coverage: CoverageReport | null;
  sizes: SizeReport | null;
  seeds: SeedRecord[];
  /** Filled by the E2E steps: flaky tests and the browser versions that ran. */
  e2e: { flakyTests: string[]; browsers: Record<string, string> } | null;
}

export interface StepContext {
  readonly root: string;
  readonly nodePath: string;
  /** Path of npm's CLI script (`npm_execpath`), or null when not started through npm. */
  readonly npmCli: string | null;
  readonly seed: number;
  readonly git: () => GitState;
  /** Runs a command and returns its exit code (the runner uses the same executor). */
  readonly executeCommand: (action: CommandAction) => number;
  readonly collected: Collected;
}

const pending = (id: string, title: string, ownerTasks: readonly string[]): StepDefinition => ({
  id,
  title,
  ownerTasks,
  action: { kind: 'pending', reason: `not yet implemented (${ownerTasks.join(', ')})` },
});

function tool(
  ctx: StepContext,
  entry: string,
  args: readonly string[],
  env?: Record<string, string>,
) {
  const action: CommandAction = {
    kind: 'command',
    program: ctx.nodePath,
    args: [join(ctx.root, 'node_modules', ...entry.split('/')), ...args],
  };
  return env === undefined ? action : { ...action, env };
}

function vitestStep(
  ctx: StepContext,
  id: string,
  title: string,
  numRuns: number,
  options: { readonly sims: boolean; readonly coverage: boolean },
): StepDefinition {
  const args = ['run', ...(options.coverage ? ['--coverage'] : [])];
  const env = {
    FC_NUM_RUNS: String(numRuns),
    FC_SEED: String(ctx.seed),
    AWL_SIM: options.sims ? '1' : '0',
    AWL_VERIFY: '1',
  };
  const command = tool(ctx, 'vitest/vitest.mjs', args, env);
  return {
    id,
    title,
    ownerTasks: ['TASK-032'],
    action: {
      kind: 'check',
      run: () => {
        ctx.collected.seeds.push({ stepId: id, seed: ctx.seed, numRuns });
        const exitCode = ctx.executeCommand(command);
        return exitCode === 0
          ? { status: 'pass', detail: `FC_SEED=${ctx.seed}, FC_NUM_RUNS=${numRuns}` }
          : {
              status: 'fail',
              detail: `exit code ${exitCode}; reproduce with FC_SEED=${ctx.seed} FC_NUM_RUNS=${numRuns}`,
            };
      },
    },
  };
}

/** Tags never run by the verify tiers' E2E steps (TEST_STRATEGY §11; R-1 runs @release). */
const E2E_EXCLUDED_TAGS = '@quarantine|@release';

/**
 * One Playwright run against `vite preview` with the configured headers (TASK-033, VF-14).
 * VF-11 has already built dist/, so the web server only previews it. The JSON report is
 * read for the result, flaky tests (a warning in verify, a failure in release) and browsers.
 */
function e2eStep(
  ctx: StepContext,
  tier: Tier,
  id: string,
  title: string,
  options: {
    readonly projects: readonly string[];
    readonly grep?: string;
    /** Extra tags left out of this run (they have their own step). */
    readonly exclude?: string;
  },
): StepDefinition {
  const reportPath = join(ctx.root, 'reports', 'e2e', `${id}.json`);
  const args = [
    'test',
    ...options.projects.map((project) => `--project=${project}`),
    ...(options.grep === undefined ? [] : ['--grep', options.grep]),
    '--grep-invert',
    options.exclude === undefined ? E2E_EXCLUDED_TAGS : `${E2E_EXCLUDED_TAGS}|${options.exclude}`,
  ];
  const command = tool(ctx, '@playwright/test/cli.js', args, {
    AWL_E2E_SKIP_BUILD: '1',
    AWL_E2E_REPORT: reportPath,
    AWL_VERIFY: '1',
  });
  return {
    id,
    title,
    ownerTasks: ['TASK-033', 'TASK-034', 'TASK-040'],
    action: {
      kind: 'check',
      run: () => {
        rmSync(reportPath, { force: true });
        mkdirSync(join(ctx.root, 'reports', 'e2e'), { recursive: true });
        const exitCode = ctx.executeCommand(command);
        const summary = readPlaywrightReport(reportPath);
        if (summary !== null) {
          const e2e = (ctx.collected.e2e ??= { flakyTests: [], browsers: {} });
          e2e.flakyTests.push(...summary.flakyTests);
          Object.assign(e2e.browsers, summary.browsers);
        }
        return judgeE2eRun(exitCode, summary, tier);
      },
    },
  };
}

function quickSteps(ctx: StepContext): StepDefinition[] {
  return [
    {
      id: 'VQ-1',
      title: 'Typecheck (tsc -b, strict)',
      ownerTasks: ['TASK-030'],
      action: tool(ctx, 'typescript/bin/tsc', ['-b']),
    },
    {
      id: 'VQ-2',
      title: 'Lint: purity, layers, content boundary, jsx-a11y, eval/innerHTML/TTS bans',
      ownerTasks: ['TASK-031'],
      action: tool(ctx, 'eslint/bin/eslint.js', ['.', '--max-warnings=0']),
    },
    {
      id: 'VQ-2-format',
      title: 'Formatting (prettier --check)',
      ownerTasks: ['TASK-031'],
      action: tool(ctx, 'prettier/bin/prettier.cjs', ['--check', '.']),
    },
    vitestStep(
      ctx,
      'VQ-3',
      `Unit, property (${PROPERTY_RUNS.quick} runs), component and lint-fixture tests`,
      PROPERTY_RUNS.quick,
      { sims: false, coverage: false },
    ),
    {
      id: 'VQ-4',
      title: 'Golden files equal the engine output (scripts/golden.ts --check)',
      ownerTasks: ['TASK-050', 'TASK-051', 'TASK-059', 'TASK-060'],
      action: {
        kind: 'command',
        program: ctx.nodePath,
        args: [join(ctx.root, 'scripts', 'golden.ts'), '--check'],
      },
    },
    {
      id: 'VQ-4-engine',
      title: 'Phrase engine against golden tables and the independent reference (720 times x 2)',
      ownerTasks: ['TASK-050', 'TASK-051'],
      action: tool(
        ctx,
        'vitest/vitest.mjs',
        ['run', 'tests/unit/phrases', 'tests/unit/golden', 'tests/unit/reference'],
        {
          AWL_REQUIRE_PHRASE_ENGINE: '1',
          AWL_VERIFY: '1',
        },
      ),
    },
    {
      id: 'VQ-5',
      title: 'validateContent (build mode), both languages',
      ownerTasks: ['TASK-071'],
      action: {
        kind: 'command',
        program: ctx.nodePath,
        args: [join(ctx.root, 'scripts', 'validate-content.ts')],
      },
    },
    {
      id: 'VQ-6',
      title: 'Catalog parity, word counts, AC-179 forbidden-words scan',
      ownerTasks: ['TASK-086'],
      action: {
        kind: 'command',
        program: ctx.nodePath,
        args: [join(ctx.root, 'scripts', 'run-checks.ts'), 'catalogs'],
      },
    },
    {
      id: 'VQ-7',
      title: 'Theme token contrast (text pairs >= 4.5:1, both themes)',
      ownerTasks: ['TASK-145'],
      action: {
        kind: 'command',
        program: ctx.nodePath,
        args: [join(ctx.root, 'scripts', 'run-checks.ts'), 'contrast'],
      },
    },
  ];
}

function coverageScopeCheck(ctx: StepContext): StepDefinition {
  return {
    id: 'VF-3-scopes',
    title: 'Coverage scopes have code (VF-3 to VF-5 thresholds are enforced by Vitest)',
    ownerTasks: ['TASK-032'],
    action: {
      kind: 'check',
      run: () => {
        const report = readCoverageSummary(ctx.root, coverageScopes);
        ctx.collected.coverage = report;
        if (report === null) {
          return { status: 'fail', detail: 'coverage/coverage-summary.json was not written' };
        }
        const empty = report.scopes.filter((scope) => scope.files === 0).map((s) => s.glob);
        return empty.length === 0
          ? { status: 'pass' }
          : {
              status: 'pending',
              detail: `no source files yet in ${empty.join(', ')}; thresholds apply once code lands`,
            };
      },
    },
  };
}

function fullSteps(ctx: StepContext, tier: Tier): StepDefinition[] {
  const npmAudit: StepDefinition = {
    id: 'VF-10',
    title: 'npm audit --omit=dev (0 high or critical)',
    ownerTasks: ['TASK-035'],
    action:
      ctx.npmCli === null
        ? {
            kind: 'check',
            run: () => ({ status: 'fail', detail: 'run through `npm run verify` so npm is known' }),
          }
        : {
            kind: 'command',
            program: ctx.nodePath,
            args: [ctx.npmCli, 'audit', '--omit=dev', '--audit-level=high'],
          },
  };

  return [
    ...quickSteps(ctx),
    vitestStep(
      ctx,
      'VF-2',
      `All tests with @sim, property ${PROPERTY_RUNS.verify} runs, coverage thresholds (VF-3 to VF-5)`,
      PROPERTY_RUNS.verify,
      { sims: true, coverage: true },
    ),
    coverageScopeCheck(ctx),
    pending('VF-6', 'check-audio (dev mode), both languages', ['TASK-226']),
    pending('VF-7', 'SFX licences and sizes', ['TASK-242']),
    pending('VF-8', 'Niqqud font code-point coverage', ['TASK-135']),
    {
      id: 'VF-9',
      title: 'Compositor-only animation check (@keyframes: transform and opacity only)',
      ownerTasks: ['TASK-152'],
      action: {
        kind: 'command',
        program: ctx.nodePath,
        args: [join(ctx.root, 'scripts', 'run-checks.ts'), 'animation'],
      },
    },
    npmAudit,
    {
      id: 'VF-11',
      title: 'Production build (vite build)',
      ownerTasks: ['TASK-030'],
      action: tool(ctx, 'vite/bin/vite.js', ['build']),
    },
    {
      id: 'VF-11-sizes',
      title: 'Record dist/ sizes for the summary',
      ownerTasks: ['TASK-035'],
      action: {
        kind: 'check',
        run: () => {
          const sizes = readDistSizes(ctx.root);
          ctx.collected.sizes = sizes;
          return sizes === null
            ? { status: 'fail', detail: 'dist/ is missing after the build' }
            : {
                status: 'pass',
                detail: `${sizes.files.length} files, ${sizes.totalGzipBytes} B gzip`,
              };
        },
      },
    },
    {
      id: 'VF-11-budgets',
      title: 'Bundle budgets (ARCH §19)',
      ownerTasks: ['TASK-037'],
      action: {
        kind: 'command',
        program: ctx.nodePath,
        args: [join(ctx.root, 'scripts', 'run-checks.ts'), 'budgets'],
      },
    },
    {
      id: 'VF-12',
      title: 'Storage v1-max-size fixture <= 5 KB',
      ownerTasks: ['TASK-091'],
      action: {
        kind: 'command',
        program: ctx.nodePath,
        args: [join(ctx.root, 'scripts', 'run-checks.ts'), 'storage'],
      },
    },
    {
      id: 'VF-13',
      title: 'dist/ scan: hosts allow-list, no AI/TTS host, no TTS_API_KEY',
      ownerTasks: ['TASK-037'],
      action: {
        kind: 'command',
        program: ctx.nodePath,
        args: [join(ctx.root, 'scripts', 'run-checks.ts'), 'dist'],
      },
    },
    e2eStep(ctx, tier, 'VF-14', 'E2E full suite: chromium-desktop and phone-360 (local headers)', {
      projects: ['chromium-desktop', 'phone-360'],
      exclude: '@a11y|@privacy',
    }),
    e2eStep(ctx, tier, 'VF-14-smoke', 'E2E @smoke: firefox-desktop and webkit-desktop', {
      projects: ['firefox-desktop', 'webkit-desktop'],
      grep: '@smoke',
    }),
    e2eStep(ctx, tier, 'VF-15', 'axe on every screen x HE/EN x Playful/Clean', {
      projects: ['chromium-desktop'],
      grep: '@a11y',
    }),
    e2eStep(
      ctx,
      tier,
      'VF-16',
      'Privacy J11 (same origin, 0 cookies, one storage key; headers in @smoke)',
      {
        projects: ['chromium-desktop', 'firefox-desktop', 'webkit-desktop'],
        grep: '@privacy',
      },
    ),
    pending('VF-17', 'RTL and niqqud visual snapshots (J16)', ['TASK-284']),
    {
      id: 'VF-18',
      title: 'Hebrew phrase-row status report (provisional rows fail only in release, R-22)',
      ownerTasks: ['TASK-060', 'TASK-069'],
      action: {
        kind: 'command',
        program: ctx.nodePath,
        args: [join(ctx.root, 'scripts', 'run-checks.ts'), 'phrase-status'],
      },
    },
  ];
}

function releaseSteps(ctx: StepContext, tier: Tier): StepDefinition[] {
  const cleanTree: StepDefinition = {
    id: 'R-0-clean-tree',
    title: 'Release commit with a clean working tree',
    ownerTasks: ['TASK-035'],
    action: {
      kind: 'check',
      run: () => {
        const state = ctx.git();
        if (state.sha === null) {
          return { status: 'fail', detail: 'no commit (git rev-parse HEAD failed)' };
        }
        if (state.cleanTree !== true) {
          const shown = state.changes.slice(0, 5).join('; ');
          return {
            status: 'fail',
            detail: `working tree not clean (${state.changes.length} changes: ${shown})`,
          };
        }
        return { status: 'pass', detail: state.sha };
      },
    },
  };

  return [
    cleanTree,
    ...fullSteps(ctx, tier),
    vitestStep(
      ctx,
      'R-25',
      `Property tests at ${PROPERTY_RUNS.release} runs`,
      PROPERTY_RUNS.release,
      {
        sims: true,
        coverage: false,
      },
    ),
    pending('R-1', 'Full E2E J1-J32 on 6 projects, --repeat-each=3, 0 flaky', ['TASK-287']),
    pending('R-2', 'Offline J12', ['TASK-286']),
    pending('R-3', 'check-audio --release: 100% coverage per language', ['TASK-226']),
    pending('R-4', 'Hebrew audio 100% approved', ['TASK-226']),
    pending('R-5', 'English audio sample approved', ['TASK-226']),
    pending('R-6', 'Sign-off hashes equal signoff.he.json', ['TASK-226']),
    pending('R-7', 'Local Lighthouse (band screen, map)', ['TASK-039']),
    pending('R-8', 'PWA installability and SW kill switch (J31)', ['TASK-253', 'TASK-286']),
    pending('R-11', 'Timing J19', ['TASK-287']),
    pending('R-12', 'AC-089 / AC-130 in every band and language', ['TASK-283', 'TASK-288']),
    pending('R-20', 'SW update on next launch only (J31)', ['TASK-286']),
    pending('R-22', 'No provisional Hebrew phrase rows (release mode)', ['TASK-069', 'TASK-071']),
    pending('R-23', 'Authoring-AI log: 0 pending entries', ['TASK-079']),
    pending('R-24', 'Tutor content complete (AC-184)', ['TASK-071']),
  ];
}

export function buildSteps(tier: Tier, ctx: StepContext): StepDefinition[] {
  switch (tier) {
    case 'quick':
      return quickSteps(ctx);
    case 'verify':
      return fullSteps(ctx, tier);
    case 'release':
      return releaseSteps(ctx, tier);
  }
}
