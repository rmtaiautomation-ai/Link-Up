/**
 * Meetings & calling types — Module 6.
 *
 * These types mirror the database schema exactly so that Supabase query results
 * can be cast without transformation. Camel-cased field names are used throughout
 * the application layer; the DB uses snake_case — queries map at the select boundary.
 */

// ---------------------------------------------------------------------------
// Enum-like literals
// ---------------------------------------------------------------------------

export type MeetingType = "call" | "team_meeting" | "instant" | "client";

export type MeetingStatus =
  | "pending"
  | "ringing"
  | "active"
  | "declined"
  | "missed"
  | "ended"
  | "scheduled"
  | "waiting"
  | "in_progress"
  | "cancelled";

export type CallStatus =
  | "ringing"
  | "answered"
  | "declined"
  | "missed"
  | "cancelled";

// ---------------------------------------------------------------------------
// Meeting
// ---------------------------------------------------------------------------

export type Meeting = {
  id: string;
  orgId: string;
  title: string;
  /** Random UUID-based Jitsi room name — never guessable. */
  roomId: string;
  meetingType: MeetingType;
  hostId: string;
  /** Null for person-to-person calls; set for team meetings. */
  teamId: string | null;
  status: MeetingStatus;
  startedAt: string | null;
  endedAt: string | null;
  lastActivityAt?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  durationSeconds: number | null;
  createdAt: string;
  clientId?: string | null;
  bookingUid?: string | null;
  timezone?: string | null;
  notes?: string | null;
  /** Populated by join queries — not a DB column. */
  hostName?: string | null;
  hostAvatarUrl?: string | null;
};

// ---------------------------------------------------------------------------
// CallSignal
// ---------------------------------------------------------------------------

export type CallSignal = {
  id: string;
  meetingId: string;
  callerId: string;
  calleeId: string;
  status: CallStatus;
  createdAt: string;
  respondedAt: string | null;
  /** Populated by join queries — not a DB column. */
  callerName?: string | null;
  callerAvatarUrl?: string | null;
  calleeName?: string | null;
};

// ---------------------------------------------------------------------------
// Room info — returned to the client after creating / joining a meeting
// ---------------------------------------------------------------------------

/** Everything the client needs to load the Jitsi meeting room. */
export type RoomInfo = {
  meetingId: string;
  roomId: string;
  /** The full Jitsi URL: `https://meet.jit.si/<roomId>` */
  jitsiUrl: string;
  /** Display name to pass to Jitsi for the joining user. */
  displayName: string;
};
