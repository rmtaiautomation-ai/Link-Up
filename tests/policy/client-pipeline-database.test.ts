import { afterAll, beforeAll, expect, test } from "vitest";
import { admin, anon, buildWorld, tearDownWorld, type World } from "./fixtures";

let world: World;
let clientId: string;
let otherTeamClientId: string;
beforeAll(async () => {
  world = await buildWorld();
  const { data, error } = await admin.from("clients").insert([
    { org_id: world.orgAId, name: "QA pipeline", email: `rh-test-pipeline-${world.runId}@example.com`, responsible_team_id: world.orgATeamId },
    { org_id: world.orgAId, name: "QA other team", email: `rh-test-pipeline-other-${world.runId}@example.com`, responsible_team_id: world.orgATeamId2 },
  ]).select("id");
  if (error || !data) throw new Error(`Pipeline fixture failed: ${error?.code}`);
  clientId = data[0]!.id; otherTeamClientId = data[1]!.id;
  const { error: teamError } = await admin.from("team_members").insert([
    { team_id: world.orgATeamId, user_id: world.teamMember.userId, team_role: "member" },
    { team_id: world.orgATeamId, user_id: world.teamLeader.userId, team_role: "leader" },
  ]);
  if (teamError) throw new Error(`Team fixture failed: ${teamError.code}`);
}, 120000);
afterAll(async () => { if (world) await tearDownWorld(); }, 120000);

async function current(id = clientId) {
  const { data, error } = await admin.from("clients").select("pipeline_stage, outcome, org_id, is_archived").eq("id", id).single();
  expect(error).toBeNull(); return data!;
}
async function events(id = clientId) {
  const { data, error } = await admin.from("client_activities").select("type, author_id, details").eq("client_id", id).eq("type", "pipeline_updated");
  expect(error).toBeNull(); return data ?? [];
}
async function grant(memberId: string) {
  const { error } = await admin.from("member_permissions").upsert({ org_member_id: memberId, permission_key: "teams.manage_clients", granted: true });
  expect(error).toBeNull();
}

test("an authenticated Admin can actually save a pipeline stage and receive its row", async () => {
  const { data, error } = await world.administrator.client.from("clients").update({ pipeline_stage: "meeting_scheduled" }).eq("id", clientId).select("id, pipeline_stage").maybeSingle();
  expect(error).toBeNull();
  expect(data).toEqual({ id: clientId, pipeline_stage: "meeting_scheduled" });
  expect((await current()).pipeline_stage).toBe("meeting_scheduled");
});

test("all seven manual stages persist and only real changes record one attributed activity", async () => {
  let before = await current();
  for (const stage of ["new_booking", "meeting_scheduled", "meeting_completed", "follow_up", "proposal", "won", "lost"]) {
    const count = (await events()).length;
    const { data, error } = await world.administrator.client.from("clients").update({ pipeline_stage: stage }).eq("id", clientId).select("id").single();
    expect(error).toBeNull(); expect(data?.id).toBe(clientId);
    expect((await current()).pipeline_stage).toBe(stage);
    const recorded = await events();
    expect(recorded.length).toBe(count + (before.pipeline_stage !== stage ? 1 : 0));
    if (before.pipeline_stage !== stage) expect(recorded).toContainEqual(expect.objectContaining({
      author_id: world.administrator.userId, details: expect.objectContaining({ pipelineStage: stage, previousPipelineStage: before.pipeline_stage }),
    }));
    before = await current();
  }
});

test("no-op saves create no duplicate activity; outcome changes preserve the current stage", async () => {
  const before = await current(); const count = (await events()).length;
  const noop = await world.administrator.client.from("clients").update({ pipeline_stage: before.pipeline_stage, outcome: before.outcome }).eq("id", clientId);
  expect(noop.error).toBeNull(); expect((await events()).length).toBe(count);
  const updated = await world.administrator.client.from("clients").update({ outcome: "interested" }).eq("id", clientId).select("id").single();
  expect(updated.error).toBeNull(); expect((await current()).pipeline_stage).toBe(before.pipeline_stage);
  expect((await current()).outcome).toBe("interested"); expect((await events()).length).toBe(count + 1);
});

test("an invalid stage rolls back without changing the client or adding history", async () => {
  const before = await current(); const count = (await events()).length;
  const result = await world.administrator.client.from("clients").update({ pipeline_stage: "invalid_stage" }).eq("id", clientId);
  expect(result.error?.code).toBe("23514");
  expect(await current()).toEqual(before); expect((await events()).length).toBe(count);
});

test("member and Team Leader without a grant cannot update even their own team's client", async () => {
  const before = await current(); const count = (await events()).length;
  for (const user of [world.teamMember, world.teamLeader]) {
    const { data, error } = await user.client.from("clients").update({ pipeline_stage: "proposal" }).eq("id", clientId).select("id");
    expect(error).toBeNull(); expect(data).toEqual([]);
  }
  expect(await current()).toEqual(before); expect((await events()).length).toBe(count);
});

test("granted members and leaders can change only their responsible team's pipeline", async () => {
  for (const user of [world.teamMember, world.teamLeader]) {
    await grant(user.memberId);
    const stage = user === world.teamMember ? "proposal" : "follow_up";
    const allowed = await user.client.from("clients").update({ pipeline_stage: stage }).eq("id", clientId).select("id").single();
    expect(allowed.error).toBeNull(); expect(allowed.data?.id).toBe(clientId);
    const denied = await user.client.from("clients").update({ pipeline_stage: "proposal" }).eq("id", otherTeamClientId).select("id");
    expect(denied.error).toBeNull(); expect(denied.data).toEqual([]);
  }
  expect((await current(otherTeamClientId)).pipeline_stage).toBe("new_booking");
  expect(await events(otherTeamClientId)).toEqual([]);
});

test("a permission holder cannot archive or change unrelated client fields through REST", async () => {
  const before = await current();
  const archive = await world.teamMember.client.from("clients").update({ is_archived: true }).eq("id", clientId);
  expect(archive.error?.code).toBe("42501");
  const rename = await world.teamMember.client.from("clients").update({ name: "Unauthorized rename" }).eq("id", clientId);
  expect(rename.error?.code).toBe("42501"); expect(await current()).toEqual(before);
});

test("client identity and organization cannot be changed by Admin REST updates", async () => {
  const before = await current();
  const moved = await world.administrator.client.from("clients").update({ org_id: world.orgBId }).eq("id", clientId);
  expect(moved.error?.code).toBe("42501");
  const renamedId = await world.administrator.client.from("clients").update({ id: crypto.randomUUID() }).eq("id", clientId);
  expect(renamedId.error?.code).toBe("42501"); expect(await current()).toEqual(before);
});

test("cross-organization, suspended and anonymous callers cannot update or create activity", async () => {
  const before = await current(); const count = (await events()).length;
  for (const user of [world.orgBMember, world.suspended]) {
    const { data } = await user.client.from("clients").update({ pipeline_stage: "proposal" }).eq("id", clientId).select("id");
    expect(data ?? []).toEqual([]);
  }
  const outsider = await anon.from("clients").update({ pipeline_stage: "proposal" }).eq("id", clientId).select("id");
  // RLS may reject with an error or filter all rows; neither may change data.
  expect(outsider.data ?? []).toEqual([]); expect(await current()).toEqual(before); expect((await events()).length).toBe(count);
});

test("removing a granted member from the responsible team immediately removes update access", async () => {
  const before = await current(); const count = (await events()).length;
  const removed = await admin.from("team_members").update({ removed_at: new Date().toISOString() })
    .eq("team_id", world.orgATeamId).eq("user_id", world.teamMember.userId);
  expect(removed.error).toBeNull();
  const update = await world.teamMember.client.from("clients").update({ pipeline_stage: "proposal" }).eq("id", clientId).select("id");
  expect(update.data ?? []).toEqual([]); expect(await current()).toEqual(before); expect((await events()).length).toBe(count);
});

test("an explicit Admin permission denial overrides its default CRM grant", async () => {
  const before = await current();
  const denied = await admin.from("member_permissions").upsert({ org_member_id: world.administrator.memberId, permission_key: "teams.manage_clients", granted: false });
  expect(denied.error).toBeNull();
  const update = await world.administrator.client.from("clients").update({ pipeline_stage: "proposal" }).eq("id", clientId).select("id");
  expect(update.data ?? []).toEqual([]); expect(await current()).toEqual(before);
  const restored = await admin.from("member_permissions").delete().eq("org_member_id", world.administrator.memberId).eq("permission_key", "teams.manage_clients");
  expect(restored.error).toBeNull();
});

test("Primary Admin access and existing Admin archive/restore remain available", async () => {
  const permitted = await world.primaryAdmin.client.rpc("can_manage_client_pipeline", { p_client_id: clientId });
  expect(permitted.error).toBeNull(); expect(permitted.data).toBe(true);
  for (const archived of [true, false]) {
    const result = await world.administrator.client.from("clients").update({ is_archived: archived }).eq("id", clientId).select("id").single();
    expect(result.error).toBeNull(); expect((await current()).is_archived).toBe(archived);
  }
});
