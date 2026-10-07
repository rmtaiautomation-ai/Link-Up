/**
 * Notification types and helpers — Module 5.
 *
 * Enforces types for notifications, preference states, and navigation routes.
 */

export type NotificationKind =
  | "client_booking"
  | "client_waiting"
  | "message"
  | "team_message"
  | "meeting_soon"
  | "file"
  | "follow_up"
  | "admin_action"
  | "incoming_call"
  | "missed_call";

export type NotificationItem = {
  id: string;
  orgId: string;
  userId: string;
  kind: NotificationKind;
  title: string;
  body: string | null;
  actorId: string | null;
  actorName?: string | null;
  actorAvatarUrl?: string | null;
  relatedType: string | null;
  relatedId: string | null;
  readAt: string | null;
  createdAt: string;
  eventId?: string | null;
  metadata?: Record<string, unknown>;
  targetHref: string;
};

export type NotificationPreferences = {
  userId: string;
  messages: boolean;
  meetingReminders: boolean;
  clientBookings: boolean;
  meetingReminderMinutes: number[];
};

export const DEFAULT_PREFERENCES: Omit<NotificationPreferences, "userId"> = {
  messages: true,
  meetingReminders: true,
  clientBookings: true,
  meetingReminderMinutes: [30, 5],
};

/**
 * Derives a functional, authentic navigation URL for each notification (spec §7).
 * Never emits dead or dummy routes (# or javascript:void).
 */
export function getNotificationTargetHref(item: {
  kind: NotificationKind;
  relatedType: string | null;
  relatedId: string | null;
  metadata?: Record<string, unknown>;
}): string {
  const metaConvId = item.metadata?.conversation_id as string | undefined;
  const conversationId = metaConvId || (item.relatedType === "conversation" ? item.relatedId : null);

  if (item.kind === "message" || item.kind === "team_message" || conversationId) {
    return conversationId ? `/chats?c=${encodeURIComponent(conversationId)}` : "/chats";
  }

  if (
    (item.kind === "missed_call" || item.kind === "incoming_call") &&
    item.relatedType === "meeting" &&
    item.relatedId
  ) {
    return `/meetings/${encodeURIComponent(item.relatedId)}`;
  }

  if (item.kind === "meeting_soon" || item.relatedType === "meeting") {
    return "/meetings";
  }

  if (item.kind === "client_booking" || item.kind === "follow_up" || item.relatedType === "client") {
    return "/dashboard";
  }

  if (item.kind === "client_waiting") {
    return "/meetings";
  }

  if (item.kind === "file") {
    return "/chats";
  }

  return "/notifications";
}

/** Formats a timestamp into friendly relative time (e.g., "5m ago", "2h ago", "Yesterday") */
export function formatRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSecs = Math.max(0, Math.floor(diffMs / 1000));

  if (diffSecs < 60) return "Just now";
  const diffMins = Math.floor(diffSecs / 60);
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** Formats a notification body, converting raw call_log JSON payloads into friendly human readable text */
export function formatNotificationBody(body: string | null): string {
  if (!body) return "";

  const trimmed = body.trim();
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed.event === "ended") {
        const secs = typeof parsed.durationSeconds === "number" ? parsed.durationSeconds : 0;
        if (secs > 0) {
          const m = Math.floor(secs / 60);
          const s = secs % 60;
          const durationStr = m > 0 ? (s > 0 ? `${m}m ${s}s` : `${m}m`) : `${s}s`;
          return `Call ended (${durationStr})`;
        }
        return "Call ended";
      }
      if (parsed.event === "started") {
        return "Call started";
      }
      if (parsed.event === "missed") {
        return "Missed call";
      }
      if (parsed.event === "declined") {
        return "Call declined";
      }
    } catch {
      // If parsing fails, fall through to trimmed body
    }
  }

  return trimmed;
}
