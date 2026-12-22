// Step runner for scripts/verify.ts (TASK-035, ADR-019).
//
// Semantics (QUALITY_GATES §1-§3, TASKS TASK-035):
// - Steps run in order and the run fails fast: after the first failure the remaining
//   steps are reported as `not-run` (unless `keepGoing` is set, for diagnostics; the
//   exit code is still 1).
// - A step whose tool does not exist yet is `pending`. Pending is allowed in `quick`
//   and `verify` (it is reported, never counted as a pass) and is a FAILURE in
//   `release`.
// The runner does no IO itself: commands, the clock and logging are injected.

export type Tier = 'quick' | 'verify' | 'release';

export type StepStatus = 'pass' | 'fail' | 'pending' | 'not-run';

export interface CommandAction {
  readonly kind: 'command';
  readonly program: string;
  readonly args: readonly string[];
  readonly env?: Readonly<Record<string, string>>;
}

export interface CheckOutcome {
  readonly status: 'pass' | 'fail' | 'pending';
  readonly detail?: string;
}

export interface CheckAction {
  readonly kind: 'check';
  readonly run: () => CheckOutcome;
}

export interface PendingAction {
  readonly kind: 'pending';
  readonly reason: string;
}

export type StepAction = CommandAction | CheckAction | PendingAction;

export interface StepDefinition {
  /** Gate ID from QUALITY_GATES, e.g. `VQ-1`; suffixed when one gate has several steps. */
  readonly id: string;
  readonly title: string;
  /** Tasks that own (or will implement) the step. */
  readonly ownerTasks: readonly string[];
  readonly action: StepAction;
}

export interface StepResult {
  readonly id: string;
  readonly title: string;
  readonly ownerTasks: readonly string[];
  readonly status: StepStatus;
  readonly durationMs: number;
  readonly detail?: string;
}

export interface RunOptions {
  readonly tier: Tier;
  readonly keepGoing: boolean;
  readonly executeCommand: (action: CommandAction) => { readonly exitCode: number };
  readonly now: () => number;
  readonly log: (line: string) => void;
}

export interface RunOutcome {
  readonly results: readonly StepResult[];
  readonly exitCode: 0 | 1;
}

export const PENDING_IN_RELEASE_SUFFIX = 'pending steps fail verify:release';

function executeStep(step: StepDefinition, options: RunOptions): CheckOutcome {
  const { action } = step;
  switch (action.kind) {
    case 'command': {
      const { exitCode } = options.executeCommand(action);
      return exitCode === 0
        ? { status: 'pass' }
        : { status: 'fail', detail: `exit code ${exitCode}` };
    }
    case 'check': {
      try {
        return action.run();
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        return { status: 'fail', detail: `check threw: ${message}` };
      }
    }
    case 'pending':
      return { status: 'pending', detail: action.reason };
  }
}

function applyTierPolicy(outcome: CheckOutcome, tier: Tier): CheckOutcome {
  if (outcome.status !== 'pending' || tier !== 'release') {
    return outcome;
  }
  const reason = outcome.detail ?? 'not yet implemented';
  return { status: 'fail', detail: `${reason}; ${PENDING_IN_RELEASE_SUFFIX}` };
}

function toResult(step: StepDefinition, status: StepStatus, durationMs: number, detail?: string) {
  const base = { id: step.id, title: step.title, ownerTasks: step.ownerTasks, status, durationMs };
  return detail === undefined ? base : { ...base, detail };
}

export function runSteps(steps: readonly StepDefinition[], options: RunOptions): RunOutcome {
  const results: StepResult[] = [];
  let failed = false;

  for (const step of steps) {
    if (failed && !options.keepGoing) {
      results.push(toResult(step, 'not-run', 0));
      continue;
    }

    options.log(`\n=== ${step.id}: ${step.title}`);
    const startedAt = options.now();
    const outcome = applyTierPolicy(executeStep(step, options), options.tier);
    const durationMs = Math.max(0, options.now() - startedAt);

    results.push(toResult(step, outcome.status, durationMs, outcome.detail));
    const suffix = outcome.detail === undefined ? '' : ` (${outcome.detail})`;
    options.log(`--- ${step.id}: ${outcome.status.toUpperCase()}${suffix}`);

    if (outcome.status === 'fail') {
      failed = true;
    }
  }

  return { results, exitCode: failed ? 1 : 0 };
}

export function countByStatus(results: readonly StepResult[]): Record<StepStatus, number> {
  const counts: Record<StepStatus, number> = { pass: 0, fail: 0, pending: 0, 'not-run': 0 };
  for (const result of results) {
    counts[result.status] += 1;
  }
  return counts;
}
