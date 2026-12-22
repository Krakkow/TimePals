// lint-as: src/domain/time/fixture.ts
// expect: no-restricted-imports
import { readFileSync } from 'node:fs';

export const leak = readFileSync;
