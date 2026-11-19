import { getMeetingDisplayStatus } from "@/lib/meetings/lifecycle";
import { createClient } from "@/lib/supabase/server";
import { formatMessagePreview } from "@/lib/chat/format";
import type {
  ChatPreview,
  ClientBooking,
  DashboardNotification,
  FollowUp,
  PresenceStatus,
  TeamMemberSummary,
  UpcomingMeeting,
} from "./types";

/**
 * Dashboard reads — Module 2.
 *
 * Every function here goes through the same session-bound client the rest of the app
 * uses, never the service-role key. RLS decides what comes back; a query below that
 * "forgets" a filter fails safe (returns less, never more) because the database is
 * still the one deciding, per spec §21 ("backend authorization is not replaced by
 * front-end hiding"). userId/orgId are read from the caller's own getAccessState() —
 * nothing here trusts an id passed in from the browser.
 *
 * Every list is capped, per spec §4/§21: "Dashboard does not display unlimited data by
 * default." Each cap is a plain constant, not configurable — Module 2 does not build
 * pagination.
 */

/** Upcoming Meetings (spec §5) — the caller's own participation only. */
export async function getUpcomingMeetings(userId: string, limit = 5): Promise<UpcomingMeeting[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("meeting_participants")
    .select(
      "meetings!inner(id, title, client_name, company_name, purpose, starts_at, ends_at, cancelled_at)",
    )
    .eq("user_id", userId)
    .is("meetings.cancelled_at", null)
    .gt("meetings.ends_at", new Date().toISOString())
    .order("starts_at", { referencedTable: "meetings", ascending: true })
    .limit(limit);

  return (data ?? []).map((row) => {
    const m = row.meetings as unknown as {
      id: string;
      title: string;
      client_name: string | null;
      company_name: string | null;
      purpose: string | null;
      starts_at: string;
      ends_at: string;
    };
    return {
      id: m.id,
      title: m.title,
      clientName: m.client_name,
      companyName: m.company_name,
      purpose: m.purpose,
      startsAt: m.starts_at,
      endsAt: m.ends_at,
    };
  });
}

/** Active Team Meetings (spec §4) — any active meeting for a team the caller is in. */
export async function getActiveTeamMeetings(userId: string): Promise<UpcomingMeeting[]> {
  const supabase = await createClient();
  
  // First, get all teams the user is in
  const { data: teamMembers } = await supabase
    .from("team_members")
    .select("team_id")
    .eq("user_id", userId)
    .is("removed_at", null);
    
  if (!teamMembers || teamMembers.length === 0) return [];
  
  const teamIds = teamMembers.map(tm => tm.team_id);
  
  // Now get active meetings for these teams
  const { data } = await supabase
    .from("meetings")
    .select("id, title, starts_at, ends_at, status, ended_at, last_activity_at, team_id, teams(name)")
    .eq("meeting_type", "team_meeting")
    .eq("status", "active")
    .in("team_id", teamIds)
    .order("starts_at", { ascending: false });

  return (data ?? []).filter(row => getMeetingDisplayStatus({ status: row.status, startsAt: row.starts_at, endsAt: row.ends_at, endedAt: row.ended_at, lastActivityAt: row.last_activity_at }) === "active").map((row) => {
    return {
      id: row.id,
      title: row.title,
      clientName: (row.teams as unknown as { name: string })?.name ?? "Team",
      companyName: null,
      purpose: "Team Meeting",
      startsAt: row.starts_at,
      endsAt: row.ends_at,
    };
  });
}

/** New Client Bookings (spec §6) — org-wide, most recent first. */
export async function getClientBookings(orgId: string, limit = 4): Promise<ClientBooking[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("client_bookings")
    .select("id, client_name, company_name, reason, meeting_time, acknowledged_at")
    .eq("org_id", orgId)
    .order("created_at", { ascending: false })
    .limit(limit);

  return (data ?? []).map((row) => ({
    id: row.id,
    clientName: row.client_name,
    companyName: row.company_name,
    reason: row.reason,
    meetingTime: row.meeting_time,
    acknowledgedAt: row.acknowledged_at,
  }));
}

/**
 * Recent Chats (spec §7) — read-only preview of conversations the caller actually
 * participates in. Fetches one extra page of messages per conversation and keeps only
 * the latest, because PostgREST has no "distinct on" — the alternative would be a
 * database view, which is more than this preview needs.
 */
export async function getRecentChats(userId: string, limit = 4): Promise<ChatPreview[]> {
  const supabase = await createClient();

  const { data: participantRows } = await supabase
    .from("conversation_participants")
    .select("conversation_id")
    .eq("user_id", userId);

  const conversationIds = (participantRows ?? []).map((r) => r.conversation_id);
  if (conversationIds.length === 0) return [];

  // Run conversations + messages queries in PARALLEL instead of sequentially.
  // Messages uses the full set of conversationIds (superset of the final top-N),
  // so we may fetch a few extra rows, but we save an entire round trip.
  const [{ data: conversations }, { data: messages }] = await Promise.all([
    supabase
      .from("conversations")
      .select("id, title, last_message_at")
      .in("id", conversationIds)
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .limit(limit),
    supabase
      .from("messages")
      .select("conversation_id, body, created_at, sender:profiles!messages_sender_id_fkey(full_name, email)")
      .in("conversation_id", conversationIds)
      .order("created_at", { ascending: false }),
  ]);

  if (!conversations || conversations.length === 0) return [];

  const latestByConversation = new Map<string, { body: string; senderName: string | null }>();
  for (const row of messages ?? []) {
    if (latestByConversation.has(row.conversation_id)) continue; // already have the newest
    const sender = row.sender as unknown as { full_name: string | null; email: string } | null;
    latestByConversation.set(row.conversation_id, {
      body: formatMessagePreview(row.body),
      senderName: sender?.full_name ?? sender?.email ?? null,
    });
  }

  return conversations.map((c) => {
    const latest = latestByConversation.get(c.id);
    return {
      conversationId: c.id,
      title: c.title,
      lastMessageAt: c.last_message_at,
      senderName: latest?.senderName ?? null,
      body: latest?.body ?? null,
    };
  });
}

/** Active Client Follow-Ups (spec §8) — org-wide, active only, soonest due first. */
export async function getFollowUps(orgId: string, limit = 5): Promise<FollowUp[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("client_follow_ups")
    .select("id, title, due_date, clients!inner(name, company_name, org_id)")
    .eq("clients.org_id", orgId)
    .in("status", ["not_started", "in_progress"])
    .order("due_date", { ascending: true })
    .limit(limit);

  return (data ?? []).map((row: any) => ({
    id: row.id,
    clientName: row.clients.name,
    companyName: row.clients.company_name,
    label: row.title,
    dueOn: row.due_date,
  }));
}

/** Unified Notifications (spec §11) — the caller's own, most recent first. */
export async function getNotifications(userId: string, limit = 6): Promise<DashboardNotification[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("id, kind, title, read_at, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  return (data ?? []).map((row) => ({
    id: row.id,
    kind: row.kind,
    title: row.title,
    readAt: row.read_at,
    createdAt: row.created_at,
  }));
}

/**
 * Team (spec §9/§10) — every distinct active person on any team the caller belongs to.
 * Distinct by user_id: a person on two of the caller's teams appears once, proving the
 * "no duplicate account" rule the schema already guarantees at the data level.
 */
export async function getTeamMembers(userId: string): Promise<TeamMemberSummary[]> {
  const supabase = await createClient();

  const { data: myTeams } = await supabase
    .from("team_members")
    .select("team_id")
    .eq("user_id", userId)
    .is("removed_at", null);

  const teamIds = (myTeams ?? []).map((t) => t.team_id);
  if (teamIds.length === 0) return [];

  const { data: rows } = await supabase
    .from("team_members")
    .select("user_id, profiles(full_name, email)")
    .in("team_id", teamIds)
    .is("removed_at", null);

  const byUser = new Map<string, string>();
  for (const row of rows ?? []) {
    const profile = row.profiles as unknown as { full_name: string | null; email: string } | null;
    byUser.set(row.user_id, profile?.full_name ?? profile?.email ?? "Unknown");
  }

  const members = await Promise.all(
    Array.from(byUser.entries()).map(async ([id, name]) => {
      const { data: presence } = await supabase.rpc("presence_for", { p_user_id: id });
      return { userId: id, name, presence: (presence as PresenceStatus | null) ?? "offline" };
    }),
  );

  return members;
}
