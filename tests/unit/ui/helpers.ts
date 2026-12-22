// In-memory adapters for component tests (no DOM storage, no audio).
import type { PersistedStateV1 } from '../../../src/application/persistence/state.ts';
import type { Services, SfxName } from '../../../src/application/ports.ts';
import { buildBundle } from '../../../src/infrastructure/content/repository.ts';

export function memoryServices(initial: unknown = null, langs: readonly string[] = ['en-US']) {
  let saved: unknown = initial;
  const played: SfxName[] = [];
  let seed = 12345;
  const services: Services = {
    content: buildBundle(),
    store: {
      load: () => saved,
      save: (s: PersistedStateV1) => {
        saved = JSON.parse(JSON.stringify(s)) as unknown;
      },
    },
    sfx: { play: (n) => played.push(n) },
    clock: {
      now: () => ({ h: 4, m: 20 }),
      seed: () => (seed += 1),
      browserLanguages: () => langs,
    },
  };
  return { services, played, saved: () => saved as PersistedStateV1 | null };
}
