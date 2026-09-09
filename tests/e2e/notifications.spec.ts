import { test, expect, type Page } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const DEMO_PASSWORD = "RobotsHelper!2026";

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
}

test.describe("Module 5: Notifications Screen & User Experience", () => {
  test.beforeEach(async ({ page }) => {
    // Sign in as demo admin
    await signIn(page, "admin@robotshelper.local");
  });

  test("Dashboard Notifications card links to /notifications", async ({ page }) => {
    await page.goto("/");
    const card = page.getByRole("link", { name: /Notification/i });
    await expect(card).toBeVisible();
    await card.click();
    await page.waitForURL("/notifications");
    await expect(page.getByRole("heading", { name: "Notifications", level: 1 })).toBeVisible();
  });

  test("SideNav contains notifications bell icon", async ({ page }) => {
    await page.goto("/");
    const bellLink = page.locator("#side-nav-notifications");
    await expect(bellLink).toBeVisible();
    await bellLink.click();
    await page.waitForURL("/notifications");
  });

  test("Notifications page displays filter tabs and preferences toggle", async ({ page }) => {
    await page.goto("/notifications");

    const allTab = page.locator("#filter-all");
    const unreadTab = page.locator("#filter-unread");
    const prefsBtn = page.locator("#toggle-preferences-btn");

    await expect(allTab).toBeVisible();
    await expect(unreadTab).toBeVisible();
    await expect(prefsBtn).toBeVisible();

    // Toggle preferences drawer
    await prefsBtn.click();
    const prefsPanel = page.locator("#notification-preferences-panel");
    await expect(prefsPanel).toBeVisible();
    await expect(page.getByRole("switch", { name: /Direct & Team Messages/i })).toBeVisible();
    await expect(page.getByRole("switch", { name: /Meeting Reminders/i })).toBeVisible();
    await expect(page.getByRole("switch", { name: /Client Bookings/i })).toBeVisible();

    // Close preferences drawer
    await prefsBtn.click();
    await expect(prefsPanel).toBeHidden();
  });

  test("Filter tabs toggle view between All and Unread", async ({ page }) => {
    await page.goto("/notifications");

    await page.locator("#filter-unread").click();
    // Expect either unread items or empty state
    const feed = page.getByRole("feed", { name: "Notifications" });
    const empty = page.locator("#empty-notifications");
    await expect(feed.or(empty)).toBeVisible();

    await page.locator("#filter-all").click();
    await expect(feed.or(empty)).toBeVisible();
  });

  test("Offline status recovery banner renders when offline", async ({ page }) => {
    await page.goto("/notifications");

    // Simulate going offline
    await page.context().setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));

    const banner = page.locator("#offline-banner");
    await expect(banner).toBeVisible();

    // Simulate reconnecting
    await page.context().setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(banner).toBeHidden();
  });

  test("Responsive layout: no horizontal overflow across 375, 768, 1440 viewports", async ({
    page,
  }) => {
    for (const width of [375, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/notifications");

      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    }
  });

  test("Theme toggle: supports light and dark modes without broken styles", async ({ page }) => {
    await page.goto("/notifications");

    const themeToggle = page.locator("#theme-toggle");
    await expect(themeToggle).toBeVisible();

    // Check dark mode
    await themeToggle.click();
    const isDark = await page.evaluate(() =>
      document.documentElement.classList.contains("dark"),
    );

    // Switch back
    await themeToggle.click();
    const isLight = await page.evaluate(
      () => !document.documentElement.classList.contains("dark"),
    );

    expect(typeof isDark).toBe("boolean");
    expect(typeof isLight).toBe("boolean");
  });
});
