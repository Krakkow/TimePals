// localStorage adapter (DATA_MODEL §2). Storage failures never break the app: it keeps running
// in memory (private mode, quota).
import type { StateStore } from '../../application/ports.ts';
import {
  parseStored,
  STORAGE_KEY,
  type PersistedStateV1,
} from '../../application/persistence/state.ts';

export function createLocalStore(storage: Storage | null = safeStorage()): StateStore {
  return {
    load() {
      try {
        return parseStored(storage?.getItem(STORAGE_KEY) ?? null);
      } catch {
        return null;
      }
    },
    save(state: PersistedStateV1) {
      try {
        storage?.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        // Keep going in memory.
      }
    },
  };
}

function safeStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
