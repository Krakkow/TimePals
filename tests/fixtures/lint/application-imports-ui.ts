// lint-as: src/application/appStore.ts
// expect: no-restricted-imports
import { App } from '../ui/app/App.tsx';

export const leak = App;
