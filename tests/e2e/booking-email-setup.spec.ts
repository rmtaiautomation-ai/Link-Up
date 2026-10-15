import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { buildWorld, tearDownWorld, type World } from "../policy/fixtures";
import { signInQa } from "./qa-auth";

let world: World;
test.beforeAll(async () => { world = await buildWorld(); });
test.afterAll(async () => { if (world) await tearDownWorld(); });

test("Admin can inspect disabled email setup while SQL activation is pending", async ({ page }) => {
  await signInQa(page, world.administrator.email, "TestPassw0rd!never-used-in-production");
  await page.goto("/settings"); await page.getByRole("link", { name: "Booking email delivery", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Booking email delivery", exact: true })).toBeVisible();
  await expect(page.getByText(/Sending mode:/)).toContainText("off");
  await expect(page.getByText(/Email job storage is unavailable|No booking email jobs recorded yet/)).toBeVisible();
});
test("ordinary member cannot inspect email job records", async ({ page }) => {
  await signInQa(page, world.teamMember.email, "TestPassw0rd!never-used-in-production");
  await page.goto("/settings/booking-emails");
  await expect(page.getByText("Only administrators can view booking email delivery.")).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
});
test("scheduler and delivery routes remain protected without browser authentication", async ({ request }) => {
  const cron = await request.post("/api/cron/booking-emails"); expect(cron.status()).toBe(401);
  const webhook = await request.post("/api/webhooks/resend", { data: { type: "email.delivered" } });
  expect([401, 503]).toContain(webhook.status());
});
test("email preview remains readable on phone and desktop", async ({ page }) => {
  const html = readFileSync("output/module12/booking-email-preview.html", "utf8");
  for (const width of [375, 720]) {
    await page.setViewportSize({ width, height: 900 }); await page.setContent(html);
    await expect(page.getByRole("heading", { name: "Thank you for booking with Robots Helper" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Join meeting", exact: true })).toHaveAttribute("href", /guest\/meeting\/qa-preview-booking$/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `output/module12/booking-email-preview-${width}.png`, fullPage: true });
  }
});
