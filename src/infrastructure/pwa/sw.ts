// Service worker (NFR-010, ADR-010; built by vite-plugin-pwa in injectManifest mode).
// Precaches the hashed build so the app works offline after the first visit. Same-origin
// only: it never fetches anything the page itself would not. A new version waits until
// every tab is closed, then takes over on the next launch (no mid-session swaps).
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare const self: {
  __WB_MANIFEST: Array<string | { url: string; revision: string | null }>;
};

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
// Any in-app navigation (including ?seed=) is served from the cached shell when offline.
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html')));
