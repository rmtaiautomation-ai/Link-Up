import { test, expect, type Page } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

/**
 * The nav drawer (components/NavDrawer.tsx) — the app's only navigation, on every
 * authenticated page.
 *
 * `fixed` and off-canvas by default, so it never takes width away from the page (proven
 * generically for "/" by responsive.spec.ts and dashboard.spec.ts). This file covers the
 * drawer's own behaviour: the always-visible handle opens/closes it (click, for touch and
 * keyboard), hovering opens it for a mouse, Escape and an outside click close it, its five
 * links and Settings go to the right place, and — the point of making it `inert` while
 * closed — its "Home" link never collides with a page's own same-named link.
 */

const DEMO_PASSWORD = "RobotsHelper!2026";

async function signIn(page: Page, email = "demo.admin@example.com", password = DEMO_PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
}

const handle = (page: Page) => page.getByRole("button", { name: /(open|close) navigation/i });

// ---------------------------------------------------------------------------
test("closed by default: the panel is off-canvas, inert, and its links are not reachable by role", async ({
  page,
}) => {
  await signIn(page);

  const panel = page.locator("#nav-drawer-panel");
  await expect(panel).toHaveAttribute("aria-hidden", "true");

  // Not findable by role while closed — proves it cannot collide with, say, the Chats
  // placeholder page's own "Home" link once you're two clicks deep in the app.
  await expect(page.getByRole("link", { name: "Home", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Settings", exact: true })).toHaveCount(0);
});

// ---------------------------------------------------------------------------
test("clicking the handle pins the drawer open; the pin holds even once the mouse leaves", async ({
  page,
}) => {
  await signIn(page);

  await expect(handle(page)).toHaveAttribute("aria-expanded", "false");
  await handle(page).click();
  await expect(handle(page)).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#nav-drawer-panel")).toHaveAttribute("aria-hidden", "false");
  await expect(page.getByRole("link", { name: "Home", exact: true })).toBeVisible();

  // Moving the mouse away only clears the hover-open; the click pinned it open regardless.
  await page.mouse.move(900, 500);
  await expect(page.locator("#nav-drawer-panel")).toHaveAttribute("aria-hidden", "false");

  // Re-activating the handle via keyboard (no mouse movement, so no hover involved) is
  // what actually unpins it.
  await page.keyboard.press("Enter");
  await expect(handle(page)).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("#nav-drawer-panel")).toHaveAttribute("aria-hidden", "true");
});

// ---------------------------------------------------------------------------
test("hovering the handle opens the drawer without a click", async ({ page }) => {
  await signIn(page);

  await handle(page).hover();
  await expect(page.locator("#nav-drawer-panel")).toHaveAttribute("aria-hidden", "false");

  // Move away — an unpinned, hover-only open closes again.
  await page.mouse.move(600, 400);
  await expect(page.locator("#nav-drawer-panel")).toHaveAttribute("aria-hidden", "true");
});

// ---------------------------------------------------------------------------
test("Escape closes a pinned-open drawer and returns focus to the handle", async ({ page }) => {
  await signIn(page);

  await handle(page).click();
  await expect(page.locator("#nav-drawer-panel")).toHaveAttribute("aria-hidden", "false");

  await page.keyboard.press("Escape");
  await expect(page.locator("#nav-drawer-panel")).toHaveAttribute("aria-hidden", "true");
  await expect(handle(page)).toBeFocused();
});

// ---------------------------------------------------------------------------
test("clicking outside a pinned-open drawer closes it", async ({ page }) => {
  await signIn(page);

  await handle(page).click();
  await expect(page.locator("#nav-drawer-panel")).toHaveAttribute("aria-hidden", "false");

  // Anywhere well clear of the drawer's own 256px-wide hover zone.
  await page.mouse.click(900, 500);
  await expect(page.locator("#nav-drawer-panel")).toHaveAttribute("aria-hidden", "true");
});

// ---------------------------------------------------------------------------
test("each drawer link goes to the right page, and closes the drawer behind it", async ({ page }) => {
  await signIn(page);

  const DESTINATIONS: { label: string; href: string; heading: string }[] = [
    { label: "Meetings", href: "/meetings", heading: "Meetings" },
    { label: "Notifications", href: "/notifications", heading: "Notifications" },
    { label: "Teams", href: "/teams", heading: "Teams" },
    { label: "Chats", href: "/chats", heading: "Chats" },
  ];

  for (const { label, href, heading } of DESTINATIONS) {
    await page.goto("/");
    await handle(page).click();
    await page.getByRole("link", { name: label, exact: true }).click();
    await page.waitForURL(href);
    await expect(page.getByRole("heading", { name: heading, exact: true }).first()).toBeVisible();
    // The drawer closed itself on navigation — its "Home" link is not a second match for
    // the page's own back link.
    await expect(page.locator("#nav-drawer-panel")).toHaveAttribute("aria-hidden", "true");
    await expect(page.getByRole("link", { name: "Home", exact: true })).toHaveCount(1);
  }
});

// ---------------------------------------------------------------------------
test("the active page's own link carries aria-current", async ({ page }) => {
  await signIn(page);
  await handle(page).click();
  await expect(page.getByRole("link", { name: "Home", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByRole("link", { name: "Meetings", exact: true })).not.toHaveAttribute(
    "aria-current",
    "page",
  );
});

// ---------------------------------------------------------------------------
test("the theme toggle inside the drawer still switches the rendered colours", async ({ page }) => {
  await signIn(page);
  await handle(page).click();

  const toggle = page.getByRole("button", { name: /switch to light/i });
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});
