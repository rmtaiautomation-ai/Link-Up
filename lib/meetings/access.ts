import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Membership, Viewer } from "@/lib/auth/access";

export type MeetingAccessRow = {
  id: string;
  org_id: string;
  meeting_type: string;
  team_id: string | null;
  host_id: string | null;
};

/** Shared authorization for page queries and actions that return a room. */
export async function canAccessMeeting(
  supabase: SupabaseClient,
  meeting: MeetingAccessRow,
  viewer: Viewer,
  membership: Membership,
): Promise<boolean> {
  if (meeting.org_id !== membership.orgId) return false;
  if (meeting.host_id === viewer.userId) return true;
  if (meeting.meeting_type === "instant") return true;
  if (meeting.meeting_type === "call") {
    const { data, error } = await supabase.from("call_signals").select("id")
      .eq("meeting_id", meeting.id)
      .or(`caller_id.eq.${viewer.userId},callee_id.eq.${viewer.userId}`)
      .maybeSingle();
    return !error && Boolean(data);
  }
  if (meeting.meeting_type === "client" &&
      ["primary_admin", "administrator"].includes(membership.role)) return true;
  if (!meeting.team_id) return false;
  const { data, error } = await supabase.from("team_members").select("id")
    .eq("team_id", meeting.team_id).eq("user_id", viewer.userId)
    .is("removed_at", null).maybeSingle();
  return !error && Boolean(data);
}

export async function canManageMeeting(
  supabase: SupabaseClient,
  meeting: MeetingAccessRow,
  viewer: Viewer,
  membership: Membership,
): Promise<boolean> {
  if (!await canAccessMeeting(supabase, meeting, viewer, membership)) return false;
  if (meeting.host_id === viewer.userId || meeting.meeting_type === "call") return true;
  return meeting.meeting_type === "client" &&
    ["primary_admin", "administrator", "team_leader"].includes(membership.role);
}
