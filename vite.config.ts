/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { vitestThresholds } from './config/coverage-thresholds.ts';
import {
  pagesHeadersFile,
  profileNameFromEnv,
  readSecurityHeaders,
  resolveProfile,
  securityHeadersPreview,
} from './config/security-headers.ts';

// Simulation suites (`*.sim.test.ts`, the `@sim` tag, TEST_STRATEGY §6.3/§6.4) are
// slow, so they run only in `verify` and `verify:release` (QUALITY_GATES VF-2).
const includeSims = process.env['AWL_SIM'] === '1';
const simGlob = '**/*.sim.test.{ts,tsx}';

// ARCHITECTURE §20 headers from config/security-headers.json (TASK-034). `vite preview`
// serves the `local` profile by default (TASK-040); AWL_HEADER_PROFILE=production serves the
// exact production policy. The dev server gets no CSP (Vite's dev client needs inline scripts).
const securityHeaders = readSecurityHeaders(import.meta.dirname);
const headerProfile = resolveProfile(
  securityHeaders,
  profileNameFromEnv(process.env['AWL_HEADER_PROFILE']),
);

const nodeTestGlobs = [
  'src/domain/**/*.test.ts',
  'src/application/**/*.test.ts',
  'src/infrastructure/**/*.test.ts',
  'src/i18n/**/*.test.ts',
  'scripts/**/*.test.ts',
  'tests/unit/**/*.test.ts',
];
const domTestGlobs = ['src/ui/**/*.test.tsx', 'src/i18n/**/*.test.tsx'];

export default defineConfig({
  plugins: [
    react(),
    securityHeadersPreview(headerProfile),
    // Cloudflare Pages reads dist/_headers; always the exact production policy.
    pagesHeadersFile(resolveProfile(securityHeaders, 'production')),
    // Offline + installable (NFR-010, ADR-010). Our own worker; the plugin injects the
    // hashed precache list. Registration is in src/infrastructure/pwa/register.ts.
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src/infrastructure/pwa',
      filename: 'sw.ts',
      injectRegister: false,
      registerType: 'prompt',
      injectManifest: { globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'] },
      manifest: {
        name: 'Time Pals',
        short_name: 'Time Pals',
        description: 'Learn to read an analog clock, in Hebrew and English.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#fff6e6',
        theme_color: '#1fa79a',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: '/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  preview: {
    headers: { ...headerProfile.headers },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
  test: {
    // TEST_STRATEGY §11: 0 retries for unit, component and simulation tests, ever.
    retry: 0,
    passWithNoTests: false,
    // A stray `.only` must not silently narrow a verify run.
    allowOnly: process.env['AWL_VERIFY'] !== '1',
    setupFiles: ['./tests/setup/fast-check.ts'],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      'tests/e2e/**',
      ...(includeSims ? [] : [simGlob]),
    ],
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: nodeTestGlobs,
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          environment: 'jsdom',
          include: domTestGlobs,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      reportsDirectory: './coverage',
      reporter: ['text-summary', 'json-summary', 'html'],
      include: ['src/**/*.{ts,tsx}', 'scripts/checks/**/*.ts'],
      exclude: ['**/*.test.{ts,tsx}', '**/*.d.ts', 'src/main.tsx', 'src/generated/**'],
      // QUALITY_GATES VF-3 to VF-5, defined once in config/coverage-thresholds.ts. They are
      // per folder (glob), so they bite as soon as code lands in a folder. A scope with no
      // source file yet is reported by scripts/verify.ts as an empty scope (pending, and a
      // failure in verify:release), never as a silent pass. See tests/README.md.
      thresholds: vitestThresholds(),
    },
  },
});
