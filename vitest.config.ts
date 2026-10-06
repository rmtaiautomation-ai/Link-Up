import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./"),
      "server-only": path.resolve(__dirname, "./tests/policy/empty-mock.ts"),
    },
  },
  test: {
    setupFiles: ["tests/policy/setup-env.ts"],
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    // Playwright specs live in tests/e2e and are run by `npm run test:e2e`.
    exclude: ["tests/e2e/**", "node_modules/**"],
    // Policy tests share fixtures and hit one live project; running them in parallel
    // would race on the same rows.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
});
