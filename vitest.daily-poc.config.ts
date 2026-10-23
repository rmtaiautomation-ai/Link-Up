import { defineConfig } from "vitest/config";
import base from "./vitest.config";

// Explicit opt-in only. Ordinary `npm test` never calls Daily.
export default defineConfig({
  ...base,
  test: { ...base.test, include: ["tests/live/daily-booking-poc.acceptance.ts"], testTimeout: 60_000 },
});
