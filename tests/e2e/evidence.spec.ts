import { test, type Page } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

/**
 * Screenshot evidence for the Completion Report.
 *
 * tests/e2e/responsive.spec.ts already screenshots "/" per viewport/theme signed in as a
 * throwaway fixture with no data. This file captures the SAME six combinations signed in
 * as demo.admin, whose seeded rows fill the Chats, Notification and Meetings card
 * previews so the home grid is shown with real content, not empty states.
 */

const DEMO_PASSWORD = "RobotsHelper!2026";

const VIEWPORTS = [
  { name: "phone", width: 375, height: 1400 },
  { name: "tablet", width: 768, height: 1400 },
  { name: "desktop", width: 1440, height: 1200 },
] as const;

const THEMES = ["light", "dark"] as const;

async function setTheme(page: Page, theme: (typeof THEMES)[number]) {
  await page.addInitScript((t) => {
    try {
      localStorage.setItem("rh-theme", t);
    } catch {
      /* storage blocked; the attribute below still applies */
    }
    document.documentElement.setAttribute("data-theme", t as string);
  }, theme);
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
}

for (const theme of THEMES) {
  for (const vp of VIEWPORTS) {
    test(`dashboard evidence — ${vp.name} ${vp.width}px — ${theme}`, async ({ page }) => {
      await setTheme(page, theme);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await signIn(page, "demo.admin@example.com", DEMO_PASSWORD);
      await page.screenshot({
        path: `screenshots/dashboard-${vp.name}-${theme}.png`,
        fullPage: true,
      });
    });
  }
}
