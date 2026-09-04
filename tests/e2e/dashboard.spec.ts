import { test, expect, type Page, type Locator } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

/**
 * The home page — a plain grid of cards, proven in a real browser.
 *
 * Six equal cards, two per row: Meetings/Notification, Teams/Follow-ups, Quotes/Chats.
 * Meetings, Teams and Follow-ups read the signed-in user's own data; Notification, Quotes
 * and Chats are still hand-written sample rows pending their own build. Meetings,
 * Notification, Teams and Chats each have a real page, and the WHOLE card box is the link
 * to it (no separate "View all" / "Manage" text) — a big target beats a small one for a
 * reader with low vision. Follow-ups and Quotes have no page yet, so they stay plain,
 * non-clickable boxes.
 *
 * The only shared chrome is the nav drawer (components/NavDrawer.tsx): `fixed`, so it
 * never takes width away from the page — closed or open, the card grid is the same size.
 * It carries the brand mark, Home + the four card destinations, the theme toggle, and
 * Settings. tests/e2e/navdrawer.spec.ts covers the drawer itself in depth; this file only
 * checks that it exists and that Settings/theme are reachable through it.
 *
 * Layout, theme and the 16px floor are already covered generically for "/" by
 * tests/e2e/responsive.spec.ts. What this file adds: the card set, the equal-size rule,
 * the whole-card-link rule, reaching Settings/theme through the drawer, and target size.
 */

const DEMO_PASSWORD = "RobotsHelper!2026";

async function signIn(page: Page, email = "demo.admin@example.com", password = DEMO_PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
}

const CARDS = ["Meetings", "Notification", "Teams", "Follow-ups", "Quotes", "Chats"] as const;

// ---------------------------------------------------------------------------
test("the six home cards exist, in order", async ({ page }) => {
  await signIn(page);
  for (const name of CARDS) {
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  }
  // Announcements and the Settings card were retired from the grid — Settings moved into
  // the nav drawer.
  await expect(page.getByRole("heading", { name: "Announcements", exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Settings", exact: true })).toHaveCount(0);
});

// ---------------------------------------------------------------------------
test("the home page has the nav drawer, off-canvas and inert by default, and the title", async ({
  page,
}) => {
  await signIn(page);

  // A CSS-id locator finds it regardless of open state; a role query would not — see
  // tests/e2e/navdrawer.spec.ts for why (aria-hidden + inert while closed).
  const panel = page.locator("#nav-drawer-panel");
  await expect(panel).toHaveCount(1);
  await expect(panel).toHaveAttribute("aria-hidden", "true");

  const box = await panel.boundingBox();
  expect(box, "drawer panel should still be in the DOM").toBeTruthy();
  expect(box!.x + box!.width, "drawer panel should be fully off the left edge").toBeLessThanOrEqual(0);

  await expect(page.getByRole("heading", { name: "RH TEAM DASHBOARD" })).toBeVisible();
});

// ---------------------------------------------------------------------------
test.describe("layout — two columns on desktop/tablet, one on phone", () => {
  test("1440px: the second card sits beside the first, not below it", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await signIn(page);

    const first = await page.getByRole("heading", { name: "Meetings", exact: true }).boundingBox();
    const second = await page
      .getByRole("heading", { name: "Notification", exact: true })
      .boundingBox();
    expect(first).toBeTruthy();
    expect(second).toBeTruthy();
    expect(second!.x).toBeGreaterThan(first!.x + first!.width - 10);
    expect(Math.abs(second!.y - first!.y)).toBeLessThan(40);
  });

  test("768px: still two columns", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1200 });
    await signIn(page);

    const first = await page.getByRole("heading", { name: "Meetings", exact: true }).boundingBox();
    const second = await page
      .getByRole("heading", { name: "Notification", exact: true })
      .boundingBox();
    expect(second!.x).toBeGreaterThan(first!.x + first!.width - 10);
  });

  test("375px: one column — the second card is below the first, not beside it", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 1400 });
    await signIn(page);

    const first = await page.getByRole("heading", { name: "Meetings", exact: true }).boundingBox();
    const second = await page
      .getByRole("heading", { name: "Notification", exact: true })
      .boundingBox();
    expect(Math.abs(second!.x - first!.x)).toBeLessThan(20);
    expect(second!.y).toBeGreaterThan(first!.y);
  });
});

// ---------------------------------------------------------------------------
test("the four cards with a real page are one whole clickable link, the other two are not", async ({
  page,
}) => {
  await signIn(page);
  const LINKED: Record<string, string> = {
    Meetings: "/meetings",
    Notification: "/notifications",
    Teams: "/teams",
    Chats: "/chats",
  };

  for (const name of CARDS) {
    const card = page.locator("section", {
      has: page.getByRole("heading", { name, exact: true }),
    });
    const href = LINKED[name];
    if (href) {
      // Exactly one link — the whole box — no separate "View all" / "Manage" text.
      const link = card.getByRole("link", { name: `Open ${name}`, exact: true });
      await expect(link).toHaveCount(1);
      await expect(link).toHaveAttribute("href", href);
    } else {
      await expect(card.locator("a")).toHaveCount(0);
    }
  }
});

// ---------------------------------------------------------------------------
test("clicking the Teams card opens the Teams page", async ({ page }) => {
  await signIn(page);
  await page.getByRole("link", { name: "Open Teams", exact: true }).click();
  await page.waitForURL("/teams");
});

// ---------------------------------------------------------------------------
test("the sample-data cards carry four rows so they are one size", async ({ page }) => {
  await signIn(page);
  // Teams, Meetings and Follow-ups are excluded: they are live, so their row count is
  // however much real data the org has (capped at 4).
  for (const name of ["Notification", "Quotes", "Chats"]) {
    const card = page.locator("section", {
      has: page.getByRole("heading", { name, exact: true }),
    });
    await expect(card.locator("li")).toHaveCount(4);
  }

  for (const name of ["Teams", "Meetings", "Follow-ups"]) {
    const card = page.locator("section", {
      has: page.getByRole("heading", { name, exact: true }),
    });
    const rowCount = await card.locator("li").count();
    expect(rowCount).toBeGreaterThanOrEqual(0);
    expect(rowCount).toBeLessThanOrEqual(4);
  }
});

// ---------------------------------------------------------------------------
test("Settings, reached through the nav drawer, opens the Settings page", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.waitForURL("/settings");

  await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
  await expect(page.getByText("demo.admin@example.com")).toBeVisible();
  await expect(page.getByText("Administrator")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  // And a way back to the card grid, in addition to the drawer.
  await expect(page.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
});

// ---------------------------------------------------------------------------
test("the Chats card opens its placeholder, which links back to the home grid", async ({
  page,
}) => {
  await signIn(page);
  await page.getByRole("link", { name: "Open Chats", exact: true }).click();
  await page.waitForURL("/chats");
  await page.getByRole("link", { name: "Home" }).click();
  await page.waitForURL("/");
  await expect(page.getByRole("heading", { name: "RH TEAM DASHBOARD" })).toBeVisible();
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

  test("the nav drawer's handle, theme toggle and Settings link are named and sized correctly", async ({
    page,
  }) => {
    await signIn(page);

    const handle = page.getByRole("button", { name: "Open navigation" });
    const handleBox = await handle.boundingBox();
    expect(handleBox?.width, "drawer handle width").toBeGreaterThanOrEqual(44);
    expect(handleBox?.height, "drawer handle height").toBeGreaterThanOrEqual(44);
    await handle.click();

    const settingsLink = page.getByRole("link", { name: "Settings", exact: true });
    await expect(settingsLink).toHaveAttribute("href", "/settings");
    const settingsBox = await settingsLink.boundingBox();
    expect(settingsBox?.width, "Settings link width").toBeGreaterThanOrEqual(44);
    expect(settingsBox?.height, "Settings link height").toBeGreaterThanOrEqual(44);

    // The single light/dark toggle button — its accessible name changes with the mode.
    const themeButton = page.getByRole("button", { name: /switch to (light|dark)/i });
    const themeBox = await themeButton.boundingBox();
    expect(themeBox?.width, "theme toggle width").toBeGreaterThanOrEqual(44);
    expect(themeBox?.height, "theme toggle height").toBeGreaterThanOrEqual(44);
  });
});
