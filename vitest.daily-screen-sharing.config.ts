import { defineConfig } from "vitest/config";
import base from "./vitest.config";
export default defineConfig({ ...base, test: { ...base.test,
  include: ["tests/live/daily-screen-sharing.acceptance.ts"], testTimeout: 150_000, hookTimeout: 90_000 } });
