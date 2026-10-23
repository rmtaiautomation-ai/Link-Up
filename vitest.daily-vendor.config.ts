import { defineConfig } from "vitest/config";
import base from "./vitest.config";

// Explicit manual/vendor session only; ordinary suites never expose a listener.
export default defineConfig({ ...base, test: { ...base.test,
  include: ["tests/live/daily-calcom-vendor.acceptance.ts"],
  testTimeout: 3_660_000, hookTimeout: 120_000,
} });
