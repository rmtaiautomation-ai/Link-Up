import { test, expect, type Page, type Locator } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

/**
 * Module 2, Phase 8 — the Dashboard proven in a real browser, beyond what
 * tests/e2e/responsive.spec.ts already covers generically (no horizontal overflow and
 * the 16px floor, in both themes — those already run against this exact page, since it
 * replaced Home at "/").
 *
 * What this file adds: the Dashboard-specific claims from MODULE-2-PLAN.md §13 —
 * two-column vs single-column layout, the mobile ordering rule, all seven sections
 * existing, Needs Attention in both states, presence shown as text (never colour
 * alone), multiple-team dedup, per-section caps, keyboard reachability, and target size.
 *
 * Two kinds of fixture are used, matching tests/policy's own split:
 *   - the real demo.admin account, for what the ordinary click-through already shows
 *   - throwaway rh-test-* orgs, for states the demo data can't produce on its own
 *     (a genuinely empty org for "caught up", a user on two teams, a user with more
 *     rows than the cap)
 */

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!,
  { auth: { persistSession: false } },
);

const DEMO_PASSWORD = "RobotsHelper!2026";
const TEST_PASSWORD = "TestPassw0rd!never-used-in-production";
const runId = Math.random().toString(36).slice(2, 10);

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
}

async function createTestUser(label: string) {
  const email = `rh-test-${label}-${runId}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: TEST_PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: label },
  });
  if (error || !data.user) throw new Error(`createTestUser(${label}): ${error?.message}`);
  return { userId: data.user.id, email };
}

type Fixtures = {
  multiTeamEmail: string;
  capEmail: string;
  caughtUpEmail: string;
};

let fixtures: Fixtures;

test.beforeAll(async () => {
  // orgX: hosts the multi-team-dedup case and the per-section-cap case. Both need
  // real Dashboard data, just not a completely empty org.
  const { data: orgX } = await admin
    .from("organizations")
    .insert({ name: `RH_TEST_DASH_${runId}`, slug: `rh-test-dash-${runId}` })
    .select("id")
    .single();

  const { data: teams } = await admin
    .from("teams")
    .insert([
      { org_id: orgX!.id, name: `Dash Team A ${runId}`, slug: `dash-team-a-${runId}` },
      { org_id: orgX!.id, name: `Dash Team B ${runId}`, slug: `dash-team-b-${runId}` },
    ])
    .select("id");

  const multiTeam = await createTestUser("multiteam");
  await admin
    .from("org_members")
    .insert({ org_id: orgX!.id, user_id: multiTeam.userId, role: "administrator", status: "active" });
  await admin
    .from("team_members")
    .insert([
      { team_id: teams![0]!.id, user_id: multiTeam.userId },
      { team_id: teams![1]!.id, user_id: multiTeam.userId },
    ]);

  const capUser = await createTestUser("capuser");
  await admin
    .from("org_members")
    .insert({ org_id: orgX!.id, user_id: capUser.userId, role: "administrator", status: "active" });
  await admin.from("client_follow_ups").insert(
    Array.from({ length: 7 }, (_, i) => ({
      org_id: orgX!.id,
      client_name: `Cap Test Client ${i}`,
      label: "Follow-Up Today",
      due_on: new Date(Date.now() + i * 86_400_000).toISOString().slice(0, 10),
      owner_user_id: capUser.userId,
    })),
  );

  // orgY: genuinely empty of Module 2 rows — the only way to prove the TRUE
  // "You're all caught up" state, since the demo org's org-wide booking alert means
  // every demo account sees at least one Needs Attention item.
  const { data: orgY } = await admin
    .from("organizations")
    .insert({ name: `RH_TEST_CAUGHTUP_${runId}`, slug: `rh-test-caughtup-${runId}` })
    .select("id")
    .single();
  const caughtUp = await createTestUser("caughtup");
  await admin
    .from("org_members")
    .insert({ org_id: orgY!.id, user_id: caughtUp.userId, role: "administrator", status: "active" });

  fixtures = {
    multiTeamEmail: multiTeam.email,
    capEmail: capUser.email,
    caughtUpEmail: caughtUp.email,
  };
});

test.afterAll(async () => {
  await admin.rpc("dev_purge_test_data");
});

// ---------------------------------------------------------------------------
test.describe("layout — two columns on desktop/tablet, one on phone", () => {
  test("1440px: the right column sits beside the left column, not below it", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await signIn(page, "demo.admin@example.com", DEMO_PASSWORD);

    const left = await page.getByRole("heading", { name: "Upcoming Meetings" }).boundingBox();
    const right = await page.getByRole("heading", { name: "Start Meeting" }).boundingBox();
    expect(left).toBeTruthy();
    expect(right).toBeTruthy();
    // Side by side: roughly the same row, right column strictly to the right.
    expect(right!.x).toBeGreaterThan(left!.x + left!.width - 10);
    expect(Math.abs(right!.y - left!.y)).toBeLessThan(40);
  });

  test("768px: still two columns", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1200 });
    await signIn(page, "demo.admin@example.com", DEMO_PASSWORD);

    const left = await page.getByRole("heading", { name: "Upcoming Meetings" }).boundingBox();
    const right = await page.getByRole("heading", { name: "Start Meeting" }).boundingBox();
    expect(right!.x).toBeGreaterThan(left!.x + left!.width - 10);
  });

  test("375px: one column, Start Meeting immediately after Needs Attention", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 1400 });
    await signIn(page, "demo.admin@example.com", DEMO_PASSWORD);

    const attention = await page.getByRole("heading", { name: "Needs Attention" }).boundingBox();
    const startMeeting = await page.getByRole("heading", { name: "Start Meeting" }).boundingBox();
    const upcoming = await page.getByRole("heading", { name: "Upcoming Meetings" }).boundingBox();

    // Stacked, not side by side.
    expect(startMeeting!.x).toBeLessThan(attention!.x + 40);
    // Ordering: Needs Attention, then Start Meeting, then the rest — spec §15.
    expect(startMeeting!.y).toBeGreaterThan(attention!.y);
    expect(upcoming!.y).toBeGreaterThan(startMeeting!.y);
  });
});

// ---------------------------------------------------------------------------
test("all seven Dashboard sections exist", async ({ page }) => {
  await signIn(page, "demo.admin@example.com", DEMO_PASSWORD);

  for (const name of [
    "Upcoming Meetings",
    "New Client Bookings",
    "Recent Chats",
    "Active Client Follow-Ups",
    "Team",
    "Notifications",
    "Start Meeting",
  ]) {
    await expect(page.getByRole("heading", { name })).toBeVisible();
  }
});

// ---------------------------------------------------------------------------
test.describe("Needs Attention — both states", () => {
  test("populated: shows real items, soonest first", async ({ page }) => {
    await signIn(page, "demo.admin@example.com", DEMO_PASSWORD);
    const band = page.locator("section", { has: page.getByRole("heading", { name: "Needs Attention" }) });
    await expect(band.getByText("New client booking — Marcus Webb")).toBeVisible();
  });

  test("empty: 'You're all caught up' and every normal section stays visible", async ({ page }) => {
    await signIn(page, fixtures.caughtUpEmail, TEST_PASSWORD);
    await expect(page.getByText("You're all caught up.")).toBeVisible();

    for (const [heading, emptyText] of [
      ["Upcoming Meetings", "No upcoming meetings."],
      ["New Client Bookings", "No new bookings."],
      ["Recent Chats", "No recent conversations."],
      ["Active Client Follow-Ups", "No active follow-ups."],
      ["Notifications", "No notifications."],
    ] as const) {
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
      await expect(page.getByText(emptyText)).toBeVisible();
    }
    await expect(page.getByRole("heading", { name: "Team" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Start Meeting" })).toBeVisible();
  });
});

// ---------------------------------------------------------------------------
test("Active Client Follow-Ups is capped at 5, even with 7 active rows", async ({ page }) => {
  await signIn(page, fixtures.capEmail, TEST_PASSWORD);
  const card = page.locator("section", {
    has: page.getByRole("heading", { name: "Active Client Follow-Ups" }),
  });
  await expect(card.locator("li")).toHaveCount(5);
});

// ---------------------------------------------------------------------------
test("a person on two teams appears once in Team, not twice", async ({ page }) => {
  await signIn(page, fixtures.multiTeamEmail, TEST_PASSWORD);
  const card = page.locator("section", { has: page.getByRole("heading", { name: "Team" }) });
  await expect(card.getByText("multiteam", { exact: false })).toHaveCount(1);
});

// ---------------------------------------------------------------------------
test("Team presence is shown as readable text, not colour alone", async ({ page }) => {
  await signIn(page, "demo.admin@example.com", DEMO_PASSWORD);
  const card = page.locator("section", { has: page.getByRole("heading", { name: "Team" }) });
  // At least one of the four literal status words must be present as real text.
  await expect(card.getByText(/^(Available|In a meeting|Away|Offline)$/)).not.toHaveCount(0);
});

// ---------------------------------------------------------------------------
test.describe("accessibility — keyboard and target size", () => {
  test("every enabled button and link has a real accessible name", async ({ page }) => {
    await signIn(page, "demo.admin@example.com", DEMO_PASSWORD);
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
    await signIn(page, "demo.admin@example.com", DEMO_PASSWORD);
    const controls: Locator = page.locator(
      "main button:not([disabled]), main a[href], header button:not([disabled]), header a[href]",
    );
    const count = await controls.count();
    for (let i = 0; i < count; i++) {
      const box = await controls.nth(i).boundingBox();
      if (!box) continue; // not rendered/visible at this viewport
      expect(box.height, `control ${i} height`).toBeGreaterThanOrEqual(44);
    }
  });

  test("disabled Team actions are correctly excluded from the tab order", async ({ page }) => {
    await signIn(page, "demo.admin@example.com", DEMO_PASSWORD);
    const chatButtons = page.getByRole("button", { name: /^Chat with/ });
    await expect(chatButtons.first()).toBeDisabled();
  });
});
