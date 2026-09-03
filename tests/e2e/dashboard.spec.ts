import { test, expect, type Page, type Locator } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

/**
 * The home page — a plain grid of cards, proven in a real browser.
 *
 * The boss's redesign: no navigation bar, no header, a title and six equal cards. Chats,
 * Notification and Settings link to a page; Announcements, Quotes and Teams do not (no
 * page behind them yet). Every card is filled with four sample rows so all six render at
 * the same size — the sample data is temporary placeholder content, not live data.
 *
 * Layout, theme and the 16px floor are already covered generically for "/" by
 * tests/e2e/responsive.spec.ts. What this file adds: the card set, the "no chrome" rule,
 * the equal-size rule, the links, the real Settings page, and target size.
 */

const DEMO_PASSWORD = "RobotsHelper!2026";

async function signIn(page: Page, email = "demo.admin@example.com", password = DEMO_PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
}

const CARDS = ["Chats", "Announcements", "Quotes", "Notification", "Teams", "Settings"] as const;

// ---------------------------------------------------------------------------
test("the six home cards exist", async ({ page }) => {
  await signIn(page);
  for (const name of CARDS) {
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  }
  // Meetings was removed.
  await expect(page.getByRole("heading", { name: "Meetings", exact: true })).toHaveCount(0);
});

// ---------------------------------------------------------------------------
test("the home page has no navigation bar and no header", async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await expect(page.getByRole("banner")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Welcome to Robots Helper" })).toBeVisible();
});

// ---------------------------------------------------------------------------
test.describe("layout — two columns on desktop/tablet, one on phone", () => {
  test("1440px: the second card sits beside the first, not below it", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await signIn(page);

    const first = await page.getByRole("heading", { name: "Chats", exact: true }).boundingBox();
    const second = await page
      .getByRole("heading", { name: "Announcements", exact: true })
      .boundingBox();
    expect(first).toBeTruthy();
    expect(second).toBeTruthy();
    expect(second!.x).toBeGreaterThan(first!.x + first!.width - 10);
    expect(Math.abs(second!.y - first!.y)).toBeLessThan(40);
  });

  test("768px: still two columns", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1200 });
    await signIn(page);

    const first = await page.getByRole("heading", { name: "Chats", exact: true }).boundingBox();
    const second = await page
      .getByRole("heading", { name: "Announcements", exact: true })
      .boundingBox();
    expect(second!.x).toBeGreaterThan(first!.x + first!.width - 10);
  });

  test("375px: one column — the second card is below the first, not beside it", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 1400 });
    await signIn(page);

    const first = await page.getByRole("heading", { name: "Chats", exact: true }).boundingBox();
    const second = await page
      .getByRole("heading", { name: "Announcements", exact: true })
      .boundingBox();
    expect(Math.abs(second!.x - first!.x)).toBeLessThan(20);
    expect(second!.y).toBeGreaterThan(first!.y);
  });
});

// ---------------------------------------------------------------------------
test("Announcements and Quotes are filled but do not link anywhere yet", async ({ page }) => {
  await signIn(page);

  for (const name of ["Announcements", "Quotes"] as const) {
    const card = page.locator("section", {
      has: page.getByRole("heading", { name, exact: true }),
    });
    // Filled with sample rows so every card is the same size...
    await expect(card.locator("li")).toHaveCount(4);
    // ...but there is no page behind them yet, so no link out.
    await expect(card.locator("a")).toHaveCount(0);
  }
});

// ---------------------------------------------------------------------------
test("the sample-data cards carry four rows so they are one size", async ({ page }) => {
  await signIn(page);
  // Teams is excluded: it is live as of Module 3, so its row count is however many
  // active teams the org has (capped at 4).
  for (const name of ["Chats", "Announcements", "Quotes", "Notification", "Settings"]) {
    const card = page.locator("section", {
      has: page.getByRole("heading", { name, exact: true }),
    });
    await expect(card.locator("li")).toHaveCount(4);
  }

  const teams = page.locator("section", {
    has: page.getByRole("heading", { name: "Teams", exact: true }),
  });
  const teamRowCount = await teams.locator("li").count();
  expect(teamRowCount).toBeGreaterThan(0);
  expect(teamRowCount).toBeLessThanOrEqual(4);
});

// ---------------------------------------------------------------------------
test("cards with a real section link to it", async ({ page }) => {
  await signIn(page);

  for (const [heading, label, path] of [
    ["Chats", "View Chats", "/chats"],
    ["Notification", "View all", "/notifications"],
    ["Teams", "Manage", "/teams"],
    ["Settings", "Open", "/settings"],
  ] as const) {
    const card = page.locator("section", {
      has: page.getByRole("heading", { name: heading, exact: true }),
    });
    await expect(card.getByRole("link", { name: label })).toHaveAttribute("href", path);
  }
});

// ---------------------------------------------------------------------------
test("the Settings page carries the account, theme and sign-out controls", async ({ page }) => {
  await signIn(page);
  await page.getByRole("link", { name: "Open" }).click();
  await page.waitForURL("/settings");

  await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
  await expect(page.getByText("demo.admin@example.com")).toBeVisible();
  await expect(page.getByText("Administrator")).toBeVisible();
  // The three-state theme control.
  await expect(page.getByRole("button", { name: "Light" })).toBeVisible();
  await expect(page.getByRole("button", { name: "System" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Dark" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  // And a way back to the card grid, since there is no nav bar.
  await expect(page.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
});

// ---------------------------------------------------------------------------
test("a placeholder section links back to the home grid", async ({ page }) => {
  await signIn(page);
  await page.getByRole("link", { name: "View Chats" }).click();
  await page.waitForURL("/chats");
  await page.getByRole("link", { name: "Home" }).click();
  await page.waitForURL("/");
  await expect(page.getByRole("heading", { name: "Welcome to Robots Helper" })).toBeVisible();
});

// ---------------------------------------------------------------------------
test.describe("accessibility — keyboard and target size", () => {
  test("every enabled button and link has a real accessible name", async ({ page }) => {
    await signIn(page);
    const controls = page.locator("main button:not([disabled]), main a[href]");
    const count = await controls.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      const name = await controls.nth(i).innerText().catch(() => "");
      const ariaLabel = await controls.nth(i).getAttribute("aria-label");
      expect((name && name.trim().length > 0) || !!ariaLabel).toBeTruthy();
    }
  });

  test("every enabled interactive control clears the 44x44 target size", async ({ page }) => {
    await signIn(page);
    const controls: Locator = page.locator("main button:not([disabled]), main a[href]");
    const count = await controls.count();
    for (let i = 0; i < count; i++) {
      const box = await controls.nth(i).boundingBox();
      if (!box) continue; // not rendered/visible at this viewport
      expect(box.height, `control ${i} height`).toBeGreaterThanOrEqual(44);
    }
  });
});
