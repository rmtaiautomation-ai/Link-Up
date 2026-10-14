import { expect, test } from "@playwright/test";
import { admin, buildWorld, tearDownWorld, type World } from "../policy/fixtures";
import { signInQa } from "./qa-auth";

let world: World;
test.beforeAll(async () => {
  world = await buildWorld();
  const client = await admin.from("clients").insert({
    org_id: world.orgAId, name: "QA Dashboard Due Date", email: `rh-test-dashboard-date-${world.runId}@example.com`,
    responsible_team_id: world.orgATeamId,
  }).select("id").single();
  if (client.error || !client.data) throw new Error("Dashboard client fixture unavailable.");
  const task = await admin.from("client_follow_ups").insert({
    client_id: client.data.id, title: "QA timestamp follow-up", due_date: "2026-10-30T00:00:00+00:00",
    assigned_to_id: world.administrator.userId, status: "not_started",
  });
  if (task.error) throw new Error("Dashboard follow-up fixture unavailable.");
});
test.afterAll(async () => { if (world) await tearDownWorld(); });

for (const role of ["administrator", "teamMember"] as const) {
  test(`${role} dashboard loads with a CRM timestamp due date and survives refresh`, async ({ page }) => {
    await signInQa(page, world[role].email, "TestPassw0rd!never-used-in-production");
    await expect(page.getByText("QA timestamp follow-up · Due Oct 30", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
    await expect(page.getByText("QA timestamp follow-up · Due Oct 30", { exact: true })).toBeVisible();
  });
}
