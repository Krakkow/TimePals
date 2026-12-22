// Composition root (ARCHITECTURE §4, §5): builds the infrastructure adapters and injects them.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Services } from './application/ports.ts';
import { STORAGE_KEY } from './application/persistence/state.ts';
import { createSfxPlayer } from './infrastructure/audio/sfx.ts';
import { createDeviceClock } from './infrastructure/clock/deviceClock.ts';
import { createContentRepository } from './infrastructure/content/repository.ts';
import { registerServiceWorker } from './infrastructure/pwa/register.ts';
import { createLocalStore } from './infrastructure/storage/localStore.ts';
import { App } from './ui/app/App.tsx';
import './ui/theme/global.css';

const container = document.getElementById('root');
if (container === null) {
  throw new Error('AnalogWatchLearn: #root element is missing from index.html');
}

const store = createLocalStore();
const soundOn = (): boolean => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return (
      raw === null ||
      (JSON.parse(raw) as { settings?: { soundEffects?: boolean } }).settings?.soundEffects !==
        false
    );
  } catch {
    return true;
  }
};

const services: Services = {
  content: createContentRepository().load(),
  store,
  sfx: createSfxPlayer(soundOn),
  clock: createDeviceClock(),
};

createRoot(container).render(
  <StrictMode>
    <App services={services} />
  </StrictMode>,
);

registerServiceWorker();
