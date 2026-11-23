import type { Meeting, MeetingStatus } from "./types";

type StateInput = Pick<Meeting, "status"> & Partial<Pick<Meeting, "endedAt" | "endsAt" | "startsAt" | "createdAt" | "lastActivityAt">>;

export const MEETING_ACTIVITY_LEASE_MS = 120_000;
export const DEFAULT_MEETING_DURATION_MS = 4 * 3_600_000;

export function hasRecentMeetingActivity(lastActivityAt: string | null | undefined, now = Date.now()) {
  const activity = Date.parse(lastActivityAt ?? "");
  return Number.isFinite(activity) && activity <= now && now - activity < MEETING_ACTIVITY_LEASE_MS;
}

/** A scheduled end expires abandoned rooms; recent joined-conference activity permits overruns. */
export function getMeetingDisplayStatus(meeting: StateInput, now = Date.now()): MeetingStatus | "past" {
  if (["ended", "cancelled", "declined", "missed"].includes(meeting.status)) return meeting.status;
  if (meeting.endedAt) return "ended";
  if (meeting.status === "ringing" && meeting.createdAt && now - Date.parse(meeting.createdAt) >= 75_000) return "past";
  const start = Date.parse(meeting.startsAt ?? meeting.createdAt ?? "");
  const end = meeting.endsAt ? Date.parse(meeting.endsAt) : start + DEFAULT_MEETING_DURATION_MS;
  if (meeting.status === "active" || meeting.status === "in_progress") {
    return (Number.isFinite(end) && now < end) || hasRecentMeetingActivity(meeting.lastActivityAt, now)
      ? meeting.status : "past";
  }
  if (Number.isFinite(end) && end <= now) return "past";
  return meeting.status;
}
