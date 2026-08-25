import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/policy/**/*.test.ts"],
    // Policy tests share fixtures and hit one live project; running them in parallel
    // would race on the same rows.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
});
