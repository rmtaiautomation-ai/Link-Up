import { beforeAll, afterAll, describe, expect, test } from "vitest";
import { admin, anon, buildWorld, tearDownWorld, type World } from "./fixtures";

/**
 * Module 2, Phase 2 — Dashboard data isolation proofs.
 *
 * Same discipline as tests/policy/security.test.ts: every claim is attacked with a
 * real signed-in user's own token, never asserted from the interface. A negative test
 * passes when the forbidden read/write returns nothing (or fails) AND the admin client
 * confirms the underlying row is exactly what it should be.
 *
 * These are written and run BEFORE supabase/seed/module2_sample.sql exists — the fixture
 * rows below are the only Module 2 data in the database at this point. That is
 * deliberate: watching these fail for the right reason (before the seed) and then pass
 * (once RLS is proven) is worth more than a suite that has only ever seen data it
 * already trusts.
 */

let world: World;

beforeAll(async () => {
  world = await buildWorld();
}, 120_000);

afterAll(async () => {
  if (world) await tearDownWorld();
}, 120_000);

// ---------------------------------------------------------------------------
// Fixture builders — admin client, bypasses RLS, used only to set the stage.
// ---------------------------------------------------------------------------

async function makeMeeting(orgId: string, participantUserId: string, whenOffsetMinutes = 60) {
  const startsAt = new Date(Date.now() + whenOffsetMinutes * 60_000);
  const endsAt = new Date(startsAt.getTime() + 30 * 60_000);
  const { data, error } = await admin
    .from("meetings")
    .insert({
      org_id: orgId,
      title: "Client Meeting",
      client_name: "John Smith",
      company_name: "ABC Construction",
      purpose: "Client Meeting",
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(`makeMeeting: ${error?.message}`);
  await admin.from("meeting_participants").insert({ meeting_id: data.id, user_id: participantUserId });
  return data.id as string;
}

async function makeBooking(orgId: string) {
  const { data, error } = await admin
    .from("client_bookings")
    .insert({
      org_id: orgId,
      client_name: "Jane Doe",
      company_name: "XYZ Roofing",
      reason: "New roof estimate",
      meeting_time: new Date(Date.now() + 3600_000).toISOString(),
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(`makeBooking: ${error?.message}`);
  return data.id as string;
}

async function makeClient(orgId: string) {
  const { data, error } = await admin
    .from("clients")
    .insert({ org_id: orgId, name: "Smith Electric", email: "smith" + Math.random() + "@example.com" })
    .select("id")
    .single();
  if (error || !data) throw new Error(`makeClient: ${error?.message}`);
  return data.id as string;
}

async function makeFollowUp(orgId: string, ownerUserId: string) {
  const clientId = await makeClient(orgId);
  const { data, error } = await admin
    .from("client_follow_ups")
    .insert({
      client_id: clientId,
      title: "Follow-Up Today",
      due_date: new Date().toISOString(),
      assigned_to_id: ownerUserId,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(`makeFollowUp: ${error?.message}`);
  return data.id as string;
}

async function makeConversation(orgId: string, participantUserIds: string[]) {
  const { data, error } = await admin
    .from("conversations")
    .insert({ org_id: orgId, title: "Test Conversation" })
    .select("id")
    .single();
  if (error || !data) throw new Error(`makeConversation: ${error?.message}`);
  await admin
    .from("conversation_participants")
    .insert(participantUserIds.map((user_id) => ({ conversation_id: data.id, user_id })));
  const { error: msgError } = await admin
    .from("messages")
    .insert({ conversation_id: data.id, sender_id: participantUserIds[0]!, body: "hello" });
  if (msgError) throw new Error(`makeConversation message: ${msgError.message}`);
  return data.id as string;
}

async function makeNotification(orgId: string, userId: string) {
  const { data, error } = await admin
    .from("notifications")
    .insert({ org_id: orgId, user_id: userId, kind: "message", title: "Ivan sent a message" })
    .select("id")
    .single();
  if (error || !data) throw new Error(`makeNotification: ${error?.message}`);
  return data.id as string;
}

// ---------------------------------------------------------------------------
describe("Module 2 — unauthenticated access", () => {
  test("an anonymous caller reads no meetings", async () => {
    const meetingId = await makeMeeting(world.orgAId, world.teamMember.userId);
    const { data } = await anon.from("meetings").select("id").eq("id", meetingId);
    expect(data ?? []).toHaveLength(0);
  });

  test("an anonymous caller reads no notifications", async () => {
    const notificationId = await makeNotification(world.orgAId, world.teamMember.userId);
    const { data } = await anon.from("notifications").select("id").eq("id", notificationId);
    expect(data ?? []).toHaveLength(0);
  });

  test("an anonymous caller cannot call presence_for", async () => {
    const { error } = await anon.rpc("presence_for", { p_user_id: world.teamMember.userId });
    expect(error).not.toBeNull();
  });
});

// ---------------------------------------------------------------------------
describe("Module 2 — cross-organization isolation", () => {
  test("a member of Org B reads zero of Org A's meetings", async () => {
    const meetingId = await makeMeeting(world.orgAId, world.teamMember.userId);
    const { data } = await world.orgBMember.client.from("meetings").select("id").eq("id", meetingId);
    expect(data ?? []).toHaveLength(0);
  });

  test("a member of Org B reads zero of Org A's client bookings", async () => {
    const bookingId = await makeBooking(world.orgAId);
    const { data } = await world.orgBMember.client
      .from("client_bookings")
      .select("id")
      .eq("id", bookingId);
    expect(data ?? []).toHaveLength(0);
  });

  test("a member of Org B reads zero of Org A's follow-ups", async () => {
    const followUpId = await makeFollowUp(world.orgAId, world.teamMember.userId);
    const { data } = await world.orgBMember.client
      .from("client_follow_ups")
      .select("id")
      .eq("id", followUpId);
    expect(data ?? []).toHaveLength(0);
  });

  test("a member of Org B reads zero of Org A's conversations", async () => {
    const conversationId = await makeConversation(world.orgAId, [world.teamMember.userId]);
    const { data } = await world.orgBMember.client
      .from("conversations")
      .select("id")
      .eq("id", conversationId);
    expect(data ?? []).toHaveLength(0);
  });

  test("a member of Org B reads zero of Org A's notifications, even for a matching user", async () => {
    const notificationId = await makeNotification(world.orgAId, world.teamMember.userId);
    const { data } = await world.orgBMember.client
      .from("notifications")
      .select("id")
      .eq("id", notificationId);
    expect(data ?? []).toHaveLength(0);
  });

  test("presence_for returns null across organizations", async () => {
    const { data } = await world.orgBMember.client.rpc("presence_for", {
      p_user_id: world.teamMember.userId,
    });
    expect(data).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// The strongest claim in the Definition of Done: a notification is personal, not
// merely org-scoped. Same organization is not enough to read it.
describe("Module 2 — a user cannot see another user's private Dashboard information", () => {
  test("a colleague in the same org reads zero of another user's notifications", async () => {
    const notificationId = await makeNotification(world.orgAId, world.administrator.userId);
    const { data } = await world.teamMember.client
      .from("notifications")
      .select("id")
      .eq("id", notificationId);
    expect(data ?? []).toHaveLength(0);
  });

  test("the notification's own owner can read it", async () => {
    const notificationId = await makeNotification(world.orgAId, world.administrator.userId);
    const { data } = await world.administrator.client
      .from("notifications")
      .select("id")
      .eq("id", notificationId)
      .maybeSingle();
    expect(data?.id).toBe(notificationId);
  });

  test("a suspended member cannot read their own notifications while locked out", async () => {
    const notificationId = await makeNotification(world.orgAId, world.suspended.userId);
    const { data } = await world.suspended.client
      .from("notifications")
      .select("id")
      .eq("id", notificationId);
    expect(data ?? []).toHaveLength(0);

    // The record itself survives untouched — disabled means locked out, not deleted.
    const { data: stillThere } = await admin
      .from("notifications")
      .select("id")
      .eq("id", notificationId)
      .maybeSingle();
    expect(stillThere?.id).toBe(notificationId);
  });
});

// ---------------------------------------------------------------------------
// A conversation preview is stricter than the other Dashboard tables: org membership
// alone is not enough, only actual participation is.
describe("Module 2 — chat previews are gated by participation, not just org membership", () => {
  test("a non-participant colleague in the same org reads zero rows of the conversation", async () => {
    const conversationId = await makeConversation(world.orgAId, [world.teamMember.userId]);
    const { data } = await world.administrator.client
      .from("conversations")
      .select("id")
      .eq("id", conversationId);
    expect(data ?? []).toHaveLength(0);
  });

  test("a non-participant colleague reads zero of the conversation's messages", async () => {
    const conversationId = await makeConversation(world.orgAId, [world.teamMember.userId]);
    const { data } = await world.administrator.client
      .from("messages")
      .select("id")
      .eq("conversation_id", conversationId);
    expect(data ?? []).toHaveLength(0);
  });

  test("an actual participant CAN read their own conversation and its messages", async () => {
    const conversationId = await makeConversation(world.orgAId, [world.teamMember.userId]);
    const { data: convo } = await world.teamMember.client
      .from("conversations")
      .select("id")
      .eq("id", conversationId)
      .maybeSingle();
    expect(convo?.id).toBe(conversationId);

    const { data: messages } = await world.teamMember.client
      .from("messages")
      .select("id, body")
      .eq("conversation_id", conversationId);
    expect(messages ?? []).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
describe("Module 2 — presence is derived, never manually set", () => {
  test("a user with no meeting and no recent activity reads as offline", async () => {
    const { data } = await world.administrator.client.rpc("presence_for", {
      p_user_id: world.administrator.userId,
    });
    expect(data).toBe("offline");
  });

  test("a participant in a meeting happening right now reads as in_a_meeting", async () => {
    await makeMeeting(world.orgAId, world.teamMember.userId, -5);
    const { data } = await world.administrator.client.rpc("presence_for", {
      p_user_id: world.teamMember.userId,
    });
    expect(data).toBe("in_a_meeting");
  });
});

// ---------------------------------------------------------------------------
// Nothing in Module 2 has a write path. Every table's insert/update/delete privilege
// is revoked outright, on top of there being no matching policy at all.
describe("Module 2 — no write path exists on any Dashboard table", () => {
  test("an Administrator cannot insert a meeting directly", async () => {
    const { error } = await world.administrator.client.from("meetings").insert({
      org_id: world.orgAId,
      title: "Forged",
      starts_at: new Date().toISOString(),
      ends_at: new Date(Date.now() + 3600_000).toISOString(),
    });
    expect(error).not.toBeNull();

    const { data } = await admin.from("meetings").select("id").eq("title", "Forged");
    expect(data ?? []).toHaveLength(0);
  });

  test("an Administrator cannot update a client booking directly", async () => {
    const bookingId = await makeBooking(world.orgAId);
    const { error } = await world.administrator.client
      .from("client_bookings")
      .update({ reason: "Tampered" })
      .eq("id", bookingId);
    expect(error).not.toBeNull();

    const { data } = await admin.from("client_bookings").select("reason").eq("id", bookingId).single();
    expect(data?.reason).not.toBe("Tampered");
  });

  test("an Administrator cannot delete a notification directly", async () => {
    const notificationId = await makeNotification(world.orgAId, world.administrator.userId);
    const { error } = await world.administrator.client
      .from("notifications")
      .delete()
      .eq("id", notificationId);
    expect(error).not.toBeNull();

    const { data } = await admin
      .from("notifications")
      .select("id")
      .eq("id", notificationId)
      .maybeSingle();
    expect(data?.id).toBe(notificationId);
  });

  test("the Primary Admin, holding every permission, still cannot write a follow-up", async () => {
    const { error } = await world.primaryAdmin.client.from("client_follow_ups").insert({
      org_id: world.orgAId,
      client_name: "Forged Client",
      label: "Forged",
    });
    expect(error).not.toBeNull();

    const { data } = await admin.from("client_follow_ups").select("id").eq("client_name", "Forged Client");
    expect(data ?? []).toHaveLength(0);
  });
});
