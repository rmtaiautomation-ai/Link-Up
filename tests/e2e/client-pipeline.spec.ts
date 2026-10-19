import { expect, test } from "@playwright/test";
import { admin, buildWorld, tearDownWorld, type World } from "../policy/fixtures";
import { signInQa } from "./qa-auth";

let world: World;
let clientId: string;
test.beforeAll(async () => {
  world = await buildWorld();
  const { data, error } = await admin.from("clients").insert({
    org_id: world.orgAId, name: `QA Pipeline ${world.runId}`, email: `rh-test-pipeline-browser-${world.runId}@example.com`,
    company_name: "QA Pipeline Company", responsible_team_id: world.orgATeamId,
  }).select("id").single();
  if (error || !data) throw new Error("Pipeline browser fixture unavailable.");
  clientId = data.id;
});
test.afterAll(async () => { if (world) await tearDownWorld(); });

test("manual pipeline saves survive refresh, returning to the board and signing in again", async ({ page }) => {
  test.setTimeout(120000);
  await signInQa(page, world.administrator.email, "TestPassw0rd!never-used-in-production");
  // Visit the board first so back-navigation has a previously prefetched board.
  await page.goto("/meetings/clients");
  await expect(page.getByText("New Booking / 1")).toBeVisible();
  await page.getByRole("link", { name: /QA Pipeline Company/ }).click();
  const stage = page.getByLabel("Pipeline Stage", { exact: true });
  await expect(stage).toHaveValue("new_booking");
  let expectedHistory = 0;
  for (const value of ["meeting_scheduled", "meeting_completed", "follow_up", "proposal", "won", "lost", "new_booking"]) {
    await stage.selectOption(value);
    await expect(stage).toBeEnabled();
    await expect(stage).toHaveValue(value);
    expectedHistory++;
    await expect.poll(async () => {
      const { data } = await admin.from("clients").select("pipeline_stage").eq("id", clientId).single();
      return data?.pipeline_stage;
    }).toBe(value);
    await expect.poll(async () => {
      const { count } = await admin.from("client_activities").select("id", { count: "exact", head: true })
        .eq("client_id", clientId).eq("type", "pipeline_updated");
      return count;
    }).toBe(expectedHistory);
    await page.reload();
    await expect(stage).toHaveValue(value);
  }
  await stage.selectOption("meeting_scheduled");
  await expect(stage).toBeEnabled(); await expect(stage).toHaveValue("meeting_scheduled");
  await page.getByLabel("Client Outcome", { exact: true }).selectOption("interested");
  await expect(page.getByLabel("Client Outcome", { exact: true })).toBeEnabled();
  await expect(stage).toHaveValue("meeting_scheduled");
  await page.getByRole("link", { name: "Back to Client CRM" }).click();
  await expect(page.getByText("New Booking / 0")).toBeVisible();
  await expect(page.getByText("Meeting Scheduled / 1")).toBeVisible();
  await expect(page.getByRole("link", { name: /QA Pipeline Company/ })).toBeVisible();
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  // The logout action revokes sessions. Finish it before creating the next one.
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await signInQa(page, world.administrator.email, "TestPassw0rd!never-used-in-production");
  await page.goto(`/meetings/clients/${clientId}`);
  await expect(stage).toHaveValue("meeting_scheduled");
  await expect(page.getByLabel("Client Outcome", { exact: true })).toHaveValue("interested");
});

test("a member without permission receives a visible failure and creates no false activity", async ({ page }) => {
  await signInQa(page, world.teamMember.email, "TestPassw0rd!never-used-in-production");
  await page.goto(`/meetings/clients/${clientId}`);
  const stage = page.getByLabel("Pipeline Stage", { exact: true });
  const { data: before } = await admin.from("clients").select("pipeline_stage").eq("id", clientId).single();
  const { count: countBefore } = await admin.from("client_activities").select("id", { count: "exact", head: true }).eq("client_id", clientId);
  await stage.selectOption("proposal");
  await expect(page.getByRole("alert").filter({ hasText: "permission" })).toBeVisible();
  await expect(stage).toHaveValue(before!.pipeline_stage);
  const { data: after } = await admin.from("clients").select("pipeline_stage").eq("id", clientId).single();
  const { count: countAfter } = await admin.from("client_activities").select("id", { count: "exact", head: true }).eq("client_id", clientId);
  expect(after?.pipeline_stage).toBe(before?.pipeline_stage);
  expect(countAfter).toBe(countBefore);
});
