import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { signInQa } from "./qa-auth";

config({ path: ".env.local", quiet: true });
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const runId = crypto.randomUUID();
let clientId = "";
let memberId = "";
let adminId = "";

test.beforeAll(async () => {
  const { data: profiles } = await service.from("profiles").select("id, email")
    .in("email", ["demo.admin@example.com", "demo.member@example.com"]);
  adminId = profiles?.find((row) => row.email === "demo.admin@example.com")?.id ?? "";
  memberId = profiles?.find((row) => row.email === "demo.member@example.com")?.id ?? "";
  if (!adminId || !memberId) throw new Error("Dedicated demo QA accounts are required.");
  const { data: membership } = await service.from("org_members").select("org_id").eq("user_id", adminId).single();
  if (!membership) throw new Error("QA membership unavailable.");
  const { data: client, error } = await service.from("clients").insert({
    org_id: membership.org_id, name: `M12-QA-${runId}`, email: `m12-qa-${runId}@example.com`,
  }).select("id").single();
  if (error || !client) throw new Error("Could not create the dedicated QA client.");
  clientId = client.id;
  const { error: meetingError } = await service.from("meetings").insert({
    org_id: membership.org_id, client_id: clientId, title: "M12-QA follow-up ownership",
    meeting_type: "client", status: "ended", created_by: memberId, host_id: memberId,
    starts_at: new Date(Date.now() - 3_600_000).toISOString(), ends_at: new Date().toISOString(),
    ended_at: new Date().toISOString(),
  });
  if (meetingError) throw new Error("Could not create the QA ownership fixture.");
});
test.afterAll(async () => {
  if (!clientId) return;
  await service.from("notifications").delete().eq("related_id", clientId).eq("related_type", "client");
  await service.from("meetings").delete().eq("client_id", clientId);
  const { error } = await service.from("clients").delete().eq("id", clientId);
  if (error) throw new Error("QA client cleanup failed.");
});

test("Follow-up automatically assigns, can be reassigned, and persists after refresh", async ({ page }) => {
  await signInQa(page, "demo.admin@example.com", "RobotsHelper!2026");
  await page.goto(`/meetings/clients/${clientId}`);
  const section = page.getByRole("region", { name: "Follow-Up Tasks", exact: true });
  await expect(section).toBeVisible();
  await section.getByRole("button", { name: "+ Add Task" }).click();
  const title = `M12-QA Task ${runId}`;
  await section.getByPlaceholder("E.g. Send updated proposal").fill(title);
  await section.locator('input[type="date"]').fill(new Date(Date.now() + 172_800_000).toISOString().slice(0, 10));
  await section.getByRole("button", { name: "Save Task" }).click();
  await expect(section.getByText(title, { exact: true })).toBeVisible();
  const assignee = section.locator("select").first();
  await expect(assignee).toHaveValue(memberId);
  await assignee.selectOption(adminId);
  await expect.poll(async () => {
    const { data } = await service.from("client_follow_ups").select("assigned_to_id").eq("client_id", clientId).eq("title", title).single();
    return data?.assigned_to_id;
  }).toBe(adminId);
  await page.reload();
  await expect(section.locator("select").first()).toHaveValue(adminId);
});
