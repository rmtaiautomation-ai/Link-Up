import { defineConfig, devices } from "@playwright/test";

const requestedPort = process.env.PLAYWRIGHT_PORT ?? "3000";
const playwrightPort = /^\d+$/.test(requestedPort) ? requestedPort : "3000";
const baseURL = `http://localhost:${playwrightPort}`;
const production = process.env.PLAYWRIGHT_SERVER_MODE === "production";

/**
 * End-to-end and visual evidence.
 *
 * Runs against a real Next.js server and Supabase project. Set
 * PLAYWRIGHT_SERVER_MODE=production after building to check production routing.
 * Guest journey tests stub only conference-provider initialization to avoid
 * creating external conferences; authentication, admission and database writes are real.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  timeout: 60_000,
  use: {
    baseURL,
    ...devices["Desktop Chrome"],
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `npm run ${production ? "start" : "dev"} -- --port ${playwrightPort}`,
    url: `${baseURL}/login`,
    reuseExistingServer: !production,
    timeout: 120_000,
  },
});
