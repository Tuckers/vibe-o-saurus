import { defineConfig, exports } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'vibe-o-saurus',
    compatibilityDate: '2026-12-01',
    entrypoint: 'worker/index.ts',
    observability: { enabled: true },
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api/*'],
    },
    exports: {
      // One Durable Object instance per room code holds all live game state + websockets.
      Room: exports.durableObject({ storage: 'sqlite' }),
    },
  },
});
