import { test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

/**
 * Module 2, Phase 9 — screenshot evidence for the Completion Report (spec §23).
 *
 * tests/e2e/responsive.spec.ts already screenshots "/" per viewport/theme, but it does
 * so signed in as a throwaway policy-test fixture with no Module 2 data attached —
 * correct for proving "no overflow, 16px floor" generically, but it under-sells the
 * Dashboard (Team and Recent Chats render as empty, not because they are broken, but
 * because that particular account has no rows). This file captures the SAME six
 * combinations signed in as demo.admin, whose seeded data exercises all seven sections
 * at once, plus both required Smart Overview states (spec §4 / Definition of Done).
 */

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!,
  { auth: { persistSession: false } },
);

const DEMO_PASSWORD = "RobotsHelper!2026";
const TEST_PASSWORD = "TestPassw0rd!never-used-in-production";
const runId = Math.random().toString(36).slice(2, 10);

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

let caughtUpEmail: string;

test.beforeAll(async () => {
  // A genuinely empty org is the only way to capture the true "You're all caught up"
  // state — every demo account shares the same org-wide unacknowledged booking. Named
  // and slugged for presentable evidence while keeping the rh-test-* pattern
  // dev_purge_test_data matches on for cleanup — only the slug/email prefix matters to
  // it, never the display name.
  const { data: org } = await admin
    .from("organizations")
    .insert({ name: "Robots Helper (sample org)", slug: `rh-test-evidence-${runId}` })
    .select("id")
    .single();

  caughtUpEmail = `rh-test-evidence-${runId}@example.com`;
  const { data: user } = await admin.auth.admin.createUser({
    email: caughtUpEmail,
    password: TEST_PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: "Sample User" },
  });

  await admin
    .from("org_members")
    .insert({ org_id: org!.id, user_id: user!.user!.id, role: "administrator", status: "active" });
});

test.afterAll(async () => {
  await admin.rpc("dev_purge_test_data");
});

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

test("dashboard evidence — Needs Attention populated", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, "demo.admin@example.com", DEMO_PASSWORD);
  await page.screenshot({ path: "screenshots/dashboard-needs-attention-populated.png" });
});

test("dashboard evidence — Needs Attention caught up", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, caughtUpEmail, TEST_PASSWORD);
  await page.screenshot({ path: "screenshots/dashboard-needs-attention-caught-up.png" });
});
