// Global fast-check configuration (TEST_STRATEGY §6.2, TASK-032).
//
// FC_NUM_RUNS: runs per property. verify:quick = 200, verify = 1,000,
//              verify:release = 20,000 (set by scripts/verify.ts). Default 200.
// FC_SEED:     a fixed seed to reproduce a failure. scripts/verify.ts always sets one
//              and records it in reports/verify-summary.json. When unset, fast-check
//              picks a random seed; a failing property always prints its seed and path.
import { configureGlobal } from 'fast-check';

function readIntEnv(name: string): number | undefined {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') {
    return undefined;
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value)) {
    throw new TypeError(`${name} must be an integer, got "${raw}"`);
  }
  return value;
}

const DEFAULT_NUM_RUNS = 200;
const numRuns = readIntEnv('FC_NUM_RUNS') ?? DEFAULT_NUM_RUNS;
const seed = readIntEnv('FC_SEED');

configureGlobal(seed === undefined ? { numRuns } : { numRuns, seed });
