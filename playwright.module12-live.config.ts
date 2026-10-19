import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/live",
  workers: 1,
  fullyParallel: false,
  timeout: 180_000,
  reporter: [["list"]],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://localhost:${process.env.PLAYWRIGHT_PORT ?? "3110"}`,
    permissions: ["camera", "microphone"],
    launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] },
    screenshot: "off", trace: "off", video: "off", // Provider URLs can contain JWTs.
  },
});
