// lint-as: src/domain/practice/fixture.ts
// expect: none
// Negative control: in-layer relative imports are allowed in the domain.
import { normalizeAngle } from '../time/angles.ts';

export const reexport = normalizeAngle;
