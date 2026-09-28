import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getAccessState } from "@/lib/auth/access";
import { cache } from "react";

export type UserPreferences = {
  theme: "light" | "dark" | "system";
  notify_messages: boolean;
  notify_meetings: boolean;
  notify_client_bookings: boolean;
  notify_follow_ups: boolean;
  meeting_reminder_timing: number;
};

export const getUserPreferences = cache(async (): Promise<UserPreferences> => {
  const access = await getAccessState();
  if (access.kind !== "allowed") {
    throw new Error("Unauthorized");
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("user_preferences")
    .select("*")
    .eq("user_id", access.viewer.userId)
    .maybeSingle();

  if (error) {
    throw new Error("Failed to load user preferences");
  }

  // Default values if no row exists yet
  if (!data) {
    return {
      theme: "system",
      notify_messages: true,
      notify_meetings: true,
      notify_client_bookings: true,
      notify_follow_ups: true,
      meeting_reminder_timing: 35,
    };
  }

  return {
    theme: data.theme as "light" | "dark" | "system",
    notify_messages: data.notify_messages,
    notify_meetings: data.notify_meetings,
    notify_client_bookings: data.notify_client_bookings,
    notify_follow_ups: data.notify_follow_ups,
    meeting_reminder_timing: data.meeting_reminder_timing,
  };
});
