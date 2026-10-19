"use server";
import { readGuestBooking, guestMeetingView } from "@/lib/meetings/guest";
import type { GuestResult } from "@/lib/meetings/guest-state";
import { createAdminClient } from "@/lib/supabase/admin";

export async function recordGuestMeetingActivity(bookingUid: string): Promise<boolean> {
  try {
    const meeting = await readGuestBooking(bookingUid);
    if (!meeting || guestMeetingView(meeting).status !== "in_progress") return false;
    const { data, error } = await createAdminClient().rpc("record_guest_meeting_activity", { p_booking_uid: bookingUid });
    return !error && data === true;
  } catch { return false; }
}

export async function guestCheckStatus(bookingUid: string): Promise<GuestResult> {
  try {
    const meeting = await readGuestBooking(bookingUid);
    return meeting ? { ok: true, meeting: guestMeetingView(meeting) } : { ok: false, error: "This booking is no longer available." };
  } catch { return { ok: false, error: "Could not check the meeting. Please try again." }; }
}
