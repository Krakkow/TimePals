// lint-as: src/application/appStore.ts
// expect: no-restricted-imports
import { LocalStorageRepository } from '../infrastructure/storage/LocalStorageRepository.ts';

export const leak = LocalStorageRepository;
