// Local verify runner (TASK-035, ADR-019, ARCHITECTURE §23). Node 24 runs this file
// natively (type stripping): no tsx, no npm-run-all, no new dependency.
//
//   node scripts/verify.ts <quick|verify|release> [--keep-going]
//
// npm scripts: `verify:quick`, `verify`, `verify:release`. Steps run in order and fail
// fast; `--keep-going` runs every step for a full picture but still exits 1 on failure.
// Writes reports/verify-summary.json (validated before it is written).
import { spawnSync } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readEnvironment, readGitState } from './verify/collect.ts';
import { countByStatus, runSteps, type CommandAction, type Tier } from './verify/runner.ts';
import { buildSteps, MANUAL_GATES, type Collected } from './verify/steps.ts';
import { SUMMARY_SCHEMA_VERSION, validateSummary, type VerifySummary } from './verify/summary.ts';

const root = resolve(import.meta.dirname, '..');
const TIERS: readonly Tier[] = ['quick', 'verify', 'release'];
const PENDING_METRICS = ['provisionalHebrewRows (TASK-069, TASK-071)', 'ac174Share (TASK-503)'];

function parseArgs(argv: readonly string[]): { tier: Tier; keepGoing: boolean } {
  const tier = TIERS.find((candidate) => candidate === argv[0]);
  const unknown = argv.slice(1).filter((arg) => arg !== '--keep-going');
  if (tier === undefined || unknown.length > 0) {
    console.error('Usage: node scripts/verify.ts <quick|verify|release> [--keep-going]');
    process.exit(2);
  }
  return { tier, keepGoing: argv.includes('--keep-going') };
}

function executeCommand(action: CommandAction): number {
  const result = spawnSync(action.program, action.args, {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, ...action.env },
  });
  if (result.error !== undefined) {
    console.error(`Could not start ${action.program}: ${result.error.message}`);
    return 1;
  }
  return result.status ?? 1;
}

function readSeed(): number {
  const fromEnv = process.env['FC_SEED'];
  if (fromEnv !== undefined && fromEnv.trim() !== '' && Number.isSafeInteger(Number(fromEnv))) {
    return Number(fromEnv);
  }
  return randomInt(0, 2 ** 31 - 1);
}

function printReport(summary: VerifySummary): void {
  console.log(`\n================ verify:${summary.tier} summary ================`);
  for (const step of summary.steps) {
    const detail = step.detail === undefined ? '' : `  ${step.detail}`;
    console.log(
      `${step.status.toUpperCase().padEnd(8)} ${step.id.padEnd(15)} ${step.title}${detail}`,
    );
  }
  const { pass, fail, pending, 'not-run': notRun } = summary.counts;
  console.log(
    `\n${pass} passed, ${fail} failed, ${pending} pending (not yet implemented), ${notRun} not run`,
  );
  if (pending > 0) {
    console.log(
      'PENDING steps are NOT passes: their tools land in the tasks named above.\n' +
        'They are allowed in verify:quick and verify, and FAIL verify:release.',
    );
  }
  if (summary.tier === 'release') {
    console.log('\nManual release gates (QUALITY_GATES §3.2), not checked by this runner:');
    for (const gate of MANUAL_GATES) {
      console.log(`  [ ] ${gate}`);
    }
  }
  console.log(`\nResult: ${summary.result.toUpperCase()} (exit ${summary.exitCode})`);
  console.log('Summary: reports/verify-summary.json');
}

function main(): void {
  const { tier, keepGoing } = parseArgs(process.argv.slice(2));
  const startedAt = new Date();
  const seed = readSeed();
  const collected: Collected = { coverage: null, sizes: null, seeds: [], e2e: null };
  const npmCli = process.env['npm_execpath'];

  const steps = buildSteps(tier, {
    root,
    nodePath: process.execPath,
    npmCli: npmCli === undefined || npmCli === '' ? null : npmCli,
    seed,
    git: () => readGitState(root),
    executeCommand,
    collected,
  });

  console.log(`verify:${tier}: ${steps.length} steps, FC_SEED=${seed}`);
  const outcome = runSteps(steps, {
    tier,
    keepGoing,
    executeCommand: (action) => ({ exitCode: executeCommand(action) }),
    now: () => Date.now(),
    log: (line) => console.log(line),
  });

  const finishedAt = new Date();
  const gitState = readGitState(root);
  const summary: VerifySummary = {
    schemaVersion: SUMMARY_SCHEMA_VERSION,
    tier,
    result: outcome.exitCode === 0 ? 'pass' : 'fail',
    exitCode: outcome.exitCode,
    keepGoing,
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    durationMs: Math.max(0, finishedAt.getTime() - startedAt.getTime()),
    commit: { sha: gitState.sha, cleanTree: gitState.cleanTree },
    environment: { ...readEnvironment(), browsers: collected.e2e?.browsers ?? null },
    counts: countByStatus(outcome.results),
    steps: outcome.results,
    seeds: collected.seeds,
    coverage: collected.coverage,
    sizes: collected.sizes,
    provisionalHebrewRows: null,
    ac174Share: null,
    // null when the tier ran no E2E step (verify:quick).
    flakyTests: collected.e2e?.flakyTests ?? null,
    pendingMetrics: PENDING_METRICS,
    manualGates: tier === 'release' ? MANUAL_GATES : [],
  };

  const issues = validateSummary(summary);
  if (issues.length > 0) {
    console.error(`verify-summary.json failed validation:\n  ${issues.join('\n  ')}`);
    process.exitCode = 1;
    return;
  }

  mkdirSync(join(root, 'reports'), { recursive: true });
  writeFileSync(
    join(root, 'reports', 'verify-summary.json'),
    `${JSON.stringify(summary, null, 2)}\n`,
  );
  printReport(summary);
  process.exitCode = outcome.exitCode;
}

main();
