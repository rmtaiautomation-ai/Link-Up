"use server";

import { createAdminClient } from "@/lib/supabase/admin";

export async function guestCheckStatus(bookingUid: string) {
  if (!bookingUid || typeof bookingUid !== "string") return null;

  const supabase = createAdminClient();
  const { data: meeting } = await supabase
    .from("meetings")
    .select("status")
    .eq("booking_uid", bookingUid)
    .single();

  if (!meeting) return null;
  return meeting.status;
}
