import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { admin, anon, buildWorld, tearDownWorld, type World, type TestUser } from "./fixtures";

// Real hosted PostgreSQL/authentication. Admin writes below only arrange bounded
// QA timestamps; they are not evidence of actual provider presence or elapsed time.
let world: World;
beforeAll(async () => {
  world = await buildWorld();
  const { error } = await admin.from("team_members").insert({ team_id: world.orgATeamId, user_id: world.teamMember.userId, team_role: "member" });
  if (error) throw new Error("QA membership setup failed.");
});
afterAll(async () => { if (world) await tearDownWorld(); });
beforeEach(async () => {
  const { error } = await admin.from("meetings").update({ status: "ended", ended_at: new Date().toISOString() }).eq("org_id", world.orgAId).is("ended_at", null);
  if (error) throw new Error("QA previous scenario cleanup failed.");
});
async function create(type = "team_meeting", options: Record<string, unknown> = {}, user: TestUser = world.primaryAdmin) {
  const id = crypto.randomUUID();
  const { error } = await user.client.from("meetings").insert({ id, org_id: world.orgAId, host_id: user.userId,
    team_id: type === "team_meeting" ? world.orgATeamId : null, title: "QA hosted lifecycle", meeting_type: type,
    status: "active", room_id: `rh-test-hosted-${id}`, starts_at: new Date(Date.now() - 60000).toISOString(),
    ends_at: new Date(Date.now() + 3600000).toISOString(), ...options });
  if (error) throw new Error(`QA meeting setup failed (${error.code}).`);
  return id;
}
async function row(id: string) {
  const { data, error } = await admin.from("meetings").select("status,ended_at,last_activity_at").eq("id", id).single();
  expect(error).toBeNull(); return data!;
}
test("actual authenticated host/member renewal uses server time; outsiders and forged activity are denied", async () => {
  const id = await create();
  const before = Date.now();
  const host = await world.primaryAdmin.client.rpc("record_meeting_activity", { p_meeting_id: id });
  expect(host.error).toBeNull(); expect(host.data).toBe(true);
  const member = await world.teamMember.client.rpc("record_meeting_activity", { p_meeting_id: id });
  expect(member.error).toBeNull(); expect(member.data).toBe(true);
  const timestamp = Date.parse((await row(id)).last_activity_at!);
  expect(timestamp).toBeGreaterThan(before - 10000); expect(timestamp).toBeLessThan(Date.now() + 10000);
  for (const user of [world.administrator, world.orgBMember]) {
    const denied = await user.client.rpc("record_meeting_activity", { p_meeting_id: id });
    expect(denied.error).toBeNull(); expect(denied.data).toBe(false);
  }
  const forged = await world.primaryAdmin.client.from("meetings").update({ last_activity_at: new Date(Date.now() + 86400000).toISOString() }).eq("id", id);
  expect(forged.error?.code).toBe("42501");
  expect(Date.parse((await row(id)).last_activity_at!)).toBe(timestamp);
});
test("post-end lease accepts arranged fresh activity, rejects stale activity and cannot revive ended meetings", async () => {
  const id = await create("team_meeting", { starts_at: new Date(Date.now() - 7200000).toISOString(), ends_at: new Date(Date.now() - 3600000).toISOString() });
  const expired = await world.primaryAdmin.client.rpc("record_meeting_activity", { p_meeting_id: id });
  expect(expired.error).toBeNull(); expect(expired.data).toBe(false);
  expect((await row(id)).last_activity_at).toBeNull();
  expect((await admin.from("meetings").update({ last_activity_at: new Date(Date.now() - 30000).toISOString() }).eq("id", id)).error).toBeNull();
  const fresh = await world.primaryAdmin.client.rpc("record_meeting_activity", { p_meeting_id: id });
  expect(fresh.error).toBeNull(); expect(fresh.data).toBe(true);
  expect((await admin.from("meetings").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", id)).error).toBeNull();
  const ended = await world.primaryAdmin.client.rpc("record_meeting_activity", { p_meeting_id: id });
  expect(ended.error).toBeNull(); expect(ended.data).toBe(false);
});
test.each(["team_meeting", "instant"])("real concurrent %s starts produce exactly one active room", async type => {
  const ids = [crypto.randomUUID(), crypto.randomUUID()];
  const outcomes = await Promise.all(ids.map(id => world.primaryAdmin.client.from("meetings").insert({ id,
    org_id: world.orgAId, host_id: world.primaryAdmin.userId, team_id: type === "team_meeting" ? world.orgATeamId : null,
    title: "QA hosted concurrent start", meeting_type: type, status: "active", room_id: `rh-test-concurrent-${id}`,
    starts_at: new Date().toISOString(), ends_at: new Date(Date.now() + 3600000).toISOString() })));
  expect(outcomes.filter(o => !o.error)).toHaveLength(1);
  expect(outcomes.filter(o => o.error?.code === "23505")).toHaveLength(1);
  const active = await admin.from("meetings").select("id").in("id", ids).eq("status", "active").is("ended_at", null);
  expect(active.error).toBeNull(); expect(active.data).toHaveLength(1);
});
test("real reverse-direction answered calls cannot create two active pair rooms", async () => {
  const first = await create("call");
  const second = await create("call", {}, world.teamMember);
  const outcomes = await Promise.all([
    world.primaryAdmin.client.from("call_signals").insert({ meeting_id: first, caller_id: world.primaryAdmin.userId, callee_id: world.teamMember.userId, status: "answered" }),
    world.teamMember.client.from("call_signals").insert({ meeting_id: second, caller_id: world.teamMember.userId, callee_id: world.primaryAdmin.userId, status: "answered" }),
  ]);
  expect(outcomes.filter(o => !o.error)).toHaveLength(1);
  expect(outcomes.filter(o => o.error?.code === "23505")).toHaveLength(1);
});
test("replacement reconciles only its own expired team target", async () => {
  const expired = await create("team_meeting", { starts_at: new Date(Date.now() - 7200000).toISOString(), ends_at: new Date(Date.now() - 3600000).toISOString() });
  const unrelated = await create("team_meeting", { team_id: world.orgATeamId2 });
  const replacement = await create();
  expect((await row(expired)).status).toBe("ended");
  expect((await row(replacement)).status).toBe("active");
  expect((await row(unrelated)).status).toBe("active");
});
test("actual answered-call callee can end the call and persist the final state", async () => {
  const id = await create("call");
  const signal = await world.primaryAdmin.client.from("call_signals").insert({ meeting_id: id,
    caller_id: world.primaryAdmin.userId, callee_id: world.teamMember.userId, status: "answered" });
  expect(signal.error).toBeNull();
  const permitted = await world.teamMember.client.rpc("can_manage_meeting", { p_meeting_id: id });
  expect(permitted.error).toBeNull(); expect(permitted.data).toBe(true);
  const ended = await world.teamMember.client.from("meetings").update({ status: "ended", ended_at: new Date().toISOString(), duration_seconds: 10 }).eq("id", id).select("id");
  expect(ended.error).toBeNull(); expect(ended.data).toHaveLength(1);
  expect((await row(id)).status).toBe("ended");
});
test("actual RPC privilege boundaries reject anonymous heartbeat and authenticated guest/company service calls", async () => {
  const id = await create();
  expect((await anon.rpc("record_meeting_activity", { p_meeting_id: id })).error?.code).toBe("42501");
  const guest = await world.primaryAdmin.client.rpc("record_guest_meeting_activity", { p_booking_uid: "rh-test-unknown" });
  expect(guest.error?.code).toBe("42501");
  const company = await world.primaryAdmin.client.rpc("sync_calcom_booking_company", { p_org_id: world.orgAId,
    p_booking_uid: "rh-test-unknown", p_company: "QA", p_event_at: new Date().toISOString() });
  expect(company.error?.code).toBe("42501");
  const aliases = await world.primaryAdmin.client.from("calcom_booking_aliases").select("booking_uid").eq("org_id", world.orgAId);
  expect(aliases.error?.code).toBe("42501");
});
