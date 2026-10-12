import { afterAll, beforeAll, expect, test } from "vitest";
import { admin, buildWorld, tearDownWorld, type World } from "./fixtures";

let world: World;
beforeAll(async () => { world = await buildWorld(); }, 120_000);
afterAll(async () => { if (world) await tearDownWorld(); }, 120_000);

test("simultaneous team starts create one active room and a real end permits the next start", async () => {
  const ids = [crypto.randomUUID(), crypto.randomUUID()];
  const insert = (id: string) => world.primaryAdmin.client.from("meetings").insert({
    id, org_id: world.orgAId, host_id: world.primaryAdmin.userId, team_id: world.orgATeamId,
    title: "M12-QA simultaneous start", meeting_type: "team_meeting", status: "active",
    room_id: `m12-qa-${crypto.randomUUID()}`, starts_at: new Date().toISOString(),
    ends_at: new Date(Date.now() + 3_600_000).toISOString(),
  });
  // Real concurrent authenticated requests, no mocked lock and no service-role writes.
  // No RETURNING here: the separate meeting-creation test covers that regression.
  const outcomes = await Promise.all(ids.map(insert));
  expect(outcomes.filter(result => !result.error)).toHaveLength(1);
  expect(outcomes.filter(result => result.error?.code === "23505")).toHaveLength(1);
  const { data: active, error: readError } = await admin.from("meetings").select("id")
    .eq("team_id", world.orgATeamId).eq("status", "active").is("ended_at", null);
  expect(readError).toBeNull();
  expect(active).toHaveLength(1);
  const { error: endError } = await world.primaryAdmin.client.from("meetings")
    .update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", active![0]!.id);
  expect(endError).toBeNull();
  const nextId = crypto.randomUUID();
  const { error: nextError } = await insert(nextId);
  expect(nextError).toBeNull();
  const { data: nextActive } = await admin.from("meetings").select("id")
    .eq("team_id", world.orgATeamId).eq("status", "active").is("ended_at", null);
  expect(nextActive).toEqual([{ id: nextId }]);
});
