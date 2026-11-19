import "server-only";

/**
 * Meeting & calling queries — Module 6.
 *
 * All functions run server-side only and are authorized via RLS — the Supabase
 * client is created with the viewer's session cookie, so the database enforces
 * org isolation and participant restrictions automatically.
 *
 * No client component may import from this file directly (enforced by the
 * "server-only" import at the top). Use server actions or page-level data
 * fetching to pass results down.
 */

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAccessState } from "@/lib/auth/access";
import type { Meeting, CallSignal } from "@/lib/meetings/types";
import { canAccessMeeting } from "@/lib/meetings/access";
import { getMeetingDisplayStatus } from "@/lib/meetings/lifecycle";

// ---------------------------------------------------------------------------
// getActiveMeetings
// ---------------------------------------------------------------------------

/**
 * Returns meetings that the current viewer is currently in or has been invited
 * to join (status: 'active' | 'ringing').
 *
 * Used by:
 *   - /meetings page to show a "join" button for in-progress meetings.
 *   - Dashboard as a secondary data point.
 */
export async function getActiveMeetings(): Promise<Meeting[]> {
  const access = await getAccessState();
  if (access.kind !== "allowed") return [];

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("meetings")
    .select(
      `
      id,
      org_id,
      title,
      room_id,
      meeting_type,
      host_id,
      team_id,
      status,
      started_at,
      ended_at,
      last_activity_at,
      starts_at,
      ends_at,
      duration_seconds,
      created_at,
      host:profiles!host_id ( full_name, avatar_url )
    `,
    )
    .in("status", ["active", "ringing"])
    .in("meeting_type", ["call", "team_meeting", "instant"])
    .eq("org_id", access.membership.orgId)
    .order("created_at", { ascending: false });

  if (error || !data) return [];

  return (
    data as unknown as Array<{
      id: string;
      org_id: string;
      title: string;
      room_id: string;
      meeting_type: string;
      host_id: string;
      team_id: string | null;
      status: string;
      started_at: string | null;
      ended_at: string | null;
      last_activity_at: string | null;
      starts_at: string | null;
      ends_at: string | null;
      duration_seconds: number | null;
      created_at: string;
      host: { full_name: string | null; avatar_url: string | null } | null;
    }>
  ).map((row) => ({
    id: row.id,
    orgId: row.org_id,
    title: row.title,
    roomId: row.room_id,
    meetingType: row.meeting_type as Meeting["meetingType"],
    hostId: row.host_id,
    teamId: row.team_id,
    status: row.status as Meeting["status"],
    startedAt: row.started_at,
    endedAt: row.ended_at,
    lastActivityAt: row.last_activity_at,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    durationSeconds: row.duration_seconds,
    createdAt: row.created_at,
    hostName: row.host?.full_name ?? null,
    hostAvatarUrl: row.host?.avatar_url ?? null,
  })).filter((meeting) => ["active", "ringing"].includes(getMeetingDisplayStatus(meeting)));
}

// ---------------------------------------------------------------------------
// getPendingCalls
// ---------------------------------------------------------------------------

/**
 * Returns call signals that are currently ringing for the viewer (i.e., the
 * viewer is the callee and has not yet answered or declined).
 *
 * Used by:
 *   - IncomingCallBanner to show a persistent prompt on initial server render.
 *     (Realtime handles subsequent arrivals without a page reload.)
 */
export async function getPendingCalls(): Promise<CallSignal[]> {
  const access = await getAccessState();
  if (access.kind !== "allowed") return [];

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("call_signals")
    .select(
      `
      id,
      meeting_id,
      caller_id,
      callee_id,
      status,
      created_at,
      responded_at,
      caller:profiles!caller_id ( full_name, avatar_url ),
      callee:profiles!callee_id ( full_name ),
      meeting:meetings!meeting_id ( status, ended_at )
    `,
    )
    .eq("callee_id", access.viewer.userId)
    .eq("status", "ringing")
    .order("created_at", { ascending: false });

  if (error || !data) return [];

  const RING_TIMEOUT_MS = 75_000;
  const now = Date.now();

  const validRows: Array<{
    id: string;
    meeting_id: string;
    caller_id: string;
    callee_id: string;
    status: string;
    created_at: string;
    responded_at: string | null;
    caller: { full_name: string | null; avatar_url: string | null } | null;
    callee: { full_name: string | null } | null;
  }> = [];

  const staleRows: any[] = [];

  for (const row of data as any[]) {
    const meeting = Array.isArray(row.meeting) ? row.meeting[0] : row.meeting;
    const isMeetingEnded =
      meeting?.status === "ended" ||
      Boolean(meeting?.ended_at) ||
      meeting?.status === "cancelled" ||
      meeting?.status === "declined" ||
      meeting?.status === "missed";
    const isExpired = now - new Date(row.created_at).getTime() > RING_TIMEOUT_MS;

    if (isMeetingEnded || isExpired) {
      staleRows.push(row);
    } else {
      validRows.push(row);
    }
  }

  // Self-heal: mark any stale ringing signals as missed so they don't linger or block new calls
  if (staleRows.length > 0) {
    const staleIds = staleRows.map((r) => r.id);
    await supabase
      .from("call_signals")
      .update({ status: "missed", responded_at: new Date().toISOString() })
      .in("id", staleIds);

    try {
      const adminClient = createAdminClient();
      for (const r of staleRows) {
        const caller = Array.isArray(r.caller) ? r.caller[0] : r.caller;
        const callerName = (caller as { full_name?: string })?.full_name ?? "Someone";
        await adminClient.from("notifications").insert({
          org_id: access.membership.orgId,
          user_id: r.callee_id,
          kind: "missed_call",
          title: `Missed call from ${callerName}`,
          body: "You missed a call.",
          actor_id: r.caller_id,
          related_type: "meeting",
          related_id: r.meeting_id,
          event_id: `missed_call:${r.id}`,
        });
      }
    } catch (err) {
      console.error("Failed to insert missed call notifications in getPendingCalls:", err);
    }
  }

  return validRows.map((row) => ({
    id: row.id,
    meetingId: row.meeting_id,
    callerId: row.caller_id,
    calleeId: row.callee_id,
    status: row.status as CallSignal["status"],
    createdAt: row.created_at,
    respondedAt: row.responded_at,
    callerName: row.caller?.full_name ?? null,
    callerAvatarUrl: row.caller?.avatar_url ?? null,
    calleeName: row.callee?.full_name ?? null,
  }));
}

// ---------------------------------------------------------------------------
// getMeetingInfo
// ---------------------------------------------------------------------------

/**
 * Fetches full meeting details for the /meetings/[meetingId] page.
 *
 * Returns null if:
 *   - The meeting doesn't exist.
 *   - RLS denies access (viewer is not in the same org).
 *   - The viewer is not a valid participant for the meeting type.
 */
export async function getMeetingInfo(meetingId: string): Promise<Meeting | null> {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null;

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("meetings")
    .select(
      `
      id,
      org_id,
      title,
      room_id,
      meeting_type,
      host_id,
      team_id,
      status,
      starts_at,
      ends_at,
      started_at,
      ended_at,
      last_activity_at,
      duration_seconds,
      created_at,
      host:profiles!host_id ( full_name, avatar_url )
    `,
    )
    .eq("id", meetingId)
    .single();

  if (error || !data) return null;

  const row = data as unknown as {
    id: string;
    org_id: string;
    title: string;
    room_id: string;
    meeting_type: string;
    host_id: string;
    team_id: string | null;
    status: string;
    starts_at: string | null;
    ends_at: string | null;
    last_activity_at: string | null;
    started_at: string | null;
    ended_at: string | null;
    duration_seconds: number | null;
    created_at: string;
    host: { full_name: string | null; avatar_url: string | null } | null;
  };

  if (!await canAccessMeeting(supabase, row, access.viewer, access.membership)) return null;

  return {
    id: row.id,
    orgId: row.org_id,
    title: row.title,
    roomId: row.room_id,
    meetingType: row.meeting_type as Meeting["meetingType"],
    hostId: row.host_id,
    teamId: row.team_id,
    status: row.status as Meeting["status"],
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    lastActivityAt: row.last_activity_at,
    durationSeconds: row.duration_seconds,
    createdAt: row.created_at,
    hostName: row.host?.full_name ?? null,
    hostAvatarUrl: row.host?.avatar_url ?? null,
  };
}

// ---------------------------------------------------------------------------
// getUpcomingClientMeetings
// ---------------------------------------------------------------------------

export async function getUpcomingClientMeetings(): Promise<(Meeting & { clientName: string | null; clientCompany: string | null; hasConflict: boolean; canManage: boolean })[]> {
  const access = await getAccessState();
  if (access.kind !== "allowed") return [];

  const supabase = await createClient();

  const isAdmin = access.membership.role === "primary_admin" || access.membership.role === "administrator";

  // Primary Admin & Administrator see all, Team Leader/Member sees assigned to their team
  let query = supabase
    .from("meetings")
    .select(`
      id, org_id, title, room_id, meeting_type, host_id, team_id, status,
      starts_at, ends_at, started_at, ended_at, last_activity_at, duration_seconds, created_at, client_id, booking_uid, timezone, notes,
      client:clients ( name, company_name ),
      team:teams ( name )
    `)
    .eq("org_id", access.membership.orgId)
    .eq("meeting_type", "client")
    .in("status", ["scheduled", "waiting", "in_progress"])
    .order("starts_at", { ascending: true });

  if (!isAdmin) {
    // Only fetch meetings assigned to a team the user is in
    const { data: userTeams } = await supabase
      .from("team_members")
      .select("team_id")
      .eq("user_id", access.viewer.userId)
      .is("removed_at", null);
      
    const teamIds = userTeams?.map(t => t.team_id) || [];
    if (teamIds.length > 0) {
      query = query.in("team_id", teamIds);
    } else {
      // If not in any team, return nothing
      return [];
    }
  }

  const { data, error } = await query;
  if (error || !data) return [];

  // Check conflicts
  const upcoming = data.filter((row) => getMeetingDisplayStatus({
    status: row.status as Meeting["status"], endedAt: row.ended_at, endsAt: row.ends_at,
    startsAt: row.starts_at, createdAt: row.created_at, lastActivityAt: row.last_activity_at,
  }) === row.status);
  
  // Find all active meetings to check for busy team members
  const { data: activeMeetings } = await supabase
    .from("meetings")
    .select("id, team_id, status, starts_at, ends_at, ended_at, last_activity_at")
    .eq("org_id", access.membership.orgId)
    .in("status", ["active", "in_progress"]);
  const activeTeamIds = new Set((activeMeetings || []).filter(m => getMeetingDisplayStatus({ status: m.status, startsAt: m.starts_at, endsAt: m.ends_at, endedAt: m.ended_at, lastActivityAt: m.last_activity_at }) === m.status).map(m => m.team_id).filter(Boolean));

  return upcoming.map((row: any) => ({
    id: row.id,
    orgId: row.org_id,
    title: row.title,
    roomId: row.room_id,
    meetingType: row.meeting_type as Meeting["meetingType"],
    hostId: row.host_id,
    teamId: row.team_id,
    status: row.status as Meeting["status"],
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    lastActivityAt: row.last_activity_at,
    durationSeconds: row.duration_seconds,
    createdAt: row.created_at,
    clientId: row.client_id,
    bookingUid: row.booking_uid,
    timezone: row.timezone,
    notes: row.notes,
    clientName: row.client?.name ?? null,
    clientCompany: row.client?.company_name ?? null,
    canManage: isAdmin || row.host_id === access.viewer.userId || access.membership.role === "team_leader",
    teamName: row.team?.name ?? null,
    // A simple conflict heuristic: If this meeting is waiting/scheduled and its assigned team is already in another active meeting
    hasConflict: row.status !== "in_progress" && row.team_id && activeTeamIds.has(row.team_id)
  }));
}

