// lint-as: src/domain/practice/fixture.ts
// expect: no-restricted-imports
import { appStore } from '../../application/appStore.ts';

export const leak = appStore;
