import { describe, expect, it } from 'vitest';
import {
  countByStatus,
  PENDING_IN_RELEASE_SUFFIX,
  runSteps,
  type RunOptions,
  type StepDefinition,
  type Tier,
} from './runner.ts';

const command = (id: string, exitCode: number): StepDefinition => ({
  id,
  title: `command ${id}`,
  ownerTasks: ['TASK-035'],
  action: { kind: 'command', program: 'node', args: [String(exitCode)] },
});

const pending = (id: string): StepDefinition => ({
  id,
  title: `pending ${id}`,
  ownerTasks: ['TASK-999'],
  action: { kind: 'pending', reason: 'not yet implemented (TASK-999)' },
});

const check = (id: string, run: () => ReturnType<CheckRun>): StepDefinition => ({
  id,
  title: `check ${id}`,
  ownerTasks: ['TASK-035'],
  action: { kind: 'check', run },
});
type CheckRun = Extract<StepDefinition['action'], { kind: 'check' }>['run'];

function options(tier: Tier, keepGoing = false): RunOptions & { executed: string[] } {
  const executed: string[] = [];
  let clock = 0;
  return {
    tier,
    keepGoing,
    executed,
    // The fake command "exits" with the code given as its first argument.
    executeCommand: (action) => {
      executed.push(action.args.join(' '));
      return { exitCode: Number(action.args[0]) };
    },
    now: () => (clock += 5),
    log: () => undefined,
  };
}

describe('runSteps', () => {
  it('passes when every step passes', () => {
    const outcome = runSteps([command('A', 0), command('B', 0)], options('quick'));

    expect(outcome.exitCode).toBe(0);
    expect(outcome.results.map((r) => r.status)).toEqual(['pass', 'pass']);
    expect(outcome.results.every((r) => r.durationMs >= 0)).toBe(true);
  });

  it('stops at a planted failure, exits 1 and marks the rest not-run', () => {
    const opts = options('quick');
    const outcome = runSteps([command('A', 0), command('B', 3), command('C', 0)], opts);

    expect(outcome.exitCode).toBe(1);
    expect(outcome.results.map((r) => [r.id, r.status])).toEqual([
      ['A', 'pass'],
      ['B', 'fail'],
      ['C', 'not-run'],
    ]);
    expect(outcome.results[1]?.detail).toBe('exit code 3');
    expect(opts.executed).toEqual(['0', '3']);
  });

  it('with keepGoing runs every step after a failure but still exits 1', () => {
    const opts = options('verify', true);
    const outcome = runSteps([command('A', 1), command('B', 0)], opts);

    expect(outcome.exitCode).toBe(1);
    expect(outcome.results.map((r) => r.status)).toEqual(['fail', 'pass']);
    expect(opts.executed).toEqual(['1', '0']);
  });

  it.each<Tier>(['quick', 'verify'])('reports pending steps without failing in %s', (tier) => {
    const outcome = runSteps([pending('P'), command('A', 0)], options(tier));

    expect(outcome.exitCode).toBe(0);
    expect(outcome.results.map((r) => r.status)).toEqual(['pending', 'pass']);
    expect(outcome.results[0]?.detail).toContain('TASK-999');
  });

  it('turns a pending step into a failure in release and stops there', () => {
    const outcome = runSteps([command('A', 0), pending('P'), command('B', 0)], options('release'));

    expect(outcome.exitCode).toBe(1);
    expect(outcome.results.map((r) => r.status)).toEqual(['pass', 'fail', 'not-run']);
    expect(outcome.results[1]?.detail).toContain(PENDING_IN_RELEASE_SUFFIX);
    expect(outcome.results[1]?.detail).toContain('TASK-999');
  });

  it('uses the outcome of check steps, and a throwing check fails with its message', () => {
    const outcome = runSteps(
      [
        check('C1', () => ({ status: 'pass', detail: 'fine' })),
        check('C2', () => ({ status: 'pending', detail: 'empty scope' })),
        check('C3', () => {
          throw new Error('boom');
        }),
      ],
      options('verify'),
    );

    expect(outcome.results.map((r) => [r.status, r.detail])).toEqual([
      ['pass', 'fine'],
      ['pending', 'empty scope'],
      ['fail', 'check threw: boom'],
    ]);
    expect(outcome.exitCode).toBe(1);
  });

  it('omits detail when a step gives none', () => {
    const [result] = runSteps([command('A', 0)], options('quick')).results;

    expect(result).not.toHaveProperty('detail');
  });
});

describe('countByStatus', () => {
  it('counts every status, including zero counts', () => {
    const outcome = runSteps([command('A', 0), pending('P'), command('B', 2), command('C', 0)], {
      ...options('quick'),
    });

    expect(countByStatus(outcome.results)).toEqual({ pass: 1, fail: 1, pending: 1, 'not-run': 1 });
  });
});
