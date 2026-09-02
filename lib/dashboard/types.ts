/**
 * Shared shapes for the Dashboard data layer (lib/dashboard/*).
 *
 * No "server-only" import here on purpose: these are plain data shapes, safe for a
 * Client Component to import for prop types, unlike lib/auth/access.ts.
 */

export type PresenceStatus = "available" | "in_a_meeting" | "away" | "offline";

/** Human-readable presence text — never rely on the dot colour alone (spec §16). */
export const PRESENCE_LABELS: Record<PresenceStatus, string> = {
  available: "Available",
  in_a_meeting: "In a meeting",
  away: "Away",
  offline: "Offline",
};

export type UpcomingMeeting = {
  id: string;
  title: string;
  clientName: string | null;
  companyName: string | null;
  purpose: string | null;
  startsAt: string;
  endsAt: string;
};

export type ClientBooking = {
  id: string;
  clientName: string;
  companyName: string | null;
  reason: string | null;
  meetingTime: string;
  acknowledgedAt: string | null;
};

export type ChatPreview = {
  conversationId: string;
  title: string | null;
  lastMessageAt: string | null;
  senderName: string | null;
  body: string | null;
};

export type FollowUp = {
  id: string;
  clientName: string;
  companyName: string | null;
  label: string;
  dueOn: string | null;
};

export type NotificationKind = "client_booking" | "message" | "meeting_soon" | "file" | "follow_up";

export type DashboardNotification = {
  id: string;
  kind: NotificationKind;
  title: string;
  readAt: string | null;
  createdAt: string;
};

export type TeamMemberSummary = {
  userId: string;
  name: string;
  presence: PresenceStatus;
};

/**
 * A Needs Attention row (spec §4). `sortAt` is the moment the item's urgency is
 * measured from — soonest first — and is never rendered, only sorted on.
 */
export type AttentionItem =
  | { kind: "meeting_soon"; id: string; label: string; sortAt: string }
  | { kind: "new_booking"; id: string; label: string; sortAt: string }
  | { kind: "follow_up_due"; id: string; label: string; sortAt: string };
