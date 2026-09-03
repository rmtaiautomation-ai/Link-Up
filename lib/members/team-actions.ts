"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { describeActionError, type ActionResult } from "./errors";

/**
 * Team membership actions — Module 2 preview.
 *
 * Unlike org_members, team_members has exactly one relevant permission
 * (teams.manage_members) gating insert/update, not three ORed together — so the
 * column-scoping problem fixed in migration 09 does not apply here. Verified directly
 * before building on it: teams.manage_members in one organization cannot be used to
 * reassign a row into a different organization's team (cross-org update matches zero
 * rows; same-org reassignment is allowed, which is correct since the same permission
 * already covers every team in that org).
 */

export async function addTeamMember(teamId: string, userId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("team_members")
    .insert({ team_id: teamId, user_id: userId })
    .select("id, team_id")
    .single();

  if (error || !data) {
    return { ok: false, error: describeActionError(error, "That was not permitted.") };
  }

  const { data: team } = await supabase.from("teams").select("org_id").eq("id", teamId).single();
  if (team) {
    await supabase.rpc("log_audit", {
      p_org_id: team.org_id,
      p_action: "team.member_added",
      p_target_type: "team",
      p_target_id: teamId,
    });
  }

  // Both paths: the detail page shows the new roster, and the list page's member
  // count (read from team_members independently — see app/(app)/teams/page.tsx) would
  // otherwise stay stale until something else happened to revalidate it.
  revalidatePath(`/teams/${teamId}`);
  revalidatePath("/teams");
  return { ok: true };
}

export async function removeTeamMember(teamMemberId: string, teamId: string): Promise<ActionResult> {
  const supabase = await createClient();
  // Soft delete, same as everywhere else in this schema: DELETE is revoked from every
  // application role.
  const { data, error } = await supabase
    .from("team_members")
    .update({ removed_at: new Date().toISOString() })
    .eq("id", teamMemberId)
    .select("id")
    .single();

  if (error || !data) {
    return { ok: false, error: describeActionError(error, "That was not permitted.") };
  }

  const { data: team } = await supabase.from("teams").select("org_id").eq("id", teamId).single();
  if (team) {
    await supabase.rpc("log_audit", {
      p_org_id: team.org_id,
      p_action: "team.member_removed",
      p_target_type: "team",
      p_target_id: teamId,
    });
  }

  revalidatePath(`/teams/${teamId}`);
  revalidatePath("/teams");
  return { ok: true };
}

export async function setTeamMemberRole(
  teamMemberId: string,
  teamId: string,
  teamRole: "leader" | "member",
): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("team_members")
    .update({ team_role: teamRole })
    .eq("id", teamMemberId)
    .select("id")
    .single();

  if (error || !data) {
    return { ok: false, error: describeActionError(error, "That was not permitted.") };
  }

  const { data: team } = await supabase.from("teams").select("org_id").eq("id", teamId).single();
  if (team) {
    await supabase.rpc("log_audit", {
      p_org_id: team.org_id,
      p_action: teamRole === "leader" ? "team.leader_assigned" : "team.leader_removed",
      p_target_type: "team",
      p_target_id: teamId,
    });
  }

  // The leader list now shows on the teams list page too, not just the detail page.
  revalidatePath(`/teams/${teamId}`);
  revalidatePath("/teams");
  return { ok: true };
}
