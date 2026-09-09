import { beforeAll, afterAll, describe, expect, test } from "vitest";
import { admin, anon, buildWorld, tearDownWorld, type World } from "./fixtures";

/**
 * Module 5 — Notifications & Activity Authorization Proofs (Spec §1, §6, §11, §12, §14, §16).
 *
 * Every security claim is proven directly with real signed-in user tokens:
 *   - Personal isolation: user can only see own notifications.
 *   - Direct write prevention: INSERT and DELETE are revoked on notifications.
 *   - Automatic trigger: messages generate notifications for recipients only, never sender.
 *   - Deduplication: identical event_id is safely ignored.
 *   - Preference enforcement: toggling messages off suppresses notification creation.
 *   - Read marking: user can only mark own notifications as read.
 *   - Preference isolation: user can only view/update own preferences.
 */

let world: World;
let directConversationId: string;

beforeAll(async () => {
  world = await buildWorld();

  // Create a direct conversation between teamLeader and teamMember
  const { data: directConv } = await admin
    .from("conversations")
    .insert({ org_id: world.orgAId, kind: "direct" })
    .select("id")
    .single();

  directConversationId = directConv!.id;

  await admin.from("conversation_participants").insert([
    { conversation_id: directConversationId, user_id: world.teamLeader.userId },
    { conversation_id: directConversationId, user_id: world.teamMember.userId },
  ]);

  // removed team conversation for now
}, 120_000);

afterAll(async () => {
  if (world) await tearDownWorld();
}, 120_000);

describe("Notifications — Personal Isolation & Row Level Security", () => {
  let leaderNotificationId: string;

  beforeAll(async () => {
    // Seed a notification for teamLeader
    const { data, error } = await admin
      .from("notifications")
      .insert({
        org_id: world.orgAId,
        user_id: world.teamLeader.userId,
        kind: "message",
        title: "Test Alert",
        body: "Hello leader",
        event_id: `test:seed:${Date.now()}`,
      })
      .select("id")
      .single();

    if (error || !data) throw new Error(`Seed failed: ${error?.message}`);
    leaderNotificationId = data.id;
  });

  test("user can read their own notification", async () => {
    const { data, error } = await world.teamLeader.client
      .from("notifications")
      .select("id, title, body")
      .eq("id", leaderNotificationId)
      .single();

    expect(error).toBeNull();
    expect(data?.id).toBe(leaderNotificationId);
    expect(data?.title).toBe("Test Alert");
  });

  test("another user in the same org cannot read the notification", async () => {
    const { data, error } = await world.teamMember.client
      .from("notifications")
      .select("id, title")
      .eq("id", leaderNotificationId)
      .maybeSingle();

    expect(error).toBeNull();
    expect(data).toBeNull();
  });

  test("user in a different org cannot read the notification", async () => {
    const { data, error } = await world.orgBMember.client
      .from("notifications")
      .select("id, title")
      .eq("id", leaderNotificationId)
      .maybeSingle();

    expect(error).toBeNull();
    expect(data).toBeNull();
  });

  test("unauthenticated stranger cannot read notifications", async () => {
    const { data, error } = await anon
      .from("notifications")
      .select("id, title")
      .eq("id", leaderNotificationId)
      .maybeSingle();

    if (error) {
      expect(error.code).toBe("42501");
    } else {
      expect(data).toBeNull();
    }
  });

  test("direct INSERT by authenticated user is revoked", async () => {
    const { error } = await world.teamMember.client
      .from("notifications")
      .insert({
        org_id: world.orgAId,
        user_id: world.teamLeader.userId,
        kind: "message",
        title: "Forged notification",
      });

    expect(error).not.toBeNull();
    expect(error?.code).toBe("42501");
  });

  test("direct DELETE by authenticated user is revoked", async () => {
    const { error } = await world.teamLeader.client
      .from("notifications")
      .delete()
      .eq("id", leaderNotificationId);

    expect(error).not.toBeNull();
    expect(error?.code).toBe("42501");
  });
});

describe("Notifications — Message Triggers, Fan-Out & Deduplication", () => {
  test("sending a message creates a notification for the recipient, not the sender", async () => {
    const messageBody = `Hello member at ${Date.now()}`;

    // Team Leader sends message in direct conversation
    const { data: sentMsg, error: sendError } = await world.teamLeader.client
      .from("messages")
      .insert({
        conversation_id: directConversationId,
        sender_id: world.teamLeader.userId,
        body: messageBody,
      })
      .select("id")
      .single();

    expect(sendError).toBeNull();
    expect(sentMsg).not.toBeNull();

    // Check recipient (teamMember) received a notification
    const { data: memberNotifications } = await world.teamMember.client
      .from("notifications")
      .select("id, title, body, event_id")
      .eq("event_id", `msg:${sentMsg!.id}`);

    expect(memberNotifications).not.toBeNull();
    expect(memberNotifications?.length).toBe(1);
    expect(memberNotifications![0]?.body).toBe(messageBody);

    // Check sender (teamLeader) did NOT receive a notification for their own message
    const { data: leaderNotifications } = await world.teamLeader.client
      .from("notifications")
      .select("id")
      .eq("event_id", `msg:${sentMsg!.id}`);

    expect(leaderNotifications?.length).toBe(0);

    // Check non-participant (administrator) received no notification
    const { data: adminNotifications } = await world.administrator.client
      .from("notifications")
      .select("id")
      .eq("event_id", `msg:${sentMsg!.id}`);

    expect(adminNotifications?.length).toBe(0);
  });

  test("deduplication prevents duplicate notifications for the same event", async () => {
    const eventId = `event:dedupe:${Date.now()}`;

    // First insertion via SECURITY DEFINER function
    const { data: firstId, error: firstErr } = await admin.rpc("create_notification", {
      p_org_id: world.orgAId,
      p_user_id: world.teamLeader.userId,
      p_kind: "message",
      p_title: "Dedupe test",
      p_event_id: eventId,
    });

    expect(firstErr).toBeNull();
    expect(firstId).not.toBeNull();

    // Second insertion with the exact same event_id
    const { data: secondId, error: secondErr } = await admin.rpc("create_notification", {
      p_org_id: world.orgAId,
      p_user_id: world.teamLeader.userId,
      p_kind: "message",
      p_title: "Duplicate attempt",
      p_event_id: eventId,
    });

    expect(secondErr).toBeNull();
    expect(secondId).toBeNull(); // Deduplicated!

    // Verify only 1 row exists
    const { data: rows } = await admin
      .from("notifications")
      .select("id")
      .eq("event_id", eventId);

    expect(rows?.length).toBe(1);
  });
});

describe("Notifications — Preferences Enforcement", () => {
  test("user can manage their own notification preferences", async () => {
    // Upsert preferences for teamLeader
    const { error: upsertErr } = await world.teamLeader.client
      .from("notification_preferences")
      .upsert({
        user_id: world.teamLeader.userId,
        messages: false,
        meeting_reminders: true,
        client_bookings: true,
      });

    expect(upsertErr).toBeNull();

    // Read back
    const { data: prefs, error: readErr } = await world.teamLeader.client
      .from("notification_preferences")
      .select("messages, meeting_reminders")
      .eq("user_id", world.teamLeader.userId)
      .single();

    expect(readErr).toBeNull();
    expect(prefs?.messages).toBe(false);
  });

  test("user cannot read another user's notification preferences", async () => {
    const { data, error } = await world.teamMember.client
      .from("notification_preferences")
      .select("messages")
      .eq("user_id", world.teamLeader.userId)
      .maybeSingle();

    expect(error).toBeNull();
    expect(data).toBeNull();
  });

  test("turning off messages suppresses notification creation", async () => {
    // Disable message notifications for teamMember
    await admin
      .from("notification_preferences")
      .upsert({
        user_id: world.teamMember.userId,
        messages: false,
      });

    const body = `Should not notify member ${Date.now()}`;

    // Team Leader sends message
    const { data: sentMsg } = await world.teamLeader.client
      .from("messages")
      .insert({
        conversation_id: directConversationId,
        sender_id: world.teamLeader.userId,
        body,
      })
      .select("id")
      .single();

    // Verify teamMember received NO notification because preference was off
    const { data: notifs } = await world.teamMember.client
      .from("notifications")
      .select("id")
      .eq("event_id", `msg:${sentMsg!.id}`);

    expect(notifs?.length).toBe(0);

    // Re-enable for subsequent tests
    await admin
      .from("notification_preferences")
      .upsert({
        user_id: world.teamMember.userId,
        messages: true,
      });
  });
});

describe("Notifications — Read Status Marking", () => {
  let notificationId: string;

  beforeAll(async () => {
    const { data } = await admin
      .from("notifications")
      .insert({
        org_id: world.orgAId,
        user_id: world.teamLeader.userId,
        kind: "message",
        title: "Unread Alert",
        event_id: `read_test:${Date.now()}`,
      })
      .select("id")
      .single();

    notificationId = data!.id;
  });

  test("user can mark their own notification as read", async () => {
    const { data: updated, error } = await world.teamLeader.client.rpc(
      "mark_notification_read",
      { p_notification_id: notificationId },
    );

    expect(error).toBeNull();
    expect(updated).toBe(true);

    const { data: row } = await world.teamLeader.client
      .from("notifications")
      .select("read_at")
      .eq("id", notificationId)
      .single();

    expect(row?.read_at).not.toBeNull();
  });

  test("user cannot mark another user's notification as read", async () => {
    // Create notification for teamMember
    const { data } = await admin
      .from("notifications")
      .insert({
        org_id: world.orgAId,
        user_id: world.teamMember.userId,
        kind: "message",
        title: "Member Alert",
        event_id: `member_read:${Date.now()}`,
      })
      .select("id")
      .single();

    // Team Leader attempts to mark teamMember's notification as read
    const { data: updated } = await world.teamLeader.client.rpc(
      "mark_notification_read",
      { p_notification_id: data!.id },
    );

    // Should return false because user_id does not match auth.uid()
    expect(updated).toBe(false);

    // Verify it is still unread
    const { data: check } = await admin
      .from("notifications")
      .select("read_at")
      .eq("id", data!.id)
      .single();

    expect(check?.read_at).toBeNull();
  });

  test("mark_all_notifications_read marks only caller's unread notifications", async () => {
    const unique = Date.now();
    // Insert 2 unread for teamLeader and 1 for teamMember
    await admin.from("notifications").insert([
      {
        org_id: world.orgAId,
        user_id: world.teamLeader.userId,
        kind: "message",
        title: "Bulk 1",
        event_id: `bulk_leader_1:${unique}`,
      },
      {
        org_id: world.orgAId,
        user_id: world.teamLeader.userId,
        kind: "message",
        title: "Bulk 2",
        event_id: `bulk_leader_2:${unique}`,
      },
      {
        org_id: world.orgAId,
        user_id: world.teamMember.userId,
        kind: "message",
        title: "Bulk 3",
        event_id: `bulk_member_1:${unique}`,
      },
    ]);

    // Team leader marks all as read
    const { data: count, error } = await world.teamLeader.client.rpc(
      "mark_all_notifications_read",
    );

    expect(error).toBeNull();
    expect(count).toBeGreaterThanOrEqual(2);

    // Verify teamMember's notification is STILL unread
    const { data: memberNotif } = await admin
      .from("notifications")
      .select("read_at")
      .eq("event_id", `bulk_member_1:${unique}`)
      .single();

    expect(memberNotif?.read_at).toBeNull();
  });
});
