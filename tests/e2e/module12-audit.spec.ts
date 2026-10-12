import { expect, test } from "@playwright/test";
import { admin, buildWorld, tearDownWorld, type World } from "../policy/fixtures";
import { signInQa } from "./qa-auth";

const PASSWORD = "TestPassw0rd!never-used-in-production";
let world: World;
let unenrolledEmail = "";
let nonmemberEmail = "";
const routes = ["/", "/people", "/teams", "/chats", "/meetings", "/meetings/clients", "/notifications", "/settings", "/settings/audit", "/settings/integrations"];
test.use({ screenshot: "off" });

test.beforeAll(async () => {
  world = await buildWorld();
  unenrolledEmail = `rh-test-m12-unenrolled-${world.runId}@example.com`;
  nonmemberEmail = `rh-test-m12-nonmember-${world.runId}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({ email: unenrolledEmail, password: PASSWORD, email_confirm: true });
  if (error || !data.user) throw new Error("Could not create the dedicated unenrolled QA administrator.");
  const { error: membershipError } = await admin.from("org_members")
    .insert({ org_id: world.orgAId, user_id: data.user.id, role: "administrator", status: "active" });
  if (membershipError) throw new Error("Could not create the unenrolled QA membership.");
  const { error: nonmemberError } = await admin.auth.admin.createUser({
    email: nonmemberEmail, password: PASSWORD, email_confirm: true,
  });
  if (nonmemberError) throw new Error("Could not create the dedicated nonmember QA account.");
});
test.afterAll(async () => { if (world) await tearDownWorld(); });

test("anonymous direct URLs cannot reach internal pages", async ({ page }) => {
  for (const route of routes) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
  }
});

test("administrator signs in without MFA and saved MFA links return to the app", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Continue with Google" })).toHaveCount(0);
  await page.getByLabel("Email address").fill(unenrolledEmail);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
  await page.goto("/people");
  await expect(page).toHaveURL(/\/people$/);
  for (const route of ["/mfa-setup", "/mfa-challenge"]) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
  }
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 });
  await page.goto("/people");
  await expect(page).toHaveURL(/\/login/);
});

test("authenticated person without membership is sent to the contact-admin screen", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(nonmemberEmail);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/no-access$/, { timeout: 15_000 });
  await expect(page.getByRole("heading", { name: "No access" })).toBeVisible();
  await expect(page.getByText("You don't have access to Robots Helper yet.")).toBeVisible();
  await expect(page.getByText("Please contact your administrator to request access.", { exact: false })).toBeVisible();
});

for (const width of [375, 768, 1440]) {
  for (const theme of ["light", "dark"] as const) {
    test(`Primary Admin application areas ${width}px ${theme}`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width, height: 1000 });
      await page.addInitScript((value) => localStorage.setItem("rh-theme", value), theme);
      const browserErrors: string[] = [];
      page.on("pageerror", (error) => browserErrors.push(error.message));
      await signInQa(page, world.primaryAdmin.email, PASSWORD);
      for (const route of routes) {
        const response = await page.goto(route);
        expect(response?.status(), route).toBeLessThan(400);
        await expect(page.locator("main")).toBeVisible();
        await expect(page.locator("main h1").first()).toBeVisible({ timeout: 30_000 });
        await expect(page).toHaveURL(new RegExp(`${route === "/" ? "/" : route}$`));
        const overflow = await page.evaluate(() => ({ width: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
        expect(overflow.content, `${route} horizontal overflow`).toBeLessThanOrEqual(overflow.width + 1);
      }
      expect(browserErrors).toEqual([]);
      await page.goto("/");
      await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
      await page.screenshot({ path: `output/module12/evidence/phase-8/dashboard-${width}-${theme}.png`, fullPage: true });
    });
  }
}

test("Team Member has no Read Aloud controls across application areas", async ({ page }) => {
  test.setTimeout(120_000);
  await signInQa(page, world.teamMember.email, PASSWORD);
  for (const route of routes.filter((route) => !route.startsWith("/settings/"))) {
    await page.goto(route);
    await expect(page.locator("[data-read-aloud-control]")).toHaveCount(0);
  }
});

test("header controls are named and sized for keyboard and touch use", async ({ page }) => {
  await signInQa(page, world.primaryAdmin.email, PASSWORD);
  const controls = page.locator("#top-bar button, #top-bar a");
  for (const control of await controls.all()) {
    const box = await control.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    expect(box?.width).toBeGreaterThanOrEqual(44);
    const name = await control.getAttribute("aria-label") ?? await control.innerText();
    expect(name.trim().length).toBeGreaterThan(0);
  }
  await page.setViewportSize({ width: 375, height: 900 });
  for (const control of await controls.all()) {
    const box = await control.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(375);
  }
  await page.getByRole("button", { name: /^Notifications/ }).click();
  const dialog = page.getByRole("dialog", { name: "Notifications", exact: true });
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(375);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Notifications/ })).toBeFocused();
});

