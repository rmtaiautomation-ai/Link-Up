import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { admin, buildWorld, tearDownWorld, type TestUser, type World } from "./fixtures";
const context = vi.hoisted(() => ({ user: null as TestUser | null, orgId: "", role: "administrator" }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => admin }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => context.user!.client }));
vi.mock("@/lib/auth/access", () => ({ getAccessState: async () => ({ kind: "allowed",
  viewer: { userId: context.user!.userId, email: context.user!.email },
  membership: { orgId: context.orgId, role: context.role, permissions: [] } }) }));
import { guestArriveAtMeeting, lookupMeetingByEmail } from "@/app/guest/actions";
import { guestCheckStatus } from "@/app/guest/meeting/[bookingUid]/actions";
import { endMeeting, updateMeetingStatus } from "@/lib/meetings/actions";
import { getClientById } from "@/lib/clients/queries";

let world: World;
let clientId: string;
let booking: { id: string; uid: string };
const future = () => new Date(Date.now() + 7 * 86400000).toISOString();
async function createBooking(status = "scheduled", past = false) {
  const uid = `rh-test-guest-${crypto.randomUUID()}`;
  const start = Date.now() + (past ? -7 : 7) * 86400000;
  const { data, error } = await admin.from("meetings").insert({ org_id: world.orgAId, client_id: clientId,
    meeting_type: "client", title: "QA guest journey", booking_uid: uid, room_id: `rh-${crypto.randomUUID()}`,
    team_id: world.orgATeamId, status, starts_at: new Date(start).toISOString(), ends_at: new Date(start + 1800000).toISOString() }).select("id").single();
  if (error || !data) throw new Error(`QA booking setup failed: ${error?.message}`);
  return { id: data.id as string, uid };
}
beforeAll(async () => {
  world = await buildWorld();
  context.user = world.administrator; context.orgId = world.orgAId;
  const { data, error } = await admin.from("clients").insert({ org_id: world.orgAId, name: "QA guest", email: `rh-test-guest-${world.runId}@example.com` }).select("id").single();
  if (error || !data) throw new Error("QA client setup failed.");
  clientId = data.id;
  booking = await createBooking();
});
afterAll(async () => { await tearDownWorld(); });

test("real expired Waiting cannot displace a future booking", async () => {
  await createBooking("waiting", true);
  const result = await lookupMeetingByEmail(`rh-test-guest-${world.runId}@example.com`);
  expect(result.bookingUid).toBe(booking.uid);
});

test("concurrent arrival writes Waiting once and returns no room credentials", async () => {
  const results = await Promise.all([guestArriveAtMeeting(booking.uid), guestArriveAtMeeting(booking.uid)]);
  expect(results.every((result) => result.ok && result.meeting.status === "waiting")).toBe(true);
  expect(results.every((result) => !JSON.stringify(result).includes("room_id"))).toBe(true);
  const { data } = await admin.from("notifications").select("id, user_id").eq("related_id", booking.id).eq("kind", "client_waiting");
  expect(data).toHaveLength(2); // active Primary Admin and Administrator, no duplicate notification
});

test("an unrelated organization administrator cannot admit the client", async () => {
  context.user = world.orgBMember; context.orgId = world.orgBId;
  try { expect((await updateMeetingStatus(booking.id, "in_progress")).ok).toBe(false); }
  finally { context.user = world.administrator; context.orgId = world.orgAId; }
});

test("an ordinary member cannot admit even after gaining team visibility", async () => {
  const { error } = await admin.from("team_members").insert({ team_id: world.orgATeamId, user_id: world.teamMember.userId, team_role: "member" });
  if (error) throw new Error("QA team membership setup failed.");
  context.user = world.teamMember; context.role = "team_member";
  try { expect((await updateMeetingStatus(booking.id, "in_progress")).ok).toBe(false); }
  finally { context.user = world.administrator; context.role = "administrator"; }
});

test("authorized admission records started_at and releases the matching guest", async () => {
  expect(await updateMeetingStatus(booking.id, "in_progress")).toEqual({ ok: true });
  const { data } = await admin.from("meetings").select("status, started_at").eq("id", booking.id).single();
  expect(data?.status).toBe("in_progress"); expect(data?.started_at).toBeTruthy();
  const result = await guestCheckStatus(booking.uid);
  expect(result.ok && result.meeting.status).toBe("in_progress");
});

test("an expired client cannot be admitted or revived by arrival", async () => {
  const old = await createBooking("waiting", true);
  expect((await updateMeetingStatus(old.id, "in_progress")).ok).toBe(false);
  const result = await guestArriveAtMeeting(old.uid);
  expect(result.ok && result.meeting.status).toBe("expired");
});

test("ending is idempotent, survives guest polling and preserves CRM meeting history", async () => {
  expect(await endMeeting(booking.id)).toEqual({ ok: true });
  expect(await endMeeting(booking.id)).toEqual({ ok: true });
  const result = await guestCheckStatus(booking.uid);
  expect(result.ok && result.meeting.status).toBe("ended");
  const history = await getClientById(clientId);
  expect(history.meetings.some((meeting) => meeting.id === booking.id && meeting.status === "ended")).toBe(true);
  expect((await updateMeetingStatus(booking.id, "in_progress")).ok).toBe(false);
});

test("Scheduled cannot be treated as admitted just because the host opens a room", async () => {
  const next = await createBooking();
  expect((await updateMeetingStatus(next.id, "in_progress")).ok).toBe(false);
  const { data } = await admin.from("meetings").select("status, starts_at").eq("id", next.id).single();
  expect(data?.status).toBe("scheduled"); expect(Date.parse(data!.starts_at)).toBeGreaterThan(Date.parse(future()) - 60000);
});
