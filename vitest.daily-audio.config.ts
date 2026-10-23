import { defineConfig } from "vitest/config";
import base from "./vitest.config";
export default defineConfig({ ...base, test: { ...base.test,
  include: ["tests/live/daily-audio.acceptance.ts"], testTimeout:120_000, hookTimeout:120_000 } });
