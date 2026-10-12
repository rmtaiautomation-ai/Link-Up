import type { Meeting, MeetingStatus } from "./types";

type StateInput = Pick<Meeting, "status"> & Partial<Pick<Meeting, "endedAt" | "endsAt" | "startsAt" | "createdAt">>;

/** Scheduled time is not proof that a live conference has actually ended. */
export function getMeetingDisplayStatus(meeting: StateInput, now = Date.now()): MeetingStatus | "past" {
  if (["ended", "cancelled", "declined", "missed"].includes(meeting.status)) return meeting.status;
  if (meeting.endedAt) return "ended";
  if (meeting.status === "active" || meeting.status === "in_progress") return meeting.status;
  if (meeting.status === "ringing" && meeting.createdAt && now - Date.parse(meeting.createdAt) > 45_000) return "past";
  if (meeting.endsAt && Date.parse(meeting.endsAt) <= now) return "past";
  return meeting.status;
}
