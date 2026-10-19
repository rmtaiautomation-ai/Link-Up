import { getMeetingDisplayStatus } from "./lifecycle";
import type { MeetingStatus } from "./types";

export type GuestStatus = "scheduled" | "waiting" | "in_progress" | "ended" | "cancelled" | "expired";
export type GuestMeetingView = { status: GuestStatus; title: string; startsAt: string | null; timezone: string | null; clientName: string };
export type GuestBookingChoice = { bookingUid: string; title: string; startsAt: string | null; timezone: string | null };
export type GuestLookupResult = { ok: boolean; error?: string; bookingUid?: string; choices?: GuestBookingChoice[] };
export type GuestResult = { ok: true; meeting: GuestMeetingView } | { ok: false; error: string };

export function guestBookingStatus(row: {
  status: string; starts_at?: string | null; ends_at?: string | null; ended_at?: string | null; last_activity_at?: string | null;
}, now = Date.now()): GuestStatus {
  if (row.status === "cancelled") return "cancelled";
  if (row.ended_at || row.status === "ended") return "ended";
  if (["declined", "missed"].includes(row.status)) return "expired";
  if (["in_progress", "active"].includes(row.status)) {
    return getMeetingDisplayStatus({ status: row.status as MeetingStatus, startsAt: row.starts_at,
      endsAt: row.ends_at, lastActivityAt: row.last_activity_at }, now) === "past" ? "expired" : "in_progress";
  }
  if (!["scheduled", "waiting"].includes(row.status)) return "expired";
  const start = row.starts_at ? Date.parse(row.starts_at) : NaN;
  const end = row.ends_at ?? (Number.isFinite(start) ? new Date(start + 3600000).toISOString() : null);
  if (!end || !Number.isFinite(Date.parse(end))) return "expired";
  const status = getMeetingDisplayStatus({ status: row.status as MeetingStatus, endsAt: end }, now);
  return status === "past" ? "expired" : row.status as "scheduled" | "waiting";
}

export function isGuestBookingAvailable(status: GuestStatus) {
  return ["scheduled", "waiting", "in_progress"].includes(status);
}

export function formatGuestAppointment(startsAt: string, timezone: string | null) {
  const date = new Date(startsAt);
  if (!Number.isFinite(date.getTime())) return "Please check your confirmation email for the appointment time.";
  try { return date.toLocaleString(undefined, { timeZone: timezone ?? undefined, timeZoneName: "short" }); }
  catch { return date.toLocaleString(undefined, { timeZoneName: "short" }); }
}
