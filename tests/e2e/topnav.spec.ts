import { test, expect, type Page } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

/**
 * The top bar (components/TopNav.tsx) — the app's only shared chrome, on every
 * authenticated page.
 *
 * `fixed`, everything grouped on the left (logo, theme toggle, Settings), no nav links.
 * This file covers what's specific to it: it auto-hides on scroll down and reappears on
 * scroll up, it is always visible near the top of the page regardless of direction, and it
 * resets to visible on every navigation.
 */

const DEMO_PASSWORD = "RobotsHelper!2026";

async function signIn(page: Page, email = "demo.admin@example.com", password = DEMO_PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
}

const bar = (page: Page) => page.locator("#top-bar");

async function isHidden(page: Page) {
  // Tailwind v4's translate-y-* utilities set the standalone CSS `translate` property
  // (not the legacy `transform: translateY(...)` composite) — this must check the same
  // property the class actually sets, or it always reads as "not hidden".
  const translate = await bar(page).evaluate((el) => getComputedStyle(el).translate);
  return translate !== "none" && translate !== "0px";
}

// ---------------------------------------------------------------------------
test("visible by default, with the logo, theme toggle, and Settings — no nav links", async ({
  page,
}) => {
  await signIn(page);
  await expect(bar(page)).toBeVisible();
  expect(await isHidden(page)).toBe(false);

  await expect(page.getByRole("link", { name: "Settings", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /switch to (light|dark)/i })).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
});

// ---------------------------------------------------------------------------
test("scrolling down hides it; scrolling back up brings it back", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await signIn(page);

  await page.mouse.wheel(0, 500);
  await expect.poll(() => isHidden(page)).toBe(true);

  await page.mouse.wheel(0, -200);
  await expect.poll(() => isHidden(page)).toBe(false);
});

// ---------------------------------------------------------------------------
test("stays visible near the top of the page even while scrolling down", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await signIn(page);
  // Start from a known, clean position — signing in can land a few px down already.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(100);

  // A small scroll that never leaves the "near the top" band should not hide it.
  await page.mouse.wheel(0, 40);
  await page.waitForTimeout(200);
  expect(await isHidden(page)).toBe(false);
});

// ---------------------------------------------------------------------------
test("a scroll-hidden bar reappears on navigating to a new page", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await signIn(page);

  await page.mouse.wheel(0, 500);
  await expect.poll(() => isHidden(page)).toBe(true);

  await page.getByRole("link", { name: "Open Teams", exact: true }).click();
  await page.waitForURL("/teams");
  await expect.poll(() => isHidden(page)).toBe(false);
});
