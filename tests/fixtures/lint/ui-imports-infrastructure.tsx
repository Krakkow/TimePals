// lint-as: src/ui/screens/Map.tsx
// expect: no-restricted-imports
import { SystemClock } from '../../infrastructure/clock/SystemClock.ts';

export const leak = SystemClock;
