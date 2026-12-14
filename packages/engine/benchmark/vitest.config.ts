import { defineConfig } from 'vitest/config';

// Separate from the unit tests so `npm test` stays fast. Run with `npm run bench`.
export default defineConfig({
  test: {
    include: ['benchmark/**/*.bench.test.ts'],
    environment: 'node',
    testTimeout: 600000,
  },
});
