import { createHmac } from "node:crypto";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { admin, buildWorld, tearDownWorld, type World } from "./fixtures";

const state = vi.hoisted(() => ({ orgId: "" }));
vi.mock("@/lib/env", () => ({ serverEnv: () => ({ CALCOM_WEBHOOK_SECRET: "qa-reschedule-secret", CALCOM_ORG_ID: state.orgId }) }));
// The webhook intentionally uses service access. Use the real fixture database
// client, but keep routing and payload signing restricted to the throwaway org.
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => admin }));
import { POST } from "@/app/api/webhooks/calcom/route";

let world: World;
let clientId: string;
let meetingId: string;
let oldUid: string;
let newUid: string;
let foreignUid: string;
const timestamps = new Map<string,string>();
const startTime = "2026-10-30T08:00:00Z";
const endTime = "2026-10-30T09:00:00Z";
beforeAll(async () => {
  world = await buildWorld(); state.orgId = world.orgAId;
  oldUid = `qa-reschedule-old-${world.runId}`; newUid = `qa-reschedule-new-${world.runId}`;
  foreignUid = `qa-reschedule-foreign-${world.runId}`;
  const client = await admin.from("clients").insert({ org_id: world.orgAId, name: "QA Reschedule",
    email: `rh-test-reschedule-${world.runId}@example.com` }).select("id").single();
  if (client.error || !client.data) throw new Error("QA reschedule client unavailable.");
  clientId = client.data.id;
  const meetings = await admin.from("meetings").insert([
    { org_id: world.orgAId, client_id: clientId, booking_uid: oldUid, meeting_type: "client", status: "scheduled",
      title: "QA reschedule", room_id: `qa-reschedule-${world.runId}`, starts_at: "2026-10-23T06:00:00Z", ends_at: "2026-10-23T07:00:00Z" },
    { org_id: world.orgBId, booking_uid: foreignUid, meeting_type: "client", status: "scheduled",
      title: "QA other org", room_id: `qa-reschedule-foreign-${world.runId}`, starts_at: "2026-10-23T06:00:00Z", ends_at: "2026-10-23T07:00:00Z" },
  ]).select("id, booking_uid");
  if (meetings.error || !meetings.data) throw new Error(`QA reschedule meetings unavailable: ${meetings.error?.code}`);
  meetingId = meetings.data.find(m => m.booking_uid === oldUid)!.id;
});
afterAll(async () => { if (world) await tearDownWorld(); });

async function deliver(payload: Record<string, unknown>, triggerEvent = "BOOKING_RESCHEDULED") {
  const key = JSON.stringify({ triggerEvent, payload });
  if (!timestamps.has(key)) timestamps.set(key,new Date(Date.now()-60000+timestamps.size*1000).toISOString());
  const body = JSON.stringify({ triggerEvent, payload, createdAt: timestamps.get(key) });
  return POST(new Request("http://localhost/api/webhooks/calcom", { method: "POST", body,
    headers: { "x-cal-signature-256": createHmac("sha256", "qa-reschedule-secret").update(body).digest("hex") } }));
}
async function current() {
  const { data, error } = await admin.from("meetings").select("id, client_id, room_id, booking_uid, starts_at, ends_at, status")
    .eq("id", meetingId).single();
  expect(error).toBeNull(); return data!;
}

test("signed Cal.com rotation updates the real meeting, preserving its client, room and row count", async () => {
  const before = await current();
  expect((await deliver({ uid: newUid, rescheduleUid: oldUid, startTime, endTime, responses: { company: "QA Synced Company" } })).status).toBe(200);
  expect(await current()).toMatchObject({ id: before.id, client_id: before.client_id, room_id: before.room_id,
    booking_uid: newUid, status: "scheduled" });
  expect(Date.parse((await current()).starts_at)).toBe(Date.parse(startTime));
  expect(Date.parse((await current()).ends_at)).toBe(Date.parse(endTime));
  const syncedClient = await admin.from("clients").select("company_name").eq("id",clientId).single();
  expect(syncedClient.error).toBeNull(); expect(syncedClient.data?.company_name).toBe("QA Synced Company");
  const meetings = await admin.from("meetings").select("id").eq("client_id", clientId);
  expect(meetings.error).toBeNull(); expect(meetings.data).toHaveLength(1);
});
test("replay, cancellation by the new uid and another replay leave the real meeting cancelled", async () => {
  const payload = { uid: newUid, rescheduleUid: oldUid, startTime, endTime, responses: { company: "QA Synced Company" } };
  expect((await deliver(payload)).status).toBe(200);
  expect((await deliver({ uid: newUid }, "BOOKING_CANCELLED")).status).toBe(200);
  expect((await current()).status).toBe("cancelled");
  expect((await deliver(payload)).status).toBe(200);
  expect((await current()).status).toBe("cancelled");
});
test("the superseded uid cannot cancel the rescheduled meeting", async () => {
  expect((await deliver({ uid: oldUid }, "BOOKING_CANCELLED")).status).toBe(404);
  expect((await current()).booking_uid).toBe(newUid);
});
test("foreign organization booking ids cannot be rescheduled or cancelled", async () => {
  expect((await deliver({ uid: `qa-foreign-new-${world.runId}`, rescheduleUid: foreignUid, startTime, endTime })).status).toBe(404);
  expect((await deliver({ uid: foreignUid }, "BOOKING_CANCELLED")).status).toBe(404);
  const foreign = await admin.from("meetings").select("booking_uid, status, starts_at").eq("booking_uid", foreignUid).single();
  expect(foreign.error).toBeNull(); expect(foreign.data?.status).toBe("scheduled");
  expect(Date.parse(foreign.data!.starts_at)).toBe(Date.parse("2026-10-23T06:00:00Z"));
});
