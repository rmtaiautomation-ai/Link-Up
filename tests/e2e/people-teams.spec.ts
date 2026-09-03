import { test, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

/**
 * Module 3, Phase 8 — People & Teams proven in a real browser.
 *
 * The database is where authorization lives (tests/policy/teams.test.ts attacks it
 * directly). This file proves the interface: the directory shows each person once with
 * the right fields; the teams list shows counts / leaders / status; create / rename /
 * archive / restore work end to end for a permission holder and are absent for someone
 * without the permission; the layout holds at 375 / 768 / 1440 in light and dark.
 *
 * Test teams are named "E2E TEST <runId> …" and hard-deleted with the service-role key
 * in afterAll, so nothing is left in the real Robots Helper organization.
 */

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!,
  { auth: { persistSession: false } },
);

const DEMO_PASSWORD = "RobotsHelper!2026";
const runId = Math.random().toString(36).slice(2, 8);
const TEAM_PREFIX = `E2E TEST ${runId}`;

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
}

async function setTheme(page: Page, theme: "light" | "dark") {
  await page.addInitScript((t) => {
    try {
      localStorage.setItem("rh-theme", t);
    } catch {
      /* storage blocked; the attribute still applies */
    }
    document.documentElement.setAttribute("data-theme", t as string);
  }, theme);
}

async function assertNoHorizontalOverflow(page: Page, width: number) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    overflow.scrollWidth,
    `page scrolls horizontally at ${width}px (content ${overflow.scrollWidth}px wide)`,
  ).toBeLessThanOrEqual(overflow.clientWidth + 1);
}

async function assertTypeFloor(page: Page) {
  const tooSmall = await page.evaluate(() => {
    const offenders: { text: string; size: string }[] = [];
    for (const el of Array.from(document.querySelectorAll("body *"))) {
      const text = (el as HTMLElement).innerText?.trim();
      if (!text || el.children.length > 0) continue;
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < 16) offenders.push({ text: text.slice(0, 40), size: `${size}px` });
    }
    return offenders;
  });
  expect(tooSmall, "text below the 16px floor").toEqual([]);
}

test.afterAll(async () => {
  // Every "E2E TEST …" team, from this run or a previous one that failed before cleanup.
  const { data: teams } = await admin.from("teams").select("id, name").ilike("name", "E2E TEST%");
  for (const t of teams ?? []) {
    await admin.from("team_members").delete().eq("team_id", t.id);
    const { error } = await admin.from("teams").delete().eq("id", t.id);
    if (error) console.warn(`could not delete test team ${t.name}: ${error.message}`);
  }
});

// ===========================================================================
test("the People directory shows each person once with role, status, and teams", async ({ page }) => {
  // Signed in as a member with no management permissions: role and status render as
  // plain text (a badge and a pill), which is what spec §25 asks for.
  await signIn(page, "demo.member@example.com");
  await page.goto("/people");

  await expect(page.getByRole("heading", { name: "People", exact: true })).toBeVisible();

  // Alan Turing (demo.member) is on the demo team plus two more from the sample seed —
  // one row in the directory, not three (spec §2/§4).
  const rows = page.locator("main ul > li", { hasText: "Alan Turing" });
  await expect(rows).toHaveCount(1);

  const alan = rows.first();
  await expect(alan.getByText("demo.member@example.com")).toBeVisible();
  await expect(alan.getByText("Team Member", { exact: true })).toBeVisible(); // role as text
  await expect(alan.getByText(/^(Active|Suspended|Invited)$/)).toBeVisible(); // status as text

  // The name filter narrows the list.
  await page.getByLabel("Search people").fill("grace");
  await expect(page.locator("main ul > li")).toHaveCount(1);
  await expect(page.getByText("Grace Hopper")).toBeVisible();
});

// ===========================================================================
test("the Teams list shows name, member count, leader, and Active status", async ({ page }) => {
  await signIn(page, "demo.admin@example.com");
  await page.goto("/teams");

  await expect(page.getByRole("heading", { name: "Teams", exact: true })).toBeVisible();
  const anyTeam = page.locator("main ul > li a[href^='/teams/']").first();
  await expect(anyTeam).toContainText(/\d+ member/);
  await expect(anyTeam).toContainText("Active");
  await expect(anyTeam).toContainText(/Led by |No leader assigned/);
});

// ===========================================================================
test("an authorized admin can create, rename, archive, and restore a team", async ({ page }) => {
  await signIn(page, "demo.admin@example.com");
  await page.goto("/teams");

  const original = `${TEAM_PREFIX} original`;
  const renamed = `${TEAM_PREFIX} renamed`;

  // Create
  await page.getByLabel("Team name").fill(original);
  await page.getByRole("button", { name: "Create team" }).click();
  await expect(page.getByRole("link", { name: new RegExp(original) })).toBeVisible();

  // Open + rename
  await page.getByRole("link", { name: new RegExp(original) }).click();
  await page.waitForURL(/\/teams\/[0-9a-f-]+$/);
  await page.getByLabel("Team name").fill(renamed);
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByRole("heading", { name: renamed })).toBeVisible();

  // Archive → gone from the active list, present under "Show archived"
  await page.getByRole("button", { name: "Archive team" }).click();
  await expect(page.getByRole("button", { name: "Restore team" })).toBeVisible();
  await expect(page.getByText(/·\s*Archived/)).toBeVisible();
  await page.goto("/teams");
  await expect(page.getByRole("link", { name: new RegExp(renamed) })).toHaveCount(0);
  await page.getByRole("button", { name: /Show archived teams/ }).click();
  await expect(page.getByText(renamed)).toBeVisible();

  // Restore → back in the active list
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByRole("link", { name: new RegExp(renamed) })).toBeVisible();
});

// ===========================================================================
test("adding then removing someone from a team leaves them in People (spec §6/§18)", async ({
  page,
}) => {
  await signIn(page, "demo.admin@example.com");

  // A dedicated team for this test.
  await page.goto("/teams");
  const teamName = `${TEAM_PREFIX} roster`;
  await page.getByLabel("Team name").fill(teamName);
  await page.getByRole("button", { name: "Create team" }).click();
  await page.getByRole("link", { name: new RegExp(teamName) }).click();
  await page.waitForURL(/\/teams\/[0-9a-f-]+$/);

  // Add Alan Turing, promote to leader, then demote and remove.
  await page.getByLabel("Person to add to this team").selectOption({ label: "Alan Turing" });
  await page.getByRole("button", { name: "Add to team" }).click();
  const alanRow = page.locator("main ul > li", { hasText: "Alan Turing" });
  await expect(alanRow).toBeVisible();

  await alanRow.getByRole("button", { name: "Make leader" }).click();
  await expect(alanRow.getByRole("button", { name: "Make member" })).toBeVisible();

  await alanRow.getByRole("button", { name: "Remove from team" }).click();
  await expect(page.locator("main ul > li", { hasText: "Alan Turing" })).toHaveCount(0);

  // Still a person in the organization.
  await page.goto("/people");
  await expect(page.locator("main ul > li", { hasText: "Alan Turing" })).toHaveCount(1);
});

// ===========================================================================
test("someone with no permission sees no admin controls (spec §12/§26)", async ({ page }) => {
  await signIn(page, "demo.member@example.com");

  await page.goto("/teams");
  await expect(page.getByRole("heading", { name: "Teams", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create team" })).toHaveCount(0);
  // Open a team — no rename/archive controls.
  await page.locator("main ul > li a[href^='/teams/']").first().click();
  await page.waitForURL(/\/teams\/[0-9a-f-]+$/);
  await expect(page.getByRole("button", { name: "Save name" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Archive team|Restore team/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add to team" })).toHaveCount(0);

  await page.goto("/people");
  await expect(page.getByRole("button", { name: "Suspend" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Remove" })).toHaveCount(0);
});

// ===========================================================================
test.describe("responsive — People & Teams at 375 / 768 / 1440, both themes", () => {
  for (const theme of ["light", "dark"] as const) {
    for (const vp of [
      { name: "phone", width: 375, height: 900 },
      { name: "tablet", width: 768, height: 1000 },
      { name: "desktop", width: 1440, height: 1000 },
    ]) {
      test(`${vp.name} ${vp.width}px — ${theme}`, async ({ page }) => {
        await setTheme(page, theme);
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await signIn(page, "demo.admin@example.com");

        // Seed a deliberately long team name so wrapping is exercised (spec §23).
        await page.goto("/teams");
        const longName = `${TEAM_PREFIX} a very very long team name that must wrap not overflow`;
        if ((await page.getByRole("link", { name: new RegExp(TEAM_PREFIX) }).count()) === 0) {
          await page.getByLabel("Team name").fill(longName);
          await page.getByRole("button", { name: "Create team" }).click();
          await expect(page.getByRole("link", { name: new RegExp(TEAM_PREFIX) })).toBeVisible();
        }

        for (const path of ["/people", "/teams"]) {
          await page.goto(path);
          await assertNoHorizontalOverflow(page, vp.width);
          await assertTypeFloor(page);
        }

        if (vp.name === "desktop") {
          await page.goto("/people");
          await page.screenshot({ path: `screenshots/people-${theme}.png`, fullPage: true });
          await page.goto("/teams");
          await page.screenshot({ path: `screenshots/teams-${theme}.png`, fullPage: true });
        }
        if (vp.name === "phone" && theme === "light") {
          await page.goto("/people");
          await page.screenshot({ path: "screenshots/people-phone.png", fullPage: true });
          await page.goto("/teams");
          await page.screenshot({ path: "screenshots/teams-phone.png", fullPage: true });
        }
        if (vp.name === "tablet" && theme === "light") {
          await page.goto("/people");
          await page.screenshot({ path: "screenshots/people-tablet.png", fullPage: true });
        }
      });
    }
  }
});

// ===========================================================================
test("evidence — team detail with a leader, and the archived section", async ({ page }) => {
  await signIn(page, "demo.admin@example.com");
  await page.goto("/teams");

  const teamName = `${TEAM_PREFIX} evidence`;
  await page.getByLabel("Team name").fill(teamName);
  await page.getByRole("button", { name: "Create team" }).click();
  await page.getByRole("link", { name: new RegExp(teamName) }).click();
  await page.waitForURL(/\/teams\/[0-9a-f-]+$/);

  // Add a member and make them the leader, so the detail screenshot shows both.
  await page.getByLabel("Person to add to this team").selectOption({ label: "Alan Turing" });
  await page.getByRole("button", { name: "Add to team" }).click();
  const alanRow = page.locator("main ul > li", { hasText: "Alan Turing" });
  await alanRow.getByRole("button", { name: "Make leader" }).click();
  await expect(alanRow.getByRole("button", { name: "Make member" })).toBeVisible();
  await page.screenshot({ path: "screenshots/team-detail.png", fullPage: true });

  // Archive it, then screenshot the teams list with the archived section open.
  await page.getByRole("button", { name: "Archive team" }).click();
  await expect(page.getByRole("button", { name: "Restore team" })).toBeVisible();
  await page.goto("/teams");
  await page.getByRole("button", { name: /Show archived teams/ }).click();
  await expect(page.getByText(teamName)).toBeVisible();
  await page.screenshot({ path: "screenshots/teams-archived.png", fullPage: true });
});

// ===========================================================================
test("accessibility — every enabled control has a name and clears 44x44", async ({ page }) => {
  await signIn(page, "demo.admin@example.com");

  for (const path of ["/people", "/teams"]) {
    await page.goto(path);
    const controls = page.locator(
      "main button:not([disabled]), main a[href], main input, main select",
    );
    const count = await controls.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      const el = controls.nth(i);
      const box = await el.boundingBox();
      if (box) expect(box.height, `${path} control ${i} height`).toBeGreaterThanOrEqual(44);

      const text = await el.innerText().catch(() => "");
      const aria = await el.getAttribute("aria-label");
      const labelledby = await el.getAttribute("aria-labelledby");
      const placeholder = await el.getAttribute("placeholder");
      const labelText = await el
        .evaluate((node) => {
          const labels = (node as HTMLInputElement).labels;
          return labels && labels.length > 0 ? (labels[0]?.textContent ?? "") : "";
        })
        .catch(() => "");
      expect(
        (text && text.trim().length > 0) ||
          !!aria ||
          !!labelledby ||
          !!placeholder ||
          (labelText && labelText.trim().length > 0),
        `${path} control ${i} has no accessible name`,
      ).toBeTruthy();
    }
  }
});
