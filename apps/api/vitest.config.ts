import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: ['tests/global-setup.ts'],
    setupFiles: ['tests/env.ts'],
    fileParallelism: false, // tests share one database
    hookTimeout: 120_000,
    testTimeout: 30_000,
  },
});
