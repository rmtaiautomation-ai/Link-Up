import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end and visual evidence.
 *
 * Runs against a real dev server and a real Supabase project — the point of these tests
 * is that nothing is stubbed. Screenshots land in `screenshots/` and are attached to the
 * Completion Report as the evidence Section 20 asks for.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  timeout: 60_000,
  use: {
    baseURL: "http://localhost:3000",
    ...devices["Desktop Chrome"],
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000/login",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
