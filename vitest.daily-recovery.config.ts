import { defineConfig } from "vitest/config";
import base from "./vitest.config";
export default defineConfig({ ...base, test: { ...base.test,
  include: ["tests/live/daily-calcom-recovery.acceptance.ts"], testTimeout: 60_000,
} });
