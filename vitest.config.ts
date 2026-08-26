import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // Playwright specs live in tests/e2e and are run by `npm run test:e2e`.
    exclude: ["tests/e2e/**", "node_modules/**"],
    // Policy tests share fixtures and hit one live project; running them in parallel
    // would race on the same rows.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
});
