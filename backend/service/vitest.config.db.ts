import { defineConfig } from 'vitest/config';

// Database tests need DATABASE_URL (see scripts/test-db-local.sh).
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/db/**/*.db-spec.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
