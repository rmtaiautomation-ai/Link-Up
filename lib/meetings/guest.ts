import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { guestBookingStatus, type GuestMeetingView } from "./guest-state";

export type GuestBookingRow = {
  id: string; org_id: string; client_id: string; booking_uid: string; room_id: string;
  status: string; title: string; team_id: string | null;
  starts_at: string | null; ends_at: string | null; last_activity_at?: string | null; ended_at: string | null; timezone: string | null;
  client: { name: string | null; email: string | null } | { name: string | null; email: string | null }[] | null;
};

/** Booking UID is the guest capability. Email alone is not an authenticated identity. */
export async function readGuestBooking(bookingUid: string): Promise<GuestBookingRow | null> {
  if (typeof bookingUid !== "string" || !/^[a-zA-Z0-9_-]{8,128}$/.test(bookingUid)) return null;
  const { data, error } = await createAdminClient().from("meetings")
    .select("id, org_id, client_id, booking_uid, room_id, status, title, team_id, starts_at, ends_at, ended_at, last_activity_at, timezone, client:clients(name, email)")
    .eq("booking_uid", bookingUid).eq("meeting_type", "client").maybeSingle();
  if (error) throw new Error("Could not load this booking. Please try again.");
  return data as GuestBookingRow | null;
}

/** Deliberately excludes room identifiers, tokens, email and organization metadata. */
export function guestMeetingView(row: GuestBookingRow): GuestMeetingView {
  const client = Array.isArray(row.client) ? row.client[0] : row.client;
  return { status: guestBookingStatus(row), title: row.title, startsAt: row.starts_at,
    timezone: row.timezone, clientName: client?.name ?? "Guest" };
}
