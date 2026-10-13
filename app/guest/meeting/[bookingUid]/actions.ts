"use server";
import { readGuestBooking, guestMeetingView } from "@/lib/meetings/guest";
import type { GuestResult } from "@/lib/meetings/guest-state";

export async function guestCheckStatus(bookingUid: string): Promise<GuestResult> {
  try {
    const meeting = await readGuestBooking(bookingUid);
    return meeting ? { ok: true, meeting: guestMeetingView(meeting) } : { ok: false, error: "This booking is no longer available." };
  } catch { return { ok: false, error: "Could not check the meeting. Please try again." }; }
}