import { afterAll, beforeAll, expect, test } from "vitest";
import { admin, anon, buildWorld, tearDownWorld, type World } from "./fixtures";
let world: World;
const args = (uid: string, email: string) => ({ p_org_id: world.orgAId, p_booking_uid: uid,
  p_attendee_email: email, p_attendee_name: "QA atomic hosted", p_company: "QA Atomic Company",
  p_event_at: "2026-10-20T00:00:00Z", p_title: "QA atomic hosted", p_starts_at: "2026-12-01T01:00:00Z",
  p_ends_at: "2026-12-01T02:00:00Z", p_timezone: "Asia/Manila", p_notes: "Disposable QA", p_team_id: null,
  p_room_id: `rh-atomic-${crypto.randomUUID()}` });
beforeAll(async () => { world = await buildWorld(); });
afterAll(async () => { if (world) await tearDownWorld(); });

test("actual concurrent hosted retries commit one linked client and one meeting", async () => {
  const email = `rh-test-atomic-same-${world.runId}@example.com`;
  const uid = `rh-test-atomic-same-${world.runId}`;
  const results = await Promise.all(Array.from({ length: 5 }, () => admin.rpc("create_calcom_booking", args(uid, email))));
  for (const result of results) expect(result.error).toBeNull();
  expect(results.filter(result => result.data.outcome === "created")).toHaveLength(1);
  const clients = await admin.from("clients").select("id,company_name").eq("org_id", world.orgAId).eq("email", email);
  expect(clients.error).toBeNull(); expect(clients.data).toHaveLength(1);
  expect(clients.data?.[0]?.company_name).toBe("QA Atomic Company");
  const meetings = await admin.from("meetings").select("id,client_id").eq("org_id", world.orgAId).eq("booking_uid", uid);
  expect(meetings.error).toBeNull(); expect(meetings.data).toHaveLength(1);
  expect(meetings.data?.[0]?.client_id).toBe(clients.data?.[0]?.id);
});

test("actual concurrent different bookings reuse the normalized same-org client", async () => {
  const email = `rh-test-atomic-shared-${world.runId}@example.com`;
  const uids = [1, 2, 3].map(n => `rh-test-atomic-different-${world.runId}-${n}`);
  const results = await Promise.all(uids.map((uid, i) => admin.rpc("create_calcom_booking", args(uid, i === 0 ? ` ${email.toUpperCase()} ` : email))));
  for (const result of results) expect(result.error).toBeNull();
  expect(new Set(results.map(result => result.data.clientId)).size).toBe(1);
  const clients = await admin.from("clients").select("id").eq("org_id", world.orgAId).eq("email", email);
  expect(clients.error).toBeNull(); expect(clients.data).toHaveLength(1);
  const meetings = await admin.from("meetings").select("id").eq("org_id", world.orgAId).in("booking_uid", uids);
  expect(meetings.error).toBeNull(); expect(meetings.data).toHaveLength(3);
});

test("new hosted creation cannot cross-link an identically addressed foreign client", async () => {
  const email = `rh-test-atomic-foreign-${world.runId}@example.com`;
  const foreign = await admin.from("clients").insert({ org_id: world.orgBId, name: "Foreign QA", email, company_name: "Foreign unchanged" }).select("id").single();
  expect(foreign.error).toBeNull();
  const created = await admin.rpc("create_calcom_booking", args(`rh-test-atomic-isolated-${world.runId}`, email));
  expect(created.error).toBeNull(); expect(created.data.clientId).not.toBe(foreign.data?.id);
  const after = await admin.from("clients").select("company_name").eq("id", foreign.data!.id).single();
  expect(after.error).toBeNull(); expect(after.data?.company_name).toBe("Foreign unchanged");
});

test("invalid company synchronization rolls the hosted client and booking back", async () => {
  const email = `rh-test-atomic-rollback-${world.runId}@example.com`;
  const uid = `rh-test-atomic-rollback-${world.runId}`;
  const result = await admin.rpc("create_calcom_booking", { ...args(uid, email), p_company: "\ninvalid" });
  expect(result.error?.code).toBe("22023");
  const clients = await admin.from("clients").select("id").eq("org_id", world.orgAId).eq("email", email);
  const meetings = await admin.from("meetings").select("id").eq("org_id", world.orgAId).eq("booking_uid", uid);
  expect(clients.error).toBeNull(); expect(clients.data).toHaveLength(0);
  expect(meetings.error).toBeNull(); expect(meetings.data).toHaveLength(0);
});

test("anonymous and ordinary authenticated sessions cannot invoke the hosted service-only operation", async () => {
  const values = args(`rh-test-atomic-denied-${world.runId}`, `rh-test-atomic-denied-${world.runId}@example.com`);
  expect((await anon.rpc("create_calcom_booking", values)).error?.code).toBe("42501");
  expect((await world.primaryAdmin.client.rpc("create_calcom_booking", values)).error?.code).toBe("42501");
});
