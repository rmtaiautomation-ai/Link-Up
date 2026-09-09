"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAccessState } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { describeActionError, type ActionResult } from "@/lib/members/errors";

const Uuid = z.string().uuid();

const NotificationPreferencesSchema = z.object({
  messages: z.boolean().optional(),
  meetingReminders: z.boolean().optional(),
  clientBookings: z.boolean().optional(),
  meetingReminderMinutes: z.array(z.number().int().positive()).optional(),
});

/**
 * Marks a single notification as read — spec §6.
 */
export async function markNotificationRead(notificationId: string): Promise<ActionResult> {
  const parsedId = Uuid.safeParse(notificationId);
  if (!parsedId.success) return { ok: false, error: "Invalid notification ID." };

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const supabase = await createClient();

  const { error } = await supabase.rpc("mark_notification_read", {
    p_notification_id: parsedId.data,
  });

  if (error) {
    return { ok: false, error: describeActionError(error, "Could not mark notification as read.") };
  }

  revalidatePath("/notifications");
  revalidatePath("/dashboard");
  return { ok: true };
}

/**
 * Marks all unread notifications for the viewer as read — spec §6.
 */
export async function markAllNotificationsRead(): Promise<ActionResult> {
  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const supabase = await createClient();

  const { error } = await supabase.rpc("mark_all_notifications_read");

  if (error) {
    return { ok: false, error: describeActionError(error, "Could not mark all as read.") };
  }

  revalidatePath("/notifications");
  revalidatePath("/dashboard");
  return { ok: true };
}

/**
 * Updates the user's notification preferences — spec §11, §12.
 */
export async function updateNotificationPreferences(
  input: z.infer<typeof NotificationPreferencesSchema>,
): Promise<ActionResult> {
  const parsed = NotificationPreferencesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid preference settings." };

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const supabase = await createClient();

  const payload: Record<string, unknown> = {
    user_id: access.viewer.userId,
    updated_at: new Date().toISOString(),
  };

  if (parsed.data.messages !== undefined) payload.messages = parsed.data.messages;
  if (parsed.data.meetingReminders !== undefined) payload.meeting_reminders = parsed.data.meetingReminders;
  if (parsed.data.clientBookings !== undefined) payload.client_bookings = parsed.data.clientBookings;
  if (parsed.data.meetingReminderMinutes !== undefined) payload.meeting_reminder_minutes = parsed.data.meetingReminderMinutes;

  const { error } = await supabase
    .from("notification_preferences")
    .upsert(payload, { onConflict: "user_id" });

  if (error) {
    return { ok: false, error: describeActionError(error, "Could not save notification preferences.") };
  }

  revalidatePath("/notifications");
  return { ok: true };
}
