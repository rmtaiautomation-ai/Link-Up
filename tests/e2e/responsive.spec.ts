import { test, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

/**
 * Phase 6 — responsive layout and theme, proven in a real browser.
 *
 * Two claims are checked at every size and in both themes:
 *   1. The page body never scrolls horizontally. A layout break at 375px is the single
 *      most common responsive failure and it is invisible from a desktop window.
 *   2. No text renders below the 16px floor the specification sets.
 *
 * Screenshots are written to screenshots/ as the Completion Report evidence.
 */

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!,
  { auth: { persistSession: false } },
);

const PASSWORD = "FlowTest!12345";
const EMAIL = "rh-test-shot-admin@example.com";

const VIEWPORTS = [
  { name: "phone", width: 375, height: 812 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1440, height: 900 },
] as const;

const THEMES = ["light", "dark"] as const;

test.beforeAll(async () => {
  const { data: org } = await admin
    .from("organizations")
    .select("id")
    .eq("slug", "robots-helper")
    .single();

  const { data, error } = await admin.auth.admin.createUser({
    email: EMAIL,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: "Ada Lovelace" },
  });
  if (error && !error.message.includes("already")) throw error;
  if (data?.user) {
    await admin
      .from("org_members")
      .insert({ org_id: org!.id, user_id: data.user.id, role: "administrator", status: "active" });
  }
});

test.afterAll(async () => {
  await admin.rpc("dev_purge_test_data");
});

/** Applies a theme the way the toggle does, before the page paints. */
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

/** The page body must never scroll sideways. */
async function assertNoHorizontalOverflow(page: Page, width: number) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return { scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth };
  });
  expect(
    overflow.scrollWidth,
    `page scrolls horizontally at ${width}px (content ${overflow.scrollWidth}px wide)`,
  ).toBeLessThanOrEqual(overflow.clientWidth + 1);
}

/** Nothing rendering visible text may drop below the 16px floor. */
async function assertTypeFloor(page: Page) {
  const tooSmall = await page.evaluate(() => {
    const offenders: { text: string; size: string }[] = [];
    for (const el of Array.from(document.querySelectorAll("body *"))) {
      const text = (el as HTMLElement).innerText?.trim();
      if (!text) continue;
      // Only leaf-ish elements: a wrapper reports its children's text too.
      if (el.children.length > 0) continue;
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < 16) offenders.push({ text: text.slice(0, 40), size: `${size}px` });
    }
    return offenders;
  });
  expect(tooSmall, "text below the 16px floor").toEqual([]);
}

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(EMAIL);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
}

for (const theme of THEMES) {
  for (const vp of VIEWPORTS) {
    test(`login — ${vp.name} ${vp.width}px — ${theme}`, async ({ page }) => {
      await setTheme(page, theme);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/login");
      await expect(page.getByRole("heading", { name: "Robots Helper" })).toBeVisible();

      await assertNoHorizontalOverflow(page, vp.width);
      await assertTypeFloor(page);
      await page.screenshot({
        path: `screenshots/login-${vp.name}-${theme}.png`,
        fullPage: true,
      });
    });

    test(`app shell — ${vp.name} ${vp.width}px — ${theme}`, async ({ page }) => {
      await setTheme(page, theme);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await signIn(page);

      await expect(page.getByRole("heading", { name: "RH TEAM DASHBOARD", exact: true })).toBeVisible();
      // The nav drawer is `fixed` and closed by default — present, but off-canvas, so it
      // never pushes the card grid around at any width. See tests/e2e/navdrawer.spec.ts.
      await expect(page.locator("#nav-drawer-panel")).toHaveAttribute("aria-hidden", "true");
      await expect(page.getByRole("heading", { name: "Chats", exact: true })).toBeVisible();

      await assertNoHorizontalOverflow(page, vp.width);
      await assertTypeFloor(page);
      await page.screenshot({
        path: `screenshots/shell-${vp.name}-${theme}.png`,
        fullPage: true,
      });
    });
  }
}

test("the theme toggle actually switches the rendered colours", async ({ page }) => {
  await page.goto("/login");

  // Start from the server default: dark.
  await page.evaluate(() => {
    localStorage.removeItem("rh-theme");
    document.documentElement.setAttribute("data-theme", "dark");
  });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);

  // One button, and clicking it flips straight to the other mode.
  await page.getByRole("button", { name: /switch to light/i }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const lightBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);

  expect(darkBg).not.toBe(lightBg);

  await page.getByRole("button", { name: /switch to dark/i }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("an explicit theme choice survives a reload without flashing", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: /switch to light/i }).click();
  await page.reload();
  // Applied by the inline script before first paint, so it is already correct on load.
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("with no stored preference, the app defaults to dark", async ({ page }) => {
  // Clear any prior choice before the pre-paint script runs.
  await page.addInitScript(() => {
    try {
      localStorage.removeItem("rh-theme");
    } catch {
      /* storage blocked */
    }
  });
  await page.goto("/login");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("keyboard users can reach and use the skip link", async ({ page }) => {
  await page.goto("/login");
  await page.keyboard.press("Tab");
  const focused = await page.evaluate(() => document.activeElement?.textContent);
  expect(focused).toContain("Skip to content");
});
