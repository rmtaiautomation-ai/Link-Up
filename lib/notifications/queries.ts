import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getAccessState } from "@/lib/auth/access";
import {
  NotificationItem,
  NotificationPreferences,
  DEFAULT_PREFERENCES,
  getNotificationTargetHref,
} from "./types";

/**
 * Fetches notifications for the current authenticated viewer.
 *
 * RLS ensures that callers only ever receive their own notifications within
 * their active organization.
 */
export async function getMyNotifications(
  limit = 50,
  offset = 0,
): Promise<NotificationItem[]> {
  const access = await getAccessState();
  if (access.kind !== "allowed") return [];

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("notifications")
    .select(`
      id,
      org_id,
      user_id,
      kind,
      title,
      body,
      actor_id,
      related_type,
      related_id,
      read_at,
      created_at,
      event_id,
      metadata,
      actor:profiles!notifications_actor_id_fkey(
        full_name,
        avatar_url
      )
    `)
    .eq("user_id", access.viewer.userId)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (error || !data) {
    console.error("[notifications] getMyNotifications query error:", error);
    return [];
  }

  return data
    .filter((row: any) => {
      if (!row.body) return true;
      const trimmed = String(row.body).trim();
      return !trimmed.startsWith('{"event":') && !trimmed.startsWith("{'event':");
    })
    .map((row: any) => {
    const actor = Array.isArray(row.actor) ? row.actor[0] : row.actor;
    return {
      id: row.id,
      orgId: row.org_id,
      userId: row.user_id,
      kind: row.kind,
      title: row.title,
      body: row.body,
      actorId: row.actor_id,
      actorName: actor?.full_name ?? null,
      actorAvatarUrl: actor?.avatar_url ?? null,
      relatedType: row.related_type,
      relatedId: row.related_id,
      readAt: row.read_at,
      createdAt: row.created_at,
      eventId: row.event_id,
      metadata: row.metadata,
      targetHref: getNotificationTargetHref({
        kind: row.kind,
        relatedType: row.related_type,
        relatedId: row.related_id,
        metadata: row.metadata,
      }),
    };
  });
}

/**
 * Returns the count of unread notifications for the current viewer.
 */
export async function getUnreadNotificationCount(): Promise<number> {
  const access = await getAccessState();
  if (access.kind !== "allowed") return 0;

  const supabase = await createClient();

  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", access.viewer.userId)
    .is("read_at", null);

  if (error) {
    console.error("[notifications] getUnreadNotificationCount query error:", error);
    return 0;
  }

  return count ?? 0;
}

/**
 * Fetches the user's notification preferences with fallback to defaults.
 */
export async function getNotificationPreferences(): Promise<NotificationPreferences> {
  const access = await getAccessState();
  if (access.kind !== "allowed") {
    return {
      userId: "",
      ...DEFAULT_PREFERENCES,
    };
  }

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("notification_preferences")
    .select("messages, meeting_reminders, client_bookings, meeting_reminder_minutes")
    .eq("user_id", access.viewer.userId)
    .maybeSingle();

  if (error || !data) {
    return {
      userId: access.viewer.userId,
      ...DEFAULT_PREFERENCES,
    };
  }

  return {
    userId: access.viewer.userId,
    messages: data.messages,
    meetingReminders: data.meeting_reminders,
    clientBookings: data.client_bookings,
    meetingReminderMinutes: data.meeting_reminder_minutes || [30, 5],
  };
}
