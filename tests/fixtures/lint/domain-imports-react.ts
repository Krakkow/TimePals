// lint-as: src/domain/time/fixture.ts
// expect: no-restricted-imports
import { useState } from 'react';

export const leak = useState;
